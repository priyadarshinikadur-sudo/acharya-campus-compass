import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUp,
  Camera,
  CheckCircle2,
  Compass,
  CornerUpLeft,
  CornerUpRight,
  Footprints,
  MapPin,
  Navigation,
  RefreshCw,
  RotateCcw,
  ScanEye,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  CAMPUS_LOCATIONS,
  getLocationByNodeId,
  getNodeById,
  type CampusLocation,
} from "@/data/ait-campus";
import { getLandmarkPhotoUrl } from "@/data/ait-reference-photos";
import {
  computeRemainingMeters,
  computeShortestRoute,
  findAdjacentOffRouteNode,
  isNodeOffRoute,
  type CampusRoute,
  type TurnDirection,
} from "@/lib/dijkstra";
import {
  LandmarkRecognitionSession,
  extractDescriptorFromSource,
  type RecognitionResult,
  type ReferencePhoto,
} from "@/lib/visual-recognition";

const ARArrowOverlay3D = lazy(() => import("./ARArrowOverlay3D"));

interface LiveARNavigationProps {
  initialRoute: CampusRoute;
  destination: CampusLocation;
  referencePhotos: ReferencePhoto[];
  onUpdateCurrentNode: (nodeId: string) => void;
  onOpenPhotos: () => void;
  onExitToMap: () => void;
  onPickAnotherDestination: () => void;
}

function ManeuverGlyph({ turn }: { turn: TurnDirection }) {
  if (turn === "left" || turn === "slight-left") {
    return <CornerUpLeft className="h-7 w-7" />;
  }
  if (turn === "right" || turn === "slight-right") {
    return <CornerUpRight className="h-7 w-7" />;
  }
  if (turn === "u-turn") {
    return <RotateCcw className="h-7 w-7" />;
  }
  return <ArrowUp className="h-7 w-7" />;
}

