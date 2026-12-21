// Flight paths on each flat map (ARCHITECTURE 6.11, R1): the lines to draw and the numbers to print, for whichever map is chosen. Pure (no three, no DOM) so each can be tested.
//
// The monopole disc and the infinite plane share one geometry (the plane differs only in having no rim), so for them the module's own disc code stands and nothing changes.
// For the bi-polar map and the periodic rectangle the figures are Karan's (core/flat-model-flights.ts routeMeasuresAt: the straight line the map draws, the great circle traced
// onto it, each traced back onto the sphere), and the lines come from his MapPath: plane points at the map's scale, in several segments where a line leaves one edge of the
// rectangle and re-enters at the other, or where a great circle passes between the two bi-polar discs. They are turned back into latitude and longitude so the scene can push
// them through the same morph as everything else, and a `breaks` set says where the line must not be drawn across.
import type { FlatModelId, LatLon } from "../../contracts/core";
import { routeMeasuresAt, type ModelRouteMeasures } from "../../core/flat-model-flights";
import { flatMapDistanceKm, flatMapPath, flatMapTrace } from "../../core/flat-model-paths";
import { greatCircle } from "../../core/geo";
import { flatModelById, type MapPath, type Plane } from "../../core/flat-models";
import type { RouteMeasures } from "../../core/flight-traced";

/** A drawn line: ground points (latitude and longitude) and the sample indices after which the line is cut (no segment from i to i + 1). */
export interface BrokenLine {
  points: LatLon[];
  /** Plane points at the map's scale, one per ground point (what the aircraft walks along). */
  plane: Plane[];
  breaks: ReadonlySet<number>;
}

/** The maps whose figures are the monopole's own (the plane has no rim, nothing else changes). */
export const usesDiscGeometry = (model: FlatModelId): boolean => model === "monopole" || model === "plane";

export interface MapFlight {
  model: FlatModelId;
  /** The map's scale for the matching latitude (k on the disc maps, cos on the rectangle). */
  scale: number;
  /** false: this map has no straight line between the two places ("This model doesn't say"), so no flat number, line or aircraft. */
  said: boolean;
  /** The straight line on the map, km. null when it does not say. */
  flatKm: number | null;
  /** The great circle drawn on the map, km. */
  mappedKm: number | null;
  /** The four figures in the shape the card and the hover read (flatOnDisc = the straight line on the map). null when the map does not say. */
  measures: RouteMeasures | null;
  flat: BrokenLine | null;
  globe: BrokenLine | null;
  /** A short plain note: why a number is missing, or that the line crosses the seam. */
  note?: string;
}

/** Plane polylines into one broken line of ground points. A point outside the map (should not happen on a path) keeps the one before it. */
export function brokenLine(path: MapPath, fromPlane: (p: Plane) => LatLon | null): BrokenLine {
  const points: LatLon[] = [];
  const plane: Plane[] = [];
  const breaks = new Set<number>();
  path.segments.forEach((seg, si) => {
    for (const p of seg) {
      const q = fromPlane(p) ?? points[points.length - 1] ?? { lat: 0, lon: 0 };
      points.push(q);
      plane.push(p);
    }
    if (si < path.segments.length - 1 && points.length > 0) breaks.add(points.length - 1);
  });
  return { points, plane, breaks };
}

/** The ground point at fraction u (0 to 1) of a broken line's drawn length: walks the plane points (a cut is not a length), then asks the map what is under that point. */
export function pointAlong(line: BrokenLine, u: number, fromPlane: (p: { x: number; z: number }) => LatLon | null): LatLon {
  const pl = line.plane;
  if (pl.length === 0) return { lat: 0, lon: 0 };
  const cum: number[] = [0];
  for (let i = 1; i < pl.length; i++) cum.push(cum[i - 1]! + (line.breaks.has(i - 1) ? 0 : Math.hypot(pl[i]!.x - pl[i - 1]!.x, pl[i]!.z - pl[i - 1]!.z)));
  const total = cum[cum.length - 1]!;
  if (total === 0) return line.points[0]!;
  const target = Math.max(0, Math.min(1, u)) * total;
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid]! <= target) lo = mid;
    else hi = mid;
  }
  if (line.breaks.has(lo)) return line.points[hi]!; // standing on the cut: the far side
  const span = cum[hi]! - cum[lo]!;
  const f = span === 0 ? 0 : (target - cum[lo]!) / span;
  const q = fromPlane({ x: pl[lo]!.x + (pl[hi]!.x - pl[lo]!.x) * f, z: pl[lo]!.z + (pl[hi]!.z - pl[lo]!.z) * f });
  return q ?? line.points[lo]!;
}

