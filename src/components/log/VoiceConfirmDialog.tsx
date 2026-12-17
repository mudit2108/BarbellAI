"use client";

import { SetEntryForm } from "@/components/log/SetEntryForm";
import { Badge } from "@/components/ui/Badge";
import type { Exercise, SetEntry } from "@/lib/types";
import { getDefaultUnit } from "@/lib/utils/preferences";
import type { ParsedSetCommand } from "@/lib/voice/parser";

interface VoiceConfirmDialogProps {
  sessionId: string;
  ownerId: string;
  exercises: Exercise[];
  existingSets: SetEntry[];
  parsed: ParsedSetCommand;
  rawTranscript: string;
  onClose: () => void;
}

// Every voice result — however confident — lands here before anything is
// written to Firestore. The form below is the exact same one manual entry
// uses, so a bad or partial parse just surfaces as a field to fix, not a
// silent bad write.
export function VoiceConfirmDialog({
  sessionId,
  ownerId,
  exercises,
  existingSets,
  parsed,
  rawTranscript,
  onClose,
}: VoiceConfirmDialogProps) {
  const caption =
    parsed.confidence === "high"
      ? `Heard: "${rawTranscript}"`
      : `Heard: "${rawTranscript}" — double check the fields below, some details weren't caught.`;

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-scrim sm:items-center sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="voice-confirm-title"
        className="flex max-h-[92dvh] w-full flex-col gap-4 overflow-y-auto rounded-t-sheet border-t border-line-strong bg-surface px-5 pt-2.5 pb-[max(32px,env(safe-area-inset-bottom))] sm:max-w-md sm:rounded-sheet sm:border sm:p-6"
      >
        <div aria-hidden="true" className="h-1 w-10 shrink-0 self-center rounded-sm bg-line-handle sm:hidden" />
        <h2
          id="voice-confirm-title"
          className="font-display text-2xl font-bold tracking-[0.5px] uppercase"
        >
          Confirm set
        </h2>
        <SetEntryForm
          sessionId={sessionId}
          ownerId={ownerId}
          exercises={exercises}
          existingSets={existingSets}
          defaultValues={{
            exerciseId: parsed.exerciseId ?? "",
            sets: parsed.sets ?? 1,
            reps: parsed.reps ?? undefined,
            weight: parsed.weight ?? undefined,
            unit: parsed.unit ?? getDefaultUnit(),
          }}
          source="voice"
          rawVoiceTranscript={rawTranscript}
          caption={caption}
          exerciseBadge={
            parsed.exerciseId ? <Badge tone="accent">Matched</Badge> : <Badge tone="amber">Pick one</Badge>
          }
          footnote="Not right? Edit the fields above before saving."
          onSaved={onClose}
          onCancel={onClose}
        />
      </section>
    </div>
  );
}
