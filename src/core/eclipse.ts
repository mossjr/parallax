// Demo 6, "The lunar eclipse": the Earth's shadow as two cones, where the Moon is in it, the contacts, and how the shadow lies on the Moon's disc as one observer sees it
// (ARCHITECTURE 6.8.1). Pure TS, no DOM, no three.js. Km and degrees; times are epoch milliseconds in UT.
//
// Geocentric equatorial frame of date, the same axes as `moonEquatorial` and `sunEquatorial`:
//   s^ = the unit vector from the Sun through the Earth (minus the Sun's direction): the shadow axis.
//   M  = the Moon's vector; a = M . s^ (how far behind the Earth the Moon is, about 370,000 km); rho = |M - a s^| (how far it is from the axis).
//   sin(alpha_u) = (Rs - Re) / D,  sin(alpha_p) = (Rs + Re) / D,   r_u = k Re - a tan alpha_u,  r_p = k Re + a tan alpha_p,   k = 1 + enlargement (Danjon: the Earth's radius is enlarged by the thickness of its air layer, so k multiplies Re only).
// Rs = 695,700 km (IAU nominal solar radius), Re = 6,378.137 km (WGS 84), Rm = 1,737.4 km, D the Earth-Sun distance from `sunEquatorial`.
// Contacts are the roots of rho = r_p + Rm (P1, P4), r_u + Rm (U1, U4), r_u - Rm (U2, U3); greatest eclipse is the minimum of rho.
// The enlargement is for the Earth's atmosphere. NASA's published times use Danjon's rule (1% on the Earth's radius; https://eclipse.gsfc.nasa.gov/LEcat5/shadow.html), so 1% is the default.
// `lunar-eclipse.ts` implements NASA's own angular form of the same rule (Rp = 1.01 Pm + Ss + Ps); eclipse.test.ts checks the two agree.
import type { LatLon } from "../contracts/core";
import type { ContactName, LunarEclipse } from "./eclipses";
import { sunEquatorial } from "./astro";
import { DEG, RAD } from "./geo";
import { moonEquatorial, moonSightAxes } from "./moon";
import { MS_PER_HOUR } from "./time";

export const SUN_RADIUS_KM = 695_700;
export const EARTH_RADIUS_KM = 6378.137;
export const MOON_RADIUS_KM = 1737.4;
export const KM_PER_AU = 149_597_870.7;
/** The default enlargement of the shadow: NASA's stated rule (Danjon, 1%). 0 is the bare geometric shadow, 0.02 the older Chauvenet convention. */
export const DEFAULT_ENLARGEMENT = 0.01;
export const ENLARGEMENT_RANGE = Object.freeze({ min: 0, max: 0.02, default: DEFAULT_ENLARGEMENT });

type V3 = readonly [number, number, number];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const eq = (raDeg: number, decDeg: number): V3 => [Math.cos(decDeg * DEG) * Math.cos(raDeg * DEG), Math.cos(decDeg * DEG) * Math.sin(raDeg * DEG), Math.sin(decDeg * DEG)];

export interface ShadowParams {
  /** Fraction added to the shadow's size for the Earth's atmosphere, 0 to 0.02. Default 0.01. */
  enlargement?: number;
  /** TT minus UT, seconds, for the instant (a catalogued eclipse prints its own: 75 s in 2025). The Moon module assumes 69.2 s and the Sun module none; this moves both to the given value. Default: leave them as they are. */
  deltaTSeconds?: number;
}
const MOON_MODULE_DELTA_T_S = 69.2;

export type EclipseStage = "none" | "penumbral" | "partial" | "total";

export interface ShadowState {
  epochMs: number;
  /** The shadow axis, unit vector from the Sun through the Earth. */
  axis: V3;
  /** The Moon's vector, km. */
  moonKm: V3;
  /** Axial distance a and offset rho, km. */
  axialKm: number;
  offsetKm: number;
  umbraRadiusKm: number;
  penumbraRadiusKm: number;
  sunDistanceKm: number;
  umbralMagnitude: number;
  penumbralMagnitude: number;
  stage: EclipseStage;
  /** Radius of the umbra in Moon radii, as the Moon's disc sees it: 1.36 at the default for 2025-09-07 (the umbra is 2.73 Moon diameters across). */
  umbraRadiusMoonRadii: number;
  penumbraRadiusMoonRadii: number;
}

