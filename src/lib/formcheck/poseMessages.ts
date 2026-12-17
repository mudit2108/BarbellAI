// Messages between the page and src/workers/pose.worker.ts.

export type PoseModel = "full" | "heavy";

/** One of MediaPipe's 33 body points. x and y are 0–1 across the frame; z is relative depth. */
export interface PosePoint {
  x: number;
  y: number;
  z: number;
  visibility: number;
}

export type PoseWorkerRequest =
  | { type: "init"; model: PoseModel; delegate?: "GPU" | "CPU" }
  | { type: "detect"; id: number; frame: ImageBitmap; timestampMs: number };

export type PoseWorkerResponse =
  | { type: "ready"; model: PoseModel; delegate: "GPU" | "CPU"; loadMs: number }
  | { type: "poses"; id: number; timestampMs: number; poses: PosePoint[][] }
  | { type: "error"; message: string };
