import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Camera, Compass, Home, MapPin, Search } from "lucide-react";
import {
  CAMPUS_LOCATIONS,
  getLocationById,
  getNodeById,
  type CampusLocation,
} from "@/data/ait-campus";
import { INITIAL_AIT_REFERENCE_PHOTOS } from "@/data/ait-reference-photos";
import { computeShortestRoute } from "@/lib/dijkstra";
import {
  loadReferencePhotos,
  saveReferencePhotos,
  type ReferencePhoto,
} from "@/lib/visual-recognition";
import { WelcomeScreen } from "./WelcomeScreen";
import { SearchDestinationPanel } from "./SearchDestinationPanel";
import { RoutePreviewSheet } from "./RoutePreviewSheet";
import { LiveARNavigation } from "./LiveARNavigation";
import { ReferencePhotosModal } from "./ReferencePhotosModal";

const CampusMap3D = lazy(() => import("./CampusMap3D"));

type ScreenMode = "welcome" | "map" | "search" | "ar";

export function CampusNavigationApp() {
  const [screen, setScreen] = useState<ScreenMode>("welcome");
  const [hydrated, setHydrated] = useState(false);
  const [currentNodeId, setCurrentNodeId] = useState<string>("n-main-gate");
  const [selectedDestinationId, setSelectedDestinationId] = useState<string | null>(null);
  const [photosOpen, setPhotosOpen] = useState(false);
  const [referencePhotos, setReferencePhotos] = useState<ReferencePhoto[]>([]);

  useEffect(() => {
    setHydrated(true);
    setReferencePhotos(loadReferencePhotos(INITIAL_AIT_REFERENCE_PHOTOS));
  }, []);

  const selectedDestination = useMemo(
    () => (selectedDestinationId ? getLocationById(selectedDestinationId) ?? null : null),
    [selectedDestinationId],
  );

  const activeRoute = useMemo(() => {
    if (!selectedDestination) return null;
    return computeShortestRoute(currentNodeId, selectedDestination.nodeId);
  }, [currentNodeId, selectedDestination]);

  const currentNode = getNodeById(currentNodeId);

  const handleAddPhoto = (photo: ReferencePhoto) => {
    setReferencePhotos((prev) => {
      const next = [...prev, photo];
      saveReferencePhotos(next);
      return next;
    });
  };

  const handleDeletePhoto = (id: string) => {
    setReferencePhotos((prev) => {
      const next = prev.filter((p) => p.id !== id);
      saveReferencePhotos(next);
      return next;
    });
  };

  const handleSelectLocation = (loc: CampusLocation) => {
    setSelectedDestinationId(loc.id);
    setScreen("map");
  };

  const handleOpenQuickDemoRoute = () => {
    setCurrentNodeId("n-main-gate");
    setSelectedDestinationId("admin-block");
    setScreen("map");
  };

  return (
    <>
      {screen === "welcome" ? (
        <WelcomeScreen
          referencePhotoCount={referencePhotos.length}
          onOpenMap={() => setScreen("map")}
          onOpenSearch={() => setScreen("search")}
          onOpenQuickDemoRoute={handleOpenQuickDemoRoute}
          onOpenPhotos={() => setPhotosOpen(true)}
        />
      ) : (
        <div className="relative h-dvh w-screen overflow-hidden bg-background">
          {/* Interactive 3D AIT Campus Map (client-only WebGL) */}
          {hydrated ? (
            <Suspense
              fallback={
                <div className="flex h-full w-full items-center justify-center text-sm font-medium text-muted-foreground">
                  Loading 3D AIT Campus Blueprint...
                </div>
              }
            >
              <CampusMap3D
                currentNodeId={currentNodeId}
                selectedLocationId={selectedDestinationId}
                route={activeRoute}
                onSelectLocation={handleSelectLocation}
              />
            </Suspense>
          ) : (
            <div className="flex h-full w-full items-center justify-center text-sm font-medium text-muted-foreground">
              Preparing AIT 3D Campus Map...
            </div>
          )}

          {/* Top floating search & quick-navigation bar */}
          <header className="pointer-events-none absolute inset-x-0 top-0 z-30 p-3 sm:p-4">
            <div className="mx-auto flex max-w-4xl items-center gap-2">
              <button
                type="button"
                onClick={() => setScreen("welcome")}
                aria-label="Back to welcome screen"
                className="nav-glass pointer-events-auto flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-primary transition-colors hover:bg-secondary"
              >
                <Home className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() => setScreen("search")}
                className="nav-glass pointer-events-auto flex h-12 min-w-0 flex-1 items-center gap-3 rounded-2xl px-4 text-left transition-colors hover:border-primary/50"
              >
                <Search className="h-4 w-4 shrink-0 text-primary" />
                <span className="truncate text-sm font-medium text-muted-foreground">
                  {selectedDestination
                    ? `Route to ${selectedDestination.name}`
                    : "Search AIT buildings, departments, library, canteen..."}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPhotosOpen(true)}
                aria-label="Manage campus reference photographs"
                className="nav-glass pointer-events-auto relative flex h-12 items-center gap-2 rounded-2xl px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
              >
                <Camera className="h-4 w-4 text-violet" />
                <span className="hidden sm:inline">Campus Photos</span>
                <span className="rounded-full bg-violet/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-violet">
                  {referencePhotos.length}
                </span>
              </button>
            </div>
          </header>

          {/* Bottom floating Route Preview Sheet OR Quick Destination Strip */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col items-center p-3 sm:items-start sm:p-5">
            {selectedDestination ? (
              <RoutePreviewSheet
                originNodeId={currentNodeId}
                destination={selectedDestination}
                route={activeRoute}
                referencePhotos={referencePhotos}
                onChangeOriginNode={setCurrentNodeId}
                onStartARNavigation={() => {
                  if (activeRoute && currentNodeId !== selectedDestination.nodeId) {
                    setScreen("ar");
                  }
                }}
                onClose={() => setSelectedDestinationId(null)}
              />
            ) : (
              <div className="nav-glass pointer-events-auto w-full max-w-2xl rounded-3xl p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-beacon absolute inline-flex h-full w-full rounded-full bg-teal" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-primary" />
                    </span>
                    <span>You are at:</span>
                    <select
                      aria-label="Current campus location"
                      value={currentNodeId}
                      onChange={(e) => setCurrentNodeId(e.target.value)}
                      className="rounded-lg bg-secondary px-2 py-1 text-xs font-bold text-primary outline-none"
                    >
                      {CAMPUS_LOCATIONS.map((loc) => (
                        <option key={loc.id} value={loc.nodeId}>
                          {loc.shortName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Compass className="h-3.5 w-3.5 text-teal" />
                    Tap any 3D building or pick below
                  </span>
                </div>

                <div className="mt-3 flex gap-2 overflow-x-auto pb-0.5">
                  {[
                    "admin-block",
                    "d-block",
                    "bgs-1",
                    "central-library",
                    "canteen",
                    "bgs-2",
                    "boys-senior-hostel",
                  ].map((id) => {
                    const loc = getLocationById(id);
                    if (!loc) return null;
                    return (
                      <button
                        key={loc.id}
                        type="button"
                        onClick={() => handleSelectLocation(loc)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
                      >
                        <MapPin className="h-3 w-3" style={{ color: loc.color }} />
                        {loc.shortName}
                      </button>
                    );
                  })}
                </div>

                {currentNode && (
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    AIT Chikkamagaluru 3D Blueprint • Drag to rotate, pinch/scroll to zoom, right-drag to pan.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Screen 3: Search Destination Overlay */}
          {screen === "search" && (
            <SearchDestinationPanel
              currentNodeId={currentNodeId}
              onSelectDestination={handleSelectLocation}
              onClose={() => setScreen("map")}
            />
          )}

          {/* Screens 5, 6, 7: Live AR Camera Navigation, Wrong-Path Rerouting & Arrival */}
          {screen === "ar" && activeRoute && selectedDestination && (
            <LiveARNavigation
              initialRoute={activeRoute}
              destination={selectedDestination}
              referencePhotos={referencePhotos}
              onUpdateCurrentNode={setCurrentNodeId}
              onOpenPhotos={() => setPhotosOpen(true)}
              onExitToMap={() => setScreen("map")}
              onPickAnotherDestination={() => {
                setSelectedDestinationId(null);
                setScreen("search");
              }}
            />
          )}
        </div>
      )}

      {photosOpen && (
        <ReferencePhotosModal
          photos={referencePhotos}
          onAddPhoto={handleAddPhoto}
          onDeletePhoto={handleDeletePhoto}
          onClose={() => setPhotosOpen(false)}
        />
      )}
    </>
  );
}