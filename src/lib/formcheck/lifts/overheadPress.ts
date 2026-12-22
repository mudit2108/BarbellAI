// Overhead press analysis (side view): finds reps from the hands rising from the rack to overhead
// and back, checks each rep and scores it. A dip-and-drive with the legs is recognised as a push
// press (an accepted variant), not a fault. Pure logic on the smoothed track, tested without video.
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
import { grade, scoreRep, type Check, type CheckLevel, type LiftAnalysis, type RepResult } from "../scoring";
import type { LiftDefinition, LiftOptions } from "./types";

/** All thresholds in one place. Angles in degrees, times in seconds, distances in foot lengths. */
export const PRESS_CONFIG = {
  reps: {
    /** Hand rise above the rack, in torso lengths, that counts as a rep. */
    minDepth: 0.5,
    /** Still counted as "in the rack" below this rise. */
    topLevel: 0.25,
  },
  /** Elbow angle at the top. */
  lockout: { ok: 165, borderline: 155 },
  /** Shoulder-to-wrist line from vertical at the top. */
  armVertical: { ok: 10, borderline: 20 },
  /** Hands in front of / behind the middle of the foot at the top, in foot lengths. */
  overFoot: { ok: 0.35, borderline: 0.6 },
  /** Leaning back (shoulders behind hips) during the press. */
  leanBack: { ok: 10, borderline: 20 },
  /** Forearm from vertical in the rack, just before pressing. */
  rackForearm: { ok: 15, borderline: 25 },
  /** Time lowering the bar back to the rack. */
  lowering: { ok: 0.5, borderline: 0.3 },
  /** Knee bend before the press that makes it a push press. */
  dipStart: 8,
  /** Push press dip: knee bend in degrees. A typical dip is a quarter squat or less (about 20–40°). */
  dipDepth: { ok: 40, borderline: 55 },
  /** Push press dip: the torso should drop straight down, not tip forward. */
  dipTorsoShift: { ok: 5, borderline: 10 },
  weights: { lockout: 25, armVertical: 15, overFoot: 20, leanBack: 15, rackForearm: 10, lowering: 10, dip: 5 },
};

const SIDES = {
  left: { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 },
  right: { shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28, heel: 30, toe: 32 },
};
type Side = keyof typeof SIDES;

export interface PressFrame {
  t: number;
  /** Hand rise above the rack, in torso lengths (0 in the rack). */
  rise: number;
  elbowAngle: number;
  kneeAngle: number;
  /** Shoulder-to-wrist line from vertical. */
  armFromVertical: number;
  forearmFromVertical: number;
  /** Torso from vertical, positive leaning back (shoulders behind hips). */
  leanBack: number;
  /** Hands in front of the middle of the foot, in foot lengths (negative = behind). */
  handsOverFoot: number;
  /** Hand height in picture units (-y). */
  handY: number;
}

/** The side facing the camera: the arm and leg points on it are seen more clearly. */
export function pressSide(frames: SmoothedFrame[]): Side {
  let left = 0;
  let right = 0;
  for (const f of frames) {
    for (const k of ["shoulder", "elbow", "wrist", "hip"] as const) {
      left += f.points[SIDES.left[k]]?.visibility ?? 0;
      right += f.points[SIDES.right[k]]?.visibility ?? 0;
    }
  }
  return left >= right ? "left" : "right";
}

export function measurePress(frames: SmoothedFrame[], aspect: number): { side: Side; frames: PressFrame[] } {
  const side = pressSide(frames);
  const idx = SIDES[side];
  const pt = (f: SmoothedFrame, i: number): Point2 | null => {
    const p = f.points[i];
    return p ? { x: p.x * aspect, y: p.y } : null;
  };
  const dist = (a: Point2 | null, b: Point2 | null) => (a && b ? Math.hypot(a.x - b.x, a.y - b.y) : NaN);
  const torso = median(frames.map((f) => dist(pt(f, idx.shoulder), pt(f, idx.hip))));
  const foot = median(frames.map((f) => dist(pt(f, idx.heel), pt(f, idx.toe))));
  const facing = Math.sign(median(frames.map((f) => (pt(f, idx.toe)?.x ?? NaN) - (pt(f, idx.heel)?.x ?? NaN)))) || 1;
  // The rack is the hands' lowest usual position (largest y).
  const rackY = percentile(frames.map((f) => pt(f, idx.wrist)?.y ?? NaN), 0.9);

  return {
    side,
    frames: frames.map((f) => {
      const [shoulder, elbow, wrist, hip, knee, ankle, heel, toe] = [
        idx.shoulder, idx.elbow, idx.wrist, idx.hip, idx.knee, idx.ankle, idx.heel, idx.toe,
      ].map((i) => pt(f, i));
      return {
        t: f.t,
        rise: wrist ? (rackY - wrist.y) / torso : NaN,
        elbowAngle: shoulder && elbow && wrist ? angleAt(shoulder, elbow, wrist) : NaN,
        kneeAngle: hip && knee && ankle ? angleAt(hip, knee, ankle) : NaN,
        armFromVertical: shoulder && wrist ? angleFromVertical(shoulder, wrist) : NaN,
        forearmFromVertical: elbow && wrist ? angleFromVertical(elbow, wrist) : NaN,
        leanBack:
          shoulder && hip ? (Math.atan2((hip.x - shoulder.x) * facing, hip.y - shoulder.y) * 180) / Math.PI : NaN,
        handsOverFoot: wrist && heel && toe ? ((wrist.x - (heel.x + toe.x) / 2) * facing) / foot : NaN,
        handY: wrist ? -wrist.y : NaN,
      };
    }),
  };
}

