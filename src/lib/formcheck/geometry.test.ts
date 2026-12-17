import { describe, expect, it } from "vitest";
import { angleAt, angleFromVertical } from "./geometry";

describe("angleAt", () => {
  it("is 180° for a straight line", () => {
    expect(angleAt({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 })).toBeCloseTo(180);
  });

  it("is 90° for a right angle", () => {
    expect(angleAt({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 })).toBeCloseTo(90);
  });

  it("does not depend on which side the outer points are given", () => {
    const a = { x: 0.2, y: 0.1 };
    const b = { x: 0.3, y: 0.4 };
    const c = { x: 0.6, y: 0.5 };
    expect(angleAt(a, b, c)).toBeCloseTo(angleAt(c, b, a));
  });

  it("corrects for non-square video", () => {
    // In a 16:9 frame these normalised points form a true 45° angle only after scaling x.
    const aspect = 16 / 9;
    const b = { x: 0.5, y: 0.5 };
    const a = { x: 0.5, y: 0.2 };
    const c = { x: 0.5 + 0.3 / aspect, y: 0.2 };
    expect(angleAt(a, b, c, aspect)).toBeCloseTo(45);
  });

  it("is NaN when two points coincide", () => {
    expect(angleAt({ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 2 })).toBeNaN();
  });
});

describe("angleFromVertical", () => {
  it("is 0° when straight up", () => {
    expect(angleFromVertical({ x: 0.5, y: 0.8 }, { x: 0.5, y: 0.2 })).toBeCloseTo(0);
  });

  it("is 90° when horizontal", () => {
    expect(angleFromVertical({ x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 })).toBeCloseTo(90);
  });

  it("measures lean either way as a positive angle", () => {
    expect(angleFromVertical({ x: 0, y: 1 }, { x: 1, y: 0 })).toBeCloseTo(45);
    expect(angleFromVertical({ x: 1, y: 1 }, { x: 0, y: 0 })).toBeCloseTo(45);
  });
});
