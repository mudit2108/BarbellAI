import type { SetEntry } from "@/lib/types";
import { estimateOneRepMax } from "./oneRepMax";

export type ProgressMetric = "topSet" | "volume" | "estOneRepMax";

export interface ProgressPoint {
  date: string;
  value: number;
}

export function computeProgressPoints(sets: SetEntry[], metric: ProgressMetric): ProgressPoint[] {
  const byDay = new Map<string, SetEntry[]>();
  for (const set of sets) {
    const day = set.loggedAt.toDate().toISOString().slice(0, 10);
    const list = byDay.get(day) ?? [];
    list.push(set);
    byDay.set(day, list);
  }

  return Array.from(byDay.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, daySets]) => {
      let value: number;
      if (metric === "topSet") {
        value = Math.max(...daySets.map((s) => s.weight));
      } else if (metric === "volume") {
        value = daySets.reduce((sum, s) => sum + s.reps * s.weight, 0);
      } else {
        value = Math.max(...daySets.map((s) => estimateOneRepMax(s.weight, s.reps)));
      }
      return {
        date: new Date(day).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
        value: Math.round(value * 10) / 10,
      };
    });
}
