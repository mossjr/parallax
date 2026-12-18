// Demo 6, "The lunar eclipse": where the Moon is against Earth's shadow, from the ephemeris, so the catalogue's published contact times can be checked and any instant can be drawn.
// Pure TS, no DOM, no three.js. All angles in degrees; times are epoch milliseconds in UT.
//
// The geometry is the one NASA prints on every eclipse chart (Espenak; Meeus, Astronomical Algorithms 2nd ed. ch. 54), written out so the numbers can be reproduced:
//   - the shadow axis points from the Sun through the centre of the Earth, so it is the antipode of the Sun's direction;
//   - psi = the angle between the Moon's centre (geocentric, no parallax) and that axis;
//   - the radius of the Earth's shadow where the Moon crosses it, as an angle seen from the Earth's centre:
//         penumbra  rho_p = 1.01 * pi_moon + pi_sun + s_sun
//         umbra     rho_u = 1.01 * pi_moon + pi_sun - s_sun
//     pi = horizontal parallax, s = semi-diameter. The 1.01 is Danjon's enlargement of the Earth's radius by about 1/85 for its atmosphere, which NASA uses for the published
//     times (https://eclipse.gsfc.nasa.gov/LEcat5/shadow.html, equations 1-5 and 1-6; the older 2% Chauvenet rule is not what the charts use). eclipses.test.ts checks that the
//     printed shadow radii on all eleven charts in eclipses.ts equal this rule to 0.0006 degrees.
//   - contacts: P1/P4 psi = rho_p + s_moon; U1/U4 psi = rho_u + s_moon; U2/U3 psi = rho_u - s_moon.
//   - magnitude = (rho + s_moon - psi) / (2 s_moon), for the umbra and the penumbra.
// This is the geocentric picture, the one in the catalogue. An observer's own picture (Moon's altitude, tilt, local time) is `observerView` below.
import type { LatLon } from "../contracts/core";
import type { LunarEclipse, ContactName } from "./eclipses";
import { sunAltAz, sunEquatorial } from "./astro";
import { DEG, RAD } from "./geo";
import { moonEquatorial, moonView } from "./moon";
import { MS_PER_HOUR } from "./time";

export const EARTH_EQUATORIAL_RADIUS_KM = 6378.137;
/** The Moon's mean radius over its mean equatorial radius as an angle ratio: s = k * pi (IAU: k = 0.272481). */
export const MOON_SD_OVER_PARALLAX = 0.272481;
/** Enlargement of the Earth's shadow, as a factor on the Moon's parallax term. See the header. */
export const SHADOW_ENLARGEMENT = 1.01;
const SUN_SD_ARCSEC_AT_1AU = 959.63;
const SUN_PARALLAX_ARCSEC_AT_1AU = 8.794148;
/** moon.ts runs on this TT - UT; the eclipse takes its own from the catalogue. */
const MOON_MODULE_DELTA_T_S = 69.2;

type V3 = readonly [number, number, number];
const eq = (raDeg: number, decDeg: number): V3 => [Math.cos(decDeg * DEG) * Math.cos(raDeg * DEG), Math.cos(decDeg * DEG) * Math.sin(raDeg * DEG), Math.sin(decDeg * DEG)];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export interface ShadowGeometry {
  /** Angle between the Moon's centre and the shadow axis, degrees. */
  separationDeg: number;
  umbraRadiusDeg: number;
  penumbraRadiusDeg: number;
  moonSemiDiameterDeg: number;
  sunSemiDiameterDeg: number;
  moonDistanceKm: number;
  /** Fractions of the Moon's diameter inside the umbra / penumbra (negative while the Moon is still outside; 1 = just covered, above 1 = deeper). */
  umbralMagnitude: number;
  penumbralMagnitude: number;
}

