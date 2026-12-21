// The physics of Demo 8, "Spinning air" (ARCHITECTURE 6.12): what Earth's rotation does to moving air, as pure maths with no solver choices in it. Pure; no three, no DOM.
//
//   Omega        Earth's rotation rate: one turn per sidereal day, 86,164.0905 s (claim globe.sidereal), 7.2921158e-5 rad/s
//   f            the Coriolis parameter 2 Omega sin(latitude): zero at the equator, positive north, negative south
//   T_inertial   the inertial-circle period 2 pi / |f| = half a sidereal day / |sin(latitude)|: about 12 h / sin(latitude)
//   turn         a free horizontal flow turns to its RIGHT in the northern hemisphere and its LEFT in the southern; air drawn in toward a low therefore
//                circulates counter-clockwise north, clockwise south, seen from above (outside the Earth)
//   frames       the inertial ("space") frame and the frame turning with the ground ("Earth"): positions, velocities and the apparent accelerations between them
//
// Everything here is checked against an independent route in tests/cyclone-physics.test.ts (a frictionless particle is followed in the inertial frame, moved into the rotating
// frame, and its turning rate compared with the formulas below), so none of it is assumed. Units: SI (m, s, rad) unless a name says km or deg.
import { DEG, EARTH_RADIUS_KM, clamp } from "./geo";

/** One sidereal day, s (claim globe.sidereal, shared with the star demos). */
export const SIDEREAL_DAY_S = 86164.0905;
/** Earth's rotation rate, rad/s. */
export const OMEGA_RAD_S = (2 * Math.PI) / SIDEREAL_DAY_S;
const R_M = EARTH_RADIUS_KM * 1000;

/**
 * The latitude band, either side of the equator, inside which the app places no storm: "about 5 degrees". Two sources state the distance, not the angle: NOAA's hurricane FAQ says the storm
 * "must be at least 300 miles from the equator" (4.34 degrees) and the Bureau of Meteorology says a tropical low "usually" needs at least 500 km (4.50 degrees). The app rounds both to 5 degrees.
 */
export const TC_MIN_LATITUDE_DEG = 5;
export const TC_MIN_DISTANCE_SOURCES = Object.freeze({ noaaMiles: 300, bomKm: 500 });
/** The two figures as degrees of latitude (1 degree = R * pi / 180 = 111.2 km on the app's sphere). */
export const kmToLatDeg = (km: number): number => km / (EARTH_RADIUS_KM * DEG);
export const TC_MIN_LATITUDE_FROM_SOURCES_DEG = Object.freeze({ noaa: kmToLatDeg(300 * 1.609344), bom: kmToLatDeg(500) });

const sinLat = (latDeg: number): number => Math.sin(clamp(latDeg, -90, 90) * DEG);

/** The Coriolis parameter f = 2 Omega sin(latitude), per second. Positive in the north, zero at the equator, negative in the south. */
export const coriolisF = (latDeg: number): number => 2 * OMEGA_RAD_S * sinLat(latDeg);

/** Inertial-circle period, hours: 2 pi / |f|. Infinite at the equator. About 12 h / sin(latitude); 11.97 h at the poles. */
export function inertialPeriodHours(latDeg: number): number {
  const f = Math.abs(coriolisF(latDeg));
  return f < 1e-18 ? Infinity : (2 * Math.PI) / f / 3600;
}

/** Radius of the inertial circle for a flow of the given speed, km: V / |f|. Infinite at the equator. */
export function inertialRadiusKm(speedMs: number, latDeg: number): number {
  const f = Math.abs(coriolisF(latDeg));
  return f < 1e-18 ? Infinity : Math.abs(speedMs) / f / 1000;
}

/** Which way a free horizontal flow turns (seen from above): "right" in the north, "left" in the south, "none" on the equator. */
export type TurnSense = "right" | "left" | "none";
export const turnSense = (latDeg: number): TurnSense => (Math.abs(latDeg) < 1e-9 ? "none" : latDeg > 0 ? "right" : "left");

/** The sense of a cyclonic circulation (air drawn toward a low). `minLatDeg` is the band the app refuses (default TC_MIN_LATITUDE_DEG); inside it there is no spin. */
export type SpinSense = "counter-clockwise" | "clockwise" | "none";
export function cycloneSpin(latDeg: number, minLatDeg: number = TC_MIN_LATITUDE_DEG): SpinSense {
  if (!Number.isFinite(latDeg) || Math.abs(latDeg) < minLatDeg) return "none";
  return latDeg > 0 ? "counter-clockwise" : "clockwise";
}
/** Whether a storm seed may be placed at this latitude (outside the band near the equator). */
export const canFormAt = (latDeg: number, minLatDeg: number = TC_MIN_LATITUDE_DEG): boolean => Number.isFinite(latDeg) && Math.abs(latDeg) >= minLatDeg && Math.abs(latDeg) <= 90;

/** The sign of the circulation, +1 counter-clockwise (north), -1 clockwise (south), 0 none: the sign of f outside the band. */
export const spinSign = (latDeg: number, minLatDeg: number = TC_MIN_LATITUDE_DEG): -1 | 0 | 1 => (canFormAt(latDeg, minLatDeg) ? (latDeg > 0 ? 1 : -1) : 0);

