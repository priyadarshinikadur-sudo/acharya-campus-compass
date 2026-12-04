import { useMemo, useState } from "react";
import { ArrowLeft, Building2, Compass, MapPin, Search, X } from "lucide-react";
import {
  CAMPUS_LOCATIONS,
  type CampusLocation,
  type LocationCategory,
} from "@/data/ait-campus";

interface SearchDestinationPanelProps {
  currentNodeId: string;
  onSelectDestination: (location: CampusLocation) => void;
  onClose: () => void;
}

const CATEGORIES: Array<{ id: LocationCategory | "all"; label: string }> = [
  { id: "all", label: "All AIT Locations" },
  { id: "academic", label: "Academic Blocks" },
  { id: "admin", label: "Admin" },
  { id: "facility", label: "Facilities" },
  { id: "hostel", label: "Hostels" },
  { id: "gate", label: "Gates" },
  { id: "sports", label: "Sports" },
  { id: "parking", label: "Parking" },
];

export function SearchDestinationPanel({
  currentNodeId,
  onSelectDestination,
  onClose,
}: SearchDestinationPanelProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<LocationCategory | "all">("all");

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CAMPUS_LOCATIONS.filter((loc) => {
      if (category !== "all" && loc.category !== category) return false;
      if (!q) return true;
      const haystack = [
        loc.name,
        loc.shortName,
        loc.description,
        ...loc.departments,
        ...loc.keywords,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [query, category]);

  const showsInteriorNotice = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (
      q.includes("washroom") ||
      q.includes("toilet") ||
      q.includes("restroom") ||
      q.includes("room") ||
      /\b[0-9]{3}\b/.test(q)
    );
  }, [query]);

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-background sm:p-6">
      <div className="mx-auto flex h-full w-full max-w-2xl flex-col overflow-hidden bg-card sm:rounded-3xl sm:border sm:border-border sm:shadow-2xl">
        <div className="border-b border-border p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to campus map"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-muted text-foreground transition-colors hover:bg-secondary"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoFocus
                placeholder="Search Admin Block, CSE, Library, Canteen, BGS-1..."
                className="h-11 w-full rounded-2xl border border-input bg-background pl-10 pr-10 text-sm text-foreground outline-none ring-primary/30 focus:border-primary focus:ring-2"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  category === cat.id
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:bg-secondary hover:text-secondary-foreground"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          {showsInteriorNotice && (
            <div className="mb-3 rounded-2xl border border-primary/25 bg-secondary/70 p-3.5 text-xs text-secondary-foreground">
              Interior classroom numbers, lab rooms, and washroom floor coordinates are not listed in the exterior AIT Master Plan PDF. Select the destination block below to navigate to its entrance — room-level records can be added once provided.
            </div>
          )}

          {results.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Compass className="h-10 w-10 text-muted-foreground/60" />
              <p className="mt-3 text-sm font-semibold text-foreground">
                No matching AIT campus location found
              </p>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                Only real buildings and departments from your AIT Master Plan blueprint are indexed. Try searching "Admin Block", "D-Block", "CSE", "Library", or "Canteen".
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {results.map((loc) => {
                const isHere = loc.nodeId === currentNodeId;
                return (
                  <li key={loc.id}>
                    <button
                      type="button"
                      onClick={() => onSelectDestination(loc)}
                      className="flex w-full items-start gap-3.5 rounded-2xl border border-border/70 bg-background/70 p-3.5 text-left transition-all hover:border-primary/50 hover:bg-secondary/50"
                    >
                      <div
                        className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-primary-foreground shadow-sm"
                        style={{ backgroundColor: loc.color }}
                      >
                        <Building2 className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-foreground">
                            {loc.name}
                          </span>
                          {isHere ? (
                            <span className="shrink-0 rounded-full bg-teal/15 px-2 py-0.5 text-[11px] font-semibold text-teal">
                              Current
                            </span>
                          ) : (
                            <MapPin className="h-4 w-4 shrink-0 text-primary" />
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                          {loc.departments.join(" • ")}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}