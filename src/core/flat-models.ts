// The flat-model registry (ARCHITECTURE 6.11): four flat maps behind one interface, so every module that draws or measures the flat side asks the registry
// instead of assuming the monopole disc. Pure (no three, no DOM). Scene units: 1 unit = EARTH_RADIUS_KM; +Y up; the plane is y = 0; lon 0 faces +Z, 90 E is +X.
//
//   monopole   azimuthal equidistant about the north pole (today's map; toPlane is discPointK exactly, so every golden stays).
//   bipolar    two azimuthal-equidistant discs, one about each pole, each from its pole to the equator, touching at one equator point (90 E). A what-if layout.
//   periodic   equirectangular, east-west periodic ("Pac-Man"), poles as hard top and bottom edges. A what-if rectangle.
//   plane      the monopole's map for the known region with no rim; the plane continues. The known region is a what-if too.
//
// The one number a map takes is its scale `s`, derived from the shared match latitude by `scaleOf` (D62). For the disc maps s is the disc scale k (6.10);
// for the rectangle s is cos(match latitude), the east-west scale (north-south is true).
import type { FlatModelId, FlatParams, LatLon, SurfaceFrame, Vec3 } from "../contracts/core";
import { DISC_MATCH_LAT_DEFAULT_DEG, MATCH_LAT_MAX_DEG, MATCH_LAT_MIN_DEG, matchScale } from "./disc-scale";
import { DEG, RAD, clamp, norm180 } from "./geo";

export const FLAT_MODEL_IDS: readonly FlatModelId[] = Object.freeze(["monopole", "bipolar", "periodic", "plane"]);
export const DEFAULT_FLAT_MODEL: FlatModelId = "monopole";

export const parseFlatModel = (v: unknown): FlatModelId => (typeof v === "string" && (FLAT_MODEL_IDS as readonly string[]).includes(v) ? (v as FlatModelId) : DEFAULT_FLAT_MODEL);

/** A point on the flat map, scene units. `sheet` is 0 everywhere except the bi-polar map's southern disc (1). */
export interface Plane {
  x: number;
  z: number;
  sheet: 0 | 1;
}

/** What the map's edge is, for framing, the rim or ice wall, and picking. All lengths in scene units. */
export type Extent =
  | { kind: "disc"; radius: number }
  | { kind: "two-discs"; radius: number; centres: readonly [number, number] }
  | { kind: "strip"; halfWidth: number; halfDepth: number; wrapX: true }
  | { kind: "open"; radius: number };

/** Where the Earth mesh must be cut (duplicate vertices) so the texture does not smear across a seam. */
export interface MeshCut {
  /** A seam along a meridian (degrees of longitude), e.g. the rectangle's east-west seam. */
  lon?: number;
  /** A seam along a parallel (degrees of latitude), e.g. the bi-polar equator. */
  lat?: number;
}

/** A line drawn on a map. Several segments where it leaves one edge and re-enters at the other (the rectangle's seam); `km` is its length on the map; `wraps` how many times it crossed the seam. Karan's paths (src/core/flat-paths.ts) return these. */
export interface MapPath {
  segments: Plane[][];
  km: number;
  wraps: number;
  note?: string;
}

export interface FlatModel {
  readonly id: FlatModelId;
  readonly label: string;
  readonly shortLabel: string;
  /** The default match latitude for this map (D58: the Equator for all four). */
  readonly defaultMatchLatDeg: number;
  /** The map's scale from the shared match latitude (D62). Clamps to the allowed range. */
  scaleOf(matchLatDeg: number): number;
  /** Where a ground point is on the map. `sheet` forces a bi-polar disc (used for the vertices on the equator cut); otherwise the hemisphere decides. */
  toPlane(lat: number, lon: number, s: number, sheet?: 0 | 1): Plane;
  /** The ground point under a plane point, or null where the map has nothing (outside the rim, the rectangle's edges, between the two discs). */
  fromPlane(p: { x: number; z: number }, s: number): LatLon | null;
  /** The observer's local axes on the map: origin on the plane, east / north / up there. */
  frame(lat: number, lon: number, s: number): SurfaceFrame;
  /** The edge of the map at scale s. */
  extent(s: number): Extent;
  /** Axis-aligned box of the whole map in the plane (for framing the camera). */
  bounds(s: number): { minX: number; maxX: number; minZ: number; maxZ: number };
  readonly meshCuts: readonly MeshCut[];
  /** Whether the whole map is a layout no source states, so the stage carries a "What if" chip (D67). */
  readonly layoutIsWhatIf: boolean;
}

