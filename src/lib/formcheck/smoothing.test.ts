import { describe, expect, it } from "vitest";
import { fillGaps, oneEuro, smoothSeries, smoothTrack } from "./smoothing";
import type { SubjectFrame } from "./subject";

const times = (n: number, fps = 30) => Array.from({ length: n }, (_, i) => i / fps);

describe("fillGaps", () => {
  it("interpolates a short gap using real times", () => {
    fillGaps([0, 0.1, 0.3, 0.4], [0, NaN, NaN, 4], 0.5).forEach((v, i) => expect(v).toBeCloseTo([0, 1, 3, 4][i]));
  });

  it("leaves long gaps and the ends empty", () => {
    const out = fillGaps([0, 0.1, 0.2, 1, 1.1], [NaN, 1, NaN, 3, NaN], 0.25);
    expect(out.map((v) => (Number.isNaN(v) ? null : v))).toEqual([null, 1, null, 3, null]);
  });
});

describe("oneEuro", () => {
  it("passes a constant through unchanged", () => {
    expect(oneEuro(times(5), [2, 2, 2, 2, 2], 1, 0.1)).toEqual([2, 2, 2, 2, 2]);
  });

  it("restarts after a missing value", () => {
    const out = oneEuro(times(4), [0, 10, NaN, 50], 1, 0);
    expect(out[2]).toBeNaN();
    expect(out[3]).toBe(50);
  });
});

describe("smoothSeries", () => {
  it("reduces jitter on a still point", () => {
    const t = times(120);
    const noisy = t.map((_, i) => 0.5 + (i % 2 ? 0.01 : -0.01));
    const out = smoothSeries(t, noisy, 1.5, 0.4);
    const spread = (xs: number[]) => Math.max(...xs.slice(10, -10)) - Math.min(...xs.slice(10, -10));
    expect(spread(out)).toBeLessThan(spread(noisy) / 4);
  });

  it("keeps up with a fast move without lag", () => {
    const t = times(60);
    const step = t.map((x) => (x < 1 ? 0.2 : 0.6));
    const out = smoothSeries(t, step, 1.5, 0.4);
    // Forward-backward averaging centres the transition on the real one.
    expect(out[29]).toBeLessThan(0.45);
    expect(out[30]).toBeGreaterThan(0.35);
    expect(out[40]).toBeCloseTo(0.6, 1);
  });
});

describe("smoothTrack", () => {
  const pose = (x: number, visibility = 0.9) => Array.from({ length: 33 }, () => ({ x, y: 0.5, z: 0, visibility }));

  it("fills a dropped frame and flags it", () => {
    const frames: SubjectFrame[] = [
      { t: 0, pose: pose(0.4), status: "ok" },
      { t: 1 / 30, pose: null, status: "ambiguous" },
      { t: 2 / 30, pose: pose(0.4), status: "ok" },
    ];
    const out = smoothTrack(frames);
    expect(out[1].filled).toBe(true);
    expect(out[1].points[0]?.x).toBeCloseTo(0.4);
  });

  it("drops points the model wasn't sure about", () => {
    const frames: SubjectFrame[] = [{ t: 0, pose: pose(0.4, 0.2), status: "ok" }];
    expect(smoothTrack(frames)[0].points[0]).toBeNull();
  });
});
