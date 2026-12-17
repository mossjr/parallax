// Demo 4, "Flight paths": distances, the matching circle, and both models' paths. Pure maths (no three, no DOM).
//
// Globe model: a sphere of radius EARTH_RADIUS_KM; a route is the great circle.
// Flat model: the same azimuthal equidistant disc as every other demo (centre = north pole, rho proportional to colatitude, y = 0),
// but with a PER-DEMO SCALE k. A point at colatitude c (radians) lies at distance rho = k * c * R from the centre, in km.
//   k = 1 : the standard map, true meridian distances (pole to rim = pi * R = 20,015 km).
//   The "matching circle": choose the latitude whose circle has the same circumference on the globe and on the disc.
//   Globe: the circle at colatitude c0 has circumference 2 * pi * R * sin(c0).   Disc: 2 * pi * (k * c0 * R).
//   So k = sin(c0) / c0.   Pole (c0 -> 0): k = 1.   Equator (c0 = 90 deg): k = 2 / pi.   Rim (c0 = 180 deg): k -> 0, degenerate.
// k is applied to the whole disc (every distance on it), so the disc is a real flat map at that scale; it is a parameter of this
// demo's maths only and does not touch the other demos' disc mesh.
import { EARTH_RADIUS_KM, DEG, RAD, clamp, greatCircle } from "./geo";
import type { LatLon, Vec3 } from "../contracts/core";

// ---------------------------------------------------------------- cruise speed

/**
 * Default cruise speed, km/h. Modern widebodies (Airbus A350, Boeing 787) cruise at Mach 0.85, about 900 km/h (Wikipedia, "Cruise (aeronautics)", 2026-12-17);
 * Mach 0.85 x 295.07 m/s (speed of sound at 11 km in the International Standard Atmosphere, 216.65 K) = 902.9 km/h. Narrowbodies cruise at Mach 0.78, about 830 km/h.
 */
export const CRUISE_SPEED_KMH_DEFAULT = 900;
export const CRUISE_SPEED_KMH_MIN = 500;
export const CRUISE_SPEED_KMH_MAX = 1100;
export const ISA_SPEED_OF_SOUND_11KM_MS = 295.07;
export const CRUISE_REFERENCES = Object.freeze({
  widebodyMach: 0.85,
  widebodyKmh: 0.85 * ISA_SPEED_OF_SOUND_11KM_MS * 3.6,
  narrowbodyMach: 0.78,
  narrowbodyKmh: 0.78 * ISA_SPEED_OF_SOUND_11KM_MS * 3.6,
  sources: [
    { name: "Wikipedia: Cruise (aeronautics): widebodies such as the A350 and 787 cruise at Mach 0.85 (about 900 km/h), narrowbodies at Mach 0.78 (about 830 km/h)", url: "https://en.wikipedia.org/wiki/Cruise_(aeronautics)", retrieved: "2026-12-17" },
    { name: "International Standard Atmosphere, speed of sound at 11 km = 295.07 m/s (Springer, Appendix A: The Standard Atmosphere)", url: "https://link.springer.com/content/pdf/bbm:978-981-16-9085-3/1", retrieved: "2026-12-17" },
    { name: "Jetspec / PlaneFYI type tables: 787-9 and A350-900 about 903 km/h at Mach 0.85", url: "https://planefyi.com/glossary/cruise-speed/", retrieved: "2026-12-17" },
  ],
});
export const clampCruiseKmh = (kmh: number): number => (Number.isFinite(kmh) ? clamp(kmh, CRUISE_SPEED_KMH_MIN, CRUISE_SPEED_KMH_MAX) : CRUISE_SPEED_KMH_DEFAULT);

// ---------------------------------------------------------------- distances

