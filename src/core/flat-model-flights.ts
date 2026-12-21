// Flights on every flat model (ARCHITECTURE 6.11, R1): the four numbers of the 2x2 (flight-traced.ts) for any map of the registry, plus the lines to draw.
//   globe route on the globe   the great circle (haversine on the model sphere)
//   flat route on the map      the straight line the map draws (the model's own reading; through the seam on the periodic map when that is shorter)
//   globe route on the map     the great circle traced onto the map (cut at the seam on the periodic map)
//   flat route on the globe    the map's straight line traced back onto the sphere
// null means "the model doesn't say": a bi-polar line from one disc to the other has no straight line, so nothing is measured on that map. On the monopole the numbers are exactly
// flight-traced.routeMeasures'. Pure; no three.
import type { FlatModelId, FlatParams, LatLon } from "../contracts/core";
import { flatMapDistanceKm, flatMapPath, flatMapTrace } from "./flat-model-paths";
import { flatModelById, flatModelOf, flatScale, type FlatModel, type MapPath } from "./flat-models";
import { CONVERGENCE_TOLERANCE, TRACED_MAX_SAMPLES, TRACED_MIN_SAMPLES } from "./flight-traced";
import { haversineKm } from "./flights";
import { greatCircle } from "./geo";

export interface ModelRouteMeasures {
  model: FlatModelId;
  /** The map's scale (k on the disc maps, cos of the match latitude on the rectangle). */
  scale: number;
  globeOnGlobeKm: number;
  flatOnMapKm: number | null;
  globeOnMapKm: number | null;
  flatOnGlobeKm: number | null;
  /** The traced figure over the route's own, % (flatOnGlobe / globeOnGlobe - 1 and globeOnMap / flatOnMap - 1). */
  flatOnGlobeExtraPct: number | null;
  globeOnMapExtraPct: number | null;
  /** The lines to draw: the straight line and the great circle, each on this map. */
  flatPath: MapPath | null;
  globePath: MapPath | null;
  /** How many times the straight line and the great circle cross the east-west seam (periodic map). */
  flatWraps: number;
  globeWraps: number;
  /** Worst relative change on the last doubling of the two traced sums. */
  relChange: number;
  /** Why a figure is missing ("This model doesn't say ..."), or a note about the line. */
  note?: string;
}

interface Converged { km: number; relChange: number; samples: number }
function converge(f: (n: number) => number): Converged {
  let n = TRACED_MIN_SAMPLES;
  let prev = f(n);
  for (;;) {
    n *= 2;
    const cur = f(n);
    const rel = cur === 0 ? 0 : Math.abs(cur - prev) / cur;
    if (rel <= CONVERGENCE_TOLERANCE || n >= TRACED_MAX_SAMPLES) return { km: cur, relChange: rel, samples: n };
    prev = cur;
  }
}

const gcSamples = (a: LatLon, b: LatLon, n: number): LatLon[] => {
  const out: LatLon[] = [a];
  for (let i = 1; i < n - 1; i++) out.push(greatCircle(a, b, i / (n - 1)));
  out.push(b);
  return out;
};

/** The great circle from a to b drawn on the map, its length on the map, km (converged). */
function globeOnMap(m: FlatModel, a: LatLon, b: LatLon, s: number): Converged {
  return converge((n) => flatMapTrace(m.id, gcSamples(a, b, n), s).km);
}

/** The map's straight line traced back onto the sphere, km (converged): each segment mapped back point by point; the join across a seam is the same meridian, so not a length. */
function flatOnGlobe(m: FlatModel, a: LatLon, b: LatLon, s: number): Converged | null {
  if (!flatMapPath(m.id, a, b, s, 2)) return null;
  return converge((n) => {
    const p = flatMapPath(m.id, a, b, s, n)!;
    let sum = 0;
    for (const seg of p.segments) {
      let prev: LatLon | null = null;
      for (const pt of seg) {
        const q: LatLon | null = m.fromPlane(pt, s) ?? prev;
        if (q && prev) sum += haversineKm(prev, q);
        prev = q;
      }
    }
    return sum;
  });
}

/** All four figures and both lines for one route on one map at scale s. */
export function routeMeasuresAt(model: FlatModelId | FlatModel, a: LatLon, b: LatLon, s: number): ModelRouteMeasures {
  const m = typeof model === "string" ? flatModelById(model) : model;
  const globeOnGlobeKm = haversineKm(a, b);
  const flatOnMapKm = flatMapDistanceKm(m.id, a, b, s);
  const same = a.lat === b.lat && a.lon === b.lon;
  const flatPath = flatMapPath(m.id, a, b, s);
  if (flatOnMapKm === null || flatPath === null) {
    return { model: m.id, scale: s, globeOnGlobeKm, flatOnMapKm: null, globeOnMapKm: null, flatOnGlobeKm: null, flatOnGlobeExtraPct: null, globeOnMapExtraPct: null, flatPath: null, globePath: null, flatWraps: 0, globeWraps: 0, relChange: 0, note: "This model doesn't say how a line from one disc to the other would run, so nothing is measured on this map." };
  }
  const fog = same ? { km: 0, relChange: 0, samples: 2 } : flatOnGlobe(m, a, b, s)!;
  const gom = same ? { km: 0, relChange: 0, samples: 2 } : globeOnMap(m, a, b, s);
  const globePath = flatMapTrace(m.id, gcSamples(a, b, 129), s);
  return {
    model: m.id,
    scale: s,
    globeOnGlobeKm,
    flatOnMapKm,
    globeOnMapKm: gom.km,
    flatOnGlobeKm: fog.km,
    flatOnGlobeExtraPct: globeOnGlobeKm > 0 ? (fog.km / globeOnGlobeKm - 1) * 100 : null,
    globeOnMapExtraPct: flatOnMapKm > 0 ? (gom.km / flatOnMapKm - 1) * 100 : null,
    flatPath,
    globePath,
    flatWraps: flatPath.wraps,
    globeWraps: globePath.wraps,
    relChange: Math.max(fog.relChange, gom.relChange),
    ...(flatPath.note ? { note: flatPath.note } : {}),
  };
}

/** The same, for a set of flat parameters (the model and the scale, eased or not, are read from them). */
export const routeMeasuresFor = (params: Pick<FlatParams, "model" | "matchLatDeg" | "discK">, a: LatLon, b: LatLon): ModelRouteMeasures => routeMeasuresAt(flatModelOf(params), a, b, flatScale(params));
