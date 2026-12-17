"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { getRoutinesForUser } from "@/lib/firestore/routines";
import { getSessionHistory } from "@/lib/firestore/workoutSessions";
import type { RoutineTemplate, WorkoutSession } from "@/lib/types";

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

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-4 p-4">
      <h1 className="text-xl font-semibold">History</h1>

      {loading && <p className="text-sm text-gray-500">Loading…</p>}

      {!loading && sessions.length === 0 && (
        <p className="rounded border border-dashed border-gray-300 px-4 py-6 text-center text-sm text-gray-500 dark:border-gray-700">
          No past workouts yet.
        </p>
      )}

      <ul className="flex flex-col gap-2">
        {sessions.map((session) => (
          <li key={session.id}>
            <Link
              href={`/history/${session.id}`}
              className="block rounded border border-gray-200 px-4 py-3 dark:border-gray-800"
            >
              <p className="font-medium">
                {session.startedAt.toDate().toLocaleDateString(undefined, {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                })}
                {!session.endedAt && <span className="ml-2 text-xs text-blue-500">in progress</span>}
              </p>
              {session.routineId && (
                <p className="text-xs text-gray-500">{routinesById.get(session.routineId)?.name}</p>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
