// Demo 9, shared frame transform (ARCHITECTURE 6.13.4, D92). Every trajectory is computed in metres in the NON-TURNING frame, and the Earth view subtracts the ground's motion (position and velocity) scaled by a
// mix lambda that eases from 0 (Space) to 1 (Earth) over 0.5 s (instant with reduced motion). This is a frame transform inside the 2D drawing, not the stage's reference camera (there is no 3D pass here).
import { throwPositionEarthFrame, verticalThrow } from "../../../core/flyoff";

export const FRAME_EASE_S = 0.5;

const smooth = (t: number): number => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/** The mix: `value` goes to `target` (0 Space, 1 Earth) over FRAME_EASE_S, eased; instant when `reduced`. */
export class FrameMix {
  target = 1;
  private raw = 1;
  /** 0 Space, 1 Earth (eased). */
  get lambda(): number {
    return smooth(this.raw);
  }
  set(target: 0 | 1, reduced: boolean): void {
    this.target = target;
    if (reduced) this.raw = target;
  }
  /** Advance by dt seconds; true while still moving. */
  tick(dt: number): boolean {
    if (this.raw === this.target) return false;
    const step = dt / FRAME_EASE_S;
    this.raw = this.raw < this.target ? Math.min(this.target, this.raw + step) : Math.max(this.target, this.raw - step);
    return this.raw !== this.target;
  }
}

export interface ThrowInputs {
  /** Speed it leaves the hand, m/s. */
  u: number;
  /** The effective gravity the thrower feels, m/s^2. */
  g: number;
  omega: number;
  latDeg: number;
  /** How fast the ground moves along its circle, m/s (omega R cos lat on the globe; omega r on the spinning disc). */
  groundSpeedMs: number;
}

export interface ThrowSample {
  /** Ball position in the non-turning frame, m (east and up). */
  ballX: number;
  ballZ: number;
  /** The hand's (the ground point's) position in that frame, m. */
  groundX: number;
  groundZ: number;
}

/** The ball and the hand at time t (0 to the flight time), in the non-turning frame: both go along at the ground's speed; the ball also has the ground-frame motion (up and down, and the small drift west). */
export function throwSample(i: ThrowInputs, t: number): ThrowSample {
  const e = throwPositionEarthFrame(i.u, i.g, i.omega, i.latDeg, t);
  const gx = i.groundSpeedMs * t;
  return { ballX: gx + e.eastM, ballZ: e.upM, groundX: gx, groundZ: 0 };
}

/** Where to draw a point: its non-turning position minus lambda times the ground's. */
export const drawnX = (x: number, groundX: number, lambda: number): number => x - lambda * groundX;

export const flightTimeS = (u: number, g: number): number => (2 * u) / g;

/** The picture's own numbers for a throw: how wide the to-scale Space picture is, how tall the ball goes, and the drift the Earth view shows. */
export function throwFacts(i: ThrowInputs): { flightS: number; apexM: number; spaceWidthM: number; driftEastM: number } {
  const r = verticalThrow(i.u, i.g, i.omega, i.latDeg);
  return { flightS: r.flightTimeS, apexM: r.apexM, spaceWidthM: i.groundSpeedMs * r.flightTimeS, driftEastM: r.landingEastM };
}

/**
 * The two scales of a pane (D92): pixels per metre across and up. They are equal (nothing is squeezed) when the picture is as wide as it is tall; when the Space picture is far wider than tall the
 * across scale is chosen to fit and the pane carries a badge "Sideways squeezed xN". Returns the scales and the squeeze (up scale / across scale, at least 1).
 */
export function paneScales(widthPx: number, heightPx: number, spanAcrossM: number, spanUpM: number): { across: number; up: number; squeeze: number } {
  const up = heightPx / Math.max(spanUpM, 1e-9);
  const fitAcross = widthPx / Math.max(spanAcrossM, 1e-9);
  const across = Math.min(up, fitAcross);
  return { across, up, squeeze: Math.max(1, up / across) };
}
/** Whether the badge shows: the two scales differ by more than 1.5. */
export const squeezeBadge = (squeeze: number): boolean => squeeze > 1.5;
