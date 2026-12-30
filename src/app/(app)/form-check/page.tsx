"use client";

// Form check: film or upload a clip, follow the lifter, score each rep for lifts that have rules
// (squat, overhead press), show the result over the video, and save the numbers, linked to a
// logged set when opened from one (?exercise=…&session=…&set=…). The video never leaves the device.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CameraSetup } from "@/components/formcheck/CameraSetup";
import { CameraPlacement } from "@/components/formcheck/CameraPlacement";
import { FormPanel } from "@/components/formcheck/FormPanel";
import { OverlayPlayer } from "@/components/formcheck/OverlayPlayer";
import { RepReport, type ReportData } from "@/components/formcheck/RepReport";
import { Button, Card, CheckIcon, PageHeader, PlusIcon, Segmented, ShieldIcon, Spinner, Stat } from "@/components/ui";
import { useAuth } from "@/lib/auth/AuthProvider";
import { getExercisesForUser } from "@/lib/firestore/exercises";
import { saveFormCheck, toFormCheck, updateFormCheck } from "@/lib/firestore/formChecks";
import { getBodyMeasurements } from "@/lib/firestore/userProfile";
import { analyzeVideo, type PoseTrackFile } from "@/lib/formcheck/analyze";
import { trackBarInVideo } from "@/lib/formcheck/barTracker";
import type { BodyMeasurements } from "@/lib/formcheck/body";
import { liftById, liftForExercise } from "@/lib/formcheck/lifts";
import type { BarPath } from "@/lib/formcheck/lifts/types";
import type { PoseModel } from "@/lib/formcheck/poseMessages";
import { setScore } from "@/lib/formcheck/scoring";
import { reviewCamera } from "@/lib/formcheck/cameraReview";
import { SETUP_PROFILES } from "@/lib/formcheck/setupCheck";
import { smoothTrack } from "@/lib/formcheck/smoothing";
import { overlap, selectLifter, type SubjectOptions } from "@/lib/formcheck/subject";
import type { Exercise } from "@/lib/types";
import { PageLoader } from "@/components/ui/Spinner";

type Stage =
  | { kind: "idle" }
  | { kind: "running"; done: number; total: number; startedAt: number; secondsLeft: number | null }
  | { kind: "done"; track: PoseTrackFile; exerciseId: string }
  | { kind: "error"; message: string };

type Source = "film" | "upload";
type BarStage = { kind: "none" } | { kind: "picking" } | { kind: "tracking"; done: number; total: number } | { kind: "error"; message: string };
/** `of` is the analysis that was saved: when the result changes (e.g. bar tracking added), the copy is out of date. */
type SaveState = { kind: "unsaved" } | { kind: "saving" } | { kind: "saved"; id: string; of: object } | { kind: "error"; message: string };

/** iOS only reports phone tilt after asking, and only from a tap. Other browsers just report it. */
async function askForTilt() {
  const request = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
  if (typeof request === "function") await request().catch(() => "denied");
}

const label = "text-[13px] font-semibold tracking-[0.8px] text-muted uppercase";

const FILMING_TIPS = [
  "Side-on to the camera, so it sees you from the side.",
  "Your whole body in frame, with room above your head for the bar.",
  "Phone at about hip height, propped up and still (not hand-held).",
  "Good light, and nobody walking between you and the phone.",
];

type LayerId = "skeleton" | "angles" | "ideal" | "bar";

const LAYERS: { id: LayerId; label: string; swatch: string }[] = [
  { id: "skeleton", label: "Skeleton", swatch: "h-[3px] w-4 rounded-full bg-accent" },
  { id: "angles", label: "Joint angles", swatch: "size-3 rounded-full border-2 border-accent border-b-transparent border-l-transparent" },
  { id: "ideal", label: "Ideal position", swatch: "w-4 border-t-[3px] border-dashed border-fg" },
  { id: "bar", label: "Bar path", swatch: "h-[3px] w-4 rounded-full bg-violet" },
];

function formatSeconds(s: number) {
  return s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
}

export default function FormCheckPage() {
  return (
    // useSearchParams needs a Suspense boundary for production builds.
    <Suspense fallback={<PageLoader />}>
      <FormCheck />
    </Suspense>
  );
}

