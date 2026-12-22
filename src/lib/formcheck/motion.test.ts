import { describe, expect, it } from "vitest";
import { framePhases, speedDrop, verticalSpeed } from "./motion";

describe("motion", () => {
  it("gives vertical speed in m/s from heights in cm at uneven times", () => {
    const t = [0, 0.1, 0.25, 0.3, 0.4];
    const h = t.map((x) => 100 * x); // rising 1 m/s
    for (const v of verticalSpeed(t, h, 1)) expect(v).toBeCloseTo(1, 6);
  });

  it("labels squat-style phases: down, bottom, up, standing", () => {
    const signal = [0, 0.3, 0.6, 1, 0.98, 0.6, 0.3, 0];
    const phases = framePhases(signal, [{ start: 0, bottom: 3, end: 7 }], true);
    expect(phases).toEqual(["descent", "descent", "descent", "bottom", "bottom", "ascent", "ascent", "ascent"]);
  });

  it("labels press-style phases: pressing, lockout, lowering", () => {
    const phases = framePhases([0, 0.5, 1, 0.5, 0, 0], [{ start: 0, bottom: 2, end: 4 }], false);
    expect(phases).toEqual(["ascent", "ascent", "top", "descent", "descent", "bottom"]);
  });

  it("measures how much the last rep slowed down", () => {
    expect(speedDrop([1, 0.9, 0.8, 0.6])).toBeCloseTo(0.4);
    expect(speedDrop([1])).toBeNaN();
  });
});
