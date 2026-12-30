"use client";

// A saved form check: the scores and checks, without the video (which was never uploaded).
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CameraPlacement } from "@/components/formcheck/CameraPlacement";
import { RepReport, type ReportData } from "@/components/formcheck/RepReport";
import { Button, Card, PageHeader, Stat } from "@/components/ui";
import { useAuth } from "@/lib/auth/AuthProvider";
import { getExercisesForUser } from "@/lib/firestore/exercises";
import { deleteFormCheck, getFormCheck } from "@/lib/firestore/formChecks";
import { liftById } from "@/lib/formcheck/lifts";
import { formatSpeed } from "@/lib/formcheck/motion";
import type { Exercise, FormCheck } from "@/lib/types";
import { formatShortDate, formatTime } from "@/lib/utils/format";
import { PageLoader } from "@/components/ui/Spinner";

export default function SavedFormCheckPage() {
  const { user } = useAuth();
  const router = useRouter();
  const { checkId } = useParams<{ checkId: string }>();
  const [check, setCheck] = useState<FormCheck | null | undefined>(undefined);
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const [saved, exercises] = await Promise.all([getFormCheck(checkId), getExercisesForUser(user.uid)]);
        setCheck(saved);
        setExercise(exercises.find((e) => e.id === saved?.exerciseId) ?? null);
      } catch {
        setCheck(null); // the rules refuse other people's checks: same as not found
      }
    })();
  }, [user, checkId]);

  const report: ReportData | null = useMemo(
    () => (check ? { ...check, score: check.score ?? NaN } : null),
    [check],
  );

  if (!user || check === undefined) return <PageLoader />;
  if (!check || !report) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Form check" back={{ href: "/form-check", label: "Back to form check" }} />
        <p className="text-sm text-muted">This check doesn&apos;t exist, or it was deleted.</p>
      </div>
    );
  }

  const created = check.createdAt?.toDate() ?? new Date();
  const name = exercise?.name ?? liftById(check.liftId)?.name ?? "Form check";
  const back = check.sessionId
    ? { href: `/history/${check.sessionId}`, label: "Back to workout" }
    : { href: "/progress", label: "Back to progress" };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <PageHeader
        title={`${name}${check.variant ? ` · ${check.variant}` : ""}`}
        subtitle={`${formatShortDate(created)} · ${formatTime(created)}`}
        back={back}
      />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:gap-3">
        <Stat layout="label-first" label="Score" value={check.score ?? "–"} unit={check.score !== null ? "/ 100" : undefined} tone="accent" />
        <Stat layout="label-first" label="Reps" value={check.repCount} />
        <Stat
          layout="label-first"
          label="Peak speed"
          value={check.peakSpeed !== null ? formatSpeed(check.peakSpeed, check.units) : "–"}
          hint={check.tracked === "bar" ? "bar" : check.tracked === "hips" ? "hips" : "hands"}
        />
        <Stat
          layout="label-first"
          label="Tracked"
          value={Math.round(check.quality.trackedShare * 100)}
          unit="%"
          hint={`${check.timing.frames} frames · ${check.timing.source === "container" ? "exact" : "estimated"} timing`}
        />
      </div>

      <RepReport data={report} />

      {check.camera && <CameraPlacement review={check.camera} />}

      <Card className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
        <span>The video stays on the phone it was filmed on: only these numbers were saved.</span>
        <Button
          variant="danger"
          size="sm"
          pill
          loading={deleting}
          onClick={async () => {
            if (!window.confirm("Delete this form check?")) return;
            setDeleting(true);
            try {
              await deleteFormCheck(check.id);
              router.push(back.href);
            } catch {
              setDeleting(false);
            }
          }}
        >
          Delete
        </Button>
      </Card>
    </div>
  );
}
