"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { buttonClasses } from "@/components/ui/Button";
import { Card, EmptyState } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { PlusIcon } from "@/components/ui/icons";
import { useAuth } from "@/lib/auth/AuthProvider";
import { getExercisesForUser } from "@/lib/firestore/exercises";
import { getRoutinesForUser } from "@/lib/firestore/routines";
import type { Exercise, RoutineTemplate } from "@/lib/types";
import { PageLoader } from "@/components/ui/Spinner";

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
    <div className="flex flex-col gap-3.5 lg:gap-6">
      <PageHeader
        title="Routines"
        actions={
          <Link href="/routines/new" className={buttonClasses({ pill: true, className: "h-10 px-3.5 text-sm" })}>
            <PlusIcon size={18} />
            New routine
          </Link>
        }
      />

      {loading && <PageLoader />}

      {!loading && routines.length === 0 && (
        <EmptyState>No routines yet. Create one to start sessions pre-filled with your usual exercises.</EmptyState>
      )}

      <ul className="grid gap-3.5 lg:grid-cols-2 lg:gap-4 xl:grid-cols-3">
        {routines.map((routine) => (
          <li key={routine.id}>
            <Card as="article" padding="none" className="flex h-full flex-col gap-2.5 px-4 py-3.5">
              <h2 className="truncate text-[17px] font-semibold">{routine.name}</h2>
              <ul className="flex flex-1 flex-col gap-1 text-sm">
                {routine.exercises.map((spec, i) => (
                  <li key={`${spec.exerciseId}-${i}`} className="flex justify-between gap-3">
                    <span className="truncate text-fg-2">{exercisesById.get(spec.exerciseId)?.name ?? "?"}</span>
                    <span className="shrink-0 text-muted">
                      {spec.targetSets} × {spec.targetReps}
                    </span>
                  </li>
                ))}
              </ul>
              <Link
                href={`/routines/${routine.id}`}
                className={buttonClasses({ variant: "secondary", block: true, className: "h-10 text-sm" })}
                aria-label={`Edit ${routine.name}`}
              >
                Edit
              </Link>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
