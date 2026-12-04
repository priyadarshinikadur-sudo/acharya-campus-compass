import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { TurnDirection } from "@/lib/dijkstra";

interface ARArrowOverlay3DProps {
  /** Signed turn angle of next maneuver in degrees (-left, +right) */
  turnAngleDeg: number;
  turnDirection: TurnDirection;
  /** Difference between target pathway bearing and device compass heading */
  headingDeltaDeg: number;
  /** True when student stepped off the planned Dijkstra route */
  isWrongPath: boolean;
  /** True when approaching the final leg */
  isFinalLeg: boolean;
}

function createChevronShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0.72);
  s.lineTo(0.68, -0.18);
  s.lineTo(0.4, -0.45);
  s.lineTo(0, 0.12);
  s.lineTo(-0.4, -0.45);
  s.lineTo(-0.68, -0.18);
  s.closePath();
  return s;
}

/**
 * Perspective-projected Three.js 3D AR pathway chevron renderer overlaid transparently
 * above the live smartphone camera feed. Aligns dynamically with turn geometry & compass heading.
 */
export default function ARArrowOverlay3D({
  turnAngleDeg,
  turnDirection,
  headingDeltaDeg,
  isWrongPath,
  isFinalLeg,
}: ARArrowOverlay3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    turnAngleDeg,
    turnDirection,
    headingDeltaDeg,
    isWrongPath,
    isFinalLeg,
  });
  stateRef.current = {
    turnAngleDeg,
    turnDirection,
    headingDeltaDeg,
    isWrongPath,
    isFinalLeg,
  };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const width = mount.clientWidth || 400;
    const height = mount.clientHeight || 700;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 80);
    camera.position.set(0, 2.25, 2.6);
    camera.lookAt(0, 0.35, -8);

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    mount.innerHTML = "";
    mount.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight("#ffffff", "#3b82f6", 1.35));
    const keyLight = new THREE.DirectionalLight("#ffffff", 1.4);
    keyLight.position.set(3, 8, 5);
    scene.add(keyLight);

    const corridorGroup = new THREE.Group();
    scene.add(corridorGroup);

    // Extruded 3D ground chevron arrows along the walking path
    const chevronGeo = new THREE.ExtrudeGeometry(createChevronShape(), {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    chevronGeo.rotateX(-Math.PI / 2);

    const palette = ["#2563eb", "#0ea5e9", "#14b8a6", "#6366f1", "#8b5cf6", "#06b6d4"];
    const arrows: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; index: number }> = [];

    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(palette[i % palette.length]),
        emissive: new THREE.Color(palette[i % palette.length]),
        emissiveIntensity: 0.55,
        roughness: 0.25,
        metalness: 0.15,
        transparent: true,
        opacity: 0.92,
      });
      const mesh = new THREE.Mesh(chevronGeo, mat);
      corridorGroup.add(mesh);
      arrows.push({ mesh, mat, index: i });
    }

    // Floating 3D Destination Beacon Pin down-range
    const pinGroup = new THREE.Group();
    const pinHead = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.62, 1),
      new THREE.MeshStandardMaterial({
        color: "#8b5cf6",
        emissive: "#6366f1",
        emissiveIntensity: 0.6,
        roughness: 0.2,
      }),
    );
    const pinRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.9, 0.08, 12, 32),
      new THREE.MeshBasicMaterial({ color: "#14b8a6", transparent: true, opacity: 0.85 }),
    );
    pinRing.rotation.x = Math.PI / 2;
    pinRing.position.y = -0.8;
    pinGroup.add(pinHead, pinRing);
    corridorGroup.add(pinGroup);

    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth || 400;
      const h = mount.clientHeight || 700;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    let animId = 0;
    let smoothedYaw = 0;

    const animate = (timeMs: number) => {
      animId = requestAnimationFrame(animate);
      const st = stateRef.current;
      const t = timeMs * 0.0022;

      // Smooth yaw alignment with compass heading delta (clamped for viewability)
      const targetYaw = THREE.MathUtils.clamp(
        (-st.headingDeltaDeg * Math.PI) / 180,
        -Math.PI * 0.42,
        Math.PI * 0.42,
      );
      smoothedYaw += (targetYaw - smoothedYaw) * 0.1;
      corridorGroup.rotation.y = smoothedYaw;

      // Curvature bends left/right according to actual turn geometry
      const curveBend = THREE.MathUtils.clamp(st.turnAngleDeg / 75, -1.25, 1.25);
      const wrongColor = new THREE.Color("#ef4444");

      for (const item of arrows) {
        const phase = ((item.index / arrows.length) + (t * 0.22)) % 1;
        const z = -1.6 - phase * 11.5;
        const bendFactor = Math.pow(phase, 1.85);
        const x = curveBend * bendFactor * 3.8;
        const tangentX = curveBend * 1.85 * Math.pow(Math.max(0.05, phase), 0.85) * 0.34;

        item.mesh.position.set(x, 0.12 + Math.sin(t * 2 + item.index) * 0.05, z);
        item.mesh.rotation.y = st.isWrongPath
          ? Math.PI + Math.atan2(-tangentX, 1)
          : -Math.atan2(tangentX, 1);

        const scale = 0.72 + (1 - phase) * 0.42;
        item.mesh.scale.set(scale, scale, scale);

        if (st.isWrongPath) {
          item.mat.color.copy(wrongColor);
          item.mat.emissive.copy(wrongColor);
        } else {
          const base = new THREE.Color(palette[item.index % palette.length]);
          item.mat.color.copy(base);
          item.mat.emissive.copy(base);
        }
        item.mat.opacity = Math.sin(phase * Math.PI) * 0.92;
      }

      // Position floating destination pin down-range
      const pinDist = st.isFinalLeg ? -7.8 : -13.4;
      pinGroup.position.set(
        curveBend * (st.isFinalLeg ? 1.8 : 3.9),
        1.85 + Math.sin(t * 2.1) * 0.24,
        pinDist,
      );
      pinHead.rotation.y = t * 1.1;
      pinGroup.visible = !st.isWrongPath;

      renderer.render(scene, camera);
    };
    animId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
    };
  }, []);

  return <div ref={mountRef} className="pointer-events-none absolute inset-0 z-10" />;
}