// The flat-disc model, computed from its own stated geometry and nothing else (ARCHITECTURE.md 4.5).
//  - The surface is the azimuthal equidistant map in scene units (geo.ts: disc radius PI, +Y up out of the disc, north pole at the centre).
//  - The sun has a physical size and a height above the plane. It sits above the point where the standard sun model has it overhead
//    (same declination -> same radius from the centre; same hour angle -> same direction), so both models agree about WHEN things happen.
//  - Daylight is a lit circle on the ground, radius `lightRadiusKm`, around the point under the sun.
//  - A star is above the point where it is overhead (latitude dec, longitude RA - GMST), at the star surface's height there.
// Each function reports the straight-line elevation, direction and distance a viewer on the disc would get. Nothing here says the
// model is right or wrong; the app shows these numbers next to the globe's and next to real photographs.
import type { FlatParams, FlatSunView, FlatView, LatLon, Vec3 } from "../contracts/core";
import { sunFull, precessFromJ2000 } from "./astro";
import { FLAT_BODY_DIAMETER_KM, FLAT_BODY_HEIGHT_KM } from "./flat-figures";
import { domeHeightScene, flatK } from "./disc-scale";
import { flatGround, type FlatGround } from "./flat-ground";
import { EARTH_RADIUS_KM, RAD, norm180, norm360 } from "./geo";
import { gmstDeg, MS_PER_HOUR } from "./time";

const R = EARTH_RADIUS_KM;

/** The lit circle's radius on the disc, km: the stated figure (14,153 km, derived on the k = 1 map) times k (D57), so the same 12-hour equator day holds at every scale. */
const litRadiusKm = (p: FlatParams): number => p.lightRadiusKm * flatK(p);

export const DEFAULT_FLAT_PARAMS: Readonly<FlatParams> = Object.freeze({
  // The Flat Earth Wiki's figures: 32 miles across, 3,000 miles up (straight-line estimate). See flat-figures.ts and sources.ts. Was 5,000 km and 52 km until round 3.
  sunHeightKm: FLAT_BODY_HEIGHT_KM,
  sunDiameterKm: FLAT_BODY_DIAMETER_KM,
  // sqrt(2) * (PI / 2) * R: the radius at which an equatorial place has a 12 hour day at the equinox. On the map the sun and the place
  // both circle the centre at (PI / 2) R, a quarter turn (6 h) apart is a straight-line chord of sqrt(2) times that. A smaller circle
  // would shorten the equator's day (10,007 km gives 8 h), so this is the most generous choice for the model. Architecture decision D3.
  lightRadiusKm: 14153,
  starApexHeightKm: 5000,
  starSurface: "dome",
});

export const flatParams = (over: Partial<FlatParams> = {}): FlatParams => ({ ...DEFAULT_FLAT_PARAMS, ...over });

/** Rows for the "Model parameters" section, in display order. */
export function describeFlatParams(p: FlatParams): { key: keyof FlatParams; label: string; value: number | string; unit: string; default: number | string }[] {
  const d = DEFAULT_FLAT_PARAMS;
  return [
    { key: "sunHeightKm", label: "Sun height", value: p.sunHeightKm, unit: "km", default: d.sunHeightKm },
    { key: "sunDiameterKm", label: "Sun diameter", value: p.sunDiameterKm, unit: "km", default: d.sunDiameterKm },
    { key: "lightRadiusKm", label: "Lit circle radius", value: p.lightRadiusKm, unit: "km", default: d.lightRadiusKm },
    { key: "starSurface", label: "Star surface", value: p.starSurface, unit: "", default: d.starSurface },
    { key: "starApexHeightKm", label: p.starSurface === "dome" ? "Dome height" : "Star height", value: p.starApexHeightKm, unit: "km", default: d.starApexHeightKm },
  ];
}

/**
 * Height (scene units) of the star surface above the disc at radial distance rho (scene units): half-ellipsoid dome, or a flat ceiling. The dome's rim is the disc's rim, k * pi
 * (the disc scale, disc-scale.ts); the apex height stays in km as the model states it.
 */
export function flatDomeHeight(rho: number, params: FlatParams): number {
  return domeHeightScene(rho, params);
}

