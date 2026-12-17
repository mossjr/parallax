/** Value <-> position on a slider track that carries labelled marks. Pure, so it can be tested without a page. */
export interface TrackMark {
  value: number;
}

export interface TrackMap {
  toPos(value: number): number;
  fromPos(pos: number): number;
  /** The mark within `snapWithin` value units, or within `snapPx` pixels on a track `trackPx` wide, nearest first. null when none. */
  snap(value: number, snapWithin: number | undefined, snapPx: number, trackPx: number): number | null;
}

/**
 * evenly: the marks are equally spaced along the track and the value runs piecewise-linearly between them, so a crowded low end
 * (10 to 70 degrees holds four of the six lens marks) is not squeezed into the left fifth. Otherwise the track is linear in the value.
 */
export function trackMap(marksIn: readonly TrackMark[], min: number, max: number, evenly: boolean): TrackMap {
  const marks = [...marksIn].sort((a, b) => a.value - b.value);
  const n = marks.length;
  const clampV = (v: number): number => Math.max(min, Math.min(max, v));
  const toPos = (v: number): number => {
    v = clampV(v);
    if (!evenly || n < 2) return (v - min) / (max - min || 1);
    if (v <= marks[0]!.value) return 0;
    if (v >= marks[n - 1]!.value) return 1;
    let i = 0;
    while (i < n - 2 && v > marks[i + 1]!.value) i++;
    const a = marks[i]!.value;
    const b = marks[i + 1]!.value;
    return (i + (v - a) / (b - a || 1)) / (n - 1);
  };
  const fromPos = (p: number): number => {
    p = Math.max(0, Math.min(1, p));
    if (!evenly || n < 2) return clampV(min + p * (max - min));
    const x = p * (n - 1);
    const i = Math.min(n - 2, Math.floor(x));
    const a = marks[i]!.value;
    const b = marks[i + 1]!.value;
    return clampV(a + (x - i) * (b - a));
  };
  const snap = (v: number, snapWithin: number | undefined, snapPx: number, trackPx: number): number | null => {
    let best: number | null = null;
    let bestD = Infinity;
    for (const m of marks) {
      const dv = Math.abs(m.value - v);
      const dp = Math.abs(toPos(m.value) - toPos(v)) * trackPx;
      if (((snapWithin !== undefined && dv <= snapWithin) || dp <= snapPx) && dp < bestD) {
        best = m.value;
        bestD = dp;
      }
    }
    return best;
  };
  return { toPos, fromPos, snap };
}
