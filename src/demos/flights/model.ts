// Demo 4 (Flight paths): the numbers behind the panel, the card and the clock, with no DOM and no three.js so they can be tested on their own.
// Every figure comes from core (flights.ts, flights-ui.ts, flight-routes.ts); nothing here is a model of its own.
import { routeMeasures, type RouteMeasures } from "../../core/flight-traced";
import type { FlatModelId, LatLon } from "../../contracts/core";
import { flatKmOnMap, flightOnMap, pointAlong, usesDiscGeometry, type MapFlight } from "./maps";
import { flatModelById } from "../../core/flat-models";
import type { Airport } from "../../core/flights-types";
import type { RouteFileRecord } from "../../core/flight-routes";
import type { SourceRef } from "../../core/flights-types";
import { clampCruiseKmh, flatDistanceKm, fromDiscPointK, haversineKm, matchScale, speedNeededKmh, surfacePointK } from "../../core/flights";
import {
  clampMatchLat,
  compareRoute,
  describeDiscScale,
  discPointScaled,
  flightProgress,
  mapRouteToDisc,
  matchLatForEqualDistance,
  type MappedRoute,
  type RouteComparison,
} from "../../core/flights-ui";
import { greatCircle } from "../../core/geo";

export type TimeBasis = "scheduled" | "typical";
export const SPEED_STEPS = [1, 2, 4, 8] as const;
export type SpeedStep = (typeof SPEED_STEPS)[number];

/** At 1x the longest flight on screen takes this many real seconds (ARCHITECTURE 6.4.4). */
export const CLOCK_SECONDS_AT_1X = 20;

export interface RouteSel {
  from: Airport;
  to: Airport;
  /** The curated record behind the airline times, if this is one of the listed routes. */
  record?: RouteFileRecord;
}

export const placeOf = (a: Airport): LatLon => ({ lat: a.lat, lon: a.lon });

/** The scheduled or typical time of a curated route, with where it came from. null when the route has none (any two airports). */
export function timeOf(record: RouteFileRecord | undefined, basis: TimeBasis): { minutes: number; basis: TimeBasis; source: SourceRef } | null {
  if (!record) return null;
  if (basis === "typical" && record.typicalMin !== undefined && record.typicalSource) return { minutes: record.typicalMin, basis, source: record.typicalSource };
  if (basis === "scheduled") return { minutes: record.blockMin, basis, source: record.blockSource };
  return null;
}

/** Typical is the default because it is what recent flights took; a route without a typical time falls back to the scheduled one. */
export const defaultBasis = (record: RouteFileRecord | undefined): TimeBasis => (record?.typicalMin !== undefined ? "typical" : "scheduled");

export interface Comparison {
  rc: RouteComparison;
  /** Round 3: each path measured on each model (core/flight-traced.ts), at this matching latitude. null where the map gives no straight line between the places ("This model doesn't say"). */
  measures: RouteMeasures | null;
  /** ARCHITECTURE 6.11: the flat map the flat figures are for, and (for the maps that are not the monopole's geometry) the lines and figures on it. */
  model: FlatModelId;
  mapFlight: MapFlight | null;
  globeKm: number;
  /** The straight line on the map, km. NaN where the map does not say. */
  flatKm: number;
  /** The time the "speed needed" lines use, or null (any two airports, or a route with no time of that kind). */
  time: ReturnType<typeof timeOf>;
  needGlobeKmh: number | null;
  needFlatKmh: number | null;
  /** The matching latitude at which this route's flat distance equals its globe distance (null when it would need a disc bigger than k = 1). */
  equalAtLat: number | null;
}

/**
 * `model` and `scale` are the flat map and its scale (ARCHITECTURE 6.11). The monopole and the infinite plane share one geometry, so for them every figure is the disc's own
 * (the plane has no rim and nothing else changes); the bi-polar map and the periodic rectangle take Karan's figures (core/flat-model-flights.ts).
 */
export function compare(sel: RouteSel, matchLatDeg: number, cruiseKmh: number, basis: TimeBasis, model: FlatModelId = "monopole", scale?: number): Comparison {
  const a = placeOf(sel.from);
  const b = placeOf(sel.to);
  const lat = clampMatchLat(matchLatDeg);
  const time = timeOf(sel.record, basis);
  const rc0 = compareRoute(a, b, { matchLatDeg: lat, cruiseKmh, ...(sel.record ? { scheduledMin: sel.record.blockMin } : {}), ...(sel.record?.typicalMin !== undefined ? { typicalMin: sel.record.typicalMin } : {}) });
  const mf = flightOnMap(model, a, b, lat, scale ?? flatModelById(model).scaleOf(lat));
  if (!mf) {
    return {
      rc: rc0,
      measures: routeMeasures(a, b, lat),
      model,
      mapFlight: null,
      globeKm: rc0.globeKm,
      flatKm: rc0.flatLineKm,
      time,
      needGlobeKmh: time ? speedNeededKmh(rc0.globeKm, time.minutes / 60) : null,
      needFlatKmh: time ? speedNeededKmh(rc0.flatLineKm, time.minutes / 60) : null,
      equalAtLat: matchLatForEqualDistance(a, b),
    };
  }
  const flatKm = mf.flatKm ?? NaN;
  const speed = rc0.cruise.speedKmh;
  const rc: RouteComparison = {
    ...rc0,
    flatLineKm: flatKm,
    flatRouteKm: mf.mappedKm ?? NaN,
    flatOverGlobe: rc0.globeKm === 0 ? 1 : flatKm / rc0.globeKm,
    cruise: { ...rc0.cruise, flatHours: flatKm / speed },
  };
  return {
    rc,
    measures: mf.measures,
    model,
    mapFlight: mf,
    globeKm: rc.globeKm,
    flatKm,
    time,
    needGlobeKmh: time ? speedNeededKmh(rc.globeKm, time.minutes / 60) : null,
    needFlatKmh: time && Number.isFinite(flatKm) ? speedNeededKmh(flatKm, time.minutes / 60) : null,
    // "the matching latitude where flat equals globe" is a statement about the monopole's scale; other maps do not have it
    equalAtLat: null,
  };
}

