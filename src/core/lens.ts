// The lens: one field-of-view control for every demo (round 2, item 14; design in ARCHITECTURE 5.9). Implements LensApi. Pure maths.
//
// FOV here is the HORIZONTAL field of view, in degrees. Focal lengths are full-frame (36 mm wide sensor) equivalents:
//   h = 2 * atan(36 / (2 f))        f = 18 / tan(h / 2)
//
// One projection, used by the shader, the HUD, the labels, picking and the tests, so a pixel maps to one angle everywhere.
// r is the distance from the screen centre as a fraction of the HALF WIDTH (1 at the left and right edges):
//   rectilinear:  tan(theta) = r * tan(h / 2)
//   equidistant:  theta      = r * (h / 2)
//   theta(r) = (1 - w) * atan(r * tan(h / 2)) + w * r * (h / 2),   w = fisheyeBlend(h) = smoothstep(104.25, 130, h)
// Both reach theta = h / 2 at r = 1, so the label "h degrees horizontal" is true for every w.
import type { LensMark } from "../contracts/core";

const DEG = Math.PI / 180;

export const FULL_FRAME_WIDTH_MM = 36 as const;
export const LENS_MIN_DEG = 10 as const;
export const LENS_MAX_DEG = 180 as const;

export const hFovFromFocalMm = (mm: number): number => (2 * Math.atan(FULL_FRAME_WIDTH_MM / (2 * mm))) / DEG;
/** 18 / tan(h / 2) mm. Meaningful for rectilinear values only. */
export const focalMmFromHFov = (hDeg: number): number => FULL_FRAME_WIDTH_MM / 2 / Math.tan((hDeg * DEG) / 2);

const mark = (key: LensMark["key"], label: string, focalMm: number): LensMark => ({ key, label, focalMm, hFovDeg: hFovFromFocalMm(focalMm) });

/**
 * The snap marks, narrowest first: 10.29, 23.91, 39.60, 69.39, 104.25 and 180 degrees.
 * The "eye" label is the brief's; Vikram's D17 recommends "Normal lens, 50 mm (close to natural view)" because 50 mm is a photographic
 * convention (see LENS_NOTES.fiftyMm), not a measured property of the eye. Arjun decides; change the one string here.
 */
export const LENS_MARKS: readonly LensMark[] = Object.freeze([
  mark("telephoto", "Telephoto 200 mm", 200),
  mark("portrait", "Portrait 85 mm", 85),
  mark("eye", "Human eye, natural view (50 mm)", 50),
  mark("phone", "Phone main camera (about 26 mm)", 26),
  mark("wide", "Wide 14 mm", 14),
  { key: "fisheye", label: "Fisheye", focalMm: null, hFovDeg: 180 },
]);

export const markByKey = (key: LensMark["key"]): LensMark => LENS_MARKS.find((m) => m.key === key)!;

/** The 50 mm mark, 39.6 degrees: the Observer view's default. */
export const LENS_DEFAULT_DEG: number = markByKey("eye").hFovDeg;
/** The 14 mm mark, 104.25 degrees: the widest purely rectilinear value, and where the blend to fisheye starts. */
export const RECTILINEAR_MAX_DEG: number = markByKey("wide").hFovDeg;
/** Fully equidistant from here. */
export const FISHEYE_FULL_DEG = 130;

/** `minDeg` lets a demo go below the global 10 degrees (Over the horizon uses 0.6875, the 3000 mm mark); everything else keeps the default. */
export const clampHFov = (hDeg: number, minDeg: number = LENS_MIN_DEG): number => (Number.isFinite(hDeg) ? Math.min(LENS_MAX_DEG, Math.max(minDeg, hDeg)) : LENS_DEFAULT_DEG);

/** 0 up to RECTILINEAR_MAX_DEG, 1 from FISHEYE_FULL_DEG, smoothstep between. */
export function fisheyeBlend(hDeg: number): number {
  const t = Math.min(1, Math.max(0, (clampHFov(hDeg) - RECTILINEAR_MAX_DEG) / (FISHEYE_FULL_DEG - RECTILINEAR_MAX_DEG)));
  return t * t * (3 - 2 * t);
}

/** three.js wants the vertical FOV: 2 * atan(tan(h / 2) / aspect). Only for the purely rectilinear range. */
export function vFovFromHFov(hDeg: number, aspect: number): number {
  const a = aspect > 0 && Number.isFinite(aspect) ? aspect : 1;
  return (2 * Math.atan(Math.tan((clampHFov(hDeg) * DEG) / 2) / a)) / DEG;
}

/** Angle from the optical axis (degrees) at radius r (0..1 of half width; may exceed 1 for the corners). Odd in r. */
export function angleFromRadius(r: number, hDeg: number): number {
  const h = clampHFov(hDeg);
  if (!Number.isFinite(r)) return r > 0 ? 90 : r < 0 ? -90 : 0;
  const w = fisheyeBlend(h);
  const half = (h * DEG) / 2;
  const rect = w < 1 ? Math.atan(r * Math.tan(half)) : 0;
  const fish = w > 0 ? r * half : 0;
  return ((1 - w) * rect + w * fish) / DEG;
}

/**
 * Inverse of angleFromRadius, by bisection (theta is strictly increasing in r). Accurate to better than 1e-9 in r.
 * Purely rectilinear lenses (w = 0) cannot place a direction 90 degrees or more off the axis: that gives +-Infinity.
 */
