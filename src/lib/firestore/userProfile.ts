// The user's own profile document (users/{uid}): body measurements for form check cm and m/s.
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import type { BodyMeasurements } from "@/lib/formcheck/body";

export async function getBodyMeasurements(uid: string): Promise<BodyMeasurements | undefined> {
  const snap = await getDoc(doc(db, "users", uid));
  return (snap.data()?.bodyMeasurements as BodyMeasurements | undefined) ?? undefined;
}

/** Replaces the saved measurements (only height and the segments the user measured are stored). */
export async function saveBodyMeasurements(uid: string, body: BodyMeasurements) {
  const clean: BodyMeasurements = {};
  if (body.heightCm && body.heightCm > 0) clean.heightCm = body.heightCm;
  const segments = Object.fromEntries(Object.entries(body.segmentsCm ?? {}).filter(([, v]) => v && v > 0));
  if (Object.keys(segments).length) clean.segmentsCm = segments;
  // merge: keep anything else stored on the profile; bodyMeasurements itself is replaced whole.
  await setDoc(doc(db, "users", uid), { bodyMeasurements: clean }, { merge: true });
}
