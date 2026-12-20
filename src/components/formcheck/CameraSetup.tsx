"use client";

// Live filming check: shows the camera, runs the pose model on the preview a few times a second,
// and shows on screen (and, if switched on, says) how to fix the spot until it's good. Then records
// the set and hands the clip back for analysis. Nothing leaves the device.
import clsx from "clsx";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { createPoseDetector, type PoseDetector } from "@/lib/formcheck/poseClient";
import {
  assessSetup,
  frameIssues,
  READY_AFTER,
  type SetupAssessment,
  type SetupIssueId,
  type SetupProfile,
} from "@/lib/formcheck/setupCheck";
import { bodyOf, type Pose } from "@/lib/formcheck/subject";
import { AMBER, drawSkeleton, fitPicture, TEAL } from "./skeleton";

type Facing = "user" | "environment";
type Phase = "starting" | "checking" | "countdown" | "recording" | "error";

/** Preview frames sent to the pose model are downscaled: 256 px is what the model uses anyway. */
const DETECT_WIDTH = 480;
/** Aim for this many checks per second (fewer on slow phones: one frame at a time). */
const CHECKS_PER_SECOND = 8;
const COUNTDOWN = 5;
const MAX_RECORDING = 90;

interface Props {
  profile: SetupProfile;
  onRecorded: (file: File) => void;
  onCancel: () => void;
}

/** Picks a recording format the browser supports, preferring MP4 (exact frame times later). */
function recorderType() {
  const types = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
  return types.find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) ?? "";
}

/** Reads a tip out loud (only when the user has switched spoken tips on). */
function say(text: string, enabled: boolean) {
  if (!enabled || typeof speechSynthesis === "undefined") return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1.05;
  speechSynthesis.speak(utterance);
}

/** Average brightness (0–1) from a tiny copy of the frame. */
function brightnessOf(video: HTMLVideoElement, canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return 0.5;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  return sum / (data.length / 4) / 255;
}

