import * as THREE from "three";
import { RECTILINEAR_MAX_DEG, angleFromRadius, clampHFov, fisheyeBlend, radiusFromAngle } from "../core/lens";

// The lens maths the picture, the labels and the HUD all share (ARCHITECTURE 5.9). Up to 104.25 degrees the picture is an ordinary
// perspective camera. Above that it is drawn by rendering the scene onto the faces of a cube round the viewer and resampling them through
//   theta(r) = (1 - w) * atan(r * tan(h/2)) + w * r * (h/2)       (core/lens.ts: angleFromRadius)
// so a direction in the sky lands on exactly one pixel whichever path drew it. "Look space" below is the look camera's own space:
// x right, y up, -z the way it looks (the same as a three.js camera).

const DEG = Math.PI / 180;

/** True when the picture needs the cube path (the lens is wider than flat perspective can draw). */
export const usesFisheye = (hDeg: number): boolean => clampHFov(hDeg) > RECTILINEAR_MAX_DEG + 1e-9;

/** Faces overlap a little so the resampling never reads past an edge. 1 + PAD is tan of half the face's field of view. */
export const FACE_PAD = 0.02;
export const FACE_FOV_DEG = (2 * Math.atan(1 + FACE_PAD)) / DEG;

/** The six faces, named by the way each one looks in look space. */
export const FACE_NAMES = ["front", "left", "right", "up", "down", "back"] as const;
export type FaceIndex = 0 | 1 | 2 | 3 | 4 | 5;

/**
 * Orientation of each face camera relative to the look camera: columns are the face's right, up and "back" axes in look space.
 * They are right handed (right x up = back), and the shader in stage.ts uses the same table written out as arithmetic.
 */
const FACE_AXES: ReadonlyArray<readonly [readonly number[], readonly number[], readonly number[]]> = [
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]], // front
  [[0, 0, -1], [0, 1, 0], [1, 0, 0]], // left
  [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], // right
  [[-1, 0, 0], [0, 0, -1], [0, -1, 0]], // up
  [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], // down
  [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], // back
];

const _m = new THREE.Matrix4();
/** The rotation of face `i` relative to the look camera (multiply the look camera's quaternion by this). */
export function faceQuaternion(i: number, out = new THREE.Quaternion()): THREE.Quaternion {
  const [r, u, b] = FACE_AXES[i]!;
  _m.makeBasis(new THREE.Vector3(r[0], r[1], r[2]), new THREE.Vector3(u[0], u[1], u[2]), new THREE.Vector3(b[0], b[1], b[2]));
  return out.setFromRotationMatrix(_m);
}

/** Which face a look-space direction falls on, and where on it (s, t in -1..1 across the face's 90 degrees, before the padding). */
export function faceOf(dx: number, dy: number, dz: number, out: { face: FaceIndex; s: number; t: number }): void {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const az = Math.abs(dz);
  if (ax >= ay && ax >= az) {
    if (dx > 0) {
      out.face = 2;
      out.s = dz / dx;
      out.t = dy / dx;
    } else {
      out.face = 1;
      out.s = dz / dx;
      out.t = dy / -dx;
    }
  } else if (ay >= az) {
    if (dy > 0) {
      out.face = 3;
      out.s = -dx / dy;
      out.t = -dz / dy;
    } else {
      out.face = 4;
      out.s = dx / dy;
      out.t = -dz / dy;
    }
  } else if (dz < 0) {
    out.face = 0;
    out.s = dx / -dz;
    out.t = dy / -dz;
  } else {
    out.face = 5;
    out.s = -dx / dz;
    out.t = dy / dz;
  }
}

/** Look-space direction of a screen point. (px, py) are in units of the HALF WIDTH from the centre (x right, y up). Null beyond 180 degrees. */
export function directionAt(px: number, py: number, hDeg: number, out = new THREE.Vector3()): THREE.Vector3 | null {
  const r = Math.hypot(px, py);
  const theta = angleFromRadius(r, hDeg) * DEG;
  if (theta >= Math.PI) return null;
  const sin = Math.sin(theta);
  const k = r > 1e-12 ? sin / r : 0;
  return out.set(px * k, py * k, -Math.cos(theta));
}

