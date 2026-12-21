// Flight paths, round 2: every route, both models, calculated the same way. Pure maths (no DOM, no three.js) so each number can be tested on its own.
// Two modes, never mixed:
//   "airline-time":  speed needed = distance / the airline's time, then how far that is from a typical cruise speed.
//   "cruise-speed":  predicted time = distance / a typical cruise speed, then how far that is from the airline's time.
// What is NOT modelled (winds, routing, taxi and climb time) is stated on the page; this file adds none of it.
import type { RouteFileRecord } from "../../core/flight-routes";
import type { SourceRef } from "../../core/flights-types";
import { CRUISE_REFERENCES, DEFAULT_CRUISE_KMH } from "../../core/flights";
import { cruiseBand, routeCruise } from "../../core/flight-cruise";
import { timeOf, type TableRow, type TimeBasis } from "./model";

export type CompareMode = "airline-time" | "cruise-speed";
export const COMPARE_MODES: readonly { id: CompareMode; label: string; hint: string }[] = Object.freeze([
  { id: "airline-time", label: "Airline time → speed", hint: "Use the airline's time and work out the speed each model needs." },
  { id: "cruise-speed", label: "Cruise speed → time", hint: "Use a typical cruise speed and work out the time each model predicts." },
]);
export const DEFAULT_COMPARE_MODE: CompareMode = "airline-time";

/** A typical cruise speed, what it is, and where it comes from. One general figure for now; a route can carry its own (per aircraft type) when it is cited. */
export interface CruiseRef {
  kmh: number;
  /** The typical band the chart shades: narrowbody to widebody cruise. */
  minKmh: number;
  maxKmh: number;
  label: string;
  /** Plain words for what the number is, including what is ours. */
  basis: string;
  sources: readonly SourceRef[];
  /** true when no source states the route's aircraft type (the general figure is used and the row says so). */
  general?: boolean;
  typeId?: string;
  mach?: number;
}

/** The general figure: Mach 0.85 at 11 km (902.9 km/h, rounded to the 900 the cruise slider starts at), with the narrowbody Mach 0.79 (839 km/h) as the low end of the band. */
export const GENERAL_CRUISE: Readonly<CruiseRef> = Object.freeze({
  kmh: DEFAULT_CRUISE_KMH,
  minKmh: CRUISE_REFERENCES.narrowbodyKmh,
  maxKmh: CRUISE_REFERENCES.widebodyKmh,
  label: "Typical airliner cruise",
  basis: "Mach 0.85 at 11 km is 902.9 km/h (our arithmetic on the ISA speed of sound), rounded to 900. The band runs from Mach 0.79 (737, 839 km/h) to Mach 0.85 (A350, 787). Real cruise varies with altitude, weight and wind.",
  sources: CRUISE_REFERENCES.sources,
  general: true,
});

/** The typical cruise speed for a route: its aircraft type's (core/flight-cruise.ts, cited per type), or the general figure when no source states the type. */
export const cruiseOfRoute = (record: RouteFileRecord | undefined): CruiseRef => routeCruise(record);

/** The chart's shaded band: the lowest to the highest typical cruise among the routes' aircraft types (6.4.10), as a CruiseRef the chart can use. */
export function bandCruise(rows: readonly RouteCompare[]): CruiseRef {
  const b = cruiseBand(rows.map((r) => r.row.record));
  return { ...GENERAL_CRUISE, kmh: (b.minKmh + b.maxKmh) / 2, minKmh: b.minKmh, maxKmh: b.maxKmh, label: "Typical cruise of the routes' aircraft types", basis: "The lowest and the highest typical cruise speed among the aircraft types on the listed routes; each type's Mach number is cited on its row." };
}

export type Hemisphere = "southern" | "northern" | "cross";
export const HEMISPHERES: readonly { id: Hemisphere; label: string }[] = Object.freeze([
  { id: "southern", label: "Southern hemisphere routes" },
  { id: "northern", label: "Northern hemisphere routes" },
  { id: "cross", label: "Crossing the equator" },
]);

/** ARCHITECTURE 6.4.10: both latitudes below 0 is southern, both above 0 is northern, anything else (one of each, or an end exactly on the equator) crosses it. Derived from the endpoints, never from the file's old `group` field. */
export function hemisphereOf(fromLat: number, toLat: number): Hemisphere {
  if (fromLat < 0 && toLat < 0) return "southern";
  if (fromLat > 0 && toLat > 0) return "northern";
  return "cross";
}

