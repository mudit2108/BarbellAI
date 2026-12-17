import Fuse from "fuse.js";
import type { Exercise } from "@/lib/types";

export interface ExerciseMatch {
  exercise: Exercise;
  score: number; // 0 = perfect match, 1 = worst
}

export function matchExercise(phrase: string, exercises: Exercise[]): ExerciseMatch | null {
  const normalized = phrase.trim().toLowerCase();
  if (!normalized || exercises.length === 0) return null;

  const exact = exercises.find(
    (ex) => ex.name.toLowerCase() === normalized || ex.aliases.some((a) => a.toLowerCase() === normalized),
  );
  if (exact) return { exercise: exact, score: 0 };

  const fuse = new Fuse(exercises, {
    keys: ["name", "aliases"],
    includeScore: true,
    threshold: 0.4,
  });
  const [best] = fuse.search(normalized);
  if (!best) return null;
  return { exercise: best.item, score: best.score ?? 1 };
}
