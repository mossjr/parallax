// Globe-model sky: precession, equatorial -> horizontal, the sun (Meeus ch. 25), sunrise/sunset, terminator.
// Accuracy: sun and stars agree with an independent ephemeris (PyEphem) to about 0.01 degrees; sunrise/sunset to about 15 seconds.
import type { AltAz, LatLon, SunEvents } from "../contracts/core";
import { DEG, RAD, clamp, norm180, norm360 } from "./geo";
import { centuriesSinceJ2000, gmstDeg, MS_PER_DAY, MS_PER_HOUR } from "./time";

// ---------------------------------------------------------------- precession

/** IAU 1976 angles (radians) for precessing from J2000 to the epoch (Meeus 21.2). */
function precessionAngles(epochMs: number): { zeta: number; z: number; theta: number } {
  const T = centuriesSinceJ2000(epochMs);
  const asec = Math.PI / 648000;
  return {
    zeta: (2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3) * asec,
    z: (2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3) * asec,
    theta: (2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3) * asec,
  };
}

/**
 * Rotates J2000 catalogue coordinates to the mean equator and equinox of the date. Proper motion, nutation, aberration and parallax are
 * ignored: together they stay under about 0.05 degrees until 2100.
 */
export function precessFromJ2000(raDeg: number, decDeg: number, epochMs: number): { raDeg: number; decDeg: number } {
  const { zeta, z, theta } = precessionAngles(epochMs);
  const a = raDeg * DEG;
  const d = decDeg * DEG;
  const A = Math.cos(d) * Math.sin(a + zeta);
  const B = Math.cos(theta) * Math.cos(d) * Math.cos(a + zeta) - Math.sin(theta) * Math.sin(d);
  const C = Math.sin(theta) * Math.cos(d) * Math.cos(a + zeta) + Math.cos(theta) * Math.sin(d);
  return { raDeg: norm360(Math.atan2(A, B) * RAD + z * RAD), decDeg: Math.asin(clamp(C, -1, 1)) * RAD };
}

type Mat3 = [number, number, number, number, number, number, number, number, number];
const mul = (a: readonly number[], b: readonly number[]): Mat3 => {
  const o = new Array<number>(9).fill(0);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) o[r * 3 + c]! += a[r * 3 + k]! * b[k * 3 + c]!;
  return o as Mat3;
};

/** Precession as a 3x3 row-major matrix in the standard equatorial frame: x toward (RA 0, Dec 0), y toward RA 90, z to the pole. */
export function precessionMatrixEquatorial(epochMs: number): Mat3 {
  const { zeta, z, theta } = precessionAngles(epochMs);
  const rz = (p: number): Mat3 => [Math.cos(p), -Math.sin(p), 0, Math.sin(p), Math.cos(p), 0, 0, 0, 1];
  const ty: Mat3 = [Math.cos(theta), 0, -Math.sin(theta), 0, 1, 0, Math.sin(theta), 0, Math.cos(theta)];
  return mul(rz(z), mul(ty, rz(zeta)));
}

/**
 * The same rotation expressed in SCENE axes, so a star shader can apply it to d(ra, dec) = (cos dec sin ra, sin dec, cos dec cos ra)
 * (+Y north, RA 0 toward +Z). Row-major: newDir = M * dir, with dir as a column vector (GLSL: `M * dir` after `transpose` on upload, or
 * three.js `Matrix3.set(...)` with these nine values in order).
 */
export function precessionMatrix(epochMs: number): readonly number[] {
  const P = precessionMatrixEquatorial(epochMs);
  // scene = S * equatorial with S: (x, y, z)eq -> (y, z, x)
  const S = [0, 1, 0, 0, 0, 1, 1, 0, 0];
  const St = [0, 0, 1, 1, 0, 0, 0, 1, 0];
  return mul(S, mul(P, St));
}

// ---------------------------------------------------------------- horizon coordinates

/** Horizontal coordinates of an equatorial position OF DATE for a globe observer. `siderealDeg` is Greenwich sidereal time. */
export function horizontalFrom(raDeg: number, decDeg: number, obs: LatLon, siderealDeg: number): AltAz {
  const H = (siderealDeg + obs.lon - raDeg) * DEG; // hour angle, west positive
  const phi = obs.lat * DEG;
  const d = decDeg * DEG;
  const sinAlt = Math.sin(phi) * Math.sin(d) + Math.cos(phi) * Math.cos(d) * Math.cos(H);
  const az = Math.atan2(-Math.cos(d) * Math.sin(H), Math.sin(d) * Math.cos(phi) - Math.cos(d) * Math.sin(phi) * Math.cos(H));
  return { altDeg: Math.asin(clamp(sinAlt, -1, 1)) * RAD, azDeg: norm360(az * RAD) };
}

