"use client";

import { useEffect, useMemo, useState } from "react";
import { TrendChart } from "@/components/charts/TrendChart";
import { useAuth } from "@/lib/auth/AuthProvider";
import { getExercisesForUser } from "@/lib/firestore/exercises";
import { getSetsForExercise } from "@/lib/firestore/setEntries";
import type { Exercise, SetEntry } from "@/lib/types";
import { computeProgressPoints, type ProgressMetric } from "@/lib/utils/progressMetrics";

const METRIC_LABELS: Record<ProgressMetric, string> = {
  topSet: "Top Set Weight",
  volume: "Total Volume",
  estOneRepMax: "Estimated 1RM",
};

// Lifts view of the Progress page: per-exercise trends from logged sets.
export function LiftProgress() {
  const { user } = useAuth();
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [exerciseId, setExerciseId] = useState("");
  const [sets, setSets] = useState<SetEntry[]>([]);
  const [metric, setMetric] = useState<ProgressMetric>("topSet");

  useEffect(() => {
    if (!user) return;
    getExercisesForUser(user.uid).then((list) => {
      setExercises(list);
      if (list.length > 0) setExerciseId(list[0].id);
    });
  }, [user]);

  useEffect(() => {
    if (!user || !exerciseId) return;
    getSetsForExercise(user.uid, exerciseId).then(setSets);
  }, [user, exerciseId]);

  const chartData = useMemo(() => computeProgressPoints(sets, metric), [sets, metric]);

  if (!user) return null;

  return (
    <div className="flex flex-col gap-6">
      {exercises.length === 0 ? (
        <p className="rounded border border-dashed border-gray-300 px-4 py-6 text-center text-sm text-gray-500 dark:border-gray-700">
          Log some sets first to see progress.
        </p>
      ) : (
        <>
          <select
            value={exerciseId}
            onChange={(e) => setExerciseId(e.target.value)}
            className="rounded border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:bg-black"
          >
            {exercises.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            {(Object.keys(METRIC_LABELS) as ProgressMetric[]).map((m) => (
              <button
                key={m}
                onClick={() => setMetric(m)}
                className={`flex-1 rounded-full border px-3 py-1.5 text-xs font-medium ${
                  metric === m
                    ? "border-black bg-black text-white dark:border-white dark:bg-white dark:text-black"
                    : "border-gray-300 dark:border-gray-700"
                }`}
              >
                {METRIC_LABELS[m]}
              </button>
            ))}
          </div>

          <TrendChart data={chartData} valueLabel={METRIC_LABELS[metric]} />
        </>
      )}
    </div>
  );
}
