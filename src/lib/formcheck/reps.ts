// Splits a movement signal into reps. Pure logic, unit-tested.

export interface RepWindow {
  /** Frame index where the rep starts (leaving the top). */
  start: number;
  /** Frame index of the deepest point. */
  bottom: number;
  /** Frame index where the rep ends (back at the top). */
  end: number;
}

export interface RepOptions {
  /** How far the signal must go (from the top, 0) to count as a rep. */
  minDepth: number;
  /** Below this the lifter is "at the top": a rep starts when leaving it and ends when back. */
  topLevel: number;
}

/**
 * Finds reps in `depth`: 0 at the top position, rising as the lifter goes down (NaN = unknown).
 * A rep is a stretch that leaves the top, goes deeper than `minDepth`, and comes back to the top.
 * Small wobbles never reach `minDepth`, so they don't count; a rep cut off by the end of the
 * clip, or by a long tracking gap, is left out rather than guessed.
 */
export function detectReps(depth: number[], { minDepth, topLevel }: RepOptions): RepWindow[] {
  const reps: RepWindow[] = [];
  const atTop = (k: number) => depth[k] <= topLevel; // false for NaN (unknown)
  let i = 0;
  while (i < depth.length) {
    if (!(depth[i] > minDepth)) {
      i++;
      continue;
    }
    // Back to the last frame at the top, and forward to the first one back at the top.
    // Unknown (NaN) frames stop both walks, which leaves the rep out.
    let start = i;
    while (start > 0 && depth[start - 1] > topLevel) start--;
    let end = i;
    while (end < depth.length && depth[end] > topLevel) end++;
    start -= 1;
    if (start >= 0 && atTop(start) && end < depth.length && atTop(end)) {
      // The top band is generous, so stretch the rep out to where the movement really starts and
      // stops: back while the hips were still higher, forward while they're still rising.
      const floor = reps.length ? reps[reps.length - 1].end : 0;
      while (start > floor && depth[start - 1] < depth[start]) start--;
      while (end + 1 < depth.length && depth[end + 1] < depth[end]) end++;
      let bottom = start;
      for (let k = start; k <= end; k++) if (depth[k] > depth[bottom]) bottom = k;
      reps.push({ start, bottom, end });
    }
    i = end + 1;
  }
  return reps;
}
