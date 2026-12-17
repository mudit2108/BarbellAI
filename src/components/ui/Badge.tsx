import clsx from "clsx";
import type { ComponentProps } from "react";

export type BadgeTone = "accent" | "solid" | "neutral" | "violet" | "pink" | "amber";

const TONES: Record<BadgeTone, string> = {
  accent: "bg-accent-soft text-accent-bright",
  solid: "bg-accent text-accent-ink",
  neutral: "bg-line text-fg-3",
  violet: "bg-violet-soft text-violet",
  pink: "bg-pink-soft text-pink",
  amber: "bg-amber/15 text-amber",
};

/** Small rounded label ("In progress", "Matched", "push press"). */
export function Badge({ tone = "accent", className, ...rest }: ComponentProps<"span"> & { tone?: BadgeTone }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-full px-2 py-[3px] text-[11px] font-semibold whitespace-nowrap",
        TONES[tone],
        className,
      )}
      {...rest}
    />
  );
}
