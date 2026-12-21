// The flat-model registry (ARCHITECTURE 6.11): four flat maps behind one interface, so every module that draws the flat side asks the model where a place is, how far apart two places are,
// and what line joins them, instead of assuming the disc. Pure (no three, no DOM). Scene units: one unit = one Earth radius (EARTH_RADIUS_KM); y = 0 is the map plane.
//
//   monopole  the azimuthal equidistant disc about the North Pole (today's map; toPlane is discPointK exactly, so every existing golden passes untouched)
//   bipolar   two discs side by side, one about each pole, touching at one point of the equator. WHAT IF: the wiki says the layout is unknown (claim flat.bipolar.layout.unknown)
//   periodic  an equirectangular rectangle that wraps east-west ("Pac-Man"). WHAT IF: Darren Nesbit's own shape is a diamond, and no source says what the top and bottom do (research doc)
//   plane     the monopole's known region with no rim; the plane continues. WHAT IF: the one source sentence is "an infinite plane" and says nothing of the map
//
// The shared setting stays the Match latitude phi0 (6.10); each map turns it into its own scale `s` (scaleOf): k = sin(c0) / c0 on the disc maps, cos(phi0) on the rectangle.
// Distances and paths are the straight line the MAP draws (the model's own reading); null means "the model doesn't say" (a bi-polar line that crosses the equator).
import type { FlatParams, LatLon, SurfaceFrame, Vec3 } from "../contracts/core";
import { DISC_MATCH_LAT_DEFAULT_DEG, MATCH_LAT_MAX_DEG, MATCH_LAT_MIN_DEG, clampMatchLat, discPointK, flatK, matchScale, surfaceFrameK } from "./disc-scale";
import { flatDistanceKm, fromDiscPointK } from "./flights";
import { DEG, EARTH_RADIUS_KM, RAD, clamp, norm180 } from "./geo";

const R = EARTH_RADIUS_KM;
const EPS = 1e-9;

export type FlatModelId = "monopole" | "bipolar" | "periodic" | "plane";
export const FLAT_MODEL_IDS: readonly FlatModelId[] = Object.freeze(["monopole", "bipolar", "periodic", "plane"]);
export const DEFAULT_FLAT_MODEL: FlatModelId = "monopole";
export const isFlatModelId = (v: unknown): v is FlatModelId => typeof v === "string" && (FLAT_MODEL_IDS as readonly string[]).includes(v);
/** A value from storage or a link made safe: an unknown or missing one is the default (the monopole). */
export const clampFlatModel = (v: unknown): FlatModelId => (isFlatModelId(v) ? v : DEFAULT_FLAT_MODEL);

/** A point on the flat map, scene units. `sheet` is 0 except on the bi-polar map's second (southern) disc. */
export interface Plane { x: number; z: number; sheet: 0 | 1 }
/**
 * A line on the map as polylines: several segments where it leaves one edge and re-enters at the other (the periodic map's seam) or where it jumps between the bi-polar discs.
 * `km` is the length of the line the model draws, summed along the segments (the join between two segments is not a length). `wraps` counts seam crossings.
 */
export interface MapPath { segments: Plane[][]; km: number; wraps: number; note?: string }

export type MapExtent =
  | { kind: "disc"; radius: number }
  | { kind: "two-discs"; radius: number; centres: readonly [readonly [number, number], readonly [number, number]] }
  | { kind: "strip"; halfWidth: number; height: number; wrapX: true; hardTopBottom: true }
  | { kind: "open"; knownRadius: number };

export interface FlatModel {
  id: FlatModelId;
  label: string;
  shortLabel: string;
  /** The claims (flat-model-sources.ts) behind every statement of the map that the Methods page prints. */
  sourceClaims: readonly string[];
  /** True where the layout is our construction (the stage shows the "What if" chip whenever such a map is selected, D67). */
  layoutIsWhatIf: boolean;
  /** For framing, the rim or ice wall, and picking, at scale s. */
  extent(s: number): MapExtent;
  /** The Match latitude a screen starts on (the shared default, D58). */
  defaultMatchLatDeg: number;
  /** This map's scale from the shared Match latitude. */
  scaleOf(matchLatDeg: number): number;
  toPlane(latDeg: number, lonDeg: number, s: number): Plane;
  /** The place under a map point; null outside the map. */
  fromPlane(p: { x: number; z: number; sheet?: 0 | 1 }, s: number): LatLon | null;
  /** Origin on the plane and the observer's east / north / up there. Right-handed (east x north = up) on every map. */
  frame(latDeg: number, lonDeg: number, s: number): SurfaceFrame;
  /** The straight line the model draws, km; null = "the model doesn't say". */
  distanceKm(a: LatLon, b: LatLon, s: number): number | null;
  /** That line as polylines (n segments' worth of samples); null where distanceKm is null. */
  path(a: LatLon, b: LatLon, s: number, n?: number): MapPath | null;
  /** Any ground path drawn on this map (a great circle for the traced figures). */
  trace(points: readonly LatLon[], s: number): MapPath;
  /** Where the grid must be cut (duplicate vertices) so a texture does not smear across: the periodic seam, the bi-polar equator. */
  meshCuts: readonly { lon?: number; lat?: number }[];
}

