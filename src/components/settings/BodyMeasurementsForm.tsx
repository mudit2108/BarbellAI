"use client";

// Settings → Body measurements: height, plus segment lengths estimated from it that the user can
// replace with measured values. Used by form check to report cm and m/s.
import { useEffect, useState } from "react";
import { Badge, Button, Card, Field, Input } from "@/components/ui";
import { SEGMENT_IDS, SEGMENT_LABELS, SEGMENT_RATIOS, type SegmentId } from "@/lib/formcheck/body";
import { getBodyMeasurements, saveBodyMeasurements } from "@/lib/firestore/userProfile";

const toNumber = (s: string) => {
  const n = parseFloat(s);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

export function BodyMeasurementsForm({ uid }: { uid: string }) {
  const [height, setHeight] = useState("");
  const [segments, setSegments] = useState<Partial<Record<SegmentId, string>>>({});
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "saved" | "error">("loading");

  useEffect(() => {
    getBodyMeasurements(uid)
      .then((body) => {
        setHeight(body?.heightCm ? String(body.heightCm) : "");
        setSegments(Object.fromEntries(Object.entries(body?.segmentsCm ?? {}).map(([k, v]) => [k, String(v)])));
        setStatus("idle");
      })
      .catch(() => setStatus("error"));
  }, [uid]);

  const heightCm = toNumber(height);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setStatus("saving");
    try {
      await saveBodyMeasurements(uid, {
        heightCm,
        segmentsCm: Object.fromEntries(SEGMENT_IDS.map((id) => [id, toNumber(segments[id] ?? "")])),
      });
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }

  return (
    <Card as="form" onSubmit={handleSave} className="flex flex-col gap-3.5">
      <Field
        label="Height (cm)"
        htmlFor="body-height"
        hint="Needed for distances in cm and speeds in m/s. Without it, form check shows relative values."
      >
        <Input
          id="body-height"
          inputMode="decimal"
          value={height}
          onChange={(e) => {
            setHeight(e.target.value);
            setStatus("idle");
          }}
          placeholder="e.g. 178"
          disabled={status === "loading"}
        />
      </Field>

      <details className="group">
        <summary className="cursor-pointer text-sm text-fg-2 select-none">
          Segment lengths <span className="text-muted">(optional: estimated from height)</span>
        </summary>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {SEGMENT_IDS.map((id) => {
            const measured = toNumber(segments[id] ?? "");
            const estimate = heightCm ? Math.round(SEGMENT_RATIOS[id] * heightCm * 10) / 10 : undefined;
            return (
              <Field
                key={id}
                label={`${SEGMENT_LABELS[id]} (cm)`}
                htmlFor={`segment-${id}`}
                aside={
                  measured ? <Badge tone="accent">Measured</Badge> : estimate ? <Badge tone="neutral">Estimated</Badge> : null
                }
              >
                <Input
                  id={`segment-${id}`}
                  inputMode="decimal"
                  value={segments[id] ?? ""}
                  onChange={(e) => {
                    setSegments((s) => ({ ...s, [id]: e.target.value }));
                    setStatus("idle");
                  }}
                  placeholder={estimate ? String(estimate) : "–"}
                />
              </Field>
            );
          })}
        </div>
        <p className="mt-2 text-xs leading-[17px] text-muted">
          Measured values help only a little: the pose points don&apos;t sit exactly where a tape would. Leave blank to use
          the estimate.
        </p>
      </details>

      <div className="flex items-center gap-3">
        <Button type="submit" variant="soft" disabled={status === "loading"} loading={status === "saving"}>
          {status === "saving" ? "Saving…" : "Save measurements"}
        </Button>
        {status === "saved" && <span className="text-sm text-accent-bright">Saved</span>}
        {status === "error" && <span className="text-sm text-pink">Couldn&apos;t save. Try again.</span>}
      </div>
    </Card>
  );
}
