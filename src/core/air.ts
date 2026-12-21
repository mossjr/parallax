// Demo 8, "Spinning air": the tracer integrator of ARCHITECTURE 6.12.1 to 6.12.5 (D74 to D79). Pure; no three, no DOM, typed arrays, no allocation in the step.
//
// A parcel is a point p on the unit sphere with a velocity w relative to the ground (tangent to the sphere), in the GROUND's frame. Units: R = 1 (lengths are radians of arc), time in seconds,
// velocities in radians per second, accelerations in radians per second squared. Per parcel:
//
//   dw/dt = -f (p x w)  -  gamma w  -  (alpha x p)_tangent  -  grad Phi(p, t)  [+ the tangential centrifugal part, only with `balanced: false`]
//   dp/dt = w                                   (along the great circle the velocity points to)
//   f     = 2 Omega . p                         (twice the spin's component along the local vertical; 2 Omega sin(latitude) for a spin about the poles' axis)
//
// Coriolis is exact (a rotation of w about p); friction is exact (an exponential); the explicit kicks (Euler, storm bowls, centrifugal) are small; the advance is along the great circle,
// exact, and stays on the sphere and tangent with no renormalising. One step is a Strang splitting (kicks, Coriolis, friction, advance, friction, Coriolis, kicks), second order.
// With `balanced: true` (the app's setting, 6.12.2) the tangential centrifugal force is taken to be cancelled by the planet's shape and a background pressure, so air at rest stays at rest.
import { OMEGA_RAD_S, cycloneSpin, type SpinSense, type V3 } from "./cyclone";
import { DEG, globePoint } from "./geo";

export interface AirState {
  /** Number of parcels. */
  readonly n: number;
  /** Unit positions, x y z per parcel. */
  readonly p: Float64Array;
  /** Velocities relative to the ground, tangent to the sphere, rad/s. */
  readonly w: Float64Array;
}
export function createAir(n: number): AirState {
  return { n, p: new Float64Array(3 * n), w: new Float64Array(3 * n) };
}
/** Put parcel i at (lat, lon) in degrees, at rest relative to the ground. */
export function placeParcel(s: AirState, i: number, latDeg: number, lonDeg: number): void {
  const q = globePoint(latDeg, lonDeg);
  s.p[3 * i] = q[0];
  s.p[3 * i + 1] = q[1];
  s.p[3 * i + 2] = q[2];
  s.w[3 * i] = s.w[3 * i + 1] = s.w[3 * i + 2] = 0;
}

/**
 * Axes (the stage's, geo.globePoint): +Y is the spin axis toward the North Pole; longitude 0 is on +Z and 90 E on +X: x = cos la sin lo, y = sin la, z = cos la cos lo.
 * The Earth turns eastward, counter-clockwise seen from above the North Pole: a turn of +theta about +Y, which sends +Z toward +X (longitude 0 to longitude +theta).
 */
export const SPIN_AXIS: V3 = Object.freeze([0, 1, 0]) as unknown as V3;

export interface StormSeed {
  /** Unit vector to the centre of the low. */
  c: V3;
  /** Width of the bowl, rad (the toy size: 0.10 rad is about 640 km). */
  r0: number;
  /** Depth right now, rad^2/s^2 (the seed's life multiplies its full depth). */
  depth: number;
}

export interface AirContext {
  /** The ground's angular velocity, rad/s, in the ground's own axes. */
  omega: V3;
  /** Its rate of change, rad/s^2 (the Euler term that makes the air lag when the globe is spun up). Default zero. */
  alpha?: V3;
  /** Friction dragging the air toward the ground's own motion, per second. */
  gamma: number;
  seeds?: readonly StormSeed[];
  /** True (the app): the tangential centrifugal force is cancelled, so calm air stays calm. False (tests of frame consistency): it is included. Default true. */
  balanced?: boolean;
  /**
   * The surface the parcels live on (6.12.7, D83). "globe" (default): the unit sphere, parcels advance on great circles, the local vertical is p, f = 2 Omega . p.
   * "disc": the plane y = 0 in R units (the map, scene units with the globe's R = 1), parcels advance in straight lines, the local vertical is +Y everywhere, f = 2 Omega_y, the same everywhere
   * (omega's other components and alpha's are ignored); the Euler term is alpha_y x p (p measured from the centre, the pole); the storm seeds' c are plane points [x, 0, z] and r0 is in R units.
   * Everything else, the Strang split, the exact Coriolis turn, the exact friction, the kicks, is the same lines.
   */
  surface?: "globe" | "disc";
}

