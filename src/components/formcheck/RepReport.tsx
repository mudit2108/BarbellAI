"use client";

// The scored result for a set: overall score, the 3 things to work on next session, and a
// check-by-rep table. Works for a fresh analysis and for a saved check (no video then).
import clsx from "clsx";
import { memo, useState } from "react";
import { Badge, Card, type BadgeTone } from "@/components/ui";
import { topTips, type CheckLevel } from "@/lib/formcheck/scoring";
import { scoreColor } from "./FormPanel";

const LEVEL: Record<CheckLevel, { tone: BadgeTone; text: string }> = {
  ok: { tone: "accent", text: "Good" },
  borderline: { tone: "amber", text: "Close" },
  error: { tone: "pink", text: "Fix" },
  variant: { tone: "violet", text: "Variant" },
  unknown: { tone: "neutral", text: "–" },
};

const label = "text-[13px] font-semibold tracking-[0.8px] text-muted uppercase";

/** What the report needs: a live LiftAnalysis and a saved FormCheck both fit. */
export interface ReportData {
  side: "left" | "right";
  variant?: string | null;
  score: number;
  reps: {
    number: number;
    bottom: number;
    score: number | null;
    checks: { id: string; label: string; value: string; level: CheckLevel; weight: number; tip: string }[];
    details: { label: string; value: string }[];
  }[];
  setDetails: { label: string; value: string }[];
  quality: { usable: boolean; problems: string[] };
}

interface Props {
  data: ReportData;
  /** Jump the video to a time (seconds). Leave out when there's no video. */
  onSeek?: (t: number) => void;
  /** Controlled selection, shared with the panel beside the video. Leave out to keep it internal. */
  selected?: number | null;
  onSelect?: (rep: number | null) => void;
  /** For the selected rep: the ideal position's moment and what would change, if one was drawn. */
  ideal?: { moment: string; changes: string[] } | null;
  /** Whether the ideal outline layer is switched on, and how to switch it on. */
  idealShown?: boolean;
  onShowIdeal?: () => void;
}

const num = (x: number | null) => (x === null ? NaN : x);

