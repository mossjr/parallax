// Demo 7, "A sense of scale": the picture. One full-stage 2D canvas, drawn from a camera (camera.ts) and the step data (core/scale.ts).
// Layers, bottom to top (ARCHITECTURE 6.9.4, Aditya's design): background; the ground under the surface; the globe's curve (steel) and the flat model's level line (clay, dashed, on top);
// the object (a silhouette scaled to its cited height, or a marker where it is far smaller than the frame); the dimension rule; the sight lines from the top; the labels; a scale bar.
// Nothing here does its own sums beyond placing things: the figures it prints (height, dip, horizon distance) come from `facts`, which is core/scale.ts.
// The curve is sampled in the angle from the foot, with the drop written 2 R sin^2(theta/2), so it holds its digits from a 1.75 m person to the whole Earth.
import type { ScaleFacts, ScaleStep } from "../../core/scale";
import type { Units } from "../../core/units";
import { EARTH_R_M, MOON_R_M, type FrameAt, type Placement, type StageBox } from "./camera";
import { FEET_STEPS, angleText, feetText, lengthIn } from "./format";
import { MARKER_PX, silhouetteForStep, type Silhouette } from "./silhouettes";
import { SHORT_NAME, TRAIL_MARKER_COMPACT_PX, TRAIL_MARKER_PX, TRAIL_TICK_MIN_PX, trailFor, type TrailResult } from "./trail";
import { TRENCH_COMPRESSION, TRENCH_SPAN_M, TRENCH_XY, trenchCutPoints } from "./trench";

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export type ModelMode = "both" | "globe" | "flat";

export interface Palette {
  globe: string;
  flat: string;
  ivory: string;
  ivory3: string;
  ink: string;
}
export const DEFAULT_PALETTE: Palette = { globe: "#8DB6DD", flat: "#E39A68", ivory: "#F3EEE2", ivory3: "#C4BFB2", ink: "#07090D" };

export interface DrawInput {
  /** CSS size of the stage; the caller has applied the device pixel ratio to the context. */
  w: number;
  h: number;
  box: StageBox;
  frame: FrameAt;
  steps: readonly ScaleStep[];
  facts: (id: string) => ScaleFacts;
  mode: ModelMode;
  units: Units;
  font: string;
  palette: Palette;
  /** The whole picture's opacity (the reduced-motion cross-fade between whole steps). */
  fade?: number;
  /** A rectangle (the open gallery card) the tags keep clear of: a tag that would sit under it moves left of it. */
  avoid?: { x0: number; y0: number; x1: number; y1: number } | null;
  /** Other rectangles on the page the trailing labels keep out of (the title card). */
  keepClear?: Rect[];
}

const R = EARTH_R_M;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** How far the surface has fallen below the level line at distance x along it, metres: x^2 / (R + sqrt(R^2 - x^2)), no cancellation. */
export function dropM(xM: number): number {
  const x = Math.min(Math.abs(xM), R);
  return (x * x) / (R + Math.sqrt(R * R - x * x));
}

/** Points of the curve across a screen range, in the angle from the foot: screen x and the drop in px below the level line. Exported for the tests. */
export function curvePoints(place: Placement, w: number, n = 257, hComp = 1): { x: number; y: number }[] {
  const { s, cx, by } = place;
  const rpx = R * s;
  // the trench's cut compresses the ground distance (hComp): the same angle, a narrower picture, so the curve falls as far as it really does over that distance
  const rh = rpx / hComp;
  const thL = Math.asin(clamp(-cx / rh, -1, 1));
  const thR = Math.asin(clamp((w - cx) / rh, -1, 1));
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const th = thL + ((thR - thL) * i) / (n - 1);
    const sn = Math.sin(th / 2);
    pts.push({ x: cx + rh * Math.sin(th), y: by + 2 * rpx * sn * sn });
  }
  return pts;
}

/** The circle takes over from the polyline once the frame is wider than the Earth's radius allows a shallow arc (half the frame reaching 0.9 R). */
export const circleMode = (place: Placement, w: number): boolean => Math.max(place.cx, w - place.cx) / place.s >= 0.9 * R;

const pathCache = new Map<string, Path2D>();
const path2d = (d: string): Path2D => {
  let p = pathCache.get(d);
  if (!p) {
    p = new Path2D(d);
    pathCache.set(d, p);
  }
  return p;
};

/** A round length for the scale bar: 1, 2 or 5 times a power of ten, drawn 90 to 250 px wide. */
export function scaleBarMetres(s: number): number {
  for (let e = -9; e < 12; e++) for (const f of [1, 2, 5]) {
    const m = f * 10 ** e;
    if (m * s >= 90 && m * s <= 250) return m;
  }
  const e = 10 ** Math.floor(Math.log10(100 / s));
  return e;
}

/* ------------------------------------------------------------------ small drawing helpers */

interface Ctx2 {
  ctx: CanvasRenderingContext2D;
  inp: DrawInput;
  fs: number;
  th: number;
  phone: boolean;
}

