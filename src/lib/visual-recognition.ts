/**
 * Multi-feature visual landmark recognition engine for AIT Campus Reference Photographs.
 * Extracts spatial color grid + Sobel edge-orientation (HOG) + luminance contrast descriptors
 * and enforces multi-frame temporal consensus so a single random match never triggers localization.
 */

export interface VisualDescriptor {
  /** 4x3 RGB spatial grid (36 floats) */
  colorGrid: number[];
  /** 8-bin gradient orientation histogram (8 floats, L2 normalized) */
  edgeOrientation: number[];
  /** 4x4 normalized luminance contrast grid (16 floats) */
  structureGrid: number[];
}

export interface ReferencePhoto {
  id: string;
  locationId: string;
  locationName: string;
  caption: string;
  thumbnailDataUrl: string;
  descriptor: VisualDescriptor;
  addedAt: string;
}

export interface RecognitionResult {
  locationId: string | null;
  locationName: string | null;
  confidence: number;
  secondBestConfidence: number;
  matchedPhotoCount: number;
  consensusFrames: number;
  requiredFrames: number;
  status: "no-references" | "scanning" | "low-confidence" | "confirmed";
}

const STORAGE_KEY = "ait-ar-campus-reference-photos-v1";
export const CONFIDENCE_THRESHOLD = 0.68;
export const MARGIN_THRESHOLD = 0.035;
export const CONSENSUS_REQUIRED_FRAMES = 3;

export function loadReferencePhotos(defaults: ReferencePhoto[] = []): ReferencePhoto[] {
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return defaults;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ReferencePhoto[]) : defaults;
  } catch {
    return defaults;
  }
}

export function saveReferencePhotos(photos: ReferencePhoto[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(photos));
  } catch {
    // Storage quota exceeded: keep newest photos
    const trimmed = photos.slice(-24);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  }
}

