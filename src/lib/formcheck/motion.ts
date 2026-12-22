// Shared movement maths for every lift: the clip's scale (cm or relative), vertical speed from
// real frame times, rep phases for each frame, and whether tracking was good enough to judge.
// Pure logic, unit-tested.
import { pictureScale, sideOnShare, type BodyMeasurements } from "./body";
import type { RepWindow } from "./reps";
import type { MotionSeries, Phase, TrackingQuality } from "./scoring";
import type { SmoothedFrame } from "./smoothing";

/** Below these the numbers would be made up, so the report says what went wrong instead. */
export const QUALITY = { minTracked: 0.6, minSideOn: 0.6 };

/**
 * How to turn picture distances into report units for this clip. With a height, `perUnit` is
 * picture units per cm; without, per 1% of standing height (estimated from body proportions).
 */
export function clipScale(
  frames: SmoothedFrame[],
  side: "left" | "right",
  aspect: number,
  body: BodyMeasurements | undefined,
): { units: "cm" | "relative"; perUnit: number } {
  const cm = pictureScale(frames, side, aspect, body);
  if (Number.isFinite(cm) && cm > 0) return { units: "cm", perUnit: cm };
  // Same maths with a made-up height of 100: each "cm" is then 1% of the lifter's height.
  return { units: "relative", perUnit: pictureScale(frames, side, aspect, { heightCm: 100 }) };
}

/**
 * Vertical speed from heights (cm or % of height) at uneven times, in m/s (or heights/s).
 * A centred difference over ±`span` frames keeps point jitter from showing up as speed.
 */
export function verticalSpeed(t: number[], height: number[], span = 2): number[] {
  return height.map((_, i) => {
    const a = Math.max(0, i - span);
    const b = Math.min(height.length - 1, i + span);
    const dt = t[b] - t[a];
    const dh = height[b] - height[a];
    return dt > 0 && Number.isFinite(dh) ? dh / dt / 100 : NaN;
  });
}

/**
 * Each frame's phase. `signal` grows away from the rest position (e.g. hip drop for a squat, bar
 * height above the rack for a press); each rep's `bottom` is its turnaround. Frames within 10% of
 * the rep's travel from the turnaround are the turnaround phase.
 *
 * `eccentricFirst`: squat-style (rest at the top, go down first). Otherwise press-style (rest at
 * the bottom, go up first).
 */
export function framePhases(signal: number[], reps: RepWindow[], eccentricFirst: boolean): Phase[] {
  const rest: Phase = eccentricFirst ? "top" : "bottom";
  const turn: Phase = eccentricFirst ? "bottom" : "top";
  const away: Phase = eccentricFirst ? "descent" : "ascent";
  const back: Phase = eccentricFirst ? "ascent" : "descent";
  const phases: Phase[] = signal.map(() => rest);
  for (const r of reps) {
    const travel = signal[r.bottom] - Math.min(signal[r.start], signal[r.end]);
    const near = (k: number) => signal[r.bottom] - signal[k] <= 0.1 * travel;
    let a = r.bottom;
    while (a > r.start && near(a - 1)) a--;
    let b = r.bottom;
    while (b < r.end && near(b + 1)) b++;
    for (let k = r.start; k < a; k++) phases[k] = away;
    for (let k = a; k <= b; k++) phases[k] = turn;
    for (let k = b + 1; k <= r.end; k++) phases[k] = back;
  }
  return phases;
}

export function motionSeries(t: number[], height: number[], phase: Phase[]): MotionSeries {
  return { t, height, speed: verticalSpeed(t, height), phase };
}

/** Fastest upward speed in frames [from, to]. */
export function peakUpSpeed(series: MotionSeries, from: number, to: number): number {
  const s = series.speed.slice(from, to + 1).filter(Number.isFinite);
  return s.length ? Math.max(...s) : NaN;
}

/** Whether the clip can be judged: the lifter tracked in most frames, and side-on for side-view lifts. */
export function trackingQuality(frames: SmoothedFrame[], aspect: number, view: "side" | "front"): TrackingQuality {
  const trackedShare = frames.length ? frames.filter((f) => !f.filled).length / frames.length : 0;
  const side = sideOnShare(frames, aspect);
  const problems: string[] = [];
  if (trackedShare < QUALITY.minTracked) {
    problems.push(
      `The lifter was only tracked in ${Math.round(trackedShare * 100)}% of frames. Keep your whole body in frame and make sure nobody walks between you and the phone.`,
    );
  }
  if (view === "side" && Number.isFinite(side) && side < QUALITY.minSideOn) {
    problems.push(
      `The camera wasn't side-on (only ${Math.round(side * 100)}% of frames). Turn so the phone sees you from the side: angles and depth can't be measured from the front.`,
    );
  }
  return { trackedShare, sideOnShare: side, usable: problems.length === 0, problems };
}

/** Rounds for display; NaN stays NaN. */
export const round = (x: number, digits = 0) => (Number.isFinite(x) ? Math.round(x * 10 ** digits) / 10 ** digits : NaN);

export const median = (xs: number[]) => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};

export const percentile = (xs: number[], p: number) => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? s[Math.floor(p * (s.length - 1))] : NaN;
};

/** "12 cm" or "7% of height". */
export function formatDistance(value: number, units: "cm" | "relative") {
  if (!Number.isFinite(value)) return "–";
  return units === "cm" ? `${Math.round(value)} cm` : `${Math.round(value)}% of height`;
}

/** "0.84 m/s", or for relative units "0.48 heights/s". */
export function formatSpeed(value: number, units: "cm" | "relative") {
  if (!Number.isFinite(value)) return "–";
  return units === "cm" ? `${value.toFixed(2)} m/s` : `${value.toFixed(2)} heights/s`;
}

/** How much slower the last rep was than the fastest early one (0.2 = 20% slower). NaN with < 2 reps. */
export function speedDrop(peaks: number[]): number {
  const known = peaks.filter((p) => Number.isFinite(p) && p > 0);
  if (known.length < 2) return NaN;
  const best = Math.max(...known.slice(0, Math.min(3, known.length - 1)));
  return 1 - known[known.length - 1] / best;
}
