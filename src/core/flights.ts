// Demo 4, "Flight paths" (ARCHITECTURE 6.4): distances, the matching circle, the two route styles, playback maths. Pure (no three, no DOM).
// Implements the maths half of FlightsCoreApi (src/core/flights-types.ts); the data half is airports.ts and flight-routes.ts.
//
// Globe model: a sphere of radius EARTH_RADIUS_KM, a route is the great circle.
// Flat model: the azimuthal equidistant disc of every other demo (centre = north pole, y = 0) with a PER-DEMO scale k: a point at colatitude c
// (radians) is at distance rho = k * R * c from the centre. k = 1 is the standard map with true meridian distances.
// The matching circle: the parallel at latitude phi0 (colatitude c0) has circumference 2*pi*R*sin(c0) on the globe and 2*pi*k*R*c0 on the disc,
// so k = sin(c0) / c0. Pole: k = 1. Equator: k = 2/pi (the default). The scale is applied to the whole disc and every distance on it, in this demo only.
import { DEG, EARTH_RADIUS_KM, RAD, clamp, greatCircle, norm180, surfacePoint } from "./geo";
import type { LatLon, Vec3 } from "../contracts/core";
import type { FlightRoute } from "./flights-types";

const R = EARTH_RADIUS_KM;

// ---------------------------------------------------------------- cruise speed

/** Default cruise speed, km/h: a Mach 0.85 airliner at 11 km (speed of sound 295.07 m/s there) flies 902.9 km/h. See CRUISE_REFERENCES. */
export const DEFAULT_CRUISE_KMH = 900;
/** Slider range (Vikram, 6.4.5): 600 is just under the Dash 8-400 turboprop's maximum cruise (667 km/h); 1000 is above the fastest airliner cruise in the sources (Mach 0.85 to 0.86, about 900 to 910 km/h). */
export const CRUISE_KMH_MIN = 600;
export const CRUISE_KMH_MAX = 1000;
export const ISA_SPEED_OF_SOUND_11KM_MS = 295.07;
export const clampCruiseKmh = (kmh: number): number => (Number.isFinite(kmh) ? clamp(kmh, CRUISE_KMH_MIN, CRUISE_KMH_MAX) : DEFAULT_CRUISE_KMH);

/** Where the default and the range come from. Manufacturer pages and one standards table; each read 2026-12-17. */
export const CRUISE_REFERENCES = Object.freeze({
  widebodyMach: 0.85,
  widebodyKmh: 0.85 * ISA_SPEED_OF_SOUND_11KM_MS * 3.6,
  narrowbodyMach: 0.79,
  narrowbodyKmh: 0.79 * ISA_SPEED_OF_SOUND_11KM_MS * 3.6,
  turbopropMaxCruiseKmh: 667,
  soundSpeed11kmKmh: ISA_SPEED_OF_SOUND_11KM_MS * 3.6,
  sources: [
    { url: "https://mediaassets.airbus.com/pm_38_779_779058-n6v35af71o.pdf", retrieved: "2026-12-17", note: "Airbus A350 Family Facts and Figures, January 2026: Cruise Mach 0.85 (A350-900 and A350-1000)" },
    { url: "https://www.boeing.com/content/dam/boeing/v2/company/history/pdf/Boeing_Products.pdf", retrieved: "2026-12-17", note: "Boeing, Select Products in Boeing History: 787 cruising speed Mach 0.85" },
    { url: "https://businessjets.boeing.com/wp-content/uploads/2026/04/BBJ-Select-Brochure-04-26.pdf", retrieved: "2026-12-17", note: "Boeing BBJ Select brochure: 737-7 and 737-8 typical cruise speed Mach 0.79 (the narrowbody figure)" },
    { url: "https://dehavilland.com/wp-content/uploads/2025/01/DHC_Dash8_SpecSheet_v9_DIGITAL.pdf", retrieved: "2026-12-17", note: "De Havilland Canada Dash 8-400 specifications, January 2025: maximum cruise speed 667 km/h (360 kt), the slow end of the slider" },
    { url: "https://link.springer.com/content/pdf/bbm:978-981-16-9085-3/1", retrieved: "2026-12-17", note: "Springer, Appendix A The Standard Atmosphere (ISA): at 11,000 m, T = 216.65 K and the speed of sound is 295.07 m/s" },
  ],
  /** Our arithmetic, not a citation: Mach 0.85 x 295.07 m/s x 3.6 = 902.9 km/h, so 900 is the round figure. */
  note: "Mach 0.85 at 11 km is 902.9 km/h (our arithmetic on the ISA speed of sound); 900 km/h is that rounded. Real cruise varies with altitude, temperature, weight and wind.",
});

// ---------------------------------------------------------------- distances

/** Haversine great-circle distance on the model sphere, km. */
export function haversineKm(a: LatLon, b: LatLon): number {
  const dLat = (b.lat - a.lat) * DEG;
  const dLon = (b.lon - a.lon) * DEG;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * DEG) * Math.cos(b.lat * DEG) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Vincenty's inverse formula on the WGS-84 ellipsoid, km: what a geodesic calculator publishes. The globe MODEL is a sphere, so this is only
 * for the "the real Earth is slightly squashed" footnote (0.1 to 0.3 per cent different). null for nearly antipodal points, where the iteration fails.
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

