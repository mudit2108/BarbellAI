"use client";

// "Camera placement" card on a form check result: where the phone was, where it should go, and
// what to change next time. Works from a CameraReview, so it renders for saved checks too.
import clsx from "clsx";
import { memo, useId } from "react";
import { Badge, Card, type BadgeTone } from "@/components/ui";
import { CheckIcon } from "@/components/ui/icons";
import type { CameraReview } from "@/lib/formcheck/cameraReview";

const VERDICT: Record<CameraReview["verdict"], { tone: BadgeTone; text: string }> = {
  good: { tone: "accent", text: "Good spot" },
  fair: { tone: "amber", text: "Could be better" },
  poor: { tone: "pink", text: "Affected the results" },
};

const label = "text-[13px] font-semibold tracking-[0.8px] text-muted uppercase";
const TEAL = "#2dd4bf";
const AMBER = "#f5b841";
const LINE = "#333b47";
const MUTED = "#a3acb9";

/** Rounds SVG coordinates: the server and browser can disagree on the last digits of Math.tan. */
const n = (x: number) => Math.round(x * 10) / 10;

/** Hip height as a share of standing height. */
const HIP = 0.53;

interface Estimates {
  heightM: number;
  yours: { distance: number; height: number } | null;
  ideal: { distance: number; height: number };
}

/** Where the phone was and should be, in metres, from what the picture showed. */
function estimates(review: CameraReview): Estimates {
  const H = review.heightM;
  const ideal = { distance: review.idealDistanceM ?? 2.2, height: HIP * H };
  let yours: Estimates["yours"] = null;
  if (review.distanceM !== null && review.hipY !== null && review.heightInFrame) {
    // With the phone upright, the picture's middle is level with the camera: hips below the
    // middle mean the camera was above the hips, by that share of the frame's real height.
    const frameHeightM = H / review.heightInFrame;
    const height = Math.min(2.2, Math.max(0.05, HIP * H + (review.hipY - 0.5) * frameHeightM));
    yours = { distance: review.distanceM, height };
  }
  return { heightM: H, yours, ideal };
}

function Phone({ x, y, color, dashed }: { x: number; y: number; color: string; dashed?: boolean }) {
  return (
    <g>
      <line x1={x} y1={y + 9} x2={x} y2={170} stroke={color} strokeWidth={1.5} strokeDasharray={dashed ? "3 3" : undefined} />
      <rect x={x - 4} y={y - 9} width={8} height={18} rx={2} fill={dashed ? "none" : color} stroke={color} strokeWidth={1.5} strokeDasharray={dashed ? "3 2" : undefined} />
    </g>
  );
}

