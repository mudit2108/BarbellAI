"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { BodyProgress } from "@/components/progress/BodyProgress";
import { LiftProgress } from "@/components/progress/LiftProgress";
import { PageHeader } from "@/components/ui/PageHeader";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { PageLoader } from "@/components/ui/Spinner";

type ProgressView = "lifts" | "body";

const VIEWS: SegmentedOption<ProgressView>[] = [
  { value: "lifts", label: "Lifts", href: "/progress" },
  { value: "body", label: "Body", href: "/progress?view=body" },
];

export default function ProgressPage() {
  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <PageHeader title="Progress" />
      {/* useSearchParams needs a Suspense boundary for production builds. */}
      <Suspense fallback={<PageLoader />}>
        <ProgressViews />
      </Suspense>
    </div>
  );
}

function ProgressViews() {
  const view: ProgressView = useSearchParams().get("view") === "body" ? "body" : "lifts";

  return (
    <>
      <Segmented label="Progress view" options={VIEWS} value={view} className="lg:-mt-2 lg:h-10 lg:w-[220px]" />
      {view === "body" ? <BodyProgress /> : <LiftProgress />}
    </>
  );
}
