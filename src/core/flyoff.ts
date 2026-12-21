// Demo 9, "Why don't we fly off?": the spin, the arrows and the throw (ARCHITECTURE 6.13, docs/FLYOFF-DATA.md sections 1 to 2). Pure; no three, no DOM. SI units throughout.
//
// The model is a sphere of radius R and gravitational parameter GM turning at a steady rate omega about a fixed axis. Gravity (the attraction) is GM / R^2 and is not changed by the turn;
// the turn adds the centrifugal acceleration omega^2 times the distance from the axis, directed away from the axis. The U.S. Standard Atmosphere 1976 (its section 1.2.3) writes the same thing:
// "the force of gravity is the resultant (vector sum) of two forces": the attraction, and the centrifugal force of the earthbound rotating frame.
// What this model leaves out, as the Methods page says: the planet's own shape. The real Earth bulges at the equator (its measured equatorial gravity, 9.780 m/s^2, is not GM/a^2 minus the spin's
// push, 9.764): the bulge is part of the answer, and a planet spun up far enough would change shape long before the loose objects lifted. The slider shows the rigid-sphere answer, labelled as that.
import { OMEGA_FROM_SIDEREAL_DAY } from "./flyoff-constants";
export { BOLTZMANN_J_PER_K, AVOGADRO_PER_MOL, SIDEREAL_DAY_S } from "./flyoff-constants";

const DEG = Math.PI / 180;

/** A planet for the sliders: gravitational parameter GM (m^3/s^2) and radius (m). */
export interface Planet {
  gm: number;
  radiusM: number;
}
/** The Earth as the demo's default: the equatorial radius 6,378,137 m and GM 3.986004418e14 m^3/s^2 (WGS 84; NASA's Earth Fact Sheet gives the radius the same and GM as 0.39860e6 km^3/s^2, five digits). */
export const EARTH: Planet = Object.freeze({ gm: 3.986004418e14, radiusM: 6378137 });
/** The volumetric mean radius NASA gives (6,371.000 km), used for the escape speed and for heights in the atmosphere. */
export const EARTH_MEAN_RADIUS_M = 6371000;
/** NASA's measured equatorial and polar surface acceleration (Earth Fact Sheet), m/s^2: these include the spin and the bulge. */
export const EARTH_MEASURED_G = Object.freeze({ equator: 9.78, pole: 9.832, mean: 9.82 });
/** The conventional standard gravity, m/s^2 (CGPM 1901; Table 2 of the Standard Atmosphere). */
export const STANDARD_GRAVITY = 9.80665;

/** A planet with its mass and radius as multiples of the Earth's (the demo's "Gravity strength" and "Planet size" sliders). */
export const planetFrom = (massScale: number, radiusScale: number): Planet => ({ gm: EARTH.gm * massScale, radiusM: EARTH.radiusM * radiusScale });

/** Gravitational attraction at the surface, GM / R^2, m/s^2. */
export const surfaceGravity = (p: Planet): number => p.gm / (p.radiusM * p.radiusM);

/** Angular rate for a day of the given length, rad/s. */
export const angularRate = (dayLengthS: number): number => (2 * Math.PI) / dayLengthS;
/** Day length for an angular rate, s. */
export const dayLengthS = (omega: number): number => (2 * Math.PI) / omega;
/** The Earth's spin as the demo's "1x": 2 pi over the sidereal day, 7.29212e-5 rad/s. */
export const EARTH_OMEGA = OMEGA_FROM_SIDEREAL_DAY;
/** Spin as a multiple of today's. */
export const spinMultiple = (omega: number): number => omega / EARTH_OMEGA;

/** Speed of a point on the equator, m/s: omega R. */
export const equatorSpeedMs = (p: Planet, omega: number): number => omega * p.radiusM;
export const msToKmh = (v: number): number => v * 3.6;

