// Demo 9, shared drawing helpers: the arrow rule (ARCHITECTURE 6.13.3, D90). Within one picture every arrow shares one px-per-unit, so the lengths are in exactly the ratio of the values, or the arrow
// says so: a clamped arrow sets `clamped`, an arrow too short to see sets `tooSmall` and is still drawn (a hairline with a head) beside a dashed, magnified twin at a stated factor, 1, 2 or 5 times 10^n.
// Nothing is clamped or magnified silently. Pure (no DOM): the canvas drawing below only takes a context.

export interface ArrowLayout {
  /** The drawn length, px. Equal to value * pxPerUnit unless `clamped`. */
  lenPx: number;
  /** The true length was longer than `maxPx` and was cut to it. */
  clamped: boolean;
  /** The true length is under `minVisiblePx`: it is drawn anyway, as a hairline, and the card says so. */
  tooSmall: boolean;
}
export function arrowLayout(value: number, pxPerUnit: number, opts: { maxPx: number; minVisiblePx?: number }): ArrowLayout {
  const minVisible = opts.minVisiblePx ?? 1.5;
  const len = Math.abs(value) * pxPerUnit;
  const clamped = len > opts.maxPx;
  return { lenPx: clamped ? opts.maxPx : len, clamped, tooSmall: len < minVisible };
}

/** Snap a factor up to the next 1, 2 or 5 times a power of ten (1, 2, 5, 10, 20, 50, 100, ...). */
export function snapFactorUp(x: number): number {
  if (!(x > 1)) return 1;
  const e = Math.floor(Math.log10(x) + 1e-12);
  const base = 10 ** e;
  for (const m of [1, 2, 5, 10]) if (m * base >= x * (1 - 1e-12)) return m * base;
  return 10 * base;
}

/** The magnified twin of an arrow: the snapped factor that brings its true length to at least `targetMinPx` (about 40 px). 1 when the true length is already that long: no twin is needed. */
export function magnifyFactor(truePx: number, targetMinPx = 40): number {
  if (!(truePx > 0) || truePx >= targetMinPx) return 1;
  return snapFactorUp(targetMinPx / truePx);
}

/** "x200", "x1,000" for a factor. */
export function factorText(f: number): string {
  return `\u00d7${f.toLocaleString("en-US")}`;
}

export interface ArrowStyle {
  colour: string;
  width?: number;
  dashed?: boolean;
  /** Draw the head as an outline (the magnified twin). */
  hollow?: boolean;
  head?: number;
}

/** A line with a head from (x0, y0) toward (x1, y1). Lengths under 1 px still draw the head so a hairline stays visible. */
export function drawArrow(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, s: ArrowStyle): void {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
  const ux = len > 1e-9 ? dx / len : 1, uy = len > 1e-9 ? dy / len : 0;
  const head = s.head ?? 8;
  c.save();
  c.strokeStyle = s.colour;
  c.fillStyle = s.colour;
  c.lineWidth = s.width ?? 2;
  c.lineCap = "round";
  if (s.dashed) c.setLineDash([5, 4]);
  const bodyEnd = Math.max(0, len - (len > head * 1.4 ? head * 0.7 : 0));
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x0 + ux * bodyEnd, y0 + uy * bodyEnd);
  c.stroke();
  c.setLineDash([]);
  // the head
  const hx = x0 + ux * len, hy = y0 + uy * len, hl = Math.min(head, Math.max(5, len * 0.6)), hw = hl * 0.55;
  c.beginPath();
  c.moveTo(hx, hy);
  c.lineTo(hx - ux * hl + -uy * hw, hy - uy * hl + ux * hw);
  c.lineTo(hx - ux * hl - -uy * hw, hy - uy * hl - ux * hw);
  c.closePath();
  if (s.hollow) c.stroke();
  else c.fill();
  c.restore();
}
