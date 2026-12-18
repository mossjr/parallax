// Flight paths round 3 (Kyle): each path measured on each model, a 2 x 2.
//
//                         measured on the globe              measured on the flat disc
//   Globe route           great-circle distance              the same ground points, drawn on the disc, arc length ("traced")
//   Flat route            the disc's straight line, mapped   straight-line distance on the disc
//                         back onto the sphere ("traced")
//
// "Traced" means: take the ground points of the path (the same places on the Earth), draw them in the other model's geometry, and measure the length of
// the path that results. It is geometry only: no time, speed, wind or routing comes into it.
//   - Globe route on the disc: the great circle sampled densely, each sample placed on the disc by the demo's own map (azimuthal equidistant, centre = north
//     pole, scale k set by the matching ring), the straight segments between samples summed.
//   - Flat route on the globe: the straight line on the disc sampled densely (equal steps), each sample mapped back to a latitude and longitude by the inverse of
//     the same map, the great-circle distances between neighbouring samples summed.
// A sampled polyline is never longer than the curve it approximates, so each sum approaches the true length from below. We double the samples until the sum changes by
// no more than CONVERGENCE_TOLERANCE (0.01%, a tenth of the 0.1% the brief allows) and report how much the last doubling changed it.
//
// The two untraced numbers are the ones the demo already uses: haversine on the model sphere, and the straight chord on the disc at the same k.
import { DEG, EARTH_RADIUS_KM, RAD, clamp, greatCircle } from "./geo";
import type { LatLon } from "../contracts/core";
import { MATCH_LAT_MAX_DEG, MATCH_LAT_MIN_DEG, EQUATOR_MATCH_LAT_DEG, flatDistanceKm, haversineKm, matchScale } from "./flights";

const R = EARTH_RADIUS_KM;

/** First sample count tried, and the ceiling. Each doubling is checked against the previous one. */
export const TRACED_MIN_SAMPLES = 256;
export const TRACED_MAX_SAMPLES = 32768;
/** The sum is accepted when doubling the samples changes it by no more than this fraction. */
export const CONVERGENCE_TOLERANCE = 1e-4;

export interface TracedLength {
  km: number;
  /** Samples (segments + 1) in the accepted polyline. */
  samples: number;
  /** |L(n) - L(n / 2)| / L(n): how much the last doubling changed the length. */
  relChange: number;
}

/** The disc position of a place, in km at scale k: rho = k R colatitude, measured from the pole, angle = longitude. x = rho sin(lon), z = rho cos(lon), as in flights.ts. */
function discKm(latDeg: number, lonDeg: number, k: number): [number, number] {
  const rho = k * R * (90 - latDeg) * DEG;
  const l = lonDeg * DEG;
  return [rho * Math.sin(l), rho * Math.cos(l)];
}

/** The place under a disc position (km, scale k): the inverse of discKm. */
function placeUnderDiscKm(x: number, z: number, k: number): LatLon {
  const rho = Math.hypot(x, z);
  return { lat: 90 - (rho / (k * R)) * RAD, lon: rho === 0 ? 0 : Math.atan2(x, z) * RAD };
}

/** Length on the disc of the great circle from a to b sampled at n points, km. */
export function globeRouteOnDiscAtSamples(a: LatLon, b: LatLon, k: number, n: number): number {
  let prev = discKm(a.lat, a.lon, k);
  let sum = 0;
  for (let i = 1; i < n; i++) {
    const u = i / (n - 1);
    const g = i === n - 1 ? b : greatCircle(a, b, u);
    const p = discKm(g.lat, g.lon, k);
    sum += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    prev = p;
  }
  return sum;
}

/** Length on the sphere of the disc's straight line from a to b sampled at n points, km. */
export function flatRouteOnGlobeAtSamples(a: LatLon, b: LatLon, k: number, n: number): number {
  const [ax, az] = discKm(a.lat, a.lon, k);
  const [bx, bz] = discKm(b.lat, b.lon, k);
  let prev: LatLon = a;
  let sum = 0;
  for (let i = 1; i < n; i++) {
    const u = i / (n - 1);
    const p = i === n - 1 ? b : placeUnderDiscKm(ax + (bx - ax) * u, az + (bz - az) * u, k);
    sum += haversineKm(prev, p);
    prev = p;
  }
  return sum;
}

