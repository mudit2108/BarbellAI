import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { ChevronLeftIcon } from "./icons";

interface PageHeaderProps {
  title: ReactNode;
  /** Small line under the title (status, date range…). */
  subtitle?: ReactNode;
  /** Right-aligned actions or meta text. */
  actions?: ReactNode;
  /** Renders a back chevron link before the title. */
  back?: { href: string; label: string };
  className?: string;
}

export function PageHeader({ title, subtitle, actions, back, className }: PageHeaderProps) {
  return (
    <header className={clsx("flex min-h-11 items-center gap-3", className)}>
      {back && (
        <Link
          href={back.href}
          aria-label={back.label}
          className="-ml-2.5 flex size-11 shrink-0 items-center justify-center rounded-full text-fg hover:bg-surface-raised"
        >
          <ChevronLeftIcon size={24} />
        </Link>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h1 className="truncate font-display text-[26px] leading-7 font-bold tracking-[0.5px] uppercase lg:text-[32px] lg:leading-9">
          {title}
        </h1>
        {subtitle && <div className="text-xs text-muted lg:text-sm">{subtitle}</div>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Small uppercase heading used above groups ("Or start from a routine", "Entries"). */
export function SectionLabel({ className, ...rest }: ComponentProps<"h2">) {
  return (
    <h2
      className={clsx("text-[13px] font-semibold tracking-[0.8px] text-muted uppercase", className)}
      {...rest}
    />
  );
}