/** Globe-model horizon coordinates of a fixed star (J2000 input, precession applied inside). */
export function starAltAz(raDeg: number, decDeg: number, obs: LatLon, epochMs: number): AltAz {
  const p = precessFromJ2000(raDeg, decDeg, epochMs);
  return horizontalFrom(p.raDeg, p.decDeg, obs, gmstDeg(epochMs));
}

/**
 * Atmospheric refraction in degrees to ADD to a geometric altitude (Saemundsson, 1010 hPa, 10 C). Zero well below the horizon.
 * Everything else in this module is geometric (no refraction), which is what the straight-line flat model is compared against.
 */
export function refractionDeg(trueAltDeg: number): number {
  if (trueAltDeg < -1.9) return 0;
  const R = 1.02 / Math.tan((trueAltDeg + 10.3 / (trueAltDeg + 5.11)) * DEG);
  return Math.max(0, R / 60);
}

const POINTS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"] as const;
/** "NNE" for 22.5 degrees and so on, for the compass HUD. */
export const compassPoint = (azDeg: number): (typeof POINTS)[number] => POINTS[Math.round(norm360(azDeg) / 22.5) % 16]!;

// ---------------------------------------------------------------- the sun

export interface SunFull {
  /** Apparent right ascension and declination of date, degrees. */
  raDeg: number;
  decDeg: number;
  eclipticLonDeg: number;
  distanceAu: number;
  /** Greenwich apparent sidereal time, degrees. */
  gastDeg: number;
  /** Apparent minus mean solar time, minutes (positive: the sundial is ahead of the clock). */
  equationOfTimeMin: number;
}

/** Meeus ch. 25 with the nutation and aberration terms: about 0.01 degree. */
export function sunFull(epochMs: number): SunFull {
  const T = centuriesSinceJ2000(epochMs);
  const L0 = norm360(280.46646 + 36000.76983 * T + 0.0003032 * T * T);
  const M = norm360(357.52911 + 35999.05029 * T - 0.0001537 * T * T);
  const e = 0.016708634 - 0.000042037 * T - 0.0000001267 * T * T;
  const m = M * DEG;
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(m) + (0.019993 - 0.000101 * T) * Math.sin(2 * m) + 0.000289 * Math.sin(3 * m);
  const nu = m + C * DEG;
  const R = (1.000001018 * (1 - e * e)) / (1 + e * Math.cos(nu));
  const omega = (125.04 - 1934.136 * T) * DEG;
  const dPsi = -0.00478 * Math.sin(omega); // nutation in longitude, leading term (17.2 arc seconds), degrees
  const lambda = (L0 + C - 0.00569 + dPsi) * DEG; // minus aberration, plus nutation
  const eps = (23.439291 - 0.0130042 * T + 0.00256 * Math.cos(omega)) * DEG;
  const ra = norm360(Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)) * RAD);
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda)) * RAD;
  return {
    raDeg: ra,
    decDeg: dec,
    eclipticLonDeg: norm360(lambda * RAD),
    distanceAu: R,
    gastDeg: norm360(gmstDeg(epochMs) + dPsi * Math.cos(eps)),
    equationOfTimeMin: norm180(L0 - 0.0057183 - ra + dPsi * Math.cos(eps)) * 4,
  };
}

export function sunEquatorial(epochMs: number): { raDeg: number; decDeg: number; distanceAu: number } {
  const s = sunFull(epochMs);
  return { raDeg: s.raDeg, decDeg: s.decDeg, distanceAu: s.distanceAu };
}

/** The point on Earth where the sun is overhead. The flat model puts its sun over the same point. */
export function subsolarPoint(epochMs: number): LatLon {
  const s = sunFull(epochMs);
  return { lat: s.decDeg, lon: norm180(s.raDeg - s.gastDeg) };
}

/** Geometric (no refraction) altitude and azimuth of the sun for a globe observer. */
export function sunAltAz(obs: LatLon, epochMs: number): AltAz {
  const s = sunFull(epochMs);
  return horizontalFrom(s.raDeg, s.decDeg, obs, s.gastDeg);
}

/** Sun's apparent angular diameter in degrees (about 0.53, between 0.52 and 0.54 over the year). */
export const sunAngularDiameterDeg = (epochMs: number): number => 2 * Math.atan(0.00465047 / sunFull(epochMs).distanceAu) * RAD;

/** Sunrise and sunset: the upper limb touches the horizon, allowing for standard refraction (34') and the sun's radius (16'). */
export const SUN_RISE_SET_ALT_DEG = -0.833;
export const CIVIL_TWILIGHT_DEG = -6;

export interface SunCrossing {
  kind: "sunrise" | "sunset";
  at: number;
}

export interface SunDay {
  state: SunEvents["state"];
  sunrise: number | null;
  sunset: number | null;
  /** Every crossing in the window, in time order. A 24 hour window has at most two. */
  crossings: SunCrossing[];
  /** Time of highest sun in the window, and its geometric altitude. */
  solarNoon: number;
  solarNoonAltDeg: number;
}

