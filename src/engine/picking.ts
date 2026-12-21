// Mouse picking without the GPU: the vertices move in a shader, so a CPU raycast against the mesh would be wrong. Intersect the ray with the
// analytic shape instead: the unit sphere at morph 0, the y = 0 plane inside radius PI at morph 1. Anything in between is not pickable.
import type { LatLon } from "./flight";
import type { V3 } from "./morph";
import { isUmbrellaMap, pickMapPlane, type FlatMapSurface } from "./flatMap";

const DEG = 180 / Math.PI;

export function pickSphere(origin: V3, dir: V3): LatLon | null {
  const l = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const d = { x: dir.x / l, y: dir.y / l, z: dir.z / l };
  const b = origin.x * d.x + origin.y * d.y + origin.z * d.z;
  const c = origin.x ** 2 + origin.y ** 2 + origin.z ** 2 - 1;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  if (t < 0) return null;
  const p = { x: origin.x + d.x * t, y: origin.y + d.y * t, z: origin.z + d.z * t };
  return { lat: Math.asin(Math.max(-1, Math.min(1, p.y))) * DEG, lon: Math.atan2(p.x, p.z) * DEG };
}

/** `k` is the disc scale of Demo 4 (1 = the usual disc): the disc's radius is PI * k, and a place at colatitude c sits at distance k * c from the centre. */
export function pickDisc(origin: V3, dir: V3, k = 1): LatLon | null {
  if (Math.abs(dir.y) < 1e-9) return null;
  const t = -origin.y / dir.y;
  if (t < 0) return null;
  const x = origin.x + dir.x * t;
  const z = origin.z + dir.z * t;
  const rho = Math.hypot(x, z) / k;
  if (rho > Math.PI) return null;
  return { lat: 90 - rho * DEG, lon: rho < 1e-9 ? 0 : Math.atan2(x, z) * DEG };
}

/** Another flat map (6.11.5): the ray meets the plane y = 0, and the map's own inverse says which place is there (null outside the map). `s` is the map's scale. */
export function pickMap(origin: V3, dir: V3, map: FlatMapSurface, s: number): LatLon | null {
  if (Math.abs(dir.y) < 1e-9) return null;
  const t = -origin.y / dir.y;
  if (t < 0) return null;
  return pickMapPlane(map, origin.x + dir.x * t, origin.z + dir.z * t, s);
}

/** Which place is under the ray, or null while morphing or off the model. `map` is the flat map showing (null or an umbrella map is today's disc). */
export function pickSurface(origin: V3, dir: V3, morph: number, discScale = 1, map: FlatMapSurface | null = null): LatLon | null {
  if (morph <= 0.001) return pickSphere(origin, dir);
  if (morph >= 0.999) return isUmbrellaMap(map) ? pickDisc(origin, dir, discScale) : pickMap(origin, dir, map!, discScale);
  return null;
}
