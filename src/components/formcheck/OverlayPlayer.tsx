"use client";

// Plays the clip with the lifter's skeleton, colour-coded joint angles and the fading bar path
// drawn on top, redrawn on every video frame.
import { useEffect, useRef } from "react";
import type { AngleMarker, BarPath, IdealPose } from "@/lib/formcheck/lifts/types";
import type { Phase } from "@/lib/formcheck/scoring";
import type { SmoothedFrame } from "@/lib/formcheck/smoothing";
import { AMBER, drawAngle, drawBarPath, drawIdeal, drawSkeleton, fitPicture, levelColor, TEAL } from "./skeleton";

/** The ideal outline shows within this many seconds of its moment. */
const IDEAL_WINDOW = 0.35;

/** How much of the bar path stays on screen, in seconds. */
const TRAIL = 2;

/** Index of the last frame at or before time t (binary search; frames are sorted by time). */
function frameAt(frames: SmoothedFrame[], t: number) {
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (frames[mid].t <= t + 0.002) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

interface Props {
  src: string;
  frames: SmoothedFrame[];
  /** Each frame's rep phase (same length as frames), so markers are graded at the right moment. */
  phases?: Phase[];
  /** Angles to draw at joints. */
  markers?: AngleMarker[];
  /** Tracked bar point per frame (same length as frames). */
  bar?: BarPath | null;
  /** Called with the playing time, about 15 times a second, for panels that follow the video. */
  onTime?: (t: number) => void;
  /** When set, clicks on the video report a 0–1 position and the current time (for "tap the lifter"). */
  onPick?: (pick: { t: number; x: number; y: number }) => void;
  /** Jumps to this time and pauses. `key` changes on every request, so the same time can be asked twice. */
  seek?: { t: number; key: number };
  /** The selected rep's ideal position, drawn as a dashed outline around its moment. */
  ideal?: IdealPose | null;
  /** Draw the lifter's skeleton (default true). Angles, ideal and bar are hidden by leaving their props out. */
  showSkeleton?: boolean;
}

export function OverlayPlayer({ src, frames, phases, markers, bar, onTime, onPick, seek, ideal, showSkeleton = true }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // The latest callback, without restarting the draw loop when the parent re-renders.
  const onTimeRef = useRef(onTime);
  useEffect(() => {
    onTimeRef.current = onTime;
  }, [onTime]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !seek) return;
    video.pause();
    video.currentTime = seek.t;
    video.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [seek]);

  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let handle = 0;
    let stopped = false;
    let lastReport = -Infinity;

    const draw = (mediaTime: number) => {
      const w = video.clientWidth;
      const h = video.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (frames.length === 0 || !video.videoWidth) return;

      const now = performance.now();
      if (now - lastReport > 66) {
        lastReport = now;
        onTimeRef.current?.(mediaTime);
      }

      // The video is letterboxed inside its box (object-contain): map 0–1 coords to the shown picture.
      const box = fitPicture(video.videoWidth, video.videoHeight, w, h);
      const i = frameAt(frames, mediaTime);
      const frame = frames[i];
      // Under the lifter's skeleton, so their own lines stay on top.
      if (ideal && Math.abs(mediaTime - ideal.t) <= IDEAL_WINDOW) drawIdeal(ctx, ideal, box);
      if (showSkeleton) drawSkeleton(ctx, frame.points, box, {
        color: frame.filled ? AMBER : TEAL,
        alpha: frame.filled ? 0.45 : 1,
      });
      if (!frame.filled) {
        for (const m of markers ?? []) {
          const [a, b, c] = m.points.map((k) => frame.points[k]);
          if (!a || !b || !c) continue;
          // Grade in true proportions (x scaled by the picture's aspect), the same way the analysis does.
          const aspect = video.videoWidth / video.videoHeight;
          const v1 = { x: (a.x - b.x) * aspect, y: a.y - b.y };
          const v2 = { x: (c.x - b.x) * aspect, y: c.y - b.y };
          const deg = (Math.acos(Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / (Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y))))) * 180) / Math.PI;
          drawAngle(ctx, a, b, c, box, levelColor(phases && m.grade?.(deg, phases[i])));
        }
      }
      if (bar && bar.length === frames.length) {
        let from = i;
        while (from > 0 && frames[from - 1].t > frame.t - TRAIL) from--;
        drawBarPath(ctx, bar.slice(from, i + 1), box);
      }
    };

    // requestVideoFrameCallback gives the exact time of the frame on screen; fall back to animation frames.
    const hasRvfc = "requestVideoFrameCallback" in HTMLVideoElement.prototype;
    const loop = () => {
      if (stopped) return;
      if (hasRvfc) {
        handle = video.requestVideoFrameCallback((_, meta) => {
          draw(meta.mediaTime);
          loop();
        });
      } else {
        handle = requestAnimationFrame(() => {
          draw(video.currentTime);
          loop();
        });
      }
    };
    loop();
    // Redraw when paused/seeked or resized, where no new frame is presented.
    const redraw = () => draw(video.currentTime);
    video.addEventListener("seeked", redraw);
    video.addEventListener("loadeddata", redraw);
    const resize = new ResizeObserver(redraw);
    resize.observe(video);
    redraw();

    return () => {
      stopped = true;
      if (hasRvfc) video.cancelVideoFrameCallback(handle);
      else cancelAnimationFrame(handle);
      video.removeEventListener("seeked", redraw);
      video.removeEventListener("loadeddata", redraw);
      resize.disconnect();
    };
  }, [frames, phases, markers, bar, ideal, showSkeleton]);

  const handleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const video = videoRef.current;
    if (!onPick || !video || !video.videoWidth) return;
    const rect = video.getBoundingClientRect();
    const scale = Math.min(rect.width / video.videoWidth, rect.height / video.videoHeight);
    const pw = video.videoWidth * scale;
    const ph = video.videoHeight * scale;
    const x = (event.clientX - rect.left - (rect.width - pw) / 2) / pw;
    const y = (event.clientY - rect.top - (rect.height - ph) / 2) / ph;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    onPick({ t: video.currentTime, x, y });
  };

  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-black ${onPick ? "cursor-crosshair" : ""}`}
      onClickCapture={onPick ? handleClick : undefined}
    >
      <video
        ref={videoRef}
        src={src}
        controls={!onPick}
        playsInline
        muted
        className="block max-h-[70vh] w-full object-contain"
      />
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
    </div>
  );
}