const finite = (xs: number[]) => xs.filter(Number.isFinite);
const max = (xs: number[]) => (finite(xs).length ? Math.max(...finite(xs)) : NaN);
const min = (xs: number[]) => (finite(xs).length ? Math.min(...finite(xs)) : NaN);
const worst = (...levels: CheckLevel[]): CheckLevel =>
  levels.includes("error") ? "error" : levels.includes("borderline") ? "borderline" : levels.find((l) => l !== "unknown") ?? "unknown";

export function analyzeOverheadPress(track: SmoothedFrame[], aspect: number, options: LiftOptions = {}): LiftAnalysis {
  const c = PRESS_CONFIG;
  const { side, frames } = measurePress(track, aspect);
  const quality = trackingQuality(track, aspect, "side");
  const scale = clipScale(track, side, aspect, options.body);
  const rise = frames.map((f) => f.rise);
  const windows = detectReps(rise, c.reps);

  const bar = options.bar && options.bar.length === track.length && options.bar.some(Boolean) ? options.bar : null;
  const rawHeight = bar ? bar.map((p) => (p ? -p.y : NaN)) : frames.map((f) => f.handY);
  const lowest = percentile(rawHeight, 0.02);
  const series = motionSeries(
    frames.map((f) => f.t),
    rawHeight.map((h) => (h - lowest) / scale.perUnit),
    framePhases(rise, windows, false),
  );
  const at = (from: number, to: number, key: keyof PressFrame) => frames.slice(from, to + 1).map((f) => f[key]);
  // Standing knee angle: the straightest the knee usually gets.
  const standingKnee = percentile(frames.map((f) => f.kneeAngle), 0.9);

  const raw = windows.map((w) => {
    const top = frames[w.bottom];
    // The dip happens just before the hands start rising: from a little before the rep to the top.
    const before = Math.max(0, frames.findIndex((f) => f.t >= frames[w.start].t - 0.6));
    const dipFrames = frames.slice(before, w.bottom + 1);
    const dipKnee = min(dipFrames.map((f) => f.kneeAngle));
    const dip = standingKnee - dipKnee;
    const startLean = frames[before].leanBack;
    const dipTorsoShift = max(dipFrames.map((f) => Math.abs(f.leanBack - startLean)));
    // Leaving the top: the last frame still near full height, then time back to the rack.
    let leave = w.bottom;
    while (leave < w.end && frames[leave + 1].rise >= top.rise - 0.1 * top.rise) leave++;
    return {
      window: w,
      lockout: max(at(w.bottom - 2, w.bottom + 2, "elbowAngle")),
      armVertical: top.armFromVertical,
      overFoot: Math.abs(top.handsOverFoot),
      leanBack: max(at(w.start, w.bottom, "leanBack")),
      rackForearm: frames[w.start].forearmFromVertical,
      lowering: frames[w.end].t - frames[leave].t,
      press: top.t - frames[w.start].t,
      dip,
      dipTorsoShift,
      pushPress: dip >= c.dipStart,
      peakSpeed: peakUpSpeed(series, w.start, w.bottom),
    };
  });
  const pushPresses = raw.filter((r) => r.pushPress).length;
  const variant = raw.length && pushPresses > raw.length / 2 ? "Push press" : undefined;

  const reps: RepResult[] = raw.map((r, n) => {
    const dipLevel: CheckLevel = r.pushPress
      ? worst(grade(r.dip, c.dipDepth), grade(r.dipTorsoShift, c.dipTorsoShift)) === "ok"
        ? "variant"
        : worst(grade(r.dip, c.dipDepth), grade(r.dipTorsoShift, c.dipTorsoShift))
      : Number.isFinite(r.dip)
        ? "ok"
        : "unknown";
    const checks: Check[] = [
      {
        id: "lockout",
        label: "Lockout",
        value: `Elbow ${round(r.lockout)}° at the top`,
        level: grade(r.lockout, c.lockout),
        weight: c.weights.lockout,
        tip: "Finish every rep: push until your elbows are straight and shrug up into the bar.",
      },
      {
        id: "armVertical",
        label: "Arms vertical",
        value: `${round(r.armVertical)}° from vertical at the top`,
        level: grade(r.armVertical, c.armVertical),
        weight: c.weights.armVertical,
        tip: "Finish with the bar straight above your shoulders: push your head through once the bar passes your forehead.",
      },
      {
        id: "overFoot",
        label: "Bar over midfoot",
        value: `Hands ${round(r.overFoot, 1)} foot lengths from midfoot at the top`,
        level: grade(r.overFoot, c.overFoot),
        weight: c.weights.overFoot,
        tip: "Press in a straight line: bring the bar back over the middle of your feet at the top.",
      },
      {
        id: "leanBack",
        label: "Lean back",
        value: `${Math.max(0, round(r.leanBack))}° at most`,
        level: grade(Math.max(0, r.leanBack), c.leanBack),
        weight: c.weights.leanBack,
        tip: "Squeeze your glutes and brace so you press with your shoulders, not by leaning back.",
      },
      {
        id: "rackForearm",
        label: "Rack position",
        value: `Forearm ${round(r.rackForearm)}° from vertical`,
        level: grade(r.rackForearm, c.rackForearm),
        weight: c.weights.rackForearm,
        tip: "Start with your forearms vertical: elbows just in front of the bar, wrists stacked over them.",
      },
      {
        id: "lowering",
        label: "Lowering",
        value: `${round(r.lowering, 1)} s down`,
        level: grade(r.lowering, c.lowering),
        weight: c.weights.lowering,
        tip: "Lower the bar under control back to your shoulders rather than letting it drop.",
      },
      {
        id: "dip",
        label: r.pushPress ? "Dip (push press)" : "Leg drive",
        value: r.pushPress
          ? `Knees bent ${round(r.dip)}°, torso tipped ${round(r.dipTorsoShift)}°`
          : "None: strict press",
        level: dipLevel,
        weight: c.weights.dip,
        tip: "Dip straight down: a short knee bend with your torso upright, then drive straight up.",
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
        { label: "Press", value: `${round(r.press, 1)} s` },
        { label: "Peak speed up", value: formatSpeed(r.peakSpeed, scale.units) },
      ],
      metrics: {
        lockoutDeg: round(r.lockout, 1),
        armVerticalDeg: round(r.armVertical, 1),
        overFoot: round(r.overFoot, 2),
        leanBackDeg: round(r.leanBack, 1),
        rackForearmDeg: round(r.rackForearm, 1),
        loweringS: round(r.lowering, 2),
        pressS: round(r.press, 2),
        dipDeg: round(r.dip, 1),
        dipTorsoShiftDeg: round(r.dipTorsoShift, 1),
        peakSpeed: round(r.peakSpeed, 3),
      },
      peakSpeed: r.peakSpeed,
    };
  });

  const setDetails: LiftAnalysis["setDetails"] = [];
  const drop = speedDrop(reps.map((r) => r.peakSpeed));
  if (Number.isFinite(drop)) {
    setDetails.push({
      label: "Speed drop over the set",
      value: drop > 0.2 ? `${Math.round(drop * 100)}% slower by the last rep` : `${Math.max(0, Math.round(drop * 100))}% (steady)`,
    });
  }
  const travel = max(series.height);
  if (Number.isFinite(travel)) setDetails.push({ label: bar ? "Bar travel" : "Hand travel", value: formatDistance(travel, scale.units) });

  return {
    lift: "overhead-press",
    side,
    units: scale.units,
    tracked: bar ? "bar" : "wrists",
    variant,
    reps,
    setDetails,
    series,
    quality,
  };
}

const ELBOW: Record<Side, [number, number, number]> = { left: [11, 13, 15], right: [12, 14, 16] };

export const OVERHEAD_PRESS: LiftDefinition = {
  id: "overhead-press",
  name: "Overhead press",
  view: "side",
  usesBar: true,
  phaseLabels: { bottom: "In the rack", ascent: "Pressing", top: "Lockout", descent: "Lowering" },
  analyze: analyzeOverheadPress,
  markers: (side) => [
    { points: ELBOW[side], grade: (deg, phase) => (phase === "top" ? grade(deg, PRESS_CONFIG.lockout) : undefined) },
  ],
};
