"use client";

import clsx from "clsx";
import Link from "next/link";
import { useState } from "react";
import { Card, EmptyState } from "@/components/ui/Card";
import { IconButton } from "@/components/ui/Button";
import { SectionLabel } from "@/components/ui/PageHeader";
import { CloseIcon, MicIcon, VideoIcon } from "@/components/ui/icons";
import { deleteSetEntry } from "@/lib/firestore/setEntries";
import { liftForExercise } from "@/lib/formcheck/lifts";
import type { Exercise, FormCheck, RoutineExerciseSpec, SetEntry } from "@/lib/types";
import { formatNumber, summariseVolume } from "@/lib/utils/format";

interface ActiveSessionPanelProps {
  sets: SetEntry[];
  exercisesById: Map<string, Exercise>;
  /** Routine targets: adds "2 / 4 · target 4 × 8" headers and an "Up next" list. */
  targets?: RoutineExerciseSpec[];
  /** Saved form checks for this session: a set with one shows its score. */
  formChecks?: FormCheck[];
  /** Adds a "Check form" link to sets of lifts that can be scored; says where to come back to. */
  checkFormFrom?: "log" | "history";
  /** Called after a set is deleted, for pages that load sets once instead of subscribing. */
  onSetDeleted?: (setId: string) => void;
}

const scoreTone = (score: number | null) =>
  score === null ? "border-line text-muted" : score >= 85 ? "border-accent-line text-accent-bright" : score >= 65 ? "border-amber/50 text-amber" : "border-pink/50 text-pink";

export function ActiveSessionPanel({ sets, exercisesById, targets, formChecks, checkFormFrom, onSetDeleted }: ActiveSessionPanelProps) {
  const [deleting, setDeleting] = useState<Set<string>>(new Set());
  async function handleDelete(setId: string) {
    setDeleting((prev) => new Set(prev).add(setId));
    try {
      await deleteSetEntry(setId);
      onSetDeleted?.(setId);
    } finally {
      setDeleting((prev) => {
        const next = new Set(prev);
        next.delete(setId);
        return next;
      });
    }
  }
  const checkBySet = new Map((formChecks ?? []).filter((c) => c.setEntryId).map((c) => [c.setEntryId as string, c]));
  const grouped = new Map<string, SetEntry[]>();
  for (const set of sets) {
    const list = grouped.get(set.exerciseId) ?? [];
    list.push(set);
    grouped.set(set.exerciseId, list);
  }

  const targetById = new Map((targets ?? []).map((t) => [t.exerciseId, t]));
  // Routine exercises first, in routine order, then anything else that was logged.
  const loggedOrder = [
    ...(targets ?? []).map((t) => t.exerciseId).filter((id) => grouped.has(id)),
    ...Array.from(grouped.keys()).filter((id) => !targetById.has(id)),
  ];
  const upNext = (targets ?? []).filter((t) => !grouped.has(t.exerciseId));
  const nameOf = (id: string) => exercisesById.get(id)?.name ?? "Unknown exercise";

  return (
    <div className="flex flex-col gap-3.5 lg:gap-4">
      {sets.length === 0 && <EmptyState>No sets logged yet. Add your first set below.</EmptyState>}

      {loggedOrder.map((exerciseId) => {
        const exerciseSets = grouped.get(exerciseId) ?? [];
        const target = targetById.get(exerciseId);
        const done = target ? exerciseSets.length >= target.targetSets : false;
        const { volume, unit } = summariseVolume(exerciseSets);

        return (
          <Card as="section" key={exerciseId} padding="none" className="flex flex-col gap-1.5 px-3.5 pt-3 pb-1 lg:px-5 lg:pt-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="truncate text-[15px] font-semibold lg:text-[17px]">{nameOf(exerciseId)}</h2>
              {target ? (
                <span className={clsx("shrink-0 text-xs font-semibold lg:text-[13px]", done ? "text-accent-bright" : "text-amber")}>
                  {exerciseSets.length} / {target.targetSets} · target {target.targetSets} × {target.targetReps}
                </span>
              ) : (
                <span className="shrink-0 text-xs text-muted lg:text-[13px]">
                  {exerciseSets.length} {exerciseSets.length === 1 ? "set" : "sets"} · {formatNumber(volume)}
                  {unit ? ` ${unit}` : ""}
                </span>
              )}
            </div>
            <ul className="flex flex-col">
              {exerciseSets.map((set) => (
                <li key={set.id} className="flex h-11 items-center gap-2.5 border-t border-line lg:h-12 lg:gap-4">
                  <span className="w-[22px] text-[13px] text-muted lg:w-12">
                    <span className="hidden lg:inline">Set </span>
                    {set.setNumber}
                  </span>
                  <span className="flex-1 text-[15px] font-medium">
                    {formatNumber(set.weight)} {set.unit} × {set.reps}
                  </span>
                  {checkFormFrom && checkBySet.has(set.id) ? (
                    <Link
                      href={`/form-check/${checkBySet.get(set.id)!.id}`}
                      title="Form check score"
                      aria-label={`Form check for set ${set.setNumber}`}
                      className={clsx(
                        "flex h-7 min-w-9 items-center justify-center rounded-full border px-2 text-xs font-semibold",
                        scoreTone(checkBySet.get(set.id)!.score),
                      )}
                    >
                      {checkBySet.get(set.id)!.score ?? "–"}
                    </Link>
                  ) : (
                    checkFormFrom &&
                    liftForExercise(exercisesById.get(set.exerciseId)) && (
                      <Link
                        href={`/form-check?${new URLSearchParams({ exercise: set.exerciseId, session: set.sessionId, set: set.id, from: checkFormFrom })}`}
                        title="Check form"
                        aria-label={`Check form for set ${set.setNumber}`}
                        className="flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:text-accent-bright"
                      >
                        <VideoIcon size={17} />
                      </Link>
                    )
                  )}
                  {set.source === "voice" && (
                    <span
                      className="flex items-center text-muted"
                      role="img"
                      aria-label="Logged by voice"
                      title={set.rawVoiceTranscript}
                    >
                      <MicIcon size={16} />
                    </span>
                  )}
                  <IconButton
                    label={`Delete set ${set.setNumber}`}
                    onClick={() => handleDelete(set.id)}
                    loading={deleting.has(set.id)}
                    className="hover:text-pink"
                  >
                    <CloseIcon size={16} />
                  </IconButton>
                </li>
              ))}
            </ul>
          </Card>
        );
      })}

      {upNext.length > 0 && (
        <section className="flex flex-col gap-1.5 lg:gap-3">
          <SectionLabel className="lg:hidden">Up next</SectionLabel>
          {upNext.map((spec) => (
            <div
              key={spec.exerciseId}
              className="flex h-10 items-center justify-between gap-3 rounded-field border border-dashed border-line-strong px-3.5 lg:h-auto lg:rounded-card lg:border-solid lg:border-line lg:bg-surface lg:px-5 lg:py-3.5"
            >
              <span className="truncate text-sm text-fg-3 lg:text-[17px] lg:font-semibold">{nameOf(spec.exerciseId)}</span>
              <span className="shrink-0 text-[13px] text-muted">
                0 / {spec.targetSets} · {spec.targetSets} × {spec.targetReps}
              </span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
