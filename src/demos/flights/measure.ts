// Flight paths round 3: each path measured on each model (a 2 x 2). Pure wording and arithmetic over core's `routeMeasures` (src/core/flight-traced.ts, Karan);
// no DOM and no three.js, so the card, the hover card and the table all say the same thing and each can be tested.
//
//                         measured on the globe        measured on the flat disc
//   Globe route           the great circle             the same ground points, drawn on the disc ("traced")
//   Flat route            the disc's straight line,    the straight line on the disc
//                         drawn on the globe ("traced")
//
// "Traced" means the same ground points drawn in the other model's geometry; it is a length, nothing else (no time, speed, wind or routing).
import type { RouteMeasures } from "../../core/flight-traced";

export type MeasureModel = "globe" | "flat";
export type PathKind = "globe" | "flat";

export interface MeasureLine {
  /** Which path this line is about, for the colour swatch: the globe route is steel and the flat route is clay, in every row, whichever model measures it. */
  path: PathKind;
  label: string;
  km: number;
  /** "shortest on the globe" for the route's own line; "+3.2%" for the traced one. */
  note: string;
  /** The traced line: how much longer than the route's own, per cent; null for the route's own line or a zero-length route. */
  extraPct: number | null;
}

export interface MeasureView {
  model: MeasureModel;
  heading: string;
  own: MeasureLine;
  traced: MeasureLine;
}

export const pctText = (p: number | null): string => (p === null || !Number.isFinite(p) ? "" : `${p >= 0 ? "+" : "\u2212"}${Math.abs(p).toFixed(1)}%`);

/** The two numbers for the model being looked at: the route's own line in that model, and the other model's line traced onto it. */
export function measureView(m: RouteMeasures, model: MeasureModel, mapName?: string): MeasureView {
  if (model === "globe") {
    return {
      model,
      heading: "Measured on the globe",
      own: { path: "globe", label: "Globe route", km: m.globeOnGlobeKm, note: "shortest on the globe", extraPct: null },
      traced: { path: "flat", label: "Flat route, traced on the globe", km: m.flatOnGlobeKm, note: pctText(m.flatOnGlobeExtraPct), extraPct: m.flatOnGlobeExtraPct },
    };
  }
  return {
    model,
    heading: mapName ? `Measured on the flat map (${mapName})` : "Measured on the flat disc",
    own: { path: "flat", label: "Flat route", km: m.flatOnDiscKm, note: mapName ? "straight line on the map" : "shortest on the disc", extraPct: null },
    traced: { path: "globe", label: mapName ? "Globe route, traced on the map" : "Globe route, traced on the disc", km: m.globeOnDiscKm, note: pctText(m.globeOnDiscExtraPct), extraPct: m.globeOnDiscExtraPct },
  };
}

export interface MeasureCell {
  km: number;
  /** "great circle", "straight line" for the route's own cell, "traced" for the other. */
  kind: "own" | "traced";
}
export interface MeasureTable {
  rows: { path: PathKind; label: string; onGlobe: MeasureCell; onDisc: MeasureCell }[];
}

/** All four numbers, so nothing is hidden behind the model switch. */
export function measureTable(m: RouteMeasures): MeasureTable {
  return {
    rows: [
      { path: "globe", label: "Globe route", onGlobe: { km: m.globeOnGlobeKm, kind: "own" }, onDisc: { km: m.globeOnDiscKm, kind: "traced" } },
      { path: "flat", label: "Flat route", onGlobe: { km: m.flatOnGlobeKm, kind: "traced" }, onDisc: { km: m.flatOnDiscKm, kind: "own" } },
    ],
  };
}

/** Which model the card follows: the one the picture is closer to (the morph runs 0 globe to 1 disc). */
export const viewedModel = (morph: number): MeasureModel => (morph < 0.5 ? "globe" : "flat");

/** The sentence under the table: what "traced" means (the Methods page has the long form). */
export const TRACED_NOTE =
  "Traced means the same ground points drawn in the other model's geometry, then measured along that path. It is a length only: no time, speed, wind or routing comes into it.";