/** Karan's four figures in the shape the card reads (RouteMeasures). */
export function asRouteMeasures(m: ModelRouteMeasures, matchLatDeg: number): RouteMeasures | null {
  if (m.flatOnMapKm === null || m.globeOnMapKm === null || m.flatOnGlobeKm === null) return null;
  return {
    matchLatDeg,
    k: m.scale,
    globeOnGlobeKm: m.globeOnGlobeKm,
    flatOnGlobeKm: m.flatOnGlobeKm,
    globeOnDiscKm: m.globeOnMapKm,
    flatOnDiscKm: m.flatOnMapKm,
    flatOnGlobeExtraPct: m.flatOnGlobeExtraPct,
    globeOnDiscExtraPct: m.globeOnMapExtraPct,
    relChange: m.relChange,
    samples: { flatOnGlobe: 0, globeOnDisc: 0 },
  };
}

/** One route on one map: null for the maps that share the monopole's geometry (the module's own numbers stand). */
export function flightOnMap(model: FlatModelId, a: LatLon, b: LatLon, matchLatDeg: number, scale: number): MapFlight | null {
  if (usesDiscGeometry(model)) return null;
  const m = routeMeasuresAt(model, a, b, scale);
  const map = flatModelById(model);
  const back = (p: { x: number; z: number }): LatLon | null => map.fromPlane(p, scale);
  const said = m.flatOnMapKm !== null && m.flatPath !== null;
  return {
    model,
    scale,
    said,
    flatKm: m.flatOnMapKm,
    mappedKm: m.globeOnMapKm,
    measures: asRouteMeasures(m, matchLatDeg),
    flat: m.flatPath ? brokenLine(m.flatPath, back) : null,
    // the great circle is drawn on the map even where the straight line is not said (routeMeasuresAt returns no paths then): cut where it passes between the discs
    globe: brokenLine(m.globePath ?? flatMapTrace(model, greatCircleSamples(a, b, 129), scale), back),
    ...(m.note ? { note: m.note } : {}),
  };
}

const greatCircleSamples = (a: LatLon, b: LatLon, n: number): LatLon[] => {
  const gc: LatLon[] = [a];
  for (let i = 1; i < n - 1; i++) gc.push(greatCircle(a, b, i / (n - 1)));
  gc.push(b);
  return gc;
};

/** Just the two lines for one route on one map (cheap: no traced sums), for the faint background routes. null for the maps that share the monopole's geometry. */
export function mapLines(model: FlatModelId, a: LatLon, b: LatLon, scale: number, n = 64): { flat: BrokenLine | null; globe: BrokenLine } | null {
  if (usesDiscGeometry(model)) return null;
  const map = flatModelById(model);
  const back = (p: { x: number; z: number }): LatLon | null => map.fromPlane(p, scale);
  const fp = flatMapPath(model, a, b, scale, n);
  return { flat: fp ? brokenLine(fp, back) : null, globe: brokenLine(flatMapTrace(model, greatCircleSamples(a, b, n), scale), back) };
}

/** The straight line on this map between two places, km; NaN where the map does not say (a table cell prints "doesn't say"). */
export const flatKmOnMap = (model: FlatModelId, a: LatLon, b: LatLon, scale: number): number => flatMapDistanceKm(model, a, b, scale) ?? NaN;

/** The wording where a map gives no line between two places (Kyle's rule: say so, draw nothing, print no number). */
/** A km figure, or the plain "doesn't say" where the map gives none (NaN). */
export const kmOrSay = (km: number, fmt: (v: number) => string): string => (Number.isFinite(km) ? fmt(km) : DOESNT_SAY);

export const DOESNT_SAY = "This model doesn\u2019t say";
export const DOESNT_SAY_WHY = "The bi-polar map has two separate discs and its sources give no line from one to the other.";
