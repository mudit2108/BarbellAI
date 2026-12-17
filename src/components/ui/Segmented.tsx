"use client";

import clsx from "clsx";
import Link from "next/link";

export interface SegmentedOption<V extends string> {
  value: V;
  label: string;
  /** When set, the option renders as a Link (use for URL-driven views). */
  href?: string;
}

interface SegmentedProps<V extends string> {
  options: SegmentedOption<V>[];
  value: V;
  onChange?: (value: V) => void;
  /** Accessible name for the group. */
  label: string;
  /**
   * track: equal-width segments in a bordered track (view switch, unit picker).
   * chips: separate pills that can scroll horizontally (metric filters).
   */
  variant?: "track" | "chips";
  className?: string;
}

/**
 * Single-choice switch. Buttons expose aria-pressed; links expose aria-current.
 */
export function Segmented<V extends string>({
  options,
  value,
  onChange,
  label,
  variant = "track",
  className,
}: SegmentedProps<V>) {
  const isTrack = variant === "track";
  const Container = options.some((o) => o.href) ? "nav" : "div";

  return (
    <Container
      aria-label={label}
      role={Container === "div" ? "group" : undefined}
      className={clsx(
        isTrack
          ? "flex h-11 shrink-0 gap-1 rounded-field border border-line bg-surface p-1"
          : "-mx-5 flex gap-2 overflow-x-auto px-5 lg:mx-0 lg:px-0",
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value;
        const classes = clsx(
          "flex items-center justify-center text-sm font-semibold whitespace-nowrap transition-colors",
          "focus-visible:outline-2 focus-visible:outline-accent",
          isTrack
            ? clsx("flex-1 rounded-[9px]", selected ? "bg-accent text-accent-ink" : "text-fg-3 hover:text-fg")
            : clsx(
                "h-9 shrink-0 rounded-full border px-3.5 text-[13px]",
                selected
                  ? "border-accent bg-accent text-accent-ink"
                  : "border-line-strong font-medium text-fg-3 hover:text-fg",
              ),
        );
        return option.href ? (
          <Link
            key={option.value}
            href={option.href}
            aria-current={selected ? "page" : undefined}
            className={classes}
          >
            {option.label}
          </Link>
        ) : (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange?.(option.value)}
            className={classes}
          >
            {option.label}
          </button>
        );
      })}
    </Container>
  );
}