const wrap180 = (lonDeg: number): number => {
  const w = norm180(lonDeg);
  return w === -180 ? 180 : w;
};
const plane = (x: number, z: number, sheet: 0 | 1 = 0): Plane => ({ x, z, sheet });
const len = (a: Plane, b: Plane): number => Math.hypot(b.x - a.x, b.z - a.z);
const polyKm = (segments: readonly (readonly Plane[])[]): number => {
  let sum = 0;
  for (const seg of segments) for (let i = 1; i < seg.length; i++) sum += len(seg[i - 1]!, seg[i]!);
  return sum * R;
};
const rightHanded = (f: SurfaceFrame): SurfaceFrame => f;

/** Straight line a -> b on one sheet, n + 1 samples including both ends. */
function straight(pa: Plane, pb: Plane, n: number): Plane[] {
  const m = Math.max(1, Math.floor(n));
  const out: Plane[] = [];
  for (let i = 0; i <= m; i++) {
    if (i === 0) out.push(pa);
    else if (i === m) out.push(pb);
    else out.push(plane(pa.x + (pb.x - pa.x) * (i / m), pa.z + (pb.z - pa.z) * (i / m), pa.sheet));
  }
  return out;
}
export const DEFAULT_PATH_SAMPLES = 128;

/* ------------------------------------------------------------------ the disc maps: monopole and the infinite plane */
const discModel = (id: "monopole" | "plane"): FlatModel => ({
  id,
  label: id === "monopole" ? "Monopole disc" : "Infinite plane",
  shortLabel: id === "monopole" ? "Monopole" : "Plane",
  sourceClaims: id === "monopole" ? ["flat.mono.map", "flat.mono.pole", "flat.nomap.faq"] : ["flat.plane.sentence"],
  layoutIsWhatIf: id === "plane",
  extent: (s) => (id === "monopole" ? { kind: "disc", radius: s * Math.PI } : { kind: "open", knownRadius: s * Math.PI }),
  defaultMatchLatDeg: DISC_MATCH_LAT_DEFAULT_DEG,
  scaleOf: (phi0) => matchScale(clampMatchLat(phi0)),
  toPlane: (lat, lon, s) => {
    const p = discPointK(lat, lon, s);
    return plane(p[0], p[2]);
  },
  fromPlane: (p, s) => fromDiscPointK([p.x, 0, p.z], s),
  frame: (lat, lon, s) => surfaceFrameK(lat, lon, s),
  distanceKm: (a, b, s) => flatDistanceKm(a, b, s),
  path(a, b, s, n = DEFAULT_PATH_SAMPLES) {
    const seg = straight(this.toPlane(a.lat, a.lon, s), this.toPlane(b.lat, b.lon, s), n);
    return { segments: [seg], km: polyKm([seg]), wraps: 0 };
  },
  trace(points, s) {
    const seg = points.map((q) => this.toPlane(q.lat, q.lon, s));
    return { segments: [seg], km: polyKm([seg]), wraps: 0 };
  },
  meshCuts: [],
});

