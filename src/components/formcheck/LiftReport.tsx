"use client";

// The scored result for a set: overall score, what to work on, and each rep's checks.
import clsx from "clsx";
import { Badge, Card, type BadgeTone } from "@/components/ui";
import { setScore, topTips, type CheckLevel, type LiftAnalysis } from "@/lib/formcheck/scoring";

const LEVEL: Record<CheckLevel, { tone: BadgeTone; text: string }> = {
  ok: { tone: "accent", text: "Good" },
  borderline: { tone: "amber", text: "Close" },
  error: { tone: "pink", text: "Fix" },
  unknown: { tone: "neutral", text: "Not seen" },
};

const scoreColor = (score: number) => (score >= 85 ? "text-accent-bright" : score >= 65 ? "text-amber" : "text-pink");
const label = "text-[13px] font-semibold tracking-[0.8px] text-muted uppercase";

interface Props {
  analysis: LiftAnalysis;
  /** Jump the video to a time (seconds). */
  onSeek: (t: number) => void;
}

export function LiftReport({ analysis, onSeek }: Props) {
  const { reps } = analysis;
  if (reps.length === 0) {
    return (
      <Card className="text-sm text-fg-2">
        No full reps found. Make sure the clip shows you going all the way down and back up, side-on, with your
        whole body in frame.
      </Card>
    );
  }
  const score = setScore(reps);
  const tips = topTips(reps);

  return (
    <section className="flex flex-col gap-3">
      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <div>
          <span className={label}>Set score</span>
          <p className={clsx("font-display text-6xl leading-none font-bold", scoreColor(score))}>
            {Number.isNaN(score) ? "–" : score}
            <span className="ml-1 text-xl text-muted">/ 100</span>
          </p>
          <p className="mt-1 text-sm text-muted">
            {reps.length} {reps.length === 1 ? "rep" : "reps"} · filmed from your {analysis.side} side
          </p>
        </div>
        <div className="flex-1">
          <span className={label}>{tips.length ? "Work on" : "Nice set"}</span>
          {tips.length ? (
            <ul className="mt-1 flex flex-col gap-1.5 text-sm text-fg-2">
              {tips.map((t) => (
                <li key={t.label}>
                  <span className="font-semibold text-fg">{t.label}</span> ({t.reps} of {reps.length} reps): {t.tip}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-fg-2">Every check passed on every rep.</p>
          )}
        </div>
      </Card>

      <span className={label}>Reps (tap one to see its bottom position)</span>
      <div className="flex flex-col gap-2">
        {reps.map((r) => (
          <button
            key={r.number}
            type="button"
            onClick={() => onSeek(r.bottom)}
            className="rounded-tile border border-line bg-surface p-3 text-left transition-colors hover:border-line-strong"
          >
            <div className="flex items-baseline justify-between">
              <span className="font-semibold text-fg">Rep {r.number}</span>
              <span className={clsx("font-display text-2xl font-bold", scoreColor(r.score))}>{r.score}</span>
            </div>
            <div className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-2">
              {r.checks.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2">
                  <span className="text-fg-2">
                    {c.label} <span className="text-muted">· {c.value}</span>
                  </span>
                  <Badge tone={LEVEL[c.level].tone}>{LEVEL[c.level].text}</Badge>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">{r.details.map((d) => `${d.label}: ${d.value}`).join(" · ")}</p>
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">
        Scores come from the pose model&apos;s view of one side of your body, so treat them as a guide rather than a
        verdict. Angles are most accurate when the phone is side-on at hip height.
      </p>
    </section>
  );
}
