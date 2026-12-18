// Demo 7: the Mariana Trench cross-section. One cited bathymetric profile (GEBCO_2020 Grid, a north-south line along 142.592 E through the Challenger Deep),
// read from public/data/trench-gebco2020.json, plus the maths the stage and the card need: the profile in km from the Deep, the depth at a distance, the mean wall slopes.
// Pure (no DOM). The deepest point itself is NOAA's 10,935 m (the 2020 dives); the grid's lowest sample is 10,927 m (a cell is about 450 m wide), and the Methods page lists that disagreement.
import { EARTH_RADIUS_KM } from "./geo";

/** The depth of the Deep the marker uses: NOAA's, from the 2020 submersible dives (claim scale.trench.record). */
export const TRENCH_CITED_DEPTH_M = 10_935;
/** Its stated uncertainty at 95%, metres. */
export const TRENCH_CITED_PM_M = 6;
/** The profile's distance from the Deep is measured in km along the meridian on the sphere the whole demo uses. */
export const KM_PER_DEG_LAT = (EARTH_RADIUS_KM * Math.PI) / 180;

export interface TrenchPoint {
  latDeg: number;
  /** Elevation, metres, negative below sea level (as the grid gives it). */
  elevationM: number;
}
export interface TrenchProfile {
  longitudeDeg: number;
  deepLatitudeDeg: number;
  points: readonly TrenchPoint[];
}

/** Reads public/data/trench-gebco2020.json. Throws on anything that is not a profile (an unsorted or non-numeric point, fewer than two points, a missing source). */
export function parseTrenchProfile(raw: unknown): TrenchProfile {
  const o = raw as { points?: unknown; longitudeDeg?: unknown; deepLatitudeDeg?: unknown; sourceIds?: unknown } | null;
  if (!o || !Array.isArray(o.points) || o.points.length < 2) throw new Error("trench profile: no points");
  if (typeof o.longitudeDeg !== "number" || typeof o.deepLatitudeDeg !== "number") throw new Error("trench profile: no longitude or latitude of the Deep");
  if (!Array.isArray(o.sourceIds) || o.sourceIds.length === 0) throw new Error("trench profile: no source");
  const points: TrenchPoint[] = o.points.map((p, i) => {
    if (!Array.isArray(p) || p.length !== 2 || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) throw new Error(`trench profile: point ${i} is not [latitude, elevation]`);
    return { latDeg: p[0] as number, elevationM: p[1] as number };
  });
  for (let i = 1; i < points.length; i++) if (!(points[i]!.latDeg > points[i - 1]!.latDeg)) throw new Error(`trench profile: latitudes are not increasing at point ${i}`);
  return { longitudeDeg: o.longitudeDeg, deepLatitudeDeg: o.deepLatitudeDeg, points };
}

/** The profile as [km north of the Deep, depth below sea level in metres], south first (so the south side draws on the left). */
export function trenchKmDepth(p: TrenchProfile): [number, number][] {
  return p.points.map((q) => [(q.latDeg - p.deepLatitudeDeg) * KM_PER_DEG_LAT, -q.elevationM]);
}

/** Depth in metres at a distance (km, north positive) from the Deep, linear between the samples; null beyond the profile's ends. */
export function trenchDepthAtKm(p: TrenchProfile, km: number): number | null {
  const pts = trenchKmDepth(p);
  if (!Number.isFinite(km) || km < pts[0]![0] || km > pts[pts.length - 1]![0]) return null;
  for (let i = 1; i < pts.length; i++) {
    const [x0, d0] = pts[i - 1]!;
    const [x1, d1] = pts[i]!;
    if (km <= x1) return d0 + ((d1 - d0) * (km - x0)) / (x1 - x0);
  }
  return null;
}

/** The lowest sample (greatest depth) in the profile: [km, depth m]. */
export const trenchDeepestSample = (p: TrenchProfile): [number, number] => trenchKmDepth(p).reduce((a, b) => (b[1] > a[1] ? b : a));

/**
 * The mean slope of each wall in degrees, from the Deep (depth at 0 km) to `km` away, south then north, at true distance (no compression): atan((deep - depth at km) / km).
 * Computed from the profile, not cited.
 */
export function trenchWallSlopesDeg(p: TrenchProfile, km = 44.5): [number, number] {
  const deep = trenchDepthAtKm(p, 0)!;
  const slope = (sign: number): number => Math.atan2(deep - trenchDepthAtKm(p, sign * km)!, km * 1000) * (180 / Math.PI);
  return [slope(-1), slope(1)];
}