/** Extract multi-feature visual descriptor from RGBA ImageData (expects 48x36 downsampled frame). */
export function extractDescriptorFromImageData(imageData: ImageData): VisualDescriptor {
  const { width, height, data } = imageData;

  // 1. 4x3 spatial color grid (36 values)
  const colorGrid = new Array<number>(36).fill(0);
  const cellCounts = new Array<number>(12).fill(0);

  // 2. Grayscale buffer for edges + luminance structure
  const gray = new Float32Array(width * height);

  for (let y = 0; y < height; y++) {
    const cy = Math.min(2, Math.floor((y / height) * 3));
    for (let x = 0; x < width; x++) {
      const cx = Math.min(3, Math.floor((x / width) * 4));
      const idx = (y * width + x) * 4;
      const r = (data[idx] ?? 0) / 255;
      const g = (data[idx + 1] ?? 0) / 255;
      const b = (data[idx + 2] ?? 0) / 255;
      const cell = cy * 4 + cx;
      colorGrid[cell * 3] = (colorGrid[cell * 3] ?? 0) + r;
      colorGrid[cell * 3 + 1] = (colorGrid[cell * 3 + 1] ?? 0) + g;
      colorGrid[cell * 3 + 2] = (colorGrid[cell * 3 + 2] ?? 0) + b;
      cellCounts[cell] = (cellCounts[cell] ?? 0) + 1;
      gray[y * width + x] = 0.299 * r + 0.587 * g + 0.114 * b;
    }
  }

  for (let c = 0; c < 12; c++) {
    const count = Math.max(1, cellCounts[c] ?? 1);
    colorGrid[c * 3] = (colorGrid[c * 3] ?? 0) / count;
    colorGrid[c * 3 + 1] = (colorGrid[c * 3 + 1] ?? 0) / count;
    colorGrid[c * 3 + 2] = (colorGrid[c * 3 + 2] ?? 0) / count;
  }

  // 3. 8-bin Sobel edge orientation histogram
  const edgeOrientation = new Array<number>(8).fill(0);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const tl = gray[(y - 1) * width + (x - 1)] ?? 0;
      const tc = gray[(y - 1) * width + x] ?? 0;
      const tr = gray[(y - 1) * width + (x + 1)] ?? 0;
      const ml = gray[y * width + (x - 1)] ?? 0;
      const mr = gray[y * width + (x + 1)] ?? 0;
      const bl = gray[(y + 1) * width + (x - 1)] ?? 0;
      const bc = gray[(y + 1) * width + x] ?? 0;
      const br = gray[(y + 1) * width + (x + 1)] ?? 0;

      const gx = -tl - 2 * ml - bl + tr + 2 * mr + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const mag = Math.hypot(gx, gy);
      if (mag > 0.05) {
        let angle = Math.atan2(gy, gx);
        if (angle < 0) angle += Math.PI;
        const bin = Math.min(7, Math.floor((angle / Math.PI) * 8));
        edgeOrientation[bin] = (edgeOrientation[bin] ?? 0) + mag;
      }
    }
  }
  const edgeNorm = Math.hypot(...edgeOrientation) || 1;
  for (let i = 0; i < 8; i++) {
    edgeOrientation[i] = Number(((edgeOrientation[i] ?? 0) / edgeNorm).toFixed(4));
  }

  // 4. 4x4 mean-centered luminance contrast grid
  const structureGrid = new Array<number>(16).fill(0);
  const sCounts = new Array<number>(16).fill(0);
  for (let y = 0; y < height; y++) {
    const sy = Math.min(3, Math.floor((y / height) * 4));
    for (let x = 0; x < width; x++) {
      const sx = Math.min(3, Math.floor((x / width) * 4));
      const cell = sy * 4 + sx;
      structureGrid[cell] = (structureGrid[cell] ?? 0) + (gray[y * width + x] ?? 0);
      sCounts[cell] = (sCounts[cell] ?? 0) + 1;
    }
  }
  let meanLum = 0;
  for (let i = 0; i < 16; i++) {
    structureGrid[i] = (structureGrid[i] ?? 0) / Math.max(1, sCounts[i] ?? 1);
    meanLum += structureGrid[i] ?? 0;
  }
  meanLum /= 16;
  for (let i = 0; i < 16; i++) {
    structureGrid[i] = Number(((structureGrid[i] ?? 0) - meanLum).toFixed(4));
  }

  return {
    colorGrid: colorGrid.map((v) => Number(v.toFixed(4))),
    edgeOrientation,
    structureGrid,
  };
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/** Weighted multi-feature similarity score in [0, 1]. */
export function compareDescriptors(a: VisualDescriptor, b: VisualDescriptor): number {
  const colorSim = Math.max(0, cosineSimilarity(a.colorGrid, b.colorGrid));
  const edgeSim = Math.max(0, cosineSimilarity(a.edgeOrientation, b.edgeOrientation));
  const structSim = Math.max(0, (cosineSimilarity(a.structureGrid, b.structureGrid) + 1) / 2);
  // Emphasize structural & architectural edge features over raw lighting color
  return Number((0.32 * colorSim + 0.38 * edgeSim + 0.3 * structSim).toFixed(4));
}

/**
 * Multi-frame temporal consensus tracker: prevents single-frame false positives.
 */
export class LandmarkRecognitionSession {
  private recentMatches: Array<{ locationId: string; score: number }> = [];
  private readonly windowSize = 5;

  reset(): void {
    this.recentMatches = [];
  }