export function LiveARNavigation({
  initialRoute,
  destination,
  referencePhotos,
  onUpdateCurrentNode,
  onOpenPhotos,
  onExitToMap,
  onPickAnotherDestination,
}: LiveARNavigationProps) {
  const [route, setRoute] = useState<CampusRoute>(initialRoute);
  const [stepIndex, setStepIndex] = useState(0);
  const [wrongPathNodeId, setWrongPathNodeId] = useState<string | null>(null);
  const [rerouteCount, setRerouteCount] = useState(0);
  const [arrived, setArrived] = useState(false);

  // Camera, WebXR & Sensors
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraState, setCameraState] = useState<"starting" | "live" | "unavailable">("starting");
  const [webXrSupported, setWebXrSupported] = useState<boolean>(false);
  const [deviceHeading, setDeviceHeading] = useState<number | null>(null);
  const [manualHeadingOffset, setManualHeadingOffset] = useState<number>(0);
  const [showSimControls, setShowSimControls] = useState<boolean>(true);
  const [stepCount, setStepCount] = useState<number>(0);

  // Multi-feature visual recognition state
  const sessionRef = useRef(new LandmarkRecognitionSession());
  const [recognition, setRecognition] = useState<RecognitionResult>({
    locationId: null,
    locationName: null,
    confidence: 0,
    secondBestConfidence: 0,
    matchedPhotoCount: 0,
    consensusFrames: 0,
    requiredFrames: 3,
    status: referencePhotos.length === 0 ? "no-references" : "scanning",
  });

  const currentStep = route.steps[Math.min(stepIndex, Math.max(0, route.steps.length - 1))];
  const currentNodeId =
    wrongPathNodeId ?? route.nodeIds[Math.min(stepIndex, route.nodeIds.length - 1)] ?? route.startNodeId;
  const currentNode = getNodeById(currentNodeId);
  const remainingMeters = arrived ? 0 : computeRemainingMeters(route, stepIndex);
  const isFinalLeg = stepIndex >= route.steps.length - 1;

  // Check real WebXR immersive-ar availability (never fake world-anchored AR)
  useEffect(() => {
    const xr = (navigator as Navigator & { xr?: { isSessionSupported?: (mode: string) => Promise<boolean> } }).xr;
    if (xr?.isSessionSupported) {
      xr.isSessionSupported("immersive-ar")
        .then((ok) => setWebXrSupported(Boolean(ok)))
        .catch(() => setWebXrSupported(false));
    }
  }, []);

  // Start live rear smartphone camera (graceful fallback if unavailable/denied)
  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraState("unavailable");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraState("live");
      } catch {
        if (active) setCameraState("unavailable");
      }
    }
    void startCamera();

    return () => {
      active = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Device orientation (compass) & motion (pedometer step impulse) listeners
  useEffect(() => {
    const onOrientation = (e: DeviceOrientationEvent) => {
      const webkitHeading = (e as DeviceOrientationEvent & { webkitCompassHeading?: number })
        .webkitCompassHeading;
      if (typeof webkitHeading === "number" && Number.isFinite(webkitHeading)) {
        setDeviceHeading(Math.round(webkitHeading));
      } else if (typeof e.alpha === "number" && Number.isFinite(e.alpha)) {
        setDeviceHeading(Math.round((360 - e.alpha) % 360));
      }
    };

    let lastStepAt = 0;
    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc) return;
      const mag = Math.hypot(acc.x ?? 0, acc.y ?? 0, acc.z ?? 0);
      const now = Date.now();
      if (mag > 12.2 && now - lastStepAt > 480) {
        lastStepAt = now;
        setStepCount((c) => c + 1);
      }
    };

    window.addEventListener("deviceorientation", onOrientation, true);
    window.addEventListener("devicemotion", onMotion, true);
    return () => {
      window.removeEventListener("deviceorientation", onOrientation, true);
      window.removeEventListener("devicemotion", onMotion, true);
    };
  }, []);

  // Handle a confirmed location update (from live visual recognition or walkthrough step)
  const handlePositionDetected = useCallback(
    (detectedNodeId: string) => {
      onUpdateCurrentNode(detectedNodeId);

      if (detectedNodeId === destination.nodeId) {
        setWrongPathNodeId(null);
        setArrived(true);
        toast.success(`Arrived at ${destination.name}`);
        return;
      }

      if (isNodeOffRoute(detectedNodeId, route)) {
        setWrongPathNodeId(detectedNodeId);
        const offNode = getNodeById(detectedNodeId);
        toast.error(`Wrong path detected near ${offNode?.label ?? "off-route pathway"}`);
        return;
      }

      const idx = route.nodeIds.indexOf(detectedNodeId);
      if (idx >= 0) {
        setWrongPathNodeId(null);
        setStepIndex(idx);
      }
    },
    [destination.name, destination.nodeId, onUpdateCurrentNode, route],
  );

  // Periodic multi-feature frame comparison against stored AIT reference photographs
  useEffect(() => {
    if (cameraState !== "live" || arrived) return;
    if (referencePhotos.length === 0) {
      setRecognition((prev) => ({ ...prev, status: "no-references" }));
      return;
    }

    const interval = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;
      const extracted = extractDescriptorFromSource(video);
      if (!extracted) return;
      const res = sessionRef.current.evaluateFrame(extracted.descriptor, referencePhotos);
      setRecognition(res);

      if (res.status === "confirmed" && res.locationId) {
        const loc = CAMPUS_LOCATIONS.find((l) => l.id === res.locationId);
        if (loc && loc.nodeId !== currentNodeId) {
          handlePositionDetected(loc.nodeId);
        }
      }
    }, 950);

    return () => window.clearInterval(interval);
  }, [cameraState, arrived, referencePhotos, currentNodeId, handlePositionDetected]);

  // Recalculate shortest path via Dijkstra from wrong-path node
  const handleRecalculateFromWrongPath = () => {
    if (!wrongPathNodeId) return;
    const updated = computeShortestRoute(wrongPathNodeId, destination.nodeId);
    if (!updated) {
      toast.error("Could not calculate a return route from this position.");
      return;
    }
    setRoute(updated);
    setStepIndex(0);
    setWrongPathNodeId(null);
    setRerouteCount((c) => c + 1);
    onUpdateCurrentNode(wrongPathNodeId);
    toast.success(`Route recalculated (${updated.steps.length} legs, ~${updated.totalMeters} m)`);
  };

  // Demo Walkthrough controls (explicitly labeled as demo test harness until field-tested on campus)
  const simulateStepForward = () => {
    if (wrongPathNodeId) {
      handleRecalculateFromWrongPath();
      return;
    }
    const nextIdx = stepIndex + 1;
    const nextNodeId = route.nodeIds[nextIdx];
    if (!nextNodeId) {
      handlePositionDetected(destination.nodeId);
      return;
    }
    setStepCount((c) => c + 18);
    handlePositionDetected(nextNodeId);
  };

  const simulateWrongTurn = () => {
    const offNode = findAdjacentOffRouteNode(currentNodeId, route);
    if (!offNode) {
      toast.info("No off-route branch available from this junction.");
      return;
    }
    handlePositionDetected(offNode.id);
  };

  // Heading delta between current pathway bearing and live compass / manual test dial
  const targetBearing = currentStep?.bearingDeg ?? 0;
  const headingDeltaDeg = useMemo(() => {
    if (deviceHeading !== null) {
      let d = ((targetBearing - deviceHeading + 540) % 360) - 180;
      if (d === -180) d = 180;
      return d + manualHeadingOffset;
    }
    return manualHeadingOffset;
  }, [deviceHeading, targetBearing, manualHeadingOffset]);

  // SCREEN 7: DESTINATION ARRIVAL SCREEN
  if (arrived) {
    const arrivalPhoto = getLandmarkPhotoUrl(destination.id, referencePhotos);
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background p-4 sm:p-8">
        <div className="w-full max-w-md overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
          {arrivalPhoto && (
            <div className="relative h-40 w-full overflow-hidden">
              <img
                src={arrivalPhoto}
                alt={`${destination.name} — AIT Chikkamagaluru`}
                className="h-full w-full object-cover"
              />
            </div>
          )}
          <div className="nav-arrival-gradient p-7 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-background/20 backdrop-blur-sm">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <p className="mt-4 font-mono text-xs font-semibold tracking-widest uppercase opacity-90">
              ARRIVED AT DESTINATION
            </p>
            <h1 className="mt-1 text-3xl font-bold">{destination.name}</h1>
            <p className="mt-2 text-sm opacity-92">
              {destination.departments.join(" • ")}
            </p>
          </div>

          <div className="space-y-4 p-6">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-secondary/75 p-3">
                <p className="font-mono text-base font-bold text-primary">
                  ~{route.totalMeters} m
                </p>
                <p className="text-[11px] text-muted-foreground">Route length</p>
              </div>
              <div className="rounded-2xl bg-secondary/75 p-3">
                <p className="font-mono text-base font-bold text-teal">{route.steps.length}</p>
                <p className="text-[11px] text-muted-foreground">Waypoints</p>
              </div>
              <div className="rounded-2xl bg-accent/80 p-3">
                <p className="font-mono text-base font-bold text-violet">{rerouteCount}</p>
                <p className="text-[11px] text-muted-foreground">Reroutes</p>
              </div>
            </div>

            <p className="rounded-2xl bg-muted/70 p-3 text-xs text-muted-foreground">
              {destination.description}
            </p>

            <div className="flex flex-col gap-2.5">
              <Button
                size="lg"
                onClick={onPickAnotherDestination}
                className="nav-cta-gradient h-12 rounded-2xl text-sm font-bold"
              >
                <Navigation className="mr-2 h-4 w-4" />
                Navigate to Another Destination
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={onExitToMap}
                className="h-11 rounded-2xl text-sm font-semibold"
              >
                Back to 3D Campus Map
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const wrongNode = wrongPathNodeId ? getNodeById(wrongPathNodeId) : null;
  const wrongLoc = wrongPathNodeId ? getLocationByNodeId(wrongPathNodeId) : undefined;
  const currentLoc = getLocationByNodeId(currentNodeId);
  const previewPhotoUrl =
    (currentLoc ? getLandmarkPhotoUrl(currentLoc.id, referencePhotos) : undefined) ??
    getLandmarkPhotoUrl("bgs-1", referencePhotos) ??
    getLandmarkPhotoUrl(destination.id, referencePhotos);

  // SCREENS 5 & 6: LIVE AR CAMERA NAVIGATION + WRONG-PATH REROUTING
  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-foreground text-ar-foreground">
      {/* Live Smartphone Camera Layer */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 h-full w-full object-cover ${
          cameraState === "live" ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Honest fallback viewport when camera permission is denied or desktop has no webcam */}
      {cameraState !== "live" && (
        <div className="nav-hero-gradient absolute inset-0">
          {previewPhotoUrl && (
            <>
              <img
                src={previewPhotoUrl}
                alt="AIT campus reference view"
                className="h-full w-full object-cover opacity-75"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-foreground/55 via-foreground/15 to-foreground/70" />
            </>
          )}
        </div>
      )}

      {/* Three.js Perspective 3D AR Pathway Arrows */}
      <Suspense fallback={null}>
        <ARArrowOverlay3D
          turnAngleDeg={currentStep?.turnAngleDeg ?? 0}
          turnDirection={currentStep?.turn ?? "straight"}
          headingDeltaDeg={headingDeltaDeg}
          isWrongPath={Boolean(wrongPathNodeId)}
          isFinalLeg={isFinalLeg}
        />
      </Suspense>

      {/* TOP HUD: Maneuver Banner + AR Mode & Visual Recognition Status */}
      <div className="relative z-20 space-y-2.5 p-3 sm:mx-auto sm:w-full sm:max-w-xl sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="nav-ar-hud inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-semibold">
            <span
              className={`h-2 w-2 rounded-full ${
                webXrSupported ? "bg-success" : "bg-warning"
              }`}
            />
            {webXrSupported
              ? "WebXR ARCore Supported"
              : "Camera + Sensor 3D Overlay (Non-SLAM)"}
          </div>

          <button
            type="button"
            onClick={onExitToMap}
            aria-label="Exit AR navigation"
            className="nav-ar-hud flex h-9 w-9 items-center justify-center rounded-full hover:bg-background/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* SCREEN 6: WRONG-PATH & REROUTING OVERLAY BANNER */}
        {wrongPathNodeId ? (
          <div className="nav-wrong-banner rounded-3xl p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-background/20">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-mono text-xs font-bold tracking-wider uppercase">
                  WRONG PATH DETECTED
                </p>
                <h2 className="mt-0.5 text-lg font-bold leading-snug">
                  Off planned route near {wrongLoc?.name ?? wrongNode?.label ?? "side pathway"}
                </h2>
                <p className="mt-1 text-xs opacity-92">
                  Recalculate shortest path via Dijkstra from your newly identified AIT position to reach {destination.shortName}.
                </p>
                <Button
                  size="sm"
                  onClick={handleRecalculateFromWrongPath}
                  className="mt-3 h-10 rounded-xl bg-card px-4 text-xs font-bold text-destructive hover:bg-card/90"
                >
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                  Recalculate Route & Update AR Arrows
                </Button>
              </div>
            </div>
          </div>
        ) : (
          /* Primary Next-Turn AR Direction Card */
          <div className="nav-ar-hud flex items-center gap-3.5 rounded-3xl p-4">
            <div className="nav-cta-gradient flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl">
              <ManeuverGlyph turn={currentStep?.turn ?? "straight"} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-xl font-bold text-teal">
                  ~{currentStep?.distanceMeters ?? 0} m
                </span>
                <span className="text-xs font-medium opacity-75">to next waypoint</span>
              </div>
              <p className="mt-0.5 text-sm font-semibold leading-snug">
                {currentStep?.instruction ?? `Continue to ${destination.name}`}
              </p>
            </div>
          </div>
        )}

        {/* Visual Landmark Recognition & Compass Telemetry Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onOpenPhotos}
            className="nav-ar-hud inline-flex items-center gap-2 rounded-2xl px-3 py-1.5 text-[11px] font-medium"
          >
            <ScanEye className="h-3.5 w-3.5 text-teal" />
            {recognition.status === "no-references" ? (
              <span>No campus photos uploaded — tap to add</span>
            ) : (
              <span>
                {referencePhotos.length} AIT Photos Indexed • Match{" "}
                {Math.round(recognition.confidence * 100)}% ({recognition.consensusFrames}/
                {recognition.requiredFrames})
              </span>
            )}
          </button>

          <div className="nav-ar-hud inline-flex items-center gap-2 rounded-2xl px-3 py-1.5 font-mono text-[11px]">
            <Compass className="h-3.5 w-3.5 text-primary" />
            <span>
              HDG {deviceHeading !== null ? `${deviceHeading}°` : "Manual"} • Steps {stepCount}
            </span>
          </div>
        </div>
      </div>

      {/* Floating Destination Marker Badge in upper-center AR view */}
      <div className="pointer-events-none relative z-20 mt-2 flex flex-col items-center gap-2 px-4">
        {!wrongPathNodeId && (
          <div className="nav-ar-hud inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold">
            <MapPin className="h-3.5 w-3.5 text-violet" />
            <span>{destination.shortName}</span>
            <span className="font-mono text-teal">~{remainingMeters} m</span>
          </div>
        )}
        {cameraState !== "live" && (
          <div className="inline-flex items-center gap-2 rounded-full bg-foreground/28 px-3.5 py-1 text-[11px] font-medium text-ar-foreground backdrop-blur-sm">
            <Camera className="h-3.5 w-3.5 opacity-90" />
            <span>
              {cameraState === "starting"
                ? "Starting rear camera..."
                : "Camera unavailable — AIT reference photo preview active"}
            </span>
          </div>
        )}
      </div>

      {/* Spacer pushing bottom navigation card & test controls to bottom */}
      <div className="flex-1" />

      {/* BOTTOM HUD: Remaining Distance + Field-Test / Walkthrough Controls */}
      <div className="relative z-20 space-y-2.5 p-3 sm:mx-auto sm:w-full sm:max-w-xl sm:p-4">
        {showSimControls && (
          <div className="nav-ar-hud rounded-3xl p-3.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-teal">
                Demo Walkthrough Controls (awaiting live campus field test)
              </span>
              <button
                type="button"
                onClick={() => setShowSimControls(false)}
                className="opacity-70 hover:opacity-100"
              >
                Hide
              </button>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <Button
                size="sm"
                onClick={simulateStepForward}
                className="nav-teal-gradient h-9 rounded-xl text-xs font-bold"
              >
                <Footprints className="mr-1.5 h-3.5 w-3.5" />
                {wrongPathNodeId ? "Reroute Now" : "Walk to Next Point"}
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={simulateWrongTurn}
                disabled={Boolean(wrongPathNodeId)}
                className="h-9 rounded-xl text-xs font-bold"
              >
                <AlertTriangle className="mr-1.5 h-3.5 w-3.5" />
                Simulate Wrong Turn
              </Button>
            </div>

            <div className="mt-2.5 flex items-center gap-2 text-[11px]">
              <span className="shrink-0 opacity-80">Turn Camera Yaw:</span>
              <input
                type="range"
                min={-60}
                max={60}
                value={manualHeadingOffset}
                onChange={(e) => setManualHeadingOffset(Number(e.target.value))}
                aria-label="Simulate compass heading offset"
                className="h-1.5 flex-1 accent-teal"
              />
              <span className="w-10 text-right font-mono">{manualHeadingOffset}°</span>
            </div>
          </div>
        )}

        <div className="nav-ar-hud flex items-center justify-between gap-3 rounded-3xl p-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider opacity-75">
              At: {currentNode?.label ?? "Campus Pathway"}
            </p>
            <h3 className="truncate text-base font-bold">
              {destination.name}
            </h3>
            <p className="mt-0.5 font-mono text-xs text-teal">
              ~{remainingMeters} m remaining • Leg {Math.min(stepIndex + 1, route.steps.length)}/
              {Math.max(1, route.steps.length)}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {!showSimControls && (
              <button
                type="button"
                onClick={() => setShowSimControls(true)}
                aria-label="Show walkthrough test controls"
                className="flex h-10 w-10 items-center justify-center rounded-2xl bg-background/15 hover:bg-background/25"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={onExitToMap}
              className="h-10 rounded-2xl border-ar-border bg-background/12 text-xs font-semibold text-ar-foreground hover:bg-background/25"
            >
              3D Map
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}