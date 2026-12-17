// Demo 4 (Flight paths): the helpers the panel and the stage read, under the names ARCHITECTURE 6.4 and its task table use (K4a, K4e).
// Everything here is built on the primitives in flights.ts (the contract implementation: matchScale, surfacePointK, flatDistanceKm, flightRoute ...), so there is one set of maths.
// Notes on names that differ from flights.ts:
//  - speedNeededForMinutes(distanceKm, minutes) is the first version's `speedNeededKmh`; flights.ts' speedNeededKmh(distanceKm, HOURS) is the contract's. Both exist, with different names.
//  - SLIDER_MATCH_LAT_MAX_DEG / SLIDER_MATCH_LAT_MIN_DEG are the slider ends (D24: 85 N to 75 S); flights.ts' MATCH_LAT_MAX_DEG / MIN are the domain of the maths (90 N to 75 S).
import type { LatLon, Vec3 } from "../contracts/core";
import {
  breakEvenMatchLat, clampCruiseKmh, flatDistanceKm, fromDiscPointK, haversineKm, matchScale, surfacePointK, vincentyKm,
} from "./flights";
import { DEG, EARTH_RADIUS_KM, RAD, clamp, greatCircle, surfaceNormal } from "./geo";

const R = EARTH_RADIUS_KM;

/* ------------------------------------------------------------------ the matching circle */

/** Where the slider starts: the equator, so the equator's circumference is identical on both models (k = 2/pi). */
export const MATCH_LAT_DEFAULT_DEG = 0;
/** Slider ends (D24). North: the pole itself is a ring of radius 0. South: k = 0.0899 at 75 S and the disc is 1,800 km across; the rim is degenerate (k = 0). */
export const SLIDER_MATCH_LAT_MAX_DEG = 85;
export const SLIDER_MATCH_LAT_MIN_DEG = -75;
export const clampMatchLat = (latDeg: number): number => (Number.isFinite(latDeg) ? clamp(latDeg, SLIDER_MATCH_LAT_MIN_DEG, SLIDER_MATCH_LAT_MAX_DEG) : MATCH_LAT_DEFAULT_DEG);

/** k = sin(c0)/c0 (same function as matchScale). */
export const discScaleForMatchLat = matchScale;

/** The latitude whose circle matches when the disc scale is k (0 < k <= 1), by bisection; 90 for k >= 1 and -90 for k <= 0. */
export function matchLatForDiscScale(k: number): number {
  if (!(k > 0)) return -90;
  if (k >= 1) return 90;
  let lo = 0;
  let hi = Math.PI;
  for (let i = 0; i < 200 && hi - lo > 1e-14; i++) {
    const mid = (lo + hi) / 2;
    if (Math.sin(mid) / mid > k) lo = mid;
    else hi = mid;
  }
  return 90 - ((lo + hi) / 2) * RAD;
}

export interface DiscScale {
  matchLatDeg: number;
  matchColatDeg: number;
  /** Disc distance per unit of globe arc: k = sin(c0) / c0. */
  k: number;
  /** Radius of the red ring on the disc, km: k * c0 * R. Equal to the globe parallel's own radius R * sin(c0) by construction. */
  ringRadiusKm: number;
  /** Circumference of the red ring, km. The same number on the globe (the parallel) and on the disc. */
  ringCircumferenceKm: number;
  /** Radius of the whole disc (the south celestial pole's rim, colatitude 180 degrees), km: k * pi * R. */
  discRadiusKm: number;
  /** Centre (north pole) to the equator ring, km: k * (pi / 2) * R. 10,008 km on a true-distance map, 6,371 km at the default. */
  poleToEquatorKm: number;
  /** Circumference of the disc's equator ring, km, against 40,030 km round the globe's equator (R = 6371.0088). */
  equatorCircumferenceKm: number;
}

export function describeDiscScale(matchLatDeg: number): DiscScale {
  const lat = clamp(matchLatDeg, -90, 90);
  const c0 = (90 - lat) * DEG;
  const k = matchScale(lat);
  return {
    matchLatDeg: lat,
    matchColatDeg: 90 - lat,
    k,
    ringRadiusKm: k * c0 * R,
    ringCircumferenceKm: 2 * Math.PI * R * Math.sin(c0),
    discRadiusKm: k * Math.PI * R,
    poleToEquatorKm: k * (Math.PI / 2) * R,
    equatorCircumferenceKm: 2 * Math.PI * k * (Math.PI / 2) * R,
  };
}

/* ------------------------------------------------------------------ the surface and the disc at scale k */

