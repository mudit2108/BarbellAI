import { describe, expect, it } from "vitest";
import { detectReps } from "./reps";

const opts = { minDepth: 0.5, topLevel: 0.1 };

describe("detectReps", () => {
  it("finds each down-and-up as one rep, from the highest point before to the highest after", () => {
    const depth = [0, 0.2, 0.6, 0.9, 0.5, 0.05, 0, 0.3, 0.8, 0.4, 0];
    expect(detectReps(depth, opts)).toEqual([
      { start: 0, bottom: 3, end: 6 },
      { start: 6, bottom: 8, end: 10 },
    ]);
  });

  it("ignores wobbles that never go deep enough", () => {
    expect(detectReps([0, 0.2, 0.3, 0.1, 0, 0.4, 0], opts)).toEqual([]);
  });

  it("leaves out a rep cut off at either end of the clip", () => {
    expect(detectReps([0.7, 0.4, 0, 0.6, 0.8], opts)).toEqual([]);
  });

  it("leaves out a rep with unknown frames in it", () => {
    expect(detectReps([0, 0.4, NaN, 0.9, 0.3, 0], opts)).toEqual([]);
  });

  it("counts a rep that pauses at the bottom once", () => {
    const depth = [0, 0.6, 0.9, 0.88, 0.9, 0.85, 0.89, 0.4, 0];
    expect(detectReps(depth, opts)).toHaveLength(1);
  });
});