export const RepReport = memo(function RepReport({ data, onSeek, selected: selectedProp, onSelect, ideal, idealShown = true, onShowIdeal }: Props) {
  const { reps, quality } = data;
  const [selectedOwn, setSelectedOwn] = useState<number | null>(null);
  const selected = onSelect ? (selectedProp ?? null) : selectedOwn;
  const setSelected = onSelect ?? setSelectedOwn;

  if (!quality.usable) {
    return (
      <Card className="flex flex-col gap-2 border-amber/40">
        <span className={label}>Can&apos;t score this clip</span>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-fg-2">
          {quality.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <p className="text-xs text-muted">
          Scores from a view like this would be made up, so none are shown. The skeleton still shows what the tracker
          saw.
        </p>
      </Card>
    );
  }
  if (reps.length === 0) {
    return (
      <Card className="text-sm text-fg-2">
        No full reps found. Make sure the clip shows the whole movement, side-on, with your whole body in frame.
      </Card>
    );
  }

  const tips = topTips(reps);
  const columns = reps[0].checks.map((c) => ({ id: c.id, label: c.label }));
  const open = reps.find((r) => r.number === selected);

  return (
    <section className="flex flex-col gap-3">
      <Card className="flex flex-col gap-4 sm:flex-row sm:gap-6">
        <div className="shrink-0">
          <span className={label}>Set score</span>
          <p className={clsx("font-display text-6xl leading-none font-bold", scoreColor(data.score))}>
            {Number.isFinite(data.score) ? data.score : "–"}
            <span className="ml-1 text-xl text-muted">/ 100</span>
          </p>
          <p className="mt-1 text-sm text-muted">
            {reps.length} {reps.length === 1 ? "rep" : "reps"} · filmed from your {data.side} side
            {data.variant ? ` · ${data.variant}` : ""}
          </p>
        </div>
        <div className="flex-1">
          <span className={label}>{tips.length ? "Next session: work on" : "Nice set"}</span>
          {tips.length ? (
            <ol className="mt-1 flex list-decimal flex-col gap-1.5 pl-5 text-sm text-fg-2">
              {tips.map((t) => (
                <li key={t.label}>
                  <span className="font-semibold text-fg">{t.label}</span> ({t.reps} of {reps.length} reps): {t.tip}
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-1 text-sm text-fg-2">Every check passed on every rep.</p>
          )}
        </div>
      </Card>

      <span className={label}>Checks by rep {onSeek ? "(tap a rep to see it)" : "(tap a rep for details)"}</span>
      <div className="overflow-x-auto rounded-card border border-line bg-surface">
        <table className="w-full min-w-max text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="px-3 py-2 font-medium">Rep</th>
              <th className="px-3 py-2 font-medium">Score</th>
              {columns.map((c) => (
                <th key={c.id} className="px-3 py-2 font-medium">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {reps.map((r) => (
              <tr
                key={r.number}
                onClick={() => {
                  const next = r.number === selected ? null : r.number;
                  setSelected(next);
                  if (next !== null) onSeek?.(r.bottom);
                }}
                className={clsx(
                  "cursor-pointer border-b border-line last:border-0 hover:bg-surface-raised",
                  r.number === selected && "bg-surface-raised",
                )}
              >
                <td className="px-3 py-2 font-semibold">{r.number}</td>
                <td className={clsx("px-3 py-2 font-display text-lg font-bold", scoreColor(num(r.score)))}>
                  {r.score ?? "–"}
                </td>
                {columns.map((col) => {
                  const c = r.checks.find((x) => x.id === col.id);
                  return (
                    <td key={col.id} className="px-3 py-2" title={c?.value}>
                      {c && <Badge tone={LEVEL[c.level].tone}>{LEVEL[c.level].text}</Badge>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open && (
        <Card className="flex flex-col gap-2">
          <span className={label}>Rep {open.number}</span>
          <ul className="flex flex-col gap-1.5 text-sm">
            {open.checks.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3">
                <span className="text-fg-2">
                  {c.label} <span className="text-muted">· {c.value}</span>
                </span>
                <Badge tone={LEVEL[c.level].tone}>{LEVEL[c.level].text}</Badge>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">{open.details.map((d) => `${d.label}: ${d.value}`).join(" · ")}</p>
          {ideal && (
            <div className="mt-1 flex flex-col gap-1.5 rounded-field border border-line bg-canvas p-3">
              <span className="flex items-center gap-2 text-[13px] font-semibold text-fg">
                <svg width="22" height="6" aria-hidden="true">
                  <line x1="1" y1="3" x2="21" y2="3" stroke="#f2f4f7" strokeWidth="2.5" strokeDasharray="5 4" strokeLinecap="round" />
                </svg>
                {idealShown ? `Ideal ${ideal.moment}, drawn on the video` : `Ideal ${ideal.moment}`}
                {!idealShown && onShowIdeal && (
                  <button type="button" onClick={onShowIdeal} className="ml-auto text-xs font-medium text-accent-bright underline">
                    Show on video
                  </button>
                )}
              </span>
              {ideal.changes.length ? (
                <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-fg-2">
                  {ideal.changes.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-fg-2">This rep already matches the ideal position.</p>
              )}
              <p className="text-xs text-muted">
                Built from your own limb lengths with your feet where they were. It shows the position to aim for, not
                how you&apos;ll look exactly.
              </p>
            </div>
          )}
        </Card>
      )}

      {data.setDetails.length > 0 && (
        <p className="text-sm text-fg-3">{data.setDetails.map((d) => `${d.label}: ${d.value}`).join(" · ")}</p>
      )}
      <p className="text-xs text-muted">
        Scores come from the pose model&apos;s view of one side of your body, so treat them as a guide rather than a
        verdict. Angles are rounded to whole degrees and are most accurate when the phone is side-on at hip height.
      </p>
    </section>
  );
});
