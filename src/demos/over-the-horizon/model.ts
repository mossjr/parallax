// Demo 5, "Over the horizon": the controls as plain data, and everything the panel and the readout card say about them. Pure (no DOM, no three.js).
// Every number comes from core/horizon.ts, so the readouts, the picture and the tests cannot disagree.
import type { PhotoRecord } from "../../contracts/core";
import {
  DEFAULT_HORIZON_PARAMS, DEFAULT_K_PRESET, DISTANCE_RANGE_KM, EYE_HEIGHT_RANGE_M, K_PRESETS, K_SLIDER_RANGE, RADIUS_RANGE_KM, WAVE_RANGE_M,
  degreesToPixels, globeVanishDistanceKm, horizonView, resolutionFlags,
  type HorizonParams, type HorizonView, type KPreset, type ModelView,
} from "../../core/horizon";
import { HORIZON_OBJECTS, objectById, type HorizonObject } from "../../core/horizon-objects";
import { EXTENDED_LENS_MARKS, TELE_MARKS } from "../../core/lens-tele";
import { formatDistance, formatNumber, type Units } from "../../core/units";

/* ------------------------------------------------------------------ the controls */

export type KChoice = KPreset["id"] | "custom";
export type ViewMode = "both" | "globe" | "flat";

export interface HorizonControls {
  eyeHeightM: number;
  distanceKm: number;
  objectId: string;
  kChoice: KChoice;
  /** Used when kChoice is "custom". */
  customK: number;
  waveHeightM: number;
  radiusKm: number;
  /** The demo's own lens: horizontal field of view of each panel, degrees (400 mm by default). */
  lensHFovDeg: number;
  /** Vertical scale of the profile strip: 1 (true), 10, 100, 1000, or "fit". */
  exaggeration: number | "fit";
  showOtherCut: boolean;
}

// The first screen shows a part hidden and a part visible: a container ship at 20 km from 2 m (Aditya's design), not a person, who is wholly hidden.
export const DEFAULT_OBJECT_ID = "container";
export const SAIL_SPEED = Object.freeze({ min: 0.1, max: 10, default: 1 });
/** The lens the demo opens at: the 400 mm mark (5.15 degrees across). */
export const DEFAULT_LENS_DEG = TELE_MARKS[0]!.hFovDeg;
export const LENS_RANGE = Object.freeze({ min: EXTENDED_LENS_MARKS[0]!.hFovDeg, max: 180 });

export const DEFAULT_CONTROLS: Readonly<HorizonControls> = Object.freeze({
  eyeHeightM: EYE_HEIGHT_RANGE_M.default,
  distanceKm: DISTANCE_RANGE_KM.default,
  objectId: DEFAULT_OBJECT_ID,
  kChoice: DEFAULT_K_PRESET,
  customK: 0.13,
  waveHeightM: WAVE_RANGE_M.default,
  radiusKm: DEFAULT_HORIZON_PARAMS.radiusKm,
  lensHFovDeg: DEFAULT_LENS_DEG,
  exaggeration: 1,
  showOtherCut: false,
});

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** The coefficient the controls stand for. */
export function kOf(c: Pick<HorizonControls, "kChoice" | "customK">): number {
  if (c.kChoice === "custom") return clamp(c.customK, K_SLIDER_RANGE.min, K_SLIDER_RANGE.max);
  return (K_PRESETS.find((p) => p.id === c.kChoice) ?? K_PRESETS.find((p) => p.id === DEFAULT_K_PRESET)!).k;
}

export const targetOf = (c: Pick<HorizonControls, "objectId">): HorizonObject => objectById(c.objectId) ?? objectById(DEFAULT_OBJECT_ID)!;

/** The inputs of core/horizon.ts for these controls (clamped to the ranges). */
export function paramsOf(c: HorizonControls): HorizonParams {
  return {
    eyeHeightM: clamp(c.eyeHeightM, EYE_HEIGHT_RANGE_M.min, EYE_HEIGHT_RANGE_M.max),
    distanceKm: clamp(c.distanceKm, DISTANCE_RANGE_KM.min, DISTANCE_RANGE_KM.max),
    targetHeightM: targetOf(c).heightM,
    k: kOf(c),
    radiusKm: clamp(c.radiusKm, RADIUS_RANGE_KM.min, RADIUS_RANGE_KM.max),
    waveHeightM: clamp(c.waveHeightM, WAVE_RANGE_M.min, WAVE_RANGE_M.max),
  };
}
export const viewOf = (c: HorizonControls): HorizonView => horizonView(paramsOf(c));

