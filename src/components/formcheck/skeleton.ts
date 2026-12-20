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
