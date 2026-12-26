"use client";

import { signOut } from "firebase/auth";
import { useEffect, useState } from "react";
import { BodyMeasurementsForm } from "@/components/settings/BodyMeasurementsForm";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, Input } from "@/components/ui/Input";
import { PageHeader, SectionLabel } from "@/components/ui/PageHeader";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { PlusIcon } from "@/components/ui/icons";
import { PageLoader } from "@/components/ui/Spinner";
import { useAuth } from "@/lib/auth/AuthProvider";
import { auth } from "@/lib/firebase/client";
import { createExercise, getExercisesForUser, updateExerciseAliases } from "@/lib/firestore/exercises";
import type { Exercise, WeightUnit } from "@/lib/types";
import { getDefaultUnit, setDefaultUnit } from "@/lib/utils/preferences";

const UNIT_OPTIONS: SegmentedOption<WeightUnit>[] = [
  { value: "lb", label: "lb" },
  { value: "kg", label: "kg" },
];

export default function SettingsPage() {
  const { user } = useAuth();
  const [unit, setUnit] = useState<WeightUnit>(getDefaultUnit);
  const [exercises, setExercises] = useState<Exercise[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [savingAliasFor, setSavingAliasFor] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newAliases, setNewAliases] = useState("");
  const [aliasDrafts, setAliasDrafts] = useState<Record<string, string>>({});

  async function refreshExercises() {
    if (!user) return;
    const list = await getExercisesForUser(user.uid);
    setExercises(list);
    setAliasDrafts(Object.fromEntries(list.map((ex) => [ex.id, ex.aliases.join(", ")])));
  }

  useEffect(() => {
    if (!user) return;
    (async () => {
      const list = await getExercisesForUser(user.uid);
      setExercises(list);
      setAliasDrafts(Object.fromEntries(list.map((ex) => [ex.id, ex.aliases.join(", ")])));
    })();
  }, [user]);

  function handleUnitChange(next: WeightUnit) {
    setUnit(next);
    setDefaultUnit(next);
  }

  async function handleAddExercise(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !newName.trim()) return;
    const aliases = newAliases
      .split(",")
      .map((a) => a.trim())
      .filter(Boolean);
    setAdding(true);
    try {
      await createExercise(user.uid, newName.trim(), aliases);
      setNewName("");
      setNewAliases("");
      await refreshExercises();
    } finally {
      setAdding(false);
    }
  }

  async function handleSaveAliases(exerciseId: string) {
    const aliases = (aliasDrafts[exerciseId] ?? "")
      .split(",")
      .map((a) => a.trim())
      .filter(Boolean);
    setSavingAliasFor(exerciseId);
    try {
      await updateExerciseAliases(exerciseId, aliases);
      await refreshExercises();
    } finally {
      setSavingAliasFor(null);
    }
  }

  if (!user) return null;

  const name = user.displayName || user.email || "Account";

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      <PageHeader title="Settings" />

      <div className="grid gap-5 lg:grid-cols-2 lg:items-start lg:gap-6">
        <section className="flex flex-col gap-2">
          <SectionLabel>Account</SectionLabel>
          <Card padding="none" className="flex items-center gap-3 px-3.5 py-3 lg:px-5 lg:py-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-line font-semibold">
              {name.charAt(0).toUpperCase()}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-[15px] font-semibold">{name}</span>
              <span className="truncate text-xs text-muted">{user.email ?? "Signed in with Google"}</span>
            </span>
            <Button variant="secondary" size="sm" pill onClick={() => signOut(auth)} className="font-medium">
              Sign out
            </Button>
          </Card>
        </section>

        <section className="flex flex-col gap-2">
          <SectionLabel>Default unit</SectionLabel>
          <Segmented
            label="Default unit"
            options={UNIT_OPTIONS}
            value={unit}
            onChange={handleUnitChange}
            className="h-12 rounded-tile lg:h-[66px] lg:p-[11px]"
          />
        </section>
      </div>

      <section className="flex flex-col gap-2 lg:max-w-[calc(50%-12px)]">
        <SectionLabel>Body measurements</SectionLabel>
        <BodyMeasurementsForm uid={user.uid} />
      </section>

      <section className="flex flex-col gap-2">
        <SectionLabel>Exercises &amp; voice aliases</SectionLabel>
        <p className="text-xs leading-[17px] text-muted">
          Aliases are what voice logging matches against — add how you actually say each exercise.
        </p>

        {exercises === null && <PageLoader className="py-6" />}
        <ul className="mt-1 grid gap-2 lg:grid-cols-2 lg:gap-3">
          {(exercises ?? []).map((ex) => (
            <li key={ex.id}>
              <Card padding="none" className="flex flex-col gap-1.5 px-3 py-2.5">
                <label htmlFor={`aliases-${ex.id}`} className="text-sm font-semibold">
                  {ex.name}
                </label>
                <div className="flex gap-2">
                  <Input
                    id={`aliases-${ex.id}`}
                    value={aliasDrafts[ex.id] ?? ""}
                    onChange={(e) => setAliasDrafts((prev) => ({ ...prev, [ex.id]: e.target.value }))}
                    className="h-10 flex-1 rounded-[10px] text-sm"
                  />
                  <Button
                    variant="secondary"
                    onClick={() => handleSaveAliases(ex.id)}
                    loading={savingAliasFor === ex.id}
                    className="h-10 rounded-[10px] px-3 text-[13px] font-medium"
                  >
                    Save
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>

        <Card as="form" padding="none" tone="dashed" onSubmit={handleAddExercise} className="mt-1 flex flex-col gap-3 p-3.5 lg:max-w-[calc(50%-6px)]">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-accent-bright">
            <PlusIcon size={18} />
            Add exercise
          </h3>
          <Field label="Name" htmlFor="new-exercise-name">
            <Input
              id="new-exercise-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Exercise name"
            />
          </Field>
          <Field label="Aliases" htmlFor="new-exercise-aliases">
            <Input
              id="new-exercise-aliases"
              value={newAliases}
              onChange={(e) => setNewAliases(e.target.value)}
              placeholder="Comma separated (e.g. bench, flat bench)"
            />
          </Field>
          <Button type="submit" variant="soft" loading={adding} className="lg:self-start">
            Add exercise
          </Button>
        </Card>
      </section>
    </div>
  );
}
