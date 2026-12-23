// "Relative to..." (Demo 10): the angles between the Sun, the Earth, the Moon and the stars, and the five frames that hold one of them still (ARCHITECTURE 6.14).
// Pure TypeScript, no three.js, no DOM. docs/RELATIVE-DATA.md has every figure and its source; the claims are in relative-sources.ts.
//
// ONE truth. Every position is computed in ECL, the inertial frame of 6.14.2: right-handed, x toward the mean equinox of date, z toward the ecliptic's north pole, centre the Sun, kilometres,
// from the Sun and Moon series the other demos use (astro.ts, moon.ts). A frame is a rotation of those axes and a shift of the origin (`FrameBasis`), so the angle between two directions is the SAME number
// in every frame and in either scale: that is the property the tests lean on. The frames:
//   stars  origin the Earth, axes fixed among the stars (ECL).        sun   origin the Sun, same axes.
//   earth  origin the Earth, axes fixed to the ground (z the axis, x the Greenwich meridian).
//   you    origin the observer, axes east, north, up.                  moon  origin the Moon, axes fixed to the Moon (z lunar north, x toward the Earth's MEAN position).
// The observer is on a sphere of the mean radius (6,371.0088 km), which moves the direction of up by at most 0.19 degrees from the real vertical.
import type { LatLon, Vec3 } from "../contracts/core";
import { sunAltAz, sunFull } from "./astro";
import { DEG, EARTH_RADIUS_KM, RAD, norm180, norm360 } from "./geo";
import { moonEclipticOf } from "./moon";
import { MS_PER_DAY, MS_PER_HOUR, centuriesSinceJ2000 } from "./time";

/* ------------------------------------------------------------------ constants (every one has a claim in relative-sources.ts) */

export const AU_KM = 149_597_870.7; // IAU 2012 B2, exactly 149,597,870,700 m (rel.au)
export const KM_PER_AU = AU_KM;
export const EARTH_EQUATORIAL_RADIUS_KM = 6378.137; // WGS 84 (globe.earth.a): the unit of the scene in 6.14.2
export { EARTH_RADIUS_KM }; // the mean radius, 6,371.0088 km (globe.earth.mean)
export const SUN_RADIUS_KM = 695_700; // globe.sun.radius
export const MOON_RADIUS_KM = 1737.4; // globe.moon.radius
export const MOON_MEAN_DISTANCE_KM = 384_400; // globe.moon.distance
/** IAU 2006 mean obliquity at J2000.0, degrees (84381.406 arcseconds), rel.obliquity.iau. */
export const OBLIQUITY_J2000_DEG = 84381.406 / 3600;
/** Mean inclination of the Moon's orbit to the ecliptic, rel.moon.incl (NASA's digits). The instantaneous value wobbles by about 0.15 degrees. */
export const MOON_INCLINATION_DEG = 5.145;
/** The Moon's axis to the ecliptic's axis (rel.moon.axis) and to its orbit's axis (rel.moon.axis.orbit; NASA: 6.68). */
export const MOON_AXIS_TILT_DEG = 1.5424;
export const MOON_AXIS_TO_ORBIT_DEG = 6.687;
/** Earth's orbital eccentricity, rel.earth.ecc. */
export const ECCENTRICITY = 0.0167;
/** Meeus 47: the Moon's ascending node moves back 1934.1362891 degrees a century, so 19.3414 degrees a Julian year and 18.613 years a turn. */
export const NODE_REGRESSION_DEG_PER_YEAR = 1934.1362891 / 100;
export const NODE_PERIOD_YEARS = 360 / NODE_REGRESSION_DEG_PER_YEAR;
/** The Sun's radius in Earth equatorial radii: the scene's unit (6.14.2) puts the Earth at radius 1. */
export const SUN_EARTH_RADII = SUN_RADIUS_KM / EARTH_EQUATORIAL_RADIUS_KM;

/** Figures the demo states, with the claims that carry them. */
export const RELATIVE_CONSTANTS = Object.freeze({
  obliquityJ2000Deg: OBLIQUITY_J2000_DEG,
  /** NASA's rounded figure for the same angle, rel.obliquity.nasa. */
  obliquityNasaDeg: 23.44,
  moonInclinationDeg: MOON_INCLINATION_DEG,
  moonAxisToEclipticDeg: MOON_AXIS_TILT_DEG,
  moonAxisToOrbitDeg: MOON_AXIS_TO_ORBIT_DEG,
  earthEccentricity: ECCENTRICITY,
  /** The Moon's node goes round once in 6,793.48 days against the stars (rel.moon.node; 18.61 years against the equinox, rel.moon.node.wp). */
  moonNodePeriodStarsDays: 6793.48,
  tropicalYearDays: 365.242,
  /** The Moon's sidereal period and rotation: both 27.3217 days (655.720 h), rel.moon.period, rel.moon.rotation. */
  moonSiderealDays: 27.3217,
  /** Solar eclipse limits: the Sun within this many degrees of a node at new moon (rel.eclipse.limit: about 17, from 15.39 to 18.59). */
  solarEclipseLimitDeg: { certain: 15.39, typical: 17, possible: 18.59 },
  /** Lunar eclipse limits (NASA's lunar periodicity page: about 17, ranging 15.3 to 17.1). */
  lunarEclipseLimitDeg: { certain: 15.3, typical: 17, possible: 17.1 },
});

