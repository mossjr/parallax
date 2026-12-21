// "Disc scale": ONE shared, adjustable assumption for every module that draws the flat disc (Star trails, Sunrise & sunset, Moon face, Flights, Lunar eclipse, the title screen).
// No flat source publishes the disc's scale, so it is a stated assumption, set by the "Match latitude": the latitude where the disc's east-west distances equal the globe's.
// k = sin(c0) / c0, c0 = 90 degrees - matchLat (in radians): this is Flights' matchScale (flights.ts), one function for every module. North-south distances on the disc are k times the true ones.
// The default is 90 (the North Pole, k = 1): the map every module has always used, so nothing changes until the user moves the control.
// What scales: only the map (where a place, the point under the Sun, Moon or a star, sits on the disc). What does NOT: heights and sizes, which stay in km as the model states them
// (the Sun's height and diameter, the Moon's, the dome's apex). The lit circle's radius is a policy in one place (litRadiusKm below).
// Pure (no three, no DOM). Scene units: one unit = one Earth radius.
import type { FlatParams, LatLon, Vec3 } from "../contracts/core";
import { MATCH_LAT_MAX_DEG, MATCH_LAT_MIN_DEG, matchScale } from "./flights";
import { DEG, EARTH_RADIUS_KM, RAD, clamp } from "./geo";

const R = EARTH_RADIUS_KM;

/** The default: the North Pole, k = 1. */
export const DISC_MATCH_LAT_DEFAULT_DEG = 90 as const;
/** The range of the control: 90 N (k = 1) down to 75 S (k = 0.0899, the disc is 1,800 km across); the same domain as Flights' maths. */
export const DISC_MATCH_LAT_MIN_DEG = MATCH_LAT_MIN_DEG;
export const DISC_MATCH_LAT_MAX_DEG = MATCH_LAT_MAX_DEG;

/** A value from outside (storage, a URL, a slider) made safe: a finite number inside the range, else the default. */
export const clampDiscMatchLat = (latDeg: unknown): number =>
  typeof latDeg === "number" && Number.isFinite(latDeg) ? clamp(latDeg, DISC_MATCH_LAT_MIN_DEG, DISC_MATCH_LAT_MAX_DEG) : DISC_MATCH_LAT_DEFAULT_DEG;

/** k for a match latitude: 1 at the pole, 2/pi at the equator, 0.6366 at 0, 0.0899 at 75 S. */
export const discScaleK = (matchLatDeg: number): number => matchScale(clampDiscMatchLat(matchLatDeg));

/** The match latitude a set of flat parameters carries (90 if it has none). */
export const matchLatOf = (p: Pick<FlatParams, "matchLatDeg"> | undefined | null): number => clampDiscMatchLat(p?.matchLatDeg);

/** k for a set of flat parameters. Every flat function reads the disc scale through this one function. */
export const discKOf = (p: Pick<FlatParams, "matchLatDeg"> | undefined | null): number => discScaleK(matchLatOf(p));

export interface DiscScalePreset {
  id: "north-pole" | "north-45" | "equator" | "south-45";
  label: string;
  matchLatDeg: number;
}
/** The presets, in the order the control shows them. */
export const DISC_SCALE_PRESETS: readonly DiscScalePreset[] = Object.freeze([
  { id: "north-pole", label: "North Pole", matchLatDeg: 90 },
  { id: "north-45", label: "45° N", matchLatDeg: 45 },
  { id: "equator", label: "Equator", matchLatDeg: 0 },
  { id: "south-45", label: "45° S", matchLatDeg: -45 },
]);

/** Where a place sits on the disc at scale k, scene units, y = 0: radius k * colatitude, the same direction as the unscaled map (flights.surfacePointK at t = 1). */
export function discPointK(latDeg: number, lonDeg: number, k: number): Vec3 {
  const rho = k * (90 - latDeg) * DEG;
  const l = lonDeg * DEG;
  return [rho * Math.sin(l), 0, rho * Math.cos(l)];
}
export const discPointOf = (latDeg: number, lonDeg: number, p: Pick<FlatParams, "matchLatDeg"> | undefined | null): Vec3 => discPointK(latDeg, lonDeg, discKOf(p));
/** Radius of the whole disc (colatitude 180 degrees), scene units. The rim of the dome. */
export const discRimK = (k: number): number => k * Math.PI;