/** Position on the disc, scene units (1 unit = one Earth radius), y = 0: the t = 1 case of surfacePointK. */
export const discPointScaled = (latDeg: number, lonDeg: number, k: number): Vec3 => surfacePointK(latDeg, lonDeg, 1, k);
/** Inverse of discPointScaled: the place under a point of the disc (null outside the rim). */
export const fromDiscPointScaled = (p: Vec3, k: number): LatLon | null => fromDiscPointK(p, k);
/** K4e: the CPU twin of the vertex shader (ARCHITECTURE 6.4.2): x and z of geo.surfacePoint multiplied by (1 - t) + t k. At t = 0 the globe point, at t = 1 discPointScaled. */
export const surfacePointScaled = surfacePointK;

/** Unit normal of the scaled surface at (lat, lon) and morph t, for pins: the shader's x/z scale s = (1 - t) + t k acts on normals as n / s on x and z, renormalised. */
export function surfaceNormalScaled(latDeg: number, lonDeg: number, t: number, k: number): Vec3 {
  const n = surfaceNormal(latDeg, lonDeg, t);
  const s = (1 - t) + t * k;
  const x = s > 1e-12 ? n[0] / s : n[0];
  const z = s > 1e-12 ? n[2] / s : n[2];
  const len = Math.hypot(x, n[1], z) || 1;
  return [x / len, n[1] / len, z / len];
}

/* ------------------------------------------------------------------ paths and distances */

const toKm = (sceneUnits: number): number => sceneUnits * R;

/** Straight-line distance on the disc between two places, km: the shortest path on the flat model (same as flatDistanceKm). */
export const flatLineKm = flatDistanceKm;

/** The latitude at which the straight disc distance equals the great-circle distance (null if no scale up to 1 does). Flat distance is linear in k. */
export function matchLatForEqualDistance(a: LatLon, b: LatLon): number | null {
  const atUnitScale = flatDistanceKm(a, b, 1);
  const globe = haversineKm(a, b);
  if (atUnitScale === 0 || globe === 0) return null;
  const k = globe / atUnitScale;
  return k > 1 ? null : matchLatForDiscScale(k);
}
export { breakEvenMatchLat };

/** The straight line on the disc as n + 1 points (scene units), evenly spaced. */
export function flatLinePoints(a: LatLon, b: LatLon, k: number, n = 64): Vec3[] {
  const pa = discPointScaled(a.lat, a.lon, k);
  const pb = discPointScaled(b.lat, b.lon, k);
  const out: Vec3[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    out.push([pa[0] + (pb[0] - pa[0]) * u, 0, pa[2] + (pb[2] - pa[2]) * u]);
  }
  return out;
}

/** The globe's great circle as n + 1 places, evenly spaced in arc length. */
export function greatCirclePath(a: LatLon, b: LatLon, n = 64): LatLon[] {
  const out: LatLon[] = [];
  for (let i = 0; i <= n; i++) out.push(greatCircle(a, b, i / n));
  return out;
}

/** The great-circle route mapped onto the disc: points in scene units, with their cumulative length in km along the drawn curve. */
export interface MappedRoute {
  places: LatLon[];
  points: Vec3[];
  /** cumulativeKm[i] = length of the curve from the start to point i. */
  cumulativeKm: number[];
  lengthKm: number;
  /** Point at fraction u (0..1) of the curve's LENGTH (not of the great-circle arc), scene units. */
  pointAt(u: number): Vec3;
}

export function mapRouteToDisc(a: LatLon, b: LatLon, k: number, n = 128): MappedRoute {
  const places = greatCirclePath(a, b, n);
  const points = places.map((p) => discPointScaled(p.lat, p.lon, k));
  const cumulativeKm = [0];
  for (let i = 1; i < points.length; i++) cumulativeKm.push(cumulativeKm[i - 1]! + toKm(Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![2] - points[i - 1]![2])));
  const lengthKm = cumulativeKm[cumulativeKm.length - 1]!;
  const pointAt = (u: number): Vec3 => {
    if (lengthKm === 0) return points[0]!;
    const target = clamp(u, 0, 1) * lengthKm;
    let lo = 0;
    let hi = cumulativeKm.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cumulativeKm[mid]! <= target) lo = mid;
      else hi = mid;
    }
    const span = cumulativeKm[hi]! - cumulativeKm[lo]!;
    const f = span === 0 ? 0 : (target - cumulativeKm[lo]!) / span;
    const p0 = points[lo]!;
    const p1 = points[hi]!;
    return [p0[0] + (p1[0] - p0[0]) * f, 0, p0[2] + (p1[2] - p0[2]) * f];
  };
  return { places, points, cumulativeKm, lengthKm, pointAt };
}

/* ------------------------------------------------------------------ time and speed */

