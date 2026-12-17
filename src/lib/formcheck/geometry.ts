// Plain 2D geometry on pose points. Pure functions, no browser APIs, so they are unit-tested.

export interface Point2 {
  x: number;
  y: number;
}

/**
 * The angle at joint `b` formed by a–b–c, in degrees (0–180).
 * E.g. elbow angle = angleAt(shoulder, elbow, wrist); a straight arm is ~180°.
 * `aspect` (frame width / height) corrects for MediaPipe's 0–1 coordinates,
 * which stretch x and y differently on non-square video.
 */
export function angleAt(a: Point2, b: Point2, c: Point2, aspect = 1): number {
  const v1x = (a.x - b.x) * aspect;
  const v1y = a.y - b.y;
  const v2x = (c.x - b.x) * aspect;
  const v2y = c.y - b.y;
  const len = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (len === 0) return NaN;
  const cos = Math.min(1, Math.max(-1, (v1x * v2x + v1y * v2y) / len));
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * How far the segment from `from` to `to` leans away from vertical, in degrees (0–180).
 * 0 means `to` is straight above `from` (image y grows downward).
 */
export function angleFromVertical(from: Point2, to: Point2, aspect = 1): number {
  const dx = (to.x - from.x) * aspect;
  const dy = from.y - to.y;
  if (dx === 0 && dy === 0) return NaN;
  return Math.abs((Math.atan2(dx, dy) * 180) / Math.PI);
}
