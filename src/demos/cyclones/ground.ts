// Demo 8, "Spinning air": the ground's own turning (ARCHITECTURE 6.12.3 to 6.12.5). Pure maths on three's quaternions; no DOM, no WebGL.
//
// The ground has an orientation Q (the turn that takes a ground point to where it is in space: inertial = Q * ground) and an angular velocity Omega, an INERTIAL vector, rad/s.
//   Simulate reality: Q = Ry(Omega_sim t), Omega = (0, Omega_sim, 0), constant, eastward (a turn about +Y sends longitude 0 to longitude +theta).
//   Snow globe: the person grabs a point and moves it; the globe follows the finger exactly, about any axis. Q <- Q * q, with q the turn in the ground's own axes that takes the grabbed
//   point to the point now under the pointer; Omega is the same turn's rate, low-passed over about 80 ms; on release it coasts (Omega' = -beta Omega, a bearing friction).
// The air is integrated in the GROUND's frame (air.ts), so it needs Omega and alpha = dOmega/dt in the ground's own axes: Q^-1 Omega and Q^-1 alpha (6.12.1).
import * as THREE from "three";

/** Bearing friction on a coasting globe, per second (D77). */
export const SNOW_BEARING_FRICTION = 0.6;
/** The low-pass on the measured spin while the globe is held, seconds (D77). */
export const SNOW_LOWPASS_S = 0.08;
/** |Omega| never exceeds this, rad/s, so nothing aliases (D77). */
export const SNOW_MAX_OMEGA = 6;

export interface GroundFrameSpin {
  /** The angular velocity in the ground's own axes (what air.ts reads), rad/s. */
  omega: [number, number, number];
  /** Its rate of change in the ground's own axes, rad/s^2. */
  alpha: [number, number, number];
}