function FormCheck() {
  const { user } = useAuth();
  const params = useSearchParams();
  const linkedExerciseId = params.get("exercise");
  const sessionId = params.get("session");
  const setEntryId = params.get("set");
  const backHref = sessionId ? (params.get("from") === "history" ? `/history/${sessionId}` : "/log") : null;

  const [file, setFile] = useState<File | null>(null);
  const [model, setModel] = useState<PoseModel>("full");
  const [stage, setStage] = useState<Stage>({ kind: "idle" });
  const [tap, setTap] = useState<SubjectOptions["tap"]>();
  const [pickingLifter, setPickingLifter] = useState(false);
  const [source, setSource] = useState<Source>("film");
  const [pickedId, setExerciseId] = useState("squat");
  const [filming, setFilming] = useState(false);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [body, setBody] = useState<BodyMeasurements | undefined>();
  const [bar, setBar] = useState<BarPath | null>(null);
  const [barStage, setBarStage] = useState<BarStage>({ kind: "none" });
  const [save, setSave] = useState<SaveState>({ kind: "unsaved" });
  const [time, setTime] = useState(0);
  const [selectedRep, setSelectedRep] = useState<number | null>(null);
  // What's drawn over the video. Only the skeleton by default, so the picture stays readable.
  const [layers, setLayers] = useState<Record<LayerId, boolean>>({ skeleton: true, angles: false, ideal: false, bar: false });
  const [seek, setSeek] = useState<{ t: number; key: number }>();
  const abortRef = useRef<AbortController | null>(null);

  const linkedExercise = exercises.find((e) => e.id === linkedExerciseId) ?? null;
  // Opened from a logged set: the lift profile comes from that exercise; otherwise from the picker.
  const exerciseId = linkedExercise ? (liftForExercise(linkedExercise) ?? "other") : pickedId;
  const profile = SETUP_PROFILES.find((p) => p.id === exerciseId) ?? SETUP_PROFILES[0];

  useEffect(() => {
    if (!user) return;
    getExercisesForUser(user.uid).then(setExercises, () => {});
    getBodyMeasurements(user.uid).then(setBody, () => {});
  }, [user]);

  const videoUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
  }, [videoUrl]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const track = stage.kind === "done" ? stage.track : null;
  const aspect = track ? track.source.width / track.source.height : 1;
  const subject = useMemo(() => (track ? selectLifter(track.frames, { aspect, tap }) : []), [track, aspect, tap]);
  const smoothed = useMemo(() => smoothTrack(subject), [subject]);
  // The lift is the one picked when the clip was analysed, so changing the picker later doesn't mislabel it.
  const analysedAs = stage.kind === "done" ? stage.exerciseId : null;
  const lift = liftById(analysedAs);
  const liftName = SETUP_PROFILES.find((p) => p.id === analysedAs)?.name ?? "this exercise";
  const analysis = useMemo(
    () => (track && lift ? lift.analyze(smoothed, aspect, { body, bar: bar ?? undefined }) : null),
    [track, lift, smoothed, aspect, body, bar],
  );
  const markers = useMemo(() => (lift && analysis ? lift.markers(analysis.side) : undefined), [lift, analysis]);
  const report: ReportData | null = useMemo(
    () => (analysis ? { ...analysis, score: setScore(analysis.reps) } : null),
    [analysis],
  );
  const stale = save.kind === "saved" && save.of !== analysis;
  // The selected rep's ideal position, drawn over the video at its key moment.
  const selectedResult = analysis?.quality.usable ? analysis.reps.find((r) => r.number === selectedRep) : undefined;
  const ideal = useMemo(
    () => (lift?.ideal && selectedResult ? lift.ideal(smoothed, aspect, selectedResult, { body }) : null),
    [lift, selectedResult, smoothed, aspect, body],
  );
  const idealSummary = useMemo(() => (ideal ? { moment: ideal.moment, changes: ideal.changes } : null), [ideal]);
  // Judged against what the clip was analysed as, like the scoring.
  const analysedProfile = SETUP_PROFILES.find((p) => p.id === analysedAs) ?? profile;
  const camera = useMemo(
    () =>
      track
        ? reviewCamera({
            frames: track.frames,
            lifter: subject.map((s) => s.pose),
            phase: analysis?.series.phase,
            reps: analysis?.reps,
            aspect,
            fps: track.source.fps,
            profile: analysedProfile,
            heightCm: body?.heightCm,
          })
        : null,
    [track, subject, analysis, aspect, analysedProfile, body],
  );

  const trackedShare = subject.length ? subject.filter((f) => f.status === "ok").length / subject.length : 0;
  // Someone else in frame: two detections that aren't just the same person found twice.
  const crowded = track
    ? track.frames.some((f) => f.poses.some((a, i) => f.poses.some((b, j) => j > i && overlap(a, b) < 0.2)))
    : false;

  const run = async (clip: File | null = file, useModel: PoseModel = model) => {
    if (!clip) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setTap(undefined);
    setBar(null);
    setBarStage({ kind: "none" });
    setSave({ kind: "unsaved" });
    setSelectedRep(null);
    setStage({ kind: "running", done: 0, total: 0, startedAt: performance.now(), secondsLeft: null });
    try {
      const result = await analyzeVideo(clip, {
        model: useModel,
        signal: controller.signal,
        onProgress: (done, total) => {
          const now = performance.now();
          setStage((s) =>
            s.kind === "running"
              ? { ...s, done, total, secondsLeft: done > 3 ? (((now - s.startedAt) / done) * (total - done)) / 1000 : null }
              : s,
          );
        },
      });
      setStage({ kind: "done", track: result, exerciseId });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") setStage({ kind: "idle" });
      else setStage({ kind: "error", message: error instanceof Error ? error.message : String(error) });
    }
  };

  const trackBar = async (pick: { t: number; x: number; y: number }) => {
    if (!videoUrl) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setBarStage({ kind: "tracking", done: 0, total: smoothed.length });
    try {
      const path = await trackBarInVideo(
        videoUrl,
        smoothed.map((f) => f.t),
        pick,
        { signal: controller.signal, onProgress: (done, total) => setBarStage({ kind: "tracking", done, total }) },
      );
      const found = path.filter(Boolean).length / Math.max(1, path.length);
      if (found < 0.5) {
        setBarStage({
          kind: "error",
          message: `The bar was only followed in ${Math.round(found * 100)}% of frames. Try tapping a clear, high-contrast spot such as the centre of the plate.`,
        });
        return;
      }
      setBar(path);
      setLayers((prev) => ({ ...prev, bar: true })); // just asked for: show it
      setBarStage({ kind: "none" });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") setBarStage({ kind: "none" });
      else setBarStage({ kind: "error", message: error instanceof Error ? error.message : String(error) });
    }
  };

  const handleSave = async () => {
    if (!user || !analysis || !track) return;
    // A standalone check is filed under the user's matching exercise, so it shows up in Progress.
    const exercise = linkedExercise ?? exercises.find((e) => liftForExercise(e) === analysis.lift) ?? null;
    const doc = toFormCheck(
      analysis,
      track,
      {
        ownerId: user.uid,
        exerciseId: exercise?.id ?? null,
        liftId: analysis.lift,
        sessionId: linkedExercise ? sessionId : null,
        setEntryId: linkedExercise ? setEntryId : null,
      },
      analysedProfile.view,
      camera,
    );
    const previous = save.kind === "saved" ? save.id : null;
    setSave({ kind: "saving" });
    try {
      if (previous) {
        await updateFormCheck(previous, doc);
        setSave({ kind: "saved", id: previous, of: analysis });
      } else {
        setSave({ kind: "saved", id: await saveFormCheck(doc), of: analysis });
      }
    } catch (error) {
      setSave({ kind: "error", message: error instanceof Error ? error.message : String(error) });
    }
  };

  const download = () => {
    if (!track) return;
    const blob = new Blob([JSON.stringify(track)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${track.source.name.replace(/\.[^.]+$/, "")}.pose.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const onSeek = useCallback((t: number) => setSeek((s) => ({ t, key: (s?.key ?? 0) + 1 })), []);
  const running = stage.kind === "running";
  const barBusy = barStage.kind === "tracking";
  const picking = pickingLifter || barStage.kind === "picking";
  // The setup form only shows before a clip is analysed (and after a failure, to retry).
  const showSetup = stage.kind === "idle" || stage.kind === "error";
  const modelName = model === "heavy" ? "High accuracy" : "Standard accuracy";

  const startNewCheck = () => {
    abortRef.current?.abort();
    setFile(null);
    setStage({ kind: "idle" });
    setTap(undefined);
    setPickingLifter(false);
    setBar(null);
    setBarStage({ kind: "none" });
    setSave({ kind: "unsaved" });
    setSelectedRep(null);
    setTime(0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <PageHeader
        title={linkedExercise ? `Form check · ${linkedExercise.name}` : "Form check"}
        back={backHref ? { href: backHref, label: "Back to workout" } : undefined}
        subtitle={
          <span className="inline-flex items-center gap-1.5">
            <ShieldIcon size={14} /> Analysed on this device. Your video is never uploaded.
          </span>
        }
      />

      {filming ? (
        <CameraSetup
          profile={profile}
          onCancel={() => setFilming(false)}
          onRecorded={(clip) => {
            setFilming(false);
            setFile(clip);
            void run(clip);
          }}
        />
      ) : showSetup ? (
        <Card className="flex max-w-3xl flex-col gap-4">
          <Segmented
            label="Video source"
            value={source}
            onChange={(value) => !running && setSource(value)}
            options={[
              { value: "film", label: "Film now" },
              { value: "upload", label: "Upload a video" },
            ]}
          />

          <div className="flex flex-col gap-2">
            <span className={label}>Exercise</span>
            {linkedExercise ? (
              <p className="text-sm text-fg-2">
                {linkedExercise.name}
                {liftById(exerciseId) ? "" : " (tracked, but scoring for it isn't built yet)"}
              </p>
            ) : (
              <Segmented
                label="Exercise"
                variant="chips"
                value={exerciseId}
                onChange={setExerciseId}
                options={SETUP_PROFILES.map((p) => ({ value: p.id, label: p.name }))}
              />
            )}
            <p className="text-sm text-muted">{profile.tip}</p>
          </div>

          {source === "upload" && (
            <>
              <div className="rounded-field border border-line bg-canvas p-3">
                <span className={label}>Before you film</span>
                <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5 text-sm text-fg-3">
                  {FILMING_TIPS.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
              <label className="block">
                <span className={label}>Video</span>
                <input
                  type="file"
                  accept="video/*"
                  disabled={running}
                  onChange={(e) => {
                    setFile(e.target.files?.[0] ?? null);
                    setStage({ kind: "idle" });
                  }}
                  className="mt-2 block w-full text-sm text-muted file:mr-3 file:rounded-full file:border file:border-line-strong file:bg-surface-raised file:px-4 file:py-2 file:text-sm file:font-medium file:text-fg hover:file:bg-line"
                />
              </label>
            </>
          )}

          <div className="flex flex-col gap-2">
            <span className={label}>Accuracy</span>
            <Segmented
              label="Accuracy"
              value={model}
              onChange={(value) => !running && setModel(value)}
              options={[
                { value: "full", label: "Standard" },
                { value: "heavy", label: "High (slower)" },
              ]}
              className="max-w-sm"
            />
          </div>

          {source === "film" && (
            <p className="text-sm text-fg-3">
              The camera checks your spot live and tells you what to fix: distance, angle, phone height and light.
              When it&apos;s good, it counts down and records. Prop the phone up first.
            </p>
          )}
          {!body?.heightCm && (
            <p className="text-sm text-muted">
              Add your height in <Link href="/settings" className="text-accent-bright underline">Settings</Link> to see
              distances in cm and speeds in m/s.
            </p>
          )}

          <div className="flex gap-3">
            {source === "film" ? (
              <Button
                pill
                disabled={running}
                onClick={async () => {
                  await askForTilt();
                  setStage({ kind: "idle" });
                  setFilming(true);
                }}
              >
                Open camera
              </Button>
            ) : (
              <Button onClick={() => run()} disabled={!file} pill>
                Analyse
              </Button>
            )}
          </div>
        </Card>
      ) : stage.kind === "running" ? (
        <Card className="flex max-w-3xl flex-col gap-3" aria-live="polite">
          <div className="flex items-start gap-3">
            <Spinner size={20} className="mt-0.5 text-accent-bright" />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[15px] font-semibold">
                {stage.total ? "Analysing your set" : "Loading the pose model"}
              </span>
              <span className="truncate text-[13px] text-muted">
                {file?.name ?? "Recorded clip"} · {profile.name} · {modelName}
              </span>
            </div>
            <Button variant="secondary" size="sm" pill onClick={() => abortRef.current?.abort()}>
              Cancel
            </Button>
          </div>
          <div
            role="progressbar"
            aria-label="Analysis progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={stage.total ? Math.round((stage.done / stage.total) * 100) : 0}
            className="h-2 overflow-hidden rounded-full bg-surface-raised"
          >
            <div
              className="h-full bg-accent transition-[width]"
              style={{ width: `${stage.total ? (stage.done / stage.total) * 100 : 2}%` }}
            />
          </div>
          <p className="flex justify-between gap-3 text-sm text-muted">
            <span>
              {stage.total ? `${Math.round((stage.done / stage.total) * 100)}% · frame ${stage.done} of ${stage.total}` : "Starting…"}
            </span>
            {stage.secondsLeft !== null && <span>about {formatSeconds(stage.secondsLeft)} left</span>}
          </p>
          <p className="text-xs text-muted">Keep this tab open: the analysis runs on this device.</p>
        </Card>
      ) : (
        <Card className="flex flex-wrap items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-bright">
            <CheckIcon size={18} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-[15px] font-semibold">Analysis complete</span>
            <span className="truncate text-[13px] text-muted">
              {file?.name ?? "Recorded clip"} · {liftName} · {modelName}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {model === "full" && file && (
              <Button
                variant="secondary"
                size="sm"
                pill
                onClick={() => {
                  setModel("heavy");
                  void run(file, "heavy");
                }}
              >
                Re-run at high accuracy
              </Button>
            )}
            <Button size="sm" pill onClick={startNewCheck}>
              <PlusIcon size={16} /> New check
            </Button>
          </div>
        </Card>
      )}

      {stage.kind === "error" && (
        <p className="rounded-field border border-pink/40 bg-pink-soft p-3 text-sm text-pink">{stage.message}</p>
      )}

      {track && videoUrl && (
        <section className="flex flex-col gap-4">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start">
            <div className="flex flex-col gap-2">
              <OverlayPlayer
                src={videoUrl}
                frames={smoothed}
                phases={analysis?.series.phase}
                markers={layers.angles ? markers : undefined}
                bar={layers.bar ? bar : null}
                seek={seek}
                ideal={layers.ideal ? ideal : null}
                showSkeleton={layers.skeleton}
                onTime={setTime}
                onPick={
                  pickingLifter
                    ? (pick) => {
                        setTap(pick);
                        setPickingLifter(false);
                      }
                    : barStage.kind === "picking"
                      ? (pick) => void trackBar(pick)
                      : undefined
                }
              />
              <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                <legend className="sr-only">Show on the video</legend>
                <span className="text-xs font-semibold tracking-[0.8px] text-muted uppercase">Show</span>
                {LAYERS.filter((l) => l.id !== "bar" || bar).map((l) => (
                  <label key={l.id} className="flex cursor-pointer items-center gap-2 text-fg-2">
                    <input
                      type="checkbox"
                      checked={layers[l.id]}
                      onChange={(e) => setLayers((prev) => ({ ...prev, [l.id]: e.target.checked }))}
                      className="size-4 accent-[#2dd4bf]"
                    />
                    <span aria-hidden="true" className={l.swatch} />
                    {l.label}
                  </label>
                ))}
              </fieldset>
              {picking ? (
                <p className="text-sm text-amber">
                  {pickingLifter
                    ? "Pause on a frame and tap the lifter."
                    : "Pause on a frame where the bar is clear and tap the centre of the plate."}{" "}
                  <button
                    type="button"
                    className="text-muted underline"
                    onClick={() => {
                      setPickingLifter(false);
                      setBarStage({ kind: "none" });
                    }}
                  >
                    Cancel
                  </button>
                </p>
              ) : (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  {crowded && (
                    <button type="button" onClick={() => setPickingLifter(true)} className="text-accent-bright underline">
                      Tracking the wrong person? Tap the lifter
                    </button>
                  )}
                  {lift?.usesBar && !barBusy && (
                    <button
                      type="button"
                      onClick={() => setBarStage({ kind: "picking" })}
                      className="text-accent-bright underline"
                    >
                      {bar ? "Re-track the bar" : "Using a barbell? Tap the plate to track the bar"}
                    </button>
                  )}
                  {bar && !barBusy && (
                    <button type="button" onClick={() => setBar(null)} className="text-muted underline">
                      Stop tracking the bar
                    </button>
                  )}
                </div>
              )}
              {barStage.kind === "tracking" && (
                <p className="text-sm text-muted" aria-live="polite">
                  Following the bar… frame {barStage.done} of {barStage.total}{" "}
                  <button type="button" className="underline" onClick={() => abortRef.current?.abort()}>
                    Cancel
                  </button>
                </p>
              )}
              {barStage.kind === "error" && <p className="text-sm text-pink">{barStage.message}</p>}
            </div>

            {analysis && lift ? (
              <FormPanel
                analysis={analysis}
                lift={lift}
                time={time}
                onSeek={onSeek}
                selected={selectedRep}
                onSelectRep={setSelectedRep}
              />
            ) : (
              <Card className="text-sm text-fg-3">
                Scoring for {liftName === "Other" ? "this exercise" : liftName.toLowerCase()} isn&apos;t built yet: squat
                and overhead press are scored so far. The skeleton shows what the tracker saw.
              </Card>
            )}
          </div>

          {report && (
            <RepReport
              data={report}
              onSeek={onSeek}
              selected={selectedRep}
              onSelect={setSelectedRep}
              ideal={idealSummary}
              idealShown={layers.ideal}
              onShowIdeal={() => setLayers((prev) => ({ ...prev, ideal: true }))}
            />
          )}

          {camera && <CameraPlacement review={camera} />}

          {analysis && user && (
            <Card className="flex flex-wrap items-center gap-3">
              <Button
                pill
                onClick={handleSave}
                disabled={save.kind === "saving" || (save.kind === "saved" && !stale)}
              >
                {save.kind === "saving"
                  ? "Saving…"
                  : save.kind === "saved"
                    ? stale
                      ? "Update saved check"
                      : "Saved"
                    : linkedExercise
                      ? `Save to this ${linkedExercise.name.toLowerCase()} set`
                      : "Save result"}
              </Button>
              {save.kind === "saved" && (
                <Link href={`/form-check/${save.id}`} className="text-sm text-accent-bright underline">
                  View saved check
                </Link>
              )}
              {save.kind === "saved" && backHref && (
                <Link href={backHref} className="text-sm text-accent-bright underline">
                  Back to workout
                </Link>
              )}
              {save.kind === "error" && <span className="text-sm text-pink">Couldn&apos;t save: {save.message}</span>}
              <span className="w-full text-xs text-muted">Only the numbers are saved, never the video.</span>
            </Card>
          )}

          <span className={label}>Tracking</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:gap-3">
            <Stat
              layout="label-first"
              label="Lifter tracked"
              value={Math.round(trackedShare * 100)}
              unit="%"
              tone={trackedShare >= 0.8 ? "accent" : "default"}
              hint="of frames"
            />
            <Stat layout="label-first" label="Frames" value={track.frames.length} hint={`at ${track.source.fps} fps`} />
            <Stat layout="label-first" label="Speed" value={track.msPerFrame} unit="ms" hint={`per frame, ${track.delegate}`} />
            <Stat
              layout="label-first"
              label="Timing"
              value={track.source.timing === "container" ? "Exact" : "Est."}
              hint={track.source.timing === "container" ? "from the file" : "file unreadable"}
            />
          </div>

          {trackedShare < 0.8 && (
            <p className="text-sm text-amber">
              The lifter was hard to follow in parts of this clip (faded skeleton). Filming side-on with the whole body
              in frame usually fixes this.
            </p>
          )}

          <button type="button" onClick={download} className="self-start text-sm text-muted underline">
            Download pose data (JSON)
          </button>
        </section>
      )}
    </div>
  );
}