/** f = 2 Omega . p, per second: twice the spin's component along the local vertical. */
export const coriolisFAt = (omega: V3, p: V3): number => 2 * (omega[0] * p[0] + omega[1] * p[1] + omega[2] * p[2]);

/** The inertial-circle period for a spin of Omega rad/s at a latitude, seconds of the same clock: pi / (Omega sin lat). Infinite on the equator. */
export function inertialCirclePeriodS(omegaRadS: number, latDeg: number): number {
  const s = Math.abs(Math.sin(latDeg * DEG));
  return s < 1e-12 ? Infinity : Math.PI / (omegaRadS * s);
}
/** The same for the real Earth, hours: about 12 h / sin(latitude) (11.967 h at a pole). */
export const inertialCirclePeriodHours = (latDeg: number): number => inertialCirclePeriodS(OMEGA_RAD_S, latDeg) / 3600;

/** The relative velocity that air at rest in the OLD frame has right after the ground is suddenly spun at omega: -(omega x p), tangent. Writes into out. */
export function velocityAfterSpinUp(p: V3, omega: V3, out: [number, number, number] = [0, 0, 0]): [number, number, number] {
  const cx = omega[1] * p[2] - omega[2] * p[1], cy = omega[2] * p[0] - omega[0] * p[2], cz = omega[0] * p[1] - omega[1] * p[0];
  const d = -(cx * p[0] + cy * p[1] + cz * p[2]);
  out[0] = -cx - d * p[0];
  out[1] = -cy - d * p[1];
  out[2] = -cz - d * p[2];
  return out;
}

/** The inward acceleration of a Gaussian bowl Phi(d) = -D exp(-d^2 / 2 r0^2): D (d / r0^2) exp(-d^2 / 2 r0^2), d the great-circle distance from the centre. Largest at d = r0. */
export const stormSeedForceMagnitude = (d: number, r0: number, depth: number): number => depth * (d / (r0 * r0)) * Math.exp(-(d * d) / (2 * r0 * r0));

/**
 * The life of a storm seed, 0 to 1 (D78): ramps up over `rampDays`, holds for `holdDays`, then fills over `fillDays`. A day is the sim's day. The fill time shortens as f falls (D79, a stated toy rule):
 * tau_fill = fillDays * min(1, |f| / f_c) with f_c = 2 Omega sin(10 degrees), so a seed on the equator fills almost at once and no vortex forms; `fRatio` is |f| / (2 Omega) at the seed (= |sin latitude|).
 */
export const SEED_LIFE = Object.freeze({ rampDays: 0.5, holdDays: 2, fillDays: 1, fCriticalLatDeg: 10 });
export function seedLife(ageDays: number, fRatio: number): number {
  const { rampDays, holdDays, fillDays, fCriticalLatDeg } = SEED_LIFE;
  if (ageDays <= 0) return 0;
  if (ageDays < rampDays) { const x = ageDays / rampDays; return x * x * (3 - 2 * x); } // smooth ramp
  const fc = Math.sin(fCriticalLatDeg * DEG);
  const tauFill = fillDays * Math.min(1, Math.abs(fRatio) / fc);
  const held = rampDays + holdDays;
  if (ageDays <= held) return 1;
  if (tauFill <= 1e-9) return 0;
  const x = (ageDays - held) / tauFill;
  if (x >= 1) return 0;
  return 1 - x * x * (3 - 2 * x);
}

/**
 * The depth that gives the stated tangential wind at the bowl's widest pull: gradient-wind balance V^2 / r0 + f V = G at d = r0, with G = D e^(-1/2) / r0 (R = 1, f in per second).
 * `vWindRadS` is the wind in rad/s (the app's "0.1 Omega R"); latitude sets f. Returns D in rad^2/s^2.
 */