/* ------------------------------------------------------------------ bi-polar: two discs, one about each pole */
/** Radius of each disc: from its pole to the equator, scene units. */
const biRadius = (s: number): number => (s * Math.PI) / 2;
const bipolarModel: FlatModel = {
  id: "bipolar",
  label: "Bi-polar",
  shortLabel: "Bi-polar",
  sourceClaims: ["flat.bipolar.poles", "flat.bipolar.icewall", "flat.bipolar.layout.unknown", "flat.bipolar.centres.wiki"],
  layoutIsWhatIf: true,
  extent: (s) => ({ kind: "two-discs", radius: biRadius(s), centres: [[0, 0], [2 * biRadius(s), 0]] }),
  defaultMatchLatDeg: DISC_MATCH_LAT_DEFAULT_DEG,
  scaleOf: (phi0) => matchScale(clampMatchLat(phi0)),
  // North disc: the monopole map about the North Pole, out to the equator. South disc: the mirror image about the South Pole, its centre 2 radii to the east, so the two equators touch where
  // longitude 90 E leaves the north disc. A place exactly on the equator belongs to the north disc.
  toPlane(lat, lon, s) {
    if (lat >= 0) {
      const p = discPointK(lat, lon, s); // the monopole's own function: the north disc is the monopole map to the equator
      return plane(p[0], p[2], 0);
    }
    const l = lon * DEG;
    const rho = s * (90 + lat) * DEG;
    return plane(2 * biRadius(s) - rho * Math.sin(l), rho * Math.cos(l), 1);
  },
  fromPlane(p, s) {
    const re = biRadius(s);
    const north = Math.hypot(p.x, p.z);
    const south = Math.hypot(p.x - 2 * re, p.z);
    if (p.sheet !== 1 && north <= re + EPS) return { lat: 90 - (north / s) * RAD, lon: north === 0 ? 0 : Math.atan2(p.x, p.z) * RAD };
    if (p.sheet !== 0 && south <= re + EPS) return { lat: (south / s) * RAD - 90, lon: south === 0 ? 0 : Math.atan2(-(p.x - 2 * re), p.z) * RAD };
    return null;
  },
  frame(lat, lon, s) {
    if (lat >= 0) return surfaceFrameK(lat, lon, s);
    const l = lon * DEG;
    const o = this.toPlane(lat, lon, s);
    // east is the direction longitude increases; north is away from the South Pole; the south disc is a mirror image, so both flip in x relative to the north disc and stay right-handed
    return rightHanded({ origin: [o.x, 0, o.z], east: [-Math.cos(l), 0, -Math.sin(l)], north: [-Math.sin(l), 0, Math.cos(l)], up: [0, 1, 0] });
  },
  distanceKm(a, b, s) {
    if (a.lat >= 0 && b.lat >= 0) return flatDistanceKm(a, b, s);
    if (a.lat < 0 && b.lat < 0) return flatDistanceKm({ lat: -a.lat, lon: a.lon }, { lat: -b.lat, lon: b.lon }, s); // the mirror about the equator maps the south disc onto the north one: same distances
    return null; // a line from one disc to the other: the model doesn't say
  },
  path(a, b, s, n = DEFAULT_PATH_SAMPLES) {
    const d = this.distanceKm(a, b, s);
    if (d === null) return null;
    const seg = straight(this.toPlane(a.lat, a.lon, s), this.toPlane(b.lat, b.lon, s), n);
    return { segments: [seg], km: polyKm([seg]), wraps: 0 };
  },
  trace(points, s) {
    const segments: Plane[][] = [];
    let cur: Plane[] = [];
    let jumped = false;
    for (const q of points) {
      const p = this.toPlane(q.lat, q.lon, s);
      if (cur.length && cur[cur.length - 1]!.sheet !== p.sheet) {
        segments.push(cur);
        cur = [];
        jumped = true;
      }
      cur.push(p);
    }
    if (cur.length) segments.push(cur);
    return { segments, km: polyKm(segments), wraps: 0, ...(jumped ? { note: "The route passes between the two discs; the map draws no line between them." } : {}) };
  },
  meshCuts: [{ lat: 0 }],
};

/* ------------------------------------------------------------------ periodic: an equirectangular rectangle that wraps east-west */
/** The rectangle's scale: cos of the match latitude (the standard parallel), the match latitude held to +-75 so the width never collapses. */
const periodicScale = (phi0: number): number => Math.cos(clamp(clampMatchLat(phi0), -75, 75) * DEG);
const periodicWidth = (s: number): number => 2 * Math.PI * s;