function txt(c: Ctx2, s: string, x: number, y: number, o: { size?: number; weight?: number; fill?: string; align?: CanvasTextAlign; alpha?: number } = {}): void {
  const { ctx } = c;
  ctx.save();
  ctx.globalAlpha *= o.alpha ?? 1;
  ctx.font = `${o.weight ?? 500} ${o.size ?? c.fs}px ${c.inp.font}`;
  ctx.textAlign = o.align ?? "start";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";
  ctx.lineWidth = 4;
  ctx.strokeStyle = c.inp.palette.ink;
  ctx.strokeText(s, x, y);
  ctx.fillStyle = o.fill ?? c.inp.palette.ivory;
  ctx.fillText(s, x, y);
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A pill with a coloured dot and a short line of text. Returns its rectangle. */
function tag(c: Ctx2, x: number, y: number, s: string, color: string, align: "start" | "end", dot = true): { x0: number; y0: number; w: number; h: number } {
  const { ctx } = c;
  ctx.save();
  ctx.font = `500 ${c.fs}px ${c.inp.font}`;
  const w = Math.ceil(ctx.measureText(s).width) + (dot ? 30 : 18);
  const x0 = align === "start" ? x : x - w;
  ctx.fillStyle = "rgba(12,15,22,0.88)";
  ctx.strokeStyle = color;
  ctx.globalAlpha *= 0.95;
  roundRect(ctx, x0, y, w, c.th, c.th / 2);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.globalAlpha = Math.max(ctx.globalAlpha, 0) / 0.95;
  if (dot) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x0 + 14, y + c.th / 2, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = c.inp.palette.ivory;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(s, x0 + (dot ? 26 : 9), y + c.th / 2 + c.fs * 0.36);
  ctx.restore();
  return { x0, y0: y, w, h: c.th };
}

function dashes(ctx: CanvasRenderingContext2D, on: number[]): void {
  ctx.setLineDash(on);
}

/* ------------------------------------------------------------------ the surfaces */

function drawBackground(c: Ctx2): void {
  const { ctx, inp } = c;
  const g = ctx.createLinearGradient(0, 0, 0, inp.h);
  g.addColorStop(0, "#07090D");
  g.addColorStop(1, "#0d1220");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, inp.w, inp.h);
}

function groundGradient(c: Ctx2, top: number): CanvasGradient {
  const g = c.ctx.createLinearGradient(0, top, 0, c.inp.h);
  g.addColorStop(0, "#18202f");
  g.addColorStop(1, "#0a0d14");
  return g;
}