export function seedDepthForWind(vWindRadS: number, omegaRadS: number, latDeg: number, r0: number): number {
  const f = 2 * omegaRadS * Math.sin(latDeg * DEG);
  const G = (vWindRadS * vWindRadS) / r0 + Math.abs(f) * vWindRadS;
  return G * r0 * Math.exp(0.5);
}

// cos and sin of a small angle by their series (the angles in a step are a few thousandths of a radian), so the hot loop does not call Math.cos and Math.sin for every parcel.
// Accurate to about 1e-17 for |x| < 0.05 (the series reach x^8 and x^9), and c^2 + s^2 = 1 to the same, so rotations still conserve length; beyond that it falls back to Math.
const SMALL = 0.05;
let CS_C = 1, CS_S = 0;
function cs(x: number): void {
  if (x < SMALL && x > -SMALL) {
    const x2 = x * x;
    CS_C = 1 - x2 * (0.5 - x2 * (1 / 24 - x2 * (1 / 720 - x2 / 40320)));
    CS_S = x * (1 - x2 * (1 / 6 - x2 * (1 / 120 - x2 * (1 / 5040 - x2 / 362880))));
  } else { CS_C = Math.cos(x); CS_S = Math.sin(x); }
}
/** Storm seeds' force is below 4e-6 of its peak beyond this many bowl widths, so parcels farther than that are skipped without a trigonometric call. */
const SEED_REACH = 5;

