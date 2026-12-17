// The drift: "Keep your eye on the Moon". The observer moves from A to B along the path while the clock stays frozen.
// Pure (no DOM, no three), so the timing and the button states are unit-tested.

export const easeInOutCubic = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** The time fraction that gives progress p (the scrubber sets p; playing carries on from the matching time). */
export function easeInverse(p: number): number {
  const target = Math.max(0, Math.min(1, p));
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (easeInOutCubic(mid) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export type DriftPhase = "idle" | "playing" | "paused" | "done";

export interface DriftHooks {
  /** Playing began (from the start, or a replay). */
  onStart?: () => void;
  /** The observer reached B. */
  onEnd?: () => void;
  /** The phase changed (the button label follows it). */
  onPhase?: (phase: DriftPhase) => void;
}

export const DEFAULT_DRIFT_SECONDS = 30;
export const MIN_DRIFT_SECONDS = 10;
export const MAX_DRIFT_SECONDS = 90;

export class Drift {
  phase: DriftPhase = "idle";
  /** Fraction of the duration elapsed, 0..1. */
  private tau = 0;
  private T: number;

  constructor(
    seconds = DEFAULT_DRIFT_SECONDS,
    private hooks: DriftHooks = {},
  ) {
    this.T = clampDuration(seconds);
  }

  /** Progress along the path, 0..1: easeInOutCubic of the elapsed fraction. Reaches exactly 1 at the end. */
  get p(): number {
    return this.tau >= 1 ? 1 : easeInOutCubic(this.tau);
  }
  get seconds(): number {
    return this.T;
  }
  get playing(): boolean {
    return this.phase === "playing";
  }

  setSeconds(s: number): void {
    this.T = clampDuration(s);
  }

  /** What the one primary button says, and does, now. */
  get buttonLabel(): string {
    switch (this.phase) {
      case "playing":
        return "Pause";
      case "paused":
        return "Resume";
      case "done":
        return "Replay";
      default:
        return "Keep your eye on the Moon";
    }
  }

  /** The primary button: start, pause, resume, or replay. */
  toggle(): void {
    switch (this.phase) {
      case "playing":
        this.set("paused");
        break;
      case "paused":
        this.set("playing");
        break;
      case "done":
        this.tau = 0;
        this.set("playing");
        this.hooks.onStart?.();
        break;
      default:
        this.set("playing");
        this.hooks.onStart?.();
    }
  }

  pause(): void {
    if (this.phase === "playing") this.set("paused");
  }

  /** Back to the start, not playing (the cities changed). */
  reset(): void {
    this.tau = 0;
    this.set("idle");
  }

  /** The scrubber: sets progress. Playing stops; the observer stays where the scrubber put them. */
  scrub(p: number): void {
    const q = Math.max(0, Math.min(1, p));
    this.tau = easeInverse(q);
    if (q >= 1) {
      this.tau = 1;
      this.set("done");
    } else this.set(q <= 0 && this.phase === "idle" ? "idle" : "paused");
  }

  /** Advance the clock by dt real seconds. Returns true if p changed. */
  advance(dt: number): boolean {
    if (this.phase !== "playing") return false;
    this.tau = Math.min(1, this.tau + dt / this.T);
    if (this.tau >= 1) {
      this.set("done");
      this.hooks.onEnd?.();
    }
    return true;
  }

  private set(phase: DriftPhase): void {
    if (this.phase === phase) return;
    this.phase = phase;
    this.hooks.onPhase?.(phase);
  }
}

function clampDuration(s: number): number {
  return Math.max(MIN_DRIFT_SECONDS, Math.min(MAX_DRIFT_SECONDS, Number.isFinite(s) ? s : DEFAULT_DRIFT_SECONDS));
}
