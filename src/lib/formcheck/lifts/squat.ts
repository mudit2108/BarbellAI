// Squat analysis (side view): measures each frame, finds the reps, checks each rep and scores it.
// Pure logic on the smoothed track, so it is tested without video.
import { angleAt, angleFromVertical, type Point2 } from "../geometry";
import {
  clipScale,
  formatDistance,
  formatSpeed,
  framePhases,
  median,
  motionSeries,
  peakUpSpeed,
  percentile,
  round,
  speedDrop,
  trackingQuality,
} from "../motion";
import { detectReps } from "../reps";
import type { SmoothedFrame } from "../smoothing";
import { grade, scoreRep, type Check, type LiftAnalysis, type RepResult } from "../scoring";
import { frameNearest, rotateTowards, type IdealPose, type LiftDefinition, type LiftOptions } from "./types";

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
  /**
   * Torso lean at the bottom beyond what the hip position needs. Sending the hips back means the
   * chest has to come forward to stay balanced over the feet, so that much lean is normal; only
   * the extra is judged. On the real bodyweight clips good reps had 12–19° extra (arms forward).
   */
  torsoExtra: { ok: 20, borderline: 30 },
  /** Heel rise during the rep, in foot lengths (shown, not scored). */
  heels: { ok: 0.1, borderline: 0.18 },
  /** Time to go down. Dropping faster than this means little control. */
  descent: { ok: 0.4, borderline: 0.25 },
  /** Difference from the set's typical depth (degrees). */
  consistency: { ok: 6, borderline: 12 },
  /** Last rep's peak speed this much below the first reps' is called out (shown, not scored). */
  speedDropNote: 0.2,
  // Heels aren't scored: on shoes, and with the phone low, the heel point is too noisy (±0.2 foot
  // lengths while standing still on the real clips). Knee travel past the toes is shown only:
  // it's fine as long as the heels stay down.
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
  /** Lean needed to keep the shoulders over the middle of the foot, given where the hips are. */
  balancedLean: number;
  /** Thigh angle from horizontal: 0 parallel, positive = hip below knee. */
  thighAngle: number;
  /** Heel rise relative to standing, in foot lengths. */
  heelRise: number;
  /** How far the knee is in front of the toes, in picture units (negative = behind). */
  kneePastToe: number;
  /** Hip height in picture units (y grows downward, so this is -y). */
  hipY: number;
}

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
  // Which way the lifter faces: toes are in front of the heels.
  const facing = Math.sign(median(frames.map((f) => (pt(f, idx.toe)?.x ?? NaN) - (pt(f, idx.heel)?.x ?? NaN)))) || 1;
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
      const [shoulder, hip, knee, ankle, heel, toe] = [idx.shoulder, idx.hip, idx.knee, idx.ankle, idx.heel, idx.toe].map(
        (i) => pt(f, i),
      );
      const known = shoulder && hip && knee && ankle;
      let balancedLean = NaN;
      if (shoulder && hip && heel && toe) {
        // How far the hips sit behind the middle of the foot, as a share of torso length.
        const back = (((heel.x + toe.x) / 2 - hip.x) * facing) / dist(shoulder, hip);
        balancedLean = (Math.asin(Math.max(-1, Math.min(1, back))) * 180) / Math.PI;
      }
      return {
        t: f.t,
        depth: hip ? (hip.y - standingHipY) / thigh : NaN,
        kneeAngle: known ? angleAt(hip, knee, ankle) : NaN,
        hipAngle: known ? angleAt(shoulder, hip, knee) : NaN,
        torsoLean: known ? angleFromVertical(hip, shoulder) : NaN,
        balancedLean,
        thighAngle: hip && knee ? (Math.atan2(hip.y - knee.y, Math.abs(hip.x - knee.x)) * 180) / Math.PI : NaN,
        heelRise: heelOffset(f) - standingHeel,
        kneePastToe: knee && toe ? (knee.x - toe.x) * facing : NaN,
        hipY: hip ? -hip.y : NaN,
      };
    }),
  };
}