export const EQUATOR_MATCH_LAT_DEG = 0 as const;
/** Domain of the maths: the pole (k = 1, the ring is a point) down to 75 S (ARCHITECTURE D24, the slider's south end; k = 0.0899, the disc is 1,800 km across). Past that sin(c0)/c0 heads to 0 at the rim and the whole disc collapses (6.4.1). The slider itself stops at 85 N (clampMatchLat, flights-ui.ts). */
export const MATCH_LAT_MAX_DEG = 90 as const;
export const MATCH_LAT_MIN_DEG = -75 as const;

/** k = sin(c0) / c0, c0 = (90 - matchLat) in radians. 1 at the pole, 2/pi at the equator, 0.1910 at 60 S. */
export function matchScale(matchLatDeg: number): number {
  const c0 = (90 - clamp(matchLatDeg, -90, 90)) * DEG;
  return c0 < 1e-9 ? 1 : Math.sin(c0) / c0;
}

const K_AT_CAP = matchScale(MATCH_LAT_MIN_DEG);

/** Inverse of matchScale on the allowed range, by bisection. null if k is outside [matchScale(MATCH_LAT_MIN_DEG), 1]. */
export function matchLatForScale(k: number): number | null {
  if (!Number.isFinite(k) || k > 1 + 1e-12 || k < K_AT_CAP - 1e-12) return null;
  if (k >= 1) return MATCH_LAT_MAX_DEG;
  let lo = 0; // colatitude, radians; sin(c)/c falls from 1 to 0 on (0, pi)
  let hi = Math.PI;
  for (let i = 0; i < 200 && hi - lo > 1e-15; i++) {
    const mid = (lo + hi) / 2;
    if (Math.sin(mid) / mid > k) lo = mid;
    else hi = mid;
  }
  return clamp(90 - ((lo + hi) / 2) * RAD, MATCH_LAT_MIN_DEG, MATCH_LAT_MAX_DEG);
}

/** Disc radius, km: k * pi * R (the rim is colatitude 180 degrees). 12,742 km at the equator scale. */
export const discRadiusKm = (k: number): number => k * Math.PI * R;
/** Circumference of the matching circle, km: 2 * pi * R * cos(matchLat). The same number on both models by construction (6.4.1). */
export const ringCircumferenceKm = (matchLatDeg: number): number => 2 * Math.PI * R * Math.cos(clamp(matchLatDeg, -90, 90) * DEG);
/** Radius of the red ring on the disc, km: k * R * c0 (equals R * cos(matchLat)). */
export const ringRadiusOnDiscKm = (matchLatDeg: number): number => matchScale(matchLatDeg) * R * (90 - clamp(matchLatDeg, -90, 90)) * DEG;

/** Like geo.surfacePoint, with the disc scaled by k: x and z are multiplied by (1 - t) + t * k (the vertex shader uses the same factor). Scene units. */
export function surfacePointK(latDeg: number, lonDeg: number, t: number, k: number): Vec3 {
  const p = surfacePoint(latDeg, lonDeg, t);
  const s = 1 - t + t * k;
  return [p[0] * s, p[1], p[2] * s];
}

/** Inverse of the disc position at scale k (y is ignored). null outside the rim. */
export function fromDiscPointK(p: Vec3, k: number): LatLon | null {
  const rho = Math.hypot(p[0], p[2]);
  if (!(k > 0)) return null;
  const c = rho / k;
  if (c > Math.PI + 1e-9) return null;
  return { lat: 90 - c * RAD, lon: rho === 0 ? 0 : Math.atan2(p[0], p[2]) * RAD };
}

const discXZ = (lat: number, lon: number, k: number): [number, number] => {
  const rho = k * (90 - lat) * DEG;
  const l = lon * DEG;
  return [rho * Math.sin(l), rho * Math.cos(l)];
};

/** Straight-line distance between two places on the disc, km, at scale k. Linear in k. */
export function flatDistanceKm(a: LatLon, b: LatLon, k: number): number {
  const [ax, az] = discXZ(a.lat, a.lon, k);
  const [bx, bz] = discXZ(b.lat, b.lon, k);
  return Math.hypot(bx - ax, bz - az) * R;
}

// ---------------------------------------------------------------- one route on both models

/** Samples per path unless the caller says otherwise. */
export const DEFAULT_ROUTE_SAMPLES = 256;

/**
 * Everything the demo draws and the card reads (6.4.3). `n` is the number of samples in each path, endpoints included (n >= 2).
 * globePath: equal steps along the great circle. flatPath: equal steps along the straight chord on the disc, mapped back to lat/lon.
 * mappedCumKm: cumulative km along the globe's route as drawn on the disc, at each globePath sample.
 */
