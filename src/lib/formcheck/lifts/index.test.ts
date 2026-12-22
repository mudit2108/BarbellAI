import { describe, expect, it } from "vitest";
import { liftForExercise } from ".";

describe("liftForExercise", () => {
  it("matches logged exercises to scored lifts by name or alias", () => {
    expect(liftForExercise({ name: "Squat" })).toBe("squat");
    expect(liftForExercise({ name: "Back Squat" })).toBe("squat");
    expect(liftForExercise({ name: "Overhead Press" })).toBe("overhead-press");
    expect(liftForExercise({ name: "Shoulders", aliases: ["ohp"] })).toBe("overhead-press");
    expect(liftForExercise({ name: "Push Press" })).toBe("overhead-press");
  });

  it("leaves other movements unscored", () => {
    expect(liftForExercise({ name: "Bench Press" })).toBeNull();
    expect(liftForExercise({ name: "Leg Press" })).toBeNull();
    expect(liftForExercise({ name: "Bulgarian Split Squat" })).toBeNull();
    expect(liftForExercise(null)).toBeNull();
  });
});