/** The three spans of the time scrubber (6.14.5): a day, a tropical year, one turn of the Moon's nodes (18.6 years). */
export const TIME_SPANS = Object.freeze({
  day: { label: "A day", ms: MS_PER_DAY },
  year: { label: "A year", ms: RELATIVE_CONSTANTS.tropicalYearDays * MS_PER_DAY },
  nodal: { label: "18.6 years", ms: NODE_PERIOD_YEARS * 365.25 * MS_PER_DAY },
});
export type TimeSpanId = keyof typeof TIME_SPANS;

/** The true sizes and distances for the True scale switch (claims globe.sun.radius, globe.earth.mean, globe.moon.radius, globe.moon.distance, rel.au, rel.sun.ratio). The ratios in "Earths" use the Earth's mean radius, as NASA's
 *  fact sheet does (Sun 109.2 Earths); the `equatorial` set uses the equatorial radius, the unit of the scene (Sun 109.08, 23,455 away, Moon 60.27 away). */
export const TRUE_SCALE = Object.freeze({
  sunRadiusKm: SUN_RADIUS_KM,
  earthRadiusKm: EARTH_RADIUS_KM,
  moonRadiusKm: MOON_RADIUS_KM,
  moonMeanDistanceKm: MOON_MEAN_DISTANCE_KM,
  sunMeanDistanceKm: AU_KM,
  sunWidthInEarths: SUN_RADIUS_KM / EARTH_RADIUS_KM,
  sunDistanceInEarthRadii: AU_KM / EARTH_RADIUS_KM,
  moonDistanceInEarthRadii: MOON_MEAN_DISTANCE_KM / EARTH_RADIUS_KM,
  moonWidthInEarths: MOON_RADIUS_KM / EARTH_RADIUS_KM,
  equatorial: Object.freeze({
    unitKm: EARTH_EQUATORIAL_RADIUS_KM,
    sunRadius: SUN_RADIUS_KM / EARTH_EQUATORIAL_RADIUS_KM,
    sunDistance: AU_KM / EARTH_EQUATORIAL_RADIUS_KM,
    moonDistance: MOON_MEAN_DISTANCE_KM / EARTH_EQUATORIAL_RADIUS_KM,
    moonRadius: MOON_RADIUS_KM / EARTH_EQUATORIAL_RADIUS_KM,
  }),
});

/* ------------------------------------------------------------------ small vector helpers */
type V = readonly [number, number, number];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const len = (a: V): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V): V => { const l = len(a); return l === 0 ? [0, 0, 1] : [a[0] / l, a[1] / l, a[2] / l]; };
/** The angle between two directions, degrees (0 to 180). */
export const angleBetweenDeg = (a: Vec3, b: Vec3): number => Math.atan2(len(cross(a, b)), dot(a, b)) * RAD;
const spherical = (lonDeg: number, latDeg: number): V => [Math.cos(latDeg * DEG) * Math.cos(lonDeg * DEG), Math.cos(latDeg * DEG) * Math.sin(lonDeg * DEG), Math.sin(latDeg * DEG)];
/** Equatorial of date to ecliptic of date (a turn about x by the obliquity). */
const eqToEcl = (v: V, epsDeg: number): V => { const c = Math.cos(epsDeg * DEG), s = Math.sin(epsDeg * DEG); return [v[0], v[1] * c + v[2] * s, -v[1] * s + v[2] * c]; };
/** Remove from `a` its part along `b` and normalise: the direction in the plane normal to `b` nearest to `a`. */
const perpendicular = (a: V, b: V): V => unit(sub(a, mul(b, dot(a, b))));

/* ------------------------------------------------------------------ the Earth: tilt, orbit, seasons */

/** The IAU 2006 MEAN obliquity of the ecliptic, degrees (Kaplan 2005, formula 5.12; T in centuries from J2000, terms in arcseconds): 23.43928 at J2000, 23.4358 in December 2026. */
export function obliquityMeanDeg(epochMs: number): number {
  const T = centuriesSinceJ2000(epochMs);
  return (84381.406 - 46.836769 * T - 0.0001831 * T ** 2 + 0.0020034 * T ** 3 - 0.000000576 * T ** 4 - 0.0000000434 * T ** 5) / 3600;
}
/** The TRUE obliquity: the mean IAU 2006 value plus the nutation in obliquity the Sun and Moon series use (about +0.0018 degrees in December 2026). The Earth's axis in the scene leans by this angle. */
export function obliquityDeg(epochMs: number): number {
  const T = centuriesSinceJ2000(epochMs);
  return obliquityMeanDeg(epochMs) + (moonEclipticOf(epochMs).trueObliquityDeg - (23.4392911 - 0.0130042 * T));
}

export interface SunState {
  epochMs: number;
  /** Apparent ecliptic longitude of the Sun seen from the Earth, and of the Earth seen from the Sun (180 degrees on). */
  sunLonDeg: number;
  earthLonDeg: number;
  distanceAu: number;
  distanceKm: number;
  declinationDeg: number;
  raDeg: number;
  /** Apparent minus mean solar time, minutes. */
  eotMin: number;
  /** How far the Earth's north axis leans toward the Sun, degrees: the declination (negative: away). */
  leanTowardSunDeg: number;
  /** The true obliquity the scene uses, degrees. */
  obliquityDeg: number;
}
export function sunState(epochMs: number): SunState {
  const s = sunFull(epochMs);
  return {
    epochMs, sunLonDeg: s.eclipticLonDeg, earthLonDeg: norm360(s.eclipticLonDeg + 180), distanceAu: s.distanceAu, distanceKm: s.distanceAu * AU_KM,
    declinationDeg: s.decDeg, raDeg: s.raDeg, eotMin: s.equationOfTimeMin, leanTowardSunDeg: s.decDeg, obliquityDeg: obliquityDeg(epochMs),
  };
}