function converge(f: (n: number) => number): TracedLength {
  let n = TRACED_MIN_SAMPLES;
  let prev = f(n);
  for (;;) {
    n *= 2;
    const cur = f(n);
    const rel = cur === 0 ? 0 : Math.abs(cur - prev) / cur;
    if (rel <= CONVERGENCE_TOLERANCE || n >= TRACED_MAX_SAMPLES) return { km: cur, samples: n, relChange: rel };
    prev = cur;
  }
}

/** The great circle from a to b, drawn on the disc at scale k, its length in km. Converged to CONVERGENCE_TOLERANCE. */
export const globeRouteOnDisc = (a: LatLon, b: LatLon, k: number): TracedLength => (a.lat === b.lat && a.lon === b.lon ? { km: 0, samples: 2, relChange: 0 } : converge((n) => globeRouteOnDiscAtSamples(a, b, k, n)));

/** The disc's straight line from a to b (scale k), mapped back onto the sphere, its length in km. Converged to CONVERGENCE_TOLERANCE. */
export const flatRouteOnGlobe = (a: LatLon, b: LatLon, k: number): TracedLength => (a.lat === b.lat && a.lon === b.lon ? { km: 0, samples: 2, relChange: 0 } : converge((n) => flatRouteOnGlobeAtSamples(a, b, k, n)));

export interface RouteMeasures {
  matchLatDeg: number;
  k: number;
  /** Globe route on the globe: the great circle (haversine on the model sphere). */
  globeOnGlobeKm: number;
  /** Flat route on the globe: the disc's straight line traced onto the sphere. Always >= globeOnGlobeKm. */
  flatOnGlobeKm: number;
  /** Globe route on the disc: the great circle traced onto the disc. Always >= flatOnDiscKm. */
  globeOnDiscKm: number;
  /** Flat route on the disc: the straight line (chord) at scale k. */
  flatOnDiscKm: number;
  /** How far the traced figure exceeds the route's own, % (flatOnGlobe / globeOnGlobe - 1, and globeOnDisc / flatOnDisc - 1); null for a zero-length route. */
  flatOnGlobeExtraPct: number | null;
  globeOnDiscExtraPct: number | null;
  /** Worst relative change on the last doubling of the two traced sums (the convergence the page states). */
  relChange: number;
  samples: { flatOnGlobe: number; globeOnDisc: number };
}

/** All four numbers for one route at one matching latitude (clamped to the slider's domain, as flightRoute does). */
export function routeMeasures(a: LatLon, b: LatLon, matchLatDeg: number): RouteMeasures {
  const lat0 = clamp(Number.isFinite(matchLatDeg) ? matchLatDeg : EQUATOR_MATCH_LAT_DEG, MATCH_LAT_MIN_DEG, MATCH_LAT_MAX_DEG);
  const k = matchScale(lat0);
  const globeOnGlobeKm = haversineKm(a, b);
  const flatOnDiscKm = flatDistanceKm(a, b, k);
  const fog = flatRouteOnGlobe(a, b, k);
  const god = globeRouteOnDisc(a, b, k);
  return {
    matchLatDeg: lat0,
    k,
    globeOnGlobeKm,
    flatOnGlobeKm: fog.km,
    globeOnDiscKm: god.km,
    flatOnDiscKm,
    flatOnGlobeExtraPct: globeOnGlobeKm > 0 ? (fog.km / globeOnGlobeKm - 1) * 100 : null,
    globeOnDiscExtraPct: flatOnDiscKm > 0 ? (god.km / flatOnDiscKm - 1) * 100 : null,
    relChange: Math.max(fog.relChange, god.relChange),
    samples: { flatOnGlobe: fog.samples, globeOnDisc: god.samples },
  };
}
