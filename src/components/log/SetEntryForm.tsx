"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { addSetEntry } from "@/lib/firestore/setEntries";
import type { Exercise, SetEntry } from "@/lib/types";

export const setEntrySchema = z.object({
  exerciseId: z.string().min(1, "Pick an exercise"),
  sets: z.coerce.number().int().min(1).max(20),
  reps: z.coerce.number().int().min(1).max(100),
  weight: z.coerce.number().min(0),
  unit: z.enum(["lb", "kg"]),
});

export type SetEntryFormInput = z.input<typeof setEntrySchema>;
export type SetEntryFormValues = z.output<typeof setEntrySchema>;

interface SetEntryFormProps {
  sessionId: string;
  ownerId: string;
  exercises: Exercise[];
  existingSets: SetEntry[];
  defaultValues?: Partial<SetEntryFormInput>;
  source?: "manual" | "voice";
  rawVoiceTranscript?: string;
  caption?: string;
  onSaved?: () => void;
  onCancel?: () => void;
}

export function SetEntryForm({
  sessionId,
  ownerId,
  exercises,
  existingSets,
  defaultValues,
  source = "manual",
  rawVoiceTranscript,
  caption,
  onSaved,
  onCancel,
}: SetEntryFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SetEntryFormInput, unknown, SetEntryFormValues>({
    resolver: zodResolver(setEntrySchema),
    defaultValues: {
      exerciseId: defaultValues?.exerciseId ?? "",
      sets: defaultValues?.sets ?? 1,
      reps: defaultValues?.reps,
      weight: defaultValues?.weight,
      unit: defaultValues?.unit ?? "lb",
    },
  });

  async function onSubmit(values: SetEntryFormValues) {
    const priorCount = existingSets.filter((s) => s.exerciseId === values.exerciseId).length;
    const writes = Array.from({ length: values.sets }, (_, i) =>
      addSetEntry({
        sessionId,
        ownerId,
        exerciseId: values.exerciseId,
        setNumber: priorCount + i + 1,
        reps: values.reps,
        weight: values.weight,
        unit: values.unit,
        source,
        ...(rawVoiceTranscript ? { rawVoiceTranscript } : {}),
      }),
    );
    await Promise.all(writes);
    onSaved?.();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3">
      {caption && (
        <p className="rounded bg-gray-100 px-3 py-2 text-xs text-gray-600 dark:bg-gray-900 dark:text-gray-400">
          {caption}
        </p>
      )}
      <div>
        <label className="block text-xs font-medium text-gray-500">Exercise</label>
        <select
          {...register("exerciseId")}
          className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:bg-black"
        >
          <option value="">Select an exercise…</option>
          {exercises.map((ex) => (
            <option key={ex.id} value={ex.id}>
              {ex.name}
            </option>
          ))}
        </select>
        {errors.exerciseId && <p className="mt-1 text-xs text-red-500">{errors.exerciseId.message}</p>}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="block text-xs font-medium text-gray-500">Sets</label>
          <input
            type="number"
            {...register("sets")}
            className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:bg-black"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500">Reps</label>
          <input
            type="number"
            {...register("reps")}
            className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:bg-black"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500">Weight</label>
          <input
            type="number"
            step="0.5"
            {...register("weight")}
            className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:bg-black"
          />
        </div>
      </div>
      {(errors.reps || errors.weight || errors.sets) && (
        <p className="text-xs text-red-500">Check sets, reps, and weight.</p>
      )}
      <div>
        <label className="block text-xs font-medium text-gray-500">Unit</label>
        <select
          {...register("unit")}
          className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:bg-black"
        >
          <option value="lb">lb</option>
          <option value="kg">kg</option>
        </select>
      </div>
      <div className="flex gap-2 pt-1">
        <button
          type="submit"
          disabled={isSubmitting}
          className="flex-1 rounded-full bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
        >
          {isSubmitting ? "Saving…" : "Save"}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full border border-gray-300 px-4 py-2 text-sm font-medium dark:border-gray-700"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
