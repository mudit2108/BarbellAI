"use client";

import { useState } from "react";
import { addBodyMetricEntry } from "@/lib/firestore/bodyMetrics";
import type { WeightUnit } from "@/lib/types";

interface BodyMetricFormProps {
  userId: string;
  defaultUnit: WeightUnit;
  onSaved?: () => void;
}

export function BodyMetricForm({ userId, defaultUnit, onSaved }: BodyMetricFormProps) {
  const [weight, setWeight] = useState("");
  const [unit, setUnit] = useState<WeightUnit>(defaultUnit);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseFloat(weight);
    if (Number.isNaN(parsed)) return;
    setSaving(true);
    try {
      await addBodyMetricEntry({ userId, date: new Date(), weight: parsed, weightUnit: unit });
      setWeight("");
      onSaved?.();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-end gap-2">
      <div className="flex-1">
        <label className="block text-xs font-medium text-gray-500">Today&apos;s bodyweight</label>
        <input
          type="number"
          step="0.1"
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:bg-black"
          required
        />
      </div>
      <select
        value={unit}
        onChange={(e) => setUnit(e.target.value as WeightUnit)}
        className="rounded border border-gray-300 px-2 py-2 text-sm dark:border-gray-700 dark:bg-black"
      >
        <option value="lb">lb</option>
        <option value="kg">kg</option>
      </select>
      <button
        type="submit"
        disabled={saving}
        className="rounded-full bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
      >
        {saving ? "Saving…" : "Log"}
      </button>
    </form>
  );
}