/* ------------------------------------------------------------------ log sliders */

/** A log slider keeps its value as log10, so the thumb moves evenly in ratio. These turn a position into the number it stands for. */
export const toLog = (v: number): number => Math.log10(v);
/** 3 significant figures, snapped to a mark when the thumb is within a hair of it, so the default (2 m, 20 km) is exact. */
export function fromLog(pos: number, snapTo: readonly number[] = []): number {
  const v = 10 ** pos;
  for (const m of snapTo) if (Math.abs(Math.log10(m) - pos) < 0.012) return m;
  return Number(v.toPrecision(3));
}

/* ------------------------------------------------------------------ text */

const DASH = "\u2014";

/** A length for a readout: "0.4 µm", "3.2 mm", "2.24 m", "713.5 m", "2.99 km". */
export function formatLength(m: number, units: Units = "km"): string {
  if (!Number.isFinite(m)) return DASH;
  const a = Math.abs(m);
  if (a === 0) return "0 m";
  if (a < 1e-6) return "less than a micron";
  if (a < 1e-3) return `${formatNumber(m * 1e6, 2)} \u00b5m`;
  if (a < 1) return `${formatNumber(m * 1000, a < 0.01 ? 2 : 1)} mm`;
  if (a < 1000) return `${formatNumber(m, a < 100 ? 2 : 1)} m`;
  return formatDistance(m / 1000, units, 2);
}

/** An angle for a readout: degrees when 1 or more, arcminutes down to 1, arcseconds below. */
export function formatAngle(deg: number): string {
  if (!Number.isFinite(deg)) return DASH;
  const a = Math.abs(deg);
  if (a >= 1) return `${formatNumber(deg, 2)}\u00b0`;
  const arcmin = deg * 60;
  if (Math.abs(arcmin) >= 1) return `${formatNumber(arcmin, 2)}\u2032`;
  return `${formatNumber(arcmin * 60, 1)}\u2033`;
}

export const pixelsText = (px: number): string => (px < 1 ? "below one pixel" : px < 10 ? `${formatNumber(px, 1)} pixels tall` : `${formatNumber(px, 0)} pixels tall`);

/* ------------------------------------------------------------------ how big the effect is at this lens */

/** Height in pixels of a thing h metres tall at d km, seen through a lens of hFov degrees across a panel panelWidthPx wide (design 6.6.2 item 1). */
export function pixelsTall(heightM: number, distanceKm: number, hFovDeg: number, panelWidthPx: number): number {
  if (!(distanceKm > 0) || heightM <= 0) return 0;
  const deg = (Math.atan(heightM / (distanceKm * 1000)) * 180) / Math.PI;
  return degreesToPixels(deg, hFovDeg, panelWidthPx);
}

/** The lens (from the extended marks) at which the hidden part is at least `fraction` of the frame height, the widest such lens; null when none shows it. */
export function zoomToSee(
  c: HorizonControls, panelAspect = 16 / 10, fraction = 0.05,
): { hFovDeg: number; label: string; focalMm: number } | { none: true; reason: string } {
  const v = viewOf(c);
  const hidden = v.globe.hiddenM;
  if (hidden <= 0) return { none: true, reason: "Nothing is hidden at this distance on the Globe model, so there is nothing to zoom to." };
  const deg = (Math.atan(hidden / (v.params.distanceKm * 1000)) * 180) / Math.PI;
  const marks = [...EXTENDED_LENS_MARKS].sort((a, b) => b.hFovDeg - a.hFovDeg); // widest first
  for (const m of marks) {
    const vDeg = vFovDeg(m.hFovDeg, panelAspect);
    if (deg / vDeg >= fraction) return { hFovDeg: m.hFovDeg, label: m.label, focalMm: 18 / Math.tan((m.hFovDeg * Math.PI) / 360) };
  }
  return { none: true, reason: "No lens in this demo's range shows it: the hidden part is under 5% of the frame even at 3,000 mm." };
}
/** Vertical field of view in degrees for a horizontal one and an aspect ratio (width / height). */
export const vFovDeg = (hDeg: number, aspect: number): number => (2 * Math.atan(Math.tan((hDeg * Math.PI) / 360) / aspect) * 180) / Math.PI;

