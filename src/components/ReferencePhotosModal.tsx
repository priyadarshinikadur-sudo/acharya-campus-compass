import { useRef, useState } from "react";
import { Camera, CheckCircle2, ImagePlus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CAMPUS_LOCATIONS } from "@/data/ait-campus";
import {
  extractDescriptorFromSource,
  type ReferencePhoto,
} from "@/lib/visual-recognition";

interface ReferencePhotosModalProps {
  photos: ReferencePhoto[];
  onAddPhoto: (photo: ReferencePhoto) => void;
  onDeletePhoto: (id: string) => void;
  onClose: () => void;
}

export function ReferencePhotosModal({
  photos,
  onAddPhoto,
  onDeletePhoto,
  onClose,
}: ReferencePhotosModalProps) {
  const [selectedLocationId, setSelectedLocationId] = useState(
    CAMPUS_LOCATIONS[0]?.id ?? "main-entrance",
  );
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const loc = CAMPUS_LOCATIONS.find((l) => l.id === selectedLocationId);
    if (!loc) return;

    setBusy(true);
    let added = 0;
    try {
      for (const file of Array.from(fileList)) {
        if (!file.type.startsWith("image/")) continue;
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ""));
          reader.onerror = () => reject(new Error("Read failed"));
          reader.readAsDataURL(file);
        });
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error("Image decode failed"));
          el.src = dataUrl;
        });
        const extracted = extractDescriptorFromSource(img);
        if (!extracted) continue;

        onAddPhoto({
          id: `ref-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          locationId: loc.id,
          locationName: loc.name,
          caption: caption.trim() || file.name.replace(/\.[^.]+$/, ""),
          thumbnailDataUrl: extracted.thumbnailDataUrl,
          descriptor: extracted.descriptor,
          addedAt: new Date().toISOString(),
        });
        added++;
      }
      if (added > 0) {
        toast.success(`Indexed ${added} reference photo${added > 1 ? "s" : ""} for ${loc.shortName}`);
        setCaption("");
      }
    } catch {
      toast.error("Could not extract visual features from that image.");
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const photosForSelected = photos.filter((p) => p.locationId === selectedLocationId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-3 backdrop-blur-xs sm:p-6">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border p-4 sm:p-5">
          <div>
            <h2 className="text-lg font-bold text-foreground">
              AIT Campus Reference Photographs
            </h2>
            <p className="text-xs text-muted-foreground">
              Upload multiple angles per building for multi-feature visual localization (color grid + edge orientation + luminance).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reference photo manager"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-muted text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="ref-location-select"
                className="text-xs font-semibold text-muted-foreground"
              >
                AIT Campus Landmark
              </label>
              <select
                id="ref-location-select"
                value={selectedLocationId}
                onChange={(e) => setSelectedLocationId(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-input bg-background px-3 text-sm font-medium text-foreground"
              >
                {CAMPUS_LOCATIONS.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ref-caption" className="text-xs font-semibold text-muted-foreground">
                Angle / Viewpoint Note (optional)
              </label>
              <input
                id="ref-caption"
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="e.g., Facing Main Entrance arch"
                className="mt-1 h-10 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-primary/40 bg-secondary/45 p-4">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => void handleFiles(e.target.files)}
              className="hidden"
            />
            <Button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="nav-cta-gradient rounded-xl"
            >
              <ImagePlus className="mr-2 h-4 w-4" />
              {busy ? "Extracting Visual Features..." : "Upload Reference Photos"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Tip: Add 3–5 photos per landmark from different approach angles for high-confidence matching.
            </p>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold text-foreground">
                Stored Photos ({photosForSelected.length} for selected • {photos.length} total)
              </h3>
              {photosForSelected.length >= 2 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-0.5 text-[11px] font-semibold text-success">
                  <CheckCircle2 className="h-3 w-3" />
                  Multi-angle Ready
                </span>
              )}
            </div>

            {photos.length === 0 ? (
              <div className="flex flex-col items-center rounded-2xl border border-border bg-muted/40 py-8 text-center">
                <Camera className="h-8 w-8 text-muted-foreground/60" />
                <p className="mt-2 text-sm font-semibold text-foreground">
                  No AIT campus photographs uploaded yet
                </p>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                  Saved locally in your browser so live camera matching can compare real frames against your collected campus images without inventing sample data.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {photos.map((photo) => (
                  <div
                    key={photo.id}
                    className="group relative overflow-hidden rounded-2xl border border-border bg-background"
                  >
                    <img
                      src={photo.thumbnailDataUrl}
                      alt={`${photo.locationName} — ${photo.caption}`}
                      className="aspect-[3/2] w-full object-cover"
                    />
                    <div className="p-2">
                      <p className="truncate text-xs font-bold text-foreground">
                        {photo.locationName}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {photo.caption}
                      </p>
                      <p className="mt-1 font-mono text-[10px] text-primary">
                        60D feature vector ready
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete ${photo.caption}`}
                      onClick={() => onDeletePhoto(photo.id)}
                      className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-card/90 text-destructive shadow-sm hover:bg-destructive hover:text-destructive-foreground"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}