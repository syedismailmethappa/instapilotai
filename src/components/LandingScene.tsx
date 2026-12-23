import { useEffect, useRef } from "react";
import * as THREE from "three";

function roundedShape(width: number, height: number, radius: number) {
  const shape = new THREE.Shape();
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  shape.moveTo(-halfWidth + radius, -halfHeight);
  shape.lineTo(halfWidth - radius, -halfHeight);
  shape.quadraticCurveTo(halfWidth, -halfHeight, halfWidth, -halfHeight + radius);
  shape.lineTo(halfWidth, halfHeight - radius);
  shape.quadraticCurveTo(halfWidth, halfHeight, halfWidth - radius, halfHeight);
  shape.lineTo(-halfWidth + radius, halfHeight);
  shape.quadraticCurveTo(-halfWidth, halfHeight, -halfWidth, halfHeight - radius);
  shape.lineTo(-halfWidth, -halfHeight + radius);
  shape.quadraticCurveTo(-halfWidth, -halfHeight, -halfWidth + radius, -halfHeight);
  return shape;
}

function makeScreenTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 1024;
  const context = canvas.getContext("2d");
  if (!context) return null;

  context.fillStyle = "#fbfaf7";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#172b2b";
  context.font = "700 27px Arial, sans-serif";
  context.fillText("INBOX", 42, 78);
  context.fillStyle = "#71817c";
  context.font = "18px Arial, sans-serif";
  context.fillText("Instagram messages", 42, 108);
  context.fillStyle = "#e4e9e3";
  context.fillRect(38, 132, 436, 2);

  const messages = [
    { top: 190, width: 330, color: "#ffffff", text: "Hi! Is the new collection" },
    { top: 276, width: 365, color: "#c2eee1", text: "Yes, it just arrived. Want" },
    { top: 362, width: 330, color: "#ffffff", text: "Do you have it in blue?" },
  ];
  for (const message of messages) {
    context.fillStyle = message.color;
    context.beginPath();
    context.roundRect(38, message.top, message.width, 64, 18);
    context.fill();
    context.fillStyle = "#29413b";
    context.font = "19px Arial, sans-serif";
    context.fillText(message.text, 56, message.top + 39);
  }

  context.fillStyle = "#172b2b";
  context.font = "700 24px Arial, sans-serif";
  context.fillText("AI reply ready", 42, 500);
  context.fillStyle = "#64746e";
  context.font = "18px Arial, sans-serif";
  context.fillText("I can check the available colors", 42, 538);
  context.fillText("for you right now.", 42, 566);
  context.fillStyle = "#edf1ec";
  context.beginPath();
  context.roundRect(32, 900, 448, 70, 24);
  context.fill();
  context.fillStyle = "#7d8b84";
  context.font = "18px Arial, sans-serif";
  context.fillText("Write a reply...", 58, 943);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export default function LandingScene() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    camera.position.set(0, 0, 8.4);

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.setAttribute("aria-hidden", "true");
    host.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 2.2));
    const keyLight = new THREE.DirectionalLight(0xffffff, 3.2);
    keyLight.position.set(-3, 5, 6);
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(0xff805d, 18, 12);
    rimLight.position.set(3, 1, 3);
    scene.add(rimLight);

    const phone = new THREE.Group();
    phone.rotation.set(0.06, -0.2, -0.015);
    scene.add(phone);

    const bodyGeometry = new THREE.ExtrudeGeometry(roundedShape(2.42, 4.72, 0.32), {
      depth: 0.16,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: 0.035,
      bevelThickness: 0.035,
    });
    const body = new THREE.Mesh(
      bodyGeometry,
      new THREE.MeshPhysicalMaterial({ color: 0x173b38, metalness: 0.52, roughness: 0.24, clearcoat: 0.9 }),
    );
    body.position.z = -0.08;
    phone.add(body);

    const screenTexture = makeScreenTexture();
    if (screenTexture) {
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(2.12, 4.24),
        new THREE.MeshBasicMaterial({ map: screenTexture, toneMapped: false }),
      );
      screen.position.z = 0.105;
      phone.add(screen);
    }

    const cameraNotch = new THREE.Mesh(
      new THREE.ShapeGeometry(roundedShape(0.58, 0.11, 0.055)),
      new THREE.MeshBasicMaterial({ color: 0x112725 }),
    );
    cameraNotch.position.set(0, 2.12, 0.12);
    phone.add(cameraNotch);

    const orbit = new THREE.Mesh(
      new THREE.TorusGeometry(2.45, 0.018, 8, 120),
      new THREE.MeshStandardMaterial({ color: 0xf07858, metalness: 0.58, roughness: 0.32 }),
    );
    orbit.rotation.set(0.95, 0.18, -0.32);
    orbit.position.z = -0.45;
    scene.add(orbit);

    const orbitAccent = new THREE.Mesh(
      new THREE.TorusGeometry(2.7, 0.009, 6, 120),
      new THREE.MeshStandardMaterial({ color: 0x63bca5, metalness: 0.45, roughness: 0.4 }),
    );
    orbitAccent.rotation.set(0.65, -0.25, 0.58);
    orbitAccent.position.z = -0.75;
    scene.add(orbitAccent);

    const resize = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.position.z = width < 440 ? 9.2 : 8.4;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    resize();

    const startedAt = performance.now();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const render = () => {
      const elapsed = (performance.now() - startedAt) / 1000;
      if (!reduceMotion) {
        phone.position.y = Math.sin(elapsed * 0.7) * 0.07;
        phone.rotation.y = -0.2 + Math.sin(elapsed * 0.34) * 0.035;
        orbit.rotation.z = -0.32 + elapsed * 0.035;
        orbitAccent.rotation.z = 0.58 - elapsed * 0.022;
      }
      renderer.render(scene, camera);
      frame = window.requestAnimationFrame(render);
    };
    render();

    return () => {
      window.cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      bodyGeometry.dispose();
      body.material.dispose();
      screenTexture?.dispose();
      orbit.geometry.dispose();
      orbit.material.dispose();
      orbitAccent.geometry.dispose();
      orbitAccent.material.dispose();
      cameraNotch.geometry.dispose();
      cameraNotch.material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={hostRef} className="absolute inset-0" aria-hidden="true" />;
}