export interface SpinPush {
  /** Total outward push, away from the axis: omega^2 R cos(lat), m/s^2. */
  outward: number;
  /** The part of it that points straight up from the ground (against gravity): omega^2 R cos^2(lat). */
  up: number;
  /** The part along the ground toward the equator: omega^2 R cos(lat) sin(|lat|). */
  towardEquator: number;
}
/** The spin's outward push at a latitude. */
export function spinPush(p: Planet, omega: number, latDeg: number): SpinPush {
  const c = Math.cos(latDeg * DEG), s = Math.abs(Math.sin(latDeg * DEG)), w2R = omega * omega * p.radiusM;
  return { outward: w2R * c, up: w2R * c * c, towardEquator: w2R * c * s };
}

/** The share of gravity the spin cancels at a latitude: (the upward part of the push) / (the attraction). 0.0035 at the Earth's equator. */
export const weightShare = (p: Planet, omega: number, latDeg: number): number => spinPush(p, omega, latDeg).up / surfaceGravity(p);
/** How much lighter a scale shows a body of this mass than it would on the same planet not turning, kg. */
export const lighterByKg = (massKg: number, p: Planet, omega: number, latDeg: number): number => massKg * weightShare(p, omega, latDeg);
/** "The spin cancels about 1 / N of your weight" at the equator: N. Infinity if the spin does nothing. */
export const oneInEquatorShare = (p: Planet, omega: number): number => {
  const s = weightShare(p, omega, 0);
  return s > 0 ? 1 / s : Infinity;
};

/** The spin rate at which loose objects on the equator just lose contact: omega_c = sqrt(GM / R^3), rad/s. */
export const criticalAngularRate = (p: Planet): number => Math.sqrt(p.gm / (p.radiusM ** 3));
/** The day length at that rate: 2 pi sqrt(R^3 / GM), s. About 84.5 minutes for the Earth. */
export const criticalDayS = (p: Planet): number => 2 * Math.PI * Math.sqrt(p.radiusM ** 3 / p.gm);
/** How many times faster than today's spin (the sidereal day) the critical spin is. About 17. */
export const criticalSpinMultiple = (p: Planet): number => criticalAngularRate(p) / EARTH_OMEGA;

/**
 * Whether a loose object at a latitude lifts off: the upward part of the push, omega^2 R cos^2(lat), reaches the attraction GM / R^2.
 * (The part along the ground, toward the equator, matters too on a real planet, which is why a real turning planet bulges; the rigid sphere keeps only the upward test.)
 */
export const liftsOff = (p: Planet, omega: number, latDeg: number): boolean => spinPush(p, omega, latDeg).up >= surfaceGravity(p) * (1 - 1e-12);
/**
 * The latitudes inside which objects lift off: |lat| < acos(omega_c / omega) when omega exceeds the critical rate; null when it does not.
 * The equator goes first, then the band widens toward the poles as the spin rises; the poles never lose anything (cos 90 degrees is zero).
 */
export function liftOffHalfWidthDeg(p: Planet, omega: number): number | null {
  const wc = criticalAngularRate(p);
  if (!(omega > wc)) return null;
  return Math.acos(wc / omega) / DEG;
}

export interface SpinState {
  latDeg: number;
  gravity: number;
  push: SpinPush;
  /** Gravity minus the upward push: what is left holding the object down, m/s^2 (negative: it lifts off). */
  netDown: number;
  share: number;
  lifts: boolean;
}
export function spinState(p: Planet, omega: number, latDeg: number): SpinState {
  const g = surfaceGravity(p), push = spinPush(p, omega, latDeg);
  return { latDeg, gravity: g, push, netDown: g - push.up, share: push.up / g, lifts: liftsOff(p, omega, latDeg) };
}

