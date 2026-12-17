"use client";

import { deleteSetEntry } from "@/lib/firestore/setEntries";
import type { Exercise, SetEntry } from "@/lib/types";

interface ActiveSessionPanelProps {
  sets: SetEntry[];
  exercisesById: Map<string, Exercise>;
}

export function ActiveSessionPanel({ sets, exercisesById }: ActiveSessionPanelProps) {
  if (sets.length === 0) {
    return (
      <p className="rounded border border-dashed border-gray-300 px-4 py-6 text-center text-sm text-gray-500 dark:border-gray-700">
        No sets logged yet. Add your first set below.
      </p>
    );
  }

  const grouped = new Map<string, SetEntry[]>();
  for (const set of sets) {
    const list = grouped.get(set.exerciseId) ?? [];
    list.push(set);
    grouped.set(set.exerciseId, list);
  }

  return (
    <div className="flex flex-col gap-4">
      {Array.from(grouped.entries()).map(([exerciseId, exerciseSets]) => (
        <div key={exerciseId}>
          <h3 className="text-sm font-semibold">
            {exercisesById.get(exerciseId)?.name ?? "Unknown exercise"}
          </h3>
          <ul className="mt-1 flex flex-col gap-1">
            {exerciseSets.map((set) => (
              <li
                key={set.id}
                className="flex items-center justify-between rounded bg-gray-50 px-3 py-1.5 text-sm dark:bg-gray-900"
              >
                <span>
                  Set {set.setNumber}: {set.reps} × {set.weight}
                  {set.unit}
                  {set.source === "voice" && (
                    <span className="ml-2 text-xs text-blue-500" title={set.rawVoiceTranscript}>
                      🎙
                    </span>
                  )}
                </span>
                <button
                  onClick={() => deleteSetEntry(set.id)}
                  className="text-xs text-gray-400 hover:text-red-500"
                  aria-label="Delete set"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
