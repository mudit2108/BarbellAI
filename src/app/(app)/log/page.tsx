"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ActiveSessionPanel } from "@/components/log/ActiveSessionPanel";
import { SetEntryForm } from "@/components/log/SetEntryForm";
import { VoiceCaptureButton } from "@/components/log/VoiceCaptureButton";
import { VoiceConfirmDialog } from "@/components/log/VoiceConfirmDialog";
import { useAuth } from "@/lib/auth/AuthProvider";
import { getExercisesForUser } from "@/lib/firestore/exercises";
import { getRoutineById, getRoutinesForUser } from "@/lib/firestore/routines";
import { seedDefaultExercisesIfNeeded } from "@/lib/firestore/seedExercises";
import { subscribeToSessionSets } from "@/lib/firestore/setEntries";
import { endSession, getActiveSession, startSession } from "@/lib/firestore/workoutSessions";
import type { Exercise, RoutineTemplate, SetEntry, WorkoutSession } from "@/lib/types";
import { getDefaultUnit } from "@/lib/utils/preferences";
import type { ParsedSetCommand } from "@/lib/voice/parser";

export default function LogWorkoutPage() {
  const { user } = useAuth();
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [routines, setRoutines] = useState<RoutineTemplate[]>([]);
  const [session, setSession] = useState<WorkoutSession | null | undefined>(undefined);
  const [activeRoutine, setActiveRoutine] = useState<RoutineTemplate | null>(null);
  const [sets, setSets] = useState<SetEntry[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [voiceResult, setVoiceResult] = useState<{ parsed: ParsedSetCommand; rawTranscript: string } | null>(
    null,
  );

  useEffect(() => {
    if (!user) return;
    (async () => {
      await seedDefaultExercisesIfNeeded(user.uid);
      const [userExercises, activeSession, userRoutines] = await Promise.all([
        getExercisesForUser(user.uid),
        getActiveSession(user.uid),
        getRoutinesForUser(user.uid),
      ]);
      setExercises(userExercises);
      setSession(activeSession);
      setRoutines(userRoutines);
      if (activeSession?.routineId) {
        setActiveRoutine(await getRoutineById(activeSession.routineId));
      }
    })();
  }, [user]);

  useEffect(() => {
    if (!session || !user) return undefined;
    const unsubscribe = subscribeToSessionSets(user.uid, session.id, setSets);
    return () => {
      unsubscribe();
      setSets([]);
    };
  }, [session, user]);

  const exercisesById = useMemo(() => new Map(exercises.map((ex) => [ex.id, ex])), [exercises]);

  const handleStart = useCallback(
    async (routineId?: string) => {
      if (!user) return;
      await startSession(user.uid, routineId);
      setSession(await getActiveSession(user.uid));
      setActiveRoutine(routineId ? (routines.find((r) => r.id === routineId) ?? null) : null);
    },
    [user, routines],
  );

  const handleFinish = useCallback(async () => {
    if (!session) return;
    await endSession(session.id);
    setSession(null);
    setActiveRoutine(null);
  }, [session]);

  if (!user || session === undefined) {
    return <div className="p-6 text-sm text-gray-500">Loading…</div>;
  }

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-6 p-4">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">
          {activeRoutine ? activeRoutine.name : "Log Workout"}
        </h1>
        {session && (
          <button
            onClick={handleFinish}
            className="rounded-full border border-gray-300 px-4 py-1.5 text-sm font-medium dark:border-gray-700"
          >
            Finish
          </button>
        )}
      </header>

      {!session && (
        <div className="flex flex-col gap-3">
          <button
            onClick={() => handleStart()}
            className="rounded-full bg-black px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-black"
          >
            Start Workout
          </button>
          {routines.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium text-gray-500">Or start from a routine</p>
              {routines.map((routine) => (
                <button
                  key={routine.id}
                  onClick={() => handleStart(routine.id)}
                  className="rounded-full border border-gray-300 px-4 py-2 text-left text-sm font-medium dark:border-gray-700"
                >
                  {routine.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {session && (
        <>
          {activeRoutine && (
            <ul className="flex flex-col gap-1 rounded border border-gray-200 p-3 text-xs dark:border-gray-800">
              {activeRoutine.exercises.map((spec) => {
                const loggedCount = sets.filter((s) => s.exerciseId === spec.exerciseId).length;
                return (
                  <li key={spec.exerciseId} className="flex justify-between">
                    <span>{exercisesById.get(spec.exerciseId)?.name ?? "?"}</span>
                    <span className="text-gray-500">
                      {loggedCount}/{spec.targetSets} sets × {spec.targetReps} reps
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          <ActiveSessionPanel sets={sets} exercisesById={exercisesById} />

          {showForm ? (
            <SetEntryForm
              sessionId={session.id}
              ownerId={user.uid}
              exercises={exercises}
              existingSets={sets}
              defaultValues={{ unit: getDefaultUnit() }}
              onSaved={() => setShowForm(false)}
              onCancel={() => setShowForm(false)}
            />
          ) : (
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowForm(true)}
                className="flex-1 rounded-full border border-gray-300 px-4 py-2 text-sm font-medium dark:border-gray-700"
              >
                + Add Set
              </button>
              <VoiceCaptureButton
                exercises={exercises}
                onResult={(parsed, rawTranscript) => setVoiceResult({ parsed, rawTranscript })}
              />
            </div>
          )}

          {voiceResult && (
            <VoiceConfirmDialog
              sessionId={session.id}
              ownerId={user.uid}
              exercises={exercises}
              existingSets={sets}
              parsed={voiceResult.parsed}
              rawTranscript={voiceResult.rawTranscript}
              onClose={() => setVoiceResult(null)}
            />
          )}
        </>
      )}
    </div>
  );
}
