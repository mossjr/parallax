// The exposure (trail length) control for the star trails demo (round 2, item 16). Pure maths and text; the app draws the slider.
//
// A trail is the arc a star sweeps while the camera's shutter is open. The sky turns once per SIDEREAL day, so an exposure of t seconds sweeps
// 360 * t / SIDEREAL_DAY_SECONDS degrees (about 15.04 degrees per hour). The full circle is exactly one sidereal day, 23 h 56 min 4.09 s,
// not 24 h: that is why the end of the slider is labelled "23 h 56 min (one sidereal day)".
import { SIDEREAL_DEG_PER_HOUR } from "./time";

/** One sidereal day in SI seconds: 86164.0905 (23 h 56 min 4.0905 s, 23.9344696 h). Wikipedia "Sidereal time", read 2026-12-17; the same figure as 360 / SIDEREAL_DEG_PER_HOUR. */
export const SIDEREAL_DAY_SECONDS = 86164.0905;
export const MIN_EXPOSURE_SECONDS = 60;
export const MAX_EXPOSURE_SECONDS = SIDEREAL_DAY_SECONDS;
/** Default: a typical long-exposure star photo. */
export const DEFAULT_EXPOSURE_SECONDS = 4 * 3600;

export const clampExposure = (seconds: number): number => (Number.isFinite(seconds) ? Math.min(MAX_EXPOSURE_SECONDS, Math.max(MIN_EXPOSURE_SECONDS, seconds)) : DEFAULT_EXPOSURE_SECONDS);

/** Arc the stars sweep, degrees. Exactly 360 for exactly one sidereal day. */
export const arcDegreesForExposure = (seconds: number): number => (seconds >= MAX_EXPOSURE_SECONDS ? 360 : (Math.max(0, seconds) / SIDEREAL_DAY_SECONDS) * 360);
export const arcRadiansForExposure = (seconds: number): number => (arcDegreesForExposure(seconds) * Math.PI) / 180;
export const exposureForArcDegrees = (deg: number): number => (Math.max(0, Math.min(360, deg)) / 360) * SIDEREAL_DAY_SECONDS;

export const isFullCircle = (seconds: number): boolean => seconds >= MAX_EXPOSURE_SECONDS - 1e-6;

const LN_MIN = Math.log(MIN_EXPOSURE_SECONDS);
const LN_MAX = Math.log(MAX_EXPOSURE_SECONDS);

/** Slider position 0..1 to seconds on a logarithmic scale, so short exposures are easy to pick. 0 is exactly 1 min and 1 is exactly one sidereal day. */
export function exposureFromSlider(t: number): number {
  if (!Number.isFinite(t) || t <= 0) return MIN_EXPOSURE_SECONDS;
  if (t >= 1) return MAX_EXPOSURE_SECONDS;
  return Math.exp(LN_MIN + t * (LN_MAX - LN_MIN));
}
export function sliderFromExposure(seconds: number): number {
  const s = clampExposure(seconds);
  return (Math.log(s) - LN_MIN) / (LN_MAX - LN_MIN);
}

export interface ExposureTick {
  id: "5min" | "30min" | "1h" | "4h" | "12h" | "full";
  label: string;
  seconds: number;
  /** Slider position 0..1 on the log scale. */
  position: number;
}
const tick = (id: ExposureTick["id"], label: string, seconds: number): ExposureTick => ({ id, label, seconds, position: sliderFromExposure(seconds) });
export const EXPOSURE_TICKS: readonly ExposureTick[] = Object.freeze([
  tick("5min", "5 min", 5 * 60),
  tick("30min", "30 min", 30 * 60),
  tick("1h", "1 h", 3600),
  tick("4h", "4 h (a typical photo)", 4 * 3600),
  tick("12h", "12 h", 12 * 3600),
  tick("full", "Full circle \u00b7 23 h 56 min (one sidereal day)", MAX_EXPOSURE_SECONDS),
]);

/** Snaps to a tick when within `tolerance` of its slider position (default 0.02 of the slider's length). */
export function snapExposure(seconds: number, tolerance = 0.02): number {
  const p = sliderFromExposure(seconds);
  for (const t of EXPOSURE_TICKS) if (Math.abs(t.position - p) <= tolerance) return t.seconds;
  return clampExposure(seconds);
}

/** "2 h", "1 h 30 min", "5 min", "45 s" style duration (the full circle is handled by describeExposure). */
export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  const h = Math.floor(s / 3600);
  const m = Math.round((s - h * 3600) / 60);
  if (m === 60) return formatDuration((h + 1) * 3600);
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export interface ExposureReadout {
  seconds: number;
  arcDegrees: number;
  full: boolean;
  /** e.g. "Exposure 2 h \u00b7 trails sweep 30\u00b0", or "Full circle \u00b7 23 h 56 min (one sidereal day) \u00b7 trails sweep 360\u00b0". */
  text: string;
}

export function describeExposure(seconds: number): ExposureReadout {
  const s = clampExposure(seconds);
  const arc = arcDegreesForExposure(s);
  const full = isFullCircle(s);
  const arcText = arc >= 10 ? `${Math.round(arc)}\u00b0` : `${arc.toFixed(1)}\u00b0`;
  const text = full ? `Full circle \u00b7 23 h 56 min (one sidereal day) \u00b7 trails sweep 360\u00b0` : `Exposure ${formatDuration(s)} \u00b7 trails sweep ${arcText}`;
  return { seconds: s, arcDegrees: arc, full, text };
}

/** While the sky is playing, a trail grows with the simulated time since it started, up to the exposure, then keeps that length. */
export const trailArcAfterDegrees = (elapsedSeconds: number, exposureSeconds: number): number => arcDegreesForExposure(Math.min(Math.max(0, elapsedSeconds), clampExposure(exposureSeconds)));

/** Shown in the control's info tooltip (Kyle's honesty note). */
export const EXPOSURE_NOTE =
  "A real photograph can't run a full night of 24 hours, because daylight interrupts it, except in polar winter. The full circle is a visualisation: it is what one turn of the sky (a sidereal day, 23 h 56 min) would draw.";

/** Consistency with the rate in time.ts (15.0410686 degrees per hour): both give the same sidereal day to a few milliseconds. */
export const SIDEREAL_DAY_FROM_RATE_SECONDS = (360 / SIDEREAL_DEG_PER_HOUR) * 3600;
