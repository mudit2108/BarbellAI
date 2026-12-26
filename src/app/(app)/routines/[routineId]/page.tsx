"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { RoutineEditor } from "@/components/routines/RoutineEditor";
import { EmptyState } from "@/components/ui/Card";
import { useAuth } from "@/lib/auth/AuthProvider";
import { getExercisesForUser } from "@/lib/firestore/exercises";
import { getRoutineById } from "@/lib/firestore/routines";
import type { Exercise, RoutineTemplate } from "@/lib/types";
import { PageLoader } from "@/components/ui/Spinner";

export default function RoutineEditorPage() {
  const { user } = useAuth();
  const params = useParams<{ routineId: string }>();
  const isNew = params.routineId === "new";

  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [routine, setRoutine] = useState<RoutineTemplate | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const userExercises = await getExercisesForUser(user.uid);
      setExercises(userExercises);
      if (!isNew) {
        setRoutine(await getRoutineById(params.routineId));
      }
      setLoading(false);
    })();
  }, [user, isNew, params.routineId]);

  if (loading || !user) {
    return <PageLoader />;
  }

  const header = (
    <header className="grid min-h-11 grid-cols-[64px_1fr_64px] items-center lg:flex lg:flex-row-reverse lg:justify-end lg:gap-4">
      <Link href="/routines" className="flex h-11 items-center text-[15px] font-medium text-muted hover:text-fg lg:ml-auto">
        Cancel
      </Link>
      <h1 className="truncate text-center font-display text-[26px] leading-7 font-bold tracking-[0.5px] uppercase lg:text-left lg:text-[32px] lg:leading-9">
        {isNew ? "New routine" : "Edit routine"}
      </h1>
    </header>
  );

  if (exercises.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {header}
        <EmptyState>
          Add exercises from{" "}
          <Link href="/settings" className="font-semibold text-accent-bright hover:text-accent-hover">
            Settings
          </Link>{" "}
          before creating a routine.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3.5 lg:gap-6">
      {header}
      <RoutineEditor userId={user.uid} exercises={exercises} routine={routine ?? undefined} />
    </div>
  );
}
