// Squat analysis (side view): measures each frame, finds the reps, checks each rep and scores it.
// Pure logic on the smoothed track, so it is tested without video.
import { angleAt, angleFromVertical, type Point2 } from "../geometry";
import { detectReps } from "../reps";
import type { SmoothedFrame } from "../smoothing";
import { scoreRep, type Check, type CheckLevel, type LiftAnalysis, type RepResult } from "../scoring";

/** All thresholds in one place, so they're easy to tune. Angles in degrees, times in seconds. */
export const SQUAT_CONFIG = {
  reps: {
    /** Hip drop, in thigh lengths, that counts as a rep. */
    minDepth: 0.5,
    /**
     * Hip drop, in thigh lengths, still counted as standing. Generous, because between reps
     * people often don't come all the way back up to their very first standing height.
     */
    topLevel: 0.3,
  },
  /** Thigh angle at the bottom: 0° = parallel, positive = hip below knee. */
  depth: { ok: 0, borderline: -10 },
  /** Knee angle when standing back up. */
  lockout: { ok: 165, borderline: 155 },
  /** Torso lean from vertical at the bottom. */
  torso: { ok: 45, borderline: 55 },
  /** Heel rise during the rep, in foot lengths. */
  heels: { ok: 0.1, borderline: 0.18 },
  /** Time to go down. Dropping faster than this means little control. */
  descent: { ok: 0.4, borderline: 0.25 },
  /** Difference from the set's typical depth (degrees). */
  consistency: { ok: 6, borderline: 12 },
  // Heels aren't scored: on shoes, and with the phone low, the heel point is too noisy (±0.2 foot
  // lengths while standing still on the real clips). Shown as an estimate instead.
  weights: { depth: 40, lockout: 20, torso: 20, descent: 10, consistency: 10 },
};

// MediaPipe indices for each side: shoulder, hip, knee, ankle, heel, toe.
const SIDES = {
  left: { shoulder: 11, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 },
  right: { shoulder: 12, hip: 24, knee: 26, ankle: 28, heel: 30, toe: 32 },
};
type Side = keyof typeof SIDES;

export interface SquatFrame {
  t: number;
  /** Hip drop below standing height, in thigh lengths (0 standing). NaN if unknown. */
  depth: number;
  kneeAngle: number;
  hipAngle: number;
  torsoLean: number;
  /** Thigh angle from horizontal: 0 parallel, positive = hip below knee. */
  thighAngle: number;
  /** Heel rise relative to standing, in foot lengths. */
  heelRise: number;
}

const median = (xs: number[]) => {
  const s = xs.filter((x) => !Number.isNaN(x)).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};
const percentile = (xs: number[], p: number) => {
  const s = xs.filter((x) => !Number.isNaN(x)).sort((a, b) => a - b);
  return s.length ? s[Math.floor(p * (s.length - 1))] : NaN;
};

/** The side of the body facing the camera: its points are seen more clearly. */
export function nearSide(frames: SmoothedFrame[]): Side {
  let left = 0;
  let right = 0;
  for (const f of frames) {
    for (const k of ["hip", "knee", "ankle"] as const) {
      left += f.points[SIDES.left[k]]?.visibility ?? 0;
      right += f.points[SIDES.right[k]]?.visibility ?? 0;
    }
  }
  return left >= right ? "left" : "right";
}

/** Per-frame squat measurements, from the side facing the camera. */
export function measureSquat(frames: SmoothedFrame[], aspect: number): { side: Side; frames: SquatFrame[] } {
  const side = nearSide(frames);
  const idx = SIDES[side];
  // Work in true proportions: x scaled by the frame's width/height.
  const pt = (f: SmoothedFrame, i: number): Point2 | null => {
    const p = f.points[i];
    return p ? { x: p.x * aspect, y: p.y } : null;
  };
  const dist = (a: Point2 | null, b: Point2 | null) => (a && b ? Math.hypot(a.x - b.x, a.y - b.y) : NaN);

  const thigh = median(frames.map((f) => dist(pt(f, idx.hip), pt(f, idx.knee))));
  const foot = median(frames.map((f) => dist(pt(f, idx.heel), pt(f, idx.toe))));
  // Standing hip height: the hips are highest (smallest y) when standing.
  const standingHipY = percentile(frames.map((f) => pt(f, idx.hip)?.y ?? NaN), 0.1);
  const heelOffset = (f: SmoothedFrame) => {
    const heel = pt(f, idx.heel);
    const toe = pt(f, idx.toe);
    return heel && toe ? (toe.y - heel.y) / foot : NaN; // grows as the heel lifts
  };
  // Heel position while standing (frames near the top) is the baseline for heel rise.
  const standingHeel = median(
    frames.filter((f) => Math.abs((pt(f, idx.hip)?.y ?? NaN) - standingHipY) < 0.1 * thigh).map(heelOffset),
  );

  return {
    side,
    frames: frames.map((f) => {
      const [shoulder, hip, knee, ankle] = [idx.shoulder, idx.hip, idx.knee, idx.ankle].map((i) => pt(f, i));
      const known = shoulder && hip && knee && ankle;
      return {
        t: f.t,
        depth: hip ? (hip.y - standingHipY) / thigh : NaN,
        kneeAngle: known ? angleAt(hip, knee, ankle) : NaN,
        hipAngle: known ? angleAt(shoulder, hip, knee) : NaN,
        torsoLean: known ? angleFromVertical(hip, shoulder) : NaN,
        thighAngle: hip && knee ? (Math.atan2(hip.y - knee.y, Math.abs(hip.x - knee.x)) * 180) / Math.PI : NaN,
        heelRise: heelOffset(f) - standingHeel,
      };
    }),
  };
}

