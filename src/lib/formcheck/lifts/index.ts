// Every lift that can be scored, and matching a logged exercise to one.
import { OVERHEAD_PRESS } from "./overheadPress";
import { SQUAT } from "./squat";
import type { LiftDefinition } from "./types";

export const LIFTS: Record<string, LiftDefinition> = {
  [SQUAT.id]: SQUAT,
  [OVERHEAD_PRESS.id]: OVERHEAD_PRESS,
};

export function liftById(id: string | null | undefined): LiftDefinition | null {
  return (id && LIFTS[id]) || null;
}

const PATTERNS: [RegExp, string][] = [
  // Squats, but not leg-press-like machines or split squats (different movement).
  [/\b(back |front |goblet |air |bodyweight |box |barbell )?squats?\b/i, "squat"],
  [/\b(overhead|shoulder|military|push|strict) press\b|\bohp\b/i, "overhead-press"],
];
const EXCLUDE = /\b(split|bulgarian|hack|sissy|pistol|jump)\b/i;

/**
 * The lift profile for a logged exercise, from its name and aliases ("Back Squat" → squat,
 * "OHP" → overhead press). Null when no scored lift matches; such exercises still get tracking.
 */
export function liftForExercise(exercise: { name: string; aliases?: string[] } | null | undefined): string | null {
  if (!exercise) return null;
  for (const text of [exercise.name, ...(exercise.aliases ?? [])]) {
    if (EXCLUDE.test(text)) continue;
    for (const [pattern, id] of PATTERNS) if (pattern.test(text)) return id;
  }
  return null;
}
