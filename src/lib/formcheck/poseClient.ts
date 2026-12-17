// Main-thread wrapper around the pose worker: load a model once, then send frames
// and await the poses found in each one. Browser-only (uses Worker and ImageBitmap).
import type { PoseModel, PosePoint, PoseWorkerRequest, PoseWorkerResponse } from "./poseMessages";

export interface PoseDetector {
  model: PoseModel;
  delegate: "GPU" | "CPU";
  loadMs: number;
  /** Finds up to 3 people in a frame. Timestamps must increase from call to call. */
  detect(frame: ImageBitmap, timestampMs: number): Promise<PosePoint[][]>;
  dispose(): void;
}

export function createPoseDetector(
  model: PoseModel = "full",
  delegate: "GPU" | "CPU" = "GPU",
): Promise<PoseDetector> {
  const worker = new Worker(new URL("../../workers/pose.worker.ts", import.meta.url), { type: "module" });
  const pending = new Map<number, { resolve: (p: PosePoint[][]) => void; reject: (e: Error) => void }>();
  let nextId = 0;

  const send = (message: PoseWorkerRequest, transfer: Transferable[] = []) => worker.postMessage(message, transfer);

  return new Promise((resolve, reject) => {
    worker.onerror = (event) => reject(new Error(event.message || "Pose worker failed to start"));
    worker.onmessage = (event: MessageEvent<PoseWorkerResponse>) => {
      const message = event.data;
      if (message.type === "ready") {
        resolve({
          model: message.model,
          delegate: message.delegate,
          loadMs: message.loadMs,
          detect(frame, timestampMs) {
            const id = nextId++;
            return new Promise((res, rej) => {
              pending.set(id, { resolve: res, reject: rej });
              send({ type: "detect", id, frame, timestampMs }, [frame]);
            });
          },
          dispose() {
            worker.terminate();
            for (const p of pending.values()) p.reject(new Error("Pose detector disposed"));
            pending.clear();
          },
        });
      } else if (message.type === "poses") {
        pending.get(message.id)?.resolve(message.poses);
        pending.delete(message.id);
      } else {
        const error = new Error(message.message);
        // An error before "ready" fails the load; after it, it fails every waiting frame.
        reject(error);
        for (const p of pending.values()) p.reject(error);
        pending.clear();
      }
    };
    send({ type: "init", model, delegate });
  });
}
