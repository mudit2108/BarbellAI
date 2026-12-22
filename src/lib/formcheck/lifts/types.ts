// The shape every lift's rule set follows, so the page, overlay and saving code work for any lift.
import type { BodyMeasurements } from "../body";
import type { CheckLevel, LiftAnalysis, Phase } from "../scoring";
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
}
