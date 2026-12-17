"use client";

import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ActiveSessionPanel } from "@/components/log/ActiveSessionPanel";
import { useAuth } from "@/lib/auth/AuthProvider";
import { getExercisesForUser } from "@/lib/firestore/exercises";
import { getSetsForSession } from "@/lib/firestore/setEntries";
import type { Exercise, SetEntry } from "@/lib/types";

export default function SessionDetailPage() {
  const { user } = useAuth();
  const params = useParams<{ sessionId: string }>();
  const [sets, setSets] = useState<SetEntry[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [sessionSets, userExercises] = await Promise.all([
        getSetsForSession(user.uid, params.sessionId),
        getExercisesForUser(user.uid),
      ]);
      setSets(sessionSets);
      setExercises(userExercises);
      setLoading(false);
    })();
  }, [user, params.sessionId]);

  const exercisesById = useMemo(() => new Map(exercises.map((ex) => [ex.id, ex])), [exercises]);
  const totalVolume = useMemo(() => sets.reduce((sum, s) => sum + s.reps * s.weight, 0), [sets]);

  if (!user || loading) return <div className="p-6 text-sm text-gray-500">Loading…</div>;

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-4 p-4">
      <h1 className="text-xl font-semibold">Workout Detail</h1>
      <p className="text-xs text-gray-500">Total volume: {Math.round(totalVolume)}</p>
      <ActiveSessionPanel sets={sets} exercisesById={exercisesById} />
    </div>
  );
}
