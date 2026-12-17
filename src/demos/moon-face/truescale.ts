// "Show true scale" on the globe model (Demo 3, ARCHITECTURE 6.3.11 A). The animation clock only: no three.js, no DOM.
//
// One parameter e, 0 to 1, drives everything the module draws: 0 is the picture as the viewer left it (the Moon pulled in and enlarged), 1 is the Moon at its
// real distance and size. The module places the Moon and the camera from e; this file says what e is at each moment.
//
//   normal:   ease out 2.6 s, hold 2.0 s, ease back 2.4 s (7.0 s in all)
//   cancel:   from wherever it is, ease back to 0 in at most 0.5 s (never a jump)
//   reduced motion: no travel. The picture fades out (0.25 s), is swapped to e = 1 under the veil, fades in (0.25 s), holds 2.0 s, fades out, is swapped back
//             to e = 0 under the veil and fades in (0.25 s): about 3 s. Cancel shortens the fade out and fade in to 0.15 s each.
// The last step of every route sets e to exactly 0, so the end state is the start state by construction (the module also never touches the camera's own state).

export const TS_OUT_S = 2.6;
export const TS_HOLD_S = 2.0;
export const TS_BACK_S = 2.4;
export const TS_CANCEL_MAX_S = 0.5;
export const TS_FADE_S = 0.25;

export type TsPhase = "idle" | "out" | "hold" | "back" | "veil";

const easeInOutCubic = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

interface Seg {
  kind: TsPhase;
  dur: number;
  e0: number;
  e1: number;
  /** Cubic ease on e (false: linear, used where e does not change). */
  ease: boolean;
  v0: number;
  v1: number;
}

export class TrueScale {
  private segs: Seg[] = [];
  private i = 0;
  private t = 0;
  private cur = 0;
  private curVeil = 0;
  private reduced = false;
  private cancelled = false;

  get running(): boolean {
    return this.i < this.segs.length;
  }
  get phase(): TsPhase {
    return this.running ? this.segs[this.i]!.kind : "idle";
  }
  /** 0 to 1: how far the picture is toward true scale. Exactly 0 when not running. */
  get e(): number {
    return this.running ? this.cur : 0;
  }
  /** 0 to 1: opacity of the cover that hides the swap in reduced motion. 0 otherwise. */
  get veil(): number {
    return this.running ? this.curVeil : 0;
  }
  /** 0 to 1: opacity of the readout card ("True scale · Moon … km away"). */
  get readout(): number {
    if (!this.running) return 0;
    if (this.cancelled) return 0;
    if (this.reduced) return this.phase === "hold" ? 1 : 0;
    return smooth(0.9, 1, this.cur);
  }
  get wasCancelled(): boolean {
    return this.cancelled;
  }
  /** Seconds the whole thing takes from a fresh start (for tests and the panel hint). */
  static totalSeconds(reduced: boolean): number {
    return reduced ? 4 * TS_FADE_S + TS_HOLD_S + TS_FADE_S : TS_OUT_S + TS_HOLD_S + TS_BACK_S;
  }

  /** Starts the sequence. Ignored while one is running. */
  start(reducedMotion: boolean): void {
    if (this.running) return;
    this.reduced = reducedMotion;
    this.cancelled = false;
    this.cur = 0;
    this.curVeil = 0;
    this.i = 0;
    this.t = 0;
    this.segs = reducedMotion
      ? [
          { kind: "veil", dur: TS_FADE_S, e0: 0, e1: 0, ease: false, v0: 0, v1: 1 },
          { kind: "veil", dur: TS_FADE_S, e0: 1, e1: 1, ease: false, v0: 1, v1: 0 },
          { kind: "hold", dur: TS_HOLD_S, e0: 1, e1: 1, ease: false, v0: 0, v1: 0 },
          { kind: "veil", dur: TS_FADE_S, e0: 1, e1: 1, ease: false, v0: 0, v1: 1 },
          { kind: "veil", dur: TS_FADE_S, e0: 0, e1: 0, ease: false, v0: 1, v1: 0 },
        ]
      : [
          { kind: "out", dur: TS_OUT_S, e0: 0, e1: 1, ease: true, v0: 0, v1: 0 },
          { kind: "hold", dur: TS_HOLD_S, e0: 1, e1: 1, ease: false, v0: 0, v1: 0 },
          { kind: "back", dur: TS_BACK_S, e0: 1, e1: 0, ease: true, v0: 0, v1: 0 },
        ];
  }