/** The Earth's nearest and farthest points from the Sun in a calendar year: minimum and maximum of the Sun's distance (golden-section search). The series is accurate to about a day; print a date, not an hour (6.14.2). */
export function apsides(year: number): { perihelionMs: number; aphelionMs: number } {
  const find = (from: number, to: number, sign: 1 | -1): number => {
    const f = (t: number): number => sign * sunFull(t).distanceAu;
    const g = (Math.sqrt(5) - 1) / 2;
    let a = from, b = to, c = b - g * (b - a), d = a + g * (b - a);
    while (b - a > 60_000) { if (f(c) < f(d)) b = d; else a = c; c = b - g * (b - a); d = a + g * (b - a); }
    return (a + b) / 2;
  };
  return { perihelionMs: find(Date.UTC(year, 0, 1), Date.UTC(year, 0, 12), 1), aphelionMs: find(Date.UTC(year, 5, 25), Date.UTC(year, 6, 15), -1) };
}
/** The perihelion and the aphelion nearest to an instant (the year's January and July apsides on either side). */
export function perihelionNear(epochMs: number): { perihelionMs: number; aphelionMs: number } {
  const y = new Date(epochMs).getUTCFullYear();
  const pick = (k: "perihelionMs" | "aphelionMs"): number => [y - 1, y, y + 1].map((yy) => apsides(yy)[k]).reduce((best, t) => (Math.abs(t - epochMs) < Math.abs(best - epochMs) ? t : best));
  return { perihelionMs: pick("perihelionMs"), aphelionMs: pick("aphelionMs") };
}

/** The Earth's path over one sidereal year starting at an instant, n points in ECL (km, centre the Sun): the true ellipse, from the Sun's distance and longitude on each day. */
export function orbitEllipse(epochMs: number, n = 120): Vec3[] {
  const out: Vec3[] = [];
  for (let k = 0; k < n; k++) { const t = epochMs + (k / n) * 365.256363 * MS_PER_DAY, s = sunFull(t); out.push(mul(spherical(s.eclipticLonDeg + 180, 0), s.distanceAu * AU_KM)); }
  return out;
}

/** The instants of the March equinox, June solstice, September equinox and December solstice (Meeus chapter 27, Tables 27.B and 27.C), UT. TT is turned to UT with 69.2 s (2026). Within about 2 minutes of the Naval Observatory's times for 2024 to 2028. */
export function seasonInstants(year: number): { name: string; month: string; epochMs: number }[] {
  const Y = (year - 2000) / 1000;
  const JDE0 = [
    2451623.80984 + 365242.37404 * Y + 0.05169 * Y ** 2 - 0.00411 * Y ** 3 - 0.00057 * Y ** 4,
    2451716.56767 + 365241.62603 * Y + 0.00325 * Y ** 2 + 0.00888 * Y ** 3 - 0.0003 * Y ** 4,
    2451810.21715 + 365242.01767 * Y - 0.11575 * Y ** 2 + 0.00337 * Y ** 3 + 0.00078 * Y ** 4,
    2451900.05952 + 365242.74049 * Y - 0.06223 * Y ** 2 - 0.00823 * Y ** 3 + 0.00032 * Y ** 4,
  ];
  const TERMS: readonly (readonly [number, number, number])[] = [
    [485, 324.96, 1934.136], [203, 337.23, 32964.467], [199, 342.08, 20.186], [182, 27.85, 445267.112], [156, 73.14, 45036.886], [136, 171.52, 22518.443], [77, 222.54, 65928.934], [74, 296.72, 3034.906],
    [70, 243.58, 9037.513], [58, 119.81, 33718.147], [52, 297.17, 150.678], [50, 21.02, 2281.226], [45, 247.54, 29929.562], [44, 325.15, 31555.956], [29, 60.93, 4443.417], [18, 155.12, 67555.328],
    [17, 288.79, 4562.452], [16, 198.04, 62894.029], [14, 199.76, 31436.921], [12, 95.39, 14577.848], [12, 287.11, 31931.756], [12, 320.81, 34777.259], [9, 227.73, 1222.114], [8, 15.45, 16859.074],
  ];
  const names = [["March equinox", "March"], ["June solstice", "June"], ["September equinox", "September"], ["December solstice", "December"]] as const;
  return JDE0.map((jde0, i) => {
    const T = (jde0 - 2451545) / 36525, W = (35999.373 * T - 2.47) * DEG, dLam = 1 + 0.0334 * Math.cos(W) + 0.0007 * Math.cos(2 * W);
    const S = TERMS.reduce((acc, [A, B, C]) => acc + A * Math.cos((B + C * T) * DEG), 0);
    const jde = jde0 + (0.00001 * S) / dLam;
    return { name: names[i]![0], month: names[i]![1], epochMs: (jde - 2440587.5) * MS_PER_DAY - 69.2 * 1000 };
  });
}

/** The Sun's height at local noon at a latitude, degrees: 90 minus the difference of latitude and declination (Meeus 13.6 with the hour angle zero). Negative: the Sun is below the horizon at noon. */
export const noonAltitudeDeg = (latDeg: number, decDeg: number): number => 90 - Math.abs(latDeg - decDeg);

