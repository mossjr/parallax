// Mouse picking without the GPU: the earth's vertices are moved in a shader, so a CPU raycast against the mesh would be wrong.
// Instead intersect the ray with the analytic shape: the unit sphere (globe) or the y=0 plane inside the disc (flat).
import { DEG, discToLatLon, discRadiusFor, globeToLatLon, type Vec3 } from "./projection";

export interface LatLon {
  lat: number;
  lon: number;
}

/** First intersection of a ray with a sphere of `radius` at the origin, or null. Direction need not be normalised. */
export function pickGlobe(origin: Vec3, dir: Vec3, radius: number): LatLon | null {
  const l = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const d = { x: dir.x / l, y: dir.y / l, z: dir.z / l };
  const b = origin.x * d.x + origin.y * d.y + origin.z * d.z;
  const c = origin.x ** 2 + origin.y ** 2 + origin.z ** 2 - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  if (t < 0) return null;
  return globeToLatLon({ x: origin.x + d.x * t, y: origin.y + d.y * t, z: origin.z + d.z * t });
}

/** Intersection of a ray with the flat disc (y = 0, radius PI * globeRadius), or null when it misses the disc or points away from it. */
export function pickDisc(origin: Vec3, dir: Vec3, globeRadius: number): LatLon | null {
  if (Math.abs(dir.y) < 1e-9) return null;
  const t = -origin.y / dir.y;
  if (t < 0) return null;
  const p = { x: origin.x + dir.x * t, y: 0, z: origin.z + dir.z * t };
  if (Math.hypot(p.x, p.z) > discRadiusFor(globeRadius)) return null;
  return discToLatLon(p, globeRadius);
}

/** Camera field of view helper used by tests and the HUD: angular size in degrees of an object of a given size and distance. */
export const angularSizeDeg = (size: number, distance: number): number => 2 * Math.atan(size / (2 * distance)) / DEG;
