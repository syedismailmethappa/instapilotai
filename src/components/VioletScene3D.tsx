import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";

type VioletScene3DProps = {
  variant?: "hero" | "ambient" | "split";
  className?: string;
};

const _vec3 = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createHorizonRadarTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#0B050F";
  ctx.fillRect(0, 0, size, size);

  const step = 64;
  ctx.strokeStyle = "rgba(225, 48, 108, 0.2)";
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(252, 175, 69, 0.16)";
  ctx.lineWidth = 2;
  for (let i = 0; i <= size; i += step * 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Warm sunset flight-corridor glow down the center
  const grad = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, "rgba(247, 119, 55, 0.26)");
  grad.addColorStop(0.5, "rgba(131, 58, 180, 0.14)");
  grad.addColorStop(1, "rgba(11, 5, 15, 0.92)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = Math.min(8, maxAnisotropy || 1);
  return tex;
}

function createContrailTexture(): THREE.CanvasTexture {
  const w = 64;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "rgba(252, 175, 69, 0.92)");
  grad.addColorStop(0.28, "rgba(247, 119, 55, 0.55)");
  grad.addColorStop(0.65, "rgba(225, 48, 108, 0.2)");
  grad.addColorStop(1, "rgba(131, 58, 180, 0)");

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const edgeFade = ctx.createLinearGradient(0, 0, w, 0);
  edgeFade.addColorStop(0, "rgba(0,0,0,1)");
  edgeFade.addColorStop(0.5, "rgba(0,0,0,0)");
  edgeFade.addColorStop(1, "rgba(0,0,0,1)");
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = edgeFade;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(252, 175, 69, 0.9)");
  grad.addColorStop(0.38, "rgba(225, 48, 108, 0.42)");
  grad.addColorStop(1, "rgba(11, 5, 15, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default function VioletScene3D({ variant = "ambient", className = "" }: VioletScene3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      setFallback(true);
      return;
    }

    const getSize = () => ({
      w: Math.max(container.clientWidth || window.innerWidth, 1),
      h: Math.max(container.clientHeight || window.innerHeight, 1),
    });

    const { w: initW, h: initH } = getSize();
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = variant === "ambient" ? 1.0 : 1.14;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallback(true);
    };
    const onContextRestored = () => setFallback(false);
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color(variant === "ambient" ? 0x0c0611 : 0x0b050f);
    scene.background = bgColor;
    scene.fog = new THREE.FogExp2(bgColor.getHex(), variant === "ambient" ? 0.036 : 0.03);

    // Studio Environment Map (PMREM) for crisp metallic jet skin & glass canopy reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 120);
    if (variant === "hero") {
      camera.position.set(1.6, 2.25, 10.6);
    } else if (variant === "split") {
      camera.position.set(0.4, 2.0, 9.2);
    } else {
      camera.position.set(0.2, 2.8, 12.6);
    }
    camera.lookAt(0, 0.2, -0.5);

    // Balanced Warm Sunset Lighting Rig (Purple / Pink / Orange / Gold)
    const hemiLight = new THREE.HemisphereLight(0xfcaf45, 0x240a36, 1.38);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.75);
    keyLight.position.set(7, 11, 8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 36;
      const d = 10;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe1306c, 2.6);
    rimLight.position.set(-8, 4, -8);
    scene.add(rimLight);

    const horizonGlow = new THREE.PointLight(0x833ab4, 24, 34, 1.55);
    horizonGlow.position.set(0, -1.2, -10);
    scene.add(horizonGlow);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xf77737, 4.4, 8, 3);
      softbox.position.set(5, 6.5, 5);
      softbox.lookAt(0, 0.2, 0);
      scene.add(softbox);
    }

    // Track all disposables cleanly
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    // PBR Materials with clearcoat/roughness/metalness separation (>= 0.25 delta between adjacent parts)
    const fuselageMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x2c113d,
        metalness: 0.78,
        roughness: 0.2,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.55,
      }),
    );

    const wingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1c0b29,
        metalness: 0.42,
        roughness: 0.52,
        envMapIntensity: 1.15,
      }),
    );

    const trimVioletMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfcaf45,
        emissive: 0xf77737,
        emissiveIntensity: 1.3,
        metalness: 0.85,
        roughness: 0.18,
      }),
    );

    const canopyGlassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xc13584,
        metalness: 0.12,
        roughness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        transmission: isSoftwareGl ? 0 : 0.72,
        transparent: true,
        opacity: isSoftwareGl ? 0.65 : 0.92,
        ior: 1.62,
        thickness: 0.8,
        attenuationColor: new THREE.Color(0xf77737),
        attenuationDistance: 1.4,
        depthWrite: !isSoftwareGl,
      }),
    );

    const engineCowlMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3f154c,
        metalness: 0.92,
        roughness: 0.24,
        envMapIntensity: 1.6,
      }),
    );

    const afterburnerMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfcaf45,
        transparent: true,
        opacity: 0.92,
      }),
    );

    const navLimeMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfcaf45,
      }),
    );

    const navCoralMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe1306c,
      }),
    );

    // ==================== COMPOSITE 12+ PART 3D AVIATOR AIRCRAFT ====================
    const aviator = new THREE.Group();
    if (variant === "hero") {
      aviator.position.set(2.35, 0.5, -0.8);
      aviator.scale.setScalar(1.08);
    } else if (variant === "split") {
      aviator.position.set(-0.2, 0.35, -0.4);
      aviator.scale.setScalar(1.04);
    } else {
      aviator.position.set(3.4, 0.85, -3.2);
      aviator.scale.setScalar(1.1);
    }
    scene.add(aviator);

    const craft = new THREE.Group();
    // Nose points along -Z, banking gracefully toward the viewer's perspective
    craft.rotation.set(-0.06, -0.46, 0.2);
    aviator.add(craft);

    // 1. Sculpted Aerodynamic Fuselage (LatheGeometry along Z axis)
    const fusePoints = [
      new THREE.Vector2(0.004, -3.15), // needle nose tip
      new THREE.Vector2(0.11, -2.75),
      new THREE.Vector2(0.28, -2.0),
      new THREE.Vector2(0.42, -1.0),
      new THREE.Vector2(0.48, 0.2),
      new THREE.Vector2(0.43, 1.35),
      new THREE.Vector2(0.32, 2.25),
      new THREE.Vector2(0.18, 2.85), // tail cone
      new THREE.Vector2(0.01, 3.05),
    ];
    const fuselageGeo = trackGeo(new THREE.LatheGeometry(fusePoints, 28));
    fuselageGeo.rotateX(Math.PI / 2);
    const fuselage = new THREE.Mesh(fuselageGeo, fuselageMat);
    fuselage.scale.set(1.02, 0.78, 1.0);
    fuselage.castShadow = !isSoftwareGl;
    craft.add(fuselage);

    // 2. Nose Sensor / Pitot Probe & Luminous Nose Collar
    const probeGeo = trackGeo(new THREE.CylinderGeometry(0.008, 0.022, 0.55, 8));
    probeGeo.rotateX(Math.PI / 2);
    const probe = new THREE.Mesh(probeGeo, engineCowlMat);
    probe.position.set(0, -0.02, -3.38);
    craft.add(probe);

    const noseCollarGeo = trackGeo(new THREE.TorusGeometry(0.27, 0.018, 12, 32));
    const noseCollar = new THREE.Mesh(noseCollarGeo, trimVioletMat);
    noseCollar.scale.set(1.0, 0.78, 1.0);
    noseCollar.position.set(0, 0, -2.0);
    craft.add(noseCollar);

    // 3. Tinted Glass Cockpit Canopy
    const canopyGeo = trackGeo(new THREE.SphereGeometry(0.32, 28, 20));
    const canopy = new THREE.Mesh(canopyGeo, canopyGlassMat);
    canopy.scale.set(0.88, 0.68, 2.65);
    canopy.position.set(0, 0.3, -1.05);
    canopy.renderOrder = 2;
    craft.add(canopy);

    // Subtle cockpit HUD glow strip visible through canopy
    const hudGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.05, 0.12));
    const hud = new THREE.Mesh(hudGeo, navLimeMat);
    hud.position.set(0, 0.25, -1.52);
    hud.renderOrder = 1;
    craft.add(hud);

    // 4. Swept Dorsal Spine Fairing
    const spineShape = new THREE.Shape();
    spineShape.moveTo(0, 0);
    spineShape.lineTo(0.24, 0.06);
    spineShape.lineTo(0.18, 2.35);
    spineShape.lineTo(0, 2.6);
    const spineGeo = trackGeo(
      new THREE.ExtrudeGeometry(spineShape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 2 }),
    );
    spineGeo.rotateY(Math.PI / 2);
    const spine = new THREE.Mesh(spineGeo, wingMat);
    spine.position.set(-0.08, 0.32, -0.35);
    spine.rotation.x = Math.PI / 2;
    craft.add(spine);

    // 5. Swept Main Delta Wings (Left & Right ExtrudeGeometry with bevels)
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0.34, -0.75);
    wingShape.lineTo(3.45, 0.88);
    wingShape.lineTo(3.48, 1.38);
    wingShape.lineTo(0.36, 1.15);
    wingShape.closePath();

    const wingExtrude = trackGeo(
      new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.065,
        bevelEnabled: true,
        bevelThickness: 0.024,
        bevelSize: 0.022,
        bevelSegments: 2,
      }),
    );
    wingExtrude.rotateX(Math.PI / 2);

    const rightWing = new THREE.Mesh(wingExtrude, wingMat);
    rightWing.position.set(0, 0.02, 0.15);
    rightWing.rotation.z = 0.04;
    rightWing.castShadow = !isSoftwareGl;
    craft.add(rightWing);

    const leftWing = new THREE.Mesh(wingExtrude, wingMat);
    leftWing.scale.x = -1;
    leftWing.position.set(0, 0.02, 0.15);
    leftWing.rotation.z = -0.04;
    leftWing.castShadow = !isSoftwareGl;
    craft.add(leftWing);

    // Wing leading-edge luminous violet accent strips
    const wingTrimGeo = trackGeo(new THREE.BoxGeometry(3.25, 0.024, 0.032));
    const rightTrim = new THREE.Mesh(wingTrimGeo, trimVioletMat);
    rightTrim.position.set(1.86, 0.05, 0.25);
    rightTrim.rotation.y = -0.47;
    craft.add(rightTrim);

    const leftTrim = new THREE.Mesh(wingTrimGeo, trimVioletMat);
    leftTrim.position.set(-1.86, 0.05, 0.25);
    leftTrim.rotation.y = 0.47;
    craft.add(leftTrim);

    // 6. Angled Aerodynamic Winglets + Acid-Lime & Coral Nav Lights
    const wingletShape = new THREE.Shape();
    wingletShape.moveTo(0, 0);
    wingletShape.lineTo(0.45, 0.62);
    wingletShape.lineTo(0.68, 0.58);
    wingletShape.lineTo(0.55, 0);
    wingletShape.closePath();
    const wingletGeo = trackGeo(
      new THREE.ExtrudeGeometry(wingletShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2 }),
    );
    wingletGeo.rotateY(-Math.PI / 2);

    const rightWinglet = new THREE.Mesh(wingletGeo, fuselageMat);
    rightWinglet.position.set(3.46, 0.13, 1.0);
    rightWinglet.rotation.z = -0.22;
    craft.add(rightWinglet);

    const leftWinglet = new THREE.Mesh(wingletGeo, fuselageMat);
    leftWinglet.position.set(-3.42, 0.13, 1.0);
    leftWinglet.rotation.z = 0.22;
    craft.add(leftWinglet);

    const navGeo = trackGeo(new THREE.SphereGeometry(0.068, 12, 12));
    const starboardLight = new THREE.Mesh(navGeo, navLimeMat); // Right = acid lime green
    starboardLight.position.set(3.52, 0.2, 1.24);
    craft.add(starboardLight);

    const portLight = new THREE.Mesh(navGeo, navCoralMat); // Left = vivid coral red
    portLight.position.set(-3.52, 0.2, 1.24);
    craft.add(portLight);

    // 7. Twin Forward Canards (sleek maneuverability silhouette!)
    const canardShape = new THREE.Shape();
    canardShape.moveTo(0.28, -0.2);
    canardShape.lineTo(1.18, 0.28);
    canardShape.lineTo(1.12, 0.52);
    canardShape.lineTo(0.32, 0.36);
    canardShape.closePath();
    const canardGeo = trackGeo(
      new THREE.ExtrudeGeometry(canardShape, { depth: 0.036, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 1 }),
    );
    canardGeo.rotateX(Math.PI / 2);
    const rightCanard = new THREE.Mesh(canardGeo, wingMat);
    rightCanard.position.set(0, -0.02, -1.55);
    craft.add(rightCanard);
    const leftCanard = new THREE.Mesh(canardGeo, wingMat);
    leftCanard.scale.x = -1;
    leftCanard.position.set(0, -0.02, -1.55);
    craft.add(leftCanard);

    // 8. Twin Cantilevered V-Tail Vertical Stabilizers
    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0);
    tailShape.lineTo(0.85, 1.08);
    tailShape.lineTo(1.22, 1.02);
    tailShape.lineTo(0.96, 0);
    tailShape.closePath();
    const tailGeo = trackGeo(
      new THREE.ExtrudeGeometry(tailShape, { depth: 0.048, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.014, bevelSegments: 2 }),
    );
    tailGeo.rotateY(-Math.PI / 2);

    const rightTail = new THREE.Mesh(tailGeo, fuselageMat);
    rightTail.position.set(0.26, 0.16, 1.72);
    rightTail.rotation.z = -0.36;
    craft.add(rightTail);

    const leftTail = new THREE.Mesh(tailGeo, fuselageMat);
    leftTail.position.set(-0.22, 0.16, 1.72);
    leftTail.rotation.z = 0.36;
    craft.add(leftTail);

    // 9. Twin Under-Wing Turbofan Engine Nacelles & Glowing Afterburners
    const nacelleGeo = trackGeo(new THREE.CylinderGeometry(0.23, 0.27, 1.65, 24));
    nacelleGeo.rotateX(Math.PI / 2);
    const nozzleGeo = trackGeo(new THREE.TorusGeometry(0.21, 0.032, 14, 28));
    const coneGeo = trackGeo(new THREE.ConeGeometry(0.18, 1.45, 20));
    coneGeo.rotateX(Math.PI / 2);

    const afterburners: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      const eng = new THREE.Group();
      eng.position.set(side * 1.15, -0.22, 1.2);
      const cowl = new THREE.Mesh(nacelleGeo, engineCowlMat);
      eng.add(cowl);

      const ring = new THREE.Mesh(nozzleGeo, trimVioletMat);
      ring.position.set(0, 0, 0.84);
      eng.add(ring);

      const plume = new THREE.Mesh(coneGeo, afterburnerMat);
      plume.position.set(0, 0, 1.56);
      eng.add(plume);
      afterburners.push(plume);

      craft.add(eng);
    }

    // Center soft engine glow halo
    const glowTex = createSoftGlowTexture();
    textures.push(glowTex);
    const haloGeo = trackGeo(new THREE.PlaneGeometry(3.8, 1.8));
    const haloMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.position.set(0, -0.18, 2.35);
    craft.add(halo);

    // 10. Twin Streaming Wingtip Contrail Ribbons
    const trailTex = createContrailTexture();
    textures.push(trailTex);
    const trailGeo = trackGeo(new THREE.PlaneGeometry(0.28, 7.6));
    trailGeo.rotateX(-Math.PI / 2);
    const trailMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: trailTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );

    const rightTrail = new THREE.Mesh(trailGeo, trailMat);
    rightTrail.position.set(3.48, 0.14, 5.05);
    craft.add(rightTrail);

    const leftTrail = new THREE.Mesh(trailGeo, trailMat);
    leftTrail.position.set(-3.48, 0.14, 5.05);
    craft.add(leftTrail);

    // ==================== ATMOSPHERE: CLOUDS, RADAR HORIZON, SPEED STREAKS ====================
    // 11. Distant Luminous Orbital Flight-Waypoints (subtle aviation arcs)
    const arcGeo = trackGeo(new THREE.TorusGeometry(6.8, 0.025, 10, 96, Math.PI * 1.15));
    const arcMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf77737,
        transparent: true,
        opacity: 0.26,
      }),
    );
    const arc1 = new THREE.Mesh(arcGeo, arcMat);
    arc1.position.set(0, -0.8, -8.5);
    arc1.rotation.set(0.18, 0.1, Math.PI * 0.92);
    scene.add(arc1);

    // 12. Scrolling Twilight Radar Horizon Plane below clouds
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const gridTex = createHorizonRadarTexture(maxAniso);
    textures.push(gridTex);
    const floorGeo = trackGeo(new THREE.PlaneGeometry(90, 90));
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: gridTex,
        color: 0x3b1542,
        metalness: 0.55,
        roughness: 0.42,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -5.4;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    // 13. Sculpted Volumetric-Style Sunset Cloud Sea (InstancedMesh drifting beneath aircraft)
    const cloudCount = 46;
    const cloudGeo = trackGeo(new THREE.IcosahedronGeometry(1.0, 1));
    const cloudMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x361438,
        emissive: 0x1c0922,
        emissiveIntensity: 0.46,
        roughness: 0.92,
        metalness: 0.04,
        transparent: true,
        opacity: 0.84,
      }),
    );
    const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
    const cloudSeeds: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; speed: number }> = [];
    for (let i = 0; i < cloudCount; i++) {
      const r1 = Math.sin(i * 19.31 + 1.4) * 43758.5453;
      const r2 = Math.sin(i * 73.17 + 0.7) * 43758.5453;
      const r3 = Math.sin(i * 41.89 + 2.1) * 43758.5453;
      const x = ((r1 - Math.floor(r1)) * 2 - 1) * 20;
      const z = ((r2 - Math.floor(r2)) * 2 - 1) * 24 - 6;
      const y = -3.4 - (r3 - Math.floor(r3)) * 1.65;
      const base = 1.15 + ((i * 3) % 5) * 0.48;
      const seed = {
        x,
        y,
        z,
        sx: base * 1.75,
        sy: base * 0.46,
        sz: base * 1.45,
        speed: 3.4 + (i % 4) * 1.1,
      };
      cloudSeeds.push(seed);
      _vec3.set(seed.x, seed.y, seed.z);
      _quat.identity();
      _scale.set(seed.sx, seed.sy, seed.sz);
      _mat4.compose(_vec3, _quat, _scale);
      clouds.setMatrixAt(i, _mat4);
      _color.setHSL(0.84 + (i % 5) * 0.032, 0.48, 0.16 + (i % 3) * 0.045);
      clouds.setColorAt(i, _color);
    }
    clouds.instanceMatrix.needsUpdate = true;
    if (clouds.instanceColor) clouds.instanceColor.needsUpdate = true;
    clouds.computeBoundingSphere();
    clouds.frustumCulled = false;
    scene.add(clouds);

    // 14. High-Altitude Speed Streaks / Sunset Airstream (InstancedMesh)
    const streakCount = 110;
    const streakGeo = trackGeo(new THREE.BoxGeometry(0.025, 0.025, 1.35));
    const streakMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfcaf45,
        transparent: true,
        opacity: variant === "ambient" ? 0.36 : 0.62,
      }),
    );
    const streaks = new THREE.InstancedMesh(streakGeo, streakMat, streakCount);
    const streakSeeds: Array<{ x: number; y: number; z: number; len: number; speed: number }> = [];
    const streakPalette = [0x833ab4, 0xc13584, 0xe1306c, 0xf77737, 0xfcaf45];
    for (let i = 0; i < streakCount; i++) {
      const r1 = Math.sin(i * 12.9898) * 43758.5453;
      const r2 = Math.sin(i * 78.233) * 43758.5453;
      const r3 = Math.sin(i * 39.425) * 43758.5453;
      const seed = {
        x: (r1 - Math.floor(r1)) * 28 - 14,
        y: (r2 - Math.floor(r2)) * 12 - 3.0,
        z: (r3 - Math.floor(r3)) * 34 - 20,
        len: 0.65 + (i % 5) * 0.35,
        speed: 13 + (i % 6) * 3.8,
      };
      streakSeeds.push(seed);
      _vec3.set(seed.x, seed.y, seed.z);
      _quat.identity();
      _scale.set(1, 1, seed.len);
      _mat4.compose(_vec3, _quat, _scale);
      streaks.setMatrixAt(i, _mat4);
      _color.setHex(streakPalette[i % streakPalette.length]);
      streaks.setColorAt(i, _color);
    }
    streaks.instanceMatrix.needsUpdate = true;
    if (streaks.instanceColor) streaks.instanceColor.needsUpdate = true;
    streaks.computeBoundingSphere();
    streaks.frustumCulled = false;
    scene.add(streaks);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pointer tracking for smooth flight banking parallax
    const targetPointer = { x: 0, y: 0 };
    const currentPointer = { x: 0, y: 0 };
    const onPointerMove = (e: PointerEvent) => {
      targetPointer.x = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      targetPointer.y = -((e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1);
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const onResize = () => {
      const { w, h } = getSize();
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);
    window.addEventListener("resize", onResize);

    const baseAviatorX = aviator.position.x;
    const baseAviatorY = aviator.position.y;
    const baseCamX = camera.position.x;
    const baseCamY = camera.position.y;
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== "function") {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const renderFrame = (elapsed: number, delta: number) => {
      const dt = Math.min(delta, 0.08);
      currentPointer.x = THREE.MathUtils.damp(currentPointer.x, targetPointer.x, 3.0, dt);
      currentPointer.y = THREE.MathUtils.damp(currentPointer.y, targetPointer.y, 3.0, dt);

      // Gentle flight glide, banking into pointer direction
      aviator.position.x = baseAviatorX + Math.sin(elapsed * 0.45) * 0.38 + currentPointer.x * 0.45;
      aviator.position.y = baseAviatorY + Math.sin(elapsed * 0.9) * 0.24 + currentPointer.y * 0.32;

      craft.rotation.z = 0.2 + Math.sin(elapsed * 0.55) * 0.065 - currentPointer.x * 0.24;
      craft.rotation.x = -0.05 + Math.cos(elapsed * 0.85) * 0.04 + currentPointer.y * 0.14;
      craft.rotation.y = -0.46 + Math.sin(elapsed * 0.35) * 0.05 - currentPointer.x * 0.12;

      // Subtle turbofan thrust shimmer
      const thrust = 0.9 + Math.sin(elapsed * 22) * 0.12 + Math.cos(elapsed * 13) * 0.06;
      for (let i = 0; i < afterburners.length; i++) {
        afterburners[i].scale.set(1, 1, thrust);
      }

      // Scroll horizon grid smoothly toward camera
      gridTex.offset.y = (elapsed * 0.18) % 1;

      // Drift cloud sea backward beneath the jet
      for (let i = 0; i < cloudSeeds.length; i++) {
        const s = cloudSeeds[i];
        const z = ((s.z + elapsed * s.speed + 30) % 48) - 30;
        _vec3.set(s.x, s.y, z);
        _quat.identity();
        _scale.set(s.sx, s.sy, s.sz);
        _mat4.compose(_vec3, _quat, _scale);
        clouds.setMatrixAt(i, _mat4);
      }
      clouds.instanceMatrix.needsUpdate = true;

      // Zip airstream speed streaks past the aircraft
      for (let i = 0; i < streakSeeds.length; i++) {
        const s = streakSeeds[i];
        const z = ((s.z + elapsed * s.speed + 24) % 38) - 24;
        _vec3.set(s.x, s.y, z);
        _euler.set(0, 0, 0);
        _quat.setFromEuler(_euler);
        _scale.set(1, 1, s.len);
        _mat4.compose(_vec3, _quat, _scale);
        streaks.setMatrixAt(i, _mat4);
      }
      streaks.instanceMatrix.needsUpdate = true;

      arc1.rotation.z = Math.PI * 0.92 + Math.sin(elapsed * 0.25) * 0.08;

      camera.position.x = THREE.MathUtils.damp(
        camera.position.x,
        baseCamX + currentPointer.x * 0.45,
        2.4,
        dt,
      );
      camera.position.y = THREE.MathUtils.damp(
        camera.position.y,
        baseCamY + currentPointer.y * 0.25,
        2.4,
        dt,
      );
      camera.lookAt(0, 0.2, -0.5);

      renderer.render(scene, camera);
    };

    if (prefersReduced) {
      renderFrame(0.6, 0.016);
    } else {
      const tick = () => {
        if (disposed) return;
        const delta = clock.getDelta();
        const elapsed = clock.getElapsedTime();
        renderFrame(elapsed, delta);
        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };
      tick();
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onResize);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTex.dispose();
      renderer.dispose();
    };
  }, [variant]);

  if (fallback) {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-0 violet-black-fallback ${className}`}
      />
    );
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#0B050F] ${className}`}
    />
  );
}