/** The latitude of the route's midpoint, the x of the chart: the latitude of normalise(uA + uB), u the unit vector of each end. The same for both models and for the return flight; the date line needs no special case. */
export function midLatitude(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const u = (p: { lat: number; lon: number }): [number, number, number] => {
    const la = (p.lat * Math.PI) / 180;
    const lo = (p.lon * Math.PI) / 180;
    return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
  };
  const x = u(a);
  const y = u(b);
  const s: [number, number, number] = [x[0] + y[0], x[1] + y[1], x[2] + y[2]];
  const n = Math.hypot(s[0], s[1], s[2]);
  if (n < 1e-12) return 0; // exactly opposite ends: every great circle through them has a midpoint, none is chosen here
  return (Math.asin(Math.max(-1, Math.min(1, s[2] / n))) * 180) / Math.PI;
}

export interface ModelNumbers {
  km: number;
  /** Airline-time mode: km / hours. null when the route has no airline time. */
  speedNeededKmh: number | null;
  /** speedNeeded - cruise, km/h and % of cruise. null without an airline time. */
  speedDevKmh: number | null;
  speedDevPct: number | null;
  /** Cruise-speed mode: km / cruise, minutes. */
  timeMin: number;
  /** predicted - airline time, minutes and % of the airline time. null without an airline time. */
  timeDevMin: number | null;
  timeDevPct: number | null;
}

export interface RouteCompare {
  row: TableRow;
  hemisphere: Hemisphere;
  midLat: number;
  /** The airline's time as used, and which kind it is (the other kind when the asked-for one does not exist for this route). */
  airline: { minutes: number; basis: TimeBasis; source: SourceRef } | null;
  cruise: CruiseRef;
  globe: ModelNumbers;
  flat: ModelNumbers;
}

export function modelNumbers(km: number, airlineMin: number | null, cruise: CruiseRef): ModelNumbers {
  // a map with no line between the two places (NaN): no number follows from it
  if (!Number.isFinite(km)) return { km, speedNeededKmh: null, speedDevKmh: null, speedDevPct: null, timeMin: NaN, timeDevMin: null, timeDevPct: null };
  const timeMin = (km / cruise.kmh) * 60;
  if (airlineMin === null) return { km, speedNeededKmh: null, speedDevKmh: null, speedDevPct: null, timeMin, timeDevMin: null, timeDevPct: null };
  const speed = km / (airlineMin / 60);
  return {
    km,
    speedNeededKmh: speed,
    speedDevKmh: speed - cruise.kmh,
    speedDevPct: ((speed - cruise.kmh) / cruise.kmh) * 100,
    timeMin,
    timeDevMin: timeMin - airlineMin,
    timeDevPct: ((timeMin - airlineMin) / airlineMin) * 100,
  };
}

/** The airline time for a route in the basis asked for, or the other basis when the route has no time of that kind (so a row is never empty for a want of a label). */
export function airlineTimeFor(record: RouteFileRecord | undefined, basis: TimeBasis): RouteCompare["airline"] {
  return timeOf(record, basis) ?? timeOf(record, basis === "typical" ? "scheduled" : "typical");
}

export function compareRow(row: TableRow, basis: TimeBasis, cruise: CruiseRef = cruiseOfRoute(row.record)): RouteCompare {
  const airline = airlineTimeFor(row.record, basis);
  return {
    row,
    hemisphere: hemisphereOf(row.from.lat, row.to.lat),
    midLat: midLatitude(row.from, row.to),
    airline,
    cruise,
    globe: modelNumbers(row.globeKm, airline?.minutes ?? null, cruise),
    flat: modelNumbers(row.flatKm, airline?.minutes ?? null, cruise),
  };
}

export function compareRows(rows: readonly TableRow[], basis: TimeBasis, cruiseFor: (r: RouteFileRecord) => CruiseRef = cruiseOfRoute): RouteCompare[] {
  return rows.map((r) => compareRow(r, basis, cruiseFor(r.record)));
}

// ---------------------------------------------------------------- sorting and grouping

export type SortKey = "route" | "midLat" | "globeKm" | "flatKm" | "airline" | "cruise" | "globeKey" | "flatKey" | "globeDev" | "flatDev";
export type SortDir = "asc" | "desc";

