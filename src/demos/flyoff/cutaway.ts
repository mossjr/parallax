// Demo 9, the Spin picture (ARCHITECTURE 6.13.3): a slice through the planet seen from the side, the axis vertical, people at the equator, 45 degrees and the pole, each with a gravity arrow and the push
// from the spin. Arrows share ONE scale (shared/arrows.ts): the push at today's spin is a hairline with a head plus a dashed, hollow, magnified twin at a stated factor. Pure drawing: it takes numbers and a canvas.
// The same file draws the flat model's two pictures (6.13.6): the stationary disc (no push, one stated upward arrow) and the spinning what-if (horizontal push, growing with the radius).
import type { Planet, SpinPush } from "../../core/flyoff";
import { liftOffHalfWidthDeg, spinPush, surfaceGravity } from "../../core/flyoff";
import { arrowLayout, drawArrow, factorText, magnifyFactor } from "./shared/arrows";
import { DEG } from "./shared/format";

export interface Palette {
  ivory: string;
  ivoryDim: string;
  globe: string;
  flat: string;
  line: string;
  ink: string;
  sun: string;
}
export const DEFAULT_PALETTE: Palette = { ivory: "#F3EEE2", ivoryDim: "#B9B3A4", globe: "#8DB6DD", flat: "#E39A68", line: "rgba(243,238,226,0.22)", ink: "#07090D", sun: "#F2C36B" };

export interface SpinPlace {
  id: "eq" | "mid" | "pole";
  latDeg: number;
  name: string;
}
export const SPIN_PLACES: readonly SpinPlace[] = Object.freeze([
  { id: "eq", latDeg: 0, name: "Equator" },
  { id: "mid", latDeg: 45, name: "45\u00b0 N" },
  { id: "pole", latDeg: 90, name: "North Pole" },
]);

export interface SpinPictureInput {
  planet: Planet;
  omega: number;
  /** The chosen place. */
  place: SpinPlace["id"];
  magnify: boolean;
  /** The drawn size of the gravity arrow, px (100 on a desktop, 50 on a phone). */
  gravityPx: number;
  dpr: number;
  palette: Palette;
  font: string;
  reduced: boolean;
  /** seconds, for the little drift of a lifting person. */
  clockS: number;
}

export interface PlaceGeometry {
  id: SpinPlace["id"];
  /** Where the person's feet are, px. */
  fx: number;
  fy: number;
  /** The tap target, px. */
  hit: { x: number; y: number; w: number; h: number };
  lifted: boolean;
  push: SpinPush;
}

export interface SpinPictureResult {
  places: PlaceGeometry[];
  /** px per m/s^2 shared by every arrow in the picture. */
  pxPerUnit: number;
  /** The factor of the magnified twin (1: none drawn). */
  twinFactor: number;
  /** The shortest true push arrow among the places, px, and whether any arrow is under the visible limit. */
  anyTooSmall: boolean;
  /** The scale key's length, px, and its value, m/s^2. */
  key: { px: number; value: number };
  /** The planet's centre and radius, px (the DOM cards and the inset line up with them). */
  cx: number;
  cy: number;
  rp: number;
}

/** A value of 1, 2 or 5 times a power of ten, the largest that is at most `x`. */
export function niceKeyValue(x: number): number {
  if (!(x > 0)) return 1;
  const e = Math.floor(Math.log10(x));
  const b = 10 ** e;
  for (const m of [5, 2, 1]) if (m * b <= x * (1 + 1e-12)) return m * b;
  return b;
}

