// Shared shapes for lift analysis results, and turning checks into scores and tips.

export type CheckLevel = "ok" | "borderline" | "error" | "unknown";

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
}

export interface LiftAnalysis {
  lift: string;
  /** Side of the body facing the camera. */
  side: "left" | "right";
  reps: RepResult[];
}

const CREDIT: Record<CheckLevel, number> = { ok: 1, borderline: 0.5, error: 0, unknown: NaN };

/** Weighted score out of 100. Checks that couldn't be measured are left out, not counted as fails. */
export function scoreRep(checks: Check[]): number {
  const known = checks.filter((c) => c.level !== "unknown");
  const total = known.reduce((sum, c) => sum + c.weight, 0);
  if (total === 0) return NaN;
  return Math.round((known.reduce((sum, c) => sum + c.weight * CREDIT[c.level], 0) / total) * 100);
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
export function topTips(reps: RepResult[], limit = 3) {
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
