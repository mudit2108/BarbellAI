import clsx from "clsx";

/** Small spinning ring in the current text colour. */
export function Spinner({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={clsx("shrink-0 animate-spin", className)}
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.2" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Centred spinner for a page or section that is still fetching. */
export function PageLoader({ label = "Loading", fullScreen = false, className }: { label?: string; fullScreen?: boolean; className?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={clsx(
        "flex items-center justify-center gap-2.5 text-sm text-muted",
        fullScreen ? "min-h-screen" : "py-12",
        className,
      )}
    >
      <Spinner size={20} className="text-accent-bright" />
      <span>{label}…</span>
    </div>
  );
}
