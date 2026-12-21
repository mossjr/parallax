// The disc scale: ONE shared, stated assumption for every module that draws the flat disc (ARCHITECTURE 6.10, D56 to D59).
// No flat-model source publishes the disc's scale, so the app takes it as a choice: the "match latitude", the latitude at which the disc's
// east-west distances equal the globe's. k = sin(c0) / c0 with c0 = 90 deg - latitude (radians). A point at colatitude c is at disc radius k * c
// (scene units; 1 unit = EARTH_RADIUS_KM). Pole: k = 1, today's map. Equator: k = 2/pi. The scale applies to the MAP only; every height and size
// the model states in km (sun 4,828 km up and 51.5 km across, Moon, dome apex) stays in km. Pure: no three, no DOM.
import type { FlatParams, LatLon, SurfaceFrame, Vec3 } from "../contracts/core";
import { DEG, EARTH_RADIUS_KM, RAD, clamp } from "./geo";

const R = EARTH_RADIUS_KM;

/** The Equator: k = 2/pi, the disc whose equator ring is the globe's 40,030 km. The default of the shared setting (Kyle's choice, D58). Not the same as "k unset" in the core: a FlatParams with no matchLatDeg is k = 1 bit for bit (the golden tests), and the app always sets the field. */
export const DISC_MATCH_LAT_DEFAULT_DEG = 0 as const;
export const EQUATOR_MATCH_LAT_DEG = 0 as const;
/** Domain of the maths: the pole (k = 1, the ring is a point) down to 75 S (ARCHITECTURE D24; k = 0.0899). Past that sin(c0)/c0 heads to 0. */
export const MATCH_LAT_MAX_DEG = 90 as const;
export const MATCH_LAT_MIN_DEG = -75 as const;

/** k = sin(c0) / c0, c0 = (90 - matchLat) in radians. 1 at the pole, 2/pi at the equator, 0.1910 at 60 S, 0.0899 at 75 S. Exactly 1 at the pole. */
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

/** Disc radius, km: k * pi * R (the rim is colatitude 180 degrees). 20,015 km at k = 1, 12,742 km at the equator scale. */
export const discRadiusKm = (k: number): number => k * Math.PI * R;
/** Circumference of the matching circle, km: 2 * pi * R * cos(matchLat). The same number on both models by construction (6.4.1). */
export const ringCircumferenceKm = (matchLatDeg: number): number => 2 * Math.PI * R * Math.cos(clamp(matchLatDeg, -90, 90) * DEG);
/** Radius of the red ring on the disc, km: k * R * c0 (equals R * cos(matchLat)). */
export const ringRadiusOnDiscKm = (matchLatDeg: number): number => matchScale(matchLatDeg) * R * (90 - clamp(matchLatDeg, -90, 90)) * DEG;
/** Circumference of the equator drawn on the disc, km: 2 * pi * k * R * (pi / 2). 62,875 km at k = 1 (the globe's is 40,030 km). */
export const equatorRingOnDiscKm = (k: number): number => 2 * Math.PI * k * R * (Math.PI / 2);

/** Whether a match latitude is the shared default (the Equator): the control shows "changed" and the model pill a tag only when it is not. */
export const isDefaultMatchLat = (deg: number): boolean => Math.abs(deg - DISC_MATCH_LAT_DEFAULT_DEG) < 1e-9;

/** Clamp to the allowed range; anything that is not a finite number is the default (the pole). */
export const clampMatchLat = (deg: unknown): number =>
  typeof deg === "number" && Number.isFinite(deg) ? clamp(deg, MATCH_LAT_MIN_DEG, MATCH_LAT_MAX_DEG) : DISC_MATCH_LAT_DEFAULT_DEG;

/** The one-click presets, in display order. */
export const DISC_SCALE_PRESETS: readonly { id: string; label: string; matchLatDeg: number }[] = Object.freeze([
  { id: "pole", label: "North Pole", matchLatDeg: 90 },
  { id: "n45", label: "45\u00b0 N", matchLatDeg: 45 },
  { id: "equator", label: "Equator", matchLatDeg: 0 },
  { id: "s45", label: "45\u00b0 S", matchLatDeg: -45 },
]);