export function radiusFromAngle(thetaDeg: number, hDeg: number): number {
  const h = clampHFov(hDeg);
  if (Number.isNaN(thetaDeg)) return NaN;
  if (thetaDeg === 0) return 0;
  const sign = thetaDeg < 0 ? -1 : 1;
  const target = Math.abs(thetaDeg);
  if (!Number.isFinite(target) || (fisheyeBlend(h) === 0 && target >= 90)) return sign * Infinity;
  let lo = 0;
  let hi = 1;
  while (angleFromRadius(hi, h) < target) {
    lo = hi;
    hi *= 2;
    if (hi > 1e12) return sign * Infinity;
  }
  for (let i = 0; i < 200 && hi - lo > 1e-12 * Math.max(1, hi); i++) {
    const mid = (lo + hi) / 2;
    if (angleFromRadius(mid, h) < target) lo = mid;
    else hi = mid;
  }
  return (sign * (lo + hi)) / 2;
}

/** Screen pixels per degree at the centre of the image, for a canvas widthPx wide. Sets the compass tape scale. */
export function centrePxPerDeg(hDeg: number, widthPx: number): number {
  const h = clampHFov(hDeg);
  const w = fisheyeBlend(h);
  const half = (h * DEG) / 2;
  const radiansPerHalfWidth = (1 - w) * Math.tan(half) + w * half; // dr/dtheta at the centre is 1 / this
  return (widthPx / 2 / radiansPerHalfWidth) * DEG;
}

/** Diameter in pixels, at the centre of the picture, of a disc that spans sizeDeg (the Sun and the Moon: angles, not pixels). */
export const angularSizePx = (sizeDeg: number, hDeg: number, widthPx: number): number => sizeDeg * centrePxPerDeg(hDeg, widthPx);

export interface LensReadout {
  hFovDeg: number;
  /** "rectilinear" up to 104.25 degrees; "fisheye" as soon as the blend starts (w > 0). */
  projection: "rectilinear" | "fisheye";
  /** Full-frame equivalent focal length, rounded, for the rectilinear range only. null once the fisheye blend has started. */
  focalMm: number | null;
  /** "40\u00b0 horizontal \u00b7 like a 50 mm lens", or "150\u00b0 horizontal \u00b7 Fisheye projection". Always computed, never hard-coded. */
  text: string;
  /** The mark the value is on (within 0.05 degree), if any. */
  mark: LensMark | null;
}

export function describeLens(hDeg: number): LensReadout {
  const h = clampHFov(hDeg);
  const fisheye = fisheyeBlend(h) > 0;
  const focalMm = fisheye ? null : Math.round(focalMmFromHFov(h));
  const deg = `${Math.round(h)}\u00b0 horizontal`;
  return {
    hFovDeg: h,
    projection: fisheye ? "fisheye" : "rectilinear",
    focalMm,
    text: fisheye ? `${deg} \u00b7 Fisheye projection` : `${deg} \u00b7 like a ${focalMm} mm lens`,
    mark: LENS_MARKS.find((m) => Math.abs(m.hFovDeg - h) <= 0.05) ?? null,
  };
}

/** Human vision figures for the slider's info note, each with its source. Facts and our own arithmetic are kept apart. */
export const EYE_FACTS = Object.freeze({
  /** Wikipedia, "Visual field" (retrieved 2026-12-17): the normal monocular field extends about 60 degrees nasally and 107 degrees temporally from the vertical meridian, about 70 above and 80 below the horizontal. Cites Traquair (1938) and Ronne. */
  monocularNasalDeg: 60,
  monocularTemporalDeg: 107,
  aboveHorizontalDeg: 70,
  belowHorizontalDeg: 80,
  /** Our arithmetic from the figures above: each eye reaches 107 degrees outward, so the two eyes together span about 214 degrees side to side. */
  bothEyesHorizontalDeg: 2 * 107,
  /** Our arithmetic: the fields overlap where both eyes reach, 60 degrees each side of the centre. */
  binocularOverlapDeg: 2 * 60,
});

export const LENS_NOTES = Object.freeze({
  /** The info note under the slider. */
  peripheral:
    "Human vision, including the periphery, covers roughly 200\u00b0 side to side (each eye reaches about 107\u00b0 outward and 60\u00b0 inward), but sharp central vision is only a few degrees. A flat screen cannot show it all.",
  /** What the 50 mm mark rests on. Worded as a convention, not as a measurement of the eye. */
  fiftyMm:
    "50 mm is the 'normal lens' of 35 mm photography: a focal length close to the film diagonal (43 mm), chosen by convention because it gives a natural-looking perspective. It is not a measured property of the eye; the eye's field is much wider and uneven, and photography texts disagree on how closely 50 mm matches human sight.",
  sources: [
    { name: "Wikipedia: Visual field (Traquair, Clinical Perimetry, 1938; Ronne)", url: "https://en.wikipedia.org/wiki/Visual_field", retrieved: "2026-12-17", supports: "monocular field about 60\u00b0 nasal and 107\u00b0 temporal, 70\u00b0 up, 80\u00b0 down" },
    { name: "Wikipedia: Normal lens", url: "https://en.wikipedia.org/wiki/Normal_lens", retrieved: "2026-12-17", supports: "a normal lens has a focal length about the format's diagonal (43.27 mm for full frame); texts that say 50 mm 'approximates human vision' repeat a claim the page says tends to gloss over the differences between eyes and lenses" },
  ],
});
