import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
} from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { workoutSessionConverter } from "@/lib/firebase/converters";
import type { WorkoutSession } from "@/lib/types";

const sessionsCol = collection(db, "workoutSessions");
const typedSessionsCol = sessionsCol.withConverter(workoutSessionConverter);

export async function getActiveSession(ownerId: string): Promise<WorkoutSession | null> {
  const q = query(
    typedSessionsCol,
    where("ownerId", "==", ownerId),
    where("endedAt", "==", null),
    limit(1),
  );
  const snap = await getDocs(q);
  return snap.empty ? null : snap.docs[0].data();
}

export async function startSession(ownerId: string, routineId?: string): Promise<string> {
  const ref = await addDoc(sessionsCol, {
    ownerId,
    routineId: routineId ?? null,
    startedAt: serverTimestamp(),
    endedAt: null,
  });
  return ref.id;
}

export async function endSession(sessionId: string) {
  await updateDoc(doc(db, "workoutSessions", sessionId), { endedAt: serverTimestamp() });
}

export async function getSessionHistory(ownerId: string): Promise<WorkoutSession[]> {
  const q = query(typedSessionsCol, where("ownerId", "==", ownerId), orderBy("startedAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data());
}

/**
 * Deletes a workout with everything filed under it: its sets and any form checks saved for them.
 * Writes go in batches of up to 500 (Firestore's limit), the workout itself last, so a failure
 * part-way leaves the workout in History to delete again rather than orphaned sets.
 */
export async function deleteWorkout(ownerId: string, sessionId: string) {
  const underSession = (name: string) =>
    getDocs(query(collection(db, name), where("ownerId", "==", ownerId), where("sessionId", "==", sessionId)));
  const [sets, checks] = await Promise.all([underSession("setEntries"), underSession("formChecks")]);
  const refs: DocumentReference[] = [...sets.docs, ...checks.docs].map((d) => d.ref);
  for (let i = 0; i < refs.length; i += 500) {
    const batch = writeBatch(db);
    refs.slice(i, i + 500).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
  await deleteDoc(doc(db, "workoutSessions", sessionId));
}
