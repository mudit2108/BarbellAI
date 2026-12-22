// Body measurements, and turning pose distances into centimetres.
// The pose model works in picture coordinates; to report cm and m/s we compare each visible body
// segment with its real length and take the median, so one bad point or a cut-off head or feet
// can't throw the scale off. Pure logic, unit-tested.
import type { PosePoint } from "./poseMessages";

export type SegmentId = "upperArm" | "forearm" | "thigh" | "shin" | "torso";

/** Segment lengths as a share of standing height (standard body-proportion averages). */
export const SEGMENT_RATIOS: Record<SegmentId, number> = {
  upperArm: 0.186,
  forearm: 0.146,
  thigh: 0.245,
  shin: 0.246,
  torso: 0.3,
};

export const SEGMENT_LABELS: Record<SegmentId, string> = {
  upperArm: "Upper arm",
  forearm: "Forearm",
  thigh: "Thigh",
  shin: "Shin",
  torso: "Shoulder to hip",
};

export const SEGMENT_IDS = Object.keys(SEGMENT_RATIOS) as SegmentId[];

/** What the user entered in Settings. Height in cm; segments only where they measured them. */
export interface BodyMeasurements {
  heightCm?: number;
  segmentsCm?: Partial<Record<SegmentId, number>>;
}

/** Every segment's length in cm: measured where given, otherwise estimated from height. */
export function segmentLengths(body: BodyMeasurements | undefined): Record<SegmentId, { cm: number; measured: boolean }> | null {
  if (!body?.heightCm || body.heightCm <= 0) return null;
  const out = {} as Record<SegmentId, { cm: number; measured: boolean }>;
  for (const id of SEGMENT_IDS) {
    const measured = body.segmentsCm?.[id];
    out[id] = measured && measured > 0 ? { cm: measured, measured: true } : { cm: SEGMENT_RATIOS[id] * body.heightCm, measured: false };
  }
  return out;
}

// MediaPipe indices of each segment's end points, for the left and right side.
const SEGMENT_POINTS: Record<SegmentId, { left: [number, number]; right: [number, number] }> = {
  upperArm: { left: [11, 13], right: [12, 14] },
  forearm: { left: [13, 15], right: [14, 16] },
  thigh: { left: [23, 25], right: [24, 26] },
  shin: { left: [25, 27], right: [26, 28] },
  torso: { left: [11, 23], right: [12, 24] },
};

type Points = (PosePoint | null | undefined)[];

const median = (xs: number[]) => {
  const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};

/** A segment's length in true-proportion picture units (x scaled by width/height), or NaN if not seen. */
export function segmentLength(points: Points, id: SegmentId, side: "left" | "right", aspect: number): number {
  const [a, b] = SEGMENT_POINTS[id][side].map((i) => points[i]);
  return a && b ? Math.hypot((a.x - b.x) * aspect, a.y - b.y) : NaN;
}

/**
 * Picture units per cm for this clip: the median, over frames and segments, of each segment's
 * length on screen divided by its real length. Returns NaN without a height.
 *
 * Segments seen end-on (pointing at the camera) look short. In a true side view that hardly
 * happens, but to be safe each segment uses its longer readings (upper half), since a segment can
 * only look shorter than it is, never longer.
 */
export function pictureScale(
  frames: { points: Points }[],
  side: "left" | "right",
  aspect: number,
  body: BodyMeasurements | undefined,
): number {
  const lengths = segmentLengths(body);
  if (!lengths) return NaN;
  const perSegment = SEGMENT_IDS.map((id) => {
    const ratios = frames.map((f) => segmentLength(f.points, id, side, aspect) / lengths[id].cm).filter(Number.isFinite);
    ratios.sort((a, b) => a - b);
    return median(ratios.slice(Math.floor(ratios.length / 2)));
  });
  return median(perSegment);
}

/**
 * How side-on the camera was: the share of frames (where it can be told) in which the shoulders
 * and hips line up. From the side their left–right spread is small next to the torso length;
 * facing the camera it's large. 0.5 is the same cut-off the live filming check uses.
 */
export function sideOnShare(frames: { points: Points }[], aspect: number): number {
  let seen = 0;
  let sideOn = 0;
  for (const { points: p } of frames) {
    const [ls, rs, lh, rh] = [p[11], p[12], p[23], p[24]];
    if (!ls || !rs || !lh || !rh) continue;
    const torso = Math.hypot(((ls.x + rs.x - lh.x - rh.x) / 2) * aspect, (ls.y + rs.y - lh.y - rh.y) / 2);
    if (torso === 0) continue;
    const spread = Math.max(Math.abs(ls.x - rs.x), Math.abs(lh.x - rh.x)) * aspect;
    seen++;
    if (spread / torso <= 0.5) sideOn++;
  }
  return seen ? sideOn / seen : NaN;
}