/** Direction and distance (scene units) from an observer on the disc to a point in disc space. */
function lookAt(obs: LatLon, target: Vec3, g: FlatGround): { altDeg: number; azDeg: number; distance: number; ground: number } {
  const f = g.frame(obs.lat, obs.lon); // the chosen map's frame (6.11.9); on the monopole this is surfaceFrameK, the origin scaling with k and the directions not
  const origin = f.origin;
  const dx = g.wrapDx(target[0] - origin[0]); // the rectangle repeats east-west: the nearest copy is the one in view
  const dy = target[1] - origin[1];
  const dz = target[2] - origin[2];
  const e = dx * f.east[0] + dy * f.east[1] + dz * f.east[2];
  const n = dx * f.north[0] + dy * f.north[1] + dz * f.north[2];
  const u = dx * f.up[0] + dy * f.up[1] + dz * f.up[2];
  return { altDeg: Math.atan2(u, Math.hypot(e, n)) * RAD, azDeg: norm360(Math.atan2(e, n) * RAD), distance: Math.hypot(e, n, u), ground: Math.hypot(dx, dz) };
}

// ---------------------------------------------------------------- sun

/** 3D position of the sun in scene units: above discPoint(subsolarPoint), `sunHeightKm` up. */
export function flatSunPosition(epochMs: number, params: FlatParams): Vec3 {
  const s = sunFull(epochMs);
  const g = flatGround(params).point(s.decDeg, norm180(s.raDeg - s.gastDeg));
  return [g[0], params.sunHeightKm / R, g[2]];
}

/** The same view for a sun whose ground point is given explicitly (the golden tables use the equinox sun under 0N 0E). */
export function flatSunViewFor(obs: LatLon, sunGround: LatLon, params: FlatParams): FlatSunView {
  const gr = flatGround(params);
  const g = gr.point(sunGround.lat, sunGround.lon);
  const v = lookAt(obs, [g[0], params.sunHeightKm / R, g[2]], gr);
  const distanceKm = v.distance * R;
  const groundDistanceKm = v.ground * R;
  return {
    altDeg: v.altDeg,
    azDeg: v.azDeg,
    distanceKm,
    angularDiameterDeg: 2 * Math.atan(params.sunDiameterKm / 2 / distanceKm) * RAD,
    groundDistanceKm,
    inLight: groundDistanceKm <= litRadiusKm(params),
  };
}

export function flatSunView(obs: LatLon, epochMs: number, params: FlatParams): FlatSunView {
  const s = sunFull(epochMs);
  return flatSunViewFor(obs, { lat: s.decDeg, lon: norm180(s.raDeg - s.gastDeg) }, params);
}

export interface FlatLightDay {
  /** "normal": the observer enters the lit circle (sunrise) and leaves it (sunset). */
  state: "normal" | "lit-all-window" | "dark-all-window";
  sunrise: number | null;
  sunset: number | null;
}

/** When the lit circle reaches and leaves a place, searched in [windowStartMs, windowStartMs + hours). Compare with sunDay() on the globe. */
export function flatLightDay(obs: LatLon, windowStartMs: number, params: FlatParams, hours = 24): FlatLightDay {
  const t0 = windowStartMs;
  const t1 = t0 + hours * MS_PER_HOUR;
  const step = 5 * 60_000;
  const lit = litRadiusKm(params);
  const margin = (t: number): number => lit - flatSunView(obs, t, params).groundDistanceKm; // >= 0 means lit
  let sunrise: number | null = null;
  let sunset: number | null = null;
  let prevT = t0;
  let prevM = margin(t0);
  let everLit = prevM >= 0;
  let everDark = prevM < 0;
  for (let t = t0 + step; prevT < t1; t += step) {
    const tt = Math.min(t, t1);
    const m = margin(tt);
    if (m >= 0) everLit = true;
    else everDark = true;
    if ((prevM < 0) !== (m < 0)) {
      let lo = prevT;
      let hi = tt;
      const loDark = prevM < 0;
      for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2;
        if ((margin(mid) < 0) === loDark) lo = mid;
        else hi = mid;
      }
      const at = Math.round((lo + hi) / 2);
      if (loDark) sunrise ??= at;
      else sunset ??= at;
    }
    prevT = tt;
    prevM = m;
  }
  return { state: sunrise !== null || sunset !== null ? "normal" : everLit && !everDark ? "lit-all-window" : "dark-all-window", sunrise, sunset };
}

// ---------------------------------------------------------------- stars

