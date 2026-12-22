// Follows a point the user tapped on the bar (e.g. the centre of the plate) through the clip by
// matching a small image patch around it from frame to frame. The matching itself is pure logic on
// grey pixel arrays, so it is unit-tested; trackBarInVideo drives it over a real video.

export interface GrayImage {
  width: number;
  height: number;
  /** One brightness value per pixel, row by row. */
  data: Float32Array;
}

export interface PatchMatch {
  x: number;
  y: number;
  /** Normalised cross-correlation, -1–1: 1 is a perfect match. */
  score: number;
}

export const BAR_CONFIG = {
  /** Half-size of the matched patch, in working pixels (the patch is 2r+1 square). */
  patchRadius: 12,
  /** How far to look around the predicted position, in working pixels. */
  searchRadius: 22,
  /** Below this match score the bar is taken as lost in that frame. */
  minScore: 0.55,
  /** Frames are scaled down to this longest side before matching. */
  workingSize: 480,
};

/** Brightness of an RGBA image (canvas ImageData), as a GrayImage. */
export function toGray(rgba: Uint8ClampedArray, width: number, height: number): GrayImage {
  const data = new Float32Array(width * height);
  for (let i = 0, j = 0; i < data.length; i++, j += 4) data[i] = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
  return { width, height, data };
}

/** The (2r+1)² patch centred on (cx, cy), or null if it runs off the image. */
export function cutPatch(img: GrayImage, cx: number, cy: number, r: number): Float32Array | null {
  const x0 = Math.round(cx) - r;
  const y0 = Math.round(cy) - r;
  const size = 2 * r + 1;
  if (x0 < 0 || y0 < 0 || x0 + size > img.width || y0 + size > img.height) return null;
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) out.set(img.data.subarray((y0 + y) * img.width + x0, (y0 + y) * img.width + x0 + size), y * size);
  return out;
}

/**
 * Best match for `patch` within `search` pixels of (cx, cy) in `img`, by zero-mean normalised
 * cross-correlation (robust to the whole frame getting lighter or darker). Sub-pixel position from
 * a parabola fit around the best score.
 */
export function matchPatch(img: GrayImage, patch: Float32Array, r: number, cx: number, cy: number, search: number): PatchMatch | null {
  const size = 2 * r + 1;
  const n = size * size;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += patch[i];
  mean /= n;
  const t = new Float32Array(n);
  let tNorm = 0;
  for (let i = 0; i < n; i++) {
    t[i] = patch[i] - mean;
    tNorm += t[i] * t[i];
  }
  if (tNorm === 0) return null; // a flat patch can't be followed

  const x0 = Math.max(r, Math.round(cx) - search);
  const x1 = Math.min(img.width - r - 1, Math.round(cx) + search);
  const y0 = Math.max(r, Math.round(cy) - search);
  const y1 = Math.min(img.height - r - 1, Math.round(cy) + search);
  if (x0 > x1 || y0 > y1) return null;
  const w = x1 - x0 + 1;
  const scores = new Float32Array(w * (y1 - y0 + 1)).fill(-1);
  let best = -2;
  let bx = 0;
  let by = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      let sum = 0;
      for (let py = 0; py < size; py++) {
        const row = (y - r + py) * img.width + x - r;
        for (let px = 0; px < size; px++) sum += img.data[row + px];
      }
      const m = sum / n;
      let cross = 0;
      let iNorm = 0;
      for (let py = 0; py < size; py++) {
        const row = (y - r + py) * img.width + x - r;
        for (let px = 0; px < size; px++) {
          const v = img.data[row + px] - m;
          cross += v * t[py * size + px];
          iNorm += v * v;
        }
      }
      const score = iNorm > 0 ? cross / Math.sqrt(iNorm * tNorm) : -1;
      scores[(y - y0) * w + (x - x0)] = score;
      if (score > best) {
        best = score;
        bx = x;
        by = y;
      }
    }
  }
  // Sub-pixel refinement: fit a parabola through the best score and its neighbours on each axis.
  const at = (x: number, y: number) =>
    x < x0 || x > x1 || y < y0 || y > y1 ? NaN : scores[(y - y0) * w + (x - x0)];
  const offset = (a: number, b: number, c: number) => {
    const d = a - 2 * b + c;
    return Number.isFinite(d) && d < 0 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * d))) : 0;
  };
  return {
    x: bx + offset(at(bx - 1, by), best, at(bx + 1, by)),
    y: by + offset(at(bx, by - 1), best, at(bx, by + 1)),
    score: best,
  };
}

