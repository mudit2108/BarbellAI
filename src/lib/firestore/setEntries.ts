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

// Every query filters on ownerId: security rules only allow reading your own sets,
// and Firestore rejects any query that could return someone else's.
export function subscribeToSessionSets(
  ownerId: string,
  sessionId: string,
  callback: (sets: SetEntry[]) => void,
) {
  const q = query(
    typedSetsCol,
    where("ownerId", "==", ownerId),
    where("sessionId", "==", sessionId),
    orderBy("loggedAt", "asc"),
  );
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

export async function getSetsForSession(ownerId: string, sessionId: string): Promise<SetEntry[]> {
  const q = query(
    typedSetsCol,
    where("ownerId", "==", ownerId),
    where("sessionId", "==", sessionId),
    orderBy("loggedAt", "asc"),
  );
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