/** The ground, the curve and the level line, at this placement. `alpha` is 0 on the step that has neither (the Moon's distance). */
function drawSurfaces(c: Ctx2, place: Placement, alpha: number, hComp = 1): void {
  const { ctx, inp } = c;
  if (alpha <= 0) return;
  const gl = inp.mode !== "flat";
  const fl = inp.mode !== "globe";
  const { s, cx, by } = place;
  const circle = hComp === 1 && circleMode(place, inp.w);
  ctx.save();
  ctx.globalAlpha *= alpha;
  // ---- the ground: below the curve when the globe is shown, else below the line
  ctx.fillStyle = groundGradient(c, by);
  if (gl && circle) {
    ctx.beginPath();
    ctx.arc(cx, by + R * s, R * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (gl) {
    const pts = curvePoints(place, inp.w, 257, hComp);
    ctx.beginPath();
    ctx.moveTo(pts[0]!.x, inp.h + 4);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.lineTo(pts[pts.length - 1]!.x, inp.h + 4);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillRect(0, by, inp.w, inp.h - by + 4);
  }
  // ---- the globe's curve: steel, solid
  if (gl) {
    ctx.strokeStyle = inp.palette.globe;
    ctx.lineWidth = circle ? 2.4 : 2.6;
    ctx.lineJoin = "round";
    ctx.beginPath();
    if (circle) {
      ctx.arc(cx, by + R * s, R * s, 0, Math.PI * 2);
    } else {
      const pts = curvePoints(place, inp.w, 257, hComp);
      ctx.moveTo(pts[0]!.x, pts[0]!.y);
      for (const p of pts) ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  // ---- the flat model's level line: clay, dashed over the curve so both show where they coincide
  if (fl) {
    ctx.strokeStyle = inp.palette.flat;
    ctx.lineWidth = 2.2;
    dashes(ctx, gl ? [9, 7] : []);
    ctx.beginPath();
    ctx.moveTo(0, by);
    ctx.lineTo(inp.w, by);
    ctx.stroke();
    dashes(ctx, []);
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ the trench's cut */

/** A sideways cut of the Mariana Trench below the sea surface from one cited bathymetric profile (trench.ts): depth to scale, ground distance compressed, and said so three times
 *  (a tag, the scale bar, a second strip that draws the same profile with nothing compressed). The sea surface follows the globe's curve at the same compressed distance. */
function drawTrenchCut(c: Ctx2, step: ScaleStep, place: Placement): void {
  const { ctx, inp } = c;
  const { s, cx, by } = place;
  const D = step.extentM;
  const gl = inp.mode !== "flat";
  const box = inp.box;
  const drop = (xM: number): number => (gl ? dropM(xM) : 0);
  const pts = trenchCutPoints(cx, by, s, inp.w, drop);
  ctx.save();
  // the water: from the sea surface (the curve, or the straight line) down to the floor, darker with depth
  const g = ctx.createLinearGradient(0, by, 0, by + D * s);
  g.addColorStop(0, "rgba(104,158,204,0.38)");
  g.addColorStop(0.55, "rgba(40,80,126,0.44)");
  g.addColorStop(1, "rgba(4,8,18,0.82)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(pts[0]!.x, by + drop((pts[0]!.x - cx) / (s / TRENCH_COMPRESSION)) * s);
  for (const p of pts) ctx.lineTo(p.x, by + drop((p.x - cx) / (s / TRENCH_COMPRESSION)) * s);
  for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i]!.x, pts[i]!.y);
  ctx.closePath();
  ctx.fill();
  // a faint gauge every 2 km of depth
  ctx.strokeStyle = inp.palette.ivory;
  ctx.lineWidth = 1;
  ctx.globalAlpha *= 0.12;
  for (let m = 2000; m < D; m += 2000) {
    ctx.beginPath();
    ctx.moveTo(0, by + m * s);
    ctx.lineTo(inp.w, by + m * s);
    ctx.stroke();
  }
  ctx.restore();
  // (the labels start below the two surface tags, which sit under the sea surface at the left)
  const tagsBottom = by + 10 + 2 * (c.th + 6) + 8;
  for (let m = 2000; m < D; m += 2000) if (!c.phone && by + m * s - 4 > tagsBottom) txt(c, `${lengthIn(m, inp.units)}`, box.areaX0 + 24, by + m * s - 4, { size: c.fs - 2, weight: 400, fill: inp.palette.ivory3, alpha: 0.6 });
  ctx.save();
  // the seabed
  ctx.strokeStyle = inp.palette.ivory3;
  ctx.lineWidth = 1.8;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(pts[0]!.x, pts[0]!.y);
  for (const p of pts) ctx.lineTo(p.x, p.y);
  ctx.stroke();
  // Challenger Deep: a small mark at the cited depth
  const dy = by + D * s;
  ctx.fillStyle = inp.palette.ivory;
  ctx.beginPath();
  ctx.moveTo(cx, dy - 1);
  ctx.lineTo(cx - 6, dy - 12);
  ctx.lineTo(cx + 6, dy - 12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // the same profile with nothing compressed, in a strip under the cut: the walls are gentle
  const x0 = box.areaX0 + 24;
  const bottom = box.areaTop + box.areaH;
  const span = TRENCH_SPAN_M[1] - TRENCH_SPAN_M[0];
  const ss = (box.areaW - 48) / span;
  const stripH = D * ss;
  const stripTop = dy + (c.phone ? 28 : 40);
  if (TRENCH_COMPRESSION > 1 && stripTop + stripH < bottom - (c.phone ? 40 : 40)) {
    ctx.save();
    ctx.fillStyle = "rgba(60,100,150,0.34)";
    ctx.beginPath();
    ctx.moveTo(x0, stripTop);
    ctx.lineTo(x0 + (box.areaW - 48), stripTop);
    for (let i = TRENCH_XY.length - 1; i >= 0; i--) ctx.lineTo(x0 + (TRENCH_XY[i]!.x - TRENCH_SPAN_M[0]) * ss, stripTop + TRENCH_XY[i]!.d * ss);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = inp.palette.ivory3;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    TRENCH_XY.forEach((p, i) => {
      const x = x0 + (p.x - TRENCH_SPAN_M[0]) * ss;
      const y = stripTop + p.d * ss;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();
    txt(c, c.phone ? "Same profile, nothing compressed" : "The same profile with nothing compressed (both scales equal)", x0, stripTop - 6, { size: c.fs - 1, weight: 500, fill: inp.palette.ivory3 });
  }
  // what the picture is, in words, at the bottom of the frame
  const y2 = bottom - 8;
  if (c.phone) {
    txt(c, TRENCH_COMPRESSION > 1 ? `Depth to scale \u00b7 horizontal compressed \u00d7${TRENCH_COMPRESSION}` : `Depth and distance both to scale`, x0, y2 - 14, { size: c.fs - 1, weight: 500, fill: inp.palette.ivory3 });
    txt(c, `GEBCO_2020 profile at 142.592\u00b0E`, x0, y2, { size: c.fs - 1, weight: 400, fill: inp.palette.ivory3 });
  } else {
    txt(c, TRENCH_COMPRESSION > 1 ? `Depth to scale \u00b7 horizontal compressed \u00d7${TRENCH_COMPRESSION} \u00b7 south on the left` : `Depth and distance both to scale, the same as every step \u00b7 south on the left`, x0, y2 - 16, { size: c.fs - 1, weight: 500, fill: inp.palette.ivory3 });
    txt(c, `Profile: GEBCO_2020 Grid along 142.592\u00b0E, unsmoothed \u00b7 depth at Challenger Deep: NOAA`, x0, y2, { size: c.fs - 1, weight: 400, fill: inp.palette.ivory3 });
  }
}

/* ------------------------------------------------------------------ the earlier objects */

const footYOf = (place: Placement, globe: boolean, x: number): number => place.by + (globe ? dropM((x - place.cx) / place.s) * place.s : 0);

/** The width an object takes when it is the current one: a standing silhouette's half width, a marker's ring; 0 for a depth or a line. */
function currentHalfPx(c: Ctx2, st: ScaleStep, s: number): number {
  const sil = silhouetteForStep(st.id);
  if (!sil) return 0;
  if (st.kind === "height") return sil.halfWidthM * (st.extentM / sil.artHeightM) * s;
  if (st.kind === "altitude") return (MARKER_PX[st.id] ?? 80) * (c.phone ? 0.62 : 1) * Math.max(0.7, c.inp.box.shrink) * 0.62;
  return 0;
}

const labelFont = (c: Ctx2): string => `500 ${c.fs - 1}px ${c.inp.font}`;

function computeTrail(c: Ctx2, place: Placement): TrailResult {
  const { a, b, t } = c.inp.frame;
  const { ctx, inp } = c;
  ctx.save();
  ctx.font = labelFont(c);
  const widths = new Map<string, number>();
  const labelW = (st: ScaleStep): number => {
    let w = widths.get(st.id);
    if (w === undefined) {
      w = ctx.measureText(SHORT_NAME[st.id] ?? st.label).width + 8;
      widths.set(st.id, w);
    }
    return w;
  };
  const res = trailFor({
    steps: inp.steps, a, b, t, s: place.s, cx: place.cx, areaX0: inp.box.areaX0, compact: c.phone,
    frontHalf: (st, s) => currentHalfPx(c, st, s),
    ownHalf: (st, s) => {
      const sil = silhouetteForStep(st.id);
      return st.kind === "height" && sil ? sil.halfWidthM * (st.extentM / sil.artHeightM) * s : 0;
    },
    labelW,
  });
  ctx.restore();
  return res;
}

/** The earlier objects, painted to Aditya's rules (trail.ts): silhouettes or ticks standing on the surface, small symbols on dotted stems, a depth bar, a dashed line for the Karman line. */
function drawTrail(c: Ctx2, tr: TrailResult, place: Placement): void {
  if (tr.alpha < 0.01) return;
  const { ctx, inp } = c;
  const box = inp.box;
  const { s } = place;
  const gl = inp.mode !== "flat";
  const left = box.areaX0;
  const right = box.areaX0 + box.areaW;
  const markw = c.phone ? TRAIL_MARKER_COMPACT_PX : TRAIL_MARKER_PX;
  for (const en of tr.entries) {
    const al = en.labelAlpha;
    const name = SHORT_NAME[en.step.id] ?? en.step.label;
    ctx.save();
    ctx.globalAlpha *= tr.alpha;
    ctx.strokeStyle = inp.palette.ivory3;
    ctx.fillStyle = inp.palette.ivory3;
    if (en.kind === "line") {
      const y = place.by - en.extentPx;
      if (y > -400 && y < place.by && al > 0) {
        ctx.save();
        ctx.strokeStyle = inp.palette.ivory;
        ctx.globalAlpha *= 0.55 * Math.max(al, 0.35);
        ctx.lineWidth = 1.2;
        ctx.setLineDash([2, 6]);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(inp.w, y);
        ctx.stroke();
        ctx.restore();
        txt(c, `${name}, ${lengthIn(en.step.extentM, inp.units)}`, right - 24, y - 6, { size: c.fs - 1, weight: 500, fill: inp.palette.ivory3, align: "end" as CanvasTextAlign, alpha: al });
      }
      ctx.restore();
      continue;
    }
    const x = en.x!;
    const y0 = footYOf(place, gl, x);
    const lw = (() => {
      ctx.font = labelFont(c);
      return ctx.measureText(name).width + 8;
    })();
    const lx = Math.min(Math.max(x, left + 14 + lw / 2), right - 20);
    let top = y0;
    if (en.kind === "up") {
      const sil = silhouetteForStep(en.step.id);
      if (en.tick || !sil) {
        const th = Math.max(en.extentPx, TRAIL_TICK_MIN_PX);
        ctx.globalAlpha *= 0.9;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y0);
        ctx.lineTo(x, y0 - th);
        ctx.stroke();
        top = y0 - th;
      } else {
        ctx.globalAlpha *= 0.82;
        drawSilhouette(c, sil, s * (en.step.extentM / sil.artHeightM), x, y0);
        top = y0 - en.extentPx;
      }
      if (al > 0) txt(c, name, lx, top - 7, { size: c.fs - 1, weight: 500, alpha: al, align: "center" });
    } else if (en.kind === "alt") {
      top = y0 - en.extentPx;
      const sil = silhouetteForStep(en.step.id);
      ctx.save();
      ctx.globalAlpha *= 0.6;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x, top);
      ctx.stroke();
      ctx.restore();
      if (sil) {
        ctx.save();
        ctx.globalAlpha *= 0.85;
        drawSilhouette(c, sil, markw / (2 * sil.halfWidthM), x, top);
        ctx.restore();
      }
      if (al > 0) txt(c, name, lx, top - markw * 0.6 - 5, { size: c.fs - 1, weight: 500, alpha: al, align: "center" });
    } else {
      // the depth bar: true depth, no width; it fades out where it runs off the bottom of the stage
      const bottom = box.areaTop + box.areaH;
      const full = en.extentPx;
      const avail = Math.max(bottom - 10 - y0, 0);
      const bar = Math.min(full, avail);
      const cut = full > avail;
      ctx.lineWidth = 2;
      for (let q = 0; q < 6; q++) {
        ctx.save();
        ctx.globalAlpha *= cut ? 0.9 - 0.7 * (q / 6) : 0.9;
        ctx.beginPath();
        ctx.moveTo(x, y0 + (bar * q) / 6);
        ctx.lineTo(x, y0 + (bar * (q + 1)) / 6);
        ctx.stroke();
        ctx.restore();
      }
      if (al > 0) txt(c, name, lx, y0 - 8, { size: c.fs - 1, weight: 500, alpha: al, align: "center" });
    }
    ctx.restore();
  }
}

/** One line under the surface tags that says what the earlier objects are, and how many did not fit. */
function drawTrailLegend(c: Ctx2, tr: TrailResult, place: Placement): void {
  if (tr.alpha < 0.05 || !tr.any) return;
  const { inp } = c;
  const box = inp.box;
  const gl = inp.mode !== "flat";
  const more = tr.dropped > 0 ? ` \u00b7 +${tr.dropped} not shown` : "";
  if (c.phone) {
    // under the tags, at the left
    const x = box.areaX0 + 24;
    const drop = gl ? dropM((x + 120 - place.cx) / place.s) * place.s : 0;
    const tags = (gl ? 1 : 0) + (inp.mode !== "globe" ? 1 : 0);
    txt(c, `Earlier objects, same scale \u00b7 ticks enlarged${more}`, x, place.by + drop + 10 + tags * (c.th + 6) + c.fs + 6, { size: c.fs - 1, weight: 400, fill: inp.palette.ivory3, alpha: tr.alpha });
  } else {
    // on a wide screen the curve pushes the tags down towards the step bar, so the legend sits at the foot of the picture on the right, above the scale bar
    txt(c, `Earlier objects at the same scale \u00b7 ticks and small symbols drawn larger than scale${more}`, box.areaX0 + box.areaW - 24, box.areaTop + box.areaH - 8, { size: c.fs - 1, weight: 400, fill: inp.palette.ivory3, alpha: tr.alpha, align: "end" as CanvasTextAlign });
  }
}

/* ------------------------------------------------------------------ the object */

interface Footprint {
  /** Half the object's width on the screen, px (0 for a marker, a line or a depth rule). */
  halfPx: number;
}

/** What each marker's caption says: the symbol is drawn larger than the object, and the height it sits at is to scale. */
const MARKER_NOTE: Readonly<Record<string, readonly [string, string]>> = Object.freeze({
  airliner: ["Aircraft drawn larger than scale", "cruising altitude to scale"],
  concorde: ["Aircraft drawn larger than scale", "cruising altitude to scale"],
  jump: ["Balloon and capsule drawn larger than scale", "altitude to scale"],
  iss: ["Station drawn larger than scale", "altitude to scale"],
});
export const markerNote = (id: string): readonly [string, string] | null => MARKER_NOTE[id] ?? null;

function drawSilhouette(c: Ctx2, sil: Silhouette, scale: number, x: number, y: number): void {
  const { ctx } = c;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, -scale);
  for (const p of sil.pieces) {
    ctx.save();
    if (p.clip) ctx.clip(path2d(p.clip));
    ctx.globalAlpha *= p.alpha ?? 1;
    ctx.fillStyle = p.fill;
    ctx.fill(path2d(p.d));
    ctx.restore();
  }
  ctx.restore();
}

/** A vertical dimension rule from the line at `by` up (or down, for a negative) to `topY`, with end ticks. */
function rule(c: Ctx2, x: number, y0: number, y1: number, dashed: boolean): void {
  const { ctx } = c;
  ctx.save();
  ctx.strokeStyle = c.inp.palette.ivory;
  ctx.lineWidth = 1.4;
  dashes(ctx, dashed ? [4, 4] : []);
  ctx.beginPath();
  ctx.moveTo(x, y0);
  ctx.lineTo(x, y1);
  ctx.stroke();
  dashes(ctx, []);
  ctx.beginPath();
  ctx.moveTo(x - 7, y0);
  ctx.lineTo(x + 7, y0);
  ctx.moveTo(x - 7, y1);
  ctx.lineTo(x + 7, y1);
  ctx.stroke();
  ctx.restore();
}

const sizeLabel = (step: ScaleStep, units: Units, feet = true): string => `${lengthIn(step.extentM, units)}${feet && FEET_STEPS.has(step.id) ? ` \u00b7 ${feetText(step.extentM)}` : ""}`;

function drawObject(c: Ctx2, step: ScaleStep, place: Placement, alpha: number, noBody = false): Footprint {
  const { ctx, inp } = c;
  const { s, cx, by } = place;
  const box = inp.box;
  const palette = inp.palette;
  const gl = inp.mode !== "flat";
  const fl = inp.mode !== "globe";
  const areaRight = box.areaX0 + box.areaW;
  const fp: Footprint = { halfPx: 0 };
  if (alpha <= 0.002) return fp;
  ctx.save();
  ctx.globalAlpha *= alpha;
  const sil = silhouetteForStep(step.id);
  switch (step.kind) {
    case "height": {
      if (!sil) break;
      const k = step.extentM / sil.artHeightM;
      // the body of an object that is being left is drawn by the trail (it stays); the rule and the size label fade
      if (!noBody) drawSilhouette(c, sil, s * k, cx, by);
      const topY = by - step.extentM * s;
      const half = sil.halfWidthM * k * s;
      fp.halfPx = half;
      const wide = half > box.areaW / 2 - 120 * box.shrink;
      const dx = wide ? cx : cx + half + 44;
      rule(c, dx, by, topY, wide);
      txt(c, sizeLabel(step, inp.units), dx + 12, wide ? topY + 52 : (by + topY) / 2 + 5, { size: c.fs + 3, weight: 600 });
      break;
    }
    case "altitude": {
      const topY = by - step.extentM * s;
      rule(c, cx, by, topY, true);
      const label = sizeLabel(step, inp.units, !c.phone);
      if (sil) {
        const wpx = (MARKER_PX[step.id] ?? 80) * (c.phone ? 0.62 : 1) * Math.max(0.7, box.shrink);
        const ms = wpx / (2 * sil.halfWidthM);
        drawSilhouette(c, sil, ms, cx, topY);
        ctx.save();
        ctx.strokeStyle = palette.ivory3;
        ctx.globalAlpha *= 0.55;
        dashes(ctx, [3, 5]);
        ctx.beginPath();
        ctx.arc(cx, topY, wpx * 0.62, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        // the one exaggeration on the screen, said so: the symbol is larger than the thing, and the altitude is to scale
        const note = markerNote(step.id);
        const ring = wpx * 0.62;
        if (note) {
          ctx.save();
          ctx.font = `400 ${c.fs - 1}px ${inp.font}`;
          if (c.phone) {
            // above the ring, clear of the level tag on the right of the line
            const x0 = Math.max(8, cx - ring);
            const y2 = topY - ring - 8;
            txt(c, note[0], x0, y2 - 14, { size: c.fs - 1, weight: 400, fill: palette.ivory3 });
            txt(c, note[1], x0, y2, { size: c.fs - 1, weight: 400, fill: palette.ivory3 });

          } else {
            const line = `${note[0]} \u00b7 ${note[1]}`;
            const x1 = cx - (ring + 12);
            txt(c, line, x1, topY - 8, { size: c.fs - 1, weight: 400, fill: palette.ivory3, align: "right" });
          }
          ctx.restore();
        }
      } else {
        // the Karman line: a line across the frame, no marker
        ctx.save();
        ctx.strokeStyle = palette.ivory;
        ctx.globalAlpha *= 0.7;
        ctx.lineWidth = 1.4;
        dashes(ctx, [2, 6]);
        ctx.beginPath();
        ctx.moveTo(0, topY);
        ctx.lineTo(inp.w, topY);
        ctx.stroke();
        ctx.restore();
        tag(c, box.areaX0 + 24, topY - c.th - 8, `${step.label}, ${label}`, palette.ivory, "start");
      }
      txt(c, label, cx + 14, (by + topY) / 2 + 5, { size: c.fs + 3, weight: 600 });
      break;
    }
    case "depth": {
      const botY = by + step.extentM * s;
      drawTrenchCut(c, step, place);
      rule(c, cx, by, botY, false);
      txt(c, sizeLabel(step, inp.units), cx + 14, (by + botY) / 2 + 5, { size: c.fs + 3, weight: 600 });
      if (c.phone) txt(c, `Challenger Deep, ${lengthIn(step.extentM, inp.units)}`, cx + 12, botY + 16, { size: c.fs - 1, weight: 400, fill: palette.ivory3 });
      else txt(c, `Challenger Deep, ${lengthIn(step.extentM, inp.units)} below sea level`, cx - 14, botY + 4, { size: c.fs - 1, weight: 400, fill: palette.ivory3, align: "right" });
      // Everest's height measured down from the line, for comparison (the claim is the Everest step's own)
      const ev = inp.steps.find((x) => x.id === "everest");
      if (ev) {
        const y = by + ev.extentM * s;
        ctx.save();
        ctx.strokeStyle = palette.ivory3;
        ctx.globalAlpha *= 0.7;
        dashes(ctx, [3, 6]);
        ctx.beginPath();
        const xEnd = areaRight - 20;
        ctx.moveTo(cx + 40, y);
        ctx.lineTo(xEnd, y);
        ctx.stroke();
        ctx.restore();
        txt(c, `Everest's height, ${lengthIn(ev.extentM, inp.units)}, measured down from the line`, xEnd - 4, y - 8, { size: c.fs - 1, weight: 400, fill: palette.ivory3, align: "right" });
      }
      break;
    }
    case "span": {
      const half = step.extentM / R / 2;
      const rpx = R * s;
      const n = 120;
      ctx.save();
      ctx.strokeStyle = palette.ivory;
      ctx.globalAlpha *= 0.95;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      const end: { x: number; y: number }[] = [];
      for (let i = 0; i <= n; i++) {
        const th = -half + (2 * half * i) / n;
        const sn = Math.sin(th / 2);
        const x = cx + rpx * Math.sin(th);
        const y = by + 2 * rpx * sn * sn;
        if (i === 0 || i === n) end.push({ x, y });
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.lineWidth = 1.6;
      ctx.lineCap = "butt";
      for (const e of end) {
        ctx.beginPath();
        ctx.moveTo(e.x, e.y - 22);
        ctx.lineTo(e.x, e.y + 22);
        ctx.stroke();
      }
      // the straight chord between the ends, thin
      ctx.lineWidth = 1.2;
      ctx.globalAlpha *= 0.7;
      dashes(ctx, [2, 5]);
      ctx.beginPath();
      ctx.moveTo(end[0]!.x, end[0]!.y);
      ctx.lineTo(end[1]!.x, end[1]!.y);
      ctx.stroke();
      ctx.restore();
      txt(c, "Line drawn thicker than scale \u00b7 length to scale", cx, by - 78, { size: c.fs - 1, weight: 400, fill: palette.ivory3, align: "center" });
      txt(c, "Contiguous United States, coast to coast", cx, by - 56, { size: c.fs + 1, weight: 600, align: "center" });
      txt(c, lengthIn(step.extentM, inp.units), cx, by - 36, { size: c.fs + 3, weight: 600, align: "center" });
      break;
    }
    case "bodies": {
      const rE = R * s;
      const rM = MOON_R_M * s;
      const distance = step.id === "earth-moon-distance";
      const ey = by + rE;
      const mx = cx + (place.moonDx ?? 0);
      if (distance) {
        // no level line and no curve at this scale: two discs and the distance between them
        ctx.save();
        ctx.fillStyle = groundGradient(c, by);
        ctx.strokeStyle = palette.globe;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, ey, Math.max(rE, 2), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#3a3d45";
        ctx.strokeStyle = palette.ivory3;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(mx, ey, Math.max(rM, 1.5), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        const x0 = cx + Math.max(rE, 2) + 6;
        const x1 = mx - Math.max(rM, 2) - 6;
        ctx.strokeStyle = palette.ivory;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x0, ey);
        ctx.lineTo(x1, ey);
        ctx.moveTo(x0, ey - 8);
        ctx.lineTo(x0, ey + 8);
        ctx.moveTo(x1, ey - 8);
        ctx.lineTo(x1, ey + 8);
        ctx.stroke();
        ctx.restore();
        txt(c, `${lengthIn(step.extentM - R - MOON_R_M, inp.units)}, centre to centre`, (x0 + x1) / 2, ey - 14, { size: c.fs + 3, weight: 600, align: "center" });
        txt(c, "Earth", cx, ey - 28 - Math.max(rE, 2), { weight: 500, align: "center" });
        txt(c, "Moon", mx, ey - 28 - Math.max(rM, 2), { weight: 500, align: "center" });
        txt(c, "No horizon at this scale: no level line, no curve", (x0 + x1) / 2, ey + 40, { size: c.fs - 1, weight: 400, fill: palette.ivory3, align: "center" });
      } else if (gl) {
        ctx.save();
        ctx.fillStyle = "#3a3d45";
        ctx.strokeStyle = palette.ivory3;
        ctx.globalAlpha *= 0.9;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(mx, ey, rM, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // the centre of the globe, and the break between the two bodies
        ctx.strokeStyle = palette.ivory3;
        ctx.beginPath();
        ctx.moveTo(cx - 7, ey);
        ctx.lineTo(cx + 7, ey);
        ctx.moveTo(cx, ey - 7);
        ctx.lineTo(cx, ey + 7);
        ctx.stroke();
        const gx = cx + rE + (place.gapPx ?? 0) / 2;
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = palette.ivory;
        ctx.beginPath();
        ctx.moveTo(gx - 3, ey - 22);
        ctx.lineTo(gx + 1, ey - 8);
        ctx.moveTo(gx - 1, ey + 8);
        ctx.lineTo(gx + 3, ey + 22);
        ctx.stroke();
        ctx.restore();
        txt(c, "Earth", cx, ey + 24, { size: c.fs + 4, weight: 600, align: "center" });
        txt(c, `${lengthIn(2 * R, inp.units)} across`, cx, ey + 24 + c.fs + 8, { weight: 400, fill: palette.ivory3, align: "center" });
        txt(c, "Moon", mx, ey - rM - 34, { size: c.fs + 2, weight: 600, align: "center" });
        txt(c, `${lengthIn(2 * MOON_R_M, inp.units)} across`, mx, ey - rM - 34 + c.fs + 7, { size: c.fs - 1, weight: 400, fill: palette.ivory3, align: "center" });
        txt(c, "gap not to scale", gx, ey + 42, { size: c.fs - 1, weight: 400, fill: palette.ivory3, align: "center" });
      }
      break;
    }
  }
  // ---- the sight lines from the top of a standing or floating object
  if (step.kind === "height" || step.kind === "altitude") {
    const f = inp.facts(step.id);
    if (f.dipDeg !== null && f.horizonArcM !== null) {
      const topY = by - step.extentM * s;
      const dip = (f.dipDeg * Math.PI) / 180;
      const edge = areaRight - 24;
      const gap = Math.tan(dip) * (edge - cx);
      if (gap >= 3) {
        if (gl) {
          ctx.save();
          ctx.strokeStyle = palette.globe;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(cx, topY);
          ctx.lineTo(inp.w, topY + Math.tan(dip) * (inp.w - cx));
          ctx.stroke();
          ctx.restore();
        }
        if (fl) {
          ctx.save();
          ctx.strokeStyle = palette.flat;
          ctx.lineWidth = 1.4;
          dashes(ctx, [2, 6]);
          ctx.beginPath();
          ctx.moveTo(cx, topY);
          ctx.lineTo(inp.w, topY);
          ctx.stroke();
          ctx.restore();
        }
        if (gl && fl) {
          const r0 = Math.min(110, (edge - cx) * 0.6);
          ctx.save();
          ctx.strokeStyle = palette.ivory;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(cx, topY, r0, 0, dip);
          ctx.stroke();
          ctx.restore();
        }
        // tags that would sit under the open gallery card move down below it (the right end of the lines is where they belong)
        const av = inp.avoid;
        let yFlat = topY - c.th - 8;
        let yGlobe = topY + gap + 10;
        if (av) {
          const hits = (y: number): boolean => y < av.y1 + 4 && y + c.th > av.y0 - 4 && edge > av.x0 - 4;
          if ((fl && hits(yFlat)) || (gl && hits(yGlobe))) {
            yFlat = av.y1 + 8;
            yGlobe = av.y1 + 8 + (fl ? c.th + 6 : 0);
          }
        }
        if (fl) tag(c, edge, yFlat, c.phone ? "level from top (flat)" : "level from the top (flat model)", palette.flat, "end");
        if (gl) {
          const away = lengthIn(f.horizonArcM, inp.units);
          tag(c, edge, yGlobe, c.phone ? `globe: ${away}, ${angleText(f.dipDeg)} below` : `globe horizon: ${away} away, ${angleText(f.dipDeg)} below level`, palette.globe, "end");
        }
      }
    }
  }
  ctx.restore();
  return fp;
}

/* ------------------------------------------------------------------ labels and the scale bar */

function drawSurfaceLabels(c: Ctx2, place: Placement, step: ScaleStep, fp: Footprint, alpha: number): void {
  const { ctx, inp } = c;
  if (alpha <= 0.002 || step.id === "earth-moon-distance") return;
  const gl = inp.mode !== "flat";
  const fl = inp.mode !== "globe";
  const box = inp.box;
  const { s, cx, by } = place;
  const left = box.areaX0 + 24;
  const right = box.areaX0 + box.areaW - 24;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = `500 ${c.fs}px ${inp.font}`;
  const wFlat = ctx.measureText("level line (flat model)").width + 30;
  const wGlobe = ctx.measureText("globe surface (R = 6,371 km)").width + 30;
  const room = (x0: number, x1: number): boolean => fp.halfPx <= 0 || cx - fp.halfPx > x1 + 12 || cx + fp.halfPx < x0 - 12;
  // a label never moves onto the object: the left edge, else the right edge, else below the line
  const needs = Math.max(wFlat, wGlobe);
  const leftOk = room(left, left + needs);
  const rightOk = room(right - needs, right);
  const sightRight = (step.kind === "height" || step.kind === "altitude") && inp.facts(step.id).dipDeg !== null;
  // on every step that has an object, both tags sit under the ground at the left, so the sky side is free for the earlier objects (Aditya, round 2)
  const under = step.kind === "height" || step.kind === "altitude" || step.kind === "depth";
  const side: "left" | "right" | "below" = under ? "left" : leftOk ? "left" : rightOk && !sightRight ? "right" : "below";
  const x = side === "right" ? right : left;
  const al = side === "right" ? "end" : "start";
  // the globe's curve under the line at the label's own x
  const labelX = side === "right" ? right - wGlobe : left;
  const curveDrop = ((): number => {
    if (step.kind === "bodies") return 0;
    const xm = (labelX + wGlobe / 2 - cx) / s;
    return dropM(xm) * s;
  })();
  const dropU = gl ? curveDrop : 0;
  if (fl) tag(c, x, under ? by + 10 + dropU : side === "below" ? by + 10 : by - c.th - 8, "level line (flat model)", inp.palette.flat, al);
  if (gl) {
    const y = under ? by + 10 + dropU + (fl ? c.th + 6 : 0) : side === "below" ? by + 10 + (fl ? c.th + 8 : 0) + curveDrop : by + curveDrop + 12;
    tag(c, x, y, "globe surface (R = 6,371 km)", inp.palette.globe, al);
  }
  ctx.restore();
}

function drawScaleBar(c: Ctx2, place: Placement, depth = false): void {
  const { ctx, inp } = c;
  const box = inp.box;
  if (depth && c.phone) return; // the caption says it; a phone has no room for two bars
  if (depth) {
    // the section: the vertical is to scale and the horizontal is compressed, so each gets its own bar and says so
    const mh = scaleBarMetres(place.s / TRENCH_COMPRESSION);
    const bw = (mh * place.s) / TRENCH_COMPRESSION;
    const x1 = box.areaX0 + box.areaW - 24;
    const y1 = box.areaTop + box.areaH + 28;
    ctx.save();
    ctx.strokeStyle = inp.palette.ivory;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x1 - bw, y1);
    ctx.lineTo(x1, y1);
    ctx.moveTo(x1 - bw, y1 - 6);
    ctx.lineTo(x1 - bw, y1 + 6);
    ctx.moveTo(x1, y1 - 6);
    ctx.lineTo(x1, y1 + 6);
    const hLabel = TRENCH_COMPRESSION > 1 ? `${lengthIn(mh, inp.units)} along the seafloor (\u00d7${TRENCH_COMPRESSION} compressed)` : `${lengthIn(mh, inp.units)} along the seafloor`;
    ctx.stroke();
    ctx.restore();
    txt(c, hLabel, x1, y1 - 12, { weight: 600, align: "right", size: c.fs - 1 });
    return;
  }
  const m = scaleBarMetres(place.s);
  const bw = m * place.s;
  const x1 = box.areaX0 + box.areaW - 24;
  const y1 = box.areaTop + box.areaH + 28;
  ctx.save();
  ctx.strokeStyle = inp.palette.ivory;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x1 - bw, y1);
  ctx.lineTo(x1, y1);
  ctx.moveTo(x1 - bw, y1 - 6);
  ctx.lineTo(x1 - bw, y1 + 6);
  ctx.moveTo(x1, y1 - 6);
  ctx.lineTo(x1, y1 + 6);
  ctx.stroke();
  ctx.restore();
  txt(c, lengthIn(m, inp.units), x1, y1 - 12, { weight: 600, align: "right" });
}

/* ------------------------------------------------------------------ the whole picture */

export function drawScene(ctx: CanvasRenderingContext2D, inp: DrawInput): void {
  const phone = inp.box.layout.id === "phone";
  const c: Ctx2 = { ctx, inp, fs: phone ? 12 : 14, th: phone ? 22 : 26, phone };
  ctx.save();
  ctx.globalAlpha = inp.fade ?? 1;
  drawBackground(c);
  const { a, b, t, place } = inp.frame;
  const sa = inp.steps[a]!;
  const sb = inp.steps[b]!;
  const surfaceAlpha = (st: ScaleStep): number => (st.id === "earth-moon-distance" ? 0 : 1);
  // the trench's cut compresses the ground distance by TRENCH_COMPRESSION (and its sea surface with it): eased in and out with the zoom
  const cutW = (sa.kind === "depth" ? 1 - t : 0) + (sb.kind === "depth" && b !== a ? t : 0);
  drawSurfaces(c, place, surfaceAlpha(sa) * (1 - t) + surfaceAlpha(sb) * t, 1 + (TRENCH_COMPRESSION - 1) * cutW);
  // the objects already visited stay, at the current scale, standing to the left of the current one
  const tr = computeTrail(c, place);
  drawTrail(c, tr, place);
  // the object being left slides left with the trail; its body is the trail's from here on
  const fa = drawObject(c, sa, t > 0 ? { ...place, cx: tr.xa } : place, b === a ? 1 : 1 - t, t > 0);
  const fb = b === a ? fa : drawObject(c, sb, place, t);
  const near = t < 0.5 ? sa : sb;
  drawSurfaceLabels(c, place, near, t < 0.5 ? fa : fb, Math.abs(1 - 2 * t));
  drawTrailLegend(c, tr, place);
  drawScaleBar(c, place, near.kind === "depth");
  ctx.restore();
}