function person(c: CanvasRenderingContext2D, x: number, y: number, nx: number, ny: number, size: number, colour: string, lw: number): void {
  // a stick figure standing on (x, y) with its head toward the outward normal (nx, ny)
  const tx = -ny, ty = nx; // along the ground
  const P = (a: number, b: number): [number, number] => [x + nx * a + tx * b, y + ny * a + ty * b];
  c.save();
  c.strokeStyle = colour;
  c.fillStyle = colour;
  c.lineWidth = lw;
  c.lineCap = "round";
  const hip = size * 0.42, shoulder = size * 0.78, head = size * 0.93;
  const seg = (a: [number, number], b: [number, number]): void => { c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); };
  seg(P(0, -size * 0.14), P(hip, 0));
  seg(P(0, size * 0.14), P(hip, 0));
  seg(P(hip, 0), P(shoulder, 0));
  seg(P(shoulder - size * 0.08, -size * 0.2), P(shoulder - size * 0.08, size * 0.2));
  const h = P(head, 0);
  c.beginPath();
  c.arc(h[0], h[1], size * 0.12, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** The globe picture. (x0, y0, w, h) is the part of the canvas it may use. Returns where things ended up. */
export function drawSpinGlobe(c: CanvasRenderingContext2D, area: { x: number; y: number; w: number; h: number }, i: SpinPictureInput): SpinPictureResult {
  const { planet: p, omega, palette: pal } = i;
  const g = surfaceGravity(p);
  const rp = Math.max(40, Math.min(area.w * 0.36, area.h * 0.36));
  const cx = area.x + area.w * 0.42, cy = area.y + area.h * 0.5;
  // the sphere and the thin air ring (100 km thick, to scale)
  c.save();
  const grad = c.createRadialGradient(cx - rp * 0.3, cy - rp * 0.3, rp * 0.1, cx, cy, rp);
  grad.addColorStop(0, "rgba(60,98,150,0.55)");
  grad.addColorStop(1, "rgba(20,38,70,0.75)");
  c.fillStyle = grad;
  c.beginPath();
  c.arc(cx, cy, rp, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = pal.globe;
  c.lineWidth = Math.max(1, (100_000 / p.radiusM) * rp);
  c.globalAlpha = 0.9;
  c.beginPath();
  c.arc(cx, cy, rp, 0, Math.PI * 2);
  c.stroke();
  c.globalAlpha = 1;
  // axis and equator (dashed)
  c.strokeStyle = pal.line;
  c.lineWidth = 1;
  c.setLineDash([4, 5]);
  c.beginPath();
  c.moveTo(cx, cy - rp * 1.42);
  c.lineTo(cx, cy + rp * 1.18);
  c.moveTo(cx - rp * 1.05, cy);
  c.lineTo(cx + rp * 1.05, cy);
  c.stroke();
  c.setLineDash([]);
  c.restore();

  // the scale: gravity at `gravityPx` for this planet; the push is in the exact ratio
  const pxPerUnit = i.gravityPx / g;
  const maxPx = Math.max(i.gravityPx * 3, 160);
  const half = liftOffHalfWidthDeg(p, omega);
  const places: PlaceGeometry[] = [];
  const pushes = SPIN_PLACES.map((pl) => spinPush(p, omega, pl.latDeg));
  const maxOutward = Math.max(...pushes.map((q) => q.outward));
  const twinFactor = i.magnify ? magnifyFactor(maxOutward * pxPerUnit) : 1;
  let anyTooSmall = false;
  const figure = Math.max(26, Math.min(40, rp * 0.2));

  SPIN_PLACES.forEach((pl, k) => {
    const phi = pl.latDeg * DEG;
    const nx = Math.cos(phi), ny = -Math.sin(phi); // outward normal in canvas coordinates (y down)
    const lifted = half !== null && pl.latDeg < half - 1e-9;
    const rise = lifted ? 10 + (i.reduced ? 0 : 3 * Math.sin(i.clockS * 2 + k)) : 0;
    const fx = cx + nx * (rp + rise), fy = cy + ny * (rp + rise);
    const chosen = pl.id === i.place;
    person(c, fx, fy, nx, ny, figure, chosen ? pal.ivory : pal.ivoryDim, chosen ? 2.4 : 1.8);
    if (chosen) {
      c.save();
      c.strokeStyle = pal.ivory;
      c.lineWidth = 1.5;
      c.setLineDash([3, 3]);
      c.beginPath();
      c.arc(fx + nx * figure * 0.45, fy + ny * figure * 0.45, figure * 0.78, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }
    // gravity: from the feet toward the centre
    const gl = arrowLayout(g, pxPerUnit, { maxPx });
    drawArrow(c, fx, fy, fx - nx * gl.lenPx, fy - ny * gl.lenPx, { colour: pal.ivory, width: 2.4, head: 9 });
    // the push: straight away from the axis (to the right in the picture), true length
    const q = pushes[k]!;
    const pl2 = arrowLayout(q.outward, pxPerUnit, { maxPx });
    if (pl2.tooSmall && q.outward > 1e-9) anyTooSmall = true;
    if (q.outward > 1e-9) {
      drawArrow(c, fx, fy, fx + pl2.lenPx, fy, { colour: pal.globe, width: pl2.tooSmall ? 1 : 2.4, head: 7 });
      // its two parts, up and along the ground (thin dashed), drawn only when they are long enough to be seen
      if (pl.latDeg > 0 && pl.latDeg < 90 && !pl2.tooSmall) {
        const upLen = q.up * pxPerUnit, alongLen = q.towardEquator * pxPerUnit;
        drawArrow(c, fx, fy, fx + nx * upLen, fy + ny * upLen, { colour: pal.globe, width: 1, dashed: true, head: 5 });
        drawArrow(c, fx, fy, fx + Math.sin(phi) * alongLen, fy + Math.cos(phi) * alongLen, { colour: pal.globe, width: 1, dashed: true, head: 5 });
      }
      // the magnified twin, dashed and hollow, beside the true one
      if (i.magnify && twinFactor > 1) {
        const tw = arrowLayout(q.outward * twinFactor, pxPerUnit, { maxPx });
        drawArrow(c, fx, fy - 9, fx + tw.lenPx, fy - 9, { colour: pal.globe, width: 1.6, dashed: true, hollow: true, head: 8 });
      }
    }
    places.push({ id: pl.id, fx, fy, hit: { x: fx - 24, y: fy - 24 - figure * 0.5, w: 48, h: 48 + figure }, lifted, push: q });
  });

  // the lifted-people cartoon label
  if (half !== null) {
    c.save();
    c.fillStyle = pal.ivoryDim;
    c.font = `500 12px ${i.font}`;
    c.textAlign = "center";
    c.fillText("Loose things here: what the numbers say happens", cx, cy + rp + 34);
    c.restore();
  }

  // the scale key: a bar of a round value
  const keyValue = niceKeyValue(Math.min(60 / pxPerUnit, g));
  const result: SpinPictureResult = { places, pxPerUnit, twinFactor, anyTooSmall, key: { px: keyValue * pxPerUnit, value: keyValue }, cx, cy, rp };
  return result;
}

export function twinKeyText(r: SpinPictureResult, magnify: boolean): string {
  return magnify && r.twinFactor > 1 ? `Dashed arrows: the push, magnified ${factorText(r.twinFactor)}.` : r.anyTooSmall ? "The push is too small to see at this scale." : "";
}

/* ------------------------------------------------------------------ the flat model: stationary and spinning (what if) */

export interface FlatPictureInput {
  /** "stationary": no turn, no push; one stated upward arrow. "spinning": horizontal push growing with the radius. */
  mode: "stationary" | "spinning";
  /** For the spinning disc: the push at the rim, m/s^2, at the chosen scale, and the true push at each of the four rings (centre, 45 deg ring, equator ring, rim), m/s^2. */
  ringPush?: number[];
  gravityPx: number;
  palette: Palette;
  font: string;
  stated: boolean;
  dpr: number;
  magnify: boolean;
  place: SpinPlace["id"];
}

/** The flat picture: the disc seen from the side as a slab with people at four places (the centre, the 45 degree ring, the equator ring, the rim). */
export function drawFlatSlab(c: CanvasRenderingContext2D, area: { x: number; y: number; w: number; h: number }, i: FlatPictureInput): { people: { x: number; y: number; name: string }[]; twinFactor: number; pxPerUnit: number } {
  const pal = i.palette;
  const slabY = area.y + area.h * 0.62, left = area.x + area.w * 0.05, right = area.x + area.w * 0.78, slabH = 18;
  c.save();
  c.fillStyle = "rgba(227,154,104,0.18)";
  c.strokeStyle = pal.flat;
  c.lineWidth = 1.6;
  c.beginPath();
  c.rect(left, slabY, right - left, slabH);
  c.fill();
  c.stroke();
  c.setLineDash([4, 5]);
  c.strokeStyle = pal.line;
  c.beginPath();
  const mid = (left + right) / 2;
  c.moveTo(mid, slabY - area.h * 0.5);
  c.lineTo(mid, slabY + slabH + 18);
  c.stroke();
  c.setLineDash([]);
  c.restore();
  const places = [
    { name: "Centre", f: 0 },
    { name: "45\u00b0 ring", f: 0.25 },
    { name: "Equator ring", f: 0.5 },
    { name: "Rim", f: 1 },
  ];
  const half = (right - left) / 2;
  const people: { x: number; y: number; name: string }[] = [];
  const ringPush = i.ringPush ?? [0, 0, 0, 0];
  const maxPush = Math.max(...ringPush, 1e-12);
  const pxPerUnit = i.gravityPx / 9.80665;
  const twinFactor = i.mode === "spinning" && i.magnify ? magnifyFactor(maxPush * pxPerUnit) : 1;
  places.forEach((pl, k) => {
    const x = mid + (k === 0 ? 0 : half * pl.f);
    people.push({ x, y: slabY, name: pl.name });
    c.save();
    c.fillStyle = pal.ivoryDim;
    c.font = `400 12px ${i.font}`;
    c.textAlign = "center";
    c.fillText(pl.name, Math.min(x, right - 6), slabY + slabH + 18);
    c.restore();
    person(c, x, slabY, 0, -1, 34, pal.ivory, 2);
    if (i.mode === "spinning") {
      const len = (ringPush[k] ?? 0) * pxPerUnit;
      if (k > 0) {
        drawArrow(c, x, slabY - 14, x + len, slabY - 14, { colour: pal.flat, width: len < 1.5 ? 1 : 2.2, head: 7 });
        if (i.magnify && twinFactor > 1) drawArrow(c, x, slabY - 24, x + len * twinFactor, slabY - 24, { colour: pal.flat, width: 1.6, dashed: true, hollow: true, head: 8 });
      }
    }
  });
  if (i.mode === "stationary") {
    // the one stated arrow: the disc accelerating up, labelled as stated, with its size (9.8 m/s^2) where the source gives one
    drawArrow(c, mid, slabY + slabH + 8, mid, slabY + slabH - 34, { colour: pal.flat, width: 2.4, head: 9 });
    c.save();
    c.fillStyle = pal.ivory;
    c.font = `500 12px ${i.font}`;
    c.textAlign = "left";
    c.fillText("Stated: the Earth accelerates upward, 9.8 m/s\u00b2", mid + 12, slabY + slabH + 22);
    c.restore();
  }
  return { people, twinFactor, pxPerUnit };
}
