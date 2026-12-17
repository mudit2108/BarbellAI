// Reads the exact time of every video frame from an MP4/MOV file's timing tables.
// Phones record at a slightly uneven frame rate, so speeds and durations must use real
// frame times rather than "frame number / 30". Pure parsing, no browser APIs: the caller
// supplies a `read(offset, length)` function (a File/Blob slice in the browser, a Buffer in tests).

export type ReadBytes = (offset: number, length: number) => Promise<Uint8Array>;

export interface VideoTiming {
  /** Presentation time of each frame in seconds, ascending, starting near 0. */
  frameTimes: number[];
  /** Media timescale (ticks per second) of the video track. */
  timescale: number;
  /** Average frames per second over the clip. */
  averageFps: number;
}

interface Box {
  type: string;
  /** Offset of the box's payload (after the header). */
  start: number;
  /** Offset just past the end of the box. */
  end: number;
}

const CONTAINERS = new Set(["moov", "trak", "mdia", "minf", "stbl", "edts"]);

function fourcc(bytes: Uint8Array, at: number) {
  return String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
}

function view(bytes: Uint8Array) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/** Reads a 64-bit unsigned value as a JS number (exact up to 2^53, plenty for file offsets). */
function u64(dv: DataView, at: number) {
  return dv.getUint32(at) * 2 ** 32 + dv.getUint32(at + 4);
}

/** Lists the boxes in bytes[start, end), where `base` is the file offset of bytes[0]. */
function childBoxes(bytes: Uint8Array, start: number, end: number, base = 0): Box[] {
  const dv = view(bytes);
  const boxes: Box[] = [];
  let at = start;
  while (at + 8 <= end) {
    let size = dv.getUint32(at);
    const type = fourcc(bytes, at + 4);
    let header = 8;
    if (size === 1) {
      size = u64(dv, at + 8);
      header = 16;
    } else if (size === 0) {
      size = end - at;
    }
    if (size < header || at + size > end) break; // truncated or corrupt: stop rather than misread
    boxes.push({ type, start: base + at + header, end: base + at + size });
    at += size;
  }
  return boxes;
}

/** Finds the top-level `moov` box without reading the (usually huge) media data. */
async function readMoov(read: ReadBytes, fileSize: number): Promise<Uint8Array> {
  let at = 0;
  while (at + 8 <= fileSize) {
    const head = await read(at, Math.min(16, fileSize - at));
    const dv = view(head);
    let size = dv.getUint32(0);
    const type = fourcc(head, 4);
    if (size === 1) size = u64(dv, 8);
    else if (size === 0) size = fileSize - at;
    if (size < 8) break;
    if (type === "moov") return read(at, size);
    at += size;
  }
  throw new Error("No moov box: not an MP4/MOV file, or it is truncated");
}

interface TrackTables {
  handler: string;
  timescale: number;
  stts: Array<[count: number, delta: number]>;
  ctts: Array<[count: number, offset: number]>;
  /** Edit list: which parts of the media play, in order. Empty means "play everything". */
  edits: Edit[];
}

export interface Edit {
  /** Length of this edit in movie ticks (mvhd timescale). */
  duration: number;
  /** Where in the media this edit starts, in track ticks; -1 for an empty edit (a pause). */
  mediaTime: number;
}

