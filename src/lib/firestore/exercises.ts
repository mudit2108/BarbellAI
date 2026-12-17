import { addDoc, collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { exerciseConverter } from "@/lib/firebase/converters";
import type { Exercise } from "@/lib/types";

const exercisesCol = collection(db, "exercises");
const typedExercisesCol = exercisesCol.withConverter(exerciseConverter);

export async function getExercisesForUser(userId: string): Promise<Exercise[]> {
  const q = query(typedExercisesCol, where("userId", "==", userId));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data());
}

export async function createExercise(
  userId: string,
  name: string,
  aliases: string[] = [],
  muscleGroup?: string,
) {
  await addDoc(exercisesCol, {
    userId,
    name,
    aliases,
    ...(muscleGroup ? { muscleGroup } : {}),
    createdAt: serverTimestamp(),
  });
}

export async function updateExerciseAliases(exerciseId: string, aliases: string[]) {
  await updateDoc(doc(db, "exercises", exerciseId), { aliases });
}
