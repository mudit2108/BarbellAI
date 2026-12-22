"use client";

// Form check trends for one exercise on the Progress page: set score and peak speed over time,
// plus links to the most recent saved checks.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { TrendChart } from "@/components/charts/TrendChart";
import { Card } from "@/components/ui/Card";
import { useAuth } from "@/lib/auth/AuthProvider";
import { getFormChecksForExercise } from "@/lib/firestore/formChecks";
import type { FormCheck } from "@/lib/types";

const dateOf = (c: FormCheck) =>
  c.createdAt ? c.createdAt.toDate().toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "Just now";

export function FormProgress({ exerciseId }: { exerciseId: string }) {
  const { user } = useAuth();
  const [loaded, setLoaded] = useState<{ exerciseId: string; checks: FormCheck[] } | null>(null);

  useEffect(() => {
    if (!user || !exerciseId) return;
    getFormChecksForExercise(user.uid, exerciseId).then(
      (checks) => setLoaded({ exerciseId, checks }),
      () => setLoaded({ exerciseId, checks: [] }),
    );
  }, [user, exerciseId]);

  const checks = useMemo(() => (loaded?.exerciseId === exerciseId ? loaded.checks : []), [loaded, exerciseId]);
  const scores = useMemo(
    () => checks.filter((c) => c.score !== null).map((c) => ({ date: dateOf(c), value: c.score as number })),
    [checks],
  );
  // Speeds are only comparable in real units, so relative ones (no height set) are left out.
  const speeds = useMemo(
    () => checks.filter((c) => c.peakSpeed !== null && c.units === "cm").map((c) => ({ date: dateOf(c), value: c.peakSpeed as number })),
    [checks],
  );

  if (checks.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-[13px] font-semibold tracking-[0.8px] text-muted uppercase">Form checks</h2>
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
        <Card as="section" padding="none" className="flex flex-col gap-2 px-3 pt-3.5 pb-2.5 lg:px-6 lg:py-5">
          <h3 className="text-[13px] font-semibold text-muted lg:text-base lg:text-fg">Form score</h3>
          <TrendChart data={scores} valueLabel="Form score" unit="/ 100" height={180} />
        </Card>
        <Card as="section" padding="none" className="flex flex-col gap-2 px-3 pt-3.5 pb-2.5 lg:px-6 lg:py-5">
          <h3 className="text-[13px] font-semibold text-muted lg:text-base lg:text-fg">Peak speed</h3>
          {speeds.length ? (
            <TrendChart data={speeds} valueLabel="Peak speed" unit="m/s" height={180} />
          ) : (
            <p className="py-10 text-center text-sm text-muted">Add your height in Settings to track speed in m/s.</p>
          )}
        </Card>
      </div>
      <ul className="flex flex-col gap-1.5 text-sm">
        {checks
          .slice(-5)
          .reverse()
          .map((c) => (
            <li key={c.id}>
              <Link href={`/form-check/${c.id}`} className="text-accent-bright underline">
                {dateOf(c)}
              </Link>{" "}
              <span className="text-muted">
                · {c.score !== null ? `${c.score} / 100` : "not scored"} · {c.repCount} {c.repCount === 1 ? "rep" : "reps"}
                {c.variant ? ` · ${c.variant}` : ""}
              </span>
            </li>
          ))}
      </ul>
    </section>
  );
}
