// Runs pose detection over a whole clip in the browser: step the video to each real
// frame time, hand the frame to the pose worker, collect everyone it finds.
// The result (PoseTrackFile) is plain JSON, so it can be saved and re-processed without the video.
import { readVideoTimingFromBlob } from "./frameTimes";
import { createPoseDetector } from "./poseClient";
import type { PoseModel } from "./poseMessages";
import type { RawFrame } from "./subject";

export interface PoseTrackFile {
  version: 1;
  source: {
    name: string;
    size: number;
    /** Displayed size, after the phone's rotation is applied. */
    width: number;
    height: number;
    duration: number;
    /** "container": exact times from the file. "estimated": the file couldn't be read, times assume a steady rate. */
    timing: "container" | "estimated";
    /** Frame rate of the file, before any thinning. */
    fps: number;
  };
  model: PoseModel;
  delegate: "GPU" | "CPU";
  /** Average time to analyse one frame, in ms. */
  msPerFrame: number;
  frames: RawFrame[];
}

export interface AnalyzeOptions {
  model?: PoseModel;
  /** Analyse at most this many frames per second (60 fps phone clips are thinned to 30 by default). */
  maxFps?: number;
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
}

/** Frames are downscaled before detection: the model works at 256 px, so more only costs time. */
const MAX_SIDE = 720;

function once(target: EventTarget, event: string, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      target.removeEventListener(event, onDone);
      target.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
    };
    const onDone = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("The video couldn't be decoded by this browser"));
    };
    const onAbort = () => {
      cleanup();
      reject(new DOMException("Analysis cancelled", "AbortError"));
    };
    target.addEventListener(event, onDone);
    target.addEventListener("error", onError);
    signal?.addEventListener("abort", onAbort);
  });
}

/** Keeps frames at least ~1/maxFps apart, using real times so uneven clips thin evenly. */
export function thinFrames(times: number[], maxFps: number): number[] {
  const minGap = 0.9 / maxFps;
  const kept: number[] = [];
  for (const t of times) if (kept.length === 0 || t - kept[kept.length - 1] >= minGap) kept.push(t);
  return kept;
}

export async function analyzeVideo(file: File, options: AnalyzeOptions = {}): Promise<PoseTrackFile> {
  const { model = "full", maxFps = 30, onProgress, signal } = options;

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  const url = URL.createObjectURL(file);
  video.src = url;

  const detectorPromise = createPoseDetector(model);
  try {
    await once(video, "loadeddata", signal);

    let timing: PoseTrackFile["source"]["timing"] = "container";
    let fileTimes: number[];
    let fps: number;
    try {
      const t = await readVideoTimingFromBlob(file);
      fileTimes = t.frameTimes;
      fps = t.averageFps;
    } catch {
      // Not an MP4/MOV we can read (e.g. WebM): assume a steady 30 fps over the video's length.
      timing = "estimated";
      fps = 30;
      fileTimes = Array.from({ length: Math.floor(video.duration * fps) }, (_, i) => i / fps);
    }
    const times = thinFrames(fileTimes, maxFps).filter((t) => t < video.duration);

    const detector = await detectorPromise;
    const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
    const frames: RawFrame[] = [];
    let lastMs = -1;
    const started = performance.now();

    for (let i = 0; i < times.length; i++) {
      if (signal?.aborted) throw new DOMException("Analysis cancelled", "AbortError");
      // Aim just after the frame's start so the browser shows exactly that frame.
      video.currentTime = Math.min(times[i] + 0.001, video.duration);
      await once(video, "seeked", signal);
      const bitmap = await createImageBitmap(video, {
        resizeWidth: Math.round(video.videoWidth * scale),
        resizeHeight: Math.round(video.videoHeight * scale),
        resizeQuality: "medium",
      });
      // The model needs strictly increasing timestamps in ms.
      const ms = Math.max(lastMs + 1, Math.round(times[i] * 1000));
      lastMs = ms;
      frames.push({ t: times[i], poses: await detector.detect(bitmap, ms) });
      onProgress?.(i + 1, times.length);
    }

    const result: PoseTrackFile = {
      version: 1,
      source: {
        name: file.name,
        size: file.size,
        width: video.videoWidth,
        height: video.videoHeight,
        duration: video.duration,
        timing,
        fps: Math.round(fps * 100) / 100,
      },
      model,
      delegate: detector.delegate,
      msPerFrame: Math.round((performance.now() - started) / Math.max(1, frames.length)),
      frames,
    };
    detector.dispose();
    return result;
  } catch (error) {
    detectorPromise.then((d) => d.dispose(), () => {});
    throw error;
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute("src");
    video.load();
  }
}