/** Side elevation: the lifter on the right, the phone where it was and where it should go. */
function SideDiagram({ review, est }: { review: CameraReview; est: Estimates }) {
  const clipId = useId();
  const W = 320;
  const floor = 170;
  const lifterX = 280;
  const maxDist = Math.max(3, (est.yours?.distance ?? 0) + 0.4, est.ideal.distance + 0.4);
  const mx = (lifterX - 24) / maxDist; // px per metre, horizontally
  const my = Math.min(mx, 140 / Math.max(est.heightM, est.yours?.height ?? 0, 1)); // px per metre, vertically
  const H = est.heightM * my;
  const toX = (d: number) => lifterX - d * mx;
  const toY = (h: number) => floor - h * my;
  // A standing figure (side-on): head, torso, leg, arm.
  const hip = floor - HIP * H;
  const shoulder = floor - 0.82 * H;
  const head = floor - 0.93 * H;
  const fovHalf = Math.atan(review.verticalFov / 2);

  const wedge = (x: number, y: number, color: string, dashed?: boolean) => {
    const reach = lifterX + 30 - x;
    const top = { x: n(x + reach), y: n(y - reach * Math.tan(fovHalf)) };
    const bottom = { x: n(x + reach), y: n(y + reach * Math.tan(fovHalf)) };
    return (
      <g>
        {!dashed && <path d={`M${n(x)},${n(y)} L${top.x},${top.y} L${bottom.x},${bottom.y} Z`} fill={color} fillOpacity={0.1} />}
        <path
          d={`M${top.x},${top.y} L${n(x)},${n(y)} L${bottom.x},${bottom.y}`}
          fill="none"
          stroke={color}
          strokeOpacity={dashed ? 0.6 : 0.4}
          strokeDasharray={dashed ? "3 3" : undefined}
        />
      </g>
    );
  };

  const ideal = { x: toX(est.ideal.distance), y: toY(est.ideal.height) };
  const yours = est.yours ? { x: toX(est.yours.distance), y: toY(est.yours.height) } : null;
  const moved = yours && (Math.abs(yours.x - ideal.x) > 8 || Math.abs(yours.y - ideal.y) > 8);

  return (
    <svg viewBox={`0 0 ${W} 200`} className="w-full" role="img" aria-label="Side view of where the phone was and where to put it">
      <defs>
        <clipPath id={clipId}>
          <rect x={0} y={0} width={W} height={floor} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        {yours && moved && wedge(yours.x, yours.y, AMBER, true)}
        {wedge(ideal.x, ideal.y, TEAL)}
      </g>
      <line x1={0} y1={floor} x2={W} y2={floor} stroke={LINE} strokeWidth={1.5} />
      {/* Lifter */}
      <g stroke="#d5dae1" strokeWidth={3} strokeLinecap="round" fill="none">
        <circle cx={lifterX} cy={head} r={0.07 * H} fill="#d5dae1" stroke="none" />
        <line x1={lifterX} y1={shoulder} x2={lifterX} y2={hip} />
        <line x1={lifterX} y1={hip} x2={lifterX - 2} y2={floor - 0.28 * H} />
        <line x1={lifterX - 2} y1={floor - 0.28 * H} x2={lifterX} y2={floor - 2} />
        <line x1={lifterX} y1={shoulder + 4} x2={lifterX + 2} y2={hip - 2} />
        <line x1={lifterX - 6} y1={floor - 1} x2={lifterX + 10} y2={floor - 1} />
      </g>
      {/* Hip-height guide */}
      <line x1={ideal.x} y1={hip} x2={lifterX - 8} y2={hip} stroke={TEAL} strokeOpacity={0.5} strokeDasharray="2 4" />
      {yours && moved && <Phone x={yours.x} y={yours.y} color={AMBER} dashed />}
      <Phone x={ideal.x} y={ideal.y} color={TEAL} />
      {/* Distance labels */}
      <text x={ideal.x} y={floor + 16} textAnchor="middle" fontSize={11} fill={TEAL}>
        {est.ideal.distance.toFixed(1)} m
      </text>
      {yours && moved && Math.abs(yours.x - ideal.x) > 34 && (
        <text x={yours.x} y={floor + 16} textAnchor="middle" fontSize={11} fill={AMBER}>
          {est.yours!.distance.toFixed(1)} m
        </text>
      )}
      <text x={lifterX} y={floor + 16} textAnchor="middle" fontSize={11} fill={MUTED}>
        you
      </text>
    </svg>
  );
}

