"use client";

import { signOut } from "firebase/auth";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { auth } from "@/lib/firebase/client";
import { createExercise, getExercisesForUser, updateExerciseAliases } from "@/lib/firestore/exercises";
import type { Exercise, WeightUnit } from "@/lib/types";
import { getDefaultUnit, setDefaultUnit } from "@/lib/utils/preferences";

export default function SettingsPage() {
  const { user } = useAuth();
  const [unit, setUnit] = useState<WeightUnit>(getDefaultUnit);
  const [exercises, setExercises] = useState<Exercise[]>([]);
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
    await createExercise(user.uid, newName.trim(), aliases);
    setNewName("");
    setNewAliases("");
    await refreshExercises();
  }

  async function handleSaveAliases(exerciseId: string) {
    const aliases = (aliasDrafts[exerciseId] ?? "")
      .split(",")
      .map((a) => a.trim())
      .filter(Boolean);
    await updateExerciseAliases(exerciseId, aliases);
    await refreshExercises();
  }

  if (!user) return null;

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-8 p-4">
      <h1 className="text-xl font-semibold">Settings</h1>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">Account</h2>
        <p className="text-sm text-gray-500">{user.email}</p>
        <button
          onClick={() => signOut(auth)}
          className="self-start rounded-full border border-gray-300 px-4 py-1.5 text-sm font-medium dark:border-gray-700"
        >
          Sign out
        </button>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">Default unit</h2>
        <div className="flex gap-2">
          {(["lb", "kg"] as WeightUnit[]).map((u) => (
            <button
              key={u}
              onClick={() => handleUnitChange(u)}
              className={`rounded-full border px-4 py-1.5 text-sm font-medium ${
                unit === u
                  ? "border-black bg-black text-white dark:border-white dark:bg-white dark:text-black"
                  : "border-gray-300 dark:border-gray-700"
              }`}
            >
              {u}
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">Exercises</h2>
        <p className="text-xs text-gray-500">
          Aliases are what voice logging matches against — add how you actually say each exercise.
        </p>

        <form onSubmit={handleAddExercise} className="flex flex-col gap-2 rounded border border-gray-200 p-3 dark:border-gray-800">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Exercise name"
            className="rounded border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:bg-black"
          />
          <input
            value={newAliases}
            onChange={(e) => setNewAliases(e.target.value)}
            placeholder="Aliases, comma separated (e.g. bench, flat bench)"
            className="rounded border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:bg-black"
          />
          <button
            type="submit"
            className="self-start rounded-full bg-black px-4 py-1.5 text-sm font-medium text-white dark:bg-white dark:text-black"
          >
            + Add exercise
          </button>
        </form>

        <ul className="flex flex-col gap-2">
          {exercises.map((ex) => (
            <li key={ex.id} className="flex items-center gap-2 rounded border border-gray-200 p-2 dark:border-gray-800">
              <span className="w-28 shrink-0 text-sm font-medium">{ex.name}</span>
              <input
                value={aliasDrafts[ex.id] ?? ""}
                onChange={(e) => setAliasDrafts((prev) => ({ ...prev, [ex.id]: e.target.value }))}
                className="flex-1 rounded border border-gray-300 px-2 py-1.5 text-xs dark:border-gray-700 dark:bg-black"
              />
              <button
                onClick={() => handleSaveAliases(ex.id)}
                className="rounded-full border border-gray-300 px-3 py-1 text-xs font-medium dark:border-gray-700"
              >
                Save
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
