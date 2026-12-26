import clsx from "clsx";
import type { ComponentProps } from "react";
import { Spinner } from "./Spinner";

export type ButtonVariant = "primary" | "secondary" | "soft" | "ghost" | "dashed" | "light" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Fully rounded ends (header actions like "Finish", "New routine"). */
  pill?: boolean;
  /** Stretch to the container width. */
  block?: boolean;
  className?: string;
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-ink hover:bg-accent-hover",
  secondary: "border border-line-strong text-fg hover:bg-surface-raised",
  soft: "bg-accent-soft text-accent-bright hover:bg-accent-line/60",
  ghost: "text-muted hover:bg-surface-raised hover:text-fg",
  dashed: "border border-dashed border-line-strong text-accent-bright hover:border-accent-line",
  light: "bg-fg text-canvas hover:bg-white",
  danger: "border border-line-strong text-pink hover:bg-pink-soft",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-[13px] rounded-[10px]",
  md: "h-11 px-4 text-[15px] rounded-field",
  lg: "h-[52px] px-5 text-base rounded-tile",
};

/**
 * Class string for a button-looking element. Use it on <Link> / <a> so links
 * get the same look as <Button>.
 */
export function buttonClasses({
  variant = "primary",
  size = "md",
  pill = false,
  block = false,
  className,
}: ButtonStyleOptions = {}) {
  return clsx(
    "inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap font-semibold transition-colors",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
    "disabled:pointer-events-none disabled:opacity-50",
    VARIANTS[variant],
    SIZES[size],
    pill && "rounded-full",
    block && "w-full",
    className,
  );
}

export type ButtonProps = ComponentProps<"button"> &
  Omit<ButtonStyleOptions, "className"> & {
    /** Shows a spinner and disables the button while an action runs. */
    loading?: boolean;
  };

export function Button({ variant, size, pill, block, className, type = "button", loading, disabled, children, ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses({ variant, size, pill, block, className })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading && <Spinner size={size === "sm" ? 14 : 16} />}
      {children}
    </button>
  );
}

export type IconButtonProps = ComponentProps<"button"> & {
  /** Swaps the icon for a spinner and disables the button. */
  loading?: boolean;
  /** Accessible name; icon buttons have no visible text. */
  label: string;
  /** "outline" draws a border (per-row actions); "plain" is borderless. */
  appearance?: "outline" | "plain";
};

export function IconButton({ label, appearance = "plain", className, type = "button", loading, disabled, children, ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={clsx(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-[10px] text-muted transition-colors",
        "hover:bg-surface-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-accent",
        "disabled:pointer-events-none disabled:opacity-50",
        appearance === "outline" && "border border-line-strong",
        className,
      )}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner size={16} /> : children}
    </button>
  );
}
