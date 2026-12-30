// After a clip is analysed: how the camera was placed, and how to place it better next time.
// Uses the same rules as the live filming check (setupCheck), run over the whole clip, plus
// estimates of the camera's angle, distance and height for the diagram.
// Pure logic on plain data, so it is unit-tested and its result can be saved with the check.
import type { PosePoint } from "./poseMessages";
import { frameIssues, type SetupIssueId, type SetupProfile } from "./setupCheck";
import type { Pose } from "./subject";

export type CameraFixId =
  | "angle"
  | "too-far"
  | "too-close"
  | "cut-top"
  | "cut-bottom"
  | "cut-side"
  | "camera-low"
  | "camera-high"
  | "off-centre"
  | "crowded"
  | "shaky"
  | "portrait"
  | "frame-rate";

export interface CameraFix {
  id: CameraFixId;
  /** What to do next time, as an instruction. */
  title: string;
  /** Why, from what was seen in this clip. */
  detail: string;
  /** "major": hurt the scoring. "minor": worth fixing, but the numbers are still sound. */
  severity: "major" | "minor";
}

export interface CameraReview {
  verdict: "good" | "fair" | "poor";
  view: "side" | "front";
  orientation: "portrait" | "landscape";
  /** Degrees the camera was away from straight side-on (or straight front-on for front lifts). */
  angleOff: number | null;
  /** Standing lifter's height as a share of the frame height. */
  heightInFrame: number | null;
  /** The share the lifter should fill, leaving room for the lift. */
  targetHeightInFrame: number;
  /** Rough distance from camera to lifter in metres, assuming a phone's main (1×) camera. */
  distanceM: number | null;
  /** Rough distance that would make the lifter fill the target share. */
  idealDistanceM: number | null;
  /** True when distances use the lifter's saved height, false when they assume 1.7 m. */
  heightKnown: boolean;
  /** Lifter height used for the estimates, in metres. */
  heightM: number;
  /** 2·tan(half the vertical field of view) assumed for the picture. */
  verticalFov: number;
  /** Standing hip height in the picture, 0 = top, 1 = bottom. 0.5 means the camera was at hip height. */
  hipY: number | null;
  /** Sideways position of the lifter in the picture, 0–1. */
  centreX: number | null;
  fixes: CameraFix[];
}

export interface CameraReviewInput {
  /** All poses per frame (from the pose file), for framing and other people. */
  frames: { t: number; poses: Pose[] }[];
  /** The lifter's raw pose per frame (index-aligned with frames), null where not tracked. */
  lifter: (Pose | null)[];
  /** Rep phase per frame, if the lift was scored: standing-only checks use "top" frames. */
  phase?: string[];
  /** Rep windows (seconds), to check the camera stayed still while lifting. */
  reps?: { start: number; end: number }[];
  aspect: number;
  fps: number;
  profile: SetupProfile;
  heightCm?: number;
}

// MediaPipe landmark indices.
const NOSE = 0;
const L_EAR = 7;
const R_EAR = 8;
const L_SHOULDER = 11;
const R_SHOULDER = 12;
const L_HIP = 23;
const R_HIP = 24;
const L_HEEL = 29;
const R_HEEL = 30;
const FEET = [27, 28, 29, 30, 31, 32];

export const CAMERA_CONFIG = {
  /** Shoulder width / torso length when facing the camera straight on. */
  frontalSpread: 0.8,
  /** Angle off side-on that is fine, and the angle past which tracking suffers (spread 0.5 ≈ 39°). */
  angleGood: 20,
  angleBad: 38,
  /** Share of relevant frames an issue must show in to be reported. Cut-offs count sooner. */
  issueShare: 0.5,
  cutShare: 0.1,
  /** Lifter fills this share of frame height (before headroom). */
  targetFill: 0.72,
  /** 2·tan(half the vertical field of view) along a phone main camera's long side (~66°). */
  fovLong: 1.3,
  assumedHeightCm: 170,
  /** Feet moving more than this many torso lengths while lifting means the camera moved. */
  shake: 0.25,
  minFps: 25,
};

const visible = (p: PosePoint | undefined | null, min = 0.5) => !!p && p.visibility >= min;
const median = (xs: number[]) => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};
const r1 = (x: number) => Math.round(x * 10) / 10;
const finite = (x: number) => (Number.isFinite(x) ? x : null);