export interface NoonSun {
  /** The instant of the Sun's highest point of the local day (the transit), found by search on the sky code. */
  epochMs: number;
  altDeg: number;
  azDeg: number;
  /** The declination at that instant (not at the clock now), degrees. */
  declinationAtNoonDeg: number;
  /** The textbook height for that declination: 90 - |latitude - declination|. */
  formulaDeg: number;
  /** Which way the Sun is from the zenith at noon: "north", "south", or "overhead" when the declination equals the latitude to 0.005 degrees. */
  bearing: "north" | "south" | "overhead";
  belowHorizon: boolean;
}
/** The noon Sun on the local mean-time date of `epochMs` at the observer, found by search on the same Sun the sky uses (6.14.4: the height, the bearing, and the declination at local apparent solar noon). */
export function noonAltitudeAt(obs: LatLon, epochMs: number): NoonSun {
  const day = Math.floor((epochMs + (obs.lon / 15) * MS_PER_HOUR) / MS_PER_DAY);
  const mean = day * MS_PER_DAY + 12 * MS_PER_HOUR - (obs.lon / 15) * MS_PER_HOUR;
  const alt = (t: number): number => sunAltAz(obs, t).altDeg;
  let a = mean - 3 * MS_PER_HOUR, b = mean + 3 * MS_PER_HOUR;
  const g = (Math.sqrt(5) - 1) / 2;
  let c = b - g * (b - a), d = a + g * (b - a);
  while (b - a > 1000) { if (alt(c) > alt(d)) b = d; else a = c; c = b - g * (b - a); d = a + g * (b - a); }
  const t = (a + b) / 2, p = sunAltAz(obs, t), dec = sunFull(t).decDeg;
  return { epochMs: t, altDeg: p.altDeg, azDeg: p.azDeg, declinationAtNoonDeg: dec, formulaDeg: noonAltitudeDeg(obs.lat, dec), bearing: Math.abs(dec - obs.lat) < 0.005 ? "overhead" : dec > obs.lat ? "north" : "south", belowHorizon: p.altDeg < 0 };
}

/* ------------------------------------------------------------------ the Moon: orbit, nodes, axis */

export interface MoonState {
  epochMs: number;
  lonDeg: number;
  latDeg: number;
  distanceKm: number;
  /** Longitude of the ascending node (mean), degrees. */
  nodeDeg: number;
  /** How far the Moon is along its orbit from the ascending node, degrees (0 at the node going north, 90 at its northmost point). */
  argumentOfLatitudeDeg: number;
  /** Elongation from the Sun, degrees east (0 new, 180 full). */
  elongationDeg: number;
  /** The tilt of the Moon's mean orbit plane to the Earth's equator, degrees (mean inclination, mean node): 18.3 to 28.6. */
  orbitToEquatorDeg: number;
}

/** The unit normal of the Moon's mean orbit plane in ECL: the ecliptic's north tilted by I away from longitude node + 90. */
export function moonOrbitNormal(nodeDeg: number, inclinationDeg = MOON_INCLINATION_DEG): V {
  const i = inclinationDeg * DEG, o = nodeDeg * DEG;
  return [Math.sin(i) * Math.sin(o), -Math.sin(i) * Math.cos(o), Math.cos(i)];
}
/** The Moon's spin axis (lunar north) in ECL: the Cassini pole, 1.5424 degrees from the ecliptic's north, toward longitude node + 90 (Meeus 53; the same pole moon.ts draws). */
export function moonAxis(nodeDeg: number): V {
  const i = MOON_AXIS_TILT_DEG * DEG, o = nodeDeg * DEG;
  return [-Math.sin(i) * Math.sin(o), Math.sin(i) * Math.cos(o), Math.cos(i)];
}
/** The tilt of the Moon's MEAN orbit plane to the Earth's equator, degrees: cos = cos I cos e - sin I sin e cos(node). Between e - I = 18.29 and e + I = 28.58 over the 18.61-year cycle. */
export function orbitToEquatorDeg(nodeDeg: number, epsDeg: number, inclinationDeg = MOON_INCLINATION_DEG): number {
  return angleBetweenDeg(moonOrbitNormal(nodeDeg, inclinationDeg), [0, Math.sin(epsDeg * DEG), Math.cos(epsDeg * DEG)]);
}
/** The Moon's geocentric position in ECL (km, ecliptic of date). */
const moonGeo = (epochMs: number): V => { const m = moonEclipticOf(epochMs); return mul(spherical(m.lonDeg, m.latDeg), m.distanceKm); };
/** The Moon's instantaneous orbit normal: the normalised cross product of its geocentric positions a quarter of a day before and after the instant (D111). It includes the Sun's pull, so its tilt to the equator
 *  differs from the mean-node value by up to about 0.17 degrees (the wobble of the Moon's inclination). */
export function moonOrbitNormalTrue(epochMs: number): V {
  const q = MS_PER_DAY / 4;
  return unit(cross(moonGeo(epochMs - q), moonGeo(epochMs + q)));
}
/** The Moon's orbit against the Earth's equator, three ways (D111): the closed form with the mean node and mean tilt, the same from the vectors (equal to 1e-9 degrees), and the true value from the instantaneous orbit normal. */
export function moonEquatorAngleDeg(epochMs: number): { closedFormDeg: number; vectorDeg: number; trueDeg: number } {
  const m = moonEclipticOf(epochMs), eps = obliquityDeg(epochMs), p = eqToEcl([0, 0, 1], eps);
  return { closedFormDeg: orbitToEquatorDeg(m.ascendingNodeDeg, eps), vectorDeg: angleBetweenDeg(moonOrbitNormal(m.ascendingNodeDeg), p), trueDeg: angleBetweenDeg(moonOrbitNormalTrue(epochMs), p) };
}

