"use client";

import { useCallback, useEffect, useState } from "react";
import { BodyMetricForm } from "@/components/body-metrics/BodyMetricForm";
import { TrendChart, type TrendPoint } from "@/components/charts/TrendChart";
import { useAuth } from "@/lib/auth/AuthProvider";
import { getBodyMetricsForUser } from "@/lib/firestore/bodyMetrics";
import type { BodyMetricEntry } from "@/lib/types";
import { getDefaultUnit } from "@/lib/utils/preferences";

// Body view of the Progress page: log today's bodyweight and see the trend.
export function BodyProgress() {
  const { user } = useAuth();
  const [entries, setEntries] = useState<BodyMetricEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!user) return;
    setEntries(await getBodyMetricsForUser(user.uid));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      setEntries(await getBodyMetricsForUser(user.uid));
      setLoading(false);
    })();
  }, [user]);

  if (!user) return null;

  const chartData: TrendPoint[] = [...entries]
    .filter((e) => e.weight != null)
    .reverse()
    .map((e) => ({
      date: e.date.toDate().toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      value: e.weight as number,
    }));

  return (
    <div className="flex flex-col gap-6">
      <BodyMetricForm userId={user.uid} defaultUnit={getDefaultUnit()} onSaved={refresh} />
      <TrendChart data={chartData} valueLabel="Weight" />
      {loading ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : entries.length === 0 ? (
        <p className="rounded border border-dashed border-gray-300 px-4 py-6 text-center text-sm text-gray-500 dark:border-gray-700">
          No entries yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="flex justify-between rounded bg-gray-50 px-3 py-1.5 text-sm dark:bg-gray-900"
            >
              <span>{entry.date.toDate().toLocaleDateString()}</span>
              <span>
                {entry.weight}
                {entry.weightUnit}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
