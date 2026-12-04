import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  Compass,
  Layers,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
} from "lucide-react";
import blueprintAsset from "@/assets/ait-blueprint-map.png.asset.json";
import {
  CAMPUS_EDGES,
  CAMPUS_LOCATIONS,
  CAMPUS_ZONES,
  WORLD_DEPTH,
  WORLD_WIDTH,
  getNodeById,
  type CampusLocation,
} from "@/data/ait-campus";
import type { CampusRoute } from "@/lib/dijkstra";

interface CampusMap3DProps {
  currentNodeId: string;
  selectedLocationId: string | null;
  route: CampusRoute | null;
  onSelectLocation: (location: CampusLocation) => void;
}

interface ProjectedLabel {
  id: string;
  text: string;
  x: number;
  y: number;
  visible: boolean;
  isSelected: boolean;
  isMajor: boolean;
  color: string;
}

const MAJOR_IDS = new Set([
  "main-entrance",
  "admin-block",
  "a-block",
  "b-block",
  "c-block",
  "d-block",
  "e-block",
  "bgs-1",
  "bgs-2",
  "central-library",
  "canteen",
  "boys-senior-hostel",
  "boys-junior-hostel",
  "amphitheatre",
  "polytechnic",
  "aibm-block",
  "back-gate",
  "playground",
]);

function buildBuildingMesh(loc: CampusLocation): THREE.Group {
  const group = new THREE.Group();
  group.position.set(loc.x, 0, loc.z);
  group.rotation.y = (-loc.rotationDeg * Math.PI) / 180;
  group.userData = { locationId: loc.id };

  const mainMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(loc.color),
    roughness: 0.42,
    metalness: 0.08,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(loc.color).lerp(new THREE.Color("#ffffff"), 0.28),
    roughness: 0.35,
    metalness: 0.05,
  });

  if (loc.shape === "cylinder") {
    const radius = Math.max(loc.width, loc.depth) * 0.46;
    const geo = new THREE.CylinderGeometry(radius, radius, loc.height, 28);
    const mesh = new THREE.Mesh(geo, mainMat);
    mesh.position.y = loc.height / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { locationId: loc.id };
    group.add(mesh);
  } else if (loc.shape === "l-shape") {
    const wingA = new THREE.Mesh(
      new THREE.BoxGeometry(loc.width, loc.height, loc.depth * 0.48),
      mainMat,
    );
    wingA.position.set(0, loc.height / 2, -loc.depth * 0.24);
    wingA.castShadow = true;
    wingA.receiveShadow = true;
    wingA.userData = { locationId: loc.id };
    group.add(wingA);

    const wingB = new THREE.Mesh(
      new THREE.BoxGeometry(loc.width * 0.42, loc.height, loc.depth),
      mainMat,
    );
    wingB.position.set(-loc.width * 0.29, loc.height / 2, 0);
    wingB.castShadow = true;
    wingB.receiveShadow = true;
    wingB.userData = { locationId: loc.id };
    group.add(wingB);

    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(loc.width + 0.2, 0.16, loc.depth * 0.5),
      roofMat,
    );
    roofCap.position.set(0, loc.height + 0.08, -loc.depth * 0.24);
    group.add(roofCap);
  } else if (loc.shape === "gate") {
    const pillarGeo = new THREE.BoxGeometry(0.45, loc.height, 0.55);
    const leftPillar = new THREE.Mesh(pillarGeo, mainMat);
    leftPillar.position.set(-loc.width * 0.42, loc.height / 2, 0);
    leftPillar.castShadow = true;
    leftPillar.userData = { locationId: loc.id };
    const rightPillar = new THREE.Mesh(pillarGeo, mainMat);
    rightPillar.position.set(loc.width * 0.42, loc.height / 2, 0);
    rightPillar.castShadow = true;
    rightPillar.userData = { locationId: loc.id };
    const arch = new THREE.Mesh(
      new THREE.BoxGeometry(loc.width, 0.45, 0.7),
      roofMat,
    );
    arch.position.set(0, loc.height + 0.15, 0);
    arch.castShadow = true;
    arch.userData = { locationId: loc.id };
    group.add(leftPillar, rightPillar, arch);
  } else {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(loc.width, loc.height, loc.depth),
      mainMat,
    );
    body.position.y = loc.height / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData = { locationId: loc.id };
    group.add(body);

    if (loc.height > 1) {
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(loc.width + 0.18, 0.16, loc.depth + 0.18),
        roofMat,
      );
      roof.position.y = loc.height + 0.08;
      roof.userData = { locationId: loc.id };
      group.add(roof);
    }
  }
  return group;
}

