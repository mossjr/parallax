// Over the horizon: the side-profile strip (ARCHITECTURE 6.6.5). A 2D canvas drawn in doubles from the same core functions as the panels
// (sideProfile / flatSideProfile). Horizontal axis: distance along the water, 0 to the larger of the target distance and the horizon distance
// plus 10%. Vertical axis: height, with a factor N (1 = true scale). Whenever N is not 1 the strip says so on itself, and draws a true-aspect 1 km square.
import { exaggerationLabel, flatSideProfile, sideProfile, type HorizonView, type Profile } from "../../core/horizon";
import { formatDistance } from "../../core/units";
import { currentUnits } from "../../app/units";
import type { Units } from "../../core/units";
import type { PanelModel } from "./frame";

export const MARGIN = { left: 10, right: 10, top: 10, bottom: 18 } as const;
export const MAX_FIT = 100_000;

export interface StripScale {
  /** Right end of the horizontal axis, km (the same for both models so the strips compare). */
  xMaxKm: number;
  pxPerKm: number;
  /** Pixels per metre of height, already including the exaggeration N. */
  pxPerM: number;
  n: number;
  plotW: number;
  plotH: number;
}

/** Axis length in km: the larger of the target distance and the globe's horizon distance, plus 10%. */
export function axisKm(view: HorizonView): number {
  const dh = view.globe.horizonDistanceKm ?? 0;
  return Math.max(view.params.distanceKm, dh, 0.01) * 1.1;
}

/** Sag of the globe's surface below the eye's level plane at the end of the axis, metres (first order is fine for a scale choice). */
export function sagAtAxisM(view: HorizonView): number {
  const x = axisKm(view) * 1000;
  const r = view.effectiveRadiusKm * 1000;
  return (x * x) / (2 * r);
}

/** "Fit": the factor that makes the sag about a quarter of the strip's height, snapped to 1, 2, 5 x 10^n so it reads as a number. */
export function fitExaggeration(view: HorizonView, wPx: number, hPx: number): number {
  const plotW = Math.max(10, wPx - MARGIN.left - MARGIN.right);
  const plotH = Math.max(10, hPx - MARGIN.top - MARGIN.bottom);
  const pxPerM = plotW / (axisKm(view) * 1000);
  const raw = (0.25 * plotH) / (sagAtAxisM(view) * pxPerM);
  if (!Number.isFinite(raw) || raw <= 1) return 1;
  const clamped = Math.min(MAX_FIT, raw);
  const pow = Math.pow(10, Math.floor(Math.log10(clamped)));
  const m = clamped / pow;
  // the nearest of 1, 2, 5 and 10 on a log scale, so the sag lands near a quarter of the strip rather than always under it
  let snapped = 1;
  for (const c of [1, 2, 5, 10]) if (Math.abs(Math.log(m / c)) < Math.abs(Math.log(m / snapped))) snapped = c;
  return snapped * pow;
}

export function stripScale(view: HorizonView, wPx: number, hPx: number, n: number): StripScale {
  const plotW = Math.max(10, wPx - MARGIN.left - MARGIN.right);
  const plotH = Math.max(10, hPx - MARGIN.top - MARGIN.bottom);
  const xMaxKm = axisKm(view);
  const pxPerKm = plotW / xMaxKm;
  return { xMaxKm, pxPerKm, pxPerM: (pxPerKm / 1000) * n, n, plotW, plotH };
}

export function profileFor(view: HorizonView, model: PanelModel, n: number): Profile {
  return model === "globe" ? sideProfile(view.params, 64, n) : flatSideProfile(view.params, 64, n);
}

const fmtM = (m: number): string => {
  if (m < 0.0005) return "under 1 mm";
  if (m < 1) return `${(m * 1000).toFixed(m < 0.01 ? 1 : 0)} mm`;
  if (m < 100) return `${m.toFixed(1)} m`;
  if (m < 1000) return `${m.toFixed(0)} m`;
  return formatDistance(m / 1000, currentUnits(), 2);
};
export const formatHeight = fmtM;

export interface StripPalette {
  water: string;
  waterFill: string;
  sight: string;
  target: string;
  hidden: string;
  text: string;
  faint: string;
}
export const DEFAULT_PALETTE: StripPalette = {
  water: "#6f9db8",
  waterFill: "rgba(63, 99, 130, 0.28)",
  sight: "#d2a85a",
  target: "#ece8de",
  hidden: "#c0634a",
  text: "#e9e6df",
  faint: "rgba(233, 230, 223, 0.55)",
};

