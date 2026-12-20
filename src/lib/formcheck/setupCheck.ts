// Live "is this a good spot to film?" check. Looks at the poses from the last second of camera
// preview and says what to fix: framing, distance, viewing angle, camera height, light, tilt.
// Pure logic, so the rules are unit-tested without a camera.
import type { PosePoint } from "./poseMessages";
import { bodyOf, overlap, type Pose } from "./subject";

export type CameraView = "side" | "front";

/** What a lift needs from the camera. */
export interface SetupProfile {
  id: string;
  name: string;
  view: CameraView;
  /** Extra room needed above the head, as a share of standing height (e.g. arms overhead). */
  headroom: number;
  /** One-line tip shown before filming. */
  tip: string;
}

export const SETUP_PROFILES: SetupProfile[] = [
  {
    id: "squat",
    name: "Squat",
    view: "side",
    headroom: 0.05,
    tip: "Side-on, phone at hip height, about 2–3 m away, whole body in frame.",
  },
  {
    id: "overhead-press",
    name: "Overhead press",
    view: "side",
    headroom: 0.3,
    tip: "Side-on, phone at chest height, with room above your head for the bar.",
  },
  {
    id: "push-up",
    name: "Push-up",
    view: "side",
    headroom: 0,
    tip: "Side-on, phone low (about 30–50 cm up), far enough back to fit head to feet.",
  },
  {
    id: "other",
    name: "Other",
    view: "side",
    headroom: 0.1,
    tip: "Whole body in frame, phone propped up and still.",
  },
];

export type SetupIssueId =
  | "no-person"
  | "crowded"
  | "dark"
  | "cut-top"
  | "cut-bottom"
  | "cut-side"
  | "too-far"
  | "too-close"
  | "not-side-on"
  | "not-facing"
  | "camera-low"
  | "camera-high"
  | "tilted"
  | "off-centre";

export interface SetupIssue {
  id: SetupIssueId;
  /** Short instruction, phrased as what to do. */
  message: string;
  /** "block": fix before filming. "warn": works, but results will be less accurate. */
  severity: "block" | "warn";
}

/** One preview frame: who the model saw, plus readings from the camera and the phone. */
export interface SetupFrame {
  t: number;
  poses: Pose[];
  /** Frame width / height. */
  aspect: number;
  /** Average brightness of the frame, 0–1. */
  brightness: number;
  /** How far the phone leans forward or back from upright, in degrees, if the phone reports it. */
  tilt?: number;
}

export interface SetupAssessment {
  /** Issues that persist over the recent frames, most important first. */
  issues: SetupIssue[];
  /** True once nothing blocking has shown up for `READY_AFTER` seconds. */
  ready: boolean;
  /** How long the spot has been good, in seconds (for a progress ring). */
  goodFor: number;
}

// MediaPipe landmark indices.
const NOSE = 0;
const L_EAR = 7;
const R_EAR = 8;
const L_SHOULDER = 11;
const R_SHOULDER = 12;
const L_HIP = 23;
const R_HIP = 24;
const FEET = [27, 28, 29, 30, 31, 32]; // ankles, heels, toes
const HANDS = [15, 16];

/** Points this close to the frame edge (or past it) count as cut off. */
const EDGE = 0.02;
const MIN_VISIBILITY = 0.5;
/** Seconds of history that decide which issues are shown. */
const WINDOW = 1;
/** Seconds without a blocking issue before the spot counts as good. */
export const READY_AFTER = 1.5;

const ORDER: SetupIssueId[] = [
  "no-person",
  "dark",
  "crowded",
  "cut-top",
  "cut-bottom",
  "too-far",
  "too-close",
  "cut-side",
  "not-side-on",
  "not-facing",
  "tilted",
  "camera-low",
  "camera-high",
  "off-centre",
];

const MESSAGES: Record<SetupIssueId, Omit<SetupIssue, "id">> = {
  "no-person": { message: "Step into the frame.", severity: "block" },
  dark: { message: "It's too dark. Find more light or face a light source.", severity: "block" },
  crowded: { message: "Someone else is close to you. Find a clearer spot.", severity: "warn" },
  "cut-top": { message: "Your head is cut off. Move the phone back or tilt it up.", severity: "block" },
  "cut-bottom": { message: "Your feet are cut off. Move the phone back or tilt it down.", severity: "block" },
  "cut-side": { message: "Part of you is off the side of the frame. Move to the centre.", severity: "block" },
  "too-far": { message: "You're too small in the frame. Move the phone closer.", severity: "block" },
  "too-close": { message: "You're too close. Move the phone back so you have room to move.", severity: "block" },
  "not-side-on": { message: "Turn side-on to the camera.", severity: "block" },
  "not-facing": { message: "Face the camera.", severity: "block" },
  tilted: { message: "Stand the phone upright: it's leaning.", severity: "warn" },
  "camera-low": { message: "Raise the phone closer to hip height.", severity: "warn" },
  "camera-high": { message: "Lower the phone closer to hip height.", severity: "warn" },
  "off-centre": { message: "Move closer to the centre of the frame.", severity: "warn" },
};

const visible = (p: PosePoint | undefined) => !!p && p.visibility >= MIN_VISIBILITY;
const inside = (p: PosePoint) => p.x > EDGE && p.x < 1 - EDGE && p.y > EDGE && p.y < 1 - EDGE;