/** "12 h 36 min", "45 min". Whole minutes. */
export function hm(hours: number): string {
  if (!Number.isFinite(hours)) return "—";
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60);
  const m = total - h * 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
export const minutesText = (min: number): string => hm(min / 60);

/** A matching latitude as the panel says it: "0° (Equator)", "34° S", "26° N". */
export function latText(deg: number): string {
  const r = Math.round(deg * 10) / 10;
  if (Math.abs(r) < 0.05) return "0° (Equator)";
  const v = Math.abs(r) % 1 === 0 ? String(Math.abs(r)) : Math.abs(r).toFixed(1);
  return `${v}° ${r > 0 ? "N" : "S"}`;
}

/* ------------------------------------------------------------------ the three aircraft */

export type PlaneKind = "globe" | "flat" | "third";

export interface Timing {
  globeHours: number;
  flatHours: number;
  thirdHours: number;
  /** The clock runs from 0 to this many hours: the longest flight that is on screen. */
  spanHours: number;
}

export function timing(globeKm: number, flatKm: number, mappedKm: number, cruiseKmh: number, third: boolean): Timing {
  const v = clampCruiseKmh(cruiseKmh);
  const globeHours = globeKm / v;
  const flatHours = flatKm / v;
  const thirdHours = mappedKm / v;
  return { globeHours, flatHours, thirdHours, spanHours: Math.max(globeHours, flatHours, third ? thirdHours : 0, 1e-6) };
}

/** Simulated hours per real second so the span takes 20 s at 1x. */
export const clockRate = (spanHours: number, step: SpeedStep): number => (spanHours / CLOCK_SECONDS_AT_1X) * step;

/** How far along (0..1) each aircraft is after `clockH` hours: each flies its own distance at the same speed and stops at its own arrival. */
export function progressAt(clockH: number, t: Timing): Record<PlaneKind, number> {
  const f = (h: number): number => (h <= 0 ? 1 : Math.min(1, Math.max(0, clockH / h)));
  return { globe: f(t.globeHours), flat: f(t.flatHours), third: f(t.thirdHours) };
}

export { flightProgress };

/**
 * The place under an aircraft at progress p (0..1 of its own path). The straight line is walked on the disc and then mapped back to latitude and
 * longitude, so one picture serves both models (the same latitude and longitude go through the morph). `route` is the great circle drawn on the disc.
 */
export function planePlace(kind: PlaneKind, p: number, a: LatLon, b: LatLon, k: number, route: MappedRoute, mf: MapFlight | null = null): LatLon {
  const u = Math.min(1, Math.max(0, p));
  if (kind === "globe") return greatCircle(a, b, u);
  if (mf) {
    // another flat map: walk the line the map drew (the straight line for the flat aircraft, the great circle as drawn on the map for the third), and ask the map what is under that point
    const line = kind === "flat" ? mf.flat : mf.globe;
    if (!line) return a;
    const map = flatModelById(mf.model);
    return pointAlong(line, u, (q) => map.fromPlane(q, mf.scale));
  }
  if (kind === "flat") {
    const pa = discPointScaled(a.lat, a.lon, k);
    const pb = discPointScaled(b.lat, b.lon, k);
    return fromDiscPointK([pa[0] + (pb[0] - pa[0]) * u, 0, pa[2] + (pb[2] - pa[2]) * u], k) ?? a;
  }
  return fromDiscPointK(route.pointAt(u), k) ?? a;
}

export { discPointScaled, mapRouteToDisc, matchScale, describeDiscScale, surfacePointK, haversineKm, flatDistanceKm };

/** The route list on the card and in the table, one row per record whose two airports are in the airports file. */
export interface TableRow {
  record: RouteFileRecord;
  from: Airport;
  to: Airport;
  globeKm: number;
  /** The straight line on the chosen map, km; NaN where the map gives no line between the two places. */
  flatKm: number;
}

export function tableRows(records: readonly RouteFileRecord[], byIata: ReadonlyMap<string, Airport>, matchLatDeg: number, model: FlatModelId = "monopole", scale?: number): TableRow[] {
  const lat = clampMatchLat(matchLatDeg);
  const k = matchScale(lat);
  const s = scale ?? flatModelById(model).scaleOf(lat);
  const rows: TableRow[] = [];
  for (const r of records) {
    const from = byIata.get(r.from);
    const to = byIata.get(r.to);
    if (!from || !to) continue;
    rows.push({ record: r, from, to, globeKm: haversineKm(from, to), flatKm: usesDiscGeometry(model) ? flatDistanceKm(from, to, k) : flatKmOnMap(model, from, to, s) });
  }
  return rows;
}
