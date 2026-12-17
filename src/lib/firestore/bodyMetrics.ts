import { addDoc, collection, getDocs, orderBy, query, Timestamp, where } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { bodyMetricConverter } from "@/lib/firebase/converters";
import type { BodyMetricEntry, WeightUnit } from "@/lib/types";

const metricsCol = collection(db, "bodyMetrics");
const typedMetricsCol = metricsCol.withConverter(bodyMetricConverter);

export async function getBodyMetricsForUser(userId: string): Promise<BodyMetricEntry[]> {
  const q = query(typedMetricsCol, where("userId", "==", userId), orderBy("date", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data());
}

export interface NewBodyMetricEntry {
  userId: string;
  date: Date;
  weight?: number;
  weightUnit?: WeightUnit;
  measurements?: Record<string, number>;
  notes?: string;
}

export async function addBodyMetricEntry(entry: NewBodyMetricEntry) {
  await addDoc(metricsCol, {
    ...entry,
    date: Timestamp.fromDate(entry.date),
  });
}