/**
 * The rate at which the heading of a frictionless horizontal flow turns, as seen from the ground, rad/s, positive counter-clockwise from above:
 * -(f + (u / R) tan(latitude)) for an eastward speed u on the sphere. The second term is the sphere's own curvature (it vanishes at small scales, where the rate is just -f, a turn to the right in
 * the north). Near the poles tan blows up; callers keep latitude below 89.9 degrees.
 */
export function headingRateOnGround(latDeg: number, eastSpeedMs: number): number {
  const phi = clamp(latDeg, -89.9, 89.9) * DEG;
  return -(2 * OMEGA_RAD_S * Math.sin(phi) + (eastSpeedMs / R_M) * Math.tan(phi));
}

/**
 * Gradient-wind balance around a low: V^2 / r + f V = G, where G = (1 / rho) dp/dr (m/s^2, positive toward higher pressure outward) and V is the tangential wind (positive cyclonic).
 * Returns the cyclonic (positive) root V = -f r / 2 + sqrt((f r / 2)^2 + r G); with f = 0 it is sqrt(r G) (cyclostrophic). null where G <= 0 (no low) .
 * `rKm` is the distance from the centre. In the southern hemisphere f is negative and V is the clockwise wind speed (taken as positive speed).
 */
export function gradientWindMs(pressureGradientMs2: number, rKm: number, latDeg: number): number | null {
  if (!(pressureGradientMs2 > 0) || !(rKm > 0)) return null;
  const r = rKm * 1000;
  const half = Math.abs(coriolisF(latDeg)) * r / 2;
  return -half + Math.sqrt(half * half + r * pressureGradientMs2);
}

/** The Rossby number V / (f r): small where rotation matters (the "slow, big" flows), large where it does not. Infinite at the equator. */
export function rossbyNumber(speedMs: number, rKm: number, latDeg: number): number {
  const f = Math.abs(coriolisF(latDeg));
  return f < 1e-18 || !(rKm > 0) ? Infinity : Math.abs(speedMs) / (f * rKm * 1000);
}

/* ------------------------------------------------------------------ the two frames */
export type V3 = readonly [number, number, number];

/** Rotation about the spin axis (z, toward the North Pole) by an angle, rad: x -> y is positive. */
export function rotateZ(v: V3, angleRad: number): [number, number, number] {
  const c = Math.cos(angleRad), s = Math.sin(angleRad);
  return [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]];
}

/**
 * A point given in the Earth's own frame (turning with the ground) as seen in the inertial ("space") frame at time t seconds after the two frames coincided.
 * The Earth turns eastward, counter-clockwise seen from above the North Pole, at Omega.
 */
export const earthToSpace = (p: V3, tSeconds: number): [number, number, number] => rotateZ(p, OMEGA_RAD_S * tSeconds);
/** The reverse: a point in space as it is in the Earth's frame. */
export const spaceToEarth = (p: V3, tSeconds: number): [number, number, number] => rotateZ(p, -OMEGA_RAD_S * tSeconds);

const cross = (a: V3, b: V3): [number, number, number] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * A velocity in the inertial frame, for the point at `pSpace`, as it is in the Earth's frame: v_earth = R(-Omega t) (v_space - Omega x p_space).
 * (Positions in metres, velocities in m/s; for a unit-sphere position pass metres or scale yourself.)
 */
export function velocitySpaceToEarth(vSpace: V3, pSpace: V3, tSeconds: number): [number, number, number] {
  const w: V3 = [0, 0, OMEGA_RAD_S];
  const rel = cross(w, pSpace);
  return rotateZ([vSpace[0] - rel[0], vSpace[1] - rel[1], vSpace[2] - rel[2]], -OMEGA_RAD_S * tSeconds);
}
/** The reverse: v_space = R(Omega t) v_earth + Omega x p_space. */
export function velocityEarthToSpace(vEarth: V3, pSpace: V3, tSeconds: number): [number, number, number] {
  const w: V3 = [0, 0, OMEGA_RAD_S];
  const turned = rotateZ(vEarth, OMEGA_RAD_S * tSeconds);
  const add = cross(w, pSpace);
  return [turned[0] + add[0], turned[1] + add[1], turned[2] + add[2]];
}

/** The speed of the ground itself, m/s, at a latitude (the eastward speed of a point fixed to the Earth): Omega R cos(latitude). 465 m/s at the equator. */
export const groundSpeedMs = (latDeg: number): number => OMEGA_RAD_S * R_M * Math.cos(clamp(latDeg, -90, 90) * DEG);

/** The apparent (Coriolis) acceleration of a flow of velocity v (Earth's frame): -2 Omega x v, m/s^2. Perpendicular to v and to the axis; right of v in the north. */
export function coriolisAcceleration(vEarth: V3): [number, number, number] {
  const a = cross([0, 0, OMEGA_RAD_S], vEarth);
  return [-2 * a[0], -2 * a[1], -2 * a[2]];
}