export function moonState(epochMs: number): MoonState {
  const m = moonEclipticOf(epochMs), s = sunFull(epochMs);
  return {
    epochMs, lonDeg: m.lonDeg, latDeg: m.latDeg, distanceKm: m.distanceKm, nodeDeg: m.ascendingNodeDeg,
    argumentOfLatitudeDeg: norm360(m.lonDeg - m.ascendingNodeDeg), elongationDeg: norm360(m.lonDeg - s.eclipticLonDeg),
    orbitToEquatorDeg: orbitToEquatorDeg(m.ascendingNodeDeg, obliquityDeg(epochMs)),
  };
}

/** The Moon's frame in ECL (6.14.2): z is lunar north; x points from the Moon toward the Earth's MEAN position (the ecliptic direction at the Moon's mean longitude plus 180 degrees, made perpendicular to z); y = z cross x.
 *  The Moon turns once per orbit at a steady rate, so the Earth's true direction wanders in this frame by the librations (about 8 degrees in longitude, 7 in latitude): "almost still", and agreeing with JPL Horizons to 0.05 degrees. */
export function moonFrameAxes(epochMs: number): { x: V; y: V; z: V } {
  const m = moonEclipticOf(epochMs), z = moonAxis(m.ascendingNodeDeg), x = perpendicular(spherical(m.meanLonDeg + 180, 0), z);
  return { x, y: cross(z, x), z };
}
/** Where the Earth sits in the Moon's sky: east longitude and latitude of the sub-Earth point on the Moon, degrees (the libration), in the frame of moonFrameAxes. */
export function earthInMoonSky(epochMs: number): { lonDeg: number; latDeg: number } {
  const m = moonEclipticOf(epochMs), toEarth = mul(spherical(m.lonDeg, m.latDeg), -1), f = moonFrameAxes(epochMs);
  return { lonDeg: Math.atan2(dot(toEarth, f.y), dot(toEarth, f.x)) * RAD, latDeg: Math.asin(dot(toEarth, f.z)) * RAD };
}

/** The Sun's distance from the nearest node, degrees (0 to 90): the number the eclipse limits are about. */
export function sunNodeDistanceDeg(epochMs: number): number {
  const d = Math.abs(norm180(sunFull(epochMs).eclipticLonDeg - moonEclipticOf(epochMs).ascendingNodeDeg));
  return d > 90 ? 180 - d : d;
}
export type EclipseChance = "certain" | "possible" | "none";
/** NASA's rule: a new moon within about 17 degrees of a node gives a solar eclipse (certain inside the smaller limit, possible inside the larger one); a full moon likewise for a lunar eclipse. */
export function eclipseChance(nodeDistanceDeg: number, kind: "new" | "full"): EclipseChance {
  const lim = kind === "new" ? RELATIVE_CONSTANTS.solarEclipseLimitDeg : RELATIVE_CONSTANTS.lunarEclipseLimitDeg;
  return nodeDistanceDeg < lim.certain ? "certain" : nodeDistanceDeg < lim.possible ? "possible" : "none";
}

export interface Syzygy {
  kind: "new" | "full";
  epochMs: number;
  /** The Moon's ecliptic latitude at that moment, degrees: how far above or below the Sun's path it passes. */
  moonLatDeg: number;
  nodeDistanceDeg: number;
  chance: EclipseChance;
}
/** Every new and full moon between two instants, with how far the Moon is from the ecliptic and whether the node is close enough for an eclipse. */
export function syzygies(fromMs: number, toMs: number): Syzygy[] {
  const out: Syzygy[] = [];
  const el = (t: number): number => norm180(moonState(t).elongationDeg); // 0 at new
  const elFull = (t: number): number => norm180(moonState(t).elongationDeg - 180); // 0 at full
  const step = 6 * MS_PER_HOUR;
  const scan = (f: (t: number) => number, kind: "new" | "full"): void => {
    let t0 = fromMs - step, f0 = f(t0);
    for (let t1 = fromMs; t1 <= toMs + step; t1 += step) {
      const f1 = f(t1);
      if (f0 < 0 && f1 >= 0 && Math.abs(f1 - f0) < 90) {
        let a = t0, b = t1;
        while (b - a > 1000) { const m = (a + b) / 2; if (f(m) < 0) a = m; else b = m; }
        const t = (a + b) / 2;
        if (t >= fromMs && t <= toMs) { const nd = sunNodeDistanceDeg(t); out.push({ kind, epochMs: t, moonLatDeg: moonState(t).latDeg, nodeDistanceDeg: nd, chance: eclipseChance(nd, kind) }); }
      }
      t0 = t1; f0 = f1;
    }
  };
  scan(el, "new");
  scan(elFull, "full");
  return out.sort((a, b) => a.epochMs - b.epochMs);
}

/** The eclipse-season margin now (6.14.6): how far the Sun is from the nearest node, and the next new moon with its ecliptic latitude (an eclipse needs it near zero). */
export function eclipseMargin(epochMs: number): { sunNodeDistanceDeg: number; nextNewMoon: Syzygy } {
  const next = syzygies(epochMs, epochMs + 31 * MS_PER_DAY).find((z) => z.kind === "new")!;
  return { sunNodeDistanceDeg: sunNodeDistanceDeg(epochMs), nextNewMoon: next };
}

/** Where the 18.61-year cycle of the nodes stands (6.14.5, 6.14.8): the phase rising with time (0 when the node is at the March equinox and the Moon's orbit is steepest to the equator, 0.5 half a cycle on),
 *  the node's longitude, how fast it moves, and the next maximum and minimum of the (mean) tilt to the equator. */