/** Standing height (crown to feet) as a share of the frame, or NaN if head or feet aren't seen. */
export function standingHeight(pose: Pose): number {
  const head = [pose[NOSE], pose[L_EAR], pose[R_EAR]].filter((p) => visible(p));
  const feet = FEET.map((i) => pose[i]).filter((p) => visible(p));
  if (!head.length || !feet.length) return NaN;
  const top = Math.min(...head.map((p) => p.y));
  const bottom = Math.max(...feet.map((p) => p.y));
  const shoulderY = (pose[L_SHOULDER].y + pose[R_SHOULDER].y) / 2;
  const crown = top - 0.5 * Math.max(0, shoulderY - top);
  return bottom - crown;
}

/** Degrees away from side-on, from how spread the shoulders and hips look against torso length. */
export function angleOffSide(pose: Pose, aspect: number): number {
  const parts = [pose[L_SHOULDER], pose[R_SHOULDER], pose[L_HIP], pose[R_HIP]];
  if (parts.some((p) => !visible(p, 0.3))) return NaN;
  const sx = (pose[L_SHOULDER].x + pose[R_SHOULDER].x) / 2;
  const sy = (pose[L_SHOULDER].y + pose[R_SHOULDER].y) / 2;
  const hx = (pose[L_HIP].x + pose[R_HIP].x) / 2;
  const hy = (pose[L_HIP].y + pose[R_HIP].y) / 2;
  const torso = Math.hypot((sx - hx) * aspect, sy - hy);
  if (!torso) return NaN;
  const spread = Math.max(
    Math.abs(pose[L_SHOULDER].x - pose[R_SHOULDER].x) * aspect,
    Math.abs(pose[L_HIP].x - pose[R_HIP].x) * aspect,
  ) / torso;
  return (Math.asin(Math.min(1, spread / CAMERA_CONFIG.frontalSpread)) * 180) / Math.PI;
}

/** 2·tan(half vertical FOV) for this picture shape, assuming the main camera and no zoom. */
function verticalFov(aspect: number) {
  return aspect < 1 ? CAMERA_CONFIG.fovLong : CAMERA_CONFIG.fovLong / aspect;
}

