"use client";

// Plays the clip with the lifter's skeleton drawn on top, redrawn on every video frame.
import { useEffect, useRef } from "react";
import type { SmoothedFrame } from "@/lib/formcheck/smoothing";
import { AMBER, drawSkeleton, fitPicture, TEAL } from "./skeleton";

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
  /** When set, clicks on the video report a 0–1 position and the current time (for "tap the lifter"). */
  onPick?: (pick: { t: number; x: number; y: number }) => void;
  /** Jumps to this time and pauses. `key` changes on every request, so the same time can be asked twice. */
  seek?: { t: number; key: number };
}

export function PoseOverlayPlayer({ src, frames, onPick, seek }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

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

      // The video is letterboxed inside its box (object-contain): map 0–1 coords to the shown picture.
      const frame = frames[frameAt(frames, mediaTime)];
      drawSkeleton(ctx, frame.points, fitPicture(video.videoWidth, video.videoHeight, w, h), {
        color: frame.filled ? AMBER : TEAL,
        alpha: frame.filled ? 0.45 : 1,
      });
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
  }, [frames]);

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
