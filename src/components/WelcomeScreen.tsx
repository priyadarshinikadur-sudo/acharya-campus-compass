import { ArrowRight, Camera, Compass, MapPin, Navigation, Search } from "lucide-react";
import blueprintAsset from "@/assets/ait-blueprint-map.png.asset.json";
import { Button } from "@/components/ui/button";
import { CAMPUS_LOCATIONS } from "@/data/ait-campus";

interface WelcomeScreenProps {
  referencePhotoCount: number;
  onOpenMap: () => void;
  onOpenSearch: () => void;
  onOpenQuickDemoRoute: () => void;
  onOpenPhotos: () => void;
}

export function WelcomeScreen({
  referencePhotoCount,
  onOpenMap,
  onOpenSearch,
  onOpenQuickDemoRoute,
  onOpenPhotos,
}: WelcomeScreenProps) {
  return (
    <div className="min-h-screen bg-background">
      <section className="nav-hero-gradient relative overflow-hidden px-4 pb-12 pt-10 sm:px-8 sm:pb-16 sm:pt-14">
        <div className="mx-auto max-w-5xl">
          <p className="inline-flex items-center gap-2 rounded-full bg-background/15 px-3.5 py-1.5 text-xs font-semibold tracking-wide backdrop-blur-sm">
            <Compass className="h-3.5 w-3.5" />
            ADICHUNCHANAGIRI INSTITUTE OF TECHNOLOGY • CHIKKAMAGALURU
          </p>

          <div className="mt-6 grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
                AIT Real-Time AR Campus Navigation
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed opacity-92 sm:text-lg">
                Navigate the real AIT Chikkamagaluru campus in interactive 3D with Dijkstra shortest-path routing, live camera AR directional arrows, wrong-turn rerouting, and visual landmark matching.
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                <Button
                  size="lg"
                  onClick={onOpenMap}
                  className="h-12 rounded-2xl bg-card px-6 text-base font-semibold text-primary shadow-lg hover:bg-card/92"
                >
                  <Navigation className="mr-2 h-4 w-4" />
                  Explore 3D Campus Map
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  onClick={onOpenQuickDemoRoute}
                  className="h-12 rounded-2xl border-primary-foreground/35 bg-primary-foreground/12 px-5 text-base font-semibold text-primary-foreground hover:bg-primary-foreground/22"
                >
                  Main Gate to Admin Block
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-3xl border border-primary-foreground/25 bg-card/95 p-3 text-foreground shadow-2xl">
                <img
                  src={blueprintAsset.url}
                  alt="Adichunchanagiri Institute of Technology Master Plan Blueprint"
                  className="aspect-[16/10] w-full rounded-2xl border border-border object-cover"
                />
                <div className="mt-3 flex items-center justify-between px-1 text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    Mapped from AIT Master Plan PDF
                  </span>
                  <span className="font-mono font-medium text-primary">
                    {CAMPUS_LOCATIONS.length} Real Landmarks
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-8 sm:px-8 sm:py-10">
        <div className="grid gap-4 sm:grid-cols-3">
          <button
            type="button"
            onClick={onOpenSearch}
            className="nav-glass group flex flex-col items-start rounded-3xl p-5 text-left transition-transform hover:-translate-y-0.5"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/12 text-primary">
              <Search className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-foreground">Search Campus Destinations</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Find Admin Block, A–E Blocks, BGS-1 & BGS-2, Library, Canteen, Seminar Hall, Hostels, and Gates.
            </p>
          </button>

          <button
            type="button"
            onClick={onOpenMap}
            className="nav-glass group flex flex-col items-start rounded-3xl p-5 text-left transition-transform hover:-translate-y-0.5"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal/15 text-teal">
              <MapPin className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-foreground">3D Map & Dijkstra Routing</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Zoom, rotate, and pan the colorful 3D campus layout with live shortest walking routes along real roads.
            </p>
          </button>

          <button
            type="button"
            onClick={onOpenPhotos}
            className="nav-glass group flex flex-col items-start rounded-3xl p-5 text-left transition-transform hover:-translate-y-0.5"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet/12 text-violet">
              <Camera className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-foreground">
              Campus Reference Photos ({referencePhotoCount})
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Upload collected AIT campus photos per landmark to enable multi-feature camera recognition.
            </p>
          </button>
        </div>
      </section>
    </div>
  );
}