// The engine's view of a flat map (ARCHITECTURE 6.11.5, D61). The core's registry (src/core/flat-models.ts, 6.11.1) owns the maths of each map; the engine needs only
// this much of it: where a ground point is on the plane, which point of the plane is under a ray, what the map's edge looks like and how its scale follows the shared
// match latitude. The registry's `FlatModel` satisfies `FlatMapSurface` as it is written in 6.11.1, so wiring it in is a plain assignment.
//
// The morph. Today's vertex shader unrolls the globe into the monopole disc ("umbrella", 4.3). Another map is reached from the same unrolling by
//   p(t) = U(t) + t * (T - U(1))
// where U is the umbrella position (the disc's scale k applied as now), U(1) is where the umbrella ends (c * radial * k) and T is the target on the map. For the
// monopole T equals U(1), the offset is zero and nothing about the existing morph, its golden tests or the disc-scale tests changes. This file is the CPU twin of the
// shader's offset: tests/flat-map.test.ts pins both ends (t = 0 is the globe, t = 1 is exactly the map's own point).

import { morphPosition, type V3 } from "./morph";

export type MapExtent = "disc" | "two-discs" | "strip" | "open";

export interface PlanePoint {
  x: number;
  z: number;
  /** 0 except on the bi-polar map's second (southern) centre. */
  sheet: 0 | 1;
}

export interface FlatMapSurface {
  id: string;
  /** What the edge of the map is: one rim, two rims, a strip with free east and west edges, or no edge (the plane goes on). */
  extent: MapExtent;
  /** Scene units (1 = one Earth radius) for the scale s. The scale is linear in each axis (see axisScale). */
  toPlane(lat: number, lon: number, s: number): PlanePoint;
  /** The place under a plane point, or null outside the map. */
  fromPlane(p: PlanePoint, s: number): { lat: number; lon: number } | null;
  /** The map's own scale for the shared match latitude (the monopole: sin(c0)/c0; the periodic map: cos(phi0)). */
  scaleOf(matchLatDeg: number): number;
}

/** Whether this map is exactly the umbrella's end (monopole, and the infinite plane which differs only in its edge): the shader then adds no offset at all. */
export const isUmbrellaMap = (m: FlatMapSurface | null): boolean => m === null || m.id === "monopole" || m.id === "plane";

/** The umbrella's own scale (the disc's k) belongs to the maps that are made of discs; the periodic rectangle unrolls at 1. */
export const umbrellaScale = (m: FlatMapSurface | null, s: number): number => (m === null || m.extent !== "strip" ? s : 1);

/**
 * The map's scale is linear in each axis, so one baking at s = 1 serves every s: x(s) = sx * x(1) and z(s) = sz * z(1). Read sx and sz off one probe place with
 * both coordinates away from zero (the monopole gives (s, s), the periodic rectangle (s, 1)).
 */
export function axisScale(m: FlatMapSurface, s: number): [number, number] {
  const a = m.toPlane(30, 60, 1);
  const b = m.toPlane(30, 60, s);
  const sx = Math.abs(a.x) > 1e-9 ? b.x / a.x : 1;
  const sz = Math.abs(a.z) > 1e-9 ? b.z / a.z : 1;
  return [sx, sz];
}

/** The targets of every mesh vertex at s = 1, interleaved (x, z). `colat` and `lon` are the mesh's own attributes; the second copy of the equator row (sheet 1) is nudged below it. */
export function bakeTargets(m: FlatMapSurface, colat: ArrayLike<number>, lon: ArrayLike<number>, southCopy?: (i: number) => boolean, out?: Float32Array): Float32Array {
  const n = colat.length;
  const r = out && out.length >= n * 2 ? out : new Float32Array(n * 2);
  const DEG = 180 / Math.PI;
  for (let i = 0; i < n; i++) {
    let lat = 90 - colat[i]! * DEG;
    if (southCopy?.(i)) lat -= 1e-7; // the duplicate vertices on the cut belong to the other side of it
    const p = m.toPlane(lat, lon[i]! * DEG, 1);
    r[i * 2] = p.x;
    r[i * 2 + 1] = p.z;
  }
  return r;
}

export interface MapBounds {
  cx: number;
  cz: number;
  /** Largest distance from (cx, cz) to a point of the map at s = 1. */
  radius: number;
}

/** The centre and radius of the map's picture from a baked target array (s = 1) at the per-axis scale (sx, sz), for the camera's framing. */
export function boundsOf(targets: Float32Array, sx = 1, sz = 1): MapBounds {
  let x0 = Infinity,
    x1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity;
  for (let i = 0; i < targets.length; i += 2) {
    const x = targets[i]! * sx;
    const z = targets[i + 1]! * sz;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  let r = 0;
  for (let i = 0; i < targets.length; i += 2) r = Math.max(r, Math.hypot(targets[i]! * sx - cx, targets[i + 1]! * sz - cz));
  return { cx, cz, radius: r };
}

/**
 * Where a ground point is at morph t on the active map (CPU twin of the vertex shader). `m` null is the monopole. Sheet 1 only matters at exactly the equator.
 * `s` is the map's scale (what the stage eases), `blend` the 0 to 1 hand-over from `from` to `m` while the selector changes (6.11.5), `from` null meaning "same as m".
 */
export function mapSurfacePoint(lat: number, lon: number, t: number, m: FlatMapSurface | null, s: number, out: V3 = { x: 0, y: 0, z: 0 }, from: FlatMapSurface | null = null, blend = 1): V3 {
  const ku = umbrellaScale(m, s);
  const u = morphPosition(lat, lon, t, ku);
  out.x = u.x;
  out.y = u.y;
  out.z = u.z;
  const hold = from !== null && blend < 1;
  if (t === 0 || (isUmbrellaMap(m) && (!hold || isUmbrellaMap(from)))) {
    return out;
  }
  // U(1): where the umbrella ends, at the umbrella's own scale
  const u1 = morphPosition(lat, lon, 1, ku);
  const tgt = (map: FlatMapSurface | null): { x: number; z: number } => {
    if (map === null) return { x: u1.x, z: u1.z };
    const [sx, sz] = axisScale(map, s);
    const p = map.toPlane(lat, lon, 1);
    return { x: p.x * sx, z: p.z * sz };
  };
  const b = tgt(m);
  let tx = b.x;
  let tz = b.z;
  if (hold) {
    const a = tgt(from);
    tx = a.x + (b.x - a.x) * blend;
    tz = a.z + (b.z - a.z) * blend;
  }
  out.x += t * (tx - u1.x);
  out.z += t * (tz - u1.z);
  return out;
}

/** The place under a point of the plane (null outside the map), for picking: the map's own inverse at its scale. */
export function pickMapPlane(m: FlatMapSurface, x: number, z: number, s: number): { lat: number; lon: number } | null {
  const [sx, sz] = axisScale(m, s);
  const px = sx === 0 ? x : x / sx;
  const pz = sz === 0 ? z : z / sz;
  // the sheet: the map reports it from the point itself where it matters; try both (the first inside the map wins)
  return m.fromPlane({ x: px, z: pz, sheet: 0 }, 1) ?? m.fromPlane({ x: px, z: pz, sheet: 1 }, 1);
}