/** The rectangle's match latitude is limited to 75 degrees either side (cos 90 is 0, which is no map at all); a stored value beyond it (say 90 N from the disc maps) is held at the limit. Aditya's slider stops there too. */
export const PERIODIC_MATCH_LAT_LIMIT_DEG = 75;

const clampLat = (deg: number): number => clamp(Number.isFinite(deg) ? deg : DISC_MATCH_LAT_DEFAULT_DEG, MATCH_LAT_MIN_DEG, MATCH_LAT_MAX_DEG);
const P = (x: number, z: number, sheet: 0 | 1 = 0): Plane => ({ x, z, sheet });

// ------------------------------------------------------------------ monopole (and the plane, which shares its maths)

function monopoleToPlane(lat: number, lon: number, s: number): Plane {
  const c = (90 - lat) * DEG * s; // identical to disc-scale.discPointK
  const l = lon * DEG;
  return P(c * Math.sin(l), c * Math.cos(l));
}
function monopoleFromPlane(p: { x: number; z: number }, s: number): LatLon | null {
  const rho = Math.hypot(p.x, p.z);
  if (!(s > 0)) return null;
  const c = rho / s;
  if (c > Math.PI + 1e-9) return null;
  return { lat: 90 - c * RAD, lon: rho === 0 ? 0 : Math.atan2(p.x, p.z) * RAD };
}
function monopoleFrame(lat: number, lon: number, s: number): SurfaceFrame {
  const l = lon * DEG;
  const p = monopoleToPlane(lat, lon, s);
  return { origin: [p.x, 0, p.z], east: [Math.cos(l), 0, -Math.sin(l)], north: [-Math.sin(l), 0, -Math.cos(l)], up: [0, 1, 0] };
}

// ------------------------------------------------------------------ bi-polar

/** Radius of each disc (pole to equator), scene units. */
const bipolarRadius = (s: number): number => s * (Math.PI / 2);

function bipolarToPlane(lat: number, lon: number, s: number, sheet?: 0 | 1): Plane {
  const rh = bipolarRadius(s);
  const l = lon * DEG;
  const south = sheet === undefined ? lat < 0 : sheet === 1;
  if (!south) {
    const c = (90 - lat) * DEG * s;
    return P(-rh + c * Math.sin(l), c * Math.cos(l), 0);
  }
  const c = (90 + lat) * DEG * s;
  return P(rh - c * Math.sin(l), c * Math.cos(l), 1);
}
function bipolarFromPlane(p: { x: number; z: number }, s: number): LatLon | null {
  if (!(s > 0)) return null;
  const rh = bipolarRadius(s);
  const nx = p.x + rh;
  if (Math.hypot(nx, p.z) <= rh + 1e-9) {
    const c = Math.hypot(nx, p.z) / s;
    return { lat: 90 - c * RAD, lon: Math.hypot(nx, p.z) === 0 ? 0 : Math.atan2(nx, p.z) * RAD };
  }
  const sx = rh - p.x;
  if (Math.hypot(sx, p.z) <= rh + 1e-9) {
    const c = Math.hypot(sx, p.z) / s;
    return { lat: -90 + c * RAD, lon: Math.hypot(sx, p.z) === 0 ? 0 : Math.atan2(sx, p.z) * RAD };
  }
  return null;
}
function bipolarFrame(lat: number, lon: number, s: number): SurfaceFrame {
  const l = lon * DEG;
  const p = bipolarToPlane(lat, lon, s);
  if (p.sheet === 0) return { origin: [p.x, 0, p.z], east: [Math.cos(l), 0, -Math.sin(l)], north: [-Math.sin(l), 0, -Math.cos(l)], up: [0, 1, 0] };
  // the southern disc is the view from below: east turns the other way round the pole, north points away from the south centre (outwards)
  return { origin: [p.x, 0, p.z], east: [-Math.cos(l), 0, -Math.sin(l)], north: [-Math.sin(l), 0, Math.cos(l)], up: [0, 1, 0] };
}

// ------------------------------------------------------------------ periodic rectangle

/** x = s * longitude (radians, centre lon 0), z = -latitude (radians): north at the far edge. */
function periodicToPlane(lat: number, lon: number, s: number): Plane {
  const l = Math.abs(lon) <= 180 ? lon : norm180(lon); // +180 and -180 stay on their own sides (the mesh seam)
  return P(s * l * DEG, -lat * DEG);
}
function periodicFromPlane(p: { x: number; z: number }, s: number): LatLon | null {
  if (!(s > 0)) return null;
  if (Math.abs(p.z) > Math.PI / 2 + 1e-9 || Math.abs(p.x) > Math.PI * s + 1e-9) return null;
  return { lat: -p.z * RAD, lon: (p.x / s) * RAD };
}
function periodicFrame(lat: number, lon: number, s: number): SurfaceFrame {
  const p = periodicToPlane(lat, lon, s);
  return { origin: [p.x, 0, p.z], east: [1, 0, 0], north: [0, 0, -1], up: [0, 1, 0] };
}