/**
 * Sunrise, sunset and solar noon for a point on the globe, searched in [windowStartMs, windowStartMs + hours).
 * Use `startOfLocalDay(ms, zone)` from time.ts for "today at the observer's place".
 */
export function sunDay(obs: LatLon, windowStartMs: number, hours = 24, thresholdDeg = SUN_RISE_SET_ALT_DEG): SunDay {
  const t0 = windowStartMs;
  const t1 = t0 + hours * MS_PER_HOUR;
  const step = 5 * 60_000;
  const f = (t: number): number => sunAltAz(obs, t).altDeg - thresholdDeg;

  const crossings: SunCrossing[] = [];
  let prevT = t0;
  let prevF = f(t0);
  let bestT = t0;
  let bestF = prevF;
  for (let t = t0 + step; ; t += step) {
    const tt = Math.min(t, t1);
    const ff = f(tt);
    if ((prevF < 0) !== (ff < 0)) {
      let lo = prevT;
      let hi = tt;
      const loBelow = prevF < 0;
      for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2;
        if ((f(mid) < 0) === loBelow) lo = mid;
        else hi = mid;
      }
      crossings.push({ kind: loBelow ? "sunrise" : "sunset", at: Math.round((lo + hi) / 2) });
    }
    if (ff > bestF) {
      bestF = ff;
      bestT = tt;
    }
    prevT = tt;
    prevF = ff;
    if (tt >= t1) break;
  }
  // refine the maximum (altitude is smooth and unimodal near its peak) within one step either side
  let lo = Math.max(t0, bestT - step);
  let hi = Math.min(t1, bestT + step);
  const g = (Math.sqrt(5) - 1) / 2;
  for (let i = 0; i < 30; i++) {
    const a = hi - g * (hi - lo);
    const b = lo + g * (hi - lo);
    if (f(a) > f(b)) hi = b;
    else lo = a;
  }
  const noon = Math.round((lo + hi) / 2);
  const state: SunDay["state"] = crossings.length > 0 ? "normal" : bestF >= 0 ? "midnight-sun" : "polar-night";
  return {
    state,
    sunrise: crossings.find((c) => c.kind === "sunrise")?.at ?? null,
    sunset: crossings.find((c) => c.kind === "sunset")?.at ?? null,
    crossings,
    solarNoon: noon,
    solarNoonAltDeg: sunAltAz(obs, noon).altDeg,
  };
}

/** Start of the mean local solar day (mean local midnight) that contains the instant, for an east-positive longitude. */
export const localSolarDayStart = (epochMs: number, lonDeg: number): number => {
  const off = (lonDeg / 15) * MS_PER_HOUR;
  return Math.floor((epochMs + off) / MS_PER_DAY) * MS_PER_DAY - off;
};

/** Sunrise/sunset for the local solar day containing the instant (altitude -0.833 degrees). Polar day and night are states, not errors. */
export function sunEvents(obs: LatLon, epochMs: number): SunEvents {
  const d = sunDay(obs, localSolarDayStart(epochMs, obs.lon));
  return { sunrise: d.sunrise, sunset: d.sunset, solarNoon: d.solarNoon, state: d.state };
}

/** Length of the lit day in hours for a SunDay found over a 24 hour window (24 for midnight sun, 0 for polar night). */
export function dayLengthHours(d: SunDay): number {
  if (d.state === "midnight-sun") return 24;
  if (d.state === "polar-night") return 0;
  if (d.sunrise !== null && d.sunset !== null) {
    const diff = (d.sunset - d.sunrise) / MS_PER_HOUR;
    return diff >= 0 ? diff : diff + 24;
  }
  return 0;
}

/** The day/night boundary on the globe: a great circle 90 degrees from the sub-solar point, `points` + 1 vertices (first = last). */
export function terminator(epochMs: number, points = 180): LatLon[] {
  const sub = subsolarPoint(epochMs);
  const phi = sub.lat * DEG;
  const out: LatLon[] = [];
  for (let i = 0; i <= points; i++) {
    const beta = (2 * Math.PI * i) / points;
    const lat2 = Math.asin(Math.cos(phi) * Math.cos(beta));
    const dLon = Math.atan2(Math.sin(beta) * Math.cos(phi), -Math.sin(phi) * Math.sin(lat2));
    out.push({ lat: lat2 * RAD, lon: norm180(sub.lon + dLon * RAD) });
  }
  return out;
}

/** Sun altitude minus the rise/set threshold: positive = daylight. */
export const daylightMarginDeg = (obs: LatLon, epochMs: number): number => sunAltAz(obs, epochMs).altDeg - SUN_RISE_SET_ALT_DEG;
