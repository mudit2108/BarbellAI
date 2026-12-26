"use client";

import clsx from "clsx";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActiveSessionPanel } from "@/components/log/ActiveSessionPanel";
import { SetEntryForm } from "@/components/log/SetEntryForm";
import { VoiceCaptureButton } from "@/components/log/VoiceCaptureButton";
import { VoiceConfirmDialog } from "@/components/log/VoiceConfirmDialog";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeader, SectionLabel } from "@/components/ui/PageHeader";
import { CheckIcon, ChevronRightIcon, PlusIcon, VideoIcon } from "@/components/ui/icons";
import { useAuth } from "@/lib/auth/AuthProvider";
import { getExercisesForUser } from "@/lib/firestore/exercises";
import { getRoutineById, getRoutinesForUser } from "@/lib/firestore/routines";
import { seedDefaultExercisesIfNeeded } from "@/lib/firestore/seedExercises";
import { getFormChecksForSession } from "@/lib/firestore/formChecks";
import { subscribeToSessionSets } from "@/lib/firestore/setEntries";
import { endSession, getActiveSession, startSession } from "@/lib/firestore/workoutSessions";
import type { Exercise, FormCheck, RoutineExerciseSpec, RoutineTemplate, SetEntry, WorkoutSession } from "@/lib/types";
import { formatShortDate, formatTime } from "@/lib/utils/format";
import { getDefaultUnit } from "@/lib/utils/preferences";
import type { ParsedSetCommand } from "@/lib/voice/parser";
import { PageLoader } from "@/components/ui/Spinner";

export default function LogWorkoutPage() {
  const { user } = useAuth();
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [routines, setRoutines] = useState<RoutineTemplate[]>([]);
  const [session, setSession] = useState<WorkoutSession | null | undefined>(undefined);
  const [activeRoutine, setActiveRoutine] = useState<RoutineTemplate | null>(null);
  const [sets, setSets] = useState<SetEntry[]>([]);
  const [formChecks, setFormChecks] = useState<FormCheck[]>([]);
  const [showForm, setShowForm] = useState(false);
  // Which action is running: "start" (empty workout), a routine id, or "finish".
  const [pending, setPending] = useState<string | null>(null);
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
    // Checks saved for this workout's sets (from the form check page, which remounts this one on return).
    getFormChecksForSession(user.uid, session.id).then(setFormChecks, () => {});
    return () => {
      unsubscribe();
      setSets([]);
      setFormChecks([]);
    };
  }, [session, user]);

  const exercisesById = useMemo(() => new Map(exercises.map((ex) => [ex.id, ex])), [exercises]);

  const handleStart = useCallback(
    async (routineId?: string) => {
      if (!user) return;
      setPending(routineId ?? "start");
      try {
        await startSession(user.uid, routineId);
        setSession(await getActiveSession(user.uid));
        setActiveRoutine(routineId ? (routines.find((r) => r.id === routineId) ?? null) : null);
      } finally {
        setPending(null);
      }
    },
    [user, routines],
  );

  const handleFinish = useCallback(async () => {
    if (!session) return;
    setPending("finish");
    try {
      await endSession(session.id);
      setSession(null);
      setActiveRoutine(null);
    } finally {
      setPending(null);
    }
  }, [session]);

  if (!user || session === undefined) {
    return <PageLoader />;
  }

  if (!session) {
    return (
      <div className="flex flex-col gap-4 lg:gap-6">
        <PageHeader
          title="Log workout"
          actions={<span className="text-[13px] text-muted lg:text-sm">{formatShortDate(new Date())}</span>}
        />
        <Button
          size="lg"
          onClick={() => handleStart()}
          loading={pending === "start"}
          disabled={pending !== null}
          className="lg:self-start lg:px-8"
        >
          {pending !== "start" && <PlusIcon size={20} />}
          Start empty workout
        </Button>
        {routines.length > 0 && (
          <section className="flex flex-col gap-2 lg:gap-3">
            <SectionLabel>Or start from a routine</SectionLabel>
            <ul className="grid gap-2 lg:grid-cols-2 lg:gap-3 xl:grid-cols-3">
              {routines.map((routine) => (
                <li key={routine.id}>
                  <Card padding="none" className="flex items-center gap-3 py-3 pr-3 pl-4">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-base font-semibold">{routine.name}</span>
                      <span className="truncate text-[13px] text-muted">
                        {routine.exercises.length} {routine.exercises.length === 1 ? "exercise" : "exercises"}
                        {routine.exercises.length > 0 && " · "}
                        {routine.exercises.map((spec) => exercisesById.get(spec.exerciseId)?.name ?? "?").join(", ")}
                      </span>
                    </div>
                    <Button
                      variant="soft"
                      onClick={() => handleStart(routine.id)}
                      loading={pending === routine.id}
                      disabled={pending !== null}
                      className="h-10 text-sm"
                      aria-label={`Start ${routine.name}`}
                    >
                      Start
                    </Button>
                  </Card>
                </li>
              ))}
            </ul>
          </section>
        )}
        <Link
          href="/form-check"
          className="flex items-center gap-3.5 rounded-card border border-accent-line bg-accent-soft px-4 py-3.5 transition-colors hover:border-accent lg:max-w-md"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-tile bg-accent text-accent-ink">
            <VideoIcon size={22} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-base font-semibold">Check a lift&apos;s form</span>
            <span className="text-[13px] leading-[18px] text-fg-3">Film a set and see how it&apos;s tracked</span>
          </span>
          <ChevronRightIcon size={18} className="text-accent-bright" />
        </Link>
      </div>
    );
  }

  const targets = activeRoutine?.exercises;
  const startedAt = session.startedAt.toDate();

  return (
    <div className="flex flex-col gap-3.5 lg:gap-6">
      <PageHeader
        title={activeRoutine ? activeRoutine.name : "Workout"}
        subtitle={
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2 rounded-full bg-accent" />
            In progress · started {formatTime(startedAt)} · {sets.length} {sets.length === 1 ? "set" : "sets"}
          </span>
        }
        actions={
          <Button variant="secondary" pill onClick={handleFinish} loading={pending === "finish"} className="h-10 text-sm lg:h-11 lg:rounded-field lg:px-5 lg:text-[15px]">
            Finish<span className="hidden lg:inline">&nbsp;workout</span>
          </Button>
        }
      />

      <div className="flex flex-col gap-3.5 lg:grid lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="flex flex-col gap-3.5 lg:gap-4">
          <ActiveSessionPanel
            sets={sets}
            exercisesById={exercisesById}
            targets={targets}
            formChecks={formChecks}
            checkFormFrom="log"
          />

          {/* Mobile: manual entry is tucked behind a button. */}
          <div className="lg:hidden">
            {showForm ? (
              <Card>
                <SetEntryForm
                  sessionId={session.id}
                  ownerId={user.uid}
                  exercises={exercises}
                  existingSets={sets}
                  defaultValues={{ unit: getDefaultUnit() }}
                  onSaved={() => setShowForm(false)}
                  onCancel={() => setShowForm(false)}
                />
              </Card>
            ) : (
              <Button variant="secondary" size="lg" block onClick={() => setShowForm(true)} className="h-12 text-[15px]">
                <PlusIcon size={18} />
                Add set manually
              </Button>
            )}
          </div>
        </div>

        <div className="order-first flex flex-col gap-3.5 lg:order-none lg:gap-4">
          <VoiceCaptureButton
            exercises={exercises}
            onResult={(parsed, rawTranscript) => setVoiceResult({ parsed, rawTranscript })}
          />

          {/* Desktop: manual entry is always visible. */}
          <Card padding="none" className="hidden flex-col gap-3.5 p-5 lg:flex">
            <h2 className="text-[15px] font-semibold">Add set</h2>
            <SetEntryForm
              sessionId={session.id}
              ownerId={user.uid}
              exercises={exercises}
              existingSets={sets}
              defaultValues={{ unit: getDefaultUnit() }}
            />
          </Card>

          {targets && targets.length > 0 && <RoutineProgress targets={targets} sets={sets} exercisesById={exercisesById} />}
        </div>
      </div>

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
    </div>
  );
}

