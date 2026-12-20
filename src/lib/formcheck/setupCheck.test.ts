import { describe, expect, it } from "vitest";
import { assessSetup, frameIssues, READY_AFTER, SETUP_PROFILES, type SetupFrame } from "./setupCheck";
import type { Pose } from "./subject";

const squat = SETUP_PROFILES.find((p) => p.id === "squat")!;

/**
 * A standing person seen from the side (or front), in 0–1 coordinates of a 9:16 portrait frame.
 * `top`/`bottom`: where the ears and feet are; `x`: horizontal centre.
 */
function standing({ x = 0.5, top = 0.2, bottom = 0.85, facing = false, visibility = 0.95 } = {}): Pose {
  const h = bottom - top;
  const at = (dy: number, dx = 0) => ({ x: x + dx, y: top + dy * h, z: 0, visibility });
  // Half the shoulder width in x: facing, shoulders span about the torso length (as measured on
  // real clips); side-on they nearly line up.
  const half = facing ? 0.15 : 0.005;
  const pose = Array.from({ length: 33 }, () => at(0.5));
  pose[0] = at(0.02, 0.02); // nose
  pose[7] = at(0, -half / 2);
  pose[8] = at(0, half / 2); // ears
  pose[11] = at(0.15, -half);
  pose[12] = at(0.15, half); // shoulders
  pose[15] = at(0.5, -half);
  pose[16] = at(0.5, half); // wrists
  pose[23] = at(0.5, -half / 2);
  pose[24] = at(0.5, half / 2); // hips
  for (const i of [27, 28, 29, 30, 31, 32]) pose[i] = at(1, i % 2 ? 0.02 : -0.02); // feet
  return pose;
}

const frame = (poses: Pose[], extra: Partial<SetupFrame> = {}): SetupFrame => ({
  t: 0,
  poses,
  aspect: 9 / 16,
  brightness: 0.5,
  ...extra,
});

describe("frameIssues", () => {
  it("passes a well-placed side-on squat setup", () => {
    expect(frameIssues(frame([standing({ top: 0.2, bottom: 0.82 })]), squat)).toEqual([]);
  });

  it("asks the user to step in when nobody is there", () => {
    expect(frameIssues(frame([]), squat)).toEqual(["no-person"]);
  });

  it("flags darkness first", () => {
    expect(frameIssues(frame([standing()], { brightness: 0.05 }), squat)).toEqual(["dark"]);
  });

  it("notices cut-off feet", () => {
    expect(frameIssues(frame([standing({ bottom: 1.05 })]), squat)).toContain("cut-bottom");
  });

  it("notices a cut-off head", () => {
    expect(frameIssues(frame([standing({ top: -0.05 })]), squat)).toContain("cut-top");
  });

  it("says move closer when the person is tiny", () => {
    expect(frameIssues(frame([standing({ top: 0.45, bottom: 0.7 })]), squat)).toContain("too-far");
  });

  it("says move back when the person fills the frame", () => {
    expect(frameIssues(frame([standing({ top: 0.05, bottom: 0.97 })]), squat)).toContain("too-close");
  });

  it("asks to turn side-on when facing the camera", () => {
    expect(frameIssues(frame([standing({ facing: true })]), squat)).toContain("not-side-on");
  });

  it("detects a camera placed on the floor (hips high in the picture)", () => {
    expect(frameIssues(frame([standing({ top: 0.02 + 0.03, bottom: 0.6 })]), squat)).toContain("camera-low");
  });

  it("warns when the phone leans", () => {
    expect(frameIssues(frame([standing()], { tilt: 25 }), squat)).toContain("tilted");
  });

  it("notices someone else close by, but not a duplicate detection of the lifter", () => {
    expect(frameIssues(frame([standing(), standing({ x: 0.7 })]), squat)).toContain("crowded");
    expect(frameIssues(frame([standing(), standing({ x: 0.505 })]), squat)).not.toContain("crowded");
  });
});

describe("assessSetup", () => {
  const history = (issues: (string[])[], fps = 10) => issues.map((ids, i) => ({ t: i / fps, issues: ids as never[] }));

  it("is ready after a steady good stretch", () => {
    const result = assessSetup(history(Array.from({ length: READY_AFTER * 10 + 2 }, () => [])));
    expect(result).toMatchObject({ issues: [], ready: true });
  });

  it("is not ready right after a blocking issue", () => {
    const result = assessSetup(history([...Array(10).fill([]), ["cut-bottom"], [], [], []]));
    expect(result.ready).toBe(false);
    expect(result.issues).toEqual([]); // the single bad frame is too brief to show
  });

  it("shows persistent issues, most important first", () => {
    const result = assessSetup(history(Array(10).fill(["camera-low", "cut-bottom"])));
    expect(result.issues.map((i) => i.id)).toEqual(["cut-bottom", "camera-low"]);
  });

  it("can be ready with only warnings", () => {
    const result = assessSetup(history(Array(20).fill(["camera-low"])));
    expect(result.ready).toBe(true);
    expect(result.issues[0].severity).toBe("warn");
  });
});
