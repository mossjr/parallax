// Flight paths, round 2: every route, both models, calculated the same way. Pure maths (no DOM, no three.js) so each number can be tested on its own.
// Two modes, never mixed:
//   "airline-time":  speed needed = distance / the airline's time, then how far that is from a typical cruise speed.
//   "cruise-speed":  predicted time = distance / a typical cruise speed, then how far that is from the airline's time.
// What is NOT modelled (winds, routing, taxi and climb time) is stated on the page; this file adds none of it.
import type { RouteFileRecord } from "../../core/flight-routes";
import type { SourceRef } from "../../core/flights-types";
import { CRUISE_REFERENCES, DEFAULT_CRUISE_KMH } from "../../core/flights";
import { greatCircle } from "../../core/geo";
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
}

/** The general figure: Mach 0.85 at 11 km (902.9 km/h, rounded to the 900 the cruise slider starts at), with the narrowbody Mach 0.79 (839 km/h) as the low end of the band. */
export const GENERAL_CRUISE: Readonly<CruiseRef> = Object.freeze({
  kmh: DEFAULT_CRUISE_KMH,
  minKmh: CRUISE_REFERENCES.narrowbodyKmh,
  maxKmh: CRUISE_REFERENCES.widebodyKmh,
  label: "Typical airliner cruise",
  basis: "Mach 0.85 at 11 km is 902.9 km/h (our arithmetic on the ISA speed of sound), rounded to 900. The band runs from Mach 0.79 (737, 839 km/h) to Mach 0.85 (A350, 787). Real cruise varies with altitude, weight and wind.",
  sources: CRUISE_REFERENCES.sources,
});

export type Hemisphere = "southern" | "northern" | "cross";
export const HEMISPHERES: readonly { id: Hemisphere; label: string }[] = Object.freeze([
  { id: "southern", label: "Southern hemisphere" },
  { id: "northern", label: "Northern hemisphere" },
  { id: "cross", label: "Crossing the equator" },
]);

/** Both ends south, both ends north, or one of each. An airport exactly on the equator counts with the other end's side. */
export function hemisphereOf(fromLat: number, toLat: number): Hemisphere {
  const s = (v: number): number => (v < 0 ? -1 : v > 0 ? 1 : 0);
  const a = s(fromLat);
  const b = s(toLat);
  if (a === 0 && b === 0) return "northern";
  if (a === 0) return b < 0 ? "southern" : "northern";
  if (b === 0) return a < 0 ? "southern" : "northern";
  return a === b ? (a < 0 ? "southern" : "northern") : "cross";
}

/** The latitude of the great-circle midpoint of the route: the x of the chart. */
export const midLatitude = (a: { lat: number; lon: number }, b: { lat: number; lon: number }): number => greatCircle(a, b, 0.5).lat;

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

export function compareRow(row: TableRow, basis: TimeBasis, cruise: CruiseRef = GENERAL_CRUISE): RouteCompare {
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

export function compareRows(rows: readonly TableRow[], basis: TimeBasis, cruiseFor: (r: RouteFileRecord) => CruiseRef = () => GENERAL_CRUISE): RouteCompare[] {
  return rows.map((r) => compareRow(r, basis, cruiseFor(r.record)));
}

// ---------------------------------------------------------------- sorting and grouping

export type SortKey = "route" | "midLat" | "globeKm" | "flatKm" | "airline" | "globeKey" | "flatKey" | "globeDev" | "flatDev";
export type SortDir = "asc" | "desc";

/** The number a column sorts on, for this mode. Rows without it (no airline time) sort last in either direction. */
export function sortValue(c: RouteCompare, key: SortKey, mode: CompareMode): number | string | null {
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