/** One step of dt seconds for every parcel. Allocation-free. */
export function stepAir(s: AirState, dt: number, ctx: AirContext): void {
  const { omega, gamma } = ctx;
  const disc = ctx.surface === "disc";
  const alpha = ctx.alpha;
  const seeds = ctx.seeds ?? [];
  const balanced = ctx.balanced !== false;
  const ox = disc ? 0 : omega[0], oy = omega[1], oz = disc ? 0 : omega[2];
  const o2 = ox * ox + oy * oy + oz * oz;
  const ax = alpha && !disc ? alpha[0] : 0, ay = alpha ? alpha[1] : 0, az = alpha && !disc ? alpha[2] : 0;
  const hasAlpha = ax !== 0 || ay !== 0 || az !== 0;
  const fDisc = 2 * oy; // the disc's f, the same everywhere
  const decay = Math.exp(-gamma * dt * 0.5);
  const p = s.p, w = s.w;
  const half = dt * 0.5;
  const nSeeds = seeds.length;
  const reach = new Float64Array(nSeeds); // globe: cos of SEED_REACH bowl widths (or -2 where that is past the far side); disc: the square of that distance
  for (let j = 0; j < nSeeds; j++) reach[j] = disc ? (SEED_REACH * seeds[j]!.r0) ** 2 : SEED_REACH * seeds[j]!.r0 >= Math.PI ? -2 : Math.cos(SEED_REACH * seeds[j]!.r0);

  // the kick: the explicit accelerations at p, applied to w for `h` seconds, then w is made tangent again
  const kick = (i: number, h: number): void => {
    const k = 3 * i;
    const px = p[k]!, py = p[k + 1]!, pz = p[k + 2]!;
    let fx = 0, fy = 0, fz = 0;
    if (hasAlpha) { fx -= ay * pz - az * py; fy -= az * px - ax * pz; fz -= ax * py - ay * px; }
    if (!balanced) { // the centrifugal acceleration: Omega^2 times the part of p that is off the axis
      const od = ox * px + oy * py + oz * pz;
      fx += o2 * px - od * ox; fy += o2 * py - od * oy; fz += o2 * pz - od * oz;
    }
    if (disc) { // the plane: the pull is toward the centre along the straight line, and w keeps no vertical part
      for (let j = 0; j < nSeeds; j++) {
        const sd = seeds[j]!;
        if (sd.depth === 0) continue;
        const dx = sd.c[0] - px, dz = sd.c[2] - pz, d2 = dx * dx + dz * dz;
        if (d2 > reach[j]! || d2 < 1e-24) continue;
        const d = Math.sqrt(d2), m = stormSeedForceMagnitude(d, sd.r0, sd.depth) / d;
        fx += dx * m; fz += dz * m;
      }
      w[k] = w[k]! + fx * h;
      w[k + 2] = w[k + 2]! + fz * h;
      return;
    }
    for (let j = 0; j < nSeeds; j++) {
      const sd = seeds[j]!;
      if (sd.depth === 0) continue;
      const c = sd.c;
      const cd = c[0] * px + c[1] * py + c[2] * pz;
      if (cd < reach[j]!) continue; // far from this bowl: its pull is under 4e-6 of the peak
      const dd = Math.acos(cd > 1 ? 1 : cd < -1 ? -1 : cd);
      if (dd < 1e-12) continue;
      const tx = c[0] - cd * px, ty = c[1] - cd * py, tz = c[2] - cd * pz;
      const tl = Math.hypot(tx, ty, tz);
      if (tl < 1e-12) continue;
      const m = stormSeedForceMagnitude(dd, sd.r0, sd.depth) / tl;
      fx += tx * m; fy += ty * m; fz += tz * m;
    }
    const fn = fx * px + fy * py + fz * pz; // keep only the part along the surface
    w[k] = w[k]! + (fx - fn * px) * h;
    w[k + 1] = w[k + 1]! + (fy - fn * py) * h;
    w[k + 2] = w[k + 2]! + (fz - fn * pz) * h;
  };
  // Coriolis: w rotates about p by -f h (exact)
  const coriolis = (i: number, h: number): void => {
    const k = 3 * i;
    if (disc) { // about +Y: the same turn as the globe's with the vertical n = (0, 1, 0)
      if (fDisc === 0) return;
      cs(-fDisc * h);
      const wx = w[k]!, wz = w[k + 2]!;
      w[k] = wx * CS_C + wz * CS_S;
      w[k + 2] = wz * CS_C - wx * CS_S;
      return;
    }
    const px = p[k]!, py = p[k + 1]!, pz = p[k + 2]!;
    const f = 2 * (ox * px + oy * py + oz * pz);
    if (f === 0) return;
    cs(-f * h);
    const c = CS_C, sn = CS_S;
    const wx = w[k]!, wy = w[k + 1]!, wz = w[k + 2]!;
    w[k] = wx * c + (py * wz - pz * wy) * sn;
    w[k + 1] = wy * c + (pz * wx - px * wz) * sn;
    w[k + 2] = wz * c + (px * wy - py * wx) * sn;
  };

  for (let i = 0; i < s.n; i++) {
    const k = 3 * i;
    if (hasAlpha || !balanced || nSeeds) kick(i, half);
    coriolis(i, half);
    if (gamma !== 0) { w[k] = w[k]! * decay; w[k + 1] = w[k + 1]! * decay; w[k + 2] = w[k + 2]! * decay; }
    // advance on the great circle the velocity points to (a straight line on the disc)
    const wx = w[k]!, wy = w[k + 1]!, wz = w[k + 2]!;
    const sp = Math.hypot(wx, wy, wz);
    if (disc) { p[k] = p[k]! + wx * dt; p[k + 2] = p[k + 2]! + wz * dt; } else if (sp > 0) {
      cs(sp * dt);
      const c = CS_C, sn = CS_S, inv = 1 / sp;
      const px = p[k]!, py = p[k + 1]!, pz = p[k + 2]!;
      p[k] = px * c + wx * inv * sn; p[k + 1] = py * c + wy * inv * sn; p[k + 2] = pz * c + wz * inv * sn;
      w[k] = wx * c - sp * px * sn; w[k + 1] = wy * c - sp * py * sn; w[k + 2] = wz * c - sp * pz * sn;
    }
    if (gamma !== 0) { w[k] = w[k]! * decay; w[k + 1] = w[k + 1]! * decay; w[k + 2] = w[k + 2]! * decay; }
    coriolis(i, half);
    if (hasAlpha || !balanced || nSeeds) kick(i, half);
  }
}

