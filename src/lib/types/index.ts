import type { Timestamp } from "firebase/firestore";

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