/** Grades a value: higher is better (`ok` ≥ `borderline`) or lower is better (`ok` < `borderline`). */
function grade(value: number, { ok, borderline }: { ok: number; borderline: number }): CheckLevel {
  if (Number.isNaN(value)) return "unknown";
  const higherIsBetter = ok >= borderline;
  if (higherIsBetter ? value >= ok : value <= ok) return "ok";
  if (higherIsBetter ? value >= borderline : value <= borderline) return "borderline";
  return "error";
}

const round = (x: number, digits = 0) => (Number.isNaN(x) ? NaN : Math.round(x * 10 ** digits) / 10 ** digits);

export function analyzeSquat(track: SmoothedFrame[], aspect: number): LiftAnalysis {
  const c = SQUAT_CONFIG;
  const { side, frames } = measureSquat(track, aspect);
  const windows = detectReps(
    frames.map((f) => f.depth),
    c.reps,
  );
  const max = (from: number, to: number, key: keyof SquatFrame) =>
    Math.max(...frames.slice(from, to + 1).map((f) => f[key]).filter((v) => !Number.isNaN(v)));

  const raw = windows.map((w) => {
    const bottom = frames[w.bottom];
    // Lockout: the straightest knee in the moments after getting back up.
    const after = frames.findIndex((f, k) => k > w.end && f.t > frames[w.end].t + 0.4);
    const lockout = max(w.end, after === -1 ? frames.length - 1 : after, "kneeAngle");
    // Descent starts when the hips leave the top; ascent ends when they're back.
    const descent = bottom.t - frames[w.start].t;
    const ascent = frames[w.end].t - bottom.t;
    // Pause: time spent within a few centimetres (5% of a thigh) of the deepest point.
    const near = frames.slice(w.start, w.end + 1).filter((f) => bottom.depth - f.depth < 0.05);
    const pause = near.length ? near[near.length - 1].t - near[0].t : 0;
    return {
      window: w,
      depth: max(w.start, w.end, "thighAngle"),
      kneeAtBottom: Math.min(...frames.slice(w.start, w.end + 1).map((f) => f.kneeAngle).filter((v) => !Number.isNaN(v))),
      torso: bottom.torsoLean,
      heels: max(w.start, w.end, "heelRise"),
      lockout,
      descent,
      ascent,
      pause,
    };
  });
  const typicalDepth = median(raw.map((r) => r.depth));

  const reps: RepResult[] = raw.map((r, n) => {
    const checks: Check[] = [
      {
        id: "depth",
        label: "Depth",
        value: `${round(r.depth) >= 0 ? "Hip " + round(r.depth) + "° below" : "Hip " + Math.abs(round(r.depth)) + "° above"} parallel`,
        level: grade(r.depth, c.depth),
        weight: c.weights.depth,
        tip: "Sit deeper: get your hip crease level with or below the top of your knee.",
      },
      {
        id: "lockout",
        label: "Lockout",
        value: `Knee ${round(r.lockout)}° at the top`,
        level: grade(r.lockout, c.lockout),
        weight: c.weights.lockout,
        tip: "Stand all the way up: straighten your knees and hips at the top of every rep.",
      },
      {
        id: "torso",
        label: "Torso lean",
        value: `${round(r.torso)}° from vertical at the bottom`,
        level: grade(r.torso, c.torso),
        weight: c.weights.torso,
        tip: "Keep your chest up: brace and push your knees forward so your torso stays more upright.",
      },
      {
        id: "descent",
        label: "Control",
        value: `${round(r.descent, 1)} s down`,
        level: grade(r.descent, c.descent),
        weight: c.weights.descent,
        tip: "Lower under control: don't drop into the bottom, take at least half a second on the way down.",
      },
      {
        id: "consistency",
        label: "Consistency",
        value:
          raw.length < 3 ? "Needs 3+ reps" : `${round(Math.abs(r.depth - typicalDepth))}° from your usual depth`,
        level: raw.length < 3 ? "unknown" : grade(Math.abs(r.depth - typicalDepth), c.consistency),
        weight: c.weights.consistency,
        tip: "Aim for the same depth every rep.",
      },
    ];
    return {
      number: n + 1,
      start: frames[r.window.start].t,
      bottom: frames[r.window.bottom].t,
      end: frames[r.window.end].t,
      score: scoreRep(checks),
      checks,
      details: [
        { label: "Knee angle at the bottom", value: `${round(r.kneeAtBottom)}°` },
        { label: "Heel lift (rough estimate)", value: r.heels > c.heels.borderline ? "Maybe" : "No" },
        { label: "Up", value: `${round(r.ascent, 1)} s` },
        { label: "Pause at the bottom", value: `${round(r.pause, 1)} s` },
      ],
    };
  });

  return { lift: "squat", side, reps };
}
