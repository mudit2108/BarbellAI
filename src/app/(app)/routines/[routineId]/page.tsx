"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { RoutineEditor } from "@/components/routines/RoutineEditor";
import { useAuth } from "@/lib/auth/AuthProvider";
import { getExercisesForUser } from "@/lib/firestore/exercises";
import { getRoutineById } from "@/lib/firestore/routines";
import type { Exercise, RoutineTemplate } from "@/lib/types";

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
    return <div className="p-6 text-sm text-gray-500">Loading…</div>;
  }

  if (exercises.length === 0) {
    return (
      <p className="p-6 text-center text-sm text-gray-500">
        Add exercises from Settings before creating a routine.
      </p>
    );
  }

  return (
    <div>
      <h1 className="px-4 pt-4 text-xl font-semibold">{isNew ? "New Routine" : "Edit Routine"}</h1>
      <RoutineEditor userId={user.uid} exercises={exercises} routine={routine ?? undefined} />
    </div>
  );
}