  evaluateFrame(
    frameDescriptor: VisualDescriptor,
    references: ReferencePhoto[],
  ): RecognitionResult {
    if (references.length === 0) {
      return {
        locationId: null,
        locationName: null,
        confidence: 0,
        secondBestConfidence: 0,
        matchedPhotoCount: 0,
        consensusFrames: 0,
        requiredFrames: CONSENSUS_REQUIRED_FRAMES,
        status: "no-references",
      };
    }

    // Score each campus location by its top matching reference photo (and reward multiple matches)
    const byLocation = new Map<
      string,
      { name: string; scores: number[] }
    >();

    for (const ref of references) {
      const score = compareDescriptors(frameDescriptor, ref.descriptor);
      const entry = byLocation.get(ref.locationId) ?? {
        name: ref.locationName,
        scores: [],
      };
      entry.scores.push(score);
      byLocation.set(ref.locationId, entry);
    }

    const ranked = Array.from(byLocation.entries())
      .map(([locationId, entry]) => {
        const sorted = [...entry.scores].sort((x, y) => y - x);
        const top1 = sorted[0] ?? 0;
        const top2 = sorted[1];
        const combined = top2 !== undefined ? top1 * 0.72 + top2 * 0.28 : top1;
        return {
          locationId,
          locationName: entry.name,
          score: Number(combined.toFixed(4)),
          photoCount: entry.scores.length,
        };
      })
      .sort((a, b) => b.score - a.score);

    const best = ranked[0];
    const runnerUp = ranked[1];
    const secondScore = runnerUp?.score ?? 0;

    if (!best) {
      return {
        locationId: null,
        locationName: null,
        confidence: 0,
        secondBestConfidence: 0,
        matchedPhotoCount: 0,
        consensusFrames: 0,
        requiredFrames: CONSENSUS_REQUIRED_FRAMES,
        status: "scanning",
      };
    }

    const hasClearMargin = ranked.length === 1 || best.score - secondScore >= MARGIN_THRESHOLD;
    if (best.score >= CONFIDENCE_THRESHOLD && hasClearMargin) {
      this.recentMatches.push({ locationId: best.locationId, score: best.score });
      if (this.recentMatches.length > this.windowSize) {
        this.recentMatches.shift();
      }
    } else {
      this.recentMatches.push({ locationId: "__none__", score: best.score });
      if (this.recentMatches.length > this.windowSize) {
        this.recentMatches.shift();
      }
    }

    const consensusHits = this.recentMatches.filter((m) => m.locationId === best.locationId);
    const consensusFrames = consensusHits.length;
    const avgConfidence =
      consensusHits.length > 0
        ? consensusHits.reduce((acc, m) => acc + m.score, 0) / consensusHits.length
        : best.score;

    const confirmed = consensusFrames >= CONSENSUS_REQUIRED_FRAMES && avgConfidence >= CONFIDENCE_THRESHOLD;

    return {
      locationId: confirmed ? best.locationId : null,
      locationName: confirmed ? best.locationName : best.locationName,
      confidence: Number(avgConfidence.toFixed(3)),
      secondBestConfidence: secondScore,
      matchedPhotoCount: best.photoCount,
      consensusFrames,
      requiredFrames: CONSENSUS_REQUIRED_FRAMES,
      status: confirmed
        ? "confirmed"
        : best.score >= CONFIDENCE_THRESHOLD
          ? "scanning"
          : "low-confidence",
    };
  }
}

/** Downsample an image or video element to 48x36 and extract its descriptor + compact thumbnail. */
export function extractDescriptorFromSource(
  source: HTMLImageElement | HTMLVideoElement,
): { descriptor: VisualDescriptor; thumbnailDataUrl: string } | null {
  const canvas = document.createElement("canvas");
  canvas.width = 48;
  canvas.height = 36;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, 48, 36);
  const imageData = ctx.getImageData(0, 0, 48, 36);
  const descriptor = extractDescriptorFromImageData(imageData);

  const thumbCanvas = document.createElement("canvas");
  thumbCanvas.width = 240;
  thumbCanvas.height = 160;
  const tctx = thumbCanvas.getContext("2d");
  if (tctx) {
    tctx.drawImage(source, 0, 0, 240, 160);
  }
  const thumbnailDataUrl = thumbCanvas.toDataURL("image/jpeg", 0.72);
  return { descriptor, thumbnailDataUrl };
}