/* ------------------------------------------------------------------ the readout card */

export interface ReadoutRow {
  key: string;
  label: string;
  globe: { value: string; note?: string };
  flat: { value: string; note?: string };
}

/** The rows of the card, both models side by side, from the same HorizonView the picture uses. `panelWidthPx` is one panel's width. */
export function readoutRows(c: HorizonControls, units: Units, panelWidthPx = 720): ReadoutRow[] {
  const v = viewOf(c);
  const p = v.params;
  const g = v.globe;
  const f = v.flat;
  const lens = c.lensHFovDeg;
  const t = targetOf(c);
  const gPx = pixelsTall(g.hiddenM, p.distanceKm, lens, panelWidthPx);
  const flags = (m: ModelView) => resolutionFlags(m.angularHeightDeg, lens, panelWidthPx);
  const gFlags = flags(g);
  const fFlags = flags(f);
  const flagNote = (m: ModelView, fl: ReturnType<typeof flags>): string | undefined =>
    m.fullyHidden ? "nothing of it is above the horizon" : fl.belowEye ? "below what the eye can resolve" : fl.belowOnePixel ? "below one pixel at this lens" : undefined;
  const vanishGlobe = globeVanishDistanceKm(p);
  const rows: ReadoutRow[] = [
    {
      key: "horizon", label: "Horizon distance",
      globe: { value: g.horizonDistanceKm === null ? DASH : formatDistance(g.horizonDistanceKm, units, 2) },
      flat: { value: "none", note: "the water runs level to eye height" },
    },
    {
      key: "dip", label: "Horizon below eye level",
      globe: { value: formatAngle(g.horizonDipDeg) },
      flat: { value: "0", note: "at eye level" },
    },
    {
      key: "hidden", label: `Hidden part of the ${t.label.toLowerCase()}`,
      globe: { value: formatLength(g.hiddenM, units), ...(g.hiddenM > 0 ? { note: pixelsText(gPx) + " at this lens" } : { note: "none hidden" }) },
      flat: { value: "0: no geometric hiding" },
    },
    {
      key: "visible", label: "Visible height",
      globe: { value: formatLength(g.visibleM, units), note: `${formatNumber((g.visibleM / Math.max(1e-9, p.targetHeightM)) * 100, 1)}% of ${formatLength(p.targetHeightM, units)}` },
      flat: { value: formatLength(f.visibleM, units), note: `100% of ${formatLength(p.targetHeightM, units)}` },
    },
    {
      key: "angular", label: "Angular height (visible part)",
      globe: { value: formatAngle(g.angularHeightDeg), ...(flagNote(g, gFlags) ? { note: flagNote(g, gFlags)! } : {}) },
      flat: { value: formatAngle(f.angularHeightDeg), ...(flagNote(f, fFlags) ? { note: flagNote(f, fFlags)! } : {}) },
    },
    {
      key: "gone", label: "Distance at which it is all gone",
      globe: { value: formatDistance(vanishGlobe, units, 1), note: "top below the horizon line" },
      flat: { value: "never", note: `it shrinks; under the eye's 1\u2032 limit beyond ${formatDistance(flatLimitKm(p.targetHeightM), units, 1)}` },
    },
  ];
  return rows;
}

/** The distance at which a thing H metres tall shrinks to the eye's 1 arcminute on a plane, km. */
export const flatLimitKm = (heightM: number): number => heightM / Math.tan((1 / 60) * (Math.PI / 180)) / 1000;

/* ------------------------------------------------------------------ sail away */

export interface Sail {
  playing: boolean;
  /** Distance of the target now, km (the control's value while not sailing). */
  distanceKm: number;
  /** Km of distance per second of demo time. */
  speed: number;
}

