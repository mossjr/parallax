// Easing and the fly-to plan. Pure functions: the scene just samples them each frame.

export const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);

/** Slow in, slow out. Used for the camera and the morph. */
export const easeInOutCubic = (t: number): number => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

export const easeOutCubic = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3);

/** Smoothstep window: 0 before a, 1 after b. Lets one timeline drive several overlapping phases. */
export const window01 = (t: number, a: number, b: number): number => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};

export interface FlyPlan {
  /** Total duration in seconds. */
  duration: number;
  /** Camera distance (in globe radii) at the start and end of the trip, and how far it pulls out in the middle. */
  fromDistance: number;
  toDistance: number;
  peakDistance: number;
}

/** Longer trips take longer and pull further out, so a hop across town is brief and a trip across the world has a sweep. */
export function planFly(distanceKm: number, fromDistance: number, toDistance: number): FlyPlan {
  const far = Math.min(1, distanceKm / 12000);
  const duration = 1.4 + far * 2.2;
  const peakDistance = Math.max(fromDistance, toDistance, 2.2 + far * 1.4);
  return { duration, fromDistance, toDistance, peakDistance };
}

/**
 * Camera distance at progress t of the trip: out, across, in. The middle of the trip sits near the peak.
 * Continuous at 0 and 1 (equals fromDistance and toDistance), and never below the smaller of the two.
 */
export function flyDistance(plan: FlyPlan, t: number): number {
  const x = clamp01(t);
  const out = window01(x, 0, 0.35);
  const back = window01(x, 0.6, 1);
  const base = plan.fromDistance + (plan.toDistance - plan.fromDistance) * easeInOutCubic(x);
  const lift = Math.max(0, plan.peakDistance - base) * Math.min(out, 1 - back);
  return base + lift;
}

/** Shortest signed angle from a to b in degrees, so longitudes take the short way round. */
export function shortestDelta(aDeg: number, bDeg: number): number {
  return ((((bDeg - aDeg + 180) % 360) + 360) % 360) - 180;
}

/** Frame-rate independent smoothing toward a target (for mouse-follow and damped orbit). */
export const damp = (current: number, target: number, rate: number, dt: number): number => current + (target - current) * (1 - Math.exp(-rate * dt));