/** The lifter in a preview frame: the most prominent person, and whether anyone else is close. */
function mainPerson(frame: SetupFrame) {
  const people = frame.poses
    .map((pose) => ({ pose, body: bodyOf(pose, frame.aspect) }))
    .filter((p): p is { pose: Pose; body: NonNullable<ReturnType<typeof bodyOf>> } => p.body !== null)
    .sort((a, b) => b.body.torso - a.body.torso);
  const [main] = people;
  if (!main) return null;
  // Someone else of a similar size near the lifter (not a duplicate detection of them).
  const crowded = people.some(
    (p) =>
      p !== main &&
      overlap(p.pose, main.pose) < 0.5 &&
      p.body.torso > 0.6 * main.body.torso &&
      Math.abs(p.body.x - main.body.x) * frame.aspect < 3 * main.body.torso,
  );
  return { ...main, crowded };
}

/** Issues visible in a single preview frame. */
export function frameIssues(frame: SetupFrame, profile: SetupProfile): SetupIssueId[] {
  if (frame.brightness < 0.12) return frame.poses.length ? ["dark"] : ["dark", "no-person"];
  const main = mainPerson(frame);
  if (!main) return ["no-person"];
  const { pose, body } = main;
  const issues: SetupIssueId[] = [];
  if (main.crowded) issues.push("crowded");

  // Framing. The model still guesses points that are out of frame, with low visibility or
  // coordinates past the edge, so either counts as cut off.
  const head = [pose[NOSE], pose[L_EAR], pose[R_EAR]];
  const feet = FEET.map((i) => pose[i]);
  const headCut = head.every((p) => !visible(p) || !inside(p)) || head.some((p) => visible(p) && p.y < EDGE);
  const feetCut = feet.every((p) => !visible(p) || !inside(p)) || feet.some((p) => visible(p) && p.y > 1 - EDGE);
  if (headCut) issues.push("cut-top");
  if (feetCut) issues.push("cut-bottom");
  const sideCut = [...head, ...feet, ...HANDS.map((i) => pose[i])].some(
    (p) => visible(p) && (p.x < EDGE || p.x > 1 - EDGE),
  );
  if (sideCut) issues.push("cut-side");

  // Size: standing height (head to feet) as a share of the frame, with room above the head.
  if (!headCut && !feetCut) {
    const top = Math.min(...head.filter(visible).map((p) => p.y));
    const bottom = Math.max(...feet.filter(visible).map((p) => p.y));
    // The crown is above the eyes and ears by roughly half the ear-to-shoulder distance.
    const shoulderY = (pose[L_SHOULDER].y + pose[R_SHOULDER].y) / 2;
    const crown = top - 0.5 * Math.max(0, shoulderY - top);
    const height = bottom - crown;
    if (height < 0.4) issues.push("too-far");
    else if (height * (1 + profile.headroom) > 0.9 || crown - height * profile.headroom < 0) issues.push("too-close");
  }

  // Viewing angle: from the side the shoulders line up (small width); facing, they're spread.
  const shoulderSpan = Math.abs(pose[L_SHOULDER].x - pose[R_SHOULDER].x) * frame.aspect;
  const hipSpan = Math.abs(pose[L_HIP].x - pose[R_HIP].x) * frame.aspect;
  const spread = Math.max(shoulderSpan, hipSpan) / body.torso;
  if (profile.view === "side" && spread > 0.5) issues.push("not-side-on");
  if (profile.view === "front" && spread < 0.6) issues.push("not-facing");

  // Camera height: with the phone upright, the horizon runs through the middle of the picture,
  // so hips at mid-height mean the camera is at hip height.
  const hipY = (pose[L_HIP].y + pose[R_HIP].y) / 2;
  if (frame.tilt !== undefined && Math.abs(frame.tilt) > 12) issues.push("tilted");
  else if (hipY < 0.38) issues.push("camera-low");
  else if (hipY > 0.68) issues.push("camera-high");

  if (body.x < 0.25 || body.x > 0.75) issues.push("off-centre");
  return issues;
}

/**
 * Summarises recent preview frames. An issue is shown if it appeared in at least half of the
 * last second's frames, so one bad detection doesn't make the advice flicker.
 */
export function assessSetup(history: { t: number; issues: SetupIssueId[] }[]): SetupAssessment {
  if (history.length === 0) return { issues: [issue("no-person")], ready: false, goodFor: 0 };
  const now = history[history.length - 1].t;
  const recent = history.filter((h) => now - h.t <= WINDOW);
  const counts = new Map<SetupIssueId, number>();
  for (const h of recent) for (const id of h.issues) counts.set(id, (counts.get(id) ?? 0) + 1);
  const issues = ORDER.filter((id) => (counts.get(id) ?? 0) * 2 >= recent.length).map(issue);

  // How long since the last frame with a blocking issue.
  let lastBad = -Infinity;
  for (const h of history) if (h.issues.some((id) => MESSAGES[id].severity === "block")) lastBad = h.t;
  const first = history[0].t;
  const goodFor = now - Math.max(lastBad, first);
  const blocking = issues.some((i) => i.severity === "block");
  return { issues, ready: !blocking && goodFor >= READY_AFTER, goodFor: blocking ? 0 : goodFor };
}

function issue(id: SetupIssueId): SetupIssue {
  return { id, ...MESSAGES[id] };
}
