"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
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
    <form onSubmit={handleSubmit} className="flex flex-col gap-1.5 lg:max-w-md">
      <label htmlFor="bodyweight" className="text-xs text-muted">
        Today&apos;s bodyweight
      </label>
      <div className="flex gap-2">
        <Input
          id="bodyweight"
          type="number"
          step="0.1"
          inputMode="decimal"
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          className="flex-1 px-3.5"
          required
        />
        <label htmlFor="bodyweight-unit" className="sr-only">
          Unit
        </label>
        <Select
          id="bodyweight-unit"
          value={unit}
          onChange={(e) => setUnit(e.target.value as WeightUnit)}
          className="w-[72px] px-2.5 pr-7"
        >
          <option value="lb">lb</option>
          <option value="kg">kg</option>
        </Select>
        <Button type="submit" disabled={saving} className="px-[18px]">
          {saving ? "Saving…" : "Log"}
        </Button>
      </div>
    </form>
  );
}
