import clsx from "clsx";
import type { ReactNode } from "react";

interface StatProps {
  label: ReactNode;
  value: ReactNode;
  /** Small unit after the value ("kg", "min"). */
  unit?: ReactNode;
  /** Third line under the value (date, comparison). */
  hint?: ReactNode;
  /** "accent" colours the value teal. */
  tone?: "default" | "accent";
  /** "label-first" puts the label above the value (Progress); default puts it below (History). */
  layout?: "value-first" | "label-first";
  className?: string;
}

/** Small tile with a big display-font number. */
export function Stat({ label, value, unit, hint, tone = "default", layout = "value-first", className }: StatProps) {
  const number = (
    <div
      className={clsx(
        "truncate font-display text-2xl leading-7 font-bold lg:text-[28px] lg:leading-8",
        tone === "accent" && "text-accent-bright",
      )}
    >
      {value}
      {unit && <span className="ml-1 font-sans text-[13px] font-normal text-muted">{unit}</span>}
    </div>
  );
  const labelEl = <div className="truncate text-xs text-muted">{label}</div>;

  return (
    <div className={clsx("flex min-w-0 flex-col gap-0.5 rounded-tile border border-line bg-surface px-3 py-2.5", className)}>
      {layout === "label-first" ? (
        <>
          {labelEl}
          {number}
        </>
      ) : (
        <>
          {number}
          {labelEl}
        </>
      )}
      {hint && <div className="truncate text-[11px] text-muted">{hint}</div>}
    </div>
  );
}