/** The number a column sorts on, for this mode. Rows without it (no airline time) sort last in either direction. */
export function sortValue(c: RouteCompare, key: SortKey, mode: CompareMode): number | string | null {
  const v = sortValueRaw(c, key, mode);
  return typeof v === "number" && !Number.isFinite(v) ? null : v;
}
function sortValueRaw(c: RouteCompare, key: SortKey, mode: CompareMode): number | string | null {
  const m = mode === "airline-time";
  switch (key) {
    case "route":
      return `${c.row.record.from}${c.row.record.to}`;
    case "midLat":
      return c.midLat;
    case "globeKm":
      return c.globe.km;
    case "flatKm":
      return c.flat.km;
    case "airline":
      return c.airline?.minutes ?? null;
    case "cruise":
      return c.cruise.kmh;
    case "globeKey":
      return m ? c.globe.speedNeededKmh : c.globe.timeMin;
    case "flatKey":
      return m ? c.flat.speedNeededKmh : c.flat.timeMin;
    case "globeDev":
      return m ? c.globe.speedDevPct : c.globe.timeDevPct;
    case "flatDev":
      return m ? c.flat.speedDevPct : c.flat.timeDevPct;
  }
}

export function sortRows(rows: readonly RouteCompare[], key: SortKey, dir: SortDir, mode: CompareMode): RouteCompare[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = sortValue(a, key, mode);
    const y = sortValue(b, key, mode);
    if (x === null && y === null) return a.row.record.id.localeCompare(b.row.record.id);
    if (x === null) return 1;
    if (y === null) return -1;
    const d = typeof x === "string" || typeof y === "string" ? String(x).localeCompare(String(y)) : x - y;
    return d !== 0 ? sign * d : a.row.record.id.localeCompare(b.row.record.id);
  });
}

export interface RouteGroup {
  id: Hemisphere;
  label: string;
  rows: RouteCompare[];
}

/** Rows split by hemisphere in a fixed order (southern, northern, crossing), each sorted; an empty group is left out. */
export function groupRows(rows: readonly RouteCompare[], key: SortKey, dir: SortDir, mode: CompareMode): RouteGroup[] {
  return HEMISPHERES.map((h) => ({ id: h.id, label: h.label, rows: sortRows(rows.filter((r) => r.hemisphere === h.id), key, dir, mode) })).filter((g) => g.rows.length > 0);
}
/** "One list": every row in one group, sorted. */
export const oneList = (rows: readonly RouteCompare[], key: SortKey, dir: SortDir, mode: CompareMode): RouteGroup[] => (rows.length ? [{ id: "southern", label: "All routes", rows: sortRows(rows, key, dir, mode) }] : []);

/** The sentence the chart carries for a screen reader, from the data (6.4.10). Ranges and nothing else. */
export function chartSummary(pts: readonly ChartPoint[], cruise: CruiseRef, fmt: (kmh: number) => string): string {
  if (pts.length === 0) return "No route has an airline time to plot.";
  const g = pts.map((p) => p.globeKmh);
  const f = pts.map((p) => p.flatKmh);
  const r = (v: number[]): string => `${fmt(Math.min(...v))} to ${fmt(Math.max(...v))}`;
  return `Speed needed on the globe model ranges from ${r(g)}; on the flat model from ${r(f)}; typical cruise is ${fmt(cruise.minKmh)} to ${fmt(cruise.maxKmh)}.`;
}

// ---------------------------------------------------------------- chart

export interface ChartPoint {
  id: string;
  title: string;
  x: number;
  globeKmh: number;
  flatKmh: number;
}

/** One point per route with an airline time: x = the great-circle midpoint's latitude, y = the speed each model needs. Always speed, whichever mode the table is in. */
export function chartPoints(rows: readonly RouteCompare[]): ChartPoint[] {
  const out: ChartPoint[] = [];
  for (const c of rows) {
    if (c.globe.speedNeededKmh === null || c.flat.speedNeededKmh === null) continue;
    out.push({ id: c.row.record.id, title: `${c.row.from.iata} to ${c.row.to.iata}`, x: c.midLat, globeKmh: c.globe.speedNeededKmh, flatKmh: c.flat.speedNeededKmh });
  }
  return out;
}

/** A "nice" top for the speed axis: the next 500 above the largest value. */
export const chartTopKmh = (pts: readonly ChartPoint[], cruise: CruiseRef): number => Math.ceil(Math.max(cruise.maxKmh, ...pts.flatMap((p) => [p.globeKmh, p.flatKmh])) / 500) * 500;
