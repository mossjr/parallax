// Demo 9, "The air" (ARCHITECTURE 6.13.5): a column of real air with two density strips (linear and log, each naming its scale) and a graph beside it, the measured US Standard Atmosphere 1976 to 100 km (core
// samples every 100 m: this file only maps them to pixels), a gravity tab (linear, 0 to 450 km), and the toy: parcels in a 1/r^2 pull with a thermal floor (core air-column.ts). Pure drawing.
import { AirColumn, isothermalFractionAbove } from "../../core/air-column";
import { gravityFractionAtHeight, EARTH_MEAN_RADIUS_M, MARKED_HEIGHTS_M } from "../../core/flyoff";
import { SEA_LEVEL, standardAtmosphereTable, isothermalRatioVariableG } from "../../core/flyoff-atmosphere";
import type { Palette } from "./cutaway";
import { drawGraphFrame, drawSeries, graphX, graphY, linearAxis, logAxis, type GraphRect } from "./shared/graph";
import { kmText, sig } from "./shared/format";

/** Where the picture's pieces are, so the DOM layer can put its hit area over the graph. */
export interface AirLayout {
  graph: GraphRect;
  strip: { x: number; y: number; w: number; h: number };
}

export interface RealTable {
  heightKm: Float64Array;
  /** Percent of the sea-level value. */
  pressurePct: Float64Array;
  densityPct: Float64Array;
}

let cache: RealTable | null = null;
/** The measured air, 0 to 100 km every 100 m, as percent of the sea-level value (cached once). */
export function realTable(): RealTable {
  if (cache) return cache;
  const t = standardAtmosphereTable(100);
  const n = t.heightM.length;
  const heightKm = new Float64Array(n), pressurePct = new Float64Array(n), densityPct = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    heightKm[i] = t.heightM[i]! / 1000;
    pressurePct[i] = (t.pressurePa[i]! / SEA_LEVEL.pressurePa) * 100;
    densityPct[i] = (t.densityKgM3[i]! / SEA_LEVEL.densityKgM3) * 100;
  }
  cache = { heightKm, pressurePct, densityPct };
  return cache;
}

/** The pair of values at a height (km), linear between the 100 m samples. */
export function airAt(heightKm: number): { pressurePct: number; densityPct: number } {
  const t = realTable();
  const f = Math.min(t.heightKm.length - 1, Math.max(0, heightKm * 10));
  const i = Math.floor(f), j = Math.min(t.heightKm.length - 1, i + 1), u = f - i;
  return { pressurePct: t.pressurePct[i]! * (1 - u) + t.pressurePct[j]! * u, densityPct: t.densityPct[i]! * (1 - u) + t.densityPct[j]! * u };
}

/** Gravity at a height as a percent of the surface value, Earth's mean radius (the real planet; the sliders do not move it). */
export const gravityPctAt = (heightKm: number): number => gravityFractionAtHeight(EARTH_MEAN_RADIUS_M, heightKm * 1000) * 100;

export interface AirInput {
  tab: "pressure" | "gravity";
  /** The top of the height axis for the pressure tab, km (100 or 20). */
  rangeKm: number;
  heightKm: number;
  palette: Palette;
  font: string;
  /** Draw the toy's isothermal curve (dashed) on the pressure graph. */
  toyCurve?: { gm: number; radiusM: number; temperatureK: number; molarMassGPerMol: number } | null;
}

function card(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, pal: Palette): void {
  c.save();
  c.fillStyle = "rgba(7,9,13,0.82)";
  c.strokeStyle = pal.ivoryDim;
  c.lineWidth = 1;
  c.beginPath();
  c.roundRect(x, y, w, h, 12);
  c.fill();
  c.stroke();
  c.restore();
}