/** Arrow lengths drawn to one scale: the gravity arrow is `gravityPx` long and the push arrow is in the same ratio as the two accelerations (true to scale, however small). */
export function arrowLengthsPx(gravity: number, push: number, gravityPx: number): { gravityPx: number; pushPx: number; ratio: number } {
  const ratio = gravity > 0 ? push / gravity : 0;
  return { gravityPx, pushPx: gravityPx * ratio, ratio };
}
/** A magnifier for an arrow too small to see: the factor that brings its true length up to `minPx`, and 1 when it is long enough. The drawn arrow is then labelled "x N". */
export const magnifierFactor = (truePx: number, minPx: number): number => (truePx >= minPx || truePx <= 0 ? 1 : minPx / truePx);

/**
 * The flat model's "Spinning disc (what if)" (Demo 8): on a disc turning about its centre every point is pushed outward along the ground by omega^2 r, growing from nothing at the centre
 * to its largest at the rim, and none of it is upward (the vertical is the same everywhere). At one turn per sidereal day: 0.106 m/s^2 at the 20,015 km rim of the unscaled disc.
 * No source says the disc turns; the function is arithmetic for the labelled what-if.
 */
export const discOutwardPush = (omega: number, distanceFromCentreM: number): number => omega * omega * distanceFromCentreM;

/* ------------------------------------------------------------------ gravity with height */

/** Gravity at a height above the surface, g0 (R / (R + h))^2 (inverse square from the centre), m/s^2. */
export const gravityAtHeight = (g0: number, radiusM: number, heightM: number): number => g0 * (radiusM / (radiusM + heightM)) ** 2;
/** The same as a fraction of the surface value: 0.969 at 100 km and 0.885 at 402 km. */
export const gravityFractionAtHeight = (radiusM: number, heightM: number): number => (radiusM / (radiusM + heightM)) ** 2;
/** Heights the demo marks on the gravity graph: the Karman line (FAI, 100 km) and the ISS (NASA, "about 250 miles, 402.3 km"); the claims are scale.karman and scale.iss. */
export const MARKED_HEIGHTS_M = Object.freeze({ karmanLine: 100_000, iss: 402_300 });

/* ------------------------------------------------------------------ moving with the Earth (inertia) */

export interface ThrowResult {
  /** Time up and down, s: 2 v0 / g. */
  flightTimeS: number;
  /** Greatest height, m. */
  apexM: number;
  /** Where it lands relative to where it left, along the ground, m, positive east. Negative: west. (4/3) omega cos(lat) v0^3 / g^2, westward. */
  landingEastM: number;
  /** The same as a share of the apex height (how much of the throw is the sideways drift). */
  driftOverApex: number;
}
/**
 * A ball thrown straight up with speed v0 from a latitude, landing relative to the ground it left, to first order in omega:
 *   in the Earth's frame the Coriolis acceleration is 2 omega cos(lat) v_up toward the west while it rises and toward the east while it falls, which nets (4/3) omega cos(lat) v0^3 / g^2 to the west;
 *   in the inertial frame the ball keeps its own sideways speed (the ground's) and, since it is farther from the axis at the top, turns slower than the ground and lags: the same number.
 * `g` is the effective gravity the thrower feels (the spin's upward push is already in it).
 */
export function verticalThrow(v0: number, g: number, omega: number, latDeg: number): ThrowResult {
  const T = (2 * v0) / g;
  const drift = -(4 / 3) * omega * Math.cos(latDeg * DEG) * (v0 ** 3) / (g * g);
  const apex = (v0 * v0) / (2 * g);
  return { flightTimeS: T, apexM: apex, landingEastM: drift, driftOverApex: apex > 0 ? Math.abs(drift) / apex : 0 };
}
/** The east and up position of the throw in the Earth's frame at time t (0 to the flight time): up = v0 t - g t^2 / 2, east = -2 omega cos(lat) (v0 t^2 / 2 - g t^3 / 6). */
export function throwPositionEarthFrame(v0: number, g: number, omega: number, latDeg: number, t: number): { eastM: number; upM: number } {
  return { upM: v0 * t - 0.5 * g * t * t, eastM: -2 * omega * Math.cos(latDeg * DEG) * (v0 * t * t * 0.5 - (g * t * t * t) / 6) };
}
/**
 * The same throw by conservation of angular momentum (the inertial-frame argument), without the Coriolis formula. Nothing pushes the ball around the axis, so it keeps the angular momentum
 * per unit mass it had on the ground, h = omega rho0^2 (rho0 = R cos(lat), its distance from the axis). At a height z above the launch point, straight up along the radius, its distance
 * from the axis is rho = (R + z) cos(lat), so it goes round the axis at the rate omega (rho0 / rho)^2: slower than the ground once z > 0. Its eastward gap from the ground point it left is
 * rho0 times the integral of (that rate minus omega) over the flight (midpoint steps). Positive east. `radiusM` is the planet's radius at the launch point.
 */