/** The shadow and the Moon's place in it at one instant. */
export function shadowAt(epochMs: number, params: ShadowParams = {}): ShadowState {
  const k = 1 + (params.enlargement ?? DEFAULT_ENLARGEMENT);
  const dT = params.deltaTSeconds;
  const sun = sunEquatorial(dT === undefined ? epochMs : epochMs + dT * 1000);
  const moon = moonEquatorial(dT === undefined ? epochMs : epochMs + (dT - MOON_MODULE_DELTA_T_S) * 1000);
  const D = sun.distanceAu * KM_PER_AU;
  const s = eq(sun.raDeg, sun.decDeg);
  const axis: V3 = [-s[0], -s[1], -s[2]];
  const M = mul(eq(moon.raDeg, moon.decDeg), moon.distanceKm);
  const a = dot(M, axis);
  const rho = Math.hypot(...sub(M, mul(axis, a)));
  const sinU = (SUN_RADIUS_KM - EARTH_RADIUS_KM) / D;
  const sinP = (SUN_RADIUS_KM + EARTH_RADIUS_KM) / D;
  const tanU = sinU / Math.sqrt(1 - sinU * sinU);
  const tanP = sinP / Math.sqrt(1 - sinP * sinP);
  const ru = k * EARTH_RADIUS_KM - a * tanU; // Danjon: the enlargement is on the Earth's radius (its air layer), not on the cone
  const rp = k * EARTH_RADIUS_KM + a * tanP;
  const um = (ru + MOON_RADIUS_KM - rho) / (2 * MOON_RADIUS_KM);
  const pm = (rp + MOON_RADIUS_KM - rho) / (2 * MOON_RADIUS_KM);
  const stage: EclipseStage = rho >= rp + MOON_RADIUS_KM ? "none" : rho >= ru + MOON_RADIUS_KM ? "penumbral" : rho >= ru - MOON_RADIUS_KM ? "partial" : "total";
  return {
    epochMs, axis, moonKm: M, axialKm: a, offsetKm: rho, umbraRadiusKm: ru, penumbraRadiusKm: rp, sunDistanceKm: D,
    umbralMagnitude: um, penumbralMagnitude: pm, stage, umbraRadiusMoonRadii: ru / MOON_RADIUS_KM, penumbraRadiusMoonRadii: rp / MOON_RADIUS_KM,
  };
}

/** The umbra's width in Moon diameters (the cited "about 2.7"): radius over the Moon's radius. */
export const umbraWidthInMoonDiameters = (s: ShadowState): number => s.umbraRadiusMoonRadii;

/* ------------------------------------------------------------------ contacts */

export interface ComputedContacts {
  greatestMs: number;
  offsetKm: number;
  umbralMagnitude: number;
  penumbralMagnitude: number;
  contactsMs: Partial<Record<ContactName, number>>;
}

type Limit = (s: ShadowState) => number; // rho minus the contact condition: negative inside it
const LIMITS: Record<ContactName, Limit> = {
  P1: (s) => s.offsetKm - (s.penumbraRadiusKm + MOON_RADIUS_KM),
  P4: (s) => s.offsetKm - (s.penumbraRadiusKm + MOON_RADIUS_KM),
  U1: (s) => s.offsetKm - (s.umbraRadiusKm + MOON_RADIUS_KM),
  U4: (s) => s.offsetKm - (s.umbraRadiusKm + MOON_RADIUS_KM),
  U2: (s) => s.offsetKm - (s.umbraRadiusKm - MOON_RADIUS_KM),
  U3: (s) => s.offsetKm - (s.umbraRadiusKm - MOON_RADIUS_KM),
};

function greatest(centreMs: number, halfWindowMs: number, p: ShadowParams): number {
  const phi = (Math.sqrt(5) - 1) / 2;
  let a = centreMs - halfWindowMs;
  let b = centreMs + halfWindowMs;
  let c = b - phi * (b - a);
  let d = a + phi * (b - a);
  let fc = shadowAt(c, p).offsetKm;
  let fd = shadowAt(d, p).offsetKm;
  for (let i = 0; i < 70 && b - a > 50; i++) {
    if (fc < fd) {
      b = d; d = c; fd = fc; c = b - phi * (b - a); fc = shadowAt(c, p).offsetKm;
    } else {
      a = c; c = d; fc = fd; d = a + phi * (b - a); fd = shadowAt(d, p).offsetKm;
    }
  }
  return (a + b) / 2;
}

function crossing(fromMs: number, dir: 1 | -1, limit: Limit, p: ShadowParams): number | null {
  if (limit(shadowAt(fromMs, p)) > 0) return null;
  let inside = fromMs;
  for (let i = 1; i <= 300; i++) {
    const t = fromMs + dir * i * 60_000;
    if (limit(shadowAt(t, p)) > 0) {
      let lo = inside;
      let hi = t;
      for (let j = 0; j < 40 && Math.abs(hi - lo) > 100; j++) {
        const mid = (lo + hi) / 2;
        if (limit(shadowAt(mid, p)) > 0) hi = mid;
        else lo = mid;
      }
      return (lo + hi) / 2;
    }
    inside = t;
  }
  return null;
}