/** The real air: strips on the left, the graph on the right. */
export function drawRealAir(c: CanvasRenderingContext2D, area: { x: number; y: number; w: number; h: number }, i: AirInput): AirLayout {
  const pal = i.palette;
  const t = realTable();
  const phone = area.w < 420;
  const stripW = phone ? 22 : 34, gap = 6;
  const left = area.x + (phone ? 40 : 66);
  const top = area.y + 26, bottom = area.y + area.h - 46;
  const H = bottom - top;
  const yMax = i.tab === "gravity" ? 450 : i.rangeKm;
  const graph: GraphRect = { x: left + stripW * 2 + gap + 54, y: top, w: Math.max(120, area.x + area.w - (left + stripW * 2 + gap + 54) - 14), h: H };
  const strip = { x: left, y: top, w: stripW * 2 + gap, h: H };
  const th = { grid: "rgba(243,238,226,0.14)", axis: "rgba(243,238,226,0.5)", text: pal.ivoryDim, font: `400 12px ${i.font}` };

  // the strips (0 to the strip's own top: the same height as the pressure graph's axis; the gravity tab keeps the 0 to 100 km strips)
  const stripKm = i.tab === "gravity" ? 100 : i.rangeKm;
  c.save();
  const rows = Math.max(40, Math.floor(H));
  for (let k = 0; k < rows; k++) {
    const hKm = ((k + 0.5) / rows) * stripKm;
    const a = airAt(Math.min(100, hKm));
    const y = bottom - ((k + 1) / rows) * H, hh = H / rows + 0.6;
    c.fillStyle = pal.globe;
    c.globalAlpha = Math.min(1, a.densityPct / 100) * 0.85 + 0.02; // linear: it visibly vanishes
    c.fillRect(left, y, stripW, hh);
    // the log strip: each factor of ten of the density takes the same share (seven decades, 100 down to 0.00001 percent)
    const lg = Math.max(0, Math.min(1, (Math.log10(Math.max(a.densityPct, 1e-5)) + 5) / 7));
    c.globalAlpha = lg * 0.85 + 0.02;
    c.fillRect(left + stripW + gap, y, stripW, hh);
  }
  c.globalAlpha = 1;
  c.strokeStyle = "rgba(243,238,226,0.4)";
  c.lineWidth = 1;
  c.strokeRect(left, top, stripW, H);
  c.strokeRect(left + stripW + gap, top, stripW, H);
  c.fillStyle = pal.ivoryDim;
  c.font = `400 12px ${i.font}`;
  c.textAlign = "center";
  c.fillText("Linear", left + stripW / 2, bottom + 16);
  c.fillText("Log", left + stripW + gap + stripW / 2, bottom + 16);
  if (!phone) c.fillText("Brighter is denser", left + stripW + gap / 2, bottom + 32);
  c.restore();

  if (i.tab === "pressure") {
    const x = logAxis(1e-5, 100);
    const ticks: { v: number; label: string }[] = [];
    const step = i.rangeKm <= 20 ? 5 : 20;
    for (let v = 0; v <= yMax + 1e-9; v += step) ticks.push({ v, label: kmText(v) });
    drawGraphFrame(c, graph, x, ticks, yMax, th);
    // the Karman line, named as a convention
    if (i.rangeKm >= 100) {
      c.save();
      c.strokeStyle = pal.ivoryDim;
      c.setLineDash([6, 4]);
      c.beginPath();
      c.moveTo(graph.x, graph.y + 0.5);
      c.lineTo(graph.x + graph.w, graph.y + 0.5);
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = pal.ivory;
      c.font = `400 12px ${i.font}`;
      c.textAlign = "right";
      c.fillText(`K\u00e1rm\u00e1n line, ${kmText(100)} (a convention)`, graph.x + graph.w, graph.y - 8);
      c.restore();
    }
    drawSeries(c, graph, x, t.pressurePct, t.heightKm, yMax, { colour: pal.globe, width: 2.2 });
    drawSeries(c, graph, x, t.densityPct, t.heightKm, yMax, { colour: pal.globe, width: 1.6, dashed: true });
    if (i.toyCurve) {
      const n = 200, vals = new Float64Array(n), hs = new Float64Array(n);
      for (let k = 0; k < n; k++) {
        hs[k] = (k / (n - 1)) * yMax;
        vals[k] = isothermalRatioVariableG(hs[k]! * 1000, i.toyCurve.gm, i.toyCurve.radiusM, i.toyCurve.temperatureK, i.toyCurve.molarMassGPerMol) * 100;
      }
      drawSeries(c, graph, x, vals, hs, yMax, { colour: pal.sun, width: 1.6, dashed: true });
    }
    // the cursor
    const a = airAt(i.heightKm);
    const cy = graphY(graph, i.heightKm, yMax);
    c.save();
    c.strokeStyle = pal.ivory;
    c.setLineDash([5, 4]);
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(left - 8, cy);
    c.lineTo(graph.x + graph.w, cy);
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = pal.globe;
    for (const v of [a.pressurePct, a.densityPct]) {
      c.beginPath();
      c.arc(graphX(graph, x, v), cy, 4.5, 0, Math.PI * 2);
      c.fill();
    }
    // the cursor card: the pair of values at this height (also in the readout list)
    const cw = phone ? 190 : 232, ch = 74, cxp = graph.x + 14, cyp = Math.min(graph.y + graph.h - ch - 10, Math.max(graph.y + 8, cy - ch - 10));
    card(c, cxp, cyp, cw, ch, pal);
    c.fillStyle = pal.ivory;
    c.font = `600 13px ${i.font}`;
    c.textAlign = "left";
    c.fillText(`${kmText(i.heightKm)} up`, cxp + 12, cyp + 22);
    c.font = `400 12.5px ${i.font}`;
    c.fillText(`Air pressure ${sig(a.pressurePct, 3)}% of sea level`, cxp + 12, cyp + 43);
    c.fillText(`Air density ${sig(a.densityPct, 3)}% of sea level`, cxp + 12, cyp + 62);
    c.restore();
    c.save();
    c.fillStyle = pal.ivoryDim;
    c.font = `400 12px ${i.font}`;
    c.textAlign = "center";
    c.fillText("% of the sea-level value, log scale: each step is 100 times less", graph.x + graph.w / 2, graph.y + graph.h + 36);
    c.restore();
  } else {
    // gravity: linear, 0 to 100 percent, 0 to 450 km: the line is nearly vertical, which is the point
    const x = linearAxis(0, 100, 5);
    const ticks: { v: number; label: string }[] = [];
    for (let v = 0; v <= 450; v += 100) ticks.push({ v, label: kmText(v) });
        const ax = { at: (v: number): number => v / 100, ticks: x.ticks };
    drawGraphFrame(c, graph, ax, ticks, 450, th);
    const n = 150, vals = new Float64Array(n), hs = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      hs[k] = (k / (n - 1)) * 450;
      vals[k] = gravityPctAt(hs[k]!);
    }
    drawSeries(c, graph, ax, vals, hs, 450, { colour: pal.globe, width: 2.4 });
    const marks: { h: number; name: string }[] = [{ h: MARKED_HEIGHTS_M.karmanLine / 1000, name: kmText(100) }, { h: MARKED_HEIGHTS_M.iss / 1000, name: "ISS" }];
    c.save();
    c.font = `500 12.5px ${i.font}`;
    for (const m of marks) {
      const v = gravityPctAt(m.h), mx = graphX(graph, ax, v), my = graphY(graph, m.h, 450);
      c.fillStyle = pal.sun;
      c.beginPath();
      c.arc(mx, my, 4.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = pal.ivory;
      c.textAlign = "left";
      c.fillText(`${m.name}: ${sig(v, 3)}%`, mx - 150, my - 10);
    }
    const g = gravityPctAt(i.heightKm), gy = graphY(graph, i.heightKm, 450);
    c.fillStyle = pal.ivory;
    c.beginPath();
    c.arc(graphX(graph, ax, g), gy, 4, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = pal.ivoryDim;
    c.textAlign = "center";
    c.font = `400 12px ${i.font}`;
    c.fillText("% of the surface value, linear scale from 0 to 100", graph.x + graph.w / 2, graph.y + graph.h + 36);
    c.restore();
  }
  return { graph, strip };
}

/* ------------------------------------------------------------------ the toy */

export interface ToyInput {
  col: AirColumn;
  /** The top of the picture's height axis, km: 100, 1,000, 10,000 or 100,000. */
  viewKm: number;
  palette: Palette;
  font: string;
  tier: number;
}

export interface ToyResult {
  /** The share of the parcels now above the picture (0 to 1). */
  aboveShare: number;
  box: { x: number; y: number; w: number; h: number };
}

/** The toy: parcels as dots at their height (a fixed 0 to viewKm window), a ruler in km, and a faint "Earth today" curve behind. */
export function drawToy(c: CanvasRenderingContext2D, area: { x: number; y: number; w: number; h: number }, i: ToyInput): ToyResult {
  const pal = i.palette, col = i.col;
  const box = { x: area.x + 52, y: area.y + 22, w: Math.max(80, area.w - 70), h: area.h - 52 };
  c.save();
  c.fillStyle = "rgba(7,9,13,0.5)";
  c.strokeStyle = "rgba(243,238,226,0.35)";
  c.lineWidth = 1;
  c.fillRect(box.x, box.y, box.w, box.h);
  c.strokeRect(box.x, box.y, box.w, box.h);
  // Earth today: the isothermal comparison for the real surface values, faint
  c.strokeStyle = pal.ivoryDim;
  c.globalAlpha = 0.6;
  c.setLineDash([4, 4]);
  c.beginPath();
  const H0 = 8430;
  for (let k = 0; k <= 60; k++) {
    const hKm = (k / 60) * i.viewKm;
    const frac = isothermalFractionAbove(hKm * 1000, H0);
    const x = box.x + box.w * (1 - Math.min(1, frac)) * 0 + box.w * (0.04 + 0.5 * frac);
    const y = box.y + box.h * (1 - hKm / i.viewKm);
    if (k === 0) c.moveTo(x, y); else c.lineTo(x, y);
  }
  c.stroke();
  c.setLineDash([]);
  c.globalAlpha = 1;
  // the parcels
  c.fillStyle = pal.globe;
  const R = col.params.radiusM, viewM = i.viewKm * 1000;
  let above = 0;
  const step = Math.max(1, Math.floor(col.n / (i.tier || col.n)));
  for (let k = 0; k < col.n; k++) {
    const h = col.r[k]! - R;
    if (col.gone[k] !== 0 || h > viewM) { above++; continue; }
    if (k % step !== 0) continue;
    const x = box.x + 6 + col.x[k]! * (box.w - 12);
    const y = box.y + box.h - (h / viewM) * box.h;
    c.fillRect(x - 1, y - 1, 2.4, 2.4);
  }
  // the ruler: heights up the left edge
  c.fillStyle = pal.ivoryDim;
  c.font = `400 12px ${i.font}`;
  c.textAlign = "right";
  c.textBaseline = "middle";
  for (let k = 0; k <= 4; k++) {
    const hKm = (k / 4) * i.viewKm;
    const y = box.y + box.h * (1 - k / 4);
    c.fillText(kmText(hKm), box.x - 6, y);
    c.strokeStyle = "rgba(243,238,226,0.12)";
    c.beginPath();
    c.moveTo(box.x, y);
    c.lineTo(box.x + box.w, y);
    c.stroke();
  }
  c.restore();
  return { aboveShare: above / col.n, box };
}