export const cruiseHours = (distanceKm: number, speedKmh: number): number => distanceKm / clampCruiseKmh(speedKmh);
/** The speed an aircraft would need to cover distanceKm in `minutes` of real time (flights.ts' speedNeededKmh takes hours). */
export const speedNeededForMinutes = (distanceKm: number, minutes: number): number => (minutes > 0 ? distanceKm / (minutes / 60) : Infinity);

/** How far along a leg of distanceKm the aircraft is after tHours at speedKmh: 0 at departure, 1 on arrival and after. */
export const flightProgress = (distanceKm: number, speedKmh: number, tHours: number): number => (distanceKm <= 0 ? 1 : clamp((tHours * clampCruiseKmh(speedKmh)) / distanceKm, 0, 1));

export interface Playback {
  /** The hours the globe aircraft needs and the hours the flat aircraft needs, at the same cruise speed. */
  globeHours: number;
  flatHours: number;
  globe: LatLon;
  /** The aircraft on the straight line across the disc, scene units. */
  flatLine: Vec3;
  /** The aircraft on the globe's route mapped to the disc, scene units, moving at the same speed along that curve. */
  flatRoute: Vec3;
  globeProgress: number;
  flatLineProgress: number;
  flatRouteProgress: number;
}

/** Both aircraft leave together at the same cruise speed; each model's own distance decides when it arrives. `route` is mapRouteToDisc(a, b, k). */
export function playbackAt(a: LatLon, b: LatLon, k: number, route: MappedRoute, speedKmh: number, tHours: number): Playback {
  const globeKm = haversineKm(a, b);
  const lineKm = flatDistanceKm(a, b, k);
  const pg = flightProgress(globeKm, speedKmh, tHours);
  const pl = flightProgress(lineKm, speedKmh, tHours);
  const pr = flightProgress(route.lengthKm, speedKmh, tHours);
  const pa = discPointScaled(a.lat, a.lon, k);
  const pb = discPointScaled(b.lat, b.lon, k);
  return {
    globeHours: cruiseHours(globeKm, speedKmh),
    flatHours: cruiseHours(lineKm, speedKmh),
    globe: greatCircle(a, b, pg),
    flatLine: [pa[0] + (pb[0] - pa[0]) * pl, 0, pa[2] + (pb[2] - pa[2]) * pl],
    flatRoute: route.pointAt(pr),
    globeProgress: pg,
    flatLineProgress: pl,
    flatRouteProgress: pr,
  };
}

/* ------------------------------------------------------------------ the comparison card */

export interface RealTimes {
  /** Scheduled departure-to-arrival time from the timetable, minutes. */
  scheduledMin?: number;
  /** Typical (median of recent actual) departure-to-arrival time, minutes. */
  typicalMin?: number;
}
export interface NeededSpeeds {
  globeKmh: number;
  flatLineKmh: number;
}
export interface RouteComparison {
  scale: DiscScale;
  globeKm: number;
  /** Same route on the WGS-84 ellipsoid (what a geodesic calculator publishes), or null if the iteration fails. A footnote, not part of the model. */
  ellipsoidKm: number | null;
  flatLineKm: number;
  /** Length of the globe's route as drawn on the disc, km. */
  flatRouteKm: number;
  /** flatLineKm / globeKm. */
  flatOverGlobe: number;
  cruise: { speedKmh: number; globeHours: number; flatHours: number };
  /** The speed needed to match each real time, on each model. */
  needed: { scheduled?: NeededSpeeds; typical?: NeededSpeeds };
}

export function compareRoute(a: LatLon, b: LatLon, opts: { matchLatDeg: number; cruiseKmh: number } & RealTimes): RouteComparison {
  const scale = describeDiscScale(opts.matchLatDeg);
  const globeKm = haversineKm(a, b);
  const lineKm = flatDistanceKm(a, b, scale.k);
  const route = mapRouteToDisc(a, b, scale.k);
  const speed = clampCruiseKmh(opts.cruiseKmh);
  const needed: RouteComparison["needed"] = {};
  if (opts.scheduledMin !== undefined) needed.scheduled = { globeKmh: speedNeededForMinutes(globeKm, opts.scheduledMin), flatLineKmh: speedNeededForMinutes(lineKm, opts.scheduledMin) };
  if (opts.typicalMin !== undefined) needed.typical = { globeKmh: speedNeededForMinutes(globeKm, opts.typicalMin), flatLineKmh: speedNeededForMinutes(lineKm, opts.typicalMin) };
  return {
    scale,
    globeKm,
    ellipsoidKm: vincentyKm(a, b),
    flatLineKm: lineKm,
    flatRouteKm: route.lengthKm,
    flatOverGlobe: globeKm === 0 ? 1 : lineKm / globeKm,
    cruise: { speedKmh: speed, globeHours: globeKm / speed, flatHours: lineKm / speed },
    needed,
  };
}
