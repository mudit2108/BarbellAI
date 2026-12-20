import { describe, expect, it } from "vitest";
import { frameTimesFromTables, readVideoTiming } from "./frameTimes";

// --- tiny MP4 writer, just enough boxes for the parser ---
function u32(n: number) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n);
  return b;
}
function i32(n: number) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setInt32(0, n);
  return b;
}
function concat(...parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
function box(type: string, ...payload: Uint8Array[]) {
  const body = concat(...payload);
  return concat(u32(8 + body.length), new TextEncoder().encode(type), body);
}
const fullHeader = (version = 0) => u32(version << 24);

function track(
  handler: string,
  timescale: number,
  stts: [number, number][],
  opts: { ctts?: [number, number][]; edits?: [duration: number, mediaTime: number][] } = {},
) {
  const hdlr = box("hdlr", fullHeader(), u32(0), new TextEncoder().encode(handler), new Uint8Array(12));
  const mdhd = box("mdhd", fullHeader(), u32(0), u32(0), u32(timescale), u32(0), u32(0));
  const sttsBox = box("stts", fullHeader(), u32(stts.length), ...stts.flatMap(([c, d]) => [u32(c), u32(d)]));
  const cttsBox = opts.ctts
    ? box("ctts", fullHeader(1), u32(opts.ctts.length), ...opts.ctts.flatMap(([c, o]) => [u32(c), i32(o)]))
    : new Uint8Array();
  const edts = opts.edits
    ? box("edts", box("elst", fullHeader(), u32(opts.edits.length), ...opts.edits.flatMap(([d, m]) => [u32(d), i32(m), u32(0x10000)])))
    : new Uint8Array();
  const stbl = box("stbl", sttsBox, cttsBox);
  return box("trak", edts, box("mdia", mdhd, hdlr, box("minf", stbl)));
}

function file(...traks: Uint8Array[]) {
  // ftyp + a big fake mdat before moov, like a phone recording written front to back.
  // mvhd version 0 with a movie timescale of 1000.
  const mvhd = box("mvhd", fullHeader(), u32(0), u32(0), u32(1000), u32(0), new Uint8Array(80));
  return concat(box("ftyp", new TextEncoder().encode("isom"), u32(0)), box("mdat", new Uint8Array(5000)), box("moov", mvhd, ...traks));
}

const reader = (bytes: Uint8Array) => async (offset: number, length: number) => bytes.slice(offset, offset + length);

describe("frameTimesFromTables", () => {
  it("handles a variable frame rate", () => {
    const times = frameTimesFromTables({ timescale: 600, stts: [[2, 20], [1, 21], [1, 19]], ctts: [], edits: [] }, 600);
    expect(times).toEqual([0, 20 / 600, 40 / 600, 61 / 600]);
  });

  it("applies composition offsets and returns frames in display order", () => {
    // Decode order I P B with B displayed before P; the edit skips the 1-tick decoder delay.
    const times = frameTimesFromTables(
      { timescale: 30, stts: [[3, 1]], ctts: [[1, 1], [1, 2], [1, 0]], edits: [{ duration: 100, mediaTime: 1 }] },
      1000,
    );
    expect(times).toEqual([0, 1 / 30, 2 / 30]);
  });

  it("drops frames outside the edit list and joins spliced edits", () => {
    // 10 frames at 10 fps. Edit 1 shows frames 0–1, edit 2 jumps to frame 5 and shows 3 frames.
    const times = frameTimesFromTables(
      { timescale: 10, stts: [[10, 1]], ctts: [], edits: [{ duration: 200, mediaTime: 0 }, { duration: 300, mediaTime: 5 }] },
      1000,
    );
    times.forEach((t, i) => expect(t).toBeCloseTo([0, 0.1, 0.2, 0.3, 0.4][i]));
    expect(times).toHaveLength(5);
  });

  it("shifts frames after an empty edit", () => {
    const times = frameTimesFromTables(
      { timescale: 10, stts: [[2, 1]], ctts: [], edits: [{ duration: 500, mediaTime: -1 }, { duration: 200, mediaTime: 0 }] },
      1000,
    );
    expect(times).toEqual([0.5, 0.6]);
  });
});

describe("readVideoTiming", () => {
  it("finds the video track behind an audio track and after mdat", async () => {
    const bytes = file(
      track("soun", 44100, [[10, 1024]]),
      track("vide", 600, [[3, 20], [1, 21]]),
    );
    const timing = await readVideoTiming(reader(bytes), bytes.length);
    expect(timing.timescale).toBe(600);
    expect(timing.frameTimes).toEqual([0, 20 / 600, 40 / 600, 60 / 600]);
    expect(timing.averageFps).toBeCloseTo(30);
  });

  it("starts at the first non-empty edit", async () => {
    // A decoder delay of 2 ticks plus one priming frame before the edit starts.
    const bytes = file(track("vide", 30, [[4, 1]], { ctts: [[4, 1]], edits: [[100, 2]] }));
    const timing = await readVideoTiming(reader(bytes), bytes.length);
    expect(timing.frameTimes).toEqual([0, 1 / 30, 2 / 30]);
  });

  it("reads fragmented MP4 (as recorded by browsers), with defaults and per-sample values", async () => {
    // moov: one video track (id 1) with empty sample tables, trex default duration 10.
    const tkhd = box("tkhd", fullHeader(), u32(0), u32(0), u32(1), new Uint8Array(68));
    const hdlr = box("hdlr", fullHeader(), u32(0), new TextEncoder().encode("vide"), new Uint8Array(12));
    const mdhd = box("mdhd", fullHeader(), u32(0), u32(0), u32(300), u32(0), u32(0));
    const stbl = box("stbl", box("stts", fullHeader(), u32(0)));
    const trak = box("trak", tkhd, box("mdia", mdhd, hdlr, box("minf", stbl)));
    const trex = box("trex", fullHeader(), u32(1), u32(1), u32(10), u32(0), u32(0));
    const mvhd = box("mvhd", fullHeader(), u32(0), u32(0), u32(1000), u32(0), new Uint8Array(80));
    const moov = box("moov", mvhd, trak, box("mvex", trex));
    // Fragment 1: 2 samples using the default duration (tfhd flags 0, trun flags 0).
    const moof1 = box("moof", box("traf", box("tfhd", u32(0), u32(1)), box("tfdt", fullHeader(), u32(0)), box("trun", u32(0), u32(2))));
    // Fragment 2: per-sample durations (0x100) and signed composition offsets (0x800, version 1).
    const trun2 = box("trun", u32((1 << 24) | 0x100 | 0x800), u32(2), u32(11), i32(0), u32(9), i32(0));
    const moof2 = box("moof", box("traf", box("tfhd", u32(0), u32(1)), box("tfdt", fullHeader(), u32(20)), trun2));
    const bytes = concat(box("ftyp", new Uint8Array(8)), moov, moof1, box("mdat", new Uint8Array(100)), moof2, box("mdat", new Uint8Array(100)));
    const timing = await readVideoTiming(reader(bytes), bytes.length);
    expect(timing.frameTimes).toEqual([0, 10 / 300, 20 / 300, 31 / 300]);
  });

  it("rejects files without a moov box", async () => {
    const bytes = box("ftyp", new Uint8Array(8));
    await expect(readVideoTiming(reader(bytes), bytes.length)).rejects.toThrow(/moov/);
  });
});
