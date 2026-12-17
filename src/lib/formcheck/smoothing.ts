// Cleans up the lifter's points over time: hides points the model wasn't sure about,
// fills short gaps, and smooths jitter without lagging behind fast movement.
// Pure functions on plain arrays, so they are unit-tested.
import type { PosePoint } from "./poseMessages";
import type { SubjectFrame } from "./subject";

export interface SmoothedFrame {
  t: number;
  /** 33 points; null where the point wasn't seen and couldn't be filled. */
  points: (PosePoint | null)[];
  /** True if this frame's pose was filled in or the lifter wasn't tracked here. */
  filled: boolean;
}

export interface SmoothingOptions {
  /** Points below this visibility are treated as not seen. */
  minVisibility?: number;
  /** Longest gap (seconds) bridged by interpolation; longer gaps stay empty. */
  maxGap?: number;
  /** One Euro filter: smoothing when still (Hz, lower = smoother). */
  minCutoff?: number;
  /** One Euro filter: how fast smoothing relaxes as the point speeds up. */
  beta?: number;
}

const DEFAULTS: Required<SmoothingOptions> = { minVisibility: 0.5, maxGap: 0.25, minCutoff: 1.5, beta: 0.4 };
const POINTS = 33;

/**
 * Linearly fills runs of missing values (NaN) up to `maxGap` seconds long, if there are
 * real values on both sides. Values at the ends, and longer gaps, stay NaN.
 */
export function fillGaps(times: number[], values: number[], maxGap: number): number[] {
  const out = values.slice();
  let i = 0;
  while (i < out.length) {
    if (!Number.isNaN(out[i])) {
      i++;
      continue;
    }
    let j = i;
    while (j < out.length && Number.isNaN(out[j])) j++;
    const before = i - 1;
    const after = j;
    if (before >= 0 && after < out.length && times[after] - times[before] <= maxGap) {
      for (let k = i; k < j; k++) {
        const f = (times[k] - times[before]) / (times[after] - times[before]);
        out[k] = out[before] + f * (out[after] - out[before]);
      }
    }
    i = j;
  }
  return out;
}

const alpha = (cutoff: number, dt: number) => {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
};

/**
 * One Euro filter (Casiez et al. 2012) over uneven timestamps: strong smoothing when a point
 * is still, little when it moves fast, so reps aren't blunted. NaN breaks the filter and restarts it.
 */
export function oneEuro(times: number[], values: number[], minCutoff: number, beta: number, dCutoff = 1): number[] {
  const out = new Array<number>(values.length).fill(NaN);
  let prevX = NaN;
  let prevDx = 0;
  let prevT = NaN;
  for (let i = 0; i < values.length; i++) {
    const x = values[i];
    if (Number.isNaN(x)) {
      prevX = NaN;
      continue;
    }
    if (Number.isNaN(prevX)) {
      out[i] = prevX = x;
      prevDx = 0;
      prevT = times[i];
      continue;
    }
    const dt = Math.max(times[i] - prevT, 1e-6);
    const dx = (x - prevX) / dt;
    const edx = prevDx + alpha(dCutoff, dt) * (dx - prevDx);
    const cutoff = minCutoff + beta * Math.abs(edx);
    out[i] = prevX = prevX + alpha(cutoff, dt) * (x - prevX);
    prevDx = edx;
    prevT = times[i];
  }
  return out;
}

/** Runs the filter forwards and backwards and averages, so smoothing adds no time lag. */
export function smoothSeries(times: number[], values: number[], minCutoff: number, beta: number): number[] {
  const fwd = oneEuro(times, values, minCutoff, beta);
  const rev = oneEuro(
    times.map((t) => -t).reverse(),
    values.slice().reverse(),
    minCutoff,
    beta,
  ).reverse();
  return fwd.map((v, i) => (v + rev[i]) / 2);
}

/** Cleans the lifter's track: drop unsure points, fill short gaps, then smooth x, y and z. */
export function smoothTrack(frames: SubjectFrame[], options: SmoothingOptions = {}): SmoothedFrame[] {
  const o = { ...DEFAULTS, ...options };
  const times = frames.map((f) => f.t);
  const series = (point: number, key: "x" | "y" | "z") =>
    frames.map((f) => {
      const p = f.pose?.[point];
      return p && p.visibility >= o.minVisibility ? p[key] : NaN;
    });

  const cleaned = Array.from({ length: POINTS }, (_, point) => {
    const [x, y, z] = (["x", "y", "z"] as const).map((key) =>
      smoothSeries(times, fillGaps(times, series(point, key), o.maxGap), o.minCutoff, o.beta),
    );
    return { x, y, z };
  });

  return frames.map((f, i) => ({
    t: f.t,
    filled: f.status !== "ok",
    points: cleaned.map(({ x, y, z }, point) =>
      Number.isNaN(x[i]) || Number.isNaN(y[i])
        ? null
        : { x: x[i], y: y[i], z: z[i], visibility: f.pose?.[point]?.visibility ?? 0 },
    ),
  }));
}
