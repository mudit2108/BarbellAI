"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useId } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Input";
import { MicIcon } from "@/components/ui/icons";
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
  /** Shown beside the Exercise label (e.g. a "Matched" badge for voice results). */
  exerciseBadge?: React.ReactNode;
  /** Muted note above the buttons. */
  footnote?: string;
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
  exerciseBadge,
  footnote,
  onSaved,
  onCancel,
}: SetEntryFormProps) {
  const idPrefix = useId();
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

  const ids = {
    exercise: `${idPrefix}-exercise`,
    sets: `${idPrefix}-sets`,
    reps: `${idPrefix}-reps`,
    weight: `${idPrefix}-weight`,
    unit: `${idPrefix}-unit`,
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      {caption && (
        <p className="flex items-start gap-2.5 rounded-field bg-canvas px-3.5 py-3 text-[15px] leading-[22px] text-fg-2">
          <MicIcon size={18} className="mt-0.5 shrink-0 text-accent-bright" />
          <span>{caption}</span>
        </p>
      )}
      <Field label="Exercise" htmlFor={ids.exercise} aside={exerciseBadge} error={errors.exerciseId?.message}>
        <Select id={ids.exercise} aria-invalid={errors.exerciseId ? true : undefined} {...register("exerciseId")}>
          <option value="">Select an exercise…</option>
          {exercises.map((ex) => (
            <option key={ex.id} value={ex.id}>
              {ex.name}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid grid-cols-4 gap-2 lg:gap-2.5">
        <Field label="Sets" htmlFor={ids.sets}>
          <Input id={ids.sets} type="number" inputMode="numeric" aria-invalid={errors.sets ? true : undefined} {...register("sets")} />
        </Field>
        <Field label="Reps" htmlFor={ids.reps}>
          <Input id={ids.reps} type="number" inputMode="numeric" aria-invalid={errors.reps ? true : undefined} {...register("reps")} />
        </Field>
        <Field label="Weight" htmlFor={ids.weight}>
          <Input
            id={ids.weight}
            type="number"
            step="0.5"
            inputMode="decimal"
            aria-invalid={errors.weight ? true : undefined}
            {...register("weight")}
          />
        </Field>
        <Field label="Unit" htmlFor={ids.unit}>
          <Select id={ids.unit} className="px-2.5 pr-7" {...register("unit")}>
            <option value="lb">lb</option>
            <option value="kg">kg</option>
          </Select>
        </Field>
      </div>
      {(errors.reps || errors.weight || errors.sets) && (
        <p className="-mt-1 text-xs text-pink">Check sets, reps, and weight.</p>
      )}
      {footnote && <p className="-mt-1 text-[13px] text-muted">{footnote}</p>}
      <div className="flex flex-col gap-2.5">
        <Button type="submit" size="lg" block disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : "Save set"}
        </Button>
        {onCancel && (
          <Button variant="secondary" size="lg" block onClick={onCancel} className="h-12">
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