/** The Moon against the shadow at one instant. `deltaTSeconds` is TT minus UT (the catalogue prints it for each eclipse). */
export function shadowGeometry(tMs: number, deltaTSeconds = MOON_MODULE_DELTA_T_S): ShadowGeometry {
  const moon = moonEquatorial(tMs + (deltaTSeconds - MOON_MODULE_DELTA_T_S) * 1000);
  const sun = sunEquatorial(tMs + deltaTSeconds * 1000);
  const m = eq(moon.raDeg, moon.decDeg);
  const s = eq(sun.raDeg, sun.decDeg);
  const anti: V3 = [-s[0], -s[1], -s[2]];
  const psi = Math.acos(Math.max(-1, Math.min(1, dot(m, anti)))) * RAD;
  const piMoon = Math.asin(EARTH_EQUATORIAL_RADIUS_KM / moon.distanceKm) * RAD;
  const sMoon = MOON_SD_OVER_PARALLAX * piMoon;
  const piSun = SUN_PARALLAX_ARCSEC_AT_1AU / sun.distanceAu / 3600;
  const sSun = SUN_SD_ARCSEC_AT_1AU / sun.distanceAu / 3600;
  const rhoU = SHADOW_ENLARGEMENT * piMoon + piSun - sSun;
  const rhoP = SHADOW_ENLARGEMENT * piMoon + piSun + sSun;
  return {
    separationDeg: psi,
    umbraRadiusDeg: rhoU,
    penumbraRadiusDeg: rhoP,
    moonSemiDiameterDeg: sMoon,
    sunSemiDiameterDeg: sSun,
    moonDistanceKm: moon.distanceKm,
    umbralMagnitude: (rhoU + sMoon - psi) / (2 * sMoon),
    penumbralMagnitude: (rhoP + sMoon - psi) / (2 * sMoon),
  };
}

export type EclipseStage = "none" | "penumbral" | "partial" | "total";

/** What stage the Moon is at: outside the penumbra, in it only, partly in the umbra, or wholly in it. */
export function stageOf(g: ShadowGeometry): EclipseStage {
  const psi = g.separationDeg;
  if (psi >= g.penumbraRadiusDeg + g.moonSemiDiameterDeg) return "none";
  if (psi >= g.umbraRadiusDeg + g.moonSemiDiameterDeg) return "penumbral";
  if (psi >= g.umbraRadiusDeg - g.moonSemiDiameterDeg) return "partial";
  return "total";
}

/** Moon radius over the umbra radius at the Moon's distance: how many Moon diameters wide the umbra is (the cited "about 2.7"). */
export const umbraWidthInMoonDiameters = (g: ShadowGeometry): number => g.umbraRadiusDeg / g.moonSemiDiameterDeg;

/* ------------------------------------------------------------------ the instant of greatest eclipse and the contacts */

export interface ComputedEclipse {
  greatestMs: number;
  /** Smallest separation of the Moon's centre from the axis, degrees. */
  axisDistanceDeg: number;
  umbralMagnitude: number;
  penumbralMagnitude: number;
  contactsMs: Partial<Record<ContactName, number>>;
}

function minimiseSeparation(centreMs: number, halfWindowMs: number, dT: number): number {
  // golden section on the separation, which is smooth and unimodal within a few hours of greatest eclipse
  const phi = (Math.sqrt(5) - 1) / 2;
  let a = centreMs - halfWindowMs;
  let b = centreMs + halfWindowMs;
  let c = b - phi * (b - a);
  let d = a + phi * (b - a);
  let fc = shadowGeometry(c, dT).separationDeg;
  let fd = shadowGeometry(d, dT).separationDeg;
  for (let i = 0; i < 60 && b - a > 50; i++) {
    if (fc < fd) {
      b = d; d = c; fd = fc; c = b - phi * (b - a); fc = shadowGeometry(c, dT).separationDeg;
    } else {
      a = c; c = d; fc = fd; d = a + phi * (b - a); fd = shadowGeometry(d, dT).separationDeg;
    }
  }
  return (a + b) / 2;
}

type Limit = (g: ShadowGeometry) => number; // psi minus the contact condition: negative inside

