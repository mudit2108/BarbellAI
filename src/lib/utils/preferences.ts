import type { WeightUnit } from "@/lib/types";

const DEFAULT_UNIT_KEY = "gymTracker.defaultUnit";

export function getDefaultUnit(): WeightUnit {
  if (typeof window === "undefined") return "lb";
  return (localStorage.getItem(DEFAULT_UNIT_KEY) as WeightUnit | null) ?? "lb";
}

export function setDefaultUnit(unit: WeightUnit) {
  localStorage.setItem(DEFAULT_UNIT_KEY, unit);
}