/** Haversine great-circle distance on the model sphere, km. */
export function haversineKm(a: LatLon, b: LatLon): number {
  const dLat = (b.lat - a.lat) * DEG;
  const dLon = (b.lon - a.lon) * DEG;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * DEG) * Math.cos(b.lat * DEG) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Vincenty's inverse formula on the WGS-84 ellipsoid, km: what a geodesic calculator publishes. The globe MODEL is a sphere, so this is
 * only for the "real Earth is slightly squashed" footnote (0.1 to 0.3 per cent different). null for nearly antipodal points, where the iteration fails.
 */
export function vincentyKm(p: LatLon, q: LatLon): number | null {
  const A = 6378137;
  const F = 1 / 298.257223563;
  const B = (1 - F) * A;
  const L = (q.lon - p.lon) * DEG;
  const U1 = Math.atan((1 - F) * Math.tan(p.lat * DEG));
  const U2 = Math.atan((1 - F) * Math.tan(q.lat * DEG));
  const sinU1 = Math.sin(U1);
  const cosU1 = Math.cos(U1);
  const sinU2 = Math.sin(U2);
  const cosU2 = Math.cos(U2);
  let lambda = L;
  let sinSigma = 0;
  let cosSigma = 0;
  let sigma = 0;
  let cosSqAlpha = 0;
  let cos2SigmaM = 0;
  let converged = false;
  for (let i = 0; i < 200; i++) {
    const sinL = Math.sin(lambda);
    const cosL = Math.cos(lambda);
    sinSigma = Math.hypot(cosU2 * sinL, cosU1 * sinU2 - sinU1 * cosU2 * cosL);
    if (sinSigma === 0) return 0;
    cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosL;
    sigma = Math.atan2(sinSigma, cosSigma);
    const sinAlpha = (cosU1 * cosU2 * sinL) / sinSigma;
    cosSqAlpha = 1 - sinAlpha * sinAlpha;
    cos2SigmaM = cosSqAlpha !== 0 ? cosSigma - (2 * sinU1 * sinU2) / cosSqAlpha : 0;
    const C = (F / 16) * cosSqAlpha * (4 + F * (4 - 3 * cosSqAlpha));
    const prev = lambda;
    lambda = L + (1 - C) * F * sinAlpha * (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM)));
    if (Math.abs(lambda - prev) < 1e-12) {
      converged = true;
      break;
    }
  }
  if (!converged) return null;
  const uSq = (cosSqAlpha * (A * A - B * B)) / (B * B);
  const kA = 1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
  const kB = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
  const dSigma = kB * sinSigma * (cos2SigmaM + (kB / 4) * (cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM) - (kB / 6) * cos2SigmaM * (-3 + 4 * sinSigma * sinSigma) * (-3 + 4 * cos2SigmaM * cos2SigmaM)));
  return (B * kA * (sigma - dSigma)) / 1000;
}

// ---------------------------------------------------------------- the matching circle

/** Where the slider starts: the equator, so the equator's circumference is identical on both models (k = 2 / pi). */
export const MATCH_LAT_DEFAULT_DEG = 0;
/** Slider ends. North end: the pole itself is degenerate (a ring of radius 0), so stop short of it. South end: the rim is degenerate (k = 0). */
export const MATCH_LAT_MAX_DEG = 85;
export const MATCH_LAT_MIN_DEG = -75;
export const clampMatchLat = (latDeg: number): number => (Number.isFinite(latDeg) ? clamp(latDeg, MATCH_LAT_MIN_DEG, MATCH_LAT_MAX_DEG) : MATCH_LAT_DEFAULT_DEG);

/** k = sin(c0) / c0 for the circle at latitude matchLatDeg (c0 = colatitude, radians). k = 1 at the north pole, 2 / pi at the equator, tends to 0 at the south rim. */
export function discScaleForMatchLat(matchLatDeg: number): number {
  const c0 = (90 - clamp(matchLatDeg, -90, 90)) * DEG;
  return c0 < 1e-9 ? 1 : Math.sin(c0) / c0;
}

