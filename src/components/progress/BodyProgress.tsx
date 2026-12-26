"use client";

import clsx from "clsx";
import { useCallback, useEffect, useState } from "react";
import { BodyMetricForm } from "@/components/body-metrics/BodyMetricForm";
import { TrendChart, type TrendPoint } from "@/components/charts/TrendChart";
import { Card, EmptyState } from "@/components/ui/Card";
import { SectionLabel } from "@/components/ui/PageHeader";
import { useAuth } from "@/lib/auth/AuthProvider";
import { getBodyMetricsForUser } from "@/lib/firestore/bodyMetrics";
import type { BodyMetricEntry } from "@/lib/types";
import { formatNumber } from "@/lib/utils/format";
import { getDefaultUnit } from "@/lib/utils/preferences";
import { PageLoader } from "@/components/ui/Spinner";

function signed(value: number) {
  const rounded = Math.round(value * 10) / 10;
  return `${rounded > 0 ? "+" : rounded < 0 ? "−" : "±"}${formatNumber(Math.abs(rounded))}`;
}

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

  // Entries arrive newest first.
  const weighed = entries.filter((e) => e.weight != null);
  const chartData: TrendPoint[] = [...weighed].reverse().map((e) => ({
    date: e.date.toDate().toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    value: e.weight as number,
  }));
  const latest = weighed[0];
  const oldest = weighed[weighed.length - 1];
  const sameUnit = weighed.every((e) => e.weightUnit === latest?.weightUnit);
  const totalChange =
    weighed.length > 1 && sameUnit ? (latest.weight as number) - (oldest.weight as number) : null;

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <BodyMetricForm userId={user.uid} defaultUnit={getDefaultUnit()} onSaved={refresh} />

      {loading ? (
        <PageLoader />
      ) : (
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
        <Card as="section" padding="none" className="flex flex-col gap-2 px-3 pt-3.5 pb-2.5 lg:gap-4 lg:px-6 lg:py-5">
          <div className="flex items-baseline justify-between gap-3 px-0.5">
            <h2 className="text-[13px] font-semibold text-muted">Bodyweight</h2>
            {totalChange != null && (
              <span className="text-[13px] font-semibold text-accent-bright">
                {signed(totalChange)} {latest.weightUnit}
              </span>
            )}
          </div>
          <TrendChart data={chartData} valueLabel="Weight" unit={sameUnit ? latest?.weightUnit : undefined} />
        </Card>

        <section className="flex flex-col gap-1.5 lg:rounded-card lg:border lg:border-line lg:bg-surface lg:px-5 lg:py-4">
          <SectionLabel>Entries</SectionLabel>
          {entries.length === 0 ? (
            <EmptyState>No entries yet.</EmptyState>
          ) : (
            <ul className="flex flex-col">
              {entries.map((entry, i) => {
                const prev = entries[i + 1];
                const change =
                  entry.weight != null && prev?.weight != null && prev.weightUnit === entry.weightUnit
                    ? entry.weight - prev.weight
                    : null;
                return (
                  <li
                    key={entry.id}
                    className="flex h-10 items-center gap-3 border-b border-line text-sm last:border-b-0"
                  >
                    <span className="flex-1 text-fg-3">
                      {entry.date.toDate().toLocaleDateString(undefined, {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                    {change != null && (
                      <span className={clsx("text-xs tabular-nums", change <= 0 ? "text-accent-bright" : "text-fg-3")}>
                        {signed(change)}
                      </span>
                    )}
                    <span className="w-20 text-right font-semibold tabular-nums">
                      {entry.weight != null ? `${formatNumber(entry.weight)} ${entry.weightUnit ?? ""}` : "—"}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
      )}
    </div>
  );
}
