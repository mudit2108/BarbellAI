/// <reference lib="webworker" />
// Runs MediaPipe Pose Landmarker off the main thread so the page stays responsive
// while a clip is analysed. The main thread talks to it through src/lib/formcheck/poseClient.ts.
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import type { PoseWorkerRequest, PoseWorkerResponse } from "@/lib/formcheck/poseMessages";

declare const self: DedicatedWorkerGlobalScope;

let landmarker: PoseLandmarker | null = null;

function reply(message: PoseWorkerResponse) {
  self.postMessage(message);
}

async function init(model: "full" | "heavy", preferred: "GPU" | "CPU" = "GPU") {
  const started = performance.now();
  const files = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
  const options = (delegate: "GPU" | "CPU") => ({
    baseOptions: { modelAssetPath: `/mediapipe/models/pose_landmarker_${model}.task`, delegate },
    runningMode: "VIDEO" as const,
    // Up to 3 people, so the lifter can be picked out when others are in frame.
    numPoses: 3,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });

  let delegate = preferred;
  try {
    landmarker = await PoseLandmarker.createFromOptions(files, options(preferred));
  } catch {
    if (preferred === "CPU") throw new Error("Pose model failed to load on CPU");
    // No usable WebGL in this worker (common on older phones and headless browsers).
    delegate = "CPU";
    landmarker = await PoseLandmarker.createFromOptions(files, options("CPU"));
  }
  reply({ type: "ready", model, delegate, loadMs: Math.round(performance.now() - started) });
}

function detect(id: number, frame: ImageBitmap, timestampMs: number) {
  if (!landmarker) throw new Error("Pose model not loaded yet");
  const result = landmarker.detectForVideo(frame, timestampMs);
  frame.close();
  reply({
    type: "poses",
    id,
    timestampMs,
    poses: result.landmarks.map((points) =>
      points.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility ?? 0 })),
    ),
  });
}

self.onmessage = async (event: MessageEvent<PoseWorkerRequest>) => {
  const message = event.data;
  try {
    if (message.type === "init") await init(message.model, message.delegate);
    else if (message.type === "detect") detect(message.id, message.frame, message.timestampMs);
  } catch (error) {
    reply({ type: "error", message: error instanceof Error ? error.message : String(error) });
  }
};
