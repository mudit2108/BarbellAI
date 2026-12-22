import { describe, expect, it } from "vitest";
import { matchPatch, cutPatch, trackPoint, type GrayImage } from "./barTracker";

/** A noisy grey frame with a plate-like ring (bright rim, dark hub) centred at (cx, cy). */
function frame(cx: number, cy: number, seed = 1, w = 160, h = 160, brightness = 0): GrayImage {
  const data = new Float32Array(w * h);
  let s = seed;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - cx, y - cy);
      const ring = d < 4 ? 30 : d < 9 ? 200 : d < 11 ? 60 : 110;
      data[y * w + x] = ring + (rand() - 0.5) * 20 + brightness;
    }
  }
  return { width: w, height: h, data };
}

describe("bar tracker", () => {
  it("finds a patch where it moved to, to within a pixel", () => {
    const patch = cutPatch(frame(60, 60), 60, 60, 12)!;
    const m = matchPatch(frame(67.4, 53, 2), patch, 12, 60, 60, 20)!;
    expect(m.x).toBeCloseTo(67.4, 0);
    expect(m.y).toBeCloseTo(53, 0);
    expect(m.score).toBeGreaterThan(0.8);
  });

  it("isn't fooled by the whole frame getting brighter", () => {
    const patch = cutPatch(frame(60, 60), 60, 60, 12)!;
    const m = matchPatch(frame(62, 60, 3, 160, 160, 40), patch, 12, 60, 60, 20)!;
    expect(m.x).toBeCloseTo(62, 0);
  });

  it("follows the bar up and down through a rep", () => {
    const ys = Array.from({ length: 40 }, (_, i) => 80 + 40 * Math.sin((i / 39) * Math.PI));
    const path = trackPoint(ys.map((y, i) => frame(70, y, i + 1)), { x: 70, y: ys[0] });
    path.forEach((p, i) => {
      expect(p).not.toBeNull();
      expect(p!.y).toBeCloseTo(ys[i], -0.5);
    });
  });

  it("reports the bar lost when it's covered, then finds it again", () => {
    const frames = [frame(70, 70, 1), frame(72, 70, 2), { ...frame(74, 70, 3), data: new Float32Array(160 * 160).fill(100) }, frame(76, 70, 4)];
    const path = trackPoint(frames, { x: 70, y: 70 });
    expect(path[2]).toBeNull();
    expect(path[3]!.x).toBeCloseTo(76, 0);
  });
});
