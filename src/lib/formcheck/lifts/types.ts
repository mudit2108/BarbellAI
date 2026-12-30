// The shape every lift's rule set follows, so the page, overlay and saving code work for any lift.
import type { BodyMeasurements } from "../body";
import type { CheckLevel, LiftAnalysis, Phase, RepResult } from "../scoring";
import type { SmoothedFrame } from "../smoothing";

/** A tracked point on the bar for each frame (0–1 picture coordinates), null where it was lost. */
export type BarPath = ({ x: number; y: number } | null)[];

export interface LiftOptions {
  /** The user's height and segment lengths, for cm and m/s. Without them, units are relative. */
  body?: BodyMeasurements;
  /** Bar path from a point tapped on the plate, one entry per frame. Optional. */
  bar?: BarPath;
}

/** An angle drawn on the overlay at joint `points[1]`, coloured by how it grades. */
export interface AngleMarker {
  /** MediaPipe indices a–b–c; the angle is at b. */
  points: [number, number, number];
  /** How the angle grades in this phase (drawn in that colour); undefined draws it neutral. */
  grade?: (degrees: number, phase: Phase) => CheckLevel | undefined;
}

/**
 * Where the lifter should have been at a rep's key moment (bottom of a squat, lockout of a
 * press), built from their own limb lengths with the feet left where they were.
 */
export interface IdealPose {
  /** Time of the frame it's fitted to. */
  t: number;
  /** What the moment is called ("bottom", "lockout"). */
  moment: string;
  /** Ideal points in 0–1 picture coordinates, by MediaPipe index. */
  points: Record<number, { x: number; y: number }>;
  /** Lines to draw between those points. */
  bones: [number, number][];
  /** Head point (drawn as a circle), if known. */
  head?: { x: number; y: number };
  /** What would change, as instructions ("Sit 6 cm deeper"). Empty when the rep already matches. */
  changes: string[];
  /** Arrows from where a joint was to where it should be, with a short label ("11 cm"). */
  moves: { from: { x: number; y: number }; to: { x: number; y: number }; label: string }[];
}

export interface LiftDefinition {
  id: string;
  name: string;
  view: "side" | "front";
  /** Whether tapping a point on the bar helps this lift (barbell lifts). */
  usesBar: boolean;
  /** What each phase is called for this lift ("Lowering", "Lockout"…). */
  phaseLabels: Record<Phase, string>;
  analyze(frames: SmoothedFrame[], aspect: number, options?: LiftOptions): LiftAnalysis;
  /** Angles to draw on the overlay, for the side facing the camera. */
  markers(side: "left" | "right"): AngleMarker[];
  /** The ideal position for one rep, drawn over the video when the rep is selected. */
  ideal?(frames: SmoothedFrame[], aspect: number, rep: RepResult, options?: LiftOptions): IdealPose | null;
}

/** Index of the frame nearest time t. */
export function frameNearest(frames: { t: number }[], t: number) {
  let best = 0;
  for (let i = 1; i < frames.length; i++) if (Math.abs(frames[i].t - t) < Math.abs(frames[best].t - t)) best = i;
  return best;
}

/** Rotates vector v (true proportions, y down) by `deg` towards the facing direction. */
export function rotateTowards(v: { x: number; y: number }, deg: number, facing: number) {
  const len = Math.hypot(v.x, v.y);
  const from = Math.atan2(v.x * facing, -v.y);
  const to = from + (deg * Math.PI) / 180;
  return { x: len * Math.sin(to) * facing, y: -len * Math.cos(to) };
}