/** The turn (in the frame the two vectors are given in) that takes unit vector a to unit vector b along the great circle between them; identity when they are the same or opposite-degenerate. */
export function turnBetween(a: THREE.Vector3, b: THREE.Vector3, out: THREE.Quaternion = new THREE.Quaternion()): THREE.Quaternion {
  const c = a.dot(b);
  if (c > 1 - 1e-12) return out.identity();
  if (c < -1 + 1e-12) {
    // opposite: any axis perpendicular to a
    const ax = Math.abs(a.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    return out.setFromAxisAngle(ax.cross(a).normalize(), Math.PI);
  }
  const axis = new THREE.Vector3().crossVectors(a, b);
  const s = axis.length();
  return out.setFromAxisAngle(axis.multiplyScalar(1 / s), Math.atan2(s, c));
}

/** The turn about +Y that takes the plane point (x, z) to the plane point (x2, z2) as seen from the centre (the disc's polar angle, measured from +Z toward +X: the turn that sends +Z to +X is positive). */
export function turnAboutCentre(x: number, z: number, x2: number, z2: number, out: THREE.Quaternion = new THREE.Quaternion()): THREE.Quaternion {
  if (Math.hypot(x, z) < 1e-9 || Math.hypot(x2, z2) < 1e-9) return out.identity();
  let d = Math.atan2(x2, z2) - Math.atan2(x, z);
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return out.setFromAxisAngle(Y, d);
}
const Y = new THREE.Vector3(0, 1, 0);

export class GroundSpin {
  /** Inertial = Q * ground. */
  readonly Q = new THREE.Quaternion();
  /** The inertial angular velocity, rad/s. */
  readonly omega = new THREE.Vector3();
  private readonly omegaPrev = new THREE.Vector3();
  /** Rate of change of omega (inertial), rad/s^2, from the last step. */
  readonly alpha = new THREE.Vector3();
  private held = false;
  /** The turn made by the pointer since the last step, as an inertial rotation vector (axis times angle). */
  private readonly pending = new THREE.Vector3();
  private readonly t1 = new THREE.Vector3();
  private readonly t2 = new THREE.Quaternion();
  private readonly t3 = new THREE.Quaternion();
  private readonly inv = new THREE.Quaternion();

  get isHeld(): boolean {
    return this.held;
  }

  reset(): void {
    this.Q.identity();
    this.omega.set(0, 0, 0);
    this.omegaPrev.set(0, 0, 0);
    this.alpha.set(0, 0, 0);
    this.pending.set(0, 0, 0);
    this.held = false;
  }

  /** The globe is taken: its spin so far stops being coasting, and the pointer drives it. */
  grab(): void {
    this.held = true;
    this.pending.set(0, 0, 0);
  }

  /** The pointer moved the grabbed point: `turn` is the turn in the ground's own axes that takes the point it was at to the point now under the pointer. */
  follow(turn: THREE.Quaternion): void {
    // Q' = Q * turn (the grabbed point's inertial place after is Q * turn * G_prev = Q * G_now)
    this.Q.multiply(turn).normalize();
    // its inertial rotation vector: axis_in = Q_before * axis_ground, angle the same (Q_before = Q after, un-turned)
    const angle = 2 * Math.acos(Math.min(1, Math.abs(turn.w)));
    if (angle < 1e-12) return;
    const s = Math.sqrt(Math.max(1e-24, 1 - turn.w * turn.w));
    const sign = turn.w < 0 ? -1 : 1;
    this.t1.set((turn.x / s) * sign, (turn.y / s) * sign, (turn.z / s) * sign);
    this.t2.copy(this.Q).multiply(this.t3.copy(turn).invert()); // Q before
    this.t1.applyQuaternion(this.t2).multiplyScalar(angle);
    this.pending.add(this.t1);
  }

  /** Let go: the globe coasts with the spin it has. */
  release(): void {
    this.held = false;
    this.pending.set(0, 0, 0);
  }

  /** Stop the globe (the "Stop the globe" control). */
  stop(): void {
    this.omega.set(0, 0, 0);
    this.pending.set(0, 0, 0);
  }

  /** A push of this inertial rotation vector's rate (rad/s) added to the spin, as if flicked. */
  push(rate: THREE.Vector3): void {
    this.omega.add(rate);
    this.clamp();
  }

  private clamp(): void {
    const m = this.omega.length();
    if (m > SNOW_MAX_OMEGA) this.omega.multiplyScalar(SNOW_MAX_OMEGA / m);
  }

  /** One frame of the hands-on globe. While held the spin is the pointer's, low-passed; when free it coasts under the bearing friction. alpha is the change in omega over the step. */
  stepSnow(dt: number, beta = SNOW_BEARING_FRICTION): void {
    if (dt <= 0) return;
    this.omegaPrev.copy(this.omega);
    if (this.held) {
      // the pointer already turned Q; here only the rate is measured
      this.t1.copy(this.pending).multiplyScalar(1 / dt);
      const a = 1 - Math.exp(-dt / SNOW_LOWPASS_S);
      this.omega.lerp(this.t1, a);
      this.pending.set(0, 0, 0);
    } else {
      this.omega.multiplyScalar(Math.exp(-beta * dt));
      if (this.omega.lengthSq() < 1e-8) this.omega.set(0, 0, 0);
      // turn Q by exp(omega dt) on the inertial side
      const w = this.omega.length();
      if (w > 0) {
        this.t2.setFromAxisAngle(this.t1.copy(this.omega).multiplyScalar(1 / w), w * dt);
        this.Q.premultiply(this.t2).normalize();
      }
    }
    this.clamp();
    this.alpha.copy(this.omega).sub(this.omegaPrev).multiplyScalar(1 / dt);
  }

  /** Simulate reality: the ground turns at a constant rate about +Y (eastward) for dt. */
  stepSteady(dt: number, omegaY: number): void {
    this.omegaPrev.copy(this.omega);
    this.omega.set(0, omegaY, 0);
    this.alpha.set(0, 0, 0);
    if (omegaY !== 0 && dt > 0) {
      this.t2.setFromAxisAngle(Y, omegaY * dt);
      this.Q.premultiply(this.t2).normalize();
    }
  }

  /** omega and alpha in the ground's own axes (Q^-1 applied), for the air. */
  inGroundAxes(out: GroundFrameSpin = { omega: [0, 0, 0], alpha: [0, 0, 0] }): GroundFrameSpin {
    this.inv.copy(this.Q).invert();
    this.t1.copy(this.omega).applyQuaternion(this.inv);
    out.omega[0] = this.t1.x;
    out.omega[1] = this.t1.y;
    out.omega[2] = this.t1.z;
    this.t1.copy(this.alpha).applyQuaternion(this.inv);
    out.alpha[0] = this.t1.x;
    out.alpha[1] = this.t1.y;
    out.alpha[2] = this.t1.z;
    return out;
  }
}
