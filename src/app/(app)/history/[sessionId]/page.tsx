"use client";

import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ActiveSessionPanel } from "@/components/log/ActiveSessionPanel";
import { PageHeader } from "@/components/ui/PageHeader";
import { Stat } from "@/components/ui/Stat";
import { useAuth } from "@/lib/auth/AuthProvider";
import { getExercisesForUser } from "@/lib/firestore/exercises";
import { getFormChecksForSession } from "@/lib/firestore/formChecks";
import { getSetsForSession } from "@/lib/firestore/setEntries";
import type { Exercise, FormCheck, SetEntry } from "@/lib/types";
import { formatCompact, formatShortDate, formatTime, summariseVolume } from "@/lib/utils/format";

export default function SessionDetailPage() {
  const { user } = useAuth();
  const params = useParams<{ sessionId: string }>();
  const [sets, setSets] = useState<SetEntry[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [formChecks, setFormChecks] = useState<FormCheck[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [sessionSets, userExercises, checks] = await Promise.all([
        getSetsForSession(user.uid, params.sessionId),
        getExercisesForUser(user.uid),
        getFormChecksForSession(user.uid, params.sessionId).catch(() => []),
      ]);
      setSets(sessionSets);
      setExercises(userExercises);
      setFormChecks(checks);
      setLoading(false);
    })();
  }, [user, params.sessionId]);

  const exercisesById = useMemo(() => new Map(exercises.map((ex) => [ex.id, ex])), [exercises]);
  const volume = useMemo(() => (sets.length > 0 ? summariseVolume(sets) : null), [sets]);

  if (!user || loading) return <p className="py-6 text-sm text-muted">Loading…</p>;

  // The page only loads sets, so the date/time range comes from when they were logged.
  const times = sets.map((s) => s.loggedAt.toDate()).sort((a, b) => a.getTime() - b.getTime());
  const subtitle =
    times.length > 0
      ? `${formatShortDate(times[0])} · ${formatTime(times[0])}${
          times.length > 1 ? `–${formatTime(times[times.length - 1])}` : ""
        }`
      : undefined;

  return (
    <div className="flex flex-col gap-4 lg:max-w-3xl lg:gap-6">
      <PageHeader title="Workout detail" subtitle={subtitle} back={{ href: "/history", label: "Back to history" }} />
      <div className="grid grid-cols-3 gap-2 lg:gap-3">
        <Stat value={sets.length} label={sets.length === 1 ? "set" : "sets"} />
        <Stat value={new Set(sets.map((s) => s.exerciseId)).size} label="exercises" />
        <Stat
          value={volume ? formatCompact(volume.volume) : 0}
          label={`${volume?.unit ? `${volume.unit} ` : ""}volume`}
        />
      </div>
      <ActiveSessionPanel sets={sets} exercisesById={exercisesById} formChecks={formChecks} checkFormFrom="history" />
    </div>
  );
}