const finiteMax = (xs: number[]) => {
  const k = xs.filter(Number.isFinite);
  return k.length ? Math.max(...k) : NaN;
};
const finiteMin = (xs: number[]) => {
  const k = xs.filter(Number.isFinite);
  return k.length ? Math.min(...k) : NaN;
};

export function analyzeSquat(track: SmoothedFrame[], aspect: number, options: LiftOptions = {}): LiftAnalysis {
  const c = SQUAT_CONFIG;
  const { side, frames } = measureSquat(track, aspect);
  const quality = trackingQuality(track, aspect, "side");
  const scale = clipScale(track, side, aspect, options.body);
  const depthSignal = frames.map((f) => f.depth);
  const windows = detectReps(depthSignal, c.reps);

  // Height of the tracked point (a tapped point on the bar, else the hips), in report units.
  const bar = options.bar && options.bar.length === track.length && options.bar.some(Boolean) ? options.bar : null;
  const rawHeight = bar ? bar.map((p) => (p ? -p.y : NaN)) : frames.map((f) => f.hipY);
  const lowest = percentile(rawHeight, 0.02);
  const height = rawHeight.map((h) => (h - lowest) / scale.perUnit);
  const series = motionSeries(
    frames.map((f) => f.t),
    height,
    framePhases(depthSignal, windows, true),
  );

  const range = (from: number, to: number, key: keyof SquatFrame) => frames.slice(from, to + 1).map((f) => f[key]);

  const raw = windows.map((w) => {
    const bottom = frames[w.bottom];
    // Lockout: the straightest knee in the moments after getting back up.
    const after = frames.findIndex((f, k) => k > w.end && f.t > frames[w.end].t + 0.4);
    const lockout = finiteMax(range(w.end, after === -1 ? frames.length - 1 : after, "kneeAngle"));
    // Descent starts when the hips leave the top; ascent ends when they're back.
    const descent = bottom.t - frames[w.start].t;
    const ascent = frames[w.end].t - bottom.t;
    // Pause: time spent within a few centimetres (5% of a thigh) of the deepest point.
    const near = frames.slice(w.start, w.end + 1).filter((f) => bottom.depth - f.depth < 0.05);
    const pause = near.length ? near[near.length - 1].t - near[0].t : 0;
    return {
      window: w,
      depth: finiteMax(range(w.start, w.end, "thighAngle")),
      kneeAtBottom: finiteMin(range(w.start, w.end, "kneeAngle")),
      torso: bottom.torsoLean,
      torsoExtra: bottom.torsoLean - bottom.balancedLean,
      heels: finiteMax(range(w.start, w.end, "heelRise")),
      kneePastToe: finiteMax(range(w.start, w.end, "kneePastToe")) / scale.perUnit,
      lockout,
      descent,
      ascent,
      pause,
      peakSpeed: peakUpSpeed(series, w.bottom, w.end),
    };
  });
  const typicalDepth = median(raw.map((r) => r.depth));

  const reps: RepResult[] = raw.map((r, n) => {
    const extra = round(r.torsoExtra);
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
        value: Number.isFinite(extra)
          ? `${round(r.torso)}° at the bottom, ${extra > 0 ? `${extra}° more than` : "within what"} your hip position needs`
          : `${round(r.torso)}° from vertical at the bottom`,
        level: grade(r.torsoExtra, c.torsoExtra),
        weight: c.weights.torso,
        tip: "Keep your chest up: brace and let your knees come forward so your shoulders stay over the middle of your feet.",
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
        {
          label: "Knees past toes",
          value: r.kneePastToe > 0 ? formatDistance(r.kneePastToe, scale.units) : "No",
        },
        { label: "Heel lift (rough estimate)", value: r.heels > c.heels.borderline ? "Maybe" : "No" },
        { label: "Up", value: `${round(r.ascent, 1)} s` },
        { label: "Pause at the bottom", value: `${round(r.pause, 1)} s` },
        { label: "Peak speed up", value: formatSpeed(r.peakSpeed, scale.units) },
      ],
      metrics: {
        depthDeg: round(r.depth, 1),
        lockoutDeg: round(r.lockout, 1),
        torsoDeg: round(r.torso, 1),
        torsoExtraDeg: round(r.torsoExtra, 1),
        kneeAtBottomDeg: round(r.kneeAtBottom, 1),
        kneePastToe: round(r.kneePastToe, 1),
        heelRise: round(r.heels, 2),
        descentS: round(r.descent, 2),
        ascentS: round(r.ascent, 2),
        pauseS: round(r.pause, 2),
        peakSpeed: round(r.peakSpeed, 3),
      },
      peakSpeed: r.peakSpeed,
    };
  });

  const drop = speedDrop(reps.map((r) => r.peakSpeed));
  const setDetails: LiftAnalysis["setDetails"] = [];
  if (Number.isFinite(drop)) {
    setDetails.push({
      label: "Speed drop over the set",
      value:
        drop > c.speedDropNote
          ? `${Math.round(drop * 100)}% slower by the last rep: you were close to your limit`
          : `${Math.max(0, Math.round(drop * 100))}% (steady)`,
    });
  }
  if (bar) {
    const xs = bar.map((p) => (p ? p.x * aspect : NaN));
    const drift = (percentile(xs, 0.95) - percentile(xs, 0.05)) / scale.perUnit;
    setDetails.push({ label: "Bar drift front to back", value: formatDistance(drift, scale.units) });
  }

  return {
    lift: "squat",
    side,
    units: scale.units,
    tracked: bar ? "bar" : "hips",
    reps,
    setDetails,
    series,
    quality,
  };
}

