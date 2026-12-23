// Demo 10, "Relative to...": the pure part of the picture (no three.js, no DOM), so a test can call it headless (ARCHITECTURE 6.14.2, 6.14.3).
//   scale   one mapping from kilometres to scene units for the hierarchy offsets (Sun to Earth, Earth to Moon) and the body radii: Schematic (default) or True scale. Directions never change with it.
//   pose    a frame as a rigid pose of the world group: an origin in scene units and a rotation whose rows put the frame's x on screen-right, its z (up) on screen-up and its -y toward the viewer.
//   blend   the 0.5 s ease between two poses: the origin by linear interpolation, the rotation by quaternion slerp, so the move is continuous whatever the two frames.
// Everything the module draws is in ECL axes (x toward the equinox, z the ecliptic's north pole); the world group's matrix does the permutation into three.js's Y-up axes.
import type { Vec3 } from "../../contracts/core";
import { AU_KM, EARTH_EQUATORIAL_RADIUS_KM, MOON_MEAN_DISTANCE_KM, MOON_RADIUS_KM, SUN_RADIUS_KM, TRUE_SCALE, frameBasis, type Bodies, type RelativeFrame, type SceneInEcl } from "../../core/relative";

export type ScaleId = "schematic" | "true";

/** Schematic: the Earth and the Moon are in true size ratio; the Moon's distance is 6 Earth radii, the Earth's orbit 80, the Sun's radius 9 (6.14.2). True scale: one unit is one Earth equatorial radius, 6,378.137 km. */
export const SCHEMATIC = Object.freeze({ moonDistance: 6, orbitRadius: 80, sunRadius: 9, moonRadius: MOON_RADIUS_KM / EARTH_EQUATORIAL_RADIUS_KM, earthRadius: 1 });

export interface ScaleMap {
  id: ScaleId;
  /** An offset of the Earth from the Sun (ECL km) in scene units. */
  sunToEarth(km: Vec3): Vec3;
  /** An offset of the Moon from the Earth (ECL km) in scene units. */
  earthToMoon(km: Vec3): Vec3;
  sunRadius: number;
  earthRadius: number;
  moonRadius: number;
  /** The mean distances in scene units: the Earth's orbit and the Moon's. */
  orbitRadius: number;
  moonDistance: number;
}

const len = (a: readonly number[]): number => Math.hypot(a[0]!, a[1]!, a[2]!);
const scaleBy = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];

export function scaleMap(id: ScaleId): ScaleMap {
  if (id === "true") {
    const k = 1 / EARTH_EQUATORIAL_RADIUS_KM;
    return {
      id, sunToEarth: (km) => scaleBy(km, k), earthToMoon: (km) => scaleBy(km, k),
      sunRadius: TRUE_SCALE.equatorial.sunRadius, earthRadius: 1, moonRadius: TRUE_SCALE.equatorial.moonRadius,
      orbitRadius: TRUE_SCALE.equatorial.sunDistance, moonDistance: TRUE_SCALE.equatorial.moonDistance,
    };
  }
  return {
    id,
    // the true ratio to the mean distance is kept (the orbit is the true ellipse, the Moon's distance varies by about 6 percent)
    sunToEarth: (km) => scaleBy(km, SCHEMATIC.orbitRadius / AU_KM),
    earthToMoon: (km) => scaleBy(km, SCHEMATIC.moonDistance / MOON_MEAN_DISTANCE_KM),
    sunRadius: SCHEMATIC.sunRadius, earthRadius: 1, moonRadius: SCHEMATIC.moonRadius,
    orbitRadius: SCHEMATIC.orbitRadius, moonDistance: SCHEMATIC.moonDistance,
  };
}

/** The positions in scene units, ECL axes, centre the Sun. The observer stands on the Earth's surface (radius 1), along the place's local up. */
export interface ScenePositions { sun: Vec3; earth: Vec3; moon: Vec3; observer: Vec3 }
export function scenePositions(g: SceneInEcl, map: ScaleMap): ScenePositions {
  const b: Bodies = g.bodies;
  const earth = map.sunToEarth([b.earth[0] - b.sun[0], b.earth[1] - b.sun[1], b.earth[2] - b.sun[2]]);
  const moon = add3(earth, map.earthToMoon([b.moon[0] - b.earth[0], b.moon[1] - b.earth[1], b.moon[2] - b.earth[2]]));
  const observer = add3(earth, scaleBy(g.observer.up as Vec3, map.earthRadius));
  return { sun: [0, 0, 0], earth, moon, observer };
}
const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/* ------------------------------------------------------------------ poses */

/** Rows of the rotation: screen-right, screen-up and toward-the-viewer as unit vectors in ECL. A point p (ECL, scene units) is drawn at R (p - origin). */
export interface Pose { origin: Vec3; right: Vec3; up: Vec3; toward: Vec3 }

/** The frame's pose: its origin in scene units (the focus body, so the focus is always at the screen's origin) and its basis from the core (frameBasis, ECL unit vectors). */
export function framePose(frame: RelativeFrame, g: SceneInEcl, pos: ScenePositions): Pose {
  const b = frameBasis(frame, g);
  const origin = frame === "sun" ? pos.sun : frame === "you" ? pos.observer : frame === "moon" ? pos.moon : pos.earth;
  return { origin, right: b.x, up: b.z, toward: [-b.y[0], -b.y[1], -b.y[2]] };
}