/** Where the straight segment from `a` to the (possibly shifted) copy `b` leaves the rectangle: the split into up to two segments with the boundary points, `n` samples overall. */
function splitAtSeam(a: Plane, bShifted: Plane, bReal: Plane, s: number, n: number): { segments: Plane[][]; wraps: number } {
  const half = Math.PI * s;
  const W = periodicWidth(s);
  if (Math.abs(bShifted.x) <= half + EPS) return { segments: [straight(a, bReal, n)], wraps: 0 };
  const edge = bShifted.x > 0 ? half : -half;
  const tStar = (edge - a.x) / (bShifted.x - a.x);
  const zStar = a.z + (bShifted.z - a.z) * tStar;
  const shift = bShifted.x > 0 ? W : -W; // the copy's x minus the real x
  const m = Math.max(2, Math.floor(n));
  const first: Plane[] = [];
  const second: Plane[] = [];
  for (let i = 0; i <= m; i++) {
    const t = i / m;
    if (t < tStar - 1e-12) first.push(i === 0 ? a : plane(a.x + (bShifted.x - a.x) * t, a.z + (bShifted.z - a.z) * t));
    else if (t > tStar + 1e-12) second.push(i === m ? bReal : plane(a.x + (bShifted.x - a.x) * t - shift, a.z + (bShifted.z - a.z) * t));
  }
  first.push(plane(edge, zStar));
  second.unshift(plane(-edge, zStar));
  if (second[second.length - 1] !== bReal) second.push(bReal);
  return { segments: [first, second], wraps: 1 };
}

const periodicModel: FlatModel = {
  id: "periodic",
  label: "Wrap-around rectangle (\"Pac-Man\")",
  shortLabel: "Wrap-around",
  sourceClaims: ["flat.pacman.wrap", "flat.pacman.teleport", "flat.pacman.diamond"],
  layoutIsWhatIf: true,
  extent: (s) => ({ kind: "strip", halfWidth: Math.PI * s, height: Math.PI, wrapX: true, hardTopBottom: true }),
  defaultMatchLatDeg: DISC_MATCH_LAT_DEFAULT_DEG,
  scaleOf: periodicScale,
  // x = s * longitude (radians), east positive; z = colatitude (radians), north at z = 0 so the North Pole is the top edge. Longitude 180 is the seam: x = +pi s (and -pi s is the same place).
  toPlane: (lat, lon, s) => plane(s * wrap180(lon) * DEG, (90 - lat) * DEG, 0),
  fromPlane(p, s) {
    const half = Math.PI * s;
    if (!(s > 0) || Math.abs(p.x) > half + EPS || p.z < -EPS || p.z > Math.PI + EPS) return null;
    return { lat: 90 - clamp(p.z, 0, Math.PI) * RAD, lon: clamp(p.x / s, -Math.PI, Math.PI) * RAD };
  },
  // the observer's axes are the same everywhere on a rectangle: east +x, north -z, up +y
  frame(lat, lon, s) {
    const o = this.toPlane(lat, lon, s);
    return { origin: [o.x, 0, o.z], east: [1, 0, 0], north: [0, 0, -1], up: [0, 1, 0] };
  },
  distanceKm(a, b, s) {
    const dLon = wrap180(b.lon - a.lon); // the shortest way round, in (-180, 180]
    return R * Math.hypot(s * dLon * DEG, (a.lat - b.lat) * DEG);
  },
  path(a, b, s, n = DEFAULT_PATH_SAMPLES) {
    const pa = this.toPlane(a.lat, a.lon, s);
    const pb = this.toPlane(b.lat, b.lon, s);
    const dLon = wrap180(b.lon - a.lon);
    // the copy of b nearest a: its x is a's x plus the shortest eastward offset. A tie (180 degrees apart) takes the way that does not cross the seam.
    const direct = pb.x - pa.x;
    const shifted = Math.abs(Math.abs(direct) - Math.PI * s) < EPS ? pb : plane(pa.x + s * dLon * DEG, pb.z);
    const cut = splitAtSeam(pa, shifted, pb, s, n);
    return { segments: cut.segments, km: this.distanceKm(a, b, s)!, wraps: cut.wraps, ...(cut.wraps ? { note: "The shortest line crosses the east-west seam and re-enters on the other side." } : {}) };
  },
  trace(points, s) {
    const W = periodicWidth(s);
    const half = Math.PI * s;
    const segments: Plane[][] = [];
    let cur: Plane[] = [];
    let wraps = 0;
    let prev: Plane | null = null;
    for (const q of points) {
      const p = this.toPlane(q.lat, q.lon, s);
      if (prev && Math.abs(p.x - prev.x) > W / 2) {
        // crossed the seam between the two samples: continue the line past the edge, cut it there and start again on the other side
        const shift = p.x > prev.x ? -W : W; // unwrap p next to prev
        const pu = plane(p.x + shift, p.z);
        const edge = pu.x > half ? half : -half;
        const t = (edge - prev.x) / (pu.x - prev.x);
        const zEdge = prev.z + (pu.z - prev.z) * t;
        cur.push(plane(edge, zEdge));
        segments.push(cur);
        cur = [plane(-edge, zEdge)];
        wraps++;
      }
      cur.push(p);
      prev = p;
    }
    if (cur.length) segments.push(cur);
    return { segments, km: polyKm(segments), wraps, ...(wraps ? { note: "The route crosses the east-west seam and re-enters on the other side." } : {}) };
  },
  meshCuts: [{ lon: 180 }],
};