export function nodeCycle(epochMs: number): { phase: number; nodeDeg: number; degPerYear: number; nextMaxMs: number; nextMinMs: number } {
  const node = (t: number): number => moonEclipticOf(t).ascendingNodeDeg;
  const ratePerMs = NODE_REGRESSION_DEG_PER_YEAR / (365.25 * MS_PER_DAY);
  const reach = (target: number): number => {
    let t = epochMs + norm360(node(epochMs) - target) / ratePerMs;
    for (let i = 0; i < 4; i++) t += norm180(node(t) - target) / ratePerMs; // the node falls: later when it is still above the target
    return t;
  };
  const n = node(epochMs);
  return { phase: norm360(-n) / 360, nodeDeg: n, degPerYear: -NODE_REGRESSION_DEG_PER_YEAR, nextMaxMs: reach(0), nextMinMs: reach(180) };
}

/* ------------------------------------------------------------------ the bodies in ECL */

export interface Basis { x: V; y: V; z: V }
export interface Bodies {
  epochMs: number;
  /** Positions in ECL, kilometres, centre the Sun. */
  sun: V;
  earth: V;
  moon: V;
  /** The Earth's north axis (unit) and the Earth's body basis: x the Greenwich meridian on the equator, z the axis, y = z cross x. */
  earthAxis: V;
  earthBasis: Basis;
  /** The Moon's pole (the Cassini pole) and body basis (x toward the Earth's mean position). */
  moonPole: V;
  moonBasis: Basis;
  /** The mean orbit plane's normal. */
  moonOrbitNormal: V;
  /** Longitude of the mean ascending node, degrees, and the two ends of the line of nodes as unit vectors. */
  nodeDeg: number;
  nodeLine: { ascending: V; descending: V };
  /** The true obliquity used for the axis, degrees. */
  obliquityDeg: number;
  /** Greenwich apparent sidereal time, degrees. */
  gastDeg: number;
}
/** Everything the scene needs at one instant (6.14.8): the Sun, the Earth and the Moon in ECL, the axes and bases, the orbit plane and the nodes. */
export function bodiesAt(epochMs: number): Bodies {
  const s = sunFull(epochMs), m = moonEclipticOf(epochMs), eps = obliquityDeg(epochMs);
  const earth = mul(spherical(s.eclipticLonDeg + 180, 0), s.distanceAu * AU_KM);
  const axis = eqToEcl([0, 0, 1], eps), g = s.gastDeg * DEG;
  const gx = eqToEcl([Math.cos(g), Math.sin(g), 0], eps);
  const mf = moonFrameAxes(epochMs);
  return {
    epochMs, sun: [0, 0, 0], earth, moon: add(earth, moonGeo(epochMs)),
    earthAxis: axis, earthBasis: { x: gx, y: cross(axis, gx), z: axis },
    moonPole: mf.z, moonBasis: mf, moonOrbitNormal: moonOrbitNormal(m.ascendingNodeDeg),
    nodeDeg: m.ascendingNodeDeg, nodeLine: { ascending: spherical(m.ascendingNodeDeg, 0), descending: spherical(m.ascendingNodeDeg + 180, 0) },
    obliquityDeg: eps, gastDeg: s.gastDeg,
  };
}

/** The observer's place in ECL (km, centre the Sun) and the local up, east and north (unit), on a sphere of the mean radius. up = the place's unit vector in the Earth basis, east = z cross up, north = up cross east. */
export function observerFrame(lat: number, lon: number, epochMs: number): { position: V; up: V; east: V; north: V } {
  const b = bodiesAt(epochMs), c = Math.cos(lat * DEG), s = Math.sin(lat * DEG), lo = lon * DEG;
  const up = unit(add(add(mul(b.earthBasis.x, c * Math.cos(lo)), mul(b.earthBasis.y, c * Math.sin(lo))), mul(b.earthBasis.z, s)));
  const east = unit(cross(b.earthAxis, up));
  return { position: add(b.earth, mul(up, EARTH_RADIUS_KM)), up, east, north: cross(up, east) };
}

/* ------------------------------------------------------------------ the five frames */

export type RelativeFrame = "sun" | "stars" | "earth" | "you" | "moon";
export const RELATIVE_FRAMES: readonly { id: RelativeFrame; label: string; holdsStill: string; youSee: string }[] = Object.freeze([
  { id: "sun", label: "The Sun", holdsStill: "The Sun and the plane of the Earth's orbit", youSee: "The Earth goes round once a year with its axis pointing the same way, so each hemisphere leans toward the Sun, then away." },
  { id: "stars", label: "The stars", holdsStill: "The distant stars, with the Earth at the centre", youSee: "The Sun goes round the Earth along the ecliptic once a year, tilted 23.44 degrees to the sky's equator." },
  { id: "earth", label: "The Earth", holdsStill: "The ground, turning with the Earth", youSee: "The Sun, Moon and stars sweep round daily; the Sun's path creeps north and south over the year." },
  { id: "you", label: "You", holdsStill: "Your horizon at a chosen place", youSee: "The sky dome: the Sun's noon height is 90 degrees minus the latitude plus the declination." },
  { id: "moon", label: "The Moon", holdsStill: "The Moon", youSee: "The Earth hangs almost still in the Moon's sky, because the Moon always faces it." },
]);

export interface FrameBasis {
  /** Origin of the frame in ECL, km. */
  origin: Vec3;
  /** The frame's axes as unit vectors in ECL. */
  x: Vec3;
  y: Vec3;
  z: Vec3;
}
export interface RelativeScene {
  epochMs: number;
  frame: RelativeFrame;
  basis: FrameBasis;
  /** Positions in the frame's own coordinates, km. */
  sun: Vec3;
  earth: Vec3;
  moon: Vec3;
  observer: Vec3;
  /** Directions (unit vectors) in the frame's own coordinates. */
  earthAxis: Vec3;
  eclipticNorth: Vec3;
  moonAxis: Vec3;
  moonOrbitNormal: Vec3;
  observerUp: Vec3;
  observerEast: Vec3;
  observerNorth: Vec3;
}

