import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";

type VioletScene3DProps = {
  variant?: "hero" | "ambient" | "split";
  className?: string;
};

const _vec3 = new THREE.Vector3();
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

function createFloorGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#080512";
  ctx.fillRect(0, 0, size, size);

  const step = 64;
  ctx.strokeStyle = "rgba(139, 92, 246, 0.22)";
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

  ctx.strokeStyle = "rgba(196, 181, 253, 0.14)";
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

  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, "rgba(124, 58, 237, 0.24)");
  grad.addColorStop(0.45, "rgba(17, 10, 42, 0.08)");
  grad.addColorStop(1, "rgba(6, 4, 13, 0.92)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = Math.min(8, maxAnisotropy || 1);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(88, 28, 135, 0.55)");
  grad.addColorStop(0.45, "rgba(15, 6, 36, 0.35)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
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
    renderer.toneMappingExposure = variant === "ambient" ? 0.98 : 1.12;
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
    const onContextRestored = () => {
      setFallback(false);
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color(variant === "ambient" ? 0x06040e : 0x05030b);
    scene.background = bgColor;
    scene.fog = new THREE.FogExp2(bgColor.getHex(), variant === "ambient" ? 0.05 : 0.042);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(44, initW / initH, 0.1, 90);
    if (variant === "hero") {
      camera.position.set(0, 1.35, 9.2);
    } else if (variant === "split") {
      camera.position.set(0, 1.1, 7.6);
    } else {
      camera.position.set(0, 2.0, 11.4);
    }
    camera.lookAt(0, 0.15, 0);

    // 3-Point Warm/Cool Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x8b6dff, 0x0d071e, 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xf3edff, 2.6);
    keyLight.position.set(6, 9, 7);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 30;
      const d = 8;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xa855f7, 2.4);
    rimLight.position.set(-7, 4, -6);
    scene.add(rimLight);

    const accentPoint = new THREE.PointLight(0x7c3aed, 18, 22, 1.8);
    accentPoint.position.set(0, 0.6, 1.5);
    scene.add(accentPoint);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xc4b5fd, 4.5, 6, 3);
      softbox.position.set(4.5, 5, 5.5);
      softbox.lookAt(0, 0.3, 0);
      scene.add(softbox);
    }

    // Track disposables cleanly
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

    // Composite 10+ Part Procedural Sculpture (Crystalline Violet Orbital Core)
    const sculpture = new THREE.Group();
    if (variant === "hero") {
      sculpture.position.set(2.5, 0.55, -1.2);
      sculpture.scale.setScalar(1.05);
    } else if (variant === "split") {
      sculpture.position.set(0, 0.35, -0.5);
      sculpture.scale.setScalar(1.1);
    } else {
      sculpture.position.set(4.6, 0.55, -3.4);
      sculpture.scale.setScalar(1.22);
    }
    scene.add(sculpture);

    // 1. Primary outer obsidian-amethyst faceted crystal core
    const outerCoreGeo = trackGeo(new THREE.IcosahedronGeometry(1.38, 1));
    const outerCoreMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0x2d1b69),
        metalness: 0.28,
        roughness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        transmission: isSoftwareGl ? 0 : 0.78,
        transparent: true,
        opacity: isSoftwareGl ? 0.58 : 0.96,
        ior: 1.68,
        thickness: 1.6,
        attenuationColor: new THREE.Color(0x7c3aed),
        attenuationDistance: 2.2,
        envMapIntensity: 1.65,
        depthWrite: !isSoftwareGl,
      }),
    );
    const outerCore = new THREE.Mesh(outerCoreGeo, outerCoreMat);
    outerCore.renderOrder = 2;
    outerCore.castShadow = !isSoftwareGl;
    sculpture.add(outerCore);

    // 2. Crisp beveled wireframe cage wrapping the glass core
    const cageGeo = trackGeo(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.44, 1)));
    const cageMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0xc4b5fd,
        transparent: true,
        opacity: 0.38,
      }),
    );
    const cage = new THREE.LineSegments(cageGeo, cageMat);
    sculpture.add(cage);

    // 3. Inner radiant violet energy prism
    const innerCoreGeo = trackGeo(new THREE.OctahedronGeometry(0.76, 0));
    const innerCoreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa78bfa,
        emissive: 0x6d28d9,
        emissiveIntensity: 1.9,
        metalness: 0.85,
        roughness: 0.22,
      }),
    );
    const innerCore = new THREE.Mesh(innerCoreGeo, innerCoreMat);
    innerCore.renderOrder = 1;
    sculpture.add(innerCore);

    // 4. Inner brushed-silver gimbal ring
    const ring1Geo = trackGeo(new THREE.TorusGeometry(2.05, 0.055, 24, 120));
    const ring1Mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b2a73,
        metalness: 0.92,
        roughness: 0.22,
        envMapIntensity: 1.5,
      }),
    );
    const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
    ring1.rotation.set(Math.PI * 0.32, 0.2, 0);
    sculpture.add(ring1);

    // 5. Middle anodized matte-obsidian orbital ring (distinct roughness delta >= 0.25)
    const ring2Geo = trackGeo(new THREE.TorusGeometry(2.58, 0.09, 24, 128));
    const ring2Mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x161029,
        metalness: 0.42,
        roughness: 0.56,
        envMapIntensity: 1.1,
      }),
    );
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.set(-Math.PI * 0.24, Math.PI * 0.28, 0.4);
    sculpture.add(ring2);

    // 6. Outer luminous violet trim filament ring
    const ring3Geo = trackGeo(new THREE.TorusGeometry(2.96, 0.022, 16, 128));
    const ring3Mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc4b5fd,
        emissive: 0x7c3aed,
        emissiveIntensity: 1.45,
        metalness: 0.78,
        roughness: 0.16,
      }),
    );
    const ring3 = new THREE.Mesh(ring3Geo, ring3Mat);
    ring3.rotation.set(Math.PI * 0.44, -0.35, 0.25);
    sculpture.add(ring3);

    // 7. Precision satellite nodes mounted along ring2 (InstancedMesh)
    const nodeGeo = trackGeo(new THREE.OctahedronGeometry(0.14, 0));
    const nodeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe9d5ff,
        emissive: 0x8b5cf6,
        emissiveIntensity: 0.9,
        metalness: 0.9,
        roughness: 0.18,
      }),
    );
    const nodeCount = 8;
    const nodesMesh = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    for (let i = 0; i < nodeCount; i++) {
      const a = (i / nodeCount) * Math.PI * 2;
      _vec3.set(Math.cos(a) * 2.58, Math.sin(a) * 2.58, 0);
      _euler.set(a, a * 0.5, 0);
      _quat.setFromEuler(_euler);
      const s = i % 2 === 0 ? 1.15 : 0.78;
      _mat4.compose(_vec3, _quat, new THREE.Vector3(s, s, s));
      nodesMesh.setMatrixAt(i, _mat4);
    }
    nodesMesh.instanceMatrix.needsUpdate = true;
    nodesMesh.computeBoundingSphere();
    ring2.add(nodesMesh);

    // 8. Architectural obsidian ground horizon plane with radial grid
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const gridTex = createFloorGridTexture(maxAniso);
    textures.push(gridTex);
    const floorGeo = trackGeo(new THREE.PlaneGeometry(54, 54));
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: gridTex,
        color: 0x2a1b54,
        metalness: 0.58,
        roughness: 0.36,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -3.05;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    // 9. Soft radial violet contact shadow directly beneath the floating sculpture
    const shadowTex = createContactShadowTexture();
    textures.push(shadowTex);
    const shadowGeo = trackGeo(new THREE.PlaneGeometry(7.2, 7.2));
    const shadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.7,
      }),
    );
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(sculpture.position.x, -3.02, sculpture.position.z);
    scene.add(contactShadow);

    // 10. Floating InstancedMesh obsidian prism shards framing the distant background
    const shardCount = 18;
    const shardGeo = trackGeo(new THREE.OctahedronGeometry(0.45, 0));
    const shardMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1c1238,
        metalness: 0.72,
        roughness: 0.28,
        envMapIntensity: 1.4,
      }),
    );
    const shards = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
    const shardSeeds: Array<{ x: number; y: number; z: number; s: number; rx: number; ry: number; phase: number }> = [];
    for (let i = 0; i < shardCount; i++) {
      const angle = (i / shardCount) * Math.PI * 2 + 0.3;
      const radius = 6.5 + (i % 3) * 2.6;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius * 0.55 - 4.5;
      const y = -1.6 + ((i * 1.7) % 5.2);
      const s = 0.55 + ((i * 0.23) % 0.85);
      const seed = { x, y, z, s, rx: i * 0.7, ry: i * 1.1, phase: i * 0.9 };
      shardSeeds.push(seed);
      _vec3.set(x, y, z);
      _euler.set(seed.rx, seed.ry, 0);
      _quat.setFromEuler(_euler);
      _mat4.compose(_vec3, _quat, new THREE.Vector3(s, s * 1.55, s));
      shards.setMatrixAt(i, _mat4);
      _color.setHSL(0.73 + (i % 4) * 0.015, 0.58, 0.16 + (i % 3) * 0.05);
      shards.setColorAt(i, _color);
    }
    shards.instanceMatrix.needsUpdate = true;
    if (shards.instanceColor) shards.instanceColor.needsUpdate = true;
    shards.computeBoundingSphere();
    scene.add(shards);

    // 11. Subtle InstancedMesh violet-silver ambient dust field (single draw call)
    const dustCount = 130;
    const dustGeo = trackGeo(new THREE.OctahedronGeometry(0.032, 0));
    const dustMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xd8b4fe,
        transparent: true,
        opacity: variant === "ambient" ? 0.52 : 0.78,
      }),
    );
    const dust = new THREE.InstancedMesh(dustGeo, dustMat, dustCount);
    for (let i = 0; i < dustCount; i++) {
      const r1 = Math.sin(i * 12.9898) * 43758.5453;
      const r2 = Math.sin(i * 78.233) * 43758.5453;
      const r3 = Math.sin(i * 39.425) * 43758.5453;
      const fx = (r1 - Math.floor(r1)) * 22 - 11;
      const fy = (r2 - Math.floor(r2)) * 10 - 2.6;
      const fz = (r3 - Math.floor(r3)) * 14 - 8.5;
      const fs = 0.6 + ((i * 7) % 10) * 0.1;
      _vec3.set(fx, fy, fz);
      _quat.identity();
      _mat4.compose(_vec3, _quat, new THREE.Vector3(fs, fs, fs));
      dust.setMatrixAt(i, _mat4);
      _color.setHSL(0.74 + ((i * 3) % 5) * 0.015, 0.8, 0.72 + ((i * 5) % 4) * 0.06);
      dust.setColorAt(i, _color);
    }
    dust.instanceMatrix.needsUpdate = true;
    if (dust.instanceColor) dust.instanceColor.needsUpdate = true;
    dust.computeBoundingSphere();
    scene.add(dust);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Smooth pointer tracking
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

    const baseSculptureY = sculpture.position.y;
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
      currentPointer.x = THREE.MathUtils.damp(currentPointer.x, targetPointer.x, 3.2, dt);
      currentPointer.y = THREE.MathUtils.damp(currentPointer.y, targetPointer.y, 3.2, dt);

      outerCore.rotation.y = elapsed * 0.19;
      outerCore.rotation.x = Math.sin(elapsed * 0.35) * 0.16;
      cage.rotation.copy(outerCore.rotation);
      innerCore.rotation.y = -elapsed * 0.42;
      innerCore.rotation.z = elapsed * 0.25;

      ring1.rotation.z = elapsed * 0.28;
      ring2.rotation.z = -elapsed * 0.18;
      ring3.rotation.x = Math.PI * 0.44 + Math.sin(elapsed * 0.4) * 0.14;
      ring3.rotation.z = elapsed * 0.12;

      sculpture.position.y = baseSculptureY + Math.sin(elapsed * 0.85) * 0.22;
      sculpture.rotation.y = currentPointer.x * 0.28;
      sculpture.rotation.x = -currentPointer.y * 0.18;

      dust.rotation.y = elapsed * 0.02 + currentPointer.x * 0.08;
      dust.position.y = Math.sin(elapsed * 0.35) * 0.2;

      for (let i = 0; i < shardSeeds.length; i++) {
        const seed = shardSeeds[i];
        _vec3.set(seed.x, seed.y + Math.sin(elapsed * 0.6 + seed.phase) * 0.25, seed.z);
        _euler.set(seed.rx + elapsed * 0.12, seed.ry + elapsed * 0.16, 0);
        _quat.setFromEuler(_euler);
        _mat4.compose(_vec3, _quat, new THREE.Vector3(seed.s, seed.s * 1.55, seed.s));
        shards.setMatrixAt(i, _mat4);
      }
      shards.instanceMatrix.needsUpdate = true;

      camera.position.x = THREE.MathUtils.damp(
        camera.position.x,
        baseCamX + currentPointer.x * 0.55,
        2.5,
        dt,
      );
      camera.position.y = THREE.MathUtils.damp(
        camera.position.y,
        baseCamY + currentPointer.y * 0.3,
        2.5,
        dt,
      );
      camera.lookAt(0, 0.15, 0);

      renderer.render(scene, camera);
    };

    if (prefersReduced) {
      renderFrame(0.4, 0.016);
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
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#06040D] ${className}`}
    />
  );
}
