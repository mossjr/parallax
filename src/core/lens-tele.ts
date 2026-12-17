// Telephoto and superzoom marks for the global lens slider, used by Demo 5 (Over the horizon), where people test with long lenses. The contract's LensApi (lens.ts) stops at 10 degrees, the 200 mm mark;
// the demo needs 400 mm, 1,000 mm and 3,000 mm, which are 5.15, 2.06 and 0.69 degrees across. Adding them to LensApi would change its literal types (LENS_MIN_DEG: 10), the saved Settings value and
// every demo's slider, so they live here until Vikram decides; nothing in lens.ts changes. Same conventions: horizontal field of view, 36 mm full-frame width, h = 2 atan(18 / f).
import { LENS_MARKS, focalMmFromHFov, hFovFromFocalMm } from "./lens";
import type { LensMark } from "../contracts/core";

export interface TeleMark {
  key: "tele400" | "tele1000" | "superzoom";
  label: string;
  focalMm: number;
  hFovDeg: number;
}
const tele = (key: TeleMark["key"], label: string, focalMm: number): TeleMark => ({ key, label, focalMm, hFovDeg: hFovFromFocalMm(focalMm) });

export const TELE_MARKS: readonly TeleMark[] = Object.freeze([
  tele("tele400", "Telephoto 400 mm", 400),
  tele("tele1000", "Super-telephoto 1000 mm", 1000),
  tele("superzoom", "Superzoom camera, 3000 mm", 3000),
]);

/** Every mark, narrowest first: 3000, 1000, 400, then the contract's 200 mm to fisheye. */
export const EXTENDED_LENS_MARKS: readonly (LensMark | TeleMark)[] = Object.freeze([...[...TELE_MARKS].reverse(), ...LENS_MARKS]);

/** The narrowest field the extended slider offers: the 3000 mm mark, 0.6875 degrees. */
export const TELE_MIN_DEG: number = TELE_MARKS[TELE_MARKS.length - 1]!.hFovDeg;
export const TELE_MAX_DEG = 180 as const;

export const clampHFovExtended = (hDeg: number, fallbackDeg: number = hFovFromFocalMm(50)): number => (Number.isFinite(hDeg) ? Math.min(TELE_MAX_DEG, Math.max(TELE_MIN_DEG, hDeg)) : fallbackDeg);

/**
 * The extended slider is logarithmic in focal length for the telephoto end (an even feel from 24 mm to 3,000 mm): position 0 is 3000 mm, position 1 is 200 mm (the contract's narrowest mark).
 * hFovDeg = 2 atan(18 / f) with f interpolated geometrically. Returns degrees.
 */
export function teleSliderToHFov(position: number): number {
  const t = Math.min(1, Math.max(0, position));
  const f = 3000 * Math.pow(200 / 3000, t);
  return hFovFromFocalMm(f);
}
export function hFovToTeleSlider(hDeg: number): number {
  const f = focalMmFromHFov(clampHFovExtended(hDeg));
  return Math.min(1, Math.max(0, Math.log(f / 3000) / Math.log(200 / 3000)));
}

/** Vertical field of view for a rectilinear camera of horizontal field hDeg and aspect (width / height); valid for the whole telephoto range (lens.ts clamps at 10 degrees). */
export const vFovFromHFovExtended = (hDeg: number, aspect: number): number => {
  const a = aspect > 0 && Number.isFinite(aspect) ? aspect : 1;
  return (2 * Math.atan(Math.tan(((clampHFovExtended(hDeg) * Math.PI) / 180) / 2) / a) * 180) / Math.PI;
};
