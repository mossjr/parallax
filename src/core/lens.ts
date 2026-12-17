// The field-of-view (lens) control shared by every demo (round 2, item 14). Pure maths and data; the app draws the slider.
//
// Conventions: FOV here is HORIZONTAL, in degrees. Camera-lens equivalents are for a full-frame (35 mm) sensor, 36 mm wide:
//   hfov = 2 * atan(36 / (2 f))      f = 18 / tan(hfov / 2)
// Above FISHEYE_FROM_DEG the picture should be drawn with an equidistant fisheye projection (screen distance from the centre proportional to
// the angle from the view direction) instead of the usual flat perspective, which stretches badly at wide angles.
// Angles are what the app shows (Sun and Moon sizes, altitude ruler, compass tape), so use `screenFractionFromAngle` for anything that is
// drawn at an angular position or size: the numbers then stay right at every FOV.

const DEG = Math.PI / 180;

/** Width of the full-frame sensor the focal lengths refer to. */
export const FULL_FRAME_WIDTH_MM = 36;

export type LensProjection = "rectilinear" | "fisheye";

export interface LensMark {
  id: "telephoto" | "portrait" | "eye" | "phone" | "wide" | "fisheye";
  label: string;
  /** Full-frame equivalent focal length. null for the fisheye, whose 180 degrees is a projection, not a focal length of the flat-perspective formula. */
  focalMm: number | null;
  /** Horizontal field of view, degrees: computed from focalMm, or 180 for the fisheye. */
  hfovDeg: number;
  note?: string;
}

export const hfovFromFocalMm = (focalMm: number): number => 2 * Math.atan(FULL_FRAME_WIDTH_MM / (2 * focalMm)) / DEG;
export const focalMmFromHfov = (hfovDeg: number): number => FULL_FRAME_WIDTH_MM / 2 / Math.tan((hfovDeg * DEG) / 2);

const mark = (id: LensMark["id"], label: string, focalMm: number, note?: string): LensMark => ({ id, label, focalMm, hfovDeg: hfovFromFocalMm(focalMm), ...(note ? { note } : {}) });

/** The snap marks, narrowest first. Values: 10.3, 23.9, 39.6, 69.4, 104.3, 180 degrees. */
export const LENS_MARKS: readonly LensMark[] = Object.freeze([
  mark("telephoto", "Telephoto 200 mm", 200),
  mark("portrait", "Portrait 85 mm", 85),
  mark("eye", "Human eye, natural view (50 mm)", 50, "The 50 mm \"normal lens\" is a photographic convention for a natural-looking view, not a measurement of the eye."),
  mark("phone", "Phone main camera (about 26 mm)", 26),
  mark("wide", "Wide 14 mm", 14),
  { id: "fisheye", label: "Fisheye", focalMm: null, hfovDeg: 180, note: "Fisheye projection" },
]);

export const markById = (id: LensMark["id"]): LensMark => LENS_MARKS.find((m) => m.id === id)!;

export const MIN_HFOV_DEG = 10;
export const MAX_HFOV_DEG = 180;
/** From this horizontal FOV up, draw with the equidistant fisheye projection. At or below it, ordinary perspective. */
export const FISHEYE_FROM_DEG = 110;
/** Observer view starts at the "human eye, natural view" mark. */
export const DEFAULT_OBSERVER_HFOV_DEG = markById("eye").hfovDeg;
/** Outside view starts at the same value unless the app decides otherwise (it frames the Earth by distance, not by lens). */
export const DEFAULT_OUTSIDE_HFOV_DEG = DEFAULT_OBSERVER_HFOV_DEG;

export const clampHfov = (hfovDeg: number): number => (Number.isFinite(hfovDeg) ? Math.min(MAX_HFOV_DEG, Math.max(MIN_HFOV_DEG, hfovDeg)) : DEFAULT_OBSERVER_HFOV_DEG);

export const projectionFor = (hfovDeg: number): LensProjection => (hfovDeg > FISHEYE_FROM_DEG ? "fisheye" : "rectilinear");

export interface LensReadout {
  hfovDeg: number;
  projection: LensProjection;
  /** Full-frame equivalent focal length, rounded, for flat perspective only. null in fisheye projection. */
  focalMm: number | null;
  /** e.g. "62 degrees horizontal, like a 30 mm lens" or "150 degrees horizontal, fisheye projection". Uses the degree sign. */
  text: string;
  /** The snap mark the value is on (within 0.5 degree), if any. */
  mark: LensMark | null;
}

export function describeLens(hfovDeg: number): LensReadout {
  const h = clampHfov(hfovDeg);
  const projection = projectionFor(h);
  const near = LENS_MARKS.find((m) => Math.abs(m.hfovDeg - h) <= 0.5) ?? null;
  const focalMm = projection === "rectilinear" ? Math.round(focalMmFromHfov(h)) : null;
  const deg = `${Math.round(h)}\u00b0 horizontal`;
  const text = projection === "rectilinear" ? `${deg} \u00b7 like a ${focalMm} mm lens` : `${deg} \u00b7 Fisheye projection`;
  return { hfovDeg: h, projection, focalMm, text, mark: near };
}

