// Shared shapes for lift analysis results, and turning checks into scores and tips.

/**
 * ok / borderline / error grade the lift. "variant" is an accepted alternative style (e.g. a push
 * press instead of a strict press): full credit, but shown. "unknown" couldn't be measured.
 */
export type CheckLevel = "ok" | "borderline" | "error" | "variant" | "unknown";

export interface Check {
  id: string;
  label: string;
  /** The measurement, in words ("Hip 4° below parallel"). */
  value: string;
  level: CheckLevel;
  /** Share of the rep score (weights of a lift add up to 100). */
  weight: number;
  /** What to do about it, shown when the check isn't ok. */
  tip: string;
}

export interface RepResult {
  number: number;
  /** Times in seconds: leaving the top, deepest point, back at the top. */
  start: number;
  bottom: number;
  end: number;
  /** 0–100. */
  score: number;
  checks: Check[];
  /** Extra measurements shown but not scored. */
  details: { label: string; value: string }[];
  /** The raw numbers behind the checks and details, by name (degrees, seconds, cm or relative). Saved with the check. */
  metrics: Record<string, number>;
  /** Fastest upward speed of the tracked point in this rep (m/s, or heights/s in relative units). */
  peakSpeed: number;
}

export type Phase = "top" | "descent" | "bottom" | "ascent";

/** What the camera saw well enough to judge, and why not if it didn't. */
export interface TrackingQuality {
  /** Share of frames where the lifter was tracked (not filled in). */
  trackedShare: number;
  /** Share of frames where the camera was side-on (NaN when it can't be told). */
  sideOnShare: number;
  /** False when the numbers would be made up: then show the problems instead of scores. */
  usable: boolean;
  problems: string[];
}

/** One frame of the movement chart: the tracked point's height and speed, and the rep phase. */
export interface MotionSeries {
  t: number[];
  /** Height of the tracked point above its lowest position in the clip (cm, or % of height). */
  height: number[];
  /** Vertical speed, positive going up (m/s, or heights/s). */
  speed: number[];
  phase: Phase[];
}

export interface LiftAnalysis {
  lift: string;
  /** Side of the body facing the camera. */
  side: "left" | "right";
  /** "cm" when the user's height is known; otherwise distances are % of height and speeds heights/s. */
  units: "cm" | "relative";
  /** What the height and speed follow: the hips, a tapped point on the bar, or the wrists. */
  tracked: "hips" | "bar" | "wrists";
  /** The style detected for the set, e.g. "Push press", if it isn't the standard one. */
  variant?: string;
  reps: RepResult[];
  /** Set-level measurements shown but not scored (e.g. speed drop). */
  setDetails: { label: string; value: string }[];
  series: MotionSeries;
  quality: TrackingQuality;
}

const CREDIT: Record<CheckLevel, number> = { ok: 1, borderline: 0.5, error: 0, variant: 1, unknown: NaN };

/** Weighted score out of 100. Checks that couldn't be measured are left out, not counted as fails. */
export function scoreRep(checks: Check[]): number {
  const known = checks.filter((c) => c.level !== "unknown");
  const total = known.reduce((sum, c) => sum + c.weight, 0);
  if (total === 0) return NaN;
  return Math.round((known.reduce((sum, c) => sum + c.weight * CREDIT[c.level], 0) / total) * 100);
}

/** Grades a value: higher is better (`ok` ≥ `borderline`) or lower is better (`ok` < `borderline`). */
export function grade(value: number, { ok, borderline }: { ok: number; borderline: number }): CheckLevel {
  if (!Number.isFinite(value)) return "unknown";
  const higherIsBetter = ok >= borderline;
  if (higherIsBetter ? value >= ok : value <= ok) return "ok";
  if (higherIsBetter ? value >= borderline : value <= borderline) return "borderline";
  return "error";
}

/** Average rep score for the set. */
export function setScore(reps: RepResult[]): number {
  const scores = reps.map((r) => r.score).filter((s) => !Number.isNaN(s));
  return scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : NaN;
}

/**
 * The most useful things to work on: checks that went wrong in the most reps, weighted by how
 * much they cost. At most `limit` tips, each with how many reps it affected.
 */
export function topTips(reps: { checks: Pick<Check, "id" | "label" | "level" | "weight" | "tip">[] }[], limit = 3) {
  const cost = new Map<string, { tip: string; label: string; reps: number; cost: number }>();
  for (const rep of reps) {
    for (const c of rep.checks) {
      if (c.level !== "error" && c.level !== "borderline") continue;
      const entry = cost.get(c.id) ?? { tip: c.tip, label: c.label, reps: 0, cost: 0 };
      entry.reps += 1;
      entry.cost += c.weight * (1 - CREDIT[c.level]);
      cost.set(c.id, entry);
    }
  }
  return [...cost.values()].sort((a, b) => b.cost - a.cost).slice(0, limit);
}
