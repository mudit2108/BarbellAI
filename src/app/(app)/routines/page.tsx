"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { getExercisesForUser } from "@/lib/firestore/exercises";
import { getRoutinesForUser } from "@/lib/firestore/routines";
import type { Exercise, RoutineTemplate } from "@/lib/types";

export default function RoutinesPage() {
  const { user } = useAuth();
  const [routines, setRoutines] = useState<RoutineTemplate[]>([]);
  const [exercisesById, setExercisesById] = useState<Map<string, Exercise>>(new Map());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [userRoutines, exercises] = await Promise.all([
        getRoutinesForUser(user.uid),
        getExercisesForUser(user.uid),
      ]);
      setRoutines(userRoutines);
      setExercisesById(new Map(exercises.map((ex) => [ex.id, ex])));
      setLoading(false);
    })();
  }, [user]);

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-4 p-4">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Routines</h1>
        <Link
          href="/routines/new"
          className="rounded-full bg-black px-4 py-1.5 text-sm font-medium text-white dark:bg-white dark:text-black"
        >
          + New
        </Link>
      </header>

      {loading && <p className="text-sm text-gray-500">Loading…</p>}

      {!loading && routines.length === 0 && (
        <p className="rounded border border-dashed border-gray-300 px-4 py-6 text-center text-sm text-gray-500 dark:border-gray-700">
          No routines yet. Create one to start sessions pre-filled with your usual exercises.
        </p>
      )}

      <ul className="flex flex-col gap-2">
        {routines.map((routine) => (
          <li key={routine.id}>
            <Link
              href={`/routines/${routine.id}`}
              className="block rounded border border-gray-200 px-4 py-3 dark:border-gray-800"
            >
              <p className="font-medium">{routine.name}</p>
              <p className="mt-1 text-xs text-gray-500">
                {routine.exercises
                  .map((spec) => exercisesById.get(spec.exerciseId)?.name ?? "?")
                  .join(", ")}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