  /** Stops at once, back at the start state (the module's own model or mode changed under it). */
  abort(): void {
    this.segs = [];
    this.i = 0;
    this.t = 0;
    this.cur = 0;
    this.curVeil = 0;
    this.cancelled = false;
  }

  /** Click or Esc: cut to the return, from the current state, in at most 0.5 s. */
  cancel(): void {
    if (!this.running || this.cancelled) return;
    this.cancelled = true;
    const e = this.cur;
    if (this.reduced) {
      const v = this.curVeil;
      const swapped = this.segs[this.i]!.e1 === 0 && this.segs[this.i]!.kind === "veil" && this.i === this.segs.length - 1; // already fading back in
      if (swapped) return;
      const half = 0.15;
      // fade out (from the current veil), swap to 0 under the cover, fade in
      this.segs = [
        { kind: "veil", dur: half, e0: e, e1: e, ease: false, v0: v, v1: 1 },
        { kind: "veil", dur: half, e0: 0, e1: 0, ease: false, v0: 1, v1: 0 },
      ];
    } else {
      const dur = this.phase === "back" ? Math.min(TS_CANCEL_MAX_S, Math.max(0.05, this.segs[this.i]!.dur - this.t)) : Math.min(TS_CANCEL_MAX_S, Math.max(0.12, TS_BACK_S * e));
      this.segs = [{ kind: "back", dur, e0: e, e1: 0, ease: true, v0: 0, v1: 0 }];
    }
    this.i = 0;
    this.t = 0;
  }

  /** Advances the clock. Returns true while anything is still moving (the frame needs redrawing), false once idle. */
  advance(dt: number): boolean {
    if (!this.running) return false;
    let left = Math.max(0, dt);
    while (this.running) {
      const s = this.segs[this.i]!;
      const remain = s.dur - this.t;
      if (left < remain) {
        this.t += left;
        left = 0;
        break;
      }
      left -= remain;
      this.i++;
      this.t = 0;
    }
    if (!this.running) {
      this.cur = 0;
      this.curVeil = 0;
      this.segs = [];
      this.i = 0;
      return true; // one last frame at the exact start state
    }
    const s = this.segs[this.i]!;
    const u = s.dur > 0 ? clamp01(this.t / s.dur) : 1;
    this.cur = s.e0 + (s.e1 - s.e0) * (s.ease ? easeInOutCubic(u) : u);
    this.curVeil = s.v0 + (s.v1 - s.v0) * u;
    return true;
  }
}

/** Interpolates in log space between two positive values (distances and radii that span orders of magnitude). */
export const logLerp = (a: number, b: number, e: number): number => Math.exp((1 - e) * Math.log(a) + e * Math.log(b));

/**
 * The camera for the true-scale view. The Earth (radius 1, at the origin) and the Moon (radius r, centre d away along the unit direction u) must both be in
 * frame. Their smallest enclosing sphere has radius (d + r + 1) / 2 and its centre lies (d + r - 1) / 2 along u. The camera looks at that centre from
 * distance radius / sin(fov / 2) (times a margin), where fov is the smaller of the vertical and horizontal fields of view. Earth radii.
 */
export function trueScaleCamera(moonDistance: number, moonRadius: number, vFovDeg: number, aspect: number): { centreAlong: number; distance: number } {
  const R = (moonDistance + moonRadius + 1) / 2;
  const centreAlong = (moonDistance + moonRadius - 1) / 2;
  const v = (vFovDeg * Math.PI) / 180;
  const h = 2 * Math.atan(Math.tan(v / 2) * Math.max(0.2, aspect));
  const f = Math.min(v, h);
  return { centreAlong, distance: (R / Math.sin(f / 2)) * 1.15 };
}
