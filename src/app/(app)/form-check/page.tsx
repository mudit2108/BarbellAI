"use client";

// Form check: film or upload a clip, follow the lifter, show the tracked skeleton and, for lifts
// that have scoring (squat so far), score each rep. A clip's pose data can be saved as JSON for tests.
import { useEffect, useMemo, useRef, useState } from "react";
import { CameraSetup } from "@/components/formcheck/CameraSetup";
import { LiftReport } from "@/components/formcheck/LiftReport";
import { PoseOverlayPlayer } from "@/components/formcheck/PoseOverlayPlayer";
import { Button, Card, PageHeader, Segmented, ShieldIcon, Stat } from "@/components/ui";
import { analyzeVideo, type PoseTrackFile } from "@/lib/formcheck/analyze";
import { analyzeSquat } from "@/lib/formcheck/lifts/squat";
import type { PoseModel } from "@/lib/formcheck/poseMessages";
import { SETUP_PROFILES } from "@/lib/formcheck/setupCheck";
import { smoothTrack } from "@/lib/formcheck/smoothing";
import { overlap, selectLifter, type SubjectOptions } from "@/lib/formcheck/subject";

type Stage =
  | { kind: "idle" }
  | { kind: "running"; done: number; total: number; startedAt: number; secondsLeft: number | null }
  | { kind: "done"; track: PoseTrackFile; exerciseId: string }
  | { kind: "error"; message: string };

type Source = "film" | "upload";

/** iOS only reports phone tilt after asking, and only from a tap. Other browsers just report it. */
async function askForTilt() {
  const request = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
  if (typeof request === "function") await request().catch(() => "denied");
}

const label = "text-[13px] font-semibold tracking-[0.8px] text-muted uppercase";

function formatSeconds(s: number) {
  return s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
}

export default function FormCheckPage() {
  const [file, setFile] = useState<File | null>(null);
  const [model, setModel] = useState<PoseModel>("full");
  const [stage, setStage] = useState<Stage>({ kind: "idle" });
  const [tap, setTap] = useState<SubjectOptions["tap"]>();
  const [picking, setPicking] = useState(false);
  const [source, setSource] = useState<Source>("film");
  const [exerciseId, setExerciseId] = useState("squat");
  const [filming, setFilming] = useState(false);
  const profile = SETUP_PROFILES.find((p) => p.id === exerciseId) ?? SETUP_PROFILES[0];
  const abortRef = useRef<AbortController | null>(null);
  const [seek, setSeek] = useState<{ t: number; key: number }>();

  const videoUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
  }, [videoUrl]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const track = stage.kind === "done" ? stage.track : null;
  const subject = useMemo(
    () => (track ? selectLifter(track.frames, { aspect: track.source.width / track.source.height, tap }) : []),
    [track, tap],
  );
  const smoothed = useMemo(() => smoothTrack(subject), [subject]);
  // The lift is the one picked when the clip was analysed, so changing the picker later doesn't mislabel it.
  const analysedAs = stage.kind === "done" ? stage.exerciseId : null;
  const liftName = SETUP_PROFILES.find((p) => p.id === analysedAs)?.name ?? "this exercise";
  const analysis = useMemo(
    () => (track && analysedAs === "squat" ? analyzeSquat(smoothed, track.source.width / track.source.height) : null),
    [track, analysedAs, smoothed],
  );
  const trackedShare = subject.length ? subject.filter((f) => f.status === "ok").length / subject.length : 0;
  // Someone else in frame: two detections that aren't just the same person found twice.
  const crowded = track
    ? track.frames.some((f) => f.poses.some((a, i) => f.poses.some((b, j) => j > i && overlap(a, b) < 0.2)))
    : false;

  const run = async (clip: File | null = file) => {
    if (!clip) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setTap(undefined);
    setStage({ kind: "running", done: 0, total: 0, startedAt: performance.now(), secondsLeft: null });
    try {
      const result = await analyzeVideo(clip, {
        model,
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

  const download = () => {
    if (!track) return;
    const blob = new Blob([JSON.stringify(track)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${track.source.name.replace(/\.[^.]+$/, "")}.pose.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const running = stage.kind === "running";

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <PageHeader
        title="Form check"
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
      ) : (
        <Card className="flex flex-col gap-4">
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
            <Segmented
              label="Exercise"
              variant="chips"
              value={exerciseId}
              onChange={setExerciseId}
              options={SETUP_PROFILES.map((p) => ({ value: p.id, label: p.name }))}
            />
            <p className="text-sm text-muted">{profile.tip}</p>
          </div>

          {source === "upload" && (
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
              <Button onClick={() => run()} disabled={!file || running} pill>
                {stage.kind === "done" ? "Analyse again" : "Analyse"}
              </Button>
            )}
            {running && (
              <Button variant="secondary" pill onClick={() => abortRef.current?.abort()}>
                Cancel
              </Button>
            )}
          </div>
        </Card>
      )}

      {stage.kind === "running" && (
        <section className="space-y-2" aria-live="polite">
          <div className="h-2 overflow-hidden rounded-full bg-surface-raised">
            <div
              className="h-full bg-accent transition-[width]"
              style={{ width: `${stage.total ? (stage.done / stage.total) * 100 : 2}%` }}
            />
          </div>
          <p className="text-sm text-muted">
            {stage.total ? `Frame ${stage.done} of ${stage.total}` : "Loading the pose model…"}
            {stage.secondsLeft !== null && ` · about ${formatSeconds(stage.secondsLeft)} left`}
          </p>
        </section>
      )}

      {stage.kind === "error" && (
        <p className="rounded-field border border-pink/40 bg-pink-soft p-3 text-sm text-pink">
          {stage.message}
        </p>
      )}

      {track && videoUrl && (
        <section className="flex flex-col gap-3">
          <PoseOverlayPlayer
            src={videoUrl}
            frames={smoothed}
            seek={seek}
            onPick={
              picking
                ? (pick) => {
                    setTap(pick);
                    setPicking(false);
                  }
                : undefined
            }
          />

          {picking ? (
            <p className="text-sm text-amber">Pause on a frame and tap the lifter.</p>
          ) : (
            crowded && (
              <button type="button" onClick={() => setPicking(true)} className="self-start text-sm text-accent-bright underline">
                Tracking the wrong person? Tap the lifter
              </button>
            )
          )}

          {analysis ? (
            <LiftReport analysis={analysis} onSeek={(t) => setSeek((s) => ({ t, key: (s?.key ?? 0) + 1 }))} />
          ) : (
            <p className="text-sm text-fg-3">
              Scoring for {liftName === "Other" ? "this exercise" : liftName.toLowerCase()} isn&apos;t built yet:
              squat is the first lift that gets scored. The skeleton above shows what the tracker saw.
            </p>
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
              The lifter was hard to follow in parts of this clip (faded skeleton). Filming side-on with
              the whole body in frame usually fixes this.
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
