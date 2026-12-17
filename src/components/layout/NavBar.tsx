"use client";

import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType } from "react";
import { BarbellIcon, ClockIcon, ListIcon, SlidersIcon, TrendIcon } from "@/components/ui/icons";
import { useAuth } from "@/lib/auth/AuthProvider";

interface NavItem {
  href: string;
  label: string;
  /** Longer label for the desktop sidebar. */
  sidebarLabel?: string;
  Icon: ComponentType<{ size?: number }>;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/log", label: "Log", sidebarLabel: "Log workout", Icon: BarbellIcon },
  { href: "/routines", label: "Routines", Icon: ListIcon },
  { href: "/progress", label: "Progress", Icon: TrendIcon },
  { href: "/history", label: "History", Icon: ClockIcon },
  { href: "/settings", label: "Settings", Icon: SlidersIcon },
];

function useActiveHref() {
  const pathname = usePathname();
  return (href: string) => pathname?.startsWith(href) ?? false;
}

/** Mobile bottom tab bar (hidden ≥ lg). */
export function NavBar() {
  const isActive = useActiveHref();

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-line bg-canvas/95 px-1 pt-1.5 pb-[max(14px,env(safe-area-inset-bottom))] backdrop-blur lg:hidden"
    >
      {NAV_ITEMS.map(({ href, label, Icon }) => {
        const active = isActive(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={clsx(
              "flex flex-col items-center justify-center gap-1 py-1 text-[11px] font-semibold",
              active ? "text-accent-bright" : "text-subtle hover:text-fg-3",
            )}
          >
            <Icon size={22} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Desktop left sidebar (shown ≥ lg). */
export function Sidebar() {
  const isActive = useActiveHref();
  const { user } = useAuth();
  const name = user?.displayName || user?.email || "Signed in";

  return (
    <aside className="fixed inset-y-0 left-0 z-10 hidden w-60 flex-col gap-6 border-r border-line bg-canvas-sunken px-4 py-6 lg:flex">
      <div className="flex items-center gap-2.5 px-2">
        <span className="flex size-8 items-center justify-center rounded-[10px] bg-accent text-accent-ink">
          <BarbellIcon size={20} strokeWidth={2.4} />
        </span>
        <span className="font-display text-[22px] font-bold tracking-[0.6px] uppercase">BarbellAI</span>
      </div>

      <nav aria-label="Main" className="flex flex-col gap-1">
        {NAV_ITEMS.map(({ href, label, sidebarLabel, Icon }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={clsx(
                "flex h-10 items-center gap-3 rounded-[10px] px-3 text-sm font-medium transition-colors",
                active ? "bg-surface-raised text-fg" : "text-muted hover:bg-surface hover:text-fg",
              )}
            >
              <Icon size={18} />
              {sidebarLabel ?? label}
            </Link>
          );
        })}
      </nav>

      <div className="flex-1" />

      <div className="flex items-center gap-2.5 border-t border-line px-2 pt-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-line text-[13px] font-semibold">
          {name.charAt(0).toUpperCase()}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-[13px] font-semibold">{name}</span>
          <span className="truncate text-xs text-muted">Signed in with Google</span>
        </span>
      </div>
    </aside>
  );
}