export default function CampusMap3D({
  currentNodeId,
  selectedLocationId,
  route,
  onSelectLocation,
}: CampusMap3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [showBlueprint, setShowBlueprint] = useState(true);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);
  const [compassAngle, setCompassAngle] = useState(0);

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const blueprintPlaneRef = useRef<THREE.Mesh | null>(null);
  const routeGroupRef = useRef<THREE.Group | null>(null);
  const userBeaconRef = useRef<THREE.Group | null>(null);
  const selectionRingRef = useRef<THREE.Mesh | null>(null);
  const chevronMeshesRef = useRef<Array<{ mesh: THREE.Mesh; offset: number }>>([]);
  const routeCurveRef = useRef<THREE.CatmullRomCurve3 | null>(null);
  const onSelectRef = useRef(onSelectLocation);
  onSelectRef.current = onSelectLocation;
  const selectedIdRef = useRef(selectedLocationId);
  selectedIdRef.current = selectedLocationId;

  // Main Three.js scene initialization
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#eef5ff");
    scene.fog = new THREE.Fog("#eef5ff", 125, 240);

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 560;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 400);
    camera.position.set(-6, 66, 62);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.minPolarAngle = Math.PI * 0.08;
    controls.minDistance = 18;
    controls.maxDistance = 135;
    controls.target.set(6, 0, 2);
    controls.update();
    controlsRef.current = controls;

    // Crisp daylight illumination
    scene.add(new THREE.HemisphereLight("#ffffff", "#c7d9f2", 1.15));
    const sun = new THREE.DirectionalLight("#fffbf2", 1.3);
    sun.position.set(38, 72, 34);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -65;
    sun.shadow.camera.right = 65;
    sun.shadow.camera.top = 45;
    sun.shadow.camera.bottom = -45;
    scene.add(sun);

    // Clean campus base ground
    const baseGround = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_WIDTH + 18, WORLD_DEPTH + 18),
      new THREE.MeshStandardMaterial({ color: "#f5f8fd", roughness: 0.92 }),
    );
    baseGround.rotation.x = -Math.PI / 2;
    baseGround.position.y = -0.06;
    baseGround.receiveShadow = true;
    scene.add(baseGround);

    // Real AIT_MASTER_PLAN-Model.pdf blueprint underlay texture
    const loader = new THREE.TextureLoader();
    const bpTex = loader.load(blueprintAsset.url);
    bpTex.colorSpace = THREE.SRGBColorSpace;
    bpTex.anisotropy = 8;
    const blueprintPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_WIDTH, WORLD_DEPTH),
      new THREE.MeshBasicMaterial({ map: bpTex, transparent: true, opacity: 0.84 }),
    );
    blueprintPlane.rotation.x = -Math.PI / 2;
    blueprintPlane.position.y = 0.01;
    blueprintPlaneRef.current = blueprintPlane;
    scene.add(blueprintPlane);

    // Lawns & Tree Plantation extruded low landscape layers
    for (const zone of CAMPUS_ZONES) {
      if (zone.points.length < 3) continue;
      const shape = new THREE.Shape();
      const first = zone.points[0];
      if (!first) continue;
      shape.moveTo(first[0], -first[1]);
      for (let i = 1; i < zone.points.length; i++) {
        const pt = zone.points[i];
        if (pt) shape.lineTo(pt[0], -pt[1]);
      }
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: zone.kind === "forest" ? 0.55 : 0.14,
        bevelEnabled: false,
      });
      const mat = new THREE.MeshStandardMaterial({
        color: zone.color,
        roughness: 0.85,
        transparent: true,
        opacity: 0.42,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.02;
      mesh.receiveShadow = true;
      scene.add(mesh);
    }

    // Campus paved roads & connecting walkways from CAMPUS_EDGES
    const roadGroup = new THREE.Group();
    for (const edge of CAMPUS_EDGES) {
      const a = getNodeById(edge.from);
      const b = getNodeById(edge.to);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const roadWidth = edge.pathType === "main-road" ? 1.15 : 0.55;
      const roadMesh = new THREE.Mesh(
        new THREE.BoxGeometry(roadWidth, 0.09, len),
        new THREE.MeshStandardMaterial({
          color: edge.pathType === "main-road" ? "#475569" : "#94a3b8",
          roughness: 0.85,
        }),
      );
      roadMesh.position.set((a.x + b.x) / 2, 0.05, (a.z + b.z) / 2);
      roadMesh.rotation.y = Math.atan2(dx, dz);
      roadMesh.receiveShadow = true;
      roadGroup.add(roadMesh);
    }
    // Roundabout RA accent circle
    const raNode = getNodeById("n-roundabout");
    if (raNode) {
      const raRing = new THREE.Mesh(
        new THREE.CylinderGeometry(1.15, 1.25, 0.25, 24),
        new THREE.MeshStandardMaterial({ color: "#f97316", roughness: 0.5 }),
      );
      raRing.position.set(raNode.x, 0.14, raNode.z);
      roadGroup.add(raRing);
    }
    scene.add(roadGroup);

    // Colorful 3D AIT campus buildings
    const buildingsGroup = new THREE.Group();
    for (const loc of CAMPUS_LOCATIONS) {
      buildingsGroup.add(buildBuildingMesh(loc));
    }
    scene.add(buildingsGroup);

    // Selected building highlight ring
    const selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.3, 32),
      new THREE.MeshBasicMaterial({
        color: "#7c3aed",
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
    );
    selectionRing.rotation.x = -Math.PI / 2;
    selectionRing.position.y = 0.28;
    selectionRing.visible = false;
    selectionRingRef.current = selectionRing;
    scene.add(selectionRing);

    // Pulsing student location beacon
    const beaconGroup = new THREE.Group();
    const beaconCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 20, 20),
      new THREE.MeshStandardMaterial({
        color: "#0ea5e9",
        emissive: "#0284c7",
        emissiveIntensity: 0.6,
      }),
    );
    beaconCore.position.y = 1.2;
    const beaconHalo = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 2.0, 28),
      new THREE.MeshBasicMaterial({
        color: "#06b6d4",
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      }),
    );
    beaconHalo.rotation.x = -Math.PI / 2;
    beaconHalo.position.y = 0.32;
    beaconHalo.name = "halo";
    beaconGroup.add(beaconCore, beaconHalo);
    userBeaconRef.current = beaconGroup;
    scene.add(beaconGroup);

    // Active Dijkstra route group
    const routeGroup = new THREE.Group();
    routeGroupRef.current = routeGroup;
    scene.add(routeGroup);

    // Pointer click raycasting to select buildings on the 3D map
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(buildingsGroup.children, true);
      const hit = hits[0];
      const locId = hit?.object.userData["locationId"] as string | undefined;
      if (locId) {
        const found = CAMPUS_LOCATIONS.find((l) => l.id === locId);
        if (found) onSelectRef.current(found);
      }
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    // Animation loop + projected 2D label update
    let animId = 0;
    let frameCounter = 0;
    const tmpVec = new THREE.Vector3();

    const animate = (timeMs: number) => {
      animId = requestAnimationFrame(animate);
      controls.update();

      // Pulse student beacon halo
      const t = (timeMs * 0.0018) % 1;
      const halo = beaconGroup.getObjectByName("halo") as THREE.Mesh | undefined;
      if (halo) {
        const s = 0.85 + t * 1.15;
        halo.scale.set(s, s, 1);
        (halo.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.72;
      }

      // Animate directional chevrons along Dijkstra route
      const curve = routeCurveRef.current;
      if (curve && chevronMeshesRef.current.length > 0) {
        const flow = (timeMs * 0.00018) % 1;
        for (const item of chevronMeshesRef.current) {
          const u = (item.offset + flow) % 1;
          const pos = curve.getPointAt(u);
          const tan = curve.getTangentAt(u).normalize();
          item.mesh.position.set(pos.x, 1.05, pos.z);
          item.mesh.lookAt(pos.x + tan.x, 1.05, pos.z + tan.z);
        }
      }

      renderer.render(scene, camera);

      // Project labels every 4 frames for smooth 60fps UI without React churn
      frameCounter++;
      if (frameCounter % 4 === 0 && container) {
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        const camDist = camera.position.distanceTo(controls.target);
        const az = controls.getAzimuthalAngle();
        setCompassAngle(Math.round((az * 180) / Math.PI));

        const nextLabels: ProjectedLabel[] = CAMPUS_LOCATIONS.map((loc) => {
          tmpVec.set(loc.x, loc.height + 1.35, loc.z);
          tmpVec.project(camera);
          const inFront = tmpVec.z < 1;
          const sx = (tmpVec.x * 0.5 + 0.5) * cw;
          const sy = (-tmpVec.y * 0.5 + 0.5) * ch;
          const isSelected = loc.id === selectedIdRef.current;
          const isMajor = MAJOR_IDS.has(loc.id);
          const visible =
            inFront &&
            sx > 16 &&
            sx < cw - 16 &&
            sy > 20 &&
            sy < ch - 20 &&
            (isSelected || isMajor || camDist < 52);
          return {
            id: loc.id,
            text: loc.shortName,
            x: sx,
            y: sy,
            visible,
            isSelected,
            isMajor,
            color: loc.color,
          };
        });
        setLabels(nextLabels);
      }
    };
    animId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // Toggle blueprint ground underlay visibility
  useEffect(() => {
    if (blueprintPlaneRef.current) {
      blueprintPlaneRef.current.visible = showBlueprint;
    }
  }, [showBlueprint]);

  // Sync student location beacon & selection ring
  useEffect(() => {
    const node = getNodeById(currentNodeId);
    if (node && userBeaconRef.current) {
      userBeaconRef.current.position.set(node.x, 0, node.z);
    }
  }, [currentNodeId]);

  useEffect(() => {
    const ring = selectionRingRef.current;
    if (!ring) return;
    const loc = CAMPUS_LOCATIONS.find((l) => l.id === selectedLocationId);
    if (loc) {
      ring.position.set(loc.x, 0.28, loc.z);
      ring.visible = true;
    } else {
      ring.visible = false;
    }
  }, [selectedLocationId]);

  // Rebuild glowing 3D Dijkstra route ribbon & moving chevron arrows
  useEffect(() => {
    const group = routeGroupRef.current;
    if (!group) return;
    while (group.children.length > 0) {
      const child = group.children[0];
      if (child) group.remove(child);
    }
    chevronMeshesRef.current = [];
    routeCurveRef.current = null;

    if (!route || route.nodes.length < 2) return;

    const pts = route.nodes.map((n) => new THREE.Vector3(n.x, 0.52, n.z));
    const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.12);
    routeCurveRef.current = curve;

    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, Math.max(24, route.nodes.length * 14), 0.44, 10, false),
      new THREE.MeshStandardMaterial({
        color: "#6366f1",
        emissive: "#4f46e5",
        emissiveIntensity: 0.45,
        roughness: 0.25,
      }),
    );
    group.add(tube);

    // Animated directional chevron cones along the route
    const arrowCount = Math.min(12, Math.max(4, Math.floor(route.totalUnits / 5)));
    const coneGeo = new THREE.ConeGeometry(0.68, 1.55, 6);
    coneGeo.rotateX(Math.PI / 2);
    const coneMat = new THREE.MeshStandardMaterial({
      color: "#14b8a6",
      emissive: "#0d9488",
      emissiveIntensity: 0.55,
    });

    for (let i = 0; i < arrowCount; i++) {
      const mesh = new THREE.Mesh(coneGeo, coneMat);
      group.add(mesh);
      chevronMeshesRef.current.push({ mesh, offset: i / arrowCount });
    }

    // Focus camera softly toward route midpoint
    const mid = curve.getPointAt(0.5);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(new THREE.Vector3(mid.x, 0, mid.z), 0.55);
      controlsRef.current.update();
    }
  }, [route]);

  const adjustZoom = (factor: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const offset = cam.position.clone().sub(ctrl.target).multiplyScalar(factor);
    if (offset.length() >= 18 && offset.length() <= 135) {
      cam.position.copy(ctrl.target).add(offset);
      ctrl.update();
    }
  };

  const rotateMap = (deltaRad: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const offset = cam.position.clone().sub(ctrl.target);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), deltaRad);
    cam.position.copy(ctrl.target).add(offset);
    ctrl.update();
  };

  const resetView = () => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    cam.position.set(-6, 66, 62);
    ctrl.target.set(6, 0, 2);
    ctrl.update();
  };

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Floating 3D projected building tags */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels.map((lb) =>
          lb.visible ? (
            <button
              key={lb.id}
              type="button"
              onClick={() => {
                const found = CAMPUS_LOCATIONS.find((l) => l.id === lb.id);
                if (found) onSelectLocation(found);
              }}
              style={{
                transform: `translate(-50%, -100%) translate(${lb.x}px, ${lb.y}px)`,
              }}
              className={`pointer-events-auto absolute top-0 left-0 flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-tight transition-shadow ${
                lb.isSelected
                  ? "z-20 bg-primary text-primary-foreground shadow-lg ring-2 ring-background"
                  : "z-10 bg-card/92 text-foreground shadow-sm border border-border/80 hover:border-primary"
              }`}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: lb.isSelected ? "currentColor" : lb.color }}
              />
              <span className="whitespace-nowrap">{lb.text}</span>
            </button>
          ) : null,
        )}
      </div>

      {/* Right-edge 3D navigation controls: Zoom, Rotate, Reset, Blueprint Underlay */}
      <div className="absolute right-3 top-24 z-20 flex flex-col gap-2 sm:right-4">
        <div className="nav-glass flex flex-col overflow-hidden rounded-2xl">
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => adjustZoom(0.8)}
            className="flex h-10 w-10 items-center justify-center text-foreground transition-colors hover:bg-secondary"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => adjustZoom(1.25)}
            className="flex h-10 w-10 items-center justify-center border-t border-border/70 text-foreground transition-colors hover:bg-secondary"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Rotate map"
            onClick={() => rotateMap(Math.PI / 6)}
            className="flex h-10 w-10 items-center justify-center border-t border-border/70 text-foreground transition-colors hover:bg-secondary"
          >
            <RotateCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Reset 3D view"
            onClick={resetView}
            className="flex h-10 w-10 items-center justify-center border-t border-border/70 text-foreground transition-colors hover:bg-secondary"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowBlueprint((v) => !v)}
          aria-label="Toggle AIT blueprint underlay"
          className={`nav-glass flex h-10 w-10 items-center justify-center rounded-2xl transition-colors ${
            showBlueprint ? "text-primary ring-2 ring-primary/30" : "text-muted-foreground"
          }`}
          title={showBlueprint ? "Hide AIT CAD Blueprint Underlay" : "Show AIT CAD Blueprint Underlay"}
        >
          <Layers className="h-4 w-4" />
        </button>

        <div
          className="nav-glass flex h-10 w-10 items-center justify-center rounded-2xl text-primary"
          title="Blueprint Compass Orientation"
        >
          <Compass
            className="h-5 w-5 transition-transform duration-150"
            style={{ transform: `rotate(${-compassAngle + 72}deg)` }}
          />
        </div>
      </div>
    </div>
  );
}