/** Snaps to the nearest mark when within `toleranceDeg` (default 2), otherwise returns the value unchanged (clamped). */
export function snapHfov(hfovDeg: number, toleranceDeg = 2): number {
  const h = clampHfov(hfovDeg);
  let best: LensMark | null = null;
  for (const m of LENS_MARKS) if (Math.abs(m.hfovDeg - h) <= toleranceDeg && (!best || Math.abs(m.hfovDeg - h) < Math.abs(best.hfovDeg - h))) best = m;
  return best ? best.hfovDeg : h;
}

/** Mouse wheel zoom: scroll up (negative deltaY) narrows the view, down widens it, by a fixed ratio per notch so it feels the same at every FOV. */
export function hfovAfterWheel(hfovDeg: number, deltaY: number, sensitivity = 0.0012): number {
  if (!Number.isFinite(deltaY)) return clampHfov(hfovDeg);
  return clampHfov(clampHfov(hfovDeg) * Math.exp(Math.max(-600, Math.min(600, deltaY)) * sensitivity));
}

/**
 * Where an angle from the view centre lands on screen, as a fraction of the HALF width (0 = centre, +-1 = the edge of the picture).
 * Rectilinear: tan(angle) / tan(hfov / 2). Fisheye (equidistant): angle / (hfov / 2). Angles beyond the projection's reach return +-Infinity
 * (rectilinear at 90 degrees or more) or are clamped to the 180 degree picture (fisheye).
 */
export function screenFractionFromAngle(angleDeg: number, hfovDeg: number): number {
  const h = clampHfov(hfovDeg);
  if (projectionFor(h) === "fisheye") return angleDeg / (h / 2);
  const a = Math.abs(angleDeg);
  if (a >= 90) return angleDeg < 0 ? -Infinity : Infinity;
  return Math.tan(angleDeg * DEG) / Math.tan((h * DEG) / 2);
}

/** The reverse: the angle from the view centre at a given fraction of the half width. */
export function angleFromScreenFraction(fraction: number, hfovDeg: number): number {
  const h = clampHfov(hfovDeg);
  if (projectionFor(h) === "fisheye") return fraction * (h / 2);
  return Math.atan(fraction * Math.tan((h * DEG) / 2)) / DEG;
}

/** Width on screen, as a fraction of the full picture width, of something that spans `sizeDeg` and is centred at `offsetDeg` from the view centre. */
export function screenWidthFraction(sizeDeg: number, offsetDeg: number, hfovDeg: number): number {
  return Math.abs(screenFractionFromAngle(offsetDeg + sizeDeg / 2, hfovDeg) - screenFractionFromAngle(offsetDeg - sizeDeg / 2, hfovDeg)) / 2;
}

/** Vertical FOV for a picture of the given width / height, from the horizontal one (three.js wants the vertical one for a perspective camera). */
export function verticalFovDeg(hfovDeg: number, aspect: number): number {
  const h = clampHfov(hfovDeg);
  const a = aspect > 0 ? aspect : 1;
  if (projectionFor(h) === "fisheye") return h / a;
  return (2 * Math.atan(Math.tan((h * DEG) / 2) / a)) / DEG;
}

/** What the eye can do, with the sources. Facts only: the "50 mm = natural" convention is in LENS_MARKS' note. */
export const EYE_FACTS = Object.freeze({
  /** Wikipedia, "Visual field" (retrieved 2026-12-17), citing Traquair, Clinical Perimetry (1938) and Ronne. */
  monocularNasalDeg: 60,
  monocularTemporalDeg: 107,
  /** Our arithmetic from the two lines above: each eye reaches 107 degrees outward, so both together span about 214 degrees side to side. */
  bothEyesHorizontalDeg: 2 * 107,
  /** Our arithmetic: the two eyes' fields overlap where both reach, 60 degrees each side of the centre. */
  binocularOverlapDeg: 2 * 60,
  maculaDeg: 17,
  foveaDeg: 5.2,
  foveolaDeg: 1.2,
  /** The note shown with the slider. */
  note: "Full human vision including the periphery is roughly 200\u00b0 or more side to side (each eye reaches about 107\u00b0 outward). It cannot be shown flat on a screen.",
  sources: [
    { name: "Wikipedia: Visual field (Traquair 1938; Ronne)", url: "https://en.wikipedia.org/wiki/Visual_field", retrieved: "2026-12-17" },
    { name: "Wikipedia: Normal lens (on 35 mm film, 40 to 58 mm are considered normal; 50 mm is the usual choice)", url: "https://en.wikipedia.org/wiki/Normal_lens", retrieved: "2026-12-17" },
  ],
});
