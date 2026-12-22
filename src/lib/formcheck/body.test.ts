import { describe, expect, it } from "vitest";
import { pictureScale, segmentLengths, sideOnShare } from "./body";

/** A standing figure 180 cm tall drawn at `perCm` picture units per cm, seen from the side. */
function figure(perCm: number, spread = 0.005) {
  const at = (x: number, cm: number) => ({ x, y: 1 - cm * perCm, z: 0, visibility: 0.9 });
  const p: ({ x: number; y: number; z: number; visibility: number } | null)[] = Array(33).fill(null);
  // Heights of each joint above the floor, using the default proportions for 180 cm.
  p[27] = at(0.5, 8); // ankle
  p[25] = at(0.5, 8 + 0.246 * 180); // knee
  p[23] = at(0.5, 8 + (0.246 + 0.245) * 180); // hip
  p[11] = at(0.5, 8 + (0.246 + 0.245 + 0.3) * 180); // shoulder
  p[13] = at(0.5, p[11] ? (1 - p[11].y) / perCm - 0.186 * 180 : 0); // elbow hanging
  p[15] = at(0.5, (1 - p[13]!.y) / perCm - 0.146 * 180); // wrist
  p[12] = { ...p[11]!, x: 0.5 + spread };
  p[24] = { ...p[23]!, x: 0.5 + spread };
  return { points: p };
}

describe("body measurements", () => {
  it("estimates segments from height and keeps measured ones", () => {
    const s = segmentLengths({ heightCm: 180, segmentsCm: { thigh: 50 } })!;
    expect(s.shin).toEqual({ cm: 0.246 * 180, measured: false });
    expect(s.thigh).toEqual({ cm: 50, measured: true });
    expect(segmentLengths({})).toBeNull();
  });

  it("finds picture units per cm from the body's segments", () => {
    const frames = Array.from({ length: 10 }, () => figure(0.004));
    expect(pictureScale(frames, "left", 1, { heightCm: 180 })).toBeCloseTo(0.004, 5);
    expect(pictureScale(frames, "left", 1, undefined)).toBeNaN();
  });

  it("isn't thrown off by a segment that looks short in some frames", () => {
    const frames = Array.from({ length: 10 }, (_, i) => {
      const f = figure(0.004);
      if (i < 4) f.points[25] = { ...f.points[25]!, y: f.points[23]!.y + 0.01 }; // thigh foreshortened
      return f;
    });
    expect(pictureScale(frames, "left", 1, { heightCm: 180 })).toBeCloseTo(0.004, 4);
  });

  it("tells side-on from facing the camera", () => {
    expect(sideOnShare([figure(0.004, 0.005)], 1)).toBe(1);
    expect(sideOnShare([figure(0.004, 0.15)], 1)).toBe(0);
  });
});
