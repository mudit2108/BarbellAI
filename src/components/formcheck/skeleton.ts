// Draws a pose skeleton on a 2D canvas. Shared by the playback overlay and the live camera check.

// MediaPipe pose connections (face omitted: it isn't used for lifting).
export const BONES: [number, number][] = [
  [11, 12], [11, 23], [12, 24], [23, 24], // torso
  [11, 13], [13, 15], [12, 14], [14, 16], // arms
  [15, 17], [15, 19], [16, 18], [16, 20], // hands
  [23, 25], [25, 27], [24, 26], [26, 28], // legs
  [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32], // feet
];
export const JOINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

export const TEAL = "#2DD4BF";
export const AMBER = "#F5B841";
export const PINK = "#FF7AA2";
export const VIOLET = "#C4B5FD";
const LIGHT = "#F2F4F7";
const CANVAS = "#0E1116";

/**
 * `points` are in 0–1 picture coordinates (null = not seen); `box` is where the picture sits
 * on the canvas, in CSS pixels.
 */
export function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  points: ({ x: number; y: number } | null | undefined)[],
  box: { x: number; y: number; width: number; height: number },
  { color = TEAL, alpha = 1, lineWidth = 3 }: { color?: string; alpha?: number; lineWidth?: number } = {},
) {
  const at = (i: number) => {
    const p = points[i];
    return p ? { x: box.x + p.x * box.width, y: box.y + p.y * box.height } : null;
  };
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "round";
  ctx.strokeStyle = color;
  for (const [a, b] of BONES) {
    const pa = at(a);
    const pb = at(b);
    if (!pa || !pb) continue;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }
  ctx.fillStyle = CANVAS;
  for (const i of JOINTS) {
    const p = at(i);
    if (!p) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, lineWidth + 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Where a picture of size (w, h) sits inside a box of (bw, bh) with object-fit: contain or cover. */
export function fitPicture(w: number, h: number, bw: number, bh: number, fit: "contain" | "cover" = "contain") {
  const scale = fit === "contain" ? Math.min(bw / w, bh / h) : Math.max(bw / w, bh / h);
  const width = w * scale;
  const height = h * scale;
  return { x: (bw - width) / 2, y: (bh - height) / 2, width, height };
}

type Box = { x: number; y: number; width: number; height: number };
type Pt = { x: number; y: number } | null | undefined;

/** Colour for a graded value: ok teal, close amber, fix pink, ungraded light. */
export function levelColor(level: string | undefined) {
  return level === "ok" || level === "variant" ? TEAL : level === "borderline" ? AMBER : level === "error" ? PINK : LIGHT;
}

/**
 * Draws the angle at b (between b→a and b→c) as an arc with its value in degrees.
 * Points are 0–1 picture coordinates; the angle is measured in true proportions.
 */
export function drawAngle(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, c: Pt, box: Box, color: string) {
  if (!a || !b || !c) return;
  const to = (p: { x: number; y: number }) => ({ x: box.x + p.x * box.width, y: box.y + p.y * box.height });
  const [pa, pb, pc] = [to(a), to(b), to(c)];
  const a1 = Math.atan2(pa.y - pb.y, pa.x - pb.x);
  const a2 = Math.atan2(pc.y - pb.y, pc.x - pb.x);
  let sweep = a2 - a1;
  while (sweep > Math.PI) sweep -= 2 * Math.PI;
  while (sweep < -Math.PI) sweep += 2 * Math.PI;
  const degrees = Math.round((Math.abs(sweep) * 180) / Math.PI);
  const radius = Math.max(14, Math.min(28, box.height * 0.035));
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(pb.x, pb.y, radius, a1, a1 + sweep, sweep < 0);
  ctx.stroke();
  // Label just outside the arc, on the bisector, on the open side of the angle.
  const mid = a1 + sweep / 2 + Math.PI;
  const lx = pb.x + Math.cos(mid) * (radius + 16);
  const ly = pb.y + Math.sin(mid) * (radius + 16);
  ctx.font = "600 13px ui-sans-serif, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(14,17,22,0.85)";
  ctx.strokeText(`${degrees}°`, lx, ly);
  ctx.fillStyle = color;
  ctx.fillText(`${degrees}°`, lx, ly);
  ctx.restore();
}

/** The bar's recent path: older points fade out. `trail` is oldest first, the last point is now. */
export function drawBarPath(ctx: CanvasRenderingContext2D, trail: Pt[], box: Box) {
  const pts = trail.map((p) => (p ? { x: box.x + p.x * box.width, y: box.y + p.y * box.height } : null));
  ctx.save();
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1];
    const q = pts[i];
    if (!p || !q) continue;
    ctx.globalAlpha = (i / pts.length) ** 1.5;
    ctx.strokeStyle = VIOLET;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
  }
  const now = pts[pts.length - 1];
  if (now) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = VIOLET;
    ctx.strokeStyle = CANVAS;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(now.x, now.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