/**
 * Greatest eclipse and every contact that exists, from the ephemeris. `approxMs` is any instant within about two hours of greatest eclipse.
 * A contact the Moon never reaches (U2 and U3 of a partial eclipse) is absent, not made up.
 */
export function contacts(approxMs: number, params: ShadowParams = {}): ComputedContacts {
  const g = greatest(approxMs, 2 * MS_PER_HOUR, params);
  const gs = shadowAt(g, params);
  const contactsMs: Partial<Record<ContactName, number>> = {};
  for (const n of ["P1", "U1", "U2", "U3", "U4", "P4"] as ContactName[]) {
    const dir = n === "P1" || n === "U1" || n === "U2" ? -1 : 1;
    const t = crossing(g, dir, LIMITS[n], params);
    if (t !== null) contactsMs[n] = t;
  }
  return { greatestMs: g, offsetKm: gs.offsetKm, umbralMagnitude: gs.umbralMagnitude, penumbralMagnitude: gs.penumbralMagnitude, contactsMs };
}

export const contactsFor = (e: LunarEclipse, params: ShadowParams = {}): ComputedContacts => contacts(Date.parse(e.greatestUtc), { deltaTSeconds: e.deltaTSeconds, ...params });

/** The same eclipse at the three enlargements the Methods page prints (0%, 1%, 2%), for the table that shows how much the published times depend on the convention. */
export function contactsAtEnlargements(e: LunarEclipse, values: readonly number[] = [0, 0.01, 0.02]): { enlargement: number; contacts: ComputedContacts }[] {
  return values.map((enlargement) => ({ enlargement, contacts: contactsFor(e, { enlargement }) }));
}

/* ------------------------------------------------------------------ the shadow on the Moon's disc */

export interface ShadowOnMoon {
  /** Centre of the shadow in the Moon's sight frame (the one `moonView` uses), in Moon radii: x to the right, y up. Zero would be a shadow centred on the Moon. */
  centre: { x: number; y: number };
  /** Distance of the shadow's centre from the Moon's centre, Moon radii. */
  centreDistance: number;
  umbraRadius: number;
  penumbraRadius: number;
  /** Clockwise tilt of lunar north from the observer's up, degrees (`moonView.rollDeg`), so the Moon's face and the shadow rotate together. */
  stage: EclipseStage;
}

/**
 * Where the Earth's shadow falls on the Moon's disc for one observer (ARCHITECTURE 6.8.1): the shadow axis meets the Moon's distance at a s^; the vector from the Moon's centre to
 * that point, projected on the observer's sight frame (right, up), over the Moon's radius. The axis is within about a degree of the line to the Moon, so the cross-section is a circle on
 * the disc to a part in 10^4. The same shadow for everyone, rotated by each observer's frame.
 */
export function shadowOnMoon(obs: LatLon, epochMs: number, params: ShadowParams = {}): ShadowOnMoon {
  const s = shadowAt(epochMs, params);
  const f = moonSightAxes(obs, epochMs);
  const v = sub(mul(s.axis, s.axialKm), s.moonKm); // from the Moon's centre to the axis, in the plane of the Moon
  return {
    centre: { x: dot(v, f.right) / MOON_RADIUS_KM, y: dot(v, f.up) / MOON_RADIUS_KM },
    centreDistance: Math.hypot(dot(v, f.right), dot(v, f.up)) / MOON_RADIUS_KM,
    umbraRadius: s.umbraRadiusMoonRadii,
    penumbraRadius: s.penumbraRadiusMoonRadii,
    stage: s.stage,
  };
}

/** Fraction of the Moon's disc covered by the umbra, 0 to 1 (area of two overlapping circles: the umbra of radius R and the Moon of radius 1, centres d apart, in Moon radii). */
export function umbralCoverage(centreDistance: number, umbraRadius: number): number {
  const d = centreDistance;
  const R = umbraRadius;
  if (d >= R + 1) return 0;
  if (d <= R - 1) return 1;
  const a1 = Math.acos(Math.max(-1, Math.min(1, (d * d + 1 - R * R) / (2 * d))));
  const a2 = Math.acos(Math.max(-1, Math.min(1, (d * d + R * R - 1) / (2 * d * R))));
  const area = a1 + R * R * a2 - 0.5 * Math.sqrt(Math.max(0, (-d + 1 + R) * (d + 1 - R) * (d - 1 + R) * (d + 1 + R)));
  return Math.max(0, Math.min(1, area / Math.PI));
}
void RAD;