/** Draws one strip. `ctx` is already scaled for the device pixel ratio; (wPx, hPx) are CSS pixels. */
export function drawProfile(ctx: CanvasRenderingContext2D, wPx: number, hPx: number, view: HorizonView, model: PanelModel, n: number, units: Units, pal: StripPalette = DEFAULT_PALETTE): void {
  ctx.clearRect(0, 0, wPx, hPx);
  const S = stripScale(view, wPx, hPx, n);
  const prof = profileFor(view, model, n);
  const x0 = MARGIN.left;
  const y0 = MARGIN.top;
  const X = (km: number): number => x0 + km * S.pxPerKm;
  // Vertical placement: everything in the profile is "metres x N" relative to the eye.
  const ys = [0, ...prof.surface.map((p) => p.yM), prof.targetTop.yM, prof.targetFoot.yM];
  const maxY = Math.max(...ys);
  const minY = Math.min(...ys);
  const span = (maxY - minY) * (S.pxPerKm / 1000);
  const free = S.plotH - span;
  const yEye = free >= 0 ? y0 + free * 0.3 + maxY * (S.pxPerKm / 1000) : y0 + S.plotH * 0.3;
  const Y = (yM: number): number => yEye - yM * (S.pxPerKm / 1000);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x0 - 2, y0 - 2, S.plotW + 4, S.plotH + 4);
  ctx.clip();
  // the water: a filled body under the surface curve, then its edge
  ctx.beginPath();
  ctx.moveTo(X(prof.surface[0]!.xKm), Y(prof.surface[0]!.yM));
  for (const p of prof.surface) ctx.lineTo(X(p.xKm), Y(p.yM));
  ctx.lineTo(X(prof.surface[prof.surface.length - 1]!.xKm), y0 + S.plotH + 2);
  ctx.lineTo(X(prof.surface[0]!.xKm), y0 + S.plotH + 2);
  ctx.closePath();
  ctx.fillStyle = pal.waterFill;
  ctx.fill();
  ctx.beginPath();
  prof.surface.forEach((p, i) => (i === 0 ? ctx.moveTo(X(p.xKm), Y(p.yM)) : ctx.lineTo(X(p.xKm), Y(p.yM))));
  ctx.strokeStyle = pal.water;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // the sight line
  ctx.beginPath();
  prof.sightLine.forEach((p, i) => (i === 0 ? ctx.moveTo(X(p.xKm), Y(p.yM)) : ctx.lineTo(X(p.xKm), Y(p.yM))));
  ctx.strokeStyle = pal.sight;
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  // the target (a vertical line of its true height; at least 3 px so it can be found, and then it says so)
  const tx = X(prof.targetFoot.xKm);
  const tyFoot = Y(prof.targetFoot.yM);
  const tyTop = Y(prof.targetTop.yM);
  const hPxTrue = Math.abs(tyFoot - tyTop);
  const notToScale = hPxTrue < 3;
  const tyTopDrawn = notToScale ? tyFoot - 3 : tyTop;
  if (prof.hidden) {
    const hyTop = Y(prof.hidden[1].yM);
    ctx.strokeStyle = pal.hidden;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(tx, tyFoot);
    ctx.lineTo(tx, Math.min(tyFoot, Math.max(hyTop, tyTopDrawn)));
    ctx.stroke();
  }
  ctx.strokeStyle = pal.target;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(tx, prof.hidden ? Math.min(tyFoot, Math.max(Y(prof.hidden[1].yM), tyTopDrawn)) : tyFoot);
  ctx.lineTo(tx, tyTopDrawn);
  ctx.stroke();
  // the eye
  ctx.fillStyle = pal.text;
  ctx.beginPath();
  ctx.arc(X(0), yEye, 2.5, 0, Math.PI * 2);
  ctx.fill();
  // a true-aspect 1 km square when the heights are stretched
  if (n !== 1) {
    const side = S.pxPerKm;
    if (side >= 3) {
      ctx.strokeStyle = pal.faint;
      ctx.lineWidth = 1;
      ctx.strokeRect(x0 + S.plotW - side - 4, y0 + S.plotH - side - 2, side, side);
      ctx.fillStyle = pal.faint;
      ctx.textAlign = "right";
      ctx.fillText("1 km square, true shape", x0 + S.plotW - side - 10, y0 + S.plotH - 6);
    }
  }
  ctx.restore();

  // text
  ctx.font = '11px "Inter", system-ui, sans-serif';
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = pal.faint;
  ctx.textAlign = "left";
  ctx.fillText("0", x0, hPx - 4);
  ctx.textAlign = "right";
  ctx.fillText(formatDistance(S.xMaxKm, units, S.xMaxKm < 10 ? 1 : 0), wPx - MARGIN.right, hPx - 4);
  ctx.textAlign = "center";
  ctx.fillText("along the water", x0 + S.plotW / 2, hPx - 4);
  ctx.textAlign = "left";
  ctx.fillStyle = pal.text;
  const narrowStrip = wPx < 420 || S.plotH < 90;
  const scaleText = n === 1 ? (narrowStrip ? exaggerationLabel(n) : `${exaggerationLabel(n)}: heights and distances drawn alike`) : narrowStrip ? `Vertical scale ×${n.toLocaleString("en-US")}: heights stretched, distances not` : `Vertical scale ×${n.toLocaleString("en-US")}: heights are stretched, distances are not`;
  // a dark plate under the sentence so it stays readable when the plot is short and the water line runs behind it
  const tw = ctx.measureText(scaleText).width;
  ctx.fillStyle = "rgba(7, 9, 13, 0.78)";
  ctx.fillRect(x0, y0 - 2, tw + 8, 16);
  ctx.fillStyle = pal.text;
  ctx.fillText(scaleText, x0 + 4, y0 + 10);
  if (notToScale && S.plotH >= 90) {
    ctx.fillStyle = pal.faint;
    ctx.fillText("Target drawn 3 px tall so it can be found: not to scale", x0 + 2, y0 + 24);
  }
  if (prof.hidden) {
    ctx.fillStyle = pal.hidden;
    ctx.textAlign = tx > wPx * 0.6 ? "right" : "left";
    ctx.fillText(`hidden ${fmtM(view.globe.hiddenM)}`, tx + (tx > wPx * 0.6 ? -8 : 8), Math.min(y0 + S.plotH - 4, tyFoot + 14));
  }
}
