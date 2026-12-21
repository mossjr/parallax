// CPU twin of the earth's vertex shader (ARCHITECTURE 4.3). The surface "unrolls like an umbrella": every meridian keeps its length
// c (arc length from the pole) at every t, while its curvature falls from 1 (globe) to 0 (disc). t = 0 is the unit sphere, t = 1 is the
// disc of radius PI in the plane y = 0. The shader and these functions must agree: tests/morph.test.ts pins them to the golden values.
//
// Scene axes: +Y is north (the pole, and the centre of the disc), longitude 0 faces +Z, longitude 90E faces +X.

export interface V3 {
  x: number;
  y: number;
  z: number;
}

const DEG = Math.PI / 180;
const EPS = 1e-4;

const sinc = (a: number): number => (Math.abs(a) < EPS ? 1 - (a * a) / 6 : Math.sin(a) / a);
const oneMinusCosOverA = (a: number): number => (Math.abs(a) < EPS ? a / 2 : (1 - Math.cos(a)) / a);

export interface MorphFrame {
  position: V3;
  east: V3;
  north: V3;
  up: V3;
}

/**
 * The surface frame at morph t. `k` is the disc scale (ARCHITECTURE 6.10): the disc's x and z are scaled by mix(1, k, t), exactly as the earth shader does,
 * and the frame's directions follow (the normal leans toward +y where the surface is stretched). k = 1 is the unscaled shape, bit for bit.
 */
export function morphFrame(latDeg: number, lonDeg: number, t: number, out?: MorphFrame, k = 1): MorphFrame {
  const c = (90 - latDeg) * DEG;
  const lon = lonDeg * DEG;
  const a = (1 - t) * c;
  const rho = c * sinc(a);
  const yRel = c * oneMinusCosOverA(a);
  const rx = Math.sin(lon);
  const rz = Math.cos(lon);
  const sa = Math.sin(a);
  const ca = Math.cos(a);
  const f = out ?? { position: { x: 0, y: 0, z: 0 }, east: { x: 0, y: 0, z: 0 }, north: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 0, z: 0 } };
  const ds = k === 1 ? 1 : 1 - t + t * k;
  f.position.x = rho * ds * rx;
  f.position.y = 1 - t - yRel;
  f.position.z = rho * ds * rz;
  if (ds === 1) {
    f.up.x = sa * rx;
    f.up.y = ca;
    f.up.z = sa * rz;
    f.north.x = -ca * rx;
    f.north.y = sa;
    f.north.z = -ca * rz;
  } else {
    // the meridian's tangent toward the pole is (-cos a * ds, sin a) in (radial, y); the normal is perpendicular to it
    const nl = Math.hypot(sa, ca * ds);
    f.up.x = (sa / nl) * rx;
    f.up.y = (ca * ds) / nl;
    f.up.z = (sa / nl) * rz;
    const tl = Math.hypot(ca * ds, sa);
    f.north.x = (-ca * ds / tl) * rx;
    f.north.y = sa / tl;
    f.north.z = (-ca * ds / tl) * rz;
  }
  f.east.x = Math.cos(lon);
  f.east.y = 0;
  f.east.z = -Math.sin(lon);
  return f;
}

export const morphPosition = (latDeg: number, lonDeg: number, t: number, k = 1): V3 => morphFrame(latDeg, lonDeg, t, undefined, k).position;

/** Largest distance from the origin of any point on the surface at morph t, sampled along one meridian (the shape is symmetric about Y). */
export function morphRadius(t: number, samples = 48, discScale = 1): number {
  let r = 0;
  const s = (1 - t) + t * discScale; // Demo 4 scales the disc's x and z by this (1 = the usual disc)
  for (let i = 0; i <= samples; i++) {
    const c = (i / samples) * Math.PI;
    const a = (1 - t) * c;
    const rho = c * sinc(a) * s;
    const y = 1 - t - c * oneMinusCosOverA(a);
    r = Math.max(r, Math.hypot(rho, y));
  }
  return r;
}

/**
 * Radius of the whole model at morph t on another flat map, for framing (6.11.5): the umbrella's radius, or the way to the farthest point of the map's picture
 * (its centre's distance plus its own radius), whichever is larger, blended with the morph.
 */
export function mapModelRadius(t: number, umbrella: number, box: { cx: number; cz: number; radius: number }): number {
  const flat = Math.hypot(box.cx, box.cz) + box.radius;
  return Math.max(umbrella, (1 - t) + t * flat);
}

/** Radius of the disc rim and of the whole model at t, for framing. */
export const DISC_RADIUS = Math.PI;
