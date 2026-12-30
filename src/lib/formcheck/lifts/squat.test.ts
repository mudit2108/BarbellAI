import { describe, expect, it } from "vitest";
import type { SmoothedFrame } from "../smoothing";
import { analyzeSquat, idealSquatPose } from "./squat";

const FPS = 30;
const rad = (deg: number) => (deg * Math.PI) / 180;

/**
 * A side-on squatter (left side to the camera) at squat progress p (0 standing, 1 bottom).
 * `bottomThigh` is the thigh angle at the bottom: 0 parallel, positive = hip below knee.
 */
function pose(p: number, bottomThigh: number, lean = 40): SmoothedFrame["points"] {
  const ankle = { x: 0.5, y: 0.9 };
  const shin = rad(p * 35);
  const knee = { x: ankle.x + 0.2 * Math.sin(shin), y: ankle.y - 0.2 * Math.cos(shin) };
  const thigh = rad(-90 + p * (90 + bottomThigh));
  const hip = { x: knee.x - 0.2 * Math.cos(thigh), y: knee.y + 0.2 * Math.sin(thigh) };
  const torso = rad(p * lean);
  const shoulder = { x: hip.x + 0.3 * Math.sin(torso), y: hip.y - 0.3 * Math.cos(torso) };
  const points: SmoothedFrame["points"] = Array(33).fill(null);
  const set = (i: number, q: { x: number; y: number }) => (points[i] = { ...q, z: 0, visibility: 0.9 });
  set(11, shoulder);
  set(23, hip);
  set(25, knee);
  set(27, ankle);
  set(29, { x: ankle.x - 0.03, y: ankle.y + 0.02 });
  set(31, { x: ankle.x + 0.08, y: ankle.y + 0.02 });
  return points;
}

/** Stand 1 s, then `reps` × (down in `down` s, up in 1 s, stand 1 s). */
function set(reps: number, bottomThigh: number[] | number, down = 1, lean = 40): SmoothedFrame[] {
  const frames: SmoothedFrame[] = [];
  const add = (p: number, b: number) => frames.push({ t: frames.length / FPS, points: pose(p, b, lean), filled: false });
  for (let i = 0; i < FPS; i++) add(0, 0);
  for (let r = 0; r < reps; r++) {
    const b = Array.isArray(bottomThigh) ? bottomThigh[r] : bottomThigh;
    for (let i = 1; i <= down * FPS; i++) add(i / (down * FPS), b);
    for (let i = FPS - 1; i >= 0; i--) add(i / FPS, b);
    for (let i = 0; i < FPS; i++) add(0, b);
  }
  return frames;
}

const check = (a: ReturnType<typeof analyzeSquat>, rep: number, id: string) =>
  a.reps[rep].checks.find((c) => c.id === id)!;

describe("analyzeSquat", () => {
  it("counts reps and scores a clean set highly", () => {
    const a = analyzeSquat(set(3, 5), 1);
    expect(a.side).toBe("left");
    expect(a.reps).toHaveLength(3);
    for (const r of a.reps) {
      expect(r.score).toBe(100);
      expect(r.end - r.start).toBeCloseTo(2, 0);
    }
    expect(check(a, 0, "depth").value).toBe("Hip 5° below parallel");
  });

  it("flags shallow reps", () => {
    const a = analyzeSquat(set(3, -25), 1);
    expect(check(a, 0, "depth").level).toBe("error");
    expect(a.reps[0].score).toBeLessThan(70);
  });

  it("marks reps slightly above parallel as close, not failed", () => {
    expect(check(analyzeSquat(set(3, -5), 1), 0, "depth").level).toBe("borderline");
  });

  it("flags a big forward lean", () => {
    expect(check(analyzeSquat(set(3, 5, 1, 65), 1), 0, "torso").level).toBe("error");
  });

  it("flags dropping into the bottom", () => {
    expect(check(analyzeSquat(set(3, 5, 0.2), 1), 0, "descent").level).toBe("error");
  });

  it("flags a rep much shallower than the rest", () => {
    const a = analyzeSquat(set(4, [5, 5, -15, 5]), 1);
    expect(check(a, 2, "consistency").level).toBe("error");
    expect(check(a, 0, "consistency").level).toBe("ok");
  });

  it("doesn't judge consistency with fewer than 3 reps", () => {
    expect(check(analyzeSquat(set(2, 5), 1), 0, "consistency").level).toBe("unknown");
  });

  it("doesn't fault lean that the hip position needs, only the extra", () => {
    const a = analyzeSquat(set(3, 5, 1, 40), 1);
    expect(a.reps[0].metrics.torsoExtraDeg).toBeLessThan(20);
    expect(check(a, 0, "torso").level).toBe("ok");
  });

  it("refuses to judge a clip filmed from the front", () => {
    const frames = set(3, 5).map((f) => {
      const points = f.points.slice();
      // Shoulders and hips spread wide: the camera sees the lifter face-on.
      points[12] = { ...points[11]!, x: points[11]!.x + 0.25 };
      points[24] = { ...points[23]!, x: points[23]!.x + 0.25 };
      return { ...f, points };
    });
    const a = analyzeSquat(frames, 1);
    expect(a.quality.usable).toBe(false);
    expect(a.quality.problems[0]).toMatch(/side-on/);
  });

  it("reports cm and m/s once the height is known, relative units without", () => {
    expect(analyzeSquat(set(2, 5), 1).units).toBe("relative");
    const a = analyzeSquat(set(2, 5), 1, { body: { heightCm: 175 } });
    expect(a.units).toBe("cm");
    expect(a.reps[0].peakSpeed).toBeGreaterThan(0);
    expect(a.series.phase).toContain("bottom");
  });
});

describe("idealSquatPose", () => {
  it("lowers the hip to just below parallel for a shallow rep, keeping the feet and shin", () => {
    const frames = set(3, -20);
    const a = analyzeSquat(frames, 1, { body: { heightCm: 175 } });
    const ideal = idealSquatPose(frames, 1, a.reps[0], { body: { heightCm: 175 } })!;
    const bottom = frames.find((f) => f.t === ideal.t)!;
    expect(ideal.points[23].y).toBeGreaterThan(bottom.points[23]!.y); // hip lower (y grows down)
    expect(ideal.points[25]).toEqual({ x: bottom.points[25]!.x, y: bottom.points[25]!.y }); // knee kept
    expect(ideal.points[23].y).toBeGreaterThan(ideal.points[25].y); // hip below knee
    expect(ideal.changes[0]).toMatch(/Sit about \d+ cm deeper/);
    expect(ideal.moves[0].label).toMatch(/cm$/);
  });

  it("leaves a good rep as it was", () => {
    const frames = set(3, 5);
    const a = analyzeSquat(frames, 1);
    const ideal = idealSquatPose(frames, 1, a.reps[0])!;
    expect(ideal.changes).toEqual([]);
    expect(ideal.moves).toEqual([]);
  });

  it("brings the chest up when the lean is far more than the hips need", () => {
    const frames = set(3, 5, 1, 70);
    const a = analyzeSquat(frames, 1);
    const ideal = idealSquatPose(frames, 1, a.reps[0])!;
    expect(ideal.changes.some((c) => /more upright/.test(c))).toBe(true);
  });
});