const EAR: Record<Side, number> = { left: 7, right: 8 };

/**
 * The ideal bottom position for a rep: shins and feet as they were, the thigh taken just below
 * parallel if the rep was shallow, and the torso no more leaned than the new hip position needs
 * (plus the allowed extra). Built in true proportions from the lifter's own segment lengths.
 */
export function idealSquatPose(track: SmoothedFrame[], aspect: number, rep: RepResult, options: LiftOptions = {}): IdealPose | null {
  const c = SQUAT_CONFIG;
  const side = nearSide(track);
  const idx = SIDES[side];
  const i = frameNearest(track, rep.bottom);
  const f = track[i];
  const pt = (k: number): Point2 | null => {
    const p = f.points[k];
    return p ? { x: p.x * aspect, y: p.y } : null;
  };
  const [shoulder, hip, knee, ankle, heel, toe] = [idx.shoulder, idx.hip, idx.knee, idx.ankle, idx.heel, idx.toe].map(pt);
  if (!shoulder || !hip || !knee || !ankle || !heel || !toe) return null;
  const ear = pt(EAR[side]);
  const segment = (a: number, b: number) =>
    median(
      track.map((g) => {
        const p = g.points[a];
        const q = g.points[b];
        return p && q ? Math.hypot((p.x - q.x) * aspect, p.y - q.y) : NaN;
      }),
    );
  const thigh = segment(idx.hip, idx.knee);
  const torso = segment(idx.shoulder, idx.hip);
  if (!Number.isFinite(thigh) || !Number.isFinite(torso)) return null;
  const facing = Math.sign(
    median(track.map((g) => ((g.points[idx.toe]?.x ?? NaN) - (g.points[idx.heel]?.x ?? NaN)))),
  ) || 1;
  const scale = clipScale(track, side, aspect, options.body);
  const deg = (r: number) => (r * 180) / Math.PI;
  const rad = (d: number) => (d * Math.PI) / 180;

  // Depth: keep the rep's depth if it was deep enough, else just below parallel.
  const thighAngle = deg(Math.atan2(hip.y - knee.y, Math.abs(hip.x - knee.x)));
  const targetThigh = thighAngle >= c.depth.ok ? thighAngle : c.depth.ok + 5;
  const idealHip = {
    x: knee.x - facing * thigh * Math.cos(rad(targetThigh)),
    y: knee.y + thigh * Math.sin(rad(targetThigh)),
  };

  // Torso: at least the lean that keeps the shoulders over the middle of the foot, at most that plus the allowance.
  const midfoot = (heel.x + toe.x) / 2;
  const back = Math.max(-1, Math.min(1, ((midfoot - idealHip.x) * facing) / torso));
  const balanced = deg(Math.asin(back));
  const lean = angleFromVertical(hip, shoulder);
  const targetLean = Math.max(balanced, Math.min(lean, balanced + c.torsoExtra.ok));
  const idealShoulder = {
    x: idealHip.x + facing * torso * Math.sin(rad(targetLean)),
    y: idealHip.y - torso * Math.cos(rad(targetLean)),
  };
  const headOffset = ear ? rotateTowards({ x: ear.x - shoulder.x, y: ear.y - shoulder.y }, targetLean - lean, facing) : null;

  const changes: string[] = [];
  const drop = (idealHip.y - hip.y) / scale.perUnit;
  if (targetThigh > thighAngle + 1) {
    changes.push(
      scale.units === "cm" && drop >= 1
        ? `Sit about ${Math.round(drop)} cm deeper, so your hip crease ends just below the top of your knee.`
        : "Sit deeper, so your hip crease ends just below the top of your knee.",
    );
  }
  if (lean - targetLean > 2) changes.push(`Keep your chest about ${Math.round(lean - targetLean)}° more upright.`);
  else if (targetLean - lean > 4) changes.push(`Let your chest come about ${Math.round(targetLean - lean)}° further forward to stay balanced over your feet.`);
  else if (changes.length && rep.checks.some((ch) => ch.id === "torso" && (ch.level === "borderline" || ch.level === "error"))) {
    // Sitting deeper moves the hips back, which needs more lean: the flagged lean is fine at the new depth.
    changes.push(`At that depth your ${Math.round(lean)}° lean is what the hip position needs, so your chest can stay where it was.`);
  }

  const back01 = (p: Point2) => ({ x: p.x / aspect, y: p.y });
  const moves: IdealPose["moves"] = [];
  if (targetThigh > thighAngle + 1) {
    moves.push({ from: back01(hip), to: back01(idealHip), label: scale.units === "cm" && drop >= 1 ? `${Math.round(drop)} cm` : "deeper" });
  }
  if (Math.abs(lean - targetLean) > 2) {
    moves.push({ from: back01(shoulder), to: back01(idealShoulder), label: `${Math.round(Math.abs(lean - targetLean))}°` });
  }
  return {
    t: f.t,
    moment: "bottom",
    moves,
    points: {
      [idx.shoulder]: back01(idealShoulder),
      [idx.hip]: back01(idealHip),
      [idx.knee]: back01(knee),
      [idx.ankle]: back01(ankle),
      [idx.heel]: back01(heel),
      [idx.toe]: back01(toe),
    },
    bones: [
      [idx.shoulder, idx.hip],
      [idx.hip, idx.knee],
      [idx.knee, idx.ankle],
      [idx.ankle, idx.heel],
      [idx.heel, idx.toe],
      [idx.ankle, idx.toe],
    ],
    head: headOffset ? back01({ x: idealShoulder.x + headOffset.x, y: idealShoulder.y + headOffset.y }) : undefined,
    changes,
  };
}

const KNEE: Record<Side, [number, number, number]> = { left: [23, 25, 27], right: [24, 26, 28] };
const HIP: Record<Side, [number, number, number]> = { left: [11, 23, 25], right: [12, 24, 26] };

export const SQUAT: LiftDefinition = {
  id: "squat",
  name: "Squat",
  view: "side",
  usesBar: true,
  phaseLabels: { top: "Standing", descent: "Going down", bottom: "Bottom", ascent: "Coming up" },
  analyze: analyzeSquat,
  ideal: idealSquatPose,
  markers: (side) => [
    // The knee is judged when standing (lockout); mid-rep it's just shown.
    { points: KNEE[side], grade: (deg, phase) => (phase === "top" ? grade(deg, SQUAT_CONFIG.lockout) : undefined) },
    { points: HIP[side] },
  ],
};
