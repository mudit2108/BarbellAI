"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";

const NAV_ITEMS = [
  { href: "/log", label: "Log" },
  { href: "/routines", label: "Routines" },
  { href: "/progress", label: "Progress" },
  { href: "/history", label: "History" },
  { href: "/settings", label: "Settings" },
];

export function NavBar() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-10 flex border-t border-gray-200 bg-white dark:border-gray-800 dark:bg-black">
      {NAV_ITEMS.map((item) => {
        const active = pathname?.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={clsx(
              "flex-1 py-2 text-center text-xs font-medium",
              active ? "text-blue-600 dark:text-blue-400" : "text-gray-500 dark:text-gray-400",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
