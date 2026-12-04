import {
  ArrowUp,
  Camera,
  Clock,
  CornerUpLeft,
  CornerUpRight,
  Footprints,
  MapPin,
  Navigation,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CAMPUS_LOCATIONS,
  type CampusLocation,
} from "@/data/ait-campus";
import { getLandmarkPhotoUrl } from "@/data/ait-reference-photos";
import type { CampusRoute, TurnDirection } from "@/lib/dijkstra";
import type { ReferencePhoto } from "@/lib/visual-recognition";

interface RoutePreviewSheetProps {
  originNodeId: string;
  destination: CampusLocation;
  route: CampusRoute | null;
  referencePhotos: ReferencePhoto[];
  onChangeOriginNode: (nodeId: string) => void;
  onStartARNavigation: () => void;
  onClose: () => void;
}

function TurnIcon({ turn }: { turn: TurnDirection }) {
  if (turn === "left" || turn === "slight-left") {
    return <CornerUpLeft className="h-4 w-4 text-primary" />;
  }
  if (turn === "right" || turn === "slight-right") {
    return <CornerUpRight className="h-4 w-4 text-violet" />;
  }
  return <ArrowUp className="h-4 w-4 text-teal" />;
}

export function RoutePreviewSheet({
  originNodeId,
  destination,
  route,
  referencePhotos,
  onChangeOriginNode,
  onStartARNavigation,
  onClose,
}: RoutePreviewSheetProps) {
  const isSamePoint = originNodeId === destination.nodeId;
  const destinationPhoto = getLandmarkPhotoUrl(destination.id, referencePhotos);

  return (
    <div className="nav-glass pointer-events-auto w-full max-w-md overflow-hidden rounded-3xl">
      {destinationPhoto && (
        <div className="relative h-28 w-full overflow-hidden border-b border-border/70">
          <img
            src={destinationPhoto}
            alt={`${destination.name} — AIT Chikkamagaluru`}
            className="h-full w-full object-cover"
          />
          <span className="nav-ar-hud absolute bottom-2 left-3 rounded-full px-2.5 py-0.5 text-[10px] font-semibold">
            Real AIT Campus Photo
          </span>
        </div>
      )}
      <div className="flex items-start justify-between gap-3 border-b border-border/70 p-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="h-3 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: destination.color }}
            />
            <h2 className="truncate text-lg font-bold text-foreground">{destination.name}</h2>
          </div>
          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
            {destination.departments.join(" • ")}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close route preview"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-3 p-4">
        {/* Starting Point Selector */}
        <div className="flex items-center gap-2 rounded-2xl border border-border bg-background/80 px-3 py-2">
          <MapPin className="h-4 w-4 shrink-0 text-teal" />
          <label htmlFor="origin-select" className="text-xs font-semibold text-muted-foreground">
            Start:
          </label>
          <select
            id="origin-select"
            value={originNodeId}
            onChange={(e) => onChangeOriginNode(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-foreground outline-none"
          >
            {CAMPUS_LOCATIONS.map((loc) => (
              <option key={loc.id} value={loc.nodeId}>
                {loc.name}
              </option>
            ))}
          </select>
        </div>

        {/* Dijkstra Shortest Path Metrics */}
        {route && !isSamePoint ? (
          <>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-secondary/75 p-2.5 text-center">
                <div className="flex items-center justify-center gap-1 font-mono text-sm font-bold text-primary">
                  <Footprints className="h-3.5 w-3.5" />
                  ~{route.totalMeters} m
                </div>
                <p className="mt-0.5 text-[10px] font-medium text-muted-foreground">
                  Est. distance
                </p>
              </div>
              <div className="rounded-2xl bg-secondary/75 p-2.5 text-center">
                <div className="flex items-center justify-center gap-1 font-mono text-sm font-bold text-teal">
                  <Clock className="h-3.5 w-3.5" />
                  {route.estimatedWalkMinutes} min
                </div>
                <p className="mt-0.5 text-[10px] font-medium text-muted-foreground">
                  Walk time
                </p>
              </div>
              <div className="rounded-2xl bg-accent/80 p-2.5 text-center">
                <div className="flex items-center justify-center gap-1 font-mono text-sm font-bold text-violet">
                  <Navigation className="h-3.5 w-3.5" />
                  {route.steps.length} legs
                </div>
                <p className="mt-0.5 text-[10px] font-medium text-muted-foreground">
                  Dijkstra path
                </p>
              </div>
            </div>

            {/* Compact turn-by-turn preview */}
            <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-2xl border border-border/70 bg-background/70 p-2.5">
              {route.steps.map((step) => (
                <div key={step.index} className="flex items-center gap-2 text-xs">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-card shadow-xs">
                    <TurnIcon turn={step.turn} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-foreground">
                    {step.instruction}
                  </span>
                </div>
              ))}
            </div>

            <p className="text-[11px] text-muted-foreground">
              Distances are estimated from the AIT CAD blueprint geometry (no printed metric scale bar).
            </p>

            <Button
              size="lg"
              onClick={onStartARNavigation}
              className="nav-cta-gradient h-12 w-full rounded-2xl text-sm font-bold tracking-wide"
            >
              <Camera className="mr-2 h-4 w-4" />
              START NAVIGATION
            </Button>
          </>
        ) : (
          <div className="rounded-2xl bg-muted/80 p-3.5 text-center text-xs text-muted-foreground">
            {isSamePoint
              ? "Your current starting point is already this destination. Pick another start or destination."
              : "No walking route available between these nodes."}
          </div>
        )}
      </div>
    </div>
  );
}