// ------------------------------------------------------------------ the registry

const discBounds = (r: number) => ({ minX: -r, maxX: r, minZ: -r, maxZ: r });

const monopole: FlatModel = {
  id: "monopole",
  label: "Monopole disc",
  shortLabel: "Monopole",
  defaultMatchLatDeg: DISC_MATCH_LAT_DEFAULT_DEG,
  scaleOf: (lat) => matchScale(clampLat(lat)),
  toPlane: (lat, lon, s) => monopoleToPlane(lat, lon, s),
  fromPlane: monopoleFromPlane,
  frame: monopoleFrame,
  extent: (s) => ({ kind: "disc", radius: Math.PI * s }),
  bounds: (s) => discBounds(Math.PI * s),
  meshCuts: [],
  layoutIsWhatIf: false,
};

const plane: FlatModel = {
  ...monopole,
  id: "plane",
  label: "Infinite plane",
  shortLabel: "Infinite plane",
  extent: (s) => ({ kind: "open", radius: Math.PI * s }),
  layoutIsWhatIf: true,
};

const bipolar: FlatModel = {
  id: "bipolar",
  label: "Bi-polar",
  shortLabel: "Bi-polar",
  defaultMatchLatDeg: DISC_MATCH_LAT_DEFAULT_DEG,
  scaleOf: (lat) => matchScale(clampLat(lat)),
  toPlane: bipolarToPlane,
  fromPlane: bipolarFromPlane,
  frame: bipolarFrame,
  extent: (s) => ({ kind: "two-discs", radius: bipolarRadius(s), centres: [-bipolarRadius(s), bipolarRadius(s)] }),
  bounds: (s) => ({ minX: -2 * bipolarRadius(s), maxX: 2 * bipolarRadius(s), minZ: -bipolarRadius(s), maxZ: bipolarRadius(s) }),
  meshCuts: [{ lat: 0 }],
  layoutIsWhatIf: true,
};

const periodic: FlatModel = {
  id: "periodic",
  label: "\"Pac-Man\" rectangle",
  shortLabel: "Pac-Man",
  defaultMatchLatDeg: DISC_MATCH_LAT_DEFAULT_DEG,
  scaleOf: (lat) => Math.cos(clamp(clampLat(lat), -PERIODIC_MATCH_LAT_LIMIT_DEG, PERIODIC_MATCH_LAT_LIMIT_DEG) * DEG),
  toPlane: (lat, lon, s) => periodicToPlane(lat, lon, s),
  fromPlane: periodicFromPlane,
  frame: periodicFrame,
  extent: (s) => ({ kind: "strip", halfWidth: Math.PI * s, halfDepth: Math.PI / 2, wrapX: true }),
  bounds: (s) => ({ minX: -Math.PI * s, maxX: Math.PI * s, minZ: -Math.PI / 2, maxZ: Math.PI / 2 }),
  meshCuts: [{ lon: 180 }],
  layoutIsWhatIf: true,
};

export const FLAT_MODELS: Readonly<Record<FlatModelId, FlatModel>> = Object.freeze({ monopole, bipolar, periodic, plane });

export const flatModelById = (id: FlatModelId): FlatModel => FLAT_MODELS[id];

/** The model a set of parameters means: undefined (every existing caller) is the monopole. */
export const flatModelOf = (p: Pick<FlatParams, "model">): FlatModel => FLAT_MODELS[parseFlatModel(p.model)];

/**
 * The scale the parameters mean, for their model. `discK` (the engine's eased value) wins; a set `matchLatDeg` goes through the model's `scaleOf`;
 * neither set is exactly 1 (the golden tests; the app always sets the match latitude).
 */
export function flatScale(p: Pick<FlatParams, "model" | "matchLatDeg" | "discK">): number {
  if (p.discK !== undefined && Number.isFinite(p.discK) && p.discK > 0) return p.discK;
  if (typeof p.matchLatDeg !== "number" || !Number.isFinite(p.matchLatDeg)) return 1;
  return flatModelOf(p).scaleOf(p.matchLatDeg);
}

/** Convenience for the flat maths: the plane position of a ground point under these parameters, as a Vec3 with y = 0. */
export function planePoint(p: Pick<FlatParams, "model" | "matchLatDeg" | "discK">, lat: number, lon: number): Vec3 {
  const q = flatModelOf(p).toPlane(lat, lon, flatScale(p));
  return [q.x, 0, q.z];
}
