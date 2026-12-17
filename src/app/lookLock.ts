// Look lock-on (round 3, item 1): keeps the Observer view's look direction on a body (the Sun now, the Moon next) while time is scrubbed or
// playing. Pure logic, no DOM and no three.js, so it is unit tested on its own. ARCHITECTURE 5.10.
//
// How it works: a demo that has such a body returns its direction every frame (DemoInstance.lockTarget). While the lock is engaged this
// class returns the look to write. It detects the viewer taking the view back by comparing the store's look with what it wrote last frame,
// so a drag, a wheel-free look preset (N, E, S, W, Up) or anything else that moves the look releases it. Clicking the body's chip locks again.
import type { LockTarget } from "../contracts/app";

/** The store's look moved this far (degrees, either axis) from what we wrote: the viewer took the view. Larger than any rounding, smaller than a deliberate nudge. */
export const RELEASE_DEG = 0.3;
/** Observer view limits for the look altitude (the camera clamps here). A body further below the horizon than this is tracked at this altitude. */
export const LOOK_ALT_MIN = -10;
export const LOOK_ALT_MAX = 90;

const norm360 = (d: number): number => ((d % 360) + 360) % 360;
const angDiff = (a: number, b: number): number => ((((a - b + 180) % 360) + 360) % 360) - 180;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export class LookLock {
  /** The lock is on: the look follows the body. Starts off; the chip turns it on. */
  engaged = false;
  /** The open demo has a body to lock on to. Drives whether the chip is shown. */
  available = false;
  label = "";
  /** The body is below the horizon now (it is still tracked). */
  belowHorizon = false;
  /** Set when the last update released the lock because the viewer moved the look; read and cleared by the HUD for its announcement. */
  releasedByViewer = false;
  private written: { az: number; alt: number } | null = null;

  /** The chip was clicked. Always locks (a drag releases it). */
  lock(): void {
    this.engaged = true;
    this.written = null; // write on the very next update; no release check against a stale value
    this.releasedByViewer = false;
  }

  release(): void {
    this.engaged = false;
    this.written = null;
  }

  /**
   * Once per frame, after the stage has updated. Returns the look to write (azimuth and altitude, degrees), or null for no change.
   * `look` is the store's current look; `observer` is true only in Observer view (outside, nothing is written and nothing is released).
   */
  update(target: LockTarget | null, look: { azDeg: number; altDeg: number }, observer: boolean): { azDeg: number; altDeg: number } | null {
    this.available = target !== null;
    if (!target) {
      this.belowHorizon = false;
      this.label = "";
      this.written = null;
      return null;
    }
    this.label = target.label;
    this.belowHorizon = target.altDeg < 0;
    if (!observer) {
      this.written = null; // coming back into Observer view re-locks cleanly if still engaged
      return null;
    }
    if (this.engaged && this.written) {
      if (Math.abs(angDiff(look.azDeg, this.written.az)) > RELEASE_DEG || Math.abs(look.altDeg - this.written.alt) > RELEASE_DEG) {
        this.engaged = false;
        this.written = null;
        this.releasedByViewer = true;
      }
    }
    if (!this.engaged) return null;
    const az = norm360(target.azDeg);
    const alt = clamp(target.altDeg, LOOK_ALT_MIN, LOOK_ALT_MAX);
    this.written = { az, alt };
    if (Math.abs(angDiff(look.azDeg, az)) < 0.02 && Math.abs(look.altDeg - alt) < 0.02) return null;
    return { azDeg: az, altDeg: alt };
  }

  /** How much to ghost the ground: 0 (solid) to 1 (most transparent), for a body that is below the horizon while the lock is on. Smooth across the horizon. */
  groundGhost(target: LockTarget | null, observer: boolean): number {
    if (!target || !observer || !this.engaged || !target.ghostGround) return 0;
    const t = clamp((0.5 - target.altDeg) / 2, 0, 1); // 0 at +0.5 degrees and above, 1 at -1.5 degrees and below
    return t * t * (3 - 2 * t);
  }
}
