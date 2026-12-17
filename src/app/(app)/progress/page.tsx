"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import clsx from "clsx";
import { BodyProgress } from "@/components/progress/BodyProgress";
import { LiftProgress } from "@/components/progress/LiftProgress";

type ProgressView = "lifts" | "body";

const VIEWS: { id: ProgressView; label: string; href: string }[] = [
  { id: "lifts", label: "Lifts", href: "/progress" },
  { id: "body", label: "Body", href: "/progress?view=body" },
];

export default function ProgressPage() {
  return (
    <div className="mx-auto flex max-w-lg flex-col gap-6 p-4">
      <h1 className="text-xl font-semibold">Progress</h1>
      {/* useSearchParams needs a Suspense boundary for production builds. */}
      <Suspense fallback={<p className="text-sm text-gray-500">Loading…</p>}>
        <ProgressViews />
      </Suspense>
    </div>
  );
}

function ProgressViews() {
  const view: ProgressView = useSearchParams().get("view") === "body" ? "body" : "lifts";

  return (
    <>
      <nav aria-label="Progress view" className="flex gap-2">
        {VIEWS.map((v) => (
          <Link
            key={v.id}
            href={v.href}
            aria-current={view === v.id ? "page" : undefined}
            className={clsx(
              "flex-1 rounded-full border px-3 py-1.5 text-center text-sm font-medium",
              view === v.id
                ? "border-black bg-black text-white dark:border-white dark:bg-white dark:text-black"
                : "border-gray-300 dark:border-gray-700",
            )}
          >
            {v.label}
          </Link>
        ))}
      </nav>
      {view === "body" ? <BodyProgress /> : <LiftProgress />}
    </>
  );
}