function parseTrack(moov: Uint8Array, trak: Box): TrackTables {
  const dv = view(moov);
  const tables: TrackTables = { handler: "", timescale: 0, stts: [], ctts: [], edits: [] };

  const walk = (start: number, end: number) => {
    for (const box of childBoxes(moov, start, end)) {
      if (CONTAINERS.has(box.type)) {
        walk(box.start, box.end);
        continue;
      }
      const p = box.start;
      const version = moov[p];
      switch (box.type) {
        case "hdlr":
          // QuickTime files have a second hdlr inside minf (a data handler such as "alis");
          // the track type comes from the first one, in mdia.
          if (!tables.handler) tables.handler = fourcc(moov, p + 8);
          break;
        case "mdhd":
          tables.timescale = version === 1 ? dv.getUint32(p + 20) : dv.getUint32(p + 12);
          break;
        case "stts": {
          const n = dv.getUint32(p + 4);
          for (let i = 0; i < n; i++) {
            tables.stts.push([dv.getUint32(p + 8 + i * 8), dv.getUint32(p + 12 + i * 8)]);
          }
          break;
        }
        case "ctts": {
          const n = dv.getUint32(p + 4);
          for (let i = 0; i < n; i++) {
            const at = p + 8 + i * 8;
            // Version 1 offsets are signed; many version-0 writers also store negatives.
            tables.ctts.push([dv.getUint32(at), dv.getInt32(at + 4)]);
          }
          break;
        }
        case "elst": {
          const n = dv.getUint32(p + 4);
          for (let i = 0; i < n; i++) {
            tables.edits.push(
              version === 1
                ? { duration: u64(dv, p + 8 + i * 20), mediaTime: Number(dv.getBigInt64(p + 8 + i * 20 + 8)) }
                : { duration: dv.getUint32(p + 8 + i * 12), mediaTime: dv.getInt32(p + 8 + i * 12 + 4) },
            );
          }
          break;
        }
      }
    }
  };
  walk(trak.start, trak.end);
  return tables;
}

/**
 * Turns a track's stts/ctts/edit tables into sorted presentation times in seconds.
 * The edit list decides which frames are shown and when: frames outside every edit
 * (e.g. decoder priming frames before the first edit) are dropped.
 */
export function frameTimesFromTables(t: Omit<TrackTables, "handler">, movieTimescale: number): number[] {
  const ticks: number[] = [];
  let decodeTime = 0;
  for (const [count, delta] of t.stts) {
    for (let i = 0; i < count; i++) {
      ticks.push(decodeTime);
      decodeTime += delta;
    }
  }
  let sample = 0;
  for (const [count, offset] of t.ctts) {
    for (let i = 0; i < count && sample < ticks.length; i++) ticks[sample++] += offset;
  }
  const sorted = ticks.sort((a, b) => a - b);
  if (t.edits.length === 0) return sorted.map((tick) => (tick - sorted[0]) / t.timescale);

  const times: number[] = [];
  let movieTime = 0; // seconds, where the current edit starts in the presentation
  for (const edit of t.edits) {
    const length = edit.duration / movieTimescale;
    if (edit.mediaTime >= 0) {
      const from = edit.mediaTime;
      // A zero-length edit (written by some muxers) means "to the end of the media".
      const to = edit.duration > 0 ? from + length * t.timescale : Infinity;
      for (const tick of sorted) {
        if (tick >= from && tick < to) times.push(movieTime + (tick - from) / t.timescale);
      }
    }
    movieTime += length;
  }
  return times.sort((a, b) => a - b);
}

function mvhdTimescale(moov: Uint8Array): number {
  const mvhd = childBoxes(moov, 8, moov.length).find((b) => b.type === "mvhd");
  if (!mvhd) return 0;
  return view(moov).getUint32(mvhd.start + (moov[mvhd.start] === 1 ? 20 : 12));
}

export async function readVideoTiming(read: ReadBytes, fileSize: number): Promise<VideoTiming> {
  const moov = await readMoov(read, fileSize);
  const traks = childBoxes(moov, 8, moov.length).filter((b) => b.type === "trak");
  const video = traks.map((trak) => parseTrack(moov, trak)).find((t) => t.handler === "vide");
  if (!video || !video.timescale || video.stts.length === 0) {
    throw new Error("No video track with timing tables found");
  }
  const frameTimes = frameTimesFromTables(video, mvhdTimescale(moov) || video.timescale);
  const span = frameTimes.length > 1 ? frameTimes[frameTimes.length - 1] - frameTimes[0] : 0;
  return {
    frameTimes,
    timescale: video.timescale,
    averageFps: span > 0 ? (frameTimes.length - 1) / span : 0,
  };
}

/** Browser helper: reads timing straight from a picked File without loading it all into memory. */
export function readVideoTimingFromBlob(file: Blob): Promise<VideoTiming> {
  return readVideoTiming(
    async (offset, length) => new Uint8Array(await file.slice(offset, offset + length).arrayBuffer()),
    file.size,
  );
}
