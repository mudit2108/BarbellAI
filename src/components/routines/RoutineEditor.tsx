"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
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
    if (!routine) return;
    await deleteRoutine(routine.id);
    router.push("/routines");
  }

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-4 p-4">
      <div>
        <label className="block text-xs font-medium text-gray-500">Routine name</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Push Day"
          className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:bg-black"
        />
      </div>

      <div className="flex flex-col gap-3">
        {rows.map((row, i) => (
          <div key={i} className="flex items-end gap-2">
            <div className="flex-1">
              <label className="block text-xs font-medium text-gray-500">Exercise</label>
              <select
                value={row.exerciseId}
                onChange={(e) => updateRow(i, { exerciseId: e.target.value })}
                className="mt-1 w-full rounded border border-gray-300 px-2 py-2 text-sm dark:border-gray-700 dark:bg-black"
              >
                {exercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="w-16">
              <label className="block text-xs font-medium text-gray-500">Sets</label>
              <input
                type="number"
                value={row.targetSets}
                onChange={(e) => updateRow(i, { targetSets: Number(e.target.value) })}
                className="mt-1 w-full rounded border border-gray-300 px-2 py-2 text-sm dark:border-gray-700 dark:bg-black"
              />
            </div>
            <div className="w-16">
              <label className="block text-xs font-medium text-gray-500">Reps</label>
              <input
                type="number"
                value={row.targetReps}
                onChange={(e) => updateRow(i, { targetReps: Number(e.target.value) })}
                className="mt-1 w-full rounded border border-gray-300 px-2 py-2 text-sm dark:border-gray-700 dark:bg-black"
              />
            </div>
            <button
              onClick={() => removeRow(i)}
              className="pb-2 text-sm text-gray-400 hover:text-red-500"
              aria-label="Remove exercise"
            >
              ✕
            </button>
          </div>
        ))}
        <button
          onClick={addRow}
          className="self-start rounded-full border border-gray-300 px-3 py-1.5 text-xs font-medium dark:border-gray-700"
        >
          + Add exercise
        </button>
      </div>

      <div className="flex gap-2 pt-2">
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex-1 rounded-full bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
        >
          {saving ? "Saving…" : "Save Routine"}
        </button>
        {routine && (
          <button
            onClick={handleDelete}
            className="rounded-full border border-gray-300 px-4 py-2 text-sm font-medium text-red-500 dark:border-gray-700"
          >
            Delete
          </button>
        )}
      </div>
    </div>
  );
}
