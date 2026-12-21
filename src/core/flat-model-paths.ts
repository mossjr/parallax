// Distances, lines and traced paths on each flat map (ARCHITECTURE 6.11.1, R1): what the registry (flat-models.ts: where a place is on the map) does not do.
//   flatMapDistanceKm   the straight line the map draws between two places, km; null = "the model doesn't say" (a bi-polar line from one disc to the other)
//   flatMapPath         that line as polylines: two segments where the shortest line crosses the rectangle's east-west seam (wraps = 1), null where the distance is null
//   flatMapTrace        any ground path (a great circle sampled) drawn on the map: cut at the seam, or where it passes between the two bi-polar discs
// The rectangle is periodic east-west: the shortest line is the straight line to the nearest east-west copy of the target (a tie, 180 degrees apart, takes the way that does not cross the seam).
// The disc maps and the bi-polar discs are convex, so their shortest line is the plain straight line on the plane. Pure; scene units = EARTH_RADIUS_KM for the plane, km for the results.
import type { FlatModelId, LatLon } from "../contracts/core";
import { flatModelById, type MapPath, type Plane } from "./flat-models";
import { DEG, EARTH_RADIUS_KM, norm180 } from "./geo";

const R = EARTH_RADIUS_KM;
const EPS = 1e-9;
export const DEFAULT_PATH_SAMPLES = 128;

const wrap180 = (lonDeg: number): number => {
  const w = norm180(lonDeg);
  return w === -180 ? 180 : w;
};
const pt = (x: number, z: number, sheet: 0 | 1 = 0): Plane => ({ x, z, sheet });
const polyKm = (segments: readonly (readonly Plane[])[]): number => {
  let sum = 0;
  for (const seg of segments) for (let i = 1; i < seg.length; i++) sum += Math.hypot(seg[i]!.x - seg[i - 1]!.x, seg[i]!.z - seg[i - 1]!.z);
  return sum * R;
};

/** Straight line a -> b, n + 1 samples including both ends, exactly the two end objects. */
function straight(pa: Plane, pb: Plane, n: number): Plane[] {
  const m = Math.max(1, Math.floor(n));
  const out: Plane[] = [pa];
  for (let i = 1; i < m; i++) out.push(pt(pa.x + (pb.x - pa.x) * (i / m), pa.z + (pb.z - pa.z) * (i / m), pa.sheet));
  out.push(pb);
  return out;
}

/** The east-west width of the rectangle at scale s, scene units. */
export const periodicWidth = (s: number): number => 2 * Math.PI * s;

/** Which bi-polar disc a place is on (the equator belongs to the north disc, as the registry's toPlane has it). */
const sheetOf = (p: LatLon): 0 | 1 => (p.lat < 0 ? 1 : 0);

/** The straight line the map draws between a and b, km, at scale s; null where the model doesn't say. */
export function flatMapDistanceKm(model: FlatModelId, a: LatLon, b: LatLon, s: number): number | null {
  if (model === "periodic") {
    const dLon = wrap180(b.lon - a.lon); // the shortest way round, in (-180, 180]
    return R * Math.hypot(s * dLon * DEG, (a.lat - b.lat) * DEG);
  }
  if (model === "bipolar" && sheetOf(a) !== sheetOf(b)) return null;
  const m = flatModelById(model);
  const pa = m.toPlane(a.lat, a.lon, s);
  const pb = m.toPlane(b.lat, b.lon, s);
  return Math.hypot(pb.x - pa.x, pb.z - pa.z) * R;
}

/** Splits the straight segment from a to the (possibly shifted) copy of b at the seam: up to two segments, boundary points included, n samples overall. */
function splitAtSeam(a: Plane, bShifted: Plane, bReal: Plane, s: number, n: number): { segments: Plane[][]; wraps: number } {
  const half = Math.PI * s;
  const W = periodicWidth(s);
  // No crossing: end on the copy of b the line actually reaches (the same place as b; they differ only when b is on the seam itself, at longitude 180 or -180)
  if (Math.abs(bShifted.x) <= half + EPS) return { segments: [straight(a, Math.abs(bShifted.x - bReal.x) < 1e-12 ? bReal : bShifted, n)], wraps: 0 };
  const edge = bShifted.x > 0 ? half : -half;
  const tStar = (edge - a.x) / (bShifted.x - a.x);
  const zStar = a.z + (bShifted.z - a.z) * tStar;
  const shift = bShifted.x > 0 ? W : -W; // the copy's x minus the real x
  const m = Math.max(2, Math.floor(n));
  const first: Plane[] = [];
  const second: Plane[] = [];
  for (let i = 0; i <= m; i++) {
    const t = i / m;
    if (t < tStar - 1e-12) first.push(i === 0 ? a : pt(a.x + (bShifted.x - a.x) * t, a.z + (bShifted.z - a.z) * t));
    else if (t > tStar + 1e-12) second.push(i === m ? bReal : pt(a.x + (bShifted.x - a.x) * t - shift, a.z + (bShifted.z - a.z) * t));
  }
  if (first.length === 0) first.push(a);
  first.push(pt(edge, zStar));
  second.unshift(pt(-edge, zStar));
  if (second[second.length - 1] !== bReal) second.push(bReal);
  return { segments: [first, second], wraps: 1 };
}

