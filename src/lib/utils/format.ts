import type { SetEntry, WeightUnit } from "@/lib/types";

const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

/** Compact number for stat tiles: 30800 → "30.8k". */
export function formatCompact(value: number): string {
  if (Math.abs(value) >= 10_000) return `${formatNumber(value / 1000)}k`;
  return formatNumber(Math.round(value));
}

/** Sum of reps × weight, with the unit if every set shares one. */
export function summariseVolume(sets: SetEntry[]): { volume: number; unit: WeightUnit | null } {
  const volume = sets.reduce((sum, s) => sum + s.reps * s.weight, 0);
  const units = new Set(sets.map((s) => s.unit));
  return { volume, unit: units.size === 1 ? sets[0].unit : null };
}

export function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

export function formatShortDate(date: Date): string {
  return date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}