/** Advance the target outward. Stops at the limit of the range. Returns the new state and whether it just arrived. */
export function sailStep(s: Sail, dtS: number): { sail: Sail; arrived: boolean } {
  if (!s.playing) return { sail: s, arrived: false };
  const d = s.distanceKm + s.speed * dtS;
  if (d >= DISTANCE_RANGE_KM.max) return { sail: { ...s, distanceKm: DISTANCE_RANGE_KM.max, playing: false }, arrived: true };
  return { sail: { ...s, distanceKm: d }, arrived: false };
}

/** "A ship at 20 km/h would take 3 minutes to cover that in one second of demo time" as a number of minutes per demo second. */
export const shipMinutesPerSecond = (speedKmPerS: number, shipKmh = 20): number => (speedKmPerS / shipKmh) * 60;

/* ------------------------------------------------------------------ photos with a stated setup */

export interface PhotoPrediction {
  photoId: string;
  setup: string;
  /** What had to be assumed (empty when the file page states everything). */
  assumed: string[];
  globe: { hiddenM: number; visibleM: number };
  flat: { hiddenM: number; visibleM: number };
  targetLabel: string;
  targetHeightM: number;
}

/** The skyline photos have a stated distance but no target height: the preset is aimed at the tallest named building we have a cited height for. */
export const SKYLINE_REFERENCE_ID = "willis";

/**
 * What each model predicts for a photo's stated setup. A photo with no stated distance gets none. What the file page does not state (eye height,
 * the target's height) is filled from the current controls or the reference building, and said so, so nothing is presented as the photographer's.
 */
export function photoPrediction(photo: PhotoRecord, c: HorizonControls, units: Units = "km"): PhotoPrediction | null {
  const h = photo.horizon;
  if (!h || h.distanceKm === undefined || !(h.distanceKm > 0)) return null;
  const assumed: string[] = [];
  let eye = h.eyeHeightM;
  if (eye === undefined) {
    eye = c.eyeHeightM;
    assumed.push(`eye height not stated: your setting, ${formatLength(eye, units)}`);
  }
  let targetM = h.targetHeightM;
  let label = h.targetLabel ?? "target";
  if (targetM === undefined) {
    // the object the photo shows (its cited height from its base or the water), else the reference building
    const ref = (photo.objectId ? objectById(photo.objectId) : undefined) ?? objectById(SKYLINE_REFERENCE_ID);
    if (!ref) return null;
    targetM = ref.heightM;
    label = `${label} (${ref.label})`;
    assumed.push(`target height not stated: ${ref.label}, ${formatLength(ref.heightM, units)} from its base`);
  }
  const v = horizonView({ ...paramsOf(c), eyeHeightM: eye, distanceKm: h.distanceKm, targetHeightM: targetM });
  return {
    photoId: photo.id,
    setup: `${formatDistance(h.distanceKm, units, 1)}, ${formatLength(eye, units)} eye height`,
    assumed,
    globe: { hiddenM: v.globe.hiddenM, visibleM: v.globe.visibleM },
    flat: { hiddenM: v.flat.hiddenM, visibleM: v.flat.visibleM },
    targetLabel: label,
    targetHeightM: targetM,
  };
}

/**
 * The photos for the card, the selected object's first and the rest after them, each group in the order of the manifest (a stable sort).
 * `count` is how many are of the selected object, so the card can say so (and say plainly when there are none).
 */
export function photosForObject(photos: readonly PhotoRecord[], objectId: string): { ordered: PhotoRecord[]; count: number } {
  // within the selected object's photos, the ones with a stated distance come first: those are the ones "Match this photo" can use
  const mine = photos.filter((p) => p.objectId === objectId).sort((a, b) => Number(b.horizon?.distanceKm !== undefined) - Number(a.horizon?.distanceKm !== undefined));
  return { ordered: [...mine, ...photos.filter((p) => p.objectId !== objectId)], count: mine.length };
}

export const horizonPhotos = (photos: readonly PhotoRecord[]): PhotoRecord[] => photos.filter((p) => p.demo === "over-the-horizon");
export { HORIZON_OBJECTS };
