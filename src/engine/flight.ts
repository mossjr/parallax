// Easing, great-circle routes and the fly-to plan (ARCHITECTURE 5.4). Pure functions, unit-tested; the camera just samples them each frame.

export const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const easeInOutCubic = (t: number): number => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
export const easeOutCubic = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3);

/** Frame-rate independent smoothing toward a target. */
export const damp = (current: number, target: number, rate: number, dt: number): number => current + (target - current) * (1 - Math.exp(-rate * dt));

/** Shortest signed angle from a to b, degrees. */
export const shortestDelta = (aDeg: number, bDeg: number): number => ((((bDeg - aDeg + 180) % 360) + 360) % 360) - 180;
export const normaliseLon = (lon: number): number => {
  const l = ((((lon + 180) % 360) + 360) % 360) - 180;
  return l === -180 ? 180 : l;
};

const DEG = Math.PI / 180;

export interface LatLon {
  lat: number;
  lon: number;
}

const toVec = ({ lat, lon }: LatLon): [number, number, number] => {
  const p = lat * DEG;
  const l = lon * DEG;
  return [Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l)];
};
const fromVec = (v: [number, number, number]): LatLon => {
  const r = Math.hypot(v[0], v[1], v[2]) || 1;
  return { lat: Math.asin(Math.max(-1, Math.min(1, v[1] / r))) / DEG, lon: Math.atan2(v[0], v[2]) / DEG };
};

/** Angle in radians between two places, 0 to PI. */
export function arcRadians(a: LatLon, b: LatLon): number {
  const va = toVec(a);
  const vb = toVec(b);
  return Math.acos(Math.max(-1, Math.min(1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2])));
}

/** Point at fraction u along the great circle from a to b. */
export function greatCirclePoint(a: LatLon, b: LatLon, u: number): LatLon {
  const va = toVec(a);
  const vb = toVec(b);
  const om = arcRadians(a, b);
  const so = Math.sin(om);
  const wa = so < 1e-6 ? 1 - u : Math.sin((1 - u) * om) / so;
  const wb = so < 1e-6 ? u : Math.sin(u * om) / so;
  return fromVec([va[0] * wa + vb[0] * wb, va[1] * wa + vb[1] * wb, va[2] * wa + vb[2] * wb]);
}

export interface FlightPlan {
  /** Seconds. */
  duration: number;
  d0: number;
  d1: number;
  peak: number;
  arc: number;
}

/** 1.1 s for a hop, up to 2.6 s across the world. The camera pulls back further for long trips and not at all under about a degree. */
export function planFlight(arcRad: number, d0: number, d1: number): FlightPlan {
  return {
    arc: arcRad,
    duration: 1.1 + 1.5 * smoothstep(0, Math.PI, arcRad),
    d0,
    d1,
    peak: Math.max(d0, d1) + 2.4 * smoothstep(0.02, 1.2, arcRad),
  };
}

/** Progress along the route at flight progress u: hold, travel, settle. */
export const routeProgress = (u: number): number => easeInOutCubic(clamp01((u - 0.12) / 0.76));

/** Camera distance: ease out to the peak over the first 45% of the flight, then ease in. Continuous at 0 and 1. */
export function flightDistance(plan: FlightPlan, u: number): number {
  const x = clamp01(u);
  if (x < 0.45) return lerp(plan.d0, plan.peak, easeOutCubic(x / 0.45));
  return lerp(plan.peak, plan.d1, easeInOutCubic((x - 0.45) / 0.55));
}