/** Which faces the picture needs, found by sampling a grid of screen points (the back face is rarely needed). */
export function neededFaces(hDeg: number, aspect: number, grid = 41): boolean[] {
  const need = [false, false, false, false, false, false];
  const d = new THREE.Vector3();
  const f = { face: 0 as FaceIndex, s: 0, t: 0 };
  for (let i = 0; i < grid; i++) {
    for (let j = 0; j < grid; j++) {
      const px = (i / (grid - 1)) * 2 - 1;
      const py = ((j / (grid - 1)) * 2 - 1) / aspect;
      if (!directionAt(px, py, hDeg, d)) continue;
      faceOf(d.x, d.y, d.z, f);
      need[f.face] = true;
    }
  }
  return need;
}

/**
 * Where a look-space direction lands on the screen, in normalised device coordinates (-1..1 both ways), by the lens's own mapping.
 * Returns false when the direction is outside what the picture can show (behind a flat-perspective camera, beyond 180 degrees).
 */
export function screenOf(dx: number, dy: number, dz: number, hDeg: number, aspect: number, out: { x: number; y: number }): boolean {
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-12) return false;
  const cos = -dz / len;
  const theta = Math.acos(Math.max(-1, Math.min(1, cos))) / DEG;
  const r = radiusFromAngle(theta, hDeg);
  if (!Number.isFinite(r)) return false;
  const lat = Math.hypot(dx, dy);
  const ux = lat > 1e-12 ? dx / lat : 0;
  const uy = lat > 1e-12 ? dy / lat : 0;
  out.x = r * ux;
  out.y = r * uy * aspect; // r is a fraction of the half WIDTH, so the vertical NDC is scaled by the shape of the picture
  return true;
}

/** Fragment shader of the resampling pass: pixel -> angle -> direction -> face -> texel. The same arithmetic as directionAt and faceOf. */
export const FISHEYE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uF0; uniform sampler2D uF1; uniform sampler2D uF2;
  uniform sampler2D uF3; uniform sampler2D uF4; uniform sampler2D uF5;
  uniform float uAspect;   // width / height
  uniform float uHalfRad;  // h / 2 in radians
  uniform float uBlend;    // w
  uniform float uPad;
  varying vec2 vUv;
  const float PI = 3.14159265358979;
  vec4 face(int i, vec2 st) {
    vec2 uv = 0.5 + 0.5 * st / (1.0 + uPad);
    if (i == 0) return texture2D(uF0, uv);
    if (i == 1) return texture2D(uF1, uv);
    if (i == 2) return texture2D(uF2, uv);
    if (i == 3) return texture2D(uF3, uv);
    if (i == 4) return texture2D(uF4, uv);
    return texture2D(uF5, uv);
  }
  void main() {
    vec2 p = (vUv * 2.0 - 1.0) * vec2(1.0, 1.0 / uAspect);   // units of the half width
    float r = length(p);
    float theta = (1.0 - uBlend) * atan(r * tan(uHalfRad)) + uBlend * r * uHalfRad;
    if (theta >= PI) { gl_FragColor = vec4(0.027, 0.035, 0.051, 1.0); return; }
    float k = r > 1e-6 ? sin(theta) / r : 0.0;
    vec3 d = vec3(p * k, -cos(theta));
    vec3 a = abs(d);
    vec2 st; int f;
    if (a.x >= a.y && a.x >= a.z) {
      if (d.x > 0.0) { f = 2; st = vec2(d.z / d.x, d.y / d.x); } else { f = 1; st = vec2(d.z / d.x, d.y / -d.x); }
    } else if (a.y >= a.z) {
      if (d.y > 0.0) { f = 3; st = vec2(-d.x / d.y, -d.z / d.y); } else { f = 4; st = vec2(d.x / d.y, -d.z / d.y); }
    } else if (d.z < 0.0) { f = 0; st = vec2(d.x / -d.z, d.y / -d.z); }
    else { f = 5; st = vec2(-d.x / d.z, d.y / d.z); }
    gl_FragColor = vec4(face(f, st).rgb, 1.0);
  }
`;
export const FISHEYE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export { fisheyeBlend };
