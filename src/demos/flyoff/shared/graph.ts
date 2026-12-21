// Demo 9, shared graph (ARCHITECTURE 6.13.5): axis maps (log or linear), a frame with ticks, and a polyline from sampled arrays. The graph never recomputes physics: the samples come from core
// (standardAtmosphereTable(), the gravity fraction) and are only mapped to pixels here.

export interface AxisMap {
  /** Value to 0..1 along the axis (clamped to a hair outside). */
  at(v: number): number;
  /** The tick values (and their labels) to draw. */
  ticks: { v: number; label: string }[];
}

/** A log axis from `hi` down to `lo` (percent of the sea-level value, 100 down to 0.00001), 0 at the right/hi end. Each tick is a factor of `step` apart. */
export function logAxis(lo: number, hi: number, step = 100): AxisMap {
  const l0 = Math.log10(lo), l1 = Math.log10(hi), span = l1 - l0;
  const ticks: { v: number; label: string }[] = [];
  for (let e = l0; e <= l1 + 1e-9; e += Math.log10(step)) {
    const v = 10 ** e;
    ticks.push({ v, label: `${v >= 1 ? v.toLocaleString("en-US") : trimZeros(v)}%` });
  }
  return { at: (v) => (v > 0 ? (Math.log10(v) - l0) / span : 0), ticks };
}
const trimZeros = (v: number): string => v.toFixed(8).replace(/0+$/, "").replace(/\.$/, "");

/** A linear axis from lo to hi with `n` ticks. */
export function linearAxis(lo: number, hi: number, n: number, unit = "%"): AxisMap {
  const ticks: { v: number; label: string }[] = [];
  for (let i = 0; i <= n; i++) {
    const v = lo + ((hi - lo) * i) / n;
    ticks.push({ v, label: `${v.toLocaleString("en-US")}${unit}` });
  }
  return { at: (v) => (v - lo) / (hi - lo), ticks };
}

export interface GraphRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GraphTheme {
  grid: string;
  axis: string;
  text: string;
  font: string;
}

/** The frame: a box, vertical gridlines at the x ticks and horizontal ones at the y ticks, with their labels (12 px or more). Heights run up from the bottom. */
export function drawGraphFrame(c: CanvasRenderingContext2D, r: GraphRect, xAxis: AxisMap, yTicks: { v: number; label: string }[], yMax: number, th: GraphTheme): void {
  c.save();
  c.strokeStyle = th.grid;
  c.fillStyle = th.text;
  c.font = th.font;
  c.lineWidth = 1;
  c.textBaseline = "top";
  c.textAlign = "center";
  for (const t of xAxis.ticks) {
    const x = r.x + r.w * (1 - xAxis.at(t.v));
    c.beginPath();
    c.moveTo(x, r.y);
    c.lineTo(x, r.y + r.h);
    c.stroke();
    c.fillText(t.label, x, r.y + r.h + 4);
  }
  c.textAlign = "right";
  c.textBaseline = "middle";
  for (const t of yTicks) {
    const y = r.y + r.h * (1 - t.v / yMax);
    c.beginPath();
    c.moveTo(r.x, y);
    c.lineTo(r.x + r.w, y);
    c.stroke();
    c.fillText(t.label, r.x - 6, y);
  }
  c.strokeStyle = th.axis;
  c.strokeRect(r.x, r.y, r.w, r.h);
  c.restore();
}

/** A polyline of (value, height) samples: x by the axis map (hi on the left, as the design draws it: 100 percent at the right), y by height / yMax. Skips samples outside 0..yMax. */
export function drawSeries(c: CanvasRenderingContext2D, r: GraphRect, xAxis: AxisMap, values: ArrayLike<number>, heights: ArrayLike<number>, yMax: number, style: { colour: string; width?: number; dashed?: boolean }): void {
  c.save();
  c.strokeStyle = style.colour;
  c.lineWidth = style.width ?? 2;
  if (style.dashed) c.setLineDash([6, 4]);
  c.beginPath();
  let started = false;
  for (let i = 0; i < values.length; i++) {
    const h = heights[i]!;
    if (h < 0 || h > yMax) continue;
    const x = r.x + r.w * (1 - Math.min(1, Math.max(0, xAxis.at(values[i]!))));
    const y = r.y + r.h * (1 - h / yMax);
    if (!started) { c.moveTo(x, y); started = true; } else c.lineTo(x, y);
  }
  c.stroke();
  c.restore();
}

/** The pixel x of a value on a graph with the axis map (for a cursor dot). */
export const graphX = (r: GraphRect, xAxis: AxisMap, v: number): number => r.x + r.w * (1 - Math.min(1, Math.max(0, xAxis.at(v))));
/** The pixel y of a height on a graph. */
export const graphY = (r: GraphRect, h: number, yMax: number): number => r.y + r.h * (1 - h / yMax);