/** Top-down: which way the lifter faced, and where the camera was around them. */
function TopDiagram({ review }: { review: CameraReview }) {
  const cx = 110;
  const cy = 100;
  const R = 74;
  const ideal = review.view === "side" ? 0 : 90; // degrees from the lifter's side
  const yours = review.angleOff ?? ideal;
  const off = Math.abs(yours - ideal);
  // 0° = camera on the lifter's left side (screen left), 90° = in front (screen bottom).
  const at = (deg: number, r = R) => {
    const a = Math.PI - (deg * Math.PI) / 180;
    return { x: n(cx + r * Math.cos(a)), y: n(cy + r * Math.sin(a)) };
  };
  const pIdeal = at(ideal);
  const pYours = at(yours);
  const arc = (from: number, to: number, r: number) => {
    const a = at(from, r);
    const b = at(to, r);
    return `M${n(a.x)},${n(a.y)} A${r},${r} 0 0 ${to > from ? 0 : 1} ${n(b.x)},${n(b.y)}`;
  };
  const cam = (p: { x: number; y: number }, color: string, dashed?: boolean) => {
    const angle = n((Math.atan2(cy - p.y, cx - p.x) * 180) / Math.PI);
    return (
      <g transform={`translate(${p.x},${p.y}) rotate(${angle})`}>
        <rect x={-6} y={-9} width={12} height={18} rx={2.5} fill={dashed ? "#171b22" : color} stroke={color} strokeWidth={1.5} strokeDasharray={dashed ? "3 2" : undefined} />
        <line x1={6} y1={0} x2={18} y2={0} stroke={color} strokeWidth={1.5} strokeDasharray={dashed ? "2 2" : undefined} />
      </g>
    );
  };
  return (
    <svg viewBox="0 0 220 200" className="w-full max-w-[260px]" role="img" aria-label="Top view of the camera angle">
      <circle cx={cx} cy={cy} r={R} fill="none" stroke={LINE} strokeDasharray="2 5" />
      {off >= 12 && <path d={arc(ideal, yours, R - 18)} fill="none" stroke={AMBER} strokeWidth={1.5} />}
      {off >= 12 && (
        <text {...at((ideal + yours) / 2, R - 32)} textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight={600} fill={AMBER}>
          {Math.round(off)}°
        </text>
      )}
      {/* Lifter from above, facing down the page: shoulders, head with a nose, and an arrow. */}
      <rect x={cx - 22} y={cy - 7} width={44} height={14} rx={7} fill="#8a93a0" />
      <circle cx={cx} cy={cy + 1} r={8} fill="#d5dae1" />
      <path d={`M${cx - 3},${cy + 8} L${cx},${cy + 12} L${cx + 3},${cy + 8} Z`} fill="#d5dae1" />
      <path d={`M${cx},${cy + 18} L${cx},${cy + 32} M${cx - 4},${cy + 28} L${cx},${cy + 32} L${cx + 4},${cy + 28}`} fill="none" stroke={MUTED} strokeWidth={1.5} strokeLinecap="round" />
      <text x={cx} y={cy + 44} textAnchor="middle" fontSize={10} fill={MUTED}>
        facing
      </text>
      {off >= 12 && cam(pYours, AMBER, true)}
      {cam(pIdeal, TEAL)}
    </svg>
  );
}

function Legend({ showYours }: { showYours: boolean }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-sm bg-accent" /> Put the phone here
      </span>
      {showYours && (
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm border border-dashed border-amber" /> Where it was (estimated)
        </span>
      )}
    </div>
  );
}

export const CameraPlacement = memo(function CameraPlacement({ review }: { review: CameraReview }) {
  const est = estimates(review);
  const verdict = VERDICT[review.verdict];
  const angleOff = review.angleOff === null ? null : review.view === "side" ? review.angleOff : 90 - review.angleOff;
  const moved =
    (angleOff !== null && angleOff >= 12) ||
    (est.yours !== null && (Math.abs(est.yours.distance - est.ideal.distance) > 0.2 || Math.abs(est.yours.height - est.ideal.height) > 0.15));

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <span className={label}>Camera placement</span>
        <Badge tone={verdict.tone}>{verdict.text}</Badge>
      </div>
      <Card className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] sm:items-center">
          <figure className="flex flex-col gap-1.5">
            <figcaption className="text-xs font-semibold text-fg-3">From the side</figcaption>
            <SideDiagram review={review} est={est} />
          </figure>
          <figure className="flex flex-col items-center gap-1.5 sm:items-start">
            <figcaption className="text-xs font-semibold text-fg-3">From above</figcaption>
            <TopDiagram review={review} />
          </figure>
        </div>
        <Legend showYours={moved} />
        <p className="text-sm text-fg-3">
          {review.view === "side" ? "Side-on" : "Front-on"}, phone upright at about hip height, roughly{" "}
          {est.ideal.distance.toFixed(1)} m away
          {review.heightInFrame !== null && (
            <> so you fill about {Math.round(review.targetHeightInFrame * 100)}% of the frame (this clip: {Math.round(review.heightInFrame * 100)}%)</>
          )}
          .
        </p>

        {review.fixes.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-accent-bright">
            <CheckIcon size={16} /> This was a good spot. Film from the same place next time.
          </p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {review.fixes.map((fix) => (
              <li key={fix.id} className="flex gap-3">
                <span
                  aria-hidden="true"
                  className={clsx("mt-1.5 size-2 shrink-0 rounded-full", fix.severity === "major" ? "bg-pink" : "bg-amber")}
                />
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-semibold">{fix.title}</span>
                  <span className="text-[13px] leading-[19px] text-muted">{fix.detail}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted">
          Distances and camera height are estimates from the picture, assuming the phone&apos;s main camera with no zoom
          {review.heightKnown ? "" : " and a lifter about 1.7 m tall (add your height in Settings)"}.
        </p>
      </Card>
    </section>
  );
});
