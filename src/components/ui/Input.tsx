import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";
import { ChevronDownIcon } from "./icons";

const CONTROL =
  "h-11 w-full min-w-0 rounded-field border border-line-strong bg-canvas px-3 text-[15px] text-fg " +
  "placeholder:text-subtle transition-colors focus:border-accent focus:outline-none " +
  "aria-invalid:border-pink disabled:opacity-50";

/** Text/number input. Works with react-hook-form's `register()` (ref is a prop in React 19). */
export function Input({ className, ...rest }: ComponentProps<"input">) {
  return <input className={clsx(CONTROL, className)} {...rest} />;
}

/** Native select with a custom chevron. */
export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return (
    <div className="relative min-w-0">
      <select className={clsx(CONTROL, "appearance-none pr-9", className)} {...rest}>
        {children}
      </select>
      <ChevronDownIcon
        size={16}
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted"
      />
    </div>
  );
}

interface FieldProps {
  label: ReactNode;
  /** id of the control, for the <label htmlFor>. */
  htmlFor?: string;
  /** Shown to the right of the label (e.g. a "Matched" badge). */
  aside?: ReactNode;
  error?: ReactNode;
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Label + control + optional hint/error, stacked. */
export function Field({ label, htmlFor, aside, error, hint, className, children }: FieldProps) {
  return (
    <div className={clsx("flex min-w-0 flex-col gap-1.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={htmlFor} className="text-xs text-muted">
          {label}
        </label>
        {aside}
      </div>
      {children}
      {hint && !error && <p className="text-xs leading-[17px] text-muted">{hint}</p>}
      {error && <p className="text-xs text-pink">{error}</p>}
    </div>
  );
}
