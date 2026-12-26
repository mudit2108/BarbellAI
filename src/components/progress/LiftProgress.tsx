"use client";

import clsx from "clsx";
import { useEffect, useMemo, useState } from "react";
import { TrendChart } from "@/components/charts/TrendChart";
import { FormProgress } from "@/components/progress/FormProgress";
import { Card, EmptyState } from "@/components/ui/Card";
import { Field, Select } from "@/components/ui/Input";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { Stat } from "@/components/ui/Stat";
import { PageLoader } from "@/components/ui/Spinner";
import { useAuth } from "@/lib/auth/AuthProvider";
import { getExercisesForUser } from "@/lib/firestore/exercises";
import { getSetsForExercise } from "@/lib/firestore/setEntries";
import type { Exercise, SetEntry } from "@/lib/types";
import { formatNumber } from "@/lib/utils/format";
import { estimateOneRepMax } from "@/lib/utils/oneRepMax";
import { computeProgressPoints, type ProgressMetric } from "@/lib/utils/progressMetrics";

const METRIC_LABELS: Record<ProgressMetric, string> = {
  topSet: "Top Set Weight",
  volume: "Total Volume",
  estOneRepMax: "Estimated 1RM",
};

const METRIC_OPTIONS: SegmentedOption<ProgressMetric>[] = [
  { value: "topSet", label: "Top set" },
  { value: "volume", label: "Volume" },
  { value: "estOneRepMax", label: "Est. 1RM" },
];

const shortDate = (set: SetEntry) =>
  set.loggedAt.toDate().toLocaleDateString(undefined, { month: "short", day: "numeric" });

// Lifts view of the Progress page: per-exercise trends from logged sets.
export function LiftProgress() {
  const { user } = useAuth();
  const [exercises, setExercises] = useState<Exercise[] | null>(null);
  const [exerciseId, setExerciseId] = useState("");
  // Sets are tagged with the exercise they belong to, so switching exercise shows the loader, not stale sets.
  const [loaded, setLoaded] = useState<{ exerciseId: string; sets: SetEntry[] } | null>(null);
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
    getSetsForExercise(user.uid, exerciseId).then((list) => setLoaded({ exerciseId, sets: list }));
  }, [user, exerciseId]);

  const setsReady = loaded?.exerciseId === exerciseId;
  const sets = useMemo(() => (setsReady && loaded ? loaded.sets : []), [setsReady, loaded]);

  const chartData = useMemo(() => computeProgressPoints(sets, metric), [sets, metric]);

  // Headline numbers from the same sets the chart uses.
  const summary = useMemo(() => {
    if (sets.length === 0) return null;
    const top = sets.reduce((best, s) => (s.weight > best.weight ? s : best));
    const best1rm = sets.reduce((best, s) =>
      estimateOneRepMax(s.weight, s.reps) > estimateOneRepMax(best.weight, best.reps) ? s : best,
    );
    const days = new Set(sets.map((s) => s.loggedAt.toDate().toDateString())).size;
    return { top, best1rm, days };
  }, [sets]);

  if (!user) return null;
  if (exercises === null) return <PageLoader />;

  const first = chartData[0];
  const last = chartData[chartData.length - 1];
  const delta = chartData.length > 1 ? Math.round((last.value - first.value) * 10) / 10 : null;
  const unit = metric === "volume" ? undefined : summary?.top.unit;

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      {exercises.length === 0 ? (
        <EmptyState>Log some sets first to see progress.</EmptyState>
      ) : (
        <>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:gap-6">
            <Field label="Exercise" htmlFor="progress-exercise" className="lg:w-80">
              <Select id="progress-exercise" value={exerciseId} onChange={(e) => setExerciseId(e.target.value)}>
                {exercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Segmented
              label="Metric"
              variant="chips"
              options={METRIC_OPTIONS}
              value={metric}
              onChange={setMetric}
              className="lg:pb-1"
            />
          </div>

          {!setsReady ? (
            <PageLoader />
          ) : (
          <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
            <Card as="section" padding="none" className="flex flex-col gap-2 px-3 pt-3.5 pb-2.5 lg:gap-4 lg:px-6 lg:py-5">
              <div className="flex items-baseline justify-between gap-3 px-0.5">
                <h2 className="text-[13px] font-semibold text-muted lg:text-base lg:text-fg">{METRIC_LABELS[metric]}</h2>
                {delta != null && (
                  <span className={clsx("text-[13px] font-semibold", delta >= 0 ? "text-accent-bright" : "text-fg-3")}>
                    {delta > 0 ? "+" : delta < 0 ? "−" : "±"}
                    {formatNumber(Math.abs(delta))}
                    {unit ? ` ${unit}` : ""} since {first.date}
                  </span>
                )}
              </div>
              <TrendChart data={chartData} valueLabel={METRIC_LABELS[metric]} unit={unit} height={220} />
            </Card>

            {summary && (
              <div className="grid grid-cols-3 gap-2 lg:grid-cols-1 lg:gap-3">
                <Stat
                  layout="label-first"
                  label="Top set"
                  value={formatNumber(summary.top.weight)}
                  unit={summary.top.unit}
                  hint={`${shortDate(summary.top)} · × ${summary.top.reps}`}
                />
                <Stat
                  layout="label-first"
                  label="Est. 1RM"
                  value={formatNumber(Math.round(estimateOneRepMax(summary.best1rm.weight, summary.best1rm.reps) * 10) / 10)}
                  unit={summary.best1rm.unit}
                  hint={`${formatNumber(summary.best1rm.weight)} ${summary.best1rm.unit} × ${summary.best1rm.reps}`}
                />
                <Stat
                  layout="label-first"
                  label="Sessions"
                  value={summary.days}
                  hint={`${sets.length} ${sets.length === 1 ? "set" : "sets"} logged`}
                />
              </div>
            )}
          </div>
          )}
          {exerciseId && <FormProgress exerciseId={exerciseId} />}
        </>
      )}
    </div>
  );
}