/** The latitude (degrees) whose circle matches when the disc scale is k (0 < k <= 1): the inverse of discScaleForMatchLat, by bisection. */
export function matchLatForDiscScale(k: number): number {
  if (!(k > 0)) return -90;
  if (k >= 1) return 90;
  let lo = 0; // colatitude radians; sin(c)/c falls from 1 to 0 on (0, pi)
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
  /** Circumference of the disc's equator ring, km, against 40,075 km round the globe's equator. */
  equatorCircumferenceKm: number;
}

export function describeDiscScale(matchLatDeg: number): DiscScale {
  const lat = clamp(matchLatDeg, -90, 90);
  const c0 = (90 - lat) * DEG;
  const k = discScaleForMatchLat(lat);
  const R = EARTH_RADIUS_KM;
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

// ---------------------------------------------------------------- the disc at scale k

/** Position on the disc, in scene units (1 unit = one Earth radius), y = 0: discPoint(lat, lon) from geo.ts with the radius multiplied by k. x = rho sin(lon), z = rho cos(lon). */
export function discPointScaled(latDeg: number, lonDeg: number, k: number): Vec3 {
  const rho = k * (90 - latDeg) * DEG;
  const l = lonDeg * DEG;
  return [rho * Math.sin(l), 0, rho * Math.cos(l)];
}

/** Inverse of discPointScaled: the place on the globe under a point of the disc (null outside the rim, colatitude above 180 degrees). */
export function fromDiscPointScaled(p: Vec3, k: number): LatLon | null {
  const rho = Math.hypot(p[0], p[2]);
  const c = rho / k;
  if (!(k > 0) || c > Math.PI + 1e-9) return null;
  return { lat: 90 - c * RAD, lon: rho === 0 ? 0 : Math.atan2(p[0], p[2]) * RAD };
}

const toKm = (sceneUnits: number): number => sceneUnits * EARTH_RADIUS_KM;

/** Straight-line distance on the disc between two places, km: the shortest path on the flat model. */
export function flatLineKm(a: LatLon, b: LatLon, k: number): number {
  const pa = discPointScaled(a.lat, a.lon, k);
  const pb = discPointScaled(b.lat, b.lon, k);
  return toKm(Math.hypot(pb[0] - pa[0], pb[2] - pa[2]));
}

/** The straight-line distance on the disc is exactly proportional to k, so there is one k at which it equals the globe's distance for a given route. */
export function matchLatForEqualDistance(a: LatLon, b: LatLon): number | null {
  const atUnitScale = flatLineKm(a, b, 1);
  const globe = haversineKm(a, b);
  if (atUnitScale === 0 || globe === 0) return null;
  const k = globe / atUnitScale;
  return k > 1 ? null : matchLatForDiscScale(k);
}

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

// ---------------------------------------------------------------- time and speed

export const cruiseHours = (distanceKm: number, speedKmh: number): number => distanceKm / clampCruiseKmh(speedKmh);
/** The speed an aircraft would need to cover distanceKm in `minutes` of real time. */
export const speedNeededKmh = (distanceKm: number, minutes: number): number => (minutes > 0 ? distanceKm / (minutes / 60) : Infinity);

/** "12 h 30 min", "45 min", "9 h". Whole minutes. */
export function formatHoursMinutes(hours: number): string {
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60);
  const m = total - h * 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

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
  const lineKm = flatLineKm(a, b, k);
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

// ---------------------------------------------------------------- the comparison card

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
  const lineKm = flatLineKm(a, b, scale.k);
  const route = mapRouteToDisc(a, b, scale.k);
  const speed = clampCruiseKmh(opts.cruiseKmh);
  const needed: RouteComparison["needed"] = {};
  if (opts.scheduledMin !== undefined) needed.scheduled = { globeKmh: speedNeededKmh(globeKm, opts.scheduledMin), flatLineKmh: speedNeededKmh(lineKm, opts.scheduledMin) };
  if (opts.typicalMin !== undefined) needed.typical = { globeKmh: speedNeededKmh(globeKm, opts.typicalMin), flatLineKmh: speedNeededKmh(lineKm, opts.typicalMin) };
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
