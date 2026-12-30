import { describe, expect, it } from "vitest";
import type { SmoothedFrame } from "../smoothing";
import { analyzeOverheadPress, idealPressPose } from "./overheadPress";

const FPS = 30;
type P = { x: number; y: number };
const lerp = (a: P, b: P, k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

interface Style {
  /** Elbow bend left at the top (0 = straight). */
  softLockout?: number;
  /** Knee dip before each rep (0 = strict). */
  dip?: number;
  /** Shoulders shifted back at the top (lean back). */
  lean?: number;
}

/** A side-on presser facing +x, at progress p (0 rack, 1 top), with `dip` 0–1 of the leg dip. */
function pose(p: number, dipNow: number, s: Style): SmoothedFrame["points"] {
  const ankle = { x: 0.5, y: 0.95 };
  const drop = dipNow * (s.dip ?? 0);
  const knee = { x: 0.5 + drop * 0.6, y: 0.75 + drop * 0.2 };
  const hip = { x: 0.5, y: 0.55 + drop * 0.25 };
  const lean = p * (s.lean ?? 0);
  const shoulder = { x: 0.5 - lean, y: 0.27 + drop * 0.25 };
  const rackElbow = { x: shoulder.x + 0.07, y: shoulder.y + 0.1 };
  const rackWrist = { x: rackElbow.x, y: rackElbow.y - 0.11 };
  const topElbow = { x: shoulder.x, y: shoulder.y - 0.13 };
  const soft = s.softLockout ?? 0;
  const topWrist = { x: topElbow.x + soft, y: topElbow.y - Math.sqrt(0.11 ** 2 - soft ** 2) };
  const points: SmoothedFrame["points"] = Array(33).fill(null);
  const set = (i: number, q: P) => (points[i] = { ...q, z: 0, visibility: 0.9 });
  set(11, shoulder);
  set(13, lerp(rackElbow, topElbow, p));
  set(15, lerp(rackWrist, topWrist, p));
  set(23, hip);
  set(25, knee);
  set(27, ankle);
  set(29, { x: ankle.x - 0.03, y: ankle.y + 0.02 });
  set(31, { x: ankle.x + 0.08, y: ankle.y + 0.02 });
  // The far side, lined up behind the near one (side view), less visible.
  for (const [near, far] of [[11, 12], [23, 24]] as const) points[far] = { ...points[near]!, x: points[near]!.x + 0.01, visibility: 0.4 };
  return points;
}

/** Rack 1 s, then reps × (dip 0.3 s, press 0.8 s, hold 0.3 s, lower `lower` s, rack 1 s). */
function set(reps: number, style: Style = {}, lower = 1): SmoothedFrame[] {
  const frames: SmoothedFrame[] = [];
  const add = (p: number, d = 0) => frames.push({ t: frames.length / FPS, points: pose(p, d, style), filled: false });
  for (let i = 0; i < FPS; i++) add(0);
  for (let r = 0; r < reps; r++) {
    if (style.dip) for (let i = 1; i <= 0.3 * FPS; i++) add(0, Math.sin((i / (0.3 * FPS)) * Math.PI));
    for (let i = 1; i <= 0.8 * FPS; i++) add(i / (0.8 * FPS));
    for (let i = 0; i < 0.3 * FPS; i++) add(1);
    for (let i = lower * FPS - 1; i >= 0; i--) add(i / (lower * FPS));
    for (let i = 0; i < FPS; i++) add(0);
  }
  return frames;
}

const check = (a: ReturnType<typeof analyzeOverheadPress>, id: string, rep = 0) => a.reps[rep].checks.find((c) => c.id === id)!;

describe("analyzeOverheadPress", () => {
  it("counts reps and scores a clean strict press highly", () => {
    const a = analyzeOverheadPress(set(3), 1);
    expect(a.reps).toHaveLength(3);
    expect(a.variant).toBeUndefined();
    expect(a.tracked).toBe("wrists");
    for (const r of a.reps) expect(r.score).toBeGreaterThanOrEqual(90);
    expect(check(a, "dip").value).toBe("None: strict press");
  });

  it("flags a soft lockout", () => {
    expect(check(analyzeOverheadPress(set(3, { softLockout: 0.06 }), 1), "lockout").level).not.toBe("ok");
  });

  it("flags leaning back", () => {
    expect(check(analyzeOverheadPress(set(3, { lean: 0.12 }), 1), "leanBack").level).toBe("error");
  });

  it("flags dropping the bar", () => {
    expect(check(analyzeOverheadPress(set(3, {}, 0.2), 1), "lowering").level).toBe("error");
  });

  it("recognises a push press as a variant, not a fault", () => {
    const a = analyzeOverheadPress(set(3, { dip: 0.08 }), 1);
    expect(a.variant).toBe("Push press");
    expect(check(a, "dip").level).toBe("variant");
    expect(a.reps[0].score).toBeGreaterThanOrEqual(90);
  });

  it("flags a dip that turns into a squat", () => {
    expect(check(analyzeOverheadPress(set(3, { dip: 0.2 }), 1), "dip").level).toBe("error");
  });

  it("gives speeds in m/s when the height is known", () => {
    const a = analyzeOverheadPress(set(2), 1, { body: { heightCm: 180 } });
    expect(a.units).toBe("cm");
    expect(a.reps[0].peakSpeed).toBeGreaterThan(0.3);
    expect(a.reps[0].peakSpeed).toBeLessThan(3);
  });
});

describe("idealPressPose", () => {
  it("straightens a soft lockout into a straight arm", () => {
    const frames = set(3, { softLockout: 0.06 });
    const a = analyzeOverheadPress(frames, 1);
    const ideal = idealPressPose(frames, 1, a.reps[0])!;
    expect(ideal.moment).toBe("lockout");
    expect(ideal.changes.some((c) => /Straighten your arms/.test(c))).toBe(true);
    const [s, e, w] = [ideal.points[11], ideal.points[13], ideal.points[15]];
    const angle = Math.abs(Math.atan2(w.y - s.y, w.x - s.x) - Math.atan2(e.y - s.y, e.x - s.x));
    expect(angle).toBeLessThan(0.01); // shoulder, elbow and wrist in a line
  });

  it("stands a leaning-back lifter up", () => {
    const frames = set(3, { lean: 0.12 });
    const a = analyzeOverheadPress(frames, 1);
    const ideal = idealPressPose(frames, 1, a.reps[0])!;
    expect(ideal.changes.some((c) => /more upright/.test(c))).toBe(true);
  });

  it("leaves a clean strict press as it was", () => {
    const frames = set(3);
    const a = analyzeOverheadPress(frames, 1);
    expect(idealPressPose(frames, 1, a.reps[0])!.changes).toEqual([]);
  });
});
