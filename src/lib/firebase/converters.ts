import type { FirestoreDataConverter, QueryDocumentSnapshot } from "firebase/firestore";
import type {
  BodyMetricEntry,
  Exercise,
  FormCheck,
  RoutineTemplate,
  SetEntry,
  WorkoutSession,
} from "@/lib/types";

function makeConverter<T extends { id: string }>(): FirestoreDataConverter<T> {
  return {
    toFirestore(entity: T) {
      const rest: Partial<T> = { ...entity };
      delete rest.id;
      return rest;
    },
    fromFirestore(snapshot: QueryDocumentSnapshot) {
      return { id: snapshot.id, ...snapshot.data() } as T;
    },
  };
}

export const exerciseConverter = makeConverter<Exercise>();
export const workoutSessionConverter = makeConverter<WorkoutSession>();
export const setEntryConverter = makeConverter<SetEntry>();
export const bodyMetricConverter = makeConverter<BodyMetricEntry>();
export const routineConverter = makeConverter<RoutineTemplate>();
export const formCheckConverter = makeConverter<FormCheck>();