const MODELS: Readonly<Record<FlatModelId, FlatModel>> = Object.freeze({
  monopole: discModel("monopole"),
  bipolar: bipolarModel,
  periodic: periodicModel,
  plane: discModel("plane"),
});
export const FLAT_MODELS: readonly FlatModel[] = Object.freeze(FLAT_MODEL_IDS.map((id) => MODELS[id]));
export const flatModelById = (id: unknown): FlatModel => MODELS[clampFlatModel(id)];

/** The model a set of flat parameters selects (undefined = the monopole). The one place the setting is resolved. */
export const flatModelOf = (p: Pick<FlatParams, "model"> | undefined | null): FlatModel => flatModelById(p?.model);

/**
 * The scale `s` the active map is drawn at: the engine's eased value if it passes one (`discK`, D59), else this map's own scale from the Match latitude. With no Match latitude set the
 * disc maps keep k = 1 exactly as flatK does (so an old caller's numbers do not move), and the rectangle uses the default Match latitude.
 */
export function flatModelScale(p: Pick<FlatParams, "model" | "matchLatDeg" | "discK">): number {
  const m = flatModelOf(p);
  if (p.discK !== undefined && Number.isFinite(p.discK) && p.discK > 0) return p.discK;
  if (m.id === "periodic") return periodicScale(p.matchLatDeg === undefined ? DISC_MATCH_LAT_DEFAULT_DEG : p.matchLatDeg);
  return flatK(p);
}

export const MATCH_LAT_RANGE = Object.freeze({ min: MATCH_LAT_MIN_DEG, max: MATCH_LAT_MAX_DEG });
export type { Vec3 };

/* ------------------------------------------------------------------ the support matrix (D63) */
export type FlatBody = "map" | "distances" | "sun" | "moon" | "moon-face" | "stars" | "lit-area" | "eclipse-shadow";
export type FlatModuleId = "flights" | "star-trails" | "sunrise-sunset" | "moon-face" | "lunar-eclipse" | "title";
/** The bodies each module reads from the flat side. */
export const FLAT_MODULE_BODIES: Readonly<Record<FlatModuleId, readonly FlatBody[]>> = Object.freeze({
  flights: ["map", "distances"],
  "star-trails": ["map", "stars"],
  "sunrise-sunset": ["map", "sun", "lit-area"],
  "moon-face": ["map", "moon", "moon-face", "sun"],
  "lunar-eclipse": ["map", "sun", "moon", "eclipse-shadow"],
  title: ["map"],
});

export type FlatSupport =
  /** The source gives the rule; `notStated` says what part of it we supply (a height, say). */
  | { status: "stated"; claims: readonly string[]; notStated?: string }
  /** No source gives it, one sensible construction exists: shown with the "What if" chip. */
  | { status: "what-if"; label: string; rule: string; claims?: readonly string[] }
  /** The module shows "This model doesn't say" in place of the flat prediction. */
  | { status: "not-stated"; why: string };

const stated = (claims: string[], notStated?: string): FlatSupport => ({ status: "stated", claims, ...(notStated ? { notStated } : {}) });
const whatIf = (label: string, rule: string, claims?: string[]): FlatSupport => ({ status: "what-if", label, rule, ...(claims ? { claims } : {}) });
const doesntSay = (why: string): FlatSupport => ({ status: "not-stated", why });

const SUBPOINT = "sub-point rule";
const SUBPOINT_LABEL = "each body above the ground point that is under it on the globe";

