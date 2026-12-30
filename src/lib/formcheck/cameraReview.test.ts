import { describe, expect, it } from "vitest";
import { angleOffSide, reviewCamera, type CameraReviewInput } from "./cameraReview";
import { SETUP_PROFILES } from "./setupCheck";
import type { Pose } from "./subject";

const squat = SETUP_PROFILES.find((p) => p.id === "squat")!;
const ASPECT = 9 / 16;

/** A standing person in a 9:16 portrait frame. `half`: half the shoulder width in x (0 = side-on). */
function standing({ x = 0.5, top = 0.15, bottom = 0.85, half = 0.005, dx = 0, dy = 0 } = {}): Pose {
  const h = bottom - top;
  const at = (fy: number, fx = 0) => ({ x: x + fx + dx, y: top + fy * h + dy, z: 0, visibility: 0.95 });
  const pose = Array.from({ length: 33 }, () => at(0.5));
  pose[0] = at(0.02, 0.02);
  pose[7] = at(0, -half / 2);
  pose[8] = at(0, half / 2);
  pose[11] = at(0.15, -half);
  pose[12] = at(0.15, half);
  pose[15] = at(0.5, -half);
  pose[16] = at(0.5, half);
  pose[23] = at(0.5, -half / 2);
  pose[24] = at(0.5, half / 2);
  for (const i of [27, 28, 29, 30, 31, 32]) pose[i] = at(1, i % 2 ? 0.02 : -0.02);
  return pose;
}

function input(poses: Pose[], extra: Partial<CameraReviewInput> = {}): CameraReviewInput {
  return {
    frames: poses.map((p, i) => ({ t: i / 30, poses: [p] })),
    lifter: poses,
    aspect: ASPECT,
    fps: 30,
    profile: squat,
    heightCm: 175,
    ...extra,
  };
}

const many = (n: number, make: (i: number) => Pose) => Array.from({ length: n }, (_, i) => make(i));

describe("angleOffSide", () => {
  it("is near 0 side-on and large facing the camera", () => {
    expect(angleOffSide(standing(), ASPECT)).toBeLessThan(5);
    expect(angleOffSide(standing({ half: 0.15 }), ASPECT)).toBeGreaterThan(40);
  });
});

describe("reviewCamera", () => {
  it("passes a well-placed side-on clip", () => {
    const r = reviewCamera(input(many(60, () => standing({ top: 0.15, bottom: 0.82 }))));
    expect(r.fixes).toEqual([]);
    expect(r.verdict).toBe("good");
    expect(r.distanceM).toBeGreaterThan(1.5);
    expect(r.distanceM).toBeLessThan(3);
  });

  it("asks to turn side-on when filmed from the front", () => {
    const r = reviewCamera(input(many(60, () => standing({ half: 0.15 }))));
    expect(r.fixes[0].id).toBe("angle");
    expect(r.fixes[0].severity).toBe("major");
    expect(r.verdict).toBe("poor");
  });

  it("asks to move closer when the lifter is small, with a shorter suggested distance", () => {
    const r = reviewCamera(input(many(60, () => standing({ top: 0.4, bottom: 0.7 }))));
    const fix = r.fixes.find((f) => f.id === "too-far");
    expect(fix).toBeDefined();
    expect(r.idealDistanceM!).toBeLessThan(r.distanceM!);
  });

  it("suggests portrait for a small lifter in a landscape clip", () => {
    const r = reviewCamera(input(many(60, () => standing({ top: 0.4, bottom: 0.7 })), { aspect: 16 / 9 }));
    expect(r.fixes.some((f) => f.id === "portrait")).toBe(true);
  });

  it("flags feet cut off even when it happens only part of the time", () => {
    const r = reviewCamera(input(many(60, (i) => (i % 5 === 0 ? standing({ bottom: 1.05 }) : standing()))));
    expect(r.fixes.some((f) => f.id === "cut-bottom")).toBe(true);
  });

  it("notices a moving camera from the feet drifting during reps", () => {
    const poses = many(60, (i) => standing({ dx: 0.08 * Math.sin(i / 4), dy: 0.05 * Math.cos(i / 3) }));
    const r = reviewCamera(input(poses, { reps: [{ start: 0, end: 2 }] }));
    expect(r.fixes.some((f) => f.id === "shaky")).toBe(true);
  });

  it("judges camera height and size from standing frames only", () => {
    // Squatting frames sit low in the picture; only the "top" frames should count.
    const poses = many(60, (i) => (i % 2 ? standing() : standing({ top: 0.45, bottom: 0.85 })));
    const phase = poses.map((_, i) => (i % 2 ? "top" : "bottom"));
    const r = reviewCamera(input(poses, { phase }));
    expect(r.fixes.some((f) => f.id === "too-far" || f.id === "camera-high")).toBe(false);
  });

  it("assumes 1.7 m when no height is saved", () => {
    const r = reviewCamera(input(many(30, () => standing()), { heightCm: undefined }));
    expect(r.heightKnown).toBe(false);
    expect(r.heightM).toBe(1.7);
  });
});