/** The straight line between a and b on the map as polylines; null where flatMapDistanceKm is null. */
export function flatMapPath(model: FlatModelId, a: LatLon, b: LatLon, s: number, n = DEFAULT_PATH_SAMPLES): MapPath | null {
  const km = flatMapDistanceKm(model, a, b, s);
  if (km === null) return null;
  const m = flatModelById(model);
  const pa = m.toPlane(a.lat, a.lon, s);
  const pb = m.toPlane(b.lat, b.lon, s);
  if (model !== "periodic") return { segments: [straight(pa, pb, n)], km, wraps: 0 };
  const dLon = wrap180(b.lon - a.lon);
  const half = Math.PI * s;
  const tie = Math.abs(Math.abs(dLon) - 180) < 1e-9; // 180 degrees apart: both ways are the same length, take the one that stays on the map
  let start = pa;
  if (!tie) {
    // A place on the seam (longitude 180 or -180) is on both edges: start from the edge the line leaves INTO the map from, so it is not drawn across the whole rectangle
    if (pa.x >= half - EPS && dLon > 0) start = pt(-half, pa.z);
    else if (pa.x <= -half + EPS && dLon < 0) start = pt(half, pa.z);
  }
  const shifted = tie ? pb : pt(start.x + s * dLon * DEG, pb.z);
  const cut = splitAtSeam(start, shifted, pb, s, n);
  return { segments: cut.segments, km, wraps: cut.wraps, ...(cut.wraps ? { note: "The shortest line crosses the east-west seam and re-enters on the other side." } : {}) };
}

/** Any ground path drawn on the map. Cut where it crosses the rectangle's seam (the line continues on the other side) or passes between the two bi-polar discs (no line is drawn between them). */
export function flatMapTrace(model: FlatModelId, points: readonly LatLon[], s: number): MapPath {
  const m = flatModelById(model);
  if (model === "periodic") {
    const W = periodicWidth(s);
    const half = Math.PI * s;
    const segments: Plane[][] = [];
    let cur: Plane[] = [];
    let wraps = 0;
    let prev: Plane | null = null;
    // A point exactly on the seam (longitude 180 or -180) is on both edges: it takes the side its neighbours are on, so the line is not drawn across the whole map to reach it
    const raw = points.map((q) => m.toPlane(q.lat, q.lon, s));
    const onSeam = (p: Plane): boolean => Math.abs(p.x) >= half - EPS;
    const firstOff = raw.find((p) => !onSeam(p));
    let side = firstOff ? Math.sign(firstOff.x) || 1 : 1;
    const placed: Plane[] = raw.map((p) => {
      if (!onSeam(p)) { side = Math.sign(p.x) || side; return p; }
      return pt(side * half, p.z);
    });
    for (const p of placed) {
      if (prev && Math.abs(p.x - prev.x) > W / 2) {
        const pu = pt(p.x + (p.x > prev.x ? -W : W), p.z); // p unwrapped next to prev
        const edge = pu.x > half ? half : -half;
        const t = (edge - prev.x) / (pu.x - prev.x);
        const zEdge = prev.z + (pu.z - prev.z) * t;
        cur.push(pt(edge, zEdge));
        segments.push(cur);
        cur = [pt(-edge, zEdge)];
        wraps++;
      }
      cur.push(p);
      prev = p;
    }
    if (cur.length) segments.push(cur);
    return { segments, km: polyKm(segments), wraps, ...(wraps ? { note: "The route crosses the east-west seam and re-enters on the other side." } : {}) };
  }
  if (model === "bipolar") {
    const segments: Plane[][] = [];
    let cur: Plane[] = [];
    let jumped = false;
    for (const q of points) {
      const p = m.toPlane(q.lat, q.lon, s);
      if (cur.length && cur[cur.length - 1]!.sheet !== p.sheet) {
        segments.push(cur);
        cur = [];
        jumped = true;
      }
      cur.push(p);
    }
    if (cur.length) segments.push(cur);
    return { segments, km: polyKm(segments), wraps: 0, ...(jumped ? { note: "The route passes between the two discs; the map draws no line between them." } : {}) };
  }
  const seg = points.map((q) => m.toPlane(q.lat, q.lon, s));
  return { segments: [seg], km: polyKm([seg]), wraps: 0 };
}
