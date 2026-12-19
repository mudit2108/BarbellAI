import { describe, expect, it } from "vitest";
import { bodyOf, selectLifter, type Pose, type RawFrame } from "./subject";

/** A stick person whose torso centre is at (cx, cy), torso 0.2 tall. */
function person(cx: number, cy = 0.5, visibility = 0.9): Pose {
  const points = Array.from({ length: 33 }, () => ({ x: cx, y: cy, z: 0, visibility }));
  points[11] = { x: cx - 0.02, y: cy - 0.1, z: 0, visibility };
  points[12] = { x: cx + 0.02, y: cy - 0.1, z: 0, visibility };
  points[23] = { x: cx - 0.02, y: cy + 0.1, z: 0, visibility };
  points[24] = { x: cx + 0.02, y: cy + 0.1, z: 0, visibility };
  return points;
}

const frames = (...perFrame: Pose[][]): RawFrame[] => perFrame.map((poses, i) => ({ t: i / 30, poses }));
const centreX = (pose: Pose | null) => (pose ? bodyOf(pose)!.x : null);

describe("bodyOf", () => {
  it("finds the torso centre and length", () => {
    const body = bodyOf(person(0.4, 0.6))!;
    expect(body.x).toBeCloseTo(0.4);
    expect(body.y).toBeCloseTo(0.6);
    expect(body.torso).toBeCloseTo(0.2);
  });

  it("refuses a pose whose torso isn't visible", () => {
    expect(bodyOf(person(0.5, 0.5, 0.1))).toBeNull();
  });
});

describe("selectLifter", () => {
  it("locks onto the person nearest the centre and follows them as they move", () => {
    const result = selectLifter(
      frames([person(0.15), person(0.48)], [person(0.15), person(0.5)], [person(0.52), person(0.15)]),
    );
    expect(result.map((f) => f.status)).toEqual(["ok", "ok", "ok"]);
    expect(result.map((f) => centreX(f.pose))).toEqual([
      expect.closeTo(0.48),
      expect.closeTo(0.5),
      expect.closeTo(0.52),
    ]);
  });

  it("prefers the biggest person over a smaller one who appears first", () => {
    // A bystander far back is the only full body at first; the lifter (twice the size) appears next.
    const small = (cx: number) => person(cx).map((p) => ({ ...p, y: 0.5 + (p.y - 0.5) * 0.5 }));
    const result = selectLifter(frames([small(0.3)], [small(0.3), person(0.6)], [small(0.3), person(0.6)]));
    expect(result.map((f) => centreX(f.pose))).toEqual([null, expect.closeTo(0.6), expect.closeTo(0.6)]);
    expect(result[0].status).toBe("lost");
  });

  it("follows the tapped person instead of the centre one", () => {
    const result = selectLifter(frames([person(0.2), person(0.5)], [person(0.21), person(0.5)]), {
      tap: { t: 0, x: 0.2, y: 0.5 },
    });
    expect(result.map((f) => centreX(f.pose))).toEqual([expect.closeTo(0.2), expect.closeTo(0.21)]);
  });

  it("tracks backwards from a tap made mid-clip", () => {
    const result = selectLifter(frames([person(0.3)], [person(0.31)], [person(0.32), person(0.7)]), {
      tap: { t: 2 / 30, x: 0.32, y: 0.5 },
    });
    expect(result.map((f) => f.status)).toEqual(["ok", "ok", "ok"]);
  });

  it("skips frames where two people overlap rather than guess", () => {
    const result = selectLifter(frames([person(0.5)], [person(0.5), person(0.52)], [person(0.5)]));
    expect(result.map((f) => f.status)).toEqual(["ok", "ambiguous", "ok"]);
  });

  it("treats two overlapping detections of the lifter as one person", () => {
    // Same body found twice: the duplicate is slightly smaller and offset (as MediaPipe does).
    const duplicate = person(0.505, 0.49).map((p) => ({ ...p, y: 0.49 + (p.y - 0.49) * 0.8 }));
    const result = selectLifter(frames([person(0.5)], [person(0.5), duplicate], [person(0.5)]));
    expect(result.map((f) => f.status)).toEqual(["ok", "ok", "ok"]);
    expect(bodyOf(result[1].pose!)!.torso).toBeCloseTo(0.2);
  });

  it("does not switch to a much smaller person after a gap", () => {
    const small = (cx: number) => person(cx).map((p) => ({ ...p, y: 0.5 + (p.y - 0.5) * 0.5 }));
    const result = selectLifter(
      [
        { t: 0, poses: [person(0.5)] },
        { t: 1, poses: [small(0.6)] }, // lifter out of frame; a bystander nearby, half the size
      ],
    );
    expect(result.map((f) => f.status)).toEqual(["ok", "lost"]);
  });

  it("picks the lifter up again at their usual size after a run of odd, partial poses", () => {
    const scaled = (cx: number, k: number) => person(cx).map((p) => ({ ...p, y: 0.5 + (p.y - 0.5) * k }));
    const result = selectLifter([
      { t: 0, poses: [person(0.5)] },
      { t: 0.1, poses: [scaled(0.5, 0.8)] }, // partly out of frame: looks smaller, still accepted
      { t: 0.2, poses: [scaled(0.5, 0.64)] },
      { t: 1, poses: [person(0.5)] }, // back to normal: too big a jump from the last pose...
    ]);
    // ...but they are the clear main subject, at their usual size and spot, so they are taken back.
    expect(result.map((f) => f.status)).toEqual(["ok", "ok", "ok", "ok"]);
  });

  it("does not jump to someone else when the lifter disappears", () => {
    const result = selectLifter(frames([person(0.5)], [person(0.9)], [person(0.5)]));
    expect(result.map((f) => f.status)).toEqual(["ok", "lost", "ok"]);
  });

  it("marks frames with nobody as missing", () => {
    const result = selectLifter(frames([], [person(0.5)], []));
    expect(result.map((f) => f.status)).toEqual(["missing", "ok", "missing"]);
  });
});