// Desktop sidebar card: overall routine completion.
function RoutineProgress({
  targets,
  sets,
  exercisesById,
}: {
  targets: RoutineExerciseSpec[];
  sets: SetEntry[];
  exercisesById: Map<string, Exercise>;
}) {
  const rows = targets.map((spec) => ({
    spec,
    logged: sets.filter((s) => s.exerciseId === spec.exerciseId).length,
  }));
  const total = rows.reduce((sum, r) => sum + r.spec.targetSets, 0);
  const done = rows.reduce((sum, r) => sum + Math.min(r.logged, r.spec.targetSets), 0);
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  return (
    <Card padding="none" className="hidden flex-col gap-3 p-5 lg:flex">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold">Routine progress</h2>
        <span className="text-[13px] text-muted">
          {done} / {total} sets
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Routine progress"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 overflow-hidden rounded-full bg-line"
      >
        <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
      </div>
      <ul className="flex flex-col gap-2 text-sm">
        {rows.map(({ spec, logged }) => {
          const complete = logged >= spec.targetSets;
          return (
            <li key={spec.exerciseId} className={clsx("flex items-center gap-2.5", logged === 0 && "text-muted")}>
              <span
                aria-hidden="true"
                className={clsx(
                  "flex size-[18px] shrink-0 items-center justify-center rounded-full border",
                  complete
                    ? "border-accent bg-accent text-accent-ink"
                    : logged > 0
                      ? "border-amber text-amber"
                      : "border-line-strong",
                )}
              >
                {complete && <CheckIcon size={12} strokeWidth={3} />}
              </span>
              <span className="truncate">{exercisesById.get(spec.exerciseId)?.name ?? "?"}</span>
              <span className="ml-auto shrink-0 text-xs text-muted">
                {logged}/{spec.targetSets}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
