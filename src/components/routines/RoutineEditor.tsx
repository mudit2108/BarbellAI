"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Input";
import { SectionLabel } from "@/components/ui/PageHeader";
import { CloseIcon, PlusIcon } from "@/components/ui/icons";
import { createRoutine, deleteRoutine, updateRoutine } from "@/lib/firestore/routines";
import type { Exercise, RoutineExerciseSpec, RoutineTemplate } from "@/lib/types";

interface RoutineEditorProps {
  userId: string;
  exercises: Exercise[];
  routine?: RoutineTemplate;
}

export function RoutineEditor({ userId, exercises, routine }: RoutineEditorProps) {
  const router = useRouter();
  const [name, setName] = useState(routine?.name ?? "");
  const [rows, setRows] = useState<RoutineExerciseSpec[]>(
    routine?.exercises ?? [{ exerciseId: exercises[0]?.id ?? "", targetSets: 3, targetReps: 10 }],
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  function updateRow(index: number, patch: Partial<RoutineExerciseSpec>) {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function addRow() {
    setRows((prev) => [...prev, { exerciseId: exercises[0]?.id ?? "", targetSets: 3, targetReps: 10 }]);
  }

  function removeRow(index: number) {
    setRows((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSave() {
    const validRows = rows.filter((r) => r.exerciseId);
    if (!name.trim() || validRows.length === 0) return;
    setSaving(true);
    try {
      if (routine) {
        await updateRoutine(routine.id, name.trim(), validRows);
      } else {
        await createRoutine(userId, name.trim(), validRows);
      }
      router.push("/routines");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!routine || !window.confirm(`Delete the "${routine.name}" routine?`)) return;
    setDeleting(true);
    try {
      await deleteRoutine(routine.id);
      router.push("/routines");
    } catch {
      setDeleting(false);
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-3.5 lg:gap-5">
      <Field label="Routine name" htmlFor="routine-name" className="lg:max-w-[420px]">
        <Input id="routine-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Push Day" />
      </Field>

      <SectionLabel>Exercises</SectionLabel>

      <div className="flex flex-col gap-2">
        {rows.map((row, i) => (
          <div
            key={i}
            className="flex items-end gap-1.5 rounded-tile border border-line bg-surface p-2.5 lg:gap-3 lg:p-3"
          >
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] text-muted">
              Exercise
              <Select
                value={row.exerciseId}
                onChange={(e) => updateRow(i, { exerciseId: e.target.value })}
                className="px-2 text-sm lg:px-3"
              >
                {exercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex w-[52px] flex-col gap-1 text-[11px] text-muted lg:w-24">
              Sets
              <Input
                type="number"
                inputMode="numeric"
                value={row.targetSets}
                onChange={(e) => updateRow(i, { targetSets: Number(e.target.value) })}
                className="px-1 text-center"
              />
            </label>
            <label className="flex w-[52px] flex-col gap-1 text-[11px] text-muted lg:w-24">
              Reps
              <Input
                type="number"
                inputMode="numeric"
                value={row.targetReps}
                onChange={(e) => updateRow(i, { targetReps: Number(e.target.value) })}
                className="px-1 text-center"
              />
            </label>
            <IconButton label="Remove exercise" onClick={() => removeRow(i)} className="h-11 hover:text-pink">
              <CloseIcon size={18} />
            </IconButton>
          </div>
        ))}
      </div>

      <Button variant="dashed" onClick={addRow} className="h-12 rounded-tile lg:h-10 lg:self-start lg:rounded-[10px] lg:text-sm">
        <PlusIcon size={18} />
        Add exercise
      </Button>

      <div className="flex flex-col gap-2.5 pt-1 lg:flex-row">
        <Button size="lg" onClick={handleSave} loading={saving} disabled={deleting} className="lg:px-8">
          {saving ? "Saving…" : "Save routine"}
        </Button>
        {routine && (
          <Button variant="danger" size="lg" onClick={handleDelete} loading={deleting} disabled={saving} className="h-12 lg:h-[52px]">
            Delete routine
          </Button>
        )}
      </div>
    </div>
  );
}
