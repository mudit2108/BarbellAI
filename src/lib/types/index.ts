import type { Timestamp } from "firebase/firestore";
import type { CameraReview } from "@/lib/formcheck/cameraReview";

export type WeightUnit = "lb" | "kg";

export interface Exercise {
  id: string;
  userId: string | null; // null = global/seeded exercise, available to everyone
  name: string;
  aliases: string[];
  muscleGroup?: string;
  isGlobal?: boolean;
  createdAt: Timestamp;
}

export interface WorkoutSession {
  id: string;
  ownerId: string;
  routineId?: string | null;
  startedAt: Timestamp;
  endedAt: Timestamp | null;
  notes?: string;
  // Future extension point for shared/realtime sessions — not used yet.
  participantIds?: string[];
}

export interface SetEntry {
  id: string;
  sessionId: string;
  ownerId: string;
  exerciseId: string;
  setNumber: number;
  reps: number;
  weight: number;
  unit: WeightUnit;
  loggedAt: Timestamp;
  source: "manual" | "voice";
  rawVoiceTranscript?: string;
}

export interface BodyMetricEntry {
  id: string;
  userId: string;
  date: Timestamp;
  weight?: number;
  weightUnit?: WeightUnit;
  measurements?: Record<string, number>;
  notes?: string;
}

export interface RoutineExerciseSpec {
  exerciseId: string;
  targetSets: number;
  targetReps: number;
}

export interface RoutineTemplate {
  id: string;
  userId: string;
  name: string;
  exercises: RoutineExerciseSpec[];
  createdAt: Timestamp;
}

export type FormCheckLevel = "ok" | "borderline" | "error" | "variant" | "unknown";

/** A saved form check: only the numbers and verdicts, never the video. */
export interface FormCheck {
  id: string;
  ownerId: string;
  /** The logged exercise this was for, if any. */
  exerciseId: string | null;
  /** The lift profile used to score it ("squat", "overhead-press"), or null if only tracked. */
  liftId: string | null;
  /** Set when the check was started from a logged set. */
  sessionId: string | null;
  setEntryId: string | null;
  createdAt: Timestamp;
  cameraView: "side" | "front";
  side: "left" | "right";
  variant: string | null;
  units: "cm" | "relative";
  tracked: "hips" | "bar" | "wrists";
  timing: { source: "container" | "estimated"; fps: number; duration: number; frames: number; model: string };
  quality: { trackedShare: number; sideOnShare: number | null; usable: boolean; problems: string[] };
  /** Set score 0–100, null when nothing could be scored. */
  score: number | null;
  /** Fastest rep's peak upward speed, in m/s (units "cm") or heights/s (units "relative"). */
  peakSpeed: number | null;
  repCount: number;
  reps: {
    number: number;
    start: number;
    bottom: number;
    end: number;
    score: number | null;
    peakSpeed: number | null;
    metrics: Record<string, number | null>;
    checks: { id: string; label: string; value: string; level: FormCheckLevel; weight: number; tip: string }[];
    details: { label: string; value: string }[];
  }[];
  setDetails: { label: string; value: string }[];
  /** How the camera was placed and what to change (missing on checks saved before this existed). */
  camera?: CameraReview | null;
}
