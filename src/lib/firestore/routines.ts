import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { routineConverter } from "@/lib/firebase/converters";
import type { RoutineExerciseSpec, RoutineTemplate } from "@/lib/types";

const routinesCol = collection(db, "routines");
const typedRoutinesCol = routinesCol.withConverter(routineConverter);

export async function getRoutinesForUser(userId: string): Promise<RoutineTemplate[]> {
  const q = query(typedRoutinesCol, where("userId", "==", userId));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data());
}

export async function getRoutineById(routineId: string): Promise<RoutineTemplate | null> {
  const snap = await getDoc(doc(db, "routines", routineId).withConverter(routineConverter));
  return snap.exists() ? snap.data() : null;
}

export async function createRoutine(userId: string, name: string, exercises: RoutineExerciseSpec[]) {
  await addDoc(routinesCol, { userId, name, exercises, createdAt: serverTimestamp() });
}

export async function updateRoutine(routineId: string, name: string, exercises: RoutineExerciseSpec[]) {
  await updateDoc(doc(db, "routines", routineId), { name, exercises });
}

export async function deleteRoutine(routineId: string) {
  await deleteDoc(doc(db, "routines", routineId));
}