export function CameraSetup({ profile, onRecorded, onCancel }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const tiltRef = useRef<number | undefined>(undefined);
  const historyRef = useRef<{ t: number; issues: SetupIssueId[] }[]>([]);
  const lastSpokenRef = useRef<{ text: string; at: number }>({ text: "", at: 0 });

  const [facing, setFacing] = useState<Facing>("environment");
  const [phase, setPhase] = useState<Phase>("starting");
  const [error, setError] = useState("");
  const [assessment, setAssessment] = useState<SetupAssessment | null>(null);
  const [autoStart, setAutoStart] = useState(true);
  // Spoken tips are opt-in: off unless the user switches them on.
  const [voice, setVoice] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  // Preview box matches the camera's shape, so what you see is exactly what's checked and recorded.
  const [videoAspect, setVideoAspect] = useState(9 / 16);

  // Keep the latest settings readable from the long-running loop without restarting it.
  const onRecordedRef = useRef(onRecorded);
  const voiceRef = useRef(voice);
  const autoStartRef = useRef(autoStart);
  const phaseRef = useRef(phase);
  useEffect(() => {
    onRecordedRef.current = onRecorded;
    voiceRef.current = voice;
    autoStartRef.current = autoStart;
    phaseRef.current = phase;
  }, [onRecorded, voice, autoStart, phase]);

  /** Speaks a tip, without repeating the same one too often or cutting off the previous one. */
  const speakOnce = useCallback((text: string, minGapS: number) => {
    const now = performance.now() / 1000;
    const last = lastSpokenRef.current;
    if (text === last.text && now - last.at < minGapS) return;
    if (now - last.at < 2.5) return;
    lastSpokenRef.current = { text, at: now };
    say(text, voiceRef.current);
  }, []);

  // Phone tilt (forward/back lean from upright). iOS asks for permission, granted on a tap earlier.
  useEffect(() => {
    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.beta === null) return;
      const portrait = window.innerHeight >= window.innerWidth;
      // Upright portrait: beta ≈ 90. Upright landscape: gamma ≈ ±90.
      tiltRef.current = portrait ? Math.abs(e.beta) - 90 : e.gamma === null ? undefined : Math.abs(e.gamma) - 90;
    };
    window.addEventListener("deviceorientation", onOrientation);
    return () => window.removeEventListener("deviceorientation", onOrientation);
  }, []);

  const stopRecording = useCallback(() => {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }, []);

  const startRecording = useCallback(() => {
    const stream = streamRef.current;
    if (!stream || phaseRef.current === "countdown" || phaseRef.current === "recording") return;
    setPhase("countdown");
    phaseRef.current = "countdown";
    let left = COUNTDOWN;
    setCountdown(left);
    say(`Recording in ${left}`, voiceRef.current);
    const timer = setInterval(() => {
      left -= 1;
      setCountdown(left);
      if (left > 0) {
        if (left <= 3) say(String(left), voiceRef.current);
        return;
      }
      clearInterval(timer);
      const type = recorderType();
      const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.onstop = () => {
        const mime = recorder.mimeType || type || "video/webm";
        const ext = mime.includes("mp4") ? "mp4" : "webm";
        const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
        onRecordedRef.current(new File(chunks, `${profile.id}-${stamp}.${ext}`, { type: mime }));
      };
      recorderRef.current = recorder;
      recorder.start(1000);
      say("Go", voiceRef.current);
      setPhase("recording");
      phaseRef.current = "recording";
      const started = performance.now();
      const tick = setInterval(() => {
        const s = (performance.now() - started) / 1000;
        setElapsed(s);
        if (recorder.state !== "recording") clearInterval(tick);
        else if (s >= MAX_RECORDING) recorder.stop();
      }, 250);
    }, 1000);
  }, [profile.id]);

  // Camera + live check loop. Restarts when switching cameras.
  useEffect(() => {
    let cancelled = false;
    let detector: PoseDetector | null = null;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const tiny = document.createElement("canvas");
    tiny.width = tiny.height = 24;
    historyRef.current = [];

    const draw = (pose: Pose | null, good: boolean) => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
      if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (pose) {
        drawSkeleton(ctx, pose, fitPicture(video.videoWidth, video.videoHeight, w, h), {
          color: good ? TEAL : AMBER,
        });
      }
    };

    (async () => {
      try {
        setPhase("starting");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
          audio: false,
        });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        video.srcObject = stream;
        await video.play();
        if (video.videoWidth) setVideoAspect(video.videoWidth / video.videoHeight);
        detector = await createPoseDetector("full");
        if (cancelled) return;
        setPhase("checking");

        let lastMs = 0;
        while (!cancelled) {
          const started = performance.now();
          if (phaseRef.current === "recording") {
            // No checks while recording: keep the phone's power for the video.
            draw(null, true);
            await new Promise((r) => setTimeout(r, 300));
            continue;
          }
          if (video.readyState >= 2 && video.videoWidth) {
            const scale = DETECT_WIDTH / video.videoWidth;
            const bitmap = await createImageBitmap(video, {
              resizeWidth: DETECT_WIDTH,
              resizeHeight: Math.round(video.videoHeight * scale),
            });
            const ms = Math.max(lastMs + 1, Math.round(started));
            lastMs = ms;
            const poses = await detector.detect(bitmap, ms);
            if (cancelled) break;
            const t = started / 1000;
            const issues = frameIssues(
              { t, poses, aspect: video.videoWidth / video.videoHeight, brightness: brightnessOf(video, tiny), tilt: tiltRef.current },
              profile,
            );
            const history = historyRef.current;
            history.push({ t, issues });
            while (history.length && t - history[0].t > 5) history.shift();
            const result = assessSetup(history);
            setAssessment(result);

            const main = poses
              .filter((p) => bodyOf(p))
              .sort((a, b) => bodyOf(b)!.torso - bodyOf(a)!.torso)[0];
            draw(main ?? null, result.ready);

            if (phaseRef.current === "checking") {
              if (result.ready) {
                if (autoStartRef.current) startRecording();
                else speakOnce("Good spot. Tap record when you're ready.", 30);
              } else if (result.issues[0]) {
                speakOnce(result.issues[0].message, 6);
              }
            }
          }
          const wait = 1000 / CHECKS_PER_SECOND - (performance.now() - started);
          if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        }
      } catch (e) {
        if (cancelled) return;
        const denied = e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError");
        setError(
          denied
            ? "Camera access was blocked. Allow the camera for this site in your browser settings, then try again."
            : e instanceof Error
              ? e.message
              : String(e),
        );
        setPhase("error");
      }
    })();

    return () => {
      cancelled = true;
      detector?.dispose();
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    };
  }, [facing, profile, speakOnce, startRecording]);

  const ready = assessment?.ready ?? false;
  const top = assessment?.issues[0];
  const progress = assessment ? Math.min(1, assessment.goodFor / READY_AFTER) : 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-card bg-black">
        <div
          className={clsx("relative mx-auto max-h-[72vh] max-w-full", facing === "user" && "-scale-x-100")}
          style={{ aspectRatio: videoAspect, height: videoAspect < 1 ? "72vh" : undefined, width: videoAspect < 1 ? undefined : "100%" }}
        >
          <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-contain" />
          <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
        </div>

        {/* Status banner */}
        <div className="absolute inset-x-0 top-0 p-3">
          {phase === "recording" ? (
            <div className="inline-flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5 text-sm font-semibold">
              <span className="size-2.5 animate-pulse rounded-full bg-pink" /> REC {Math.floor(elapsed)} s
            </div>
          ) : phase === "checking" && assessment ? (
            <div
              className={clsx(
                "rounded-field px-3.5 py-2.5 text-[15px] font-semibold shadow-lg",
                ready ? "bg-accent text-accent-ink" : top?.severity === "block" ? "bg-amber text-canvas" : "bg-black/75 text-fg",
              )}
              role="status"
              aria-live="polite"
            >
              {ready ? (autoStart ? "Good spot. Starting…" : "Good spot. Tap record when ready.") : (top?.message ?? "Looks good. Hold still…")}
            </div>
          ) : phase === "starting" ? (
            <div className="rounded-field bg-black/75 px-3.5 py-2.5 text-sm">Starting the camera…</div>
          ) : null}
        </div>

        {phase === "countdown" && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40">
            <span className="font-display text-[120px] leading-none font-bold text-accent">{countdown}</span>
          </div>
        )}

        {phase === "checking" && !ready && progress > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/40">
            <div className="h-full bg-accent transition-[width]" style={{ width: `${progress * 100}%` }} />
          </div>
        )}
      </div>

      {phase === "error" && (
        <p className="rounded-field border border-pink/40 bg-pink-soft p-3 text-sm text-pink">{error}</p>
      )}

      {/* Other things to fix, after the top one */}
      {phase === "checking" && assessment && assessment.issues.length > 1 && (
        <ul className="flex flex-col gap-1 text-sm text-muted">
          {assessment.issues.slice(1).map((issue) => (
            <li key={issue.id} className={issue.severity === "block" ? "text-amber" : undefined}>
              • {issue.message}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {phase === "recording" ? (
          <Button variant="danger" pill onClick={stopRecording}>
            Stop recording
          </Button>
        ) : (
          <Button pill onClick={startRecording} disabled={phase !== "checking"}>
            Record{ready ? "" : " anyway"}
          </Button>
        )}
        <Button
          variant="secondary"
          pill
          disabled={phase === "recording" || phase === "countdown"}
          onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}
        >
          {facing === "user" ? "Use back camera" : "Use front camera"}
        </Button>
        <Button variant="ghost" pill onClick={onCancel} disabled={phase === "recording"}>
          Cancel
        </Button>
      </div>

      <div className="flex flex-col gap-2 text-sm text-fg-2">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={voice}
            onChange={(e) => {
              setVoice(e.target.checked);
              if (!e.target.checked && typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
            }}
            className="size-4 accent-[#2dd4bf]"
          />
          Read tips out loud
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={autoStart} onChange={(e) => setAutoStart(e.target.checked)} className="size-4 accent-[#2dd4bf]" />
          Start recording by itself when the spot is good ({COUNTDOWN} s countdown)
        </label>
      </div>
    </div>
  );
}