/** Where a J2000 catalogue star sits above the disc at an instant (precession applied inside). */
export function flatStarPosition(raDeg: number, decDeg: number, epochMs: number, params: FlatParams): Vec3 {
  const p = precessFromJ2000(raDeg, decDeg, epochMs);
  return flatGround(params).star(p.decDeg, p.raDeg - gmstDeg(epochMs), params); // the sub-point rule on the chosen map (flat-ground.ts)
}

export function flatStarView(raDeg: number, decDeg: number, obs: LatLon, epochMs: number, params: FlatParams): FlatView {
  const v = lookAt(obs, flatStarPosition(raDeg, decDeg, epochMs, params), flatGround(params));
  return { altDeg: v.altDeg, azDeg: v.azDeg, distanceKm: v.distance * R };
}

/**
 * Where the vertical rotation axis (the point above the centre of the disc, at the star surface's apex height) appears from here.
 * In this model every star circles that point, so its elevation and direction are what the trails pivot around.
 */
export function flatAxisView(obs: LatLon, params: FlatParams): FlatView {
  const gr = flatGround(params);
  // monopole and plane: the one centre. Bi-polar: the centre of the observer's own hemisphere (use flatAxes for both). Rectangle: it has no pivot; this is the point over the middle of its north edge, and a caller
  // that draws a pivot asks flatAxes, which is empty there.
  const pivot = gr.ownPivot(obs.lat, params)?.point ?? ([0, params.starApexHeightKm / R, -Math.PI / 2] as Vec3);
  const v = lookAt(obs, pivot, gr);
  return { altDeg: v.altDeg, azDeg: v.azDeg, distanceKm: v.distance * R };
}

/** Every point the stars turn round, as the observer sees it: one on the monopole and the plane, two on the bi-polar map (north first), none on the rectangle (the stars drift along parallels, nothing to pivot on). */
export function flatAxes(obs: LatLon, params: FlatParams): { pole: "north" | "south"; view: FlatView }[] {
  const gr = flatGround(params);
  return gr.pivots(params).map(({ pole, point }) => {
    const v = lookAt(obs, point, gr);
    return { pole, view: { altDeg: v.altDeg, azDeg: v.azDeg, distanceKm: v.distance * R } };
  });
}

/**
 * What a camera records for the sun's apparent size, from the NASA Sun Fact Sheet ("Apparent diameter from Earth": 1919 arcsec at 1 AU,
 * 1952 at the maximum, 1887 at the minimum). The globe model's own value, sunAngularDiameterDeg(), reproduces the same range.
 * https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html  (checked 2026-12-17, page last updated 9 May 2024)
 */
export const OBSERVED_SUN_DIAMETER = Object.freeze({
  meanDeg: 1919 / 3600,
  minDeg: 1887 / 3600,
  maxDeg: 1952 / 3600,
  source: "NASA Sun Fact Sheet (NSSDCA), apparent diameter from Earth",
  url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html",
});

export interface FlatSunSizeRange {
  /** Smallest and largest angular diameter while the observer is inside the lit circle, with when each happened (epoch ms). */
  minDeg: number;
  maxDeg: number;
  minAtMs: number;
  maxAtMs: number;
  /** Lit samples used; the window is sampled every `stepMinutes`. */
  litSamples: number;
}

/**
 * How the flat sun's apparent size changes across a day for one observer (the model's own prediction: it shrinks as the sun recedes
 * and grows as it approaches). Only the lit part of the window counts, because the model has no sun for the observer while dark.
 * Returns null if the observer is never inside the lit circle in the window.
 */
export function flatSunSizeRange(obs: LatLon, windowStartMs: number, params: FlatParams, hours = 24, stepMinutes = 5): FlatSunSizeRange | null {
  const step = stepMinutes * 60_000;
  const end = windowStartMs + hours * MS_PER_HOUR;
  let best: FlatSunSizeRange | null = null;
  for (let t = windowStartMs; t <= end; t += step) {
    const v = flatSunView(obs, t, params);
    if (!v.inLight) continue;
    const d = v.angularDiameterDeg;
    if (!best) best = { minDeg: d, maxDeg: d, minAtMs: t, maxAtMs: t, litSamples: 1 };
    else {
      best.litSamples++;
      if (d < best.minDeg) (best.minDeg = d), (best.minAtMs = t);
      if (d > best.maxDeg) (best.maxDeg = d), (best.maxAtMs = t);
    }
  }
  return best;
}
