// Picks the lifter out of up to 3 detected people and follows them through the clip.
// Pure logic: works on the raw per-frame detections, so it is tested without video.
import type { PosePoint } from "./poseMessages";

export type Pose = PosePoint[];

export interface RawFrame {
  /** Presentation time in seconds. */
  t: number;
  /** Everyone the model found in this frame (0–3 poses of 33 points). */
  poses: Pose[];
}

/** Why a frame has no lifter: nobody found, two people too close to tell apart, or the lifter jumped away. */
export type SubjectStatus = "ok" | "missing" | "ambiguous" | "lost";

export interface SubjectFrame {
  t: number;
  pose: Pose | null;
  status: SubjectStatus;
}

export interface SubjectOptions {
  /** Frame width / height, so distances are measured in true proportions. */
  aspect?: number;
  /** A point the user tapped on the lifter (0–1 coordinates) and when, to override the default choice. */
  tap?: { t: number; x: number; y: number };
}

// MediaPipe landmark indices.
const L_SHOULDER = 11;
const R_SHOULDER = 12;
const L_HIP = 23;
const R_HIP = 24;
const MIN_VISIBILITY = 0.3;
/** Detections overlapping more than this are taken to be the same person found twice. */
const DUPLICATE_OVERLAP = 0.5;

interface Body {
  x: number;
  y: number;
  /** Shoulder-to-hip length, the yardstick for "how far is too far". */
  torso: number;
}

function midpoint(a: PosePoint, b: PosePoint) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** Torso centre and size, or null if the shoulders and hips aren't visible enough to trust. */
export function bodyOf(pose: Pose, aspect = 1): Body | null {
  const parts = [pose[L_SHOULDER], pose[R_SHOULDER], pose[L_HIP], pose[R_HIP]];
  if (parts.some((p) => !p || p.visibility < MIN_VISIBILITY)) return null;
  const shoulders = midpoint(parts[0], parts[1]);
  const hips = midpoint(parts[2], parts[3]);
  const torso = Math.hypot((shoulders.x - hips.x) * aspect, shoulders.y - hips.y);
  if (torso === 0) return null;
  return { x: (shoulders.x + hips.x) / 2, y: (shoulders.y + hips.y) / 2, torso };
}

function distance(a: { x: number; y: number }, b: { x: number; y: number }, aspect: number) {
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
}

/** Distance from a point to a pose's bounding box (0 if inside), for matching a tap to a person. */
function distanceToPose(pose: Pose, p: { x: number; y: number }, aspect: number) {
  const xs = pose.map((q) => q.x);
  const ys = pose.map((q) => q.y);
  const dx = Math.max(Math.min(...xs) - p.x, 0, p.x - Math.max(...xs));
  const dy = Math.max(Math.min(...ys) - p.y, 0, p.y - Math.max(...ys));
  return Math.hypot(dx * aspect, dy);
}

function bounds(pose: Pose) {
  const xs = pose.map((q) => q.x);
  const ys = pose.map((q) => q.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

/** Overlap of two poses' bounding boxes (intersection over union, 0–1). */
export function overlap(a: Pose, b: Pose) {
  const A = bounds(a);
  const B = bounds(b);
  const w = Math.max(0, Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0));
  const h = Math.max(0, Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0));
  const inter = w * h;
  const union = (A.x1 - A.x0) * (A.y1 - A.y0) + (B.x1 - B.x0) * (B.y1 - B.y0) - inter;
  return union > 0 ? inter / union : 0;
}

/** Index of the frame to start from and the person to lock onto there. */
function initialChoice(frames: RawFrame[], aspect: number, tap?: SubjectOptions["tap"]) {
  if (tap) {
    // Nearest frame to the tap that has someone in it; pick the person the tap is on (or closest to).
    const order = frames.map((_, i) => i).sort((a, b) => Math.abs(frames[a].t - tap.t) - Math.abs(frames[b].t - tap.t));
    for (const i of order) {
      const candidates = frames[i].poses.filter((p) => bodyOf(p, aspect));
      if (candidates.length === 0) continue;
      const pose = candidates.reduce((best, p) =>
        distanceToPose(p, tap, aspect) < distanceToPose(best, tap, aspect) ? p : best,
      );
      return { index: i, pose };
    }
    return null;
  }
  // Default: in the first frame with anyone usable, the person closest to the centre of the frame.
  const centre = { x: 0.5, y: 0.5 };
  for (let i = 0; i < frames.length; i++) {
    const candidates = frames[i].poses.filter((p) => bodyOf(p, aspect));
    if (candidates.length === 0) continue;
    const pose = candidates.reduce((best, p) =>
      distance(bodyOf(p, aspect)!, centre, aspect) < distance(bodyOf(best, aspect)!, centre, aspect) ? p : best,
    );
    return { index: i, pose };
  }
  return null;
}

/**
 * Follows one person through the clip, forwards and backwards from the starting frame.
 * In each frame the person nearest the lifter's last known position is taken, unless:
 * - they are further than the lifter could plausibly have moved ("lost"), or
 * - someone else is nearly as close, so a mix-up is likely ("ambiguous").
 * Such frames get no pose rather than the wrong person's. The model sometimes finds the same
 * person twice; heavily overlapping detections count as one, keeping the one closest in size.
 */
export function selectLifter(frames: RawFrame[], options: SubjectOptions = {}): SubjectFrame[] {
  const aspect = options.aspect ?? 1;
  const out: SubjectFrame[] = frames.map((f) => ({ t: f.t, pose: null, status: "missing" }));
  const start = initialChoice(frames, aspect, options.tap);
  if (!start) return out;

  out[start.index] = { t: frames[start.index].t, pose: start.pose, status: "ok" };
  const startBody = bodyOf(start.pose, aspect)!;

  const follow = (step: 1 | -1) => {
    let last = startBody;
    let lastT = frames[start.index].t;
    for (let i = start.index + step; i >= 0 && i < frames.length; i += step) {
      const frame = frames[i];
      const bodies = frame.poses
        .map((pose) => ({ pose, body: bodyOf(pose, aspect) }))
        .filter((c): c is { pose: Pose; body: Body } => c.body !== null)
        .map((c) => ({ ...c, d: distance(c.body, last, aspect) }))
        .sort((a, b) => a.d - b.d);
      if (bodies.length === 0) continue; // stays "missing"

      // A lifter moves well under one torso length in a tenth of a second; allow more after a gap.
      const elapsed = Math.abs(frame.t - lastT);
      const reach = last.torso * Math.min(3, 0.75 + 4 * elapsed);
      // Merge duplicate detections of the lifter: of those overlapping the nearest one, keep
      // the closest match in position and size to the lifter so far.
      const sameAsNearest = bodies.filter((c, k) => k === 0 || overlap(c.pose, bodies[0].pose) > DUPLICATE_OVERLAP);
      const pick = sameAsNearest.reduce((a, b) =>
        a.d + Math.abs(a.body.torso - last.torso) <= b.d + Math.abs(b.body.torso - last.torso) ? a : b,
      );
      const others = bodies.filter((c) => !sameAsNearest.includes(c));
      const best = pick;
      const second = others[0];
      if (best.d > reach) {
        out[i].status = "lost";
        continue;
      }
      if (second && second.d - best.d < 0.25 * last.torso) {
        out[i].status = "ambiguous";
        continue;
      }
      out[i] = { t: frame.t, pose: best.pose, status: "ok" };
      last = best.body;
      lastT = frame.t;
    }
  };
  follow(1);
  follow(-1);
  return out;
}
