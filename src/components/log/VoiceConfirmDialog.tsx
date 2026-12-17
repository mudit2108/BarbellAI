"use client";

import { SetEntryForm } from "@/components/log/SetEntryForm";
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
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40 sm:items-center">
      <div className="w-full max-w-sm rounded-t-2xl bg-white p-4 sm:rounded-2xl dark:bg-gray-950">
        <h2 className="mb-2 text-sm font-semibold">Confirm set</h2>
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
          onSaved={onClose}
          onCancel={onClose}
        />
      </div>
    </div>
  );
}