const LIMITS: Record<ContactName, Limit> = {
  P1: (g) => g.separationDeg - (g.penumbraRadiusDeg + g.moonSemiDiameterDeg),
  P4: (g) => g.separationDeg - (g.penumbraRadiusDeg + g.moonSemiDiameterDeg),
  U1: (g) => g.separationDeg - (g.umbraRadiusDeg + g.moonSemiDiameterDeg),
  U4: (g) => g.separationDeg - (g.umbraRadiusDeg + g.moonSemiDiameterDeg),
  U2: (g) => g.separationDeg - (g.umbraRadiusDeg - g.moonSemiDiameterDeg),
  U3: (g) => g.separationDeg - (g.umbraRadiusDeg - g.moonSemiDiameterDeg),
};

/** Walks from greatest eclipse outward in 1-minute steps to the first sign change of the limit, then bisects to a tenth of a second. Null if the limit is never crossed within 5 hours. */
function crossing(fromMs: number, dir: 1 | -1, limit: Limit, dT: number): number | null {
  if (limit(shadowGeometry(fromMs, dT)) > 0) return null; // the Moon never gets inside this limit
  let inside = fromMs;
  for (let i = 1; i <= 300; i++) {
    const t = fromMs + dir * i * 60_000;
    if (limit(shadowGeometry(t, dT)) > 0) {
      let lo = inside; // inside (limit <= 0)
      let hi = t; // outside
      for (let k = 0; k < 40 && Math.abs(hi - lo) > 100; k++) {
        const mid = (lo + hi) / 2;
        if (limit(shadowGeometry(mid, dT)) > 0) hi = mid;
        else lo = mid;
      }
      return (lo + hi) / 2;
    }
    inside = t;
  }
  return null;
}

/** Greatest eclipse, magnitudes and every contact that exists, from the ephemeris. `nearMs` is any instant within about two hours of greatest eclipse (the catalogue's will do). */
export function computeEclipse(nearMs: number, deltaTSeconds = MOON_MODULE_DELTA_T_S): ComputedEclipse {
  const gMs = minimiseSeparation(nearMs, 2 * MS_PER_HOUR, deltaTSeconds);
  const g = shadowGeometry(gMs, deltaTSeconds);
  const contactsMs: Partial<Record<ContactName, number>> = {};
  const names: ContactName[] = ["P1", "U1", "U2", "U3", "U4", "P4"];
  for (const n of names) {
    const dir = n === "P1" || n === "U1" || n === "U2" ? -1 : 1;
    const t = crossing(gMs, dir, LIMITS[n], deltaTSeconds);
    if (t !== null) contactsMs[n] = t;
  }
  return { greatestMs: gMs, axisDistanceDeg: g.separationDeg, umbralMagnitude: g.umbralMagnitude, penumbralMagnitude: g.penumbralMagnitude, contactsMs };
}

/** The same, for a catalogue entry (uses its own delta T). */
export const computeCatalogued = (e: LunarEclipse): ComputedEclipse => computeEclipse(Date.parse(e.greatestUtc), e.deltaTSeconds);

/* ------------------------------------------------------------------ one observer, one instant */

export interface ObserverEclipseView {
  /** Where the Moon is for this observer (parallax applied, refraction not): degrees above the horizon (negative below), azimuth from north. */
  moonAltDeg: number;
  moonAzDeg: number;
  sunAltDeg: number;
  /** Clockwise tilt of the lunar north pole from the observer's up, degrees (the Moon demo's rule). */
  moonRollDeg: number;
  /** The Moon is above the horizon for this observer. */
  moonUp: boolean;
  /** Whether this observer is on the night side at all: the Sun is below the horizon. */
  night: boolean;
}

/** What one observer sees of the Moon at one instant. The same instant for every observer; only the Moon's altitude, direction and tilt differ. */
export function observerEclipseView(obs: LatLon, tMs: number): ObserverEclipseView {
  const v = moonView(obs, tMs);
  const sunAlt = sunAltAz(obs, tMs).altDeg;
  return { moonAltDeg: v.altDeg, moonAzDeg: v.azDeg, sunAltDeg: sunAlt, moonRollDeg: v.rollDeg, moonUp: v.altDeg > 0, night: sunAlt < 0 };
}