/**
 * Follows a point frame by frame, starting from `start` in the first frame given to `step`. Each
 * frame is matched against both the first patch (no drift) and the last good one (copes with the
 * plate turning or the light changing); the better match wins. Positions are in working pixels;
 * null where the match was too weak. One frame at a time, so a long clip never sits in memory.
 */
export function createPointTracker(start: { x: number; y: number }, config = BAR_CONFIG) {
  const r = config.patchRadius;
  let first: Float32Array | null = null;
  let recent: Float32Array | null = null;
  let started = false;
  let pos = { ...start };
  let vel = { x: 0, y: 0 };
  let misses = 0;
  return {
    step(img: GrayImage): { x: number; y: number } | null {
      if (!started) {
        started = true;
        first = recent = cutPatch(img, start.x, start.y, r);
        return first ? { ...start } : null;
      }
      if (!first) return null; // tapped too close to the edge to follow
      const guess = { x: pos.x + vel.x, y: pos.y + vel.y };
      // After misses, look wider: the bar kept moving while we couldn't see it.
      const search = config.searchRadius * (1 + Math.min(misses, 3));
      const best = [first, recent]
        .filter((p): p is Float32Array => p !== null)
        .map((p) => matchPatch(img, p, r, guess.x, guess.y, search))
        .filter((m): m is PatchMatch => m !== null)
        .sort((a, b) => b.score - a.score)[0];
      if (!best || best.score < config.minScore) {
        misses++;
        return null;
      }
      vel = misses ? { x: 0, y: 0 } : { x: best.x - pos.x, y: best.y - pos.y };
      pos = { x: best.x, y: best.y };
      misses = 0;
      recent = cutPatch(img, pos.x, pos.y, r) ?? recent;
      return { ...pos };
    },
  };
}

/** Runs a point tracker over a list of frames. */
export function trackPoint(frames: Iterable<GrayImage>, start: { x: number; y: number }, config = BAR_CONFIG) {
  const tracker = createPointTracker(start, config);
  return Array.from(frames, (img) => tracker.step(img));
}

/** Index of the time in `times` closest to t. */
function nearest(times: number[], t: number) {
  let best = 0;
  for (let i = 1; i < times.length; i++) if (Math.abs(times[i] - t) < Math.abs(times[best] - t)) best = i;
  return best;
}

/**
 * Tracks a tapped point on the bar through a video, at the given frame times (the same times the
 * pose track uses, so the result lines up frame for frame). Tracks forwards and backwards from the
 * tapped frame. Returns 0–1 picture coordinates, null where the bar was lost. Browser only.
 */
export async function trackBarInVideo(
  src: string,
  times: number[],
  tap: { t: number; x: number; y: number },
  { signal, onProgress }: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {},
): Promise<({ x: number; y: number } | null)[]> {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = src;
  const wait = (event: string) =>
    new Promise<void>((resolve, reject) => {
      const done = () => {
        video.removeEventListener(event, done);
        video.removeEventListener("error", fail);
        resolve();
      };
      const fail = () => reject(new Error("The video couldn't be decoded by this browser"));
      video.addEventListener(event, done, { once: true });
      video.addEventListener("error", fail, { once: true });
    });
  await wait("loadeddata");
  const scale = Math.min(1, BAR_CONFIG.workingSize / Math.max(video.videoWidth, video.videoHeight));
  const width = Math.round(video.videoWidth * scale);
  const height = Math.round(video.videoHeight * scale);
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  let done = 0;

  const run = async (indices: number[]) => {
    const tracker = createPointTracker({ x: tap.x * width, y: tap.y * height });
    const out: ({ x: number; y: number } | null)[] = [];
    for (const i of indices) {
      if (signal?.aborted) throw new DOMException("Bar tracking cancelled", "AbortError");
      video.currentTime = Math.min(times[i] + 0.001, video.duration);
      await wait("seeked");
      ctx.drawImage(video, 0, 0, width, height);
      onProgress?.(++done, times.length + 1);
      out.push(tracker.step(toGray(ctx.getImageData(0, 0, width, height).data, width, height)));
    }
    return out;
  };

  try {
    const k = nearest(times, tap.t);
    const forward = await run(times.map((_, i) => i).slice(k));
    const backward = await run(times.map((_, i) => i).slice(0, k + 1).reverse());
    const path = [...backward.slice(1).reverse(), ...forward];
    return path.map((p) => (p ? { x: p.x / width, y: p.y / height } : null));
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}
