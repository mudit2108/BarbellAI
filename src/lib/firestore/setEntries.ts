import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { setEntryConverter } from "@/lib/firebase/converters";
import type { SetEntry, WeightUnit } from "@/lib/types";

const setsCol = collection(db, "setEntries");
const typedSetsCol = setsCol.withConverter(setEntryConverter);

export function subscribeToSessionSets(
  sessionId: string,
  callback: (sets: SetEntry[]) => void,
) {
  const q = query(typedSetsCol, where("sessionId", "==", sessionId), orderBy("loggedAt", "asc"));
  return onSnapshot(q, (snap) => callback(snap.docs.map((d) => d.data())));
}

export interface NewSetEntry {
  sessionId: string;
  ownerId: string;
  exerciseId: string;
  setNumber: number;
  reps: number;
  weight: number;
  unit: WeightUnit;
  source: "manual" | "voice";
  rawVoiceTranscript?: string;
}

export async function addSetEntry(entry: NewSetEntry) {
  await addDoc(setsCol, {
    ...entry,
    loggedAt: serverTimestamp(),
  });
}

export async function deleteSetEntry(setId: string) {
  await deleteDoc(doc(db, "setEntries", setId));
}

export async function getSetsForSession(sessionId: string): Promise<SetEntry[]> {
  const q = query(typedSetsCol, where("sessionId", "==", sessionId), orderBy("loggedAt", "asc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data());
}

export async function getSetsForExercise(ownerId: string, exerciseId: string): Promise<SetEntry[]> {
  const q = query(
    typedSetsCol,
    where("ownerId", "==", ownerId),
    where("exerciseId", "==", exerciseId),
    orderBy("loggedAt", "asc"),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data());
}