export interface SpinReading {
  /** Mean angular momentum about the seed's local vertical of the parcels inside the window, R^2 per second; counter-clockwise seen from above the surface is positive. */
  meanL: number;
  count: number;
  /** The window radius, rad (3 r0). */
  window: number;
  /** "counter-clockwise", "clockwise", or "none" where the size is below `threshold` (default 1e-4 R^2/s, about a hundredth of a strong storm's). */
  sense: SpinSense;
}
/** The measured spin round a seed: the mean of c . (p x w) over the parcels within 3 r0 of c (positive counter-clockwise seen from above the surface). */
export function stormSpinReading(s: AirState, seed: { c: V3; r0: number }, threshold = 1e-4, surface: "globe" | "disc" = "globe"): SpinReading {
  const win = 3 * seed.r0, cw = Math.cos(win);
  const c = seed.c;
  let sum = 0, count = 0;
  for (let i = 0; i < s.n; i++) {
    const k = 3 * i;
    const px = s.p[k]!, py = s.p[k + 1]!, pz = s.p[k + 2]!;
    const wx = s.w[k]!, wy = s.w[k + 1]!, wz = s.w[k + 2]!;
    if (surface === "disc") { // the vertical part of (p - c) x w, positive counter-clockwise seen from above
      const dx = px - c[0], dz = pz - c[2];
      if (dx * dx + dz * dz > win * win) continue;
      sum += dz * wx - dx * wz;
      count++;
      continue;
    }
    if (c[0] * px + c[1] * py + c[2] * pz < cw) continue;
    sum += c[0] * (py * wz - pz * wy) + c[1] * (pz * wx - px * wz) + c[2] * (px * wy - py * wx);
    count++;
  }
  const meanL = count ? sum / count : 0;
  const sense: SpinSense = Math.abs(meanL) < threshold ? "none" : meanL > 0 ? "counter-clockwise" : "clockwise";
  return { meanL, count, window: win, sense };
}
/** The sense the rule gives at a seed's latitude, to compare with the measured one. */
export const ruleSpinAt = (latDeg: number): SpinSense => cycloneSpin(latDeg);

/** A unit vector for (lat, lon) in the stage's axes (the same as placeParcel). */
export function unitAt(latDeg: number, lonDeg: number): V3 {
  const q = globePoint(latDeg, lonDeg);
  return [q[0], q[1], q[2]];
}

/** Put parcel i on the disc at the plane point (x, z), in R units (the map's scene units), at rest relative to the ground. */
export function placeParcelDisc(s: AirState, i: number, x: number, z: number): void {
  s.p[3 * i] = x; s.p[3 * i + 1] = 0; s.p[3 * i + 2] = z;
  s.w[3 * i] = s.w[3 * i + 1] = s.w[3 * i + 2] = 0;
}
/** The indices of the parcels farther than `radius` from the disc's centre, written into `out` (the module recycles them, D81, so the rim is no wall); returns how many. */
export function parcelsPastRim(s: AirState, radius: number, out: Uint32Array): number {
  const r2 = radius * radius;
  let n = 0;
  for (let i = 0; i < s.n && n < out.length; i++) {
    const x = s.p[3 * i]!, z = s.p[3 * i + 2]!;
    if (x * x + z * z > r2) out[n++] = i;
  }
  return n;
}
/**
 * The disc's centrifugal acceleration, rim speed and share of g at radius rKm for a turn of omega rad/s: Omega^2 r (m/s^2), Omega r (m/s), and Omega^2 r / g_n.
 * Standard gravity g_n = 9.80665 m/s^2 (the CGPM value). The figures the panel shows, computed with no comment (6.12.7).
 */
export function discCentrifugal(omegaRadS: number, rKm: number): { accelMs2: number; speedMs: number; shareOfG: number } {
  const r = rKm * 1000;
  return { accelMs2: omegaRadS * omegaRadS * r, speedMs: omegaRadS * r, shareOfG: (omegaRadS * omegaRadS * r) / 9.80665 };
}