/** Everything in ECL at one instant for one observer: the shared truth the frames are cut from. */
export interface SceneInEcl {
  epochMs: number;
  bodies: Bodies;
  observer: { position: V; up: V; east: V; north: V };
}
export function sceneInEcl(epochMs: number, obs: LatLon): SceneInEcl {
  return { epochMs, bodies: bodiesAt(epochMs), observer: observerFrame(obs.lat, obs.lon, epochMs) };
}

/** The frame's basis for a scene. */
export function frameBasis(frame: RelativeFrame, g: SceneInEcl): FrameBasis {
  const b = g.bodies;
  switch (frame) {
    case "stars": return { origin: b.earth, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
    case "sun": return { origin: b.sun, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
    case "earth": return { origin: b.earth, x: b.earthBasis.x, y: b.earthBasis.y, z: b.earthBasis.z };
    case "you": return { origin: g.observer.position, x: g.observer.east, y: g.observer.north, z: g.observer.up };
    case "moon": return { origin: b.moon, x: b.moonBasis.x, y: b.moonBasis.y, z: b.moonBasis.z };
  }
}
/** A point in ECL (km) in a frame's coordinates. */
export const pointInFrame = (b: FrameBasis, p: Vec3): Vec3 => { const d = sub(p, b.origin); return [dot(d, b.x), dot(d, b.y), dot(d, b.z)]; };
/** A direction in ECL in a frame's coordinates (no shift of origin). */
export const directionInFrame = (b: FrameBasis, v: Vec3): Vec3 => [dot(v, b.x), dot(v, b.y), dot(v, b.z)];
/** The other way: a point in the frame's coordinates back to ECL. */
export const pointFromFrame = (b: FrameBasis, p: Vec3): Vec3 => add(b.origin, add(add(mul(b.x, p[0]), mul(b.y, p[1])), mul(b.z, p[2])));

/** The Sun, Earth, Moon, observer and the five axes at one instant, seen in one frame. The same instant gives the same angles in every frame (see tests/relative.test.ts). */
export function sceneAt(epochMs: number, obs: LatLon, frame: RelativeFrame): RelativeScene {
  const g = sceneInEcl(epochMs, obs), b = frameBasis(frame, g), k = g.bodies;
  return {
    epochMs, frame, basis: b,
    sun: pointInFrame(b, k.sun), earth: pointInFrame(b, k.earth), moon: pointInFrame(b, k.moon), observer: pointInFrame(b, g.observer.position),
    earthAxis: directionInFrame(b, k.earthAxis), eclipticNorth: directionInFrame(b, [0, 0, 1]), moonAxis: directionInFrame(b, k.moonPole), moonOrbitNormal: directionInFrame(b, k.moonOrbitNormal),
    observerUp: directionInFrame(b, g.observer.up), observerEast: directionInFrame(b, g.observer.east), observerNorth: directionInFrame(b, g.observer.north),
  };
}

/* ------------------------------------------------------------------ the angles (arcs) */

export type AngleId =
  | "earth-axial-tilt" | "ecliptic-equator" | "moon-orbit-ecliptic" | "sun-node" | "moon-orbit-equator" | "moon-orbit-equator-true" | "moon-axis" | "sun-declination" | "noon-sun-height";
export interface AngleArc {
  id: AngleId;
  label: string;
  /** The angle between a and b, degrees: always acos(a . b), so a label can never disagree with its arc. */
  degrees: number;
  /** The two directions the arc joins, unit vectors in ECL (apply directionInFrame to draw in a frame). The arc is the short way between them. */
  a: Vec3;
  b: Vec3;
  /** Where the arc is drawn: a point in ECL, km. */
  origin: Vec3;
  /** The body it is drawn at. */
  at: "earth" | "moon" | "observer" | "node";
  /** True when the arc needs a place (the noon Sun's height). */
  needsPlace: boolean;
  /** Claim ids (relative-sources.ts) for the figure and for what it says. */
  claims: string[];
  /** One plain sentence: what the angle is. */
  says: string;
}

/** Every angle the demo can draw (6.14.4), at one instant; the noon Sun's height only when a place is given. Directions in ECL: the module draws them, and reads the number from `degrees`. */
export function angles(epochMs: number, place?: LatLon): AngleArc[] {
  const g = sceneInEcl(epochMs, place ?? { lat: 0, lon: 0 }), k = g.bodies, eps = k.obliquityDeg, z: V = [0, 0, 1], dec = sunFull(epochMs).decDeg;
  const sunDir = unit(sub(k.sun, k.earth)), asc = k.nodeLine.ascending, o = k.nodeDeg * DEG;
  const eclPast: V = [-Math.sin(o), Math.cos(o), 0];
  const orbitPast: V = unit(add(mul(eclPast, Math.cos(MOON_INCLINATION_DEG * DEG)), mul(z, Math.sin(MOON_INCLINATION_DEG * DEG))));
  const nearNode = dot(sunDir, asc) >= 0 ? asc : k.nodeLine.descending;
  const arc = (id: AngleId, label: string, a: V, b: V, origin: V, at: AngleArc["at"], claims: string[], says: string, needsPlace = false): AngleArc => ({ id, label, degrees: angleBetweenDeg(a, b), a, b, origin, at, claims, says, needsPlace });
  const out: AngleArc[] = [
    arc("earth-axial-tilt", "The Earth's tilt", z, k.earthAxis, k.earth, "earth", ["rel.obliquity.iau", "rel.obliquity.nasa"], "The angle between the Earth's axis and the axis of its orbit: 23.44 degrees."),
    arc("ecliptic-equator", "The ecliptic against the sky's equator", eqToEcl([0, 1, 0], eps), [0, 1, 0], k.earth, "earth", ["rel.obliquity.iau"], "Seen from the stars, the Sun's path crosses the sky's equator at the same 23.44 degrees: it is the same angle as the Earth's tilt."),
    arc("moon-orbit-ecliptic", "The Moon's orbit to the ecliptic", eclPast, orbitPast, add(k.earth, mul(asc, MOON_MEAN_DISTANCE_KM)), "node", ["rel.moon.incl", "rel.eclipse.tilt"], "At the point where the Moon's orbit crosses the ecliptic (a node), the two paths are 5.145 degrees apart: that is why there is not an eclipse every month."),
    arc("sun-node", "The Sun and the nearest node", sunDir, nearNode, k.earth, "earth", ["rel.eclipse.limit", "rel.eclipse.season"], "How far the Sun is from the nearest node; an eclipse needs it within about 17 degrees at a new or full moon."),
    arc("moon-orbit-equator", "The Moon's orbit to the Earth's equator (mean)", k.earthAxis, k.moonOrbitNormal, k.earth, "earth", ["rel.moon.equator", "rel.moon.node", "rel.moon.standstill"], "As the nodes go round once in 18.6 years the tilt of the Moon's mean orbit to the Earth's equator swings between 18.3 and 28.6 degrees."),
    arc("moon-orbit-equator-true", "The Moon's orbit to the Earth's equator (from the Moon's position now)", k.earthAxis, moonOrbitNormalTrue(epochMs), k.earth, "earth", ["rel.moon.equator", "rel.moon.node"], "The same angle from the Moon's actual path now: it differs from the mean by up to about 0.2 degrees."),
    arc("moon-axis", "The Moon's axis", z, k.moonPole, k.moon, "moon", ["rel.moon.axis"], "The Moon's own axis leans only 1.54 degrees from the axis of the ecliptic."),
    arc("sun-declination", "The Sun's declination (now)", perpendicular(sunDir, k.earthAxis), sunDir, k.earth, "earth", ["rel.obliquity.iau"], `The Sun is ${Math.abs(dec).toFixed(2)} degrees ${dec >= 0 ? "north" : "south"} of the sky's equator now.`),
  ];
  if (place) {
    const n = noonAltitudeAt(place, epochMs), horiz: V = n.bearing === "south" ? mul(g.observer.north, -1) : g.observer.north;
    const b: V = n.bearing === "overhead" ? g.observer.up : unit(add(mul(horiz, Math.cos(n.altDeg * DEG)), mul(g.observer.up, Math.sin(n.altDeg * DEG))));
    out.push(arc("noon-sun-height", "The Sun's height at noon", horiz, b, g.observer.position, "observer", ["rel.noon"],
      n.belowHorizon ? "At noon the Sun is below the horizon here." : `At noon the Sun is ${n.altDeg.toFixed(2)} degrees above the horizon, ${n.bearing === "overhead" ? "overhead" : `${n.bearing} of the zenith`}.`, true));
  }
  return out;
}

/** The numbers beside the figure. */
export interface RelativeReadouts {
  /** The true obliquity now and the mean IAU value, degrees. */
  obliquityDeg: number;
  obliquityMeanDeg: number;
  /** The Sun's declination now (the arc) and at local apparent solar noon (in `noon`). */
  declinationDeg: number;
  noon: NoonSun;
  /** The year's lowest and highest noon heights at this latitude (the solstices), by the formula with the declination at plus and minus the true obliquity. */
  noonAltitudeRangeDeg: { winter: number; summer: number };
  sunDistanceAu: number;
  /** Days since the nearest perihelion (negative before it), the nearest perihelion and aphelion. */
  daysFromPerihelion: number;
  perihelionMs: number;
  aphelionMs: number;
  eccentricity: number;
  moonOrbitToEquator: { closedFormDeg: number; vectorDeg: number; trueDeg: number };
  node: { phase: number; nodeDeg: number; degPerYear: number; nextMaxMs: number; nextMinMs: number };
  sunNodeDistanceDeg: number;
  librationLonDeg: number;
  librationLatDeg: number;
}
export function relativeReadouts(epochMs: number, obs: LatLon): RelativeReadouts {
  const st = sunState(epochMs), ap = perihelionNear(epochMs), lib = earthInMoonSky(epochMs), eps = st.obliquityDeg;
  const top = noonAltitudeDeg(obs.lat, eps), bottom = noonAltitudeDeg(obs.lat, -eps);
  return {
    obliquityDeg: st.obliquityDeg, obliquityMeanDeg: obliquityMeanDeg(epochMs), declinationDeg: st.declinationDeg, noon: noonAltitudeAt(obs, epochMs),
    noonAltitudeRangeDeg: { winter: Math.min(top, bottom), summer: Math.max(top, bottom) },
    sunDistanceAu: st.distanceAu, daysFromPerihelion: (epochMs - ap.perihelionMs) / MS_PER_DAY, perihelionMs: ap.perihelionMs, aphelionMs: ap.aphelionMs, eccentricity: ECCENTRICITY,
    moonOrbitToEquator: moonEquatorAngleDeg(epochMs), node: nodeCycle(epochMs), sunNodeDistanceDeg: sunNodeDistanceDeg(epochMs), librationLonDeg: lib.lonDeg, librationLatDeg: lib.latDeg,
  };
}