/**
 * The scale a flat-model function uses. `discK` is set only by the engine while the disc eases to a new scale (so the sky and the
 * ground move together); otherwise it is derived from `matchLatDeg`. Both missing (every existing caller) = k = 1, bit for bit.
 */
export function flatK(p: Pick<FlatParams, "matchLatDeg" | "discK">): number {
  if (p.discK !== undefined && Number.isFinite(p.discK) && p.discK > 0) return p.discK;
  // not set, or not a number: k = 1 exactly (the golden tests). The app always sets the field, to the shared default (the Equator) or the visitor's choice.
  return typeof p.matchLatDeg !== "number" || !Number.isFinite(p.matchLatDeg) ? 1 : matchScale(clampMatchLat(p.matchLatDeg));
}

/** geo.discPoint at scale k: the disc point under (lat, lon), scene units (x and z; y = 0). k = 1 is discPoint exactly. */
export function discPointK(latDeg: number, lonDeg: number, k: number): Vec3 {
  const c = (90 - latDeg) * DEG * k;
  const l = lonDeg * DEG;
  return [c * Math.sin(l), 0, c * Math.cos(l)];
}

/** geo.surfaceFrame(lat, lon, 1) at scale k: the origin is scaled, the directions are not (the scaling is radial). */
export function surfaceFrameK(latDeg: number, lonDeg: number, k: number): SurfaceFrame {
  const c = (90 - latDeg) * DEG;
  const l = lonDeg * DEG;
  return {
    origin: [c * k * Math.sin(l), 0, c * k * Math.cos(l)],
    east: [Math.cos(l), 0, -Math.sin(l)],
    north: [-Math.sin(l), 0, -Math.cos(l)],
    up: [0, 1, 0],
  };
}

/** Disc radius (scene units) of a point at colatitude c (radians) at scale k. The one place "km on the map" becomes scene units: km / EARTH_RADIUS_KM. */
export const discRadiusScene = (colatRad: number, k: number): number => colatRad * k;

/**
 * Lit circle radius in scene units. `lightRadiusKm` is stated on the k = 1 map (14,153 km = sqrt(2) * (pi / 2) * R, the 12 h equator day, D3);
 * on a disc of scale k the same geometry gives k times that, so the radius is rescaled (D57).
 */
export const lightRadiusScene = (p: Pick<FlatParams, "lightRadiusKm" | "matchLatDeg" | "discK">): number => (p.lightRadiusKm * flatK(p)) / R;

/** The star dome's height (scene units) at disc radius rho: apex * sqrt(1 - (rho / rim)^2), the rim being k * pi. */
export function domeHeightScene(rho: number, p: Pick<FlatParams, "starApexHeightKm" | "starSurface" | "matchLatDeg" | "discK">): number {
  const apex = p.starApexHeightKm / R;
  if (p.starSurface === "plane") return apex;
  return apex * Math.sqrt(Math.max(0, 1 - (rho / (Math.PI * flatK(p))) ** 2));
}

/** Everything the control prints (Aditya's readouts), for one match latitude and, optionally, one place. */
export interface DiscScaleReadout {
  matchLatDeg: number;
  k: number;
  discRadiusKm: number;
  equatorRingKm: number;
  globeEquatorKm: number;
  /** East-west length on the disc over the globe's at the place's latitude: k * c / sin(c). 1 at the matching latitude, k at the pole... */
  eastWestFactorAt: number | null;
  /** North-south length on the disc over the globe's: k. */
  northSouthFactor: number;
  litCircleKm: number;
}
export function discScaleReadout(matchLatDeg: number, place?: LatLon | null, lightRadiusKm = 14153): DiscScaleReadout {
  const lat = clampMatchLat(matchLatDeg);
  const k = matchScale(lat);
  let ew: number | null = null;
  if (place) {
    const c = (90 - clamp(place.lat, -90, 90)) * DEG;
    ew = c < 1e-9 ? k : (k * c) / Math.sin(c); // the limit of k c / sin c as c -> 0 is k
  }
  return {
    matchLatDeg: lat,
    k,
    discRadiusKm: discRadiusKm(k),
    equatorRingKm: equatorRingOnDiscKm(k),
    globeEquatorKm: 2 * Math.PI * R,
    eastWestFactorAt: ew,
    northSouthFactor: k,
    litCircleKm: lightRadiusKm * k,
  };
}