export function reviewCamera(input: CameraReviewInput): CameraReview {
  const { frames, lifter, phase, reps, aspect, fps, profile } = input;
  const C = CAMERA_CONFIG;
  const orientation = aspect < 1 ? "portrait" : "landscape";
  const heightKnown = !!input.heightCm;
  const heightM = (input.heightCm ?? C.assumedHeightCm) / 100;
  const targetHeightInFrame = C.targetFill / (1 + profile.headroom);

  // Standing frames: the "top" phase when the lift was scored, otherwise every tracked frame.
  const tracked = lifter.map((p, i) => ({ pose: p, i })).filter((x): x is { pose: Pose; i: number } => x.pose !== null);
  const usePhase = phase && phase.length === lifter.length && phase.some((p) => p === "top");
  const standing = usePhase ? tracked.filter(({ i }) => phase![i] === "top") : tracked;

  // The live check's rules on each frame, with the lifter first so it is judged (not a bystander).
  const counts = new Map<SetupIssueId, { all: number; standing: number }>();
  const standingSet = new Set(standing.map((s) => s.i));
  // Frames where head or feet were off the picture: their standing height would be wrong.
  const cut = new Set<number>();
  for (const { pose, i } of tracked) {
    const others = frames[i]?.poses.filter((p) => p !== pose) ?? [];
    const ids = frameIssues({ t: frames[i]?.t ?? 0, poses: [pose, ...others], aspect, brightness: 1 }, profile);
    if (ids.includes("cut-top") || ids.includes("cut-bottom")) cut.add(i);
    for (const id of ids) {
      const c = counts.get(id) ?? { all: 0, standing: 0 };
      c.all++;
      if (standingSet.has(i)) c.standing++;
      counts.set(id, c);
    }
  }
  const share = (id: SetupIssueId, of: "all" | "standing") => {
    const n = of === "all" ? tracked.length : standing.length;
    return n ? (counts.get(id)?.[of] ?? 0) / n : 0;
  };

  const angleOff = median(tracked.map(({ pose }) => angleOffSide(pose, aspect)));
  // Size only from standing frames with head and feet in the picture, and only if there are enough.
  const whole = standing.filter(({ i }) => !cut.has(i));
  const heightInFrame = whole.length >= Math.max(5, 0.3 * standing.length) ? median(whole.map(({ pose }) => standingHeight(pose))) : NaN;
  const hipY = median(standing.map(({ pose }) => (pose[L_HIP].y + pose[R_HIP].y) / 2));
  const centreX = median(tracked.map(({ pose }) => (pose[L_SHOULDER].x + pose[R_SHOULDER].x + pose[L_HIP].x + pose[R_HIP].x) / 4));
  const distanceM = Number.isFinite(heightInFrame) && heightInFrame > 0.05 ? heightM / (heightInFrame * verticalFov(aspect)) : NaN;
  const idealDistanceM = Number.isFinite(distanceM) ? (distanceM * heightInFrame) / targetHeightInFrame : NaN;

  const fixes: CameraFix[] = [];
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const add = (fix: CameraFix) => fixes.push(fix);

  // Angle.
  if (Number.isFinite(angleOff)) {
    if (profile.view === "side" && angleOff > C.angleGood) {
      add({
        id: "angle",
        title: "Turn so the phone sees you exactly side-on",
        detail: `The camera was about ${Math.round(angleOff)}° off side-on. From an angle, joint angles and depth read wrong; aim for the phone level with your hip, at 90° to the way you face.`,
        severity: angleOff > C.angleBad ? "major" : "minor",
      });
    } else if (profile.view === "front" && 90 - angleOff > C.angleGood) {
      add({
        id: "angle",
        title: "Face the phone straight on",
        detail: `The camera was about ${Math.round(90 - angleOff)}° off front-on.`,
        severity: 90 - angleOff > C.angleBad ? "major" : "minor",
      });
    }
  }

  // Framing: any cut-off during the lift matters, even briefly (it's usually the bottom of a rep).
  if (share("cut-top", "all") >= C.cutShare) {
    add({
      id: "cut-top",
      title: profile.headroom > 0.15 ? "Leave room above your head for the bar" : "Keep your head in frame",
      detail: `Your head or hands left the top of the frame in ${pct(share("cut-top", "all"))} of tracked frames. Move the phone back a step or tilt it up slightly.`,
      severity: share("cut-top", "all") >= 0.3 ? "major" : "minor",
    });
  }
  if (share("cut-bottom", "all") >= C.cutShare) {
    add({
      id: "cut-bottom",
      title: "Keep your feet in frame",
      detail: `Your feet were cut off in ${pct(share("cut-bottom", "all"))} of tracked frames, so heel lift and balance over the foot can't be judged. Move the phone back or lower it.`,
      severity: share("cut-bottom", "all") >= 0.3 ? "major" : "minor",
    });
  }
  if (share("cut-side", "all") >= C.cutShare) {
    add({
      id: "cut-side",
      title: "Stand in the middle of the frame",
      detail: `Part of you went off the side of the picture in ${pct(share("cut-side", "all"))} of tracked frames.`,
      severity: "minor",
    });
  }

  // Distance, from standing frames.
  const distanceText = (from: number, to: number) =>
    Number.isFinite(from) && Number.isFinite(to)
      ? ` You were roughly ${r1(from)} m away; about ${r1(to)} m would fill the frame better${heightKnown ? "" : " (assuming you're about 1.7 m tall)"}.`
      : "";
  if (!Number.isFinite(heightInFrame)) {
    // Head or feet were off the picture too often to judge distance: the cut-off advice covers it.
  } else if (share("too-far", "standing") >= C.issueShare) {
    const portraitHelps = orientation === "landscape";
    add({
      id: portraitHelps ? "portrait" : "too-far",
      title: portraitHelps ? "Film in portrait, or move the phone closer" : "Move the phone closer",
      detail: `Standing, you filled only ${pct(heightInFrame)} of the frame height, so small joints like ankles and wrists are hard to track.${distanceText(distanceM, idealDistanceM)}${portraitHelps ? " Holding the phone upright fits a standing lifter far better than landscape." : ""}`,
      severity: heightInFrame < 0.3 ? "major" : "minor",
    });
  } else if (share("too-close", "standing") >= C.issueShare) {
    add({
      id: "too-close",
      title: "Move the phone back",
      detail: `You filled ${pct(heightInFrame)} of the frame height standing, leaving little room to move.${distanceText(distanceM, idealDistanceM)}`,
      severity: "minor",
    });
  }

  // Camera height, from standing frames.
  if (share("camera-low", "standing") >= C.issueShare) {
    add({
      id: "camera-low",
      title: "Raise the phone to about hip height",
      detail: "The camera was low, looking up at you. That stretches the legs and makes depth look deeper than it is.",
      severity: "minor",
    });
  } else if (share("camera-high", "standing") >= C.issueShare) {
    add({
      id: "camera-high",
      title: "Lower the phone to about hip height",
      detail: "The camera was high, looking down at you. That shortens the legs and makes depth look shallower than it is.",
      severity: "minor",
    });
  }

  if (share("off-centre", "all") >= C.issueShare && !fixes.some((f) => f.id === "cut-side")) {
    add({
      id: "off-centre",
      title: "Centre yourself in the frame",
      detail: "You were near the edge of the picture, where phone lenses distort most.",
      severity: "minor",
    });
  }

  if (share("crowded", "all") >= 0.2) {
    add({
      id: "crowded",
      title: "Find a spot where nobody walks behind or in front of you",
      detail: `Someone else was close to you in ${pct(share("crowded", "all"))} of frames, which can make the tracker swap people.`,
      severity: "minor",
    });
  }

  // Shake: the feet stay planted in squats and presses, so if they drift in the picture the phone moved.
  if (reps?.length) {
    const inRep = (t: number) => reps.some((r) => t >= r.start && t <= r.end);
    const heels: { x: number; y: number; torso: number }[] = [];
    tracked.forEach(({ pose, i }) => {
      const t = frames[i]?.t ?? NaN;
      if (!inRep(t)) return;
      const heel = [pose[L_HEEL], pose[R_HEEL]].filter((p) => visible(p, 0.6));
      if (!heel.length) return;
      const sx = (pose[L_SHOULDER].x + pose[R_SHOULDER].x) / 2;
      const sy = (pose[L_SHOULDER].y + pose[R_SHOULDER].y) / 2;
      const hx = (pose[L_HIP].x + pose[R_HIP].x) / 2;
      const hy = (pose[L_HIP].y + pose[R_HIP].y) / 2;
      heels.push({
        x: heel.reduce((s, p) => s + p.x, 0) / heel.length,
        y: heel.reduce((s, p) => s + p.y, 0) / heel.length,
        torso: Math.hypot((sx - hx) * aspect, sy - hy),
      });
    });
    if (heels.length > 10) {
      const range = (xs: number[]) => {
        const s = [...xs].sort((a, b) => a - b);
        return s[Math.floor(s.length * 0.9)] - s[Math.floor(s.length * 0.1)];
      };
      const torso = median(heels.map((h) => h.torso));
      const drift = Math.hypot(range(heels.map((h) => h.x)) * aspect, range(heels.map((h) => h.y))) / torso;
      if (drift > C.shake) {
        add({
          id: "shaky",
          title: "Prop the phone up so it stays still",
          detail: "Your feet moved around in the picture while you lifted, so the camera was probably handheld or wobbling. Lean it against something or use a small tripod.",
          severity: drift > 2 * C.shake ? "major" : "minor",
        });
      }
    }
  }

  if (fps > 0 && fps < C.minFps) {
    add({
      id: "frame-rate",
      title: "Film at 30 or 60 fps",
      detail: `This clip was ${Math.round(fps)} fps, which blurs fast movement and makes speed less accurate.`,
      severity: "minor",
    });
  }

  fixes.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "major" ? -1 : 1));
  const verdict = fixes.some((f) => f.severity === "major") ? "poor" : fixes.length ? "fair" : "good";
  return {
    verdict,
    view: profile.view,
    orientation,
    angleOff: finite(Math.round(angleOff)),
    heightInFrame: finite(Math.round(heightInFrame * 100) / 100),
    targetHeightInFrame: Math.round(targetHeightInFrame * 100) / 100,
    distanceM: finite(r1(distanceM)),
    idealDistanceM: finite(r1(idealDistanceM)),
    heightKnown,
    heightM,
    verticalFov: Math.round(verticalFov(aspect) * 1000) / 1000,
    hipY: finite(Math.round(hipY * 100) / 100),
    centreX: finite(Math.round(centreX * 100) / 100),
    fixes,
  };
}
