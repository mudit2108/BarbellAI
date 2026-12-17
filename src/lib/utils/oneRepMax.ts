// Epley formula: estimates the weight liftable for a single rep.
export function estimateOneRepMax(weight: number, reps: number): number {
  return weight * (1 + reps / 30);
}
