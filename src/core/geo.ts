// Geometry shared by both models, in "scene units" (one unit = one Earth radius). Axes and formulas are ARCHITECTURE.md section 4.1 to 4.4.
//   +Y is north. Longitude 0 faces +Z, longitude 90 E faces +X. Right-handed: east x north = up.
//   globe:  (cos(lat) * r(lon), sin(lat))        r(lon) = (sin lon, 0, cos lon)
//   disc:   (c * r(lon), 0)                       c = 90 - lat in radians: azimuthal equidistant from the north pole
//   morph:  the sphere "unrolls": every meridian keeps its length c at every t (the formulas are in surfacePoint below).
import type { LatLon, SurfaceFrame, Vec3 } from "../contracts/core";

export const EARTH_RADIUS_KM = 6371.0088;
export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;

export const norm360 = (d: number): number => ((d % 360) + 360) % 360;
export const norm180 = (d: number): number => norm360(d + 180) - 180;
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

const sinc = (a: number): number => (Math.abs(a) < 1e-6 ? 1 - (a * a) / 6 : Math.sin(a) / a);
/** (1 - cos a) / a, which tends to a / 2 as a -> 0. */
const versOverA = (a: number): number => (Math.abs(a) < 1e-6 ? a / 2 : (1 - Math.cos(a)) / a);

export function globePoint(latDeg: number, lonDeg: number): Vec3 {
  const p = latDeg * DEG;
  const l = lonDeg * DEG;
  return [Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l)];
}

export function discPoint(latDeg: number, lonDeg: number): Vec3 {
  const c = (90 - latDeg) * DEG;
  const l = lonDeg * DEG;
  return [c * Math.sin(l), 0, c * Math.cos(l)];
}

/** t = 0 is the sphere, t = 1 is the disc. Meridian arc length (pole to the point) is c at every t. */
export function surfacePoint(latDeg: number, lonDeg: number, t: number): Vec3 {
  const c = (90 - latDeg) * DEG;
  const l = lonDeg * DEG;
  const a = (1 - t) * c;
  const rho = c * sinc(a);
  const yRel = c * versOverA(a);
  return [rho * Math.sin(l), 1 - t - yRel, rho * Math.cos(l)];
}

/** Outward normal of the morphed surface (analytic). */
export function surfaceNormal(latDeg: number, lonDeg: number, t: number): Vec3 {
  const a = (1 - t) * (90 - latDeg) * DEG;
  const l = lonDeg * DEG;
  return [Math.sin(a) * Math.sin(l), Math.cos(a), Math.sin(a) * Math.cos(l)];
}

/** East, north and up at a point on the morphed surface. East is unchanged by the morph; north is toward the pole. */
export function surfaceFrame(latDeg: number, lonDeg: number, t: number): SurfaceFrame {
  const a = (1 - t) * (90 - latDeg) * DEG;
  const l = lonDeg * DEG;
  return {
    origin: surfacePoint(latDeg, lonDeg, t),
    east: [Math.cos(l), 0, -Math.sin(l)],
    north: [-Math.cos(a) * Math.sin(l), Math.sin(a), -Math.cos(a) * Math.cos(l)],
    up: [Math.sin(a) * Math.sin(l), Math.cos(a), Math.sin(a) * Math.cos(l)],
  };
}

/**
 * Smallest sphere centred on the Y axis that contains the whole morphed surface (it is a surface of revolution, so its profile along
 * one meridian decides). For camera framing during the morph.
 */
export function morphBounds(t: number): { center: Vec3; radius: number } {
  const N = 2048;
  const rho = new Float64Array(N + 1);
  const y = new Float64Array(N + 1);
  for (let i = 0; i <= N; i++) {
    const c = (i / N) * Math.PI;
    const a = (1 - t) * c;
    rho[i] = c * sinc(a);
    y[i] = 1 - t - c * versOverA(a);
  }
  const maxDist = (yc: number): number => {
    let m = 0;
    for (let i = 0; i <= N; i++) m = Math.max(m, Math.hypot(rho[i]!, y[i]! - yc));
    return m;
  };
  // max distance is convex in the centre height: ternary search
  let lo = -4;
  let hi = 2;
  for (let i = 0; i < 60; i++) {
    const m1 = lo + (hi - lo) / 3;
    const m2 = hi - (hi - lo) / 3;
    if (maxDist(m1) < maxDist(m2)) hi = m2;
    else lo = m1;
  }
  const yc = (lo + hi) / 2;
  return { center: [0, yc, 0], radius: maxDist(yc) };
}

/** Inverse of globePoint. Accepts any non-zero vector (it is normalised). */
export function fromGlobePoint(p: Vec3): LatLon {
  const len = Math.hypot(p[0], p[1], p[2]) || 1;
  return { lat: Math.asin(clamp(p[1] / len, -1, 1)) * RAD, lon: Math.atan2(p[0], p[2]) * RAD };
}

/** Inverse of discPoint. null outside the disc (radius > PI). */
export function fromDiscPoint(p: Vec3): LatLon | null {
  const rho = Math.hypot(p[0], p[2]);
  if (rho > Math.PI + 1e-9) return null;
  return { lat: 90 - rho * RAD, lon: rho === 0 ? 0 : Math.atan2(p[0], p[2]) * RAD };
}

const unit = (ll: LatLon): Vec3 => globePoint(ll.lat, ll.lon);

/** Point at fraction u (0..1) along the great circle from a to b. Antipodal points are routed over the north pole. */
export function greatCircle(a: LatLon, b: LatLon, u: number): LatLon {
  const A = unit(a);
  const B = unit(b);
  const dot = clamp(A[0] * B[0] + A[1] * B[1] + A[2] * B[2], -1, 1);
  const omega = Math.acos(dot);
  if (omega < 1e-9) return { lat: a.lat, lon: a.lon };
  if (Math.PI - omega < 1e-6) {
    // antipodal: every route is equally short, so go up a's meridian to the north pole and down b's
    return u < 0.5 ? { lat: a.lat + (90 - a.lat) * (u * 2), lon: a.lon } : { lat: 90 - (90 - b.lat) * (u * 2 - 1), lon: b.lon };
  }
  const s = Math.sin(omega);
  const k1 = Math.sin((1 - u) * omega) / s;
  const k2 = Math.sin(u * omega) / s;
  const P: Vec3 = [k1 * A[0] + k2 * B[0], k1 * A[1] + k2 * B[1], k1 * A[2] + k2 * B[2]];
  const out = fromGlobePoint(P);
  // keep the longitude of the start when exactly at a pole, where it is undefined
  if (Math.abs(out.lat) > 90 - 1e-9) out.lon = u < 0.5 ? a.lon : b.lon;
  return out;
}

export function greatCircleKm(a: LatLon, b: LatLon): number {
  const A = unit(a);
  const B = unit(b);
  return Math.acos(clamp(A[0] * B[0] + A[1] * B[1] + A[2] * B[2], -1, 1)) * EARTH_RADIUS_KM;
}