export function flightRoute(a: LatLon, b: LatLon, matchLatDeg: number, n = DEFAULT_ROUTE_SAMPLES): FlightRoute {
  const count = Math.max(2, Math.floor(Number.isFinite(n) ? n : DEFAULT_ROUTE_SAMPLES));
  const lat0 = clamp(Number.isFinite(matchLatDeg) ? matchLatDeg : EQUATOR_MATCH_LAT_DEG, MATCH_LAT_MIN_DEG, MATCH_LAT_MAX_DEG);
  const k = matchScale(lat0);
  const globePath: LatLon[] = [];
  const flatPath: LatLon[] = [];
  const mappedCumKm: number[] = [];
  const [ax, az] = discXZ(a.lat, a.lon, k);
  const [bx, bz] = discXZ(b.lat, b.lon, k);
  let prevX = 0;
  let prevZ = 0;
  let cum = 0;
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1);
    // the endpoints are returned exactly, not through the great-circle formula
    const g = i === 0 ? { lat: a.lat, lon: a.lon } : i === count - 1 ? { lat: b.lat, lon: b.lon } : greatCircle(a, b, u);
    globePath.push(g);
    const [gx, gz] = discXZ(g.lat, g.lon, k);
    if (i > 0) cum += Math.hypot(gx - prevX, gz - prevZ) * R;
    mappedCumKm.push(cum);
    prevX = gx;
    prevZ = gz;
    if (i === 0) flatPath.push({ lat: a.lat, lon: a.lon });
    else if (i === count - 1) flatPath.push({ lat: b.lat, lon: b.lon });
    else flatPath.push(fromDiscPointK([ax + (bx - ax) * u, 0, az + (bz - az) * u], k) ?? { lat: a.lat, lon: a.lon });
  }
  return {
    from: { lat: a.lat, lon: a.lon },
    to: { lat: b.lat, lon: b.lon },
    matchLatDeg: lat0,
    k,
    globePath,
    flatPath,
    globeKm: haversineKm(a, b),
    flatKm: flatDistanceKm(a, b, k),
    mappedKm: cum,
    mappedCumKm,
  };
}

/**
 * The scale at which the straight disc distance equals the great-circle distance for this pair, and the matching latitude it corresponds to.
 * Flat distance is linear in k, so k* = globeKm / flatKm(k = 1). matchLatDeg is null if k* > 1 or below the slider cap. Identical points give k* = 1.
 */
export function breakEvenMatchLat(a: LatLon, b: LatLon): { kStar: number; matchLatDeg: number | null } {
  const flatAtOne = flatDistanceKm(a, b, 1);
  const globe = haversineKm(a, b);
  if (flatAtOne === 0 || globe === 0) return { kStar: 1, matchLatDeg: MATCH_LAT_MAX_DEG };
  const kStar = globe / flatAtOne;
  return { kStar, matchLatDeg: matchLatForScale(kStar) };
}

// ---------------------------------------------------------------- playback

function between(p: LatLon, q: LatLon, f: number): LatLon {
  if (f <= 0) return { lat: p.lat, lon: p.lon };
  if (f >= 1) return { lat: q.lat, lon: q.lon };
  const dLon = norm180(q.lon - p.lon);
  return { lat: p.lat + (q.lat - p.lat) * f, lon: norm180(p.lon + dLon * f) };
}

/** Position after travelling distanceKm along a path of equal-step samples whose full length is totalKm (clamped to the ends). */
export function positionAlong(path: readonly LatLon[], totalKm: number, distanceKm: number): LatLon {
  if (path.length === 0) return { lat: 0, lon: 0 };
  if (path.length === 1 || !(totalKm > 0)) return { ...path[0]! };
  const x = clamp(distanceKm / totalKm, 0, 1) * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(x));
  return between(path[i]!, path[i + 1]!, x - i);
}

/** Same for a path whose samples are not equally spaced: cumKm[i] is the distance at path[i] (monotone, cumKm[0] = 0). */
export function positionAlongCumulative(path: readonly LatLon[], cumKm: readonly number[], distanceKm: number): LatLon {
  if (path.length === 0) return { lat: 0, lon: 0 };
  const total = cumKm[cumKm.length - 1] ?? 0;
  if (path.length === 1 || !(total > 0)) return { ...path[0]! };
  const d = clamp(distanceKm, 0, total);
  let lo = 0;
  let hi = path.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cumKm[mid]! <= d) lo = mid;
    else hi = mid;
  }
  const span = cumKm[hi]! - cumKm[lo]!;
  return between(path[lo]!, path[hi]!, span === 0 ? 0 : (d - cumKm[lo]!) / span);
}

export const hoursAtSpeed = (distanceKm: number, speedKmh: number): number => (speedKmh > 0 ? distanceKm / speedKmh : Infinity);
export const speedNeededKmh = (distanceKm: number, hours: number): number => (hours > 0 ? distanceKm / hours : Infinity);

/** "12 h 30 min", "45 min", "9 h". Whole minutes. */
export function formatHoursMinutes(hours: number): string {
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60);
  const m = total - h * 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
