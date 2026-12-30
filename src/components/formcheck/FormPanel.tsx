"use client";

// Sits beside (wide screens) or under (phones) the video and follows it: set score, a box per rep,
// the current phase, live speed, and the tracked point's height over the clip with a cursor.
import clsx from "clsx";
import { memo, useMemo } from "react";
import { Card } from "@/components/ui";
import type { LiftDefinition } from "@/lib/formcheck/lifts/types";
import { formatSpeed, percentile } from "@/lib/formcheck/motion";
import { setScore, type LiftAnalysis } from "@/lib/formcheck/scoring";

export const scoreColor = (score: number) =>
  !Number.isFinite(score) ? "text-muted" : score >= 85 ? "text-accent-bright" : score >= 65 ? "text-amber" : "text-pink";
const scoreBorder = (score: number) =>
  !Number.isFinite(score) ? "border-line" : score >= 85 ? "border-accent-line" : score >= 65 ? "border-amber/50" : "border-pink/50";
const label = "text-[13px] font-semibold tracking-[0.8px] text-muted uppercase";

/** Index of the last time at or before t. */
function indexAt(times: number[], t: number) {
  let lo = 0;
  let hi = times.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (times[mid] <= t + 0.002) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

const TRACKED_NAME = { hips: "Hip height", bar: "Bar height", wrists: "Hand height" };

interface Props {
  analysis: LiftAnalysis;
  lift: LiftDefinition;
  /** The video's current time. */
  time: number;
  onSeek: (t: number) => void;
  /** The selected rep (shared with the report table), and how to change it. */
  selected?: number | null;
  onSelectRep?: (rep: number | null) => void;
}

export function FormPanel({ analysis, lift, time, onSeek, selected, onSelectRep }: Props) {
  const { series, reps, units, quality } = analysis;
  const i = series.t.length ? indexAt(series.t, time) : 0;
  const score = setScore(reps);
  const current = reps.find((r) => time >= r.start - 0.05 && time <= r.end + 0.05);
  const speed = series.speed[i];

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <span className={label}>{analysis.variant ?? lift.name}</span>
          <p className={clsx("font-display text-5xl leading-none font-bold", scoreColor(quality.usable ? score : NaN))}>
            {quality.usable && Number.isFinite(score) ? score : "–"}
            <span className="ml-1 text-lg text-muted">/ 100</span>
          </p>
        </div>
        <div className="text-right">
          <span className={label}>Now</span>
          <p className="text-base font-semibold text-fg">{series.phase[i] ? lift.phaseLabels[series.phase[i]] : "–"}</p>
          <p className="text-sm text-fg-3 tabular-nums">
            {Number.isFinite(speed) && Math.abs(speed) > 0.03
              ? `${speed > 0 ? "↑" : "↓"} ${formatSpeed(Math.abs(speed), units)}`
              : "Still"}
          </p>
        </div>
      </div>

      {reps.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className={label}>Reps</span>
          <div className="flex flex-wrap gap-1.5">
            {reps.map((r) => (
              <button
                key={r.number}
                type="button"
                onClick={() => {
                  onSelectRep?.(r.number);
                  onSeek(r.bottom);
                }}
                aria-pressed={onSelectRep ? selected === r.number : undefined}
                aria-label={`Rep ${r.number}, score ${quality.usable ? r.score : "not scored"}`}
                className={clsx(
                  "flex size-11 flex-col items-center justify-center rounded-tile border bg-surface-raised text-xs leading-tight transition-colors",
                  scoreBorder(quality.usable ? r.score : NaN),
                  current?.number === r.number && "ring-2 ring-accent",
                  selected === r.number && "bg-accent-soft",
                )}
              >
                <span className="text-[10px] text-muted">{r.number}</span>
                <span className={clsx("font-semibold", scoreColor(quality.usable ? r.score : NaN))}>
                  {quality.usable && Number.isFinite(r.score) ? r.score : "–"}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between">
          <span className={label}>{TRACKED_NAME[analysis.tracked]}</span>
          <span className="text-xs text-muted">{units === "cm" ? "cm" : "% of height"}</span>
        </div>
        <HeightChart analysis={analysis} cursor={series.t[i]} onSeek={onSeek} />
        <p className="text-xs text-muted">Tap the chart to jump to that moment.</p>
      </div>
    </Card>
  );
}

const W = 320;
const H = 120;
const PAD = { left: 28, right: 6, top: 6, bottom: 16 };

/** The height trace is drawn once; only the cursor moves as the video plays. */
const HeightChart = memo(function HeightChart({
  analysis,
  cursor,
  onSeek,
}: {
  analysis: LiftAnalysis;
  cursor: number;
  onSeek: (t: number) => void;
}) {
  const { series, reps } = analysis;
  const geometry = useMemo(() => {
    const t0 = series.t[0] ?? 0;
    const t1 = series.t[series.t.length - 1] ?? 1;
    // Scale to the reps, not to stray moments (walking into frame, bending to pick something up).
    const inReps = series.height.filter((h, k) => Number.isFinite(h) && reps.some((r) => series.t[k] >= r.start && series.t[k] <= r.end));
    const hMax = Math.max(1, Math.ceil(percentile(inReps.length ? inReps : series.height, 0.98) * 1.15));
    const x = (t: number) => PAD.left + ((t - t0) / Math.max(t1 - t0, 1e-6)) * (W - PAD.left - PAD.right);
    const y = (h: number) => PAD.top + (1 - Math.max(0, Math.min(1, h / hMax))) * (H - PAD.top - PAD.bottom);
    // Break the line where the height is unknown.
    let d = "";
    let pen = false;
    series.t.forEach((t, k) => {
      const h = series.height[k];
      if (!Number.isFinite(h)) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(t).toFixed(1)},${y(h).toFixed(1)}`;
      pen = true;
    });
    return { t0, t1, hMax, x, y, d };
  }, [series, reps]);
  const { t0, t1, hMax, x, y, d } = geometry;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-32 w-full cursor-pointer touch-none select-none"
      role="img"
      aria-label="Height of the tracked point over the clip"
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const fx = ((e.clientX - rect.left) / rect.width) * W;
        const t = t0 + ((fx - PAD.left) / (W - PAD.left - PAD.right)) * (t1 - t0);
        onSeek(Math.max(t0, Math.min(t1, t)));
      }}
    >
      {reps.map((r) => (
        <rect
          key={r.number}
          x={x(r.start)}
          y={PAD.top}
          width={Math.max(1, x(r.end) - x(r.start))}
          height={H - PAD.top - PAD.bottom}
          className="fill-accent/10"
        />
      ))}
      {[0, 0.5, 1].map((k) => (
        <g key={k}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(k * hMax)} y2={y(k * hMax)} className="stroke-line" strokeWidth={1} />
          <text x={PAD.left - 4} y={y(k * hMax)} textAnchor="end" dominantBaseline="middle" className="fill-muted text-[9px]">
            {Math.round(k * hMax)}
          </text>
        </g>
      ))}
      <path d={d} fill="none" className="stroke-accent" strokeWidth={1.75} strokeLinejoin="round" />
      {reps.map((r) => (
        <text key={r.number} x={(x(r.start) + x(r.end)) / 2} y={H - 4} textAnchor="middle" className="fill-muted text-[9px]">
          {r.number}
        </text>
      ))}
      {Number.isFinite(cursor) && (
        <line x1={x(cursor)} x2={x(cursor)} y1={PAD.top} y2={H - PAD.bottom} className="stroke-fg" strokeWidth={1.5} />
      )}
    </svg>
  );
});
