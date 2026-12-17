import clsx from "clsx";
import type { ComponentProps, ElementType } from "react";

export type CardTone = "default" | "accent" | "dashed";

type CardProps<T extends ElementType> = {
  as?: T;
  /** default: surface card; accent: teal-tinted (in-progress, highlighted); dashed: placeholder. */
  tone?: CardTone;
  /** Inner padding preset. "none" lets the caller pad (e.g. full-bleed lists). */
  padding?: "none" | "sm" | "md" | "lg";
} & Omit<ComponentProps<T>, "as">;

const TONES: Record<CardTone, string> = {
  default: "bg-surface border border-line",
  accent: "bg-accent-soft border border-accent-line",
  dashed: "border border-dashed border-line-strong",
};

const PADDING = {
  none: "",
  sm: "px-3.5 py-3",
  md: "p-4",
  lg: "p-4 lg:px-6 lg:py-5",
};

export function Card<T extends ElementType = "div">({
  as,
  tone = "default",
  padding = "md",
  className,
  ...rest
}: CardProps<T>) {
  const Component: ElementType = as ?? "div";
  return <Component className={clsx("rounded-card", TONES[tone], PADDING[padding], className)} {...rest} />;
}

/** Dashed, centred message for empty lists. */
export function EmptyState({ className, ...rest }: ComponentProps<"p">) {
  return (
    <p
      className={clsx(
        "rounded-card border border-dashed border-line-strong px-4 py-8 text-center text-sm leading-relaxed text-muted",
        className,
      )}
      {...rest}
    />
  );
}