/** km on the disc per km of true distance, going north-south: k, everywhere. */
export const northSouthFactor = (k: number): number => k;
/**
 * km on the disc per km of true distance, going east-west at latitude `latDeg`: k * c / sin(c), c = colatitude. 1 at the match latitude (that is its definition),
 * k at the pole itself, larger toward the south (where the parallels are long circles on the disc), infinite at the south pole (a point on the globe, the rim on the disc).
 */
export function eastWestFactor(latDeg: number, k: number): number {
  const c = (90 - clamp(latDeg, -90, 90)) * DEG;
  if (c < 1e-9) return k;
  const s = Math.sin(c);
  return s < 1e-12 ? Infinity : (k * c) / s;
}

/** The readouts under the control. All km, on the sphere the whole app uses (R = 6,371.0088 km). */
export interface DiscScaleReadout {
  matchLatDeg: number;
  k: number;
  /** Centre to rim, km: k * pi * R. 20,015 km at k = 1. */
  discRadiusKm: number;
  /** Radius and circumference of the disc's equator ring, km. 10,007 and 62,875 at k = 1, against 40,030 round the globe's equator. */
  equatorRingRadiusKm: number;
  equatorRingKm: number;
  /** The globe's equator, km, for the comparison. */
  globeEquatorKm: number;
  /** The ring that is the same length on both models, km: 2 pi R cos(matchLat). */
  matchRingKm: number;
  /** North-south distances on the disc are this times the true ones (= k). */
  northSouthFactor: number;
}
export function discScaleReadout(matchLatDeg: number): DiscScaleReadout {
  const lat = clampDiscMatchLat(matchLatDeg);
  const k = discScaleK(lat);
  return {
    matchLatDeg: lat,
    k,
    discRadiusKm: k * Math.PI * R,
    equatorRingRadiusKm: k * (Math.PI / 2) * R,
    equatorRingKm: 2 * Math.PI * k * (Math.PI / 2) * R,
    globeEquatorKm: 2 * Math.PI * R,
    matchRingKm: 2 * Math.PI * R * Math.cos(lat * DEG),
    northSouthFactor: k,
  };
}
/** "east-west x1.57 at your place": the readout for one place. */
export const eastWestAt = (place: LatLon, matchLatDeg: number): number => eastWestFactor(place.lat, discScaleK(matchLatDeg));

/**
 * The lit circle's radius on the disc, km, for a set of flat parameters. The default 14,153 km is derived for k = 1 (sqrt(2) * (pi / 2) * R: the radius that gives an equatorial place a
 * 12-hour day at the equinox). POLICY, one switch (ARCHITECTURE 6.10, DECISIONS):
 *   "km"    keep the stated km figure at every k (heights and sizes stay in km, the map alone scales);
 *   "scale" the figure is the k = 1 figure and the circle follows the map: radius * k, so the same 12-hour equator day holds at every k.
 */
export type LitRadiusPolicy = "km" | "scale";
export const LIT_RADIUS_POLICY: LitRadiusPolicy = "km";
export function litRadiusKm(p: Pick<FlatParams, "lightRadiusKm" | "matchLatDeg">, policy: LitRadiusPolicy = LIT_RADIUS_POLICY): number {
  return policy === "scale" ? p.lightRadiusKm * discKOf(p) : p.lightRadiusKm;
}

/** Degrees, for tests and the control: the colatitude of a disc radius at scale k (the inverse of k * colatitude). */
export const colatitudeOfDiscRadiusDeg = (rhoUnits: number, k: number): number => (k > 0 ? (rhoUnits / k) * RAD : NaN);