export type Quat = readonly [number, number, number, number]; // x, y, z, w
/** The unit quaternion of the rotation whose ROWS are a, b, c (a proper rotation). */
export function quatOfRows(a: Vec3, b: Vec3, c: Vec3): Quat {
  const m00 = a[0], m01 = a[1], m02 = a[2], m10 = b[0], m11 = b[1], m12 = b[2], m20 = c[0], m21 = c[1], m22 = c[2];
  const tr = m00 + m11 + m22;
  let x: number, y: number, z: number, w: number;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = 0.25 * s; x = (m21 - m12) / s; y = (m02 - m20) / s; z = (m10 - m01) / s; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; w = (m21 - m12) / s; x = 0.25 * s; y = (m01 + m10) / s; z = (m02 + m20) / s; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; w = (m02 - m20) / s; x = (m01 + m10) / s; y = 0.25 * s; z = (m12 + m21) / s; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; w = (m10 - m01) / s; x = (m02 + m20) / s; y = (m12 + m21) / s; z = 0.25 * s; }
  const n = Math.hypot(x, y, z, w);
  return [x / n, y / n, z / n, w / n];
}
export const poseQuat = (p: Pose): Quat => quatOfRows(p.right, p.up, p.toward);
export function slerp(a: Quat, b: Quat, t: number): Quat {
  let [bx, by, bz, bw] = b;
  let cos = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  if (cos < 0) { cos = -cos; bx = -bx; by = -by; bz = -bz; bw = -bw; }
  let ka: number, kb: number;
  if (cos > 0.9995) { ka = 1 - t; kb = t; }
  else { const th = Math.acos(cos), s = Math.sin(th); ka = Math.sin((1 - t) * th) / s; kb = Math.sin(t * th) / s; }
  const x = ka * a[0] + kb * bx, y = ka * a[1] + kb * by, z = ka * a[2] + kb * bz, w = ka * a[3] + kb * bw;
  const n = Math.hypot(x, y, z, w);
  return [x / n, y / n, z / n, w / n];
}
/** Rows of the rotation of a unit quaternion. */
export function rowsOfQuat(q: Quat): { right: Vec3; up: Vec3; toward: Vec3 } {
  const [x, y, z, w] = q;
  return {
    right: [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    up: [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    toward: [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  };
}
export const smoothstep = (s: number): number => { const t = Math.max(0, Math.min(1, s)); return t * t * (3 - 2 * t); };

/** The pose between two poses at s in 0..1 (s = 0 is exactly `a`, s = 1 exactly `b`). */
export function blendPose(a: Pose, b: Pose, s: number): Pose {
  if (s <= 0) return a;
  if (s >= 1) return b;
  const k = smoothstep(s);
  const q = slerp(poseQuat(a), poseQuat(b), k), r = rowsOfQuat(q);
  return { origin: [a.origin[0] + (b.origin[0] - a.origin[0]) * k, a.origin[1] + (b.origin[1] - a.origin[1]) * k, a.origin[2] + (b.origin[2] - a.origin[2]) * k], ...r };
}

/** The world group's matrix, column-major 4x4 (three.js's `Matrix4.fromArray`): p -> R (p - origin), the rows being right, up, toward. In the three.js scene X is right, Y is up, Z is toward the viewer. */
export function poseMatrix(p: Pose): number[] {
  const { right: r, up: u, toward: t, origin: o } = p;
  const d = (v: Vec3): number => -(v[0] * o[0] + v[1] * o[1] + v[2] * o[2]);
  return [r[0], u[0], t[0], 0, r[1], u[1], t[1], 0, r[2], u[2], t[2], 0, d(r), d(u), d(t), 1];
}
/** A point (ECL, scene units) as the world matrix draws it. */
export function applyPose(p: Pose, v: Vec3): Vec3 {
  const x = v[0] - p.origin[0], y = v[1] - p.origin[1], z = v[2] - p.origin[2];
  return [p.right[0] * x + p.right[1] * y + p.right[2] * z, p.up[0] * x + p.up[1] * y + p.up[2] * z, p.toward[0] * x + p.toward[1] * y + p.toward[2] * z];
}
/** A direction (unit vector in ECL) as the world matrix draws it (no shift). */
export function applyPoseDir(p: Pose, v: Vec3): Vec3 {
  return [p.right[0] * v[0] + p.right[1] * v[1] + p.right[2] * v[2], p.up[0] * v[0] + p.up[1] * v[1] + p.up[2] * v[2], p.toward[0] * v[0] + p.toward[1] * v[1] + p.toward[2] * v[2]];
}

/** The angle at a body between two other bodies, degrees, from scene positions (the scale-dependent version, used only by tests: no screen reads it). */
export function angleAtDeg(at: Vec3, a: Vec3, b: Vec3): number {
  const u = [a[0] - at[0], a[1] - at[1], a[2] - at[2]], v = [b[0] - at[0], b[1] - at[1], b[2] - at[2]];
  const dot = u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!;
  const cx = u[1]! * v[2]! - u[2]! * v[1]!, cy = u[2]! * v[0]! - u[0]! * v[2]!, cz = u[0]! * v[1]! - u[1]! * v[0]!;
  return (Math.atan2(len([cx, cy, cz]), dot) * 180) / Math.PI;
}

/** The Earth's orbit as a sampled ring in scene units about the Sun; `exaggerate` stretches the distance from the mean by that factor (the "Orbit shape" toggle: the true ellipse is almost a circle). */
export function orbitRing(pointsKm: readonly Vec3[], map: ScaleMap, exaggerate = 1): Vec3[] {
  return pointsKm.map((p) => {
    const q = map.sunToEarth(p);
    if (exaggerate === 1) return q;
    const r = len(q), k = (map.orbitRadius + exaggerate * (r - map.orbitRadius)) / r;
    return scaleBy(q, k);
  });
}

export { SUN_RADIUS_KM };
