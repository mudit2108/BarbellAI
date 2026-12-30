// Saved form checks. Only numbers and verdicts are stored, never the video.
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { formCheckConverter } from "@/lib/firebase/converters";
import type { PoseTrackFile } from "@/lib/formcheck/analyze";
import type { CameraReview } from "@/lib/formcheck/cameraReview";
import { setScore, type LiftAnalysis } from "@/lib/formcheck/scoring";
import type { FormCheck } from "@/lib/types";

const checksCol = collection(db, "formChecks");
const typedChecksCol = checksCol.withConverter(formCheckConverter);

/** NaN and ±Infinity become null: they mean "not measured", and null says that plainly in the database. */
const num = (x: number) => (Number.isFinite(x) ? x : null);

export type NewFormCheck = Omit<FormCheck, "id" | "createdAt">;

/** Turns an analysis into the document that gets saved. */
export function toFormCheck(
  analysis: LiftAnalysis,
  track: PoseTrackFile,
  link: { ownerId: string; exerciseId: string | null; liftId: string | null; sessionId: string | null; setEntryId: string | null },
  cameraView: "side" | "front",
  camera: CameraReview | null = null,
): NewFormCheck {
  const usable = analysis.quality.usable;
  const peaks = analysis.reps.map((r) => r.peakSpeed).filter(Number.isFinite);
  return {
    ...link,
    cameraView,
    side: analysis.side,
    variant: analysis.variant ?? null,
    units: analysis.units,
    tracked: analysis.tracked,
    timing: {
      source: track.source.timing,
      fps: track.source.fps,
      duration: Math.round(track.source.duration * 100) / 100,
      frames: track.frames.length,
      model: track.model,
    },
    quality: {
      trackedShare: Math.round(analysis.quality.trackedShare * 1000) / 1000,
      sideOnShare: num(Math.round(analysis.quality.sideOnShare * 1000) / 1000),
      usable,
      problems: analysis.quality.problems,
    },
    // An unusable clip keeps its numbers for reference but gets no score, so it can't skew trends.
    score: usable ? num(setScore(analysis.reps)) : null,
    peakSpeed: usable && peaks.length ? Math.round(Math.max(...peaks) * 1000) / 1000 : null,
    repCount: analysis.reps.length,
    reps: analysis.reps.map((r) => ({
      number: r.number,
      start: Math.round(r.start * 1000) / 1000,
      bottom: Math.round(r.bottom * 1000) / 1000,
      end: Math.round(r.end * 1000) / 1000,
      score: num(r.score),
      peakSpeed: num(Math.round(r.peakSpeed * 1000) / 1000),
      metrics: Object.fromEntries(Object.entries(r.metrics).map(([k, v]) => [k, num(v)])),
      checks: r.checks.map(({ id, label, value, level, weight, tip }) => ({ id, label, value, level, weight, tip })),
      details: r.details,
    })),
    setDetails: analysis.setDetails,
    camera,
  };
}

export async function saveFormCheck(check: NewFormCheck): Promise<string> {
  const ref = await addDoc(checksCol, { ...check, createdAt: serverTimestamp() });
  return ref.id;
}

export async function getFormCheck(id: string): Promise<FormCheck | null> {
  const snap = await getDoc(doc(db, "formChecks", id).withConverter(formCheckConverter));
  return snap.exists() ? snap.data() : null;
}

export async function deleteFormCheck(id: string) {
  await deleteDoc(doc(db, "formChecks", id));
}

// Every query filters on ownerId: the rules only allow reading your own checks.
export async function getFormChecksForSession(ownerId: string, sessionId: string): Promise<FormCheck[]> {
  const q = query(typedChecksCol, where("ownerId", "==", ownerId), where("sessionId", "==", sessionId), orderBy("createdAt", "asc"));
  return (await getDocs(q)).docs.map((d) => d.data());
}

export async function getFormChecksForExercise(ownerId: string, exerciseId: string): Promise<FormCheck[]> {
  const q = query(typedChecksCol, where("ownerId", "==", ownerId), where("exerciseId", "==", exerciseId), orderBy("createdAt", "asc"));
  return (await getDocs(q)).docs.map((d) => d.data());
}

/** Replaces a saved check's results (e.g. after adding bar tracking), keeping when it was made. */
export async function updateFormCheck(id: string, check: NewFormCheck) {
  await updateDoc(doc(db, "formChecks", id), { ...check });
}
