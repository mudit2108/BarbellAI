import { describe, expect, it } from "vitest";
import { grade, scoreRep, setScore, topTips, type Check, type RepResult } from "./scoring";

const c = (id: string, level: Check["level"], weight: number): Check => ({ id, label: id, value: "", level, weight, tip: `fix ${id}` });
const rep = (checks: Check[]): RepResult => ({ number: 1, start: 0, bottom: 1, end: 2, score: scoreRep(checks), checks, details: [], metrics: {}, peakSpeed: NaN });

describe("scoring", () => {
  it("weights checks, gives half credit when close, and skips unmeasured ones", () => {
    expect(scoreRep([c("a", "ok", 50), c("b", "error", 50)])).toBe(50);
    expect(scoreRep([c("a", "ok", 50), c("b", "borderline", 50)])).toBe(75);
    expect(scoreRep([c("a", "ok", 50), c("b", "unknown", 50)])).toBe(100);
    expect(scoreRep([c("a", "unknown", 50)])).toBeNaN();
  });

  it("averages the set and ranks tips by what they cost", () => {
    const reps = [rep([c("depth", "error", 40), c("tempo", "borderline", 10)]), rep([c("depth", "ok", 40), c("tempo", "borderline", 10)])];
    expect(setScore(reps)).toBe(50); // (10 + 90) / 2
    expect(topTips(reps).map((t) => [t.label, t.reps])).toEqual([["depth", 1], ["tempo", 2]]);
  });
});

describe("grade", () => {
  it("handles higher-is-better and lower-is-better thresholds", () => {
    expect(grade(170, { ok: 165, borderline: 155 })).toBe("ok");
    expect(grade(160, { ok: 165, borderline: 155 })).toBe("borderline");
    expect(grade(150, { ok: 165, borderline: 155 })).toBe("error");
    expect(grade(0.5, { ok: 1, borderline: 2 })).toBe("ok");
    expect(grade(3, { ok: 1, borderline: 2 })).toBe("error");
    expect(grade(NaN, { ok: 1, borderline: 2 })).toBe("unknown");
  });

  it("gives full credit to an accepted variant", () => {
    expect(scoreRep([c("a", "variant", 50), c("b", "ok", 50)])).toBe(100);
  });
});