/** The matrix (docs/FLAT-MODELS-RESEARCH.md section 5). A "stated" cell names the claims it relies on; flat-models.test.ts fails if one is missing or unknown. */
export const FLAT_SUPPORT: Readonly<Record<FlatModelId, Readonly<Record<FlatBody, FlatSupport>>>> = Object.freeze({
  monopole: {
    map: stated(["flat.mono.map", "flat.mono.pole"], "the disc's scale (the Match latitude)"),
    distances: stated(["flat.mono.map"], "the straight line is the app's reading of the map"),
    sun: stated(["flat.mono.sun.height", "flat.mono.sun.rotation"], "the seasonal radius of the Sun's circuit"),
    moon: stated(["flat.mono.sun.height"], "the Moon's own path"),
    "moon-face": whatIf("a face rule", "moon-face rule", []),
    stars: stated(["flat.mono.stars.height", "flat.mono.stars.rate"]),
    "lit-area": whatIf("a lit circle of 14,153 km x k (12-hour equator day)", "lit circle"),
    "eclipse-shadow": doesntSay("The sources state no shadow geometry for an eclipse."),
  },
  bipolar: {
    map: whatIf("two discs side by side", "bipolar two discs", ["flat.bipolar.poles", "flat.bipolar.icewall", "flat.bipolar.layout.unknown"]),
    distances: whatIf("a straight line on one disc; none between the two", "bipolar same disc", ["flat.bipolar.layout.unknown"]),
    sun: doesntSay("The sources say the Sun goes round each centre for six months, but give no rule for where it is hour by hour."),
    moon: doesntSay("The sources say only that the same explanation applies to the Moon, with different periods and altitudes."),
    "moon-face": doesntSay("No source places the Moon on this model."),
    stars: stated(["flat.bipolar.centres.stars", "flat.bipolar.centres.wiki"], "the stars' height"),
    "lit-area": doesntSay("The wiki gives a figure-eight light area at the equinox only."),
    "eclipse-shadow": doesntSay("The sources state no shadow geometry for an eclipse."),
  },
  periodic: {
    map: whatIf("a wrap-around rectangle", "periodic rectangle", ["flat.pacman.wrap", "flat.pacman.diamond"]),
    distances: whatIf("the shortest straight line, through the seam if shorter", "periodic shortest", ["flat.pacman.wrap"]),
    sun: whatIf(SUBPOINT_LABEL, SUBPOINT, ["flat.pacman.teleport"]),
    moon: whatIf(SUBPOINT_LABEL, SUBPOINT, ["flat.pacman.teleport"]),
    "moon-face": doesntSay("No source gives the Moon's face on this model."),
    stars: whatIf(SUBPOINT_LABEL, SUBPOINT, ["flat.pacman.teleport"]),
    "lit-area": doesntSay("No source gives a lit area on this model."),
    "eclipse-shadow": doesntSay("The sources state no shadow geometry for an eclipse."),
  },
  plane: {
    map: whatIf("the monopole's known region with no rim", "known region", ["flat.plane.sentence"]),
    distances: whatIf("the same straight lines as the monopole", "known region", ["flat.plane.sentence"]),
    sun: whatIf(SUBPOINT_LABEL, SUBPOINT, ["flat.plane.sentence"]),
    moon: whatIf(SUBPOINT_LABEL, SUBPOINT, ["flat.plane.sentence"]),
    "moon-face": doesntSay("No source gives the Moon's face on this model."),
    stars: whatIf(SUBPOINT_LABEL, SUBPOINT, ["flat.plane.sentence"]),
    "lit-area": doesntSay("No source gives a lit area on this model."),
    "eclipse-shadow": doesntSay("The sources state no shadow geometry for an eclipse."),
  },
});

/** What a module may show for one body of one model: the prediction, the prediction with a "What if" chip, or "This model doesn't say". */
export const flatSupport = (model: FlatModelId | unknown, body: FlatBody): FlatSupport => FLAT_SUPPORT[clampFlatModel(model)][body];
/** The cells a module reads, in the module's own order. */
export const flatSupportForModule = (model: FlatModelId | unknown, moduleId: FlatModuleId): { body: FlatBody; support: FlatSupport }[] =>
  FLAT_MODULE_BODIES[moduleId].map((body) => ({ body, support: flatSupport(model, body) }));
/** True when the module has at least one body it cannot show on this model: the panel then carries the "This model doesn't say" line. */
export const flatModuleSaysNothing = (model: FlatModelId | unknown, moduleId: FlatModuleId): boolean =>
  flatSupportForModule(model, moduleId).some((c) => c.support.status === "not-stated" && c.body !== "map");