export function throwLandingByAngularMomentum(v0: number, g: number, omega: number, latDeg: number, radiusM: number, steps = 20000): number {
  const lat = latDeg * DEG, T = (2 * v0) / g, dt = T / steps;
  const rho0 = radiusM * Math.cos(lat);
  let east = 0;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) * dt, z = v0 * t - 0.5 * g * t * t;
    const rho = (radiusM + z) * Math.cos(lat);
    east += rho0 * ((omega * rho0 * rho0) / (rho * rho) - omega) * dt;
  }
  return east;
}

/** The speed of a point at a latitude, m/s: omega R cos(lat) (465 m/s at the equator, 329 m/s at 45 degrees, 0 at the poles for the Earth). */
export const groundSpeedMs = (p: Planet, omega: number, latDeg: number): number => omega * p.radiusM * Math.cos(latDeg * DEG);
/** "We feel changes of speed, not speed": the acceleration the turn gives a point on the ground (centripetal), omega^2 R cos(lat), m/s^2: the same number as the outward push. */
export const turnAccelerationMs2 = (p: Planet, omega: number, latDeg: number): number => omega * omega * p.radiusM * Math.cos(latDeg * DEG);
/** Average acceleration from a standing start: speed gained over the time, m/s^2 (a car at 100 km/h in 9.3 s: 2.99 m/s^2). */
export const averageAcceleration = (finalSpeedMs: number, seconds: number): number => finalSpeedMs / seconds;

/** Conversions the page needs. */
export const kmhToMs = (v: number): number => v / 3.6;

/* ------------------------------------------------------------------ plumb line, grip and the day at which things slide (ARCHITECTURE 6.13.2, 6.13.6) */

/** How far a plumb line leans from the line to the centre, degrees: atan(sideways push / (pull - the push's upward part)). 0.0993 degrees at 45 on the Earth, the most. */
export function plumbLeanDeg(p: Planet, omega: number, latDeg: number): number {
  const g = surfaceGravity(p), push = spinPush(p, omega, latDeg);
  return Math.atan2(push.towardEquator, g - push.up) / DEG;
}
/** "Grip needed to stay put": the sideways push over the weight, omega^2 r / g. On the globe pass the along-the-ground part (towardEquator) and the planet's pull; on the disc the whole push and g0. */
export const gripNeeded = (sidewaysPushMs2: number, gravityMs2: number): number => sidewaysPushMs2 / gravityMs2;
/** The length of day at which things at distance r from the axis begin to slide, for a grip mu: omega = sqrt(mu g / r), so T = 2 pi / omega, seconds. */
export const slideDayS = (mu: number, gravityMs2: number, distanceM: number): number => (2 * Math.PI) / Math.sqrt((mu * gravityMs2) / distanceM);
/** Acceleration of something moving at speed v round a circle of radius r: v^2 / r. The Earth round the Sun: 0.00593 m/s^2. */
export const centripetalMs2 = (speedMs: number, radiusM: number): number => (speedMs * speedMs) / radiusM;
/** The grip assumed for the flat what-if (ours): the bottom of the 0.6 to 0.8 band printed for asphalt and dry ground (flyoff.mu). */
export const ASSUMED_GRIP_MU = 0.6;
