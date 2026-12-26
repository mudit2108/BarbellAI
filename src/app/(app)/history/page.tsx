"use client";

import clsx from "clsx";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { Stat } from "@/components/ui/Stat";
import { ChevronRightIcon } from "@/components/ui/icons";
import { useAuth } from "@/lib/auth/AuthProvider";
import { getRoutinesForUser } from "@/lib/firestore/routines";
import { getSessionHistory } from "@/lib/firestore/workoutSessions";
import type { RoutineTemplate, WorkoutSession } from "@/lib/types";
import { formatTime } from "@/lib/utils/format";
import { PageLoader } from "@/components/ui/Spinner";

export default function HistoryPage() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [routinesById, setRoutinesById] = useState<Map<string, RoutineTemplate>>(new Map());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [userSessions, routines] = await Promise.all([
        getSessionHistory(user.uid),
        getRoutinesForUser(user.uid),
      ]);
      setSessions(userSessions);
      setRoutinesById(new Map(routines.map((r) => [r.id, r])));
      setLoading(false);
    })();
  }, [user]);

  if (!user) return null;

  const now = new Date();
  const thisMonth = sessions.filter((s) => {
    const d = s.startedAt.toDate();
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }).length;
  const weekAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  const thisWeek = sessions.filter((s) => s.startedAt.toMillis() >= weekAgo).length;

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <PageHeader
        title="History"
        actions={
          <span className="text-[13px] text-muted lg:text-sm">
            {now.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
          </span>
        }
      />

      {loading && <PageLoader />}

      {!loading && sessions.length === 0 && <EmptyState>No past workouts yet.</EmptyState>}

      {!loading && sessions.length > 0 && (
        <div className="grid grid-cols-3 gap-2 lg:max-w-xl lg:gap-3">
          <Stat value={sessions.length} label={sessions.length === 1 ? "workout" : "workouts"} />
          <Stat value={thisMonth} label="this month" />
          <Stat value={thisWeek} label="last 7 days" tone="accent" />
        </div>
      )}

      <ul className="grid gap-2 lg:grid-cols-2 lg:gap-3">
        {sessions.map((session) => {
          const started = session.startedAt.toDate();
          const inProgress = !session.endedAt;
          const minutes = session.endedAt
            ? Math.max(1, Math.round((session.endedAt.toMillis() - session.startedAt.toMillis()) / 60000))
            : null;
          const routineName = session.routineId ? routinesById.get(session.routineId)?.name : undefined;
          return (
            <li key={session.id}>
              <Link
                href={`/history/${session.id}`}
                className={clsx(
                  "flex min-h-[72px] items-center gap-3 rounded-card border px-3.5 py-3 transition-colors",
                  inProgress
                    ? "border-accent-line bg-accent-soft hover:border-accent"
                    : "border-line bg-surface hover:border-line-strong",
                )}
              >
                <div className="w-11 shrink-0 text-center">
                  <div
                    className={clsx(
                      "text-[11px] font-semibold uppercase",
                      inProgress ? "text-accent-bright" : "text-muted",
                    )}
                  >
                    {started.toLocaleDateString(undefined, { weekday: "short" })}
                  </div>
                  <div className="font-display text-2xl leading-[26px] font-bold">{started.getDate()}</div>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-[15px] font-semibold">{routineName ?? "Workout"}</span>
                  <span className={clsx("truncate text-[13px]", inProgress ? "text-fg-3" : "text-muted")}>
                    {started.toLocaleDateString(undefined, { month: "short", day: "numeric" })} · Started{" "}
                    {formatTime(started)}
                    {minutes != null && ` · ${minutes} min`}
                  </span>
                </div>
                {inProgress ? (
                  <Badge tone="solid" className="px-2.5 py-1">
                    In progress
                  </Badge>
                ) : (
                  <ChevronRightIcon size={18} className="shrink-0 text-muted" />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
