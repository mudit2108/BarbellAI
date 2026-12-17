import { collection, doc, getDocs, limit, query, serverTimestamp, where, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase/client";

const DEFAULT_EXERCISES: { name: string; aliases: string[]; muscleGroup: string }[] = [
  { name: "Bench Press", aliases: ["bench", "flat bench", "bb bench"], muscleGroup: "chest" },
  { name: "Squat", aliases: ["back squat", "barbell squat"], muscleGroup: "legs" },
  { name: "Deadlift", aliases: ["conventional deadlift"], muscleGroup: "back" },
  { name: "Overhead Press", aliases: ["ohp", "shoulder press", "military press"], muscleGroup: "shoulders" },
  { name: "Barbell Row", aliases: ["bent over row", "bb row"], muscleGroup: "back" },
  { name: "Pull-up", aliases: ["pullup", "pull up"], muscleGroup: "back" },
  { name: "Bicep Curl", aliases: ["curl", "dumbbell curl", "bb curl"], muscleGroup: "arms" },
  { name: "Tricep Extension", aliases: ["tricep pushdown", "skull crusher"], muscleGroup: "arms" },
  { name: "Leg Press", aliases: [], muscleGroup: "legs" },
  { name: "Lat Pulldown", aliases: ["pulldown"], muscleGroup: "back" },
];

// Seeds a starter exercise list (scoped to this user) on first login so the
// voice matcher and manual picker both have something to match against.
export async function seedDefaultExercisesIfNeeded(userId: string) {
  const exercisesCol = collection(db, "exercises");
  const existing = await getDocs(query(exercisesCol, where("userId", "==", userId), limit(1)));
  if (!existing.empty) return;

  const batch = writeBatch(db);
  for (const exercise of DEFAULT_EXERCISES) {
    const ref = doc(exercisesCol);
    batch.set(ref, { userId, ...exercise, createdAt: serverTimestamp() });
  }
  await batch.commit();
}
