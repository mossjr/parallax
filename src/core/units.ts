// Global "Units: Kilometres | Miles" setting (round 3). Everything in core stays in km and km/h; these helpers convert at the display edge only,
// so the maths, the contracts, the saved model parameters and the tests never see miles. Pure and dependency-free.

export type Units = "km" | "mi";
export const UNITS: readonly Units[] = Object.freeze(["km", "mi"] as Units[]);
export const DEFAULT_UNITS: Units = "km";

/**
 * Kilometres in one (international) mile: exactly 1.609344. NIST Guide to the SI (SP 811), Appendix B.8: "mile (mi) -> kilometer (km) 1.609 344 E+00", printed in boldface (exact);
 * "mile per hour (mi/h) -> kilometer per hour (km/h) 1.609 344 E+00", also exact. Read 2026-12-17:
 * https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b8
 * (The U.S. survey mile is 1.609 347 km, 2 parts per million longer; it is not used. Neither is the nautical mile, 1.852 km.)
 */
export const KM_PER_MILE = 1.609344;

export const UNIT_NAMES: Readonly<Record<Units, string>> = Object.freeze({ km: "Kilometres", mi: "Miles" });
export const DISTANCE_LABEL: Readonly<Record<Units, string>> = Object.freeze({ km: "km", mi: "mi" });
export const SPEED_LABEL: Readonly<Record<Units, string>> = Object.freeze({ km: "km/h", mi: "mph" });

/** A stored or typed value to a Units; anything that is not "km" or "mi" gives the default (so a bad localStorage entry cannot break the app). */
export const parseUnits = (v: unknown): Units => (v === "mi" ? "mi" : v === "km" ? "km" : DEFAULT_UNITS);

/** km to the chosen unit (identity for km). The same function converts km/h to mph. */
export const kmToUnits = (km: number, units: Units): number => (units === "mi" ? km / KM_PER_MILE : km);
/** The inverse: what the app stores. */
export const unitsToKm = (value: number, units: Units): number => (units === "mi" ? value * KM_PER_MILE : value);
export const kmhToUnits = kmToUnits;
export const unitsToKmh = unitsToKm;

/* ------------------------------------------------------------------ text */

const DASH = "\u2014";

/** 12345.678 -> "12,346" (en style: comma thousands, point decimal, so tests and screenshots are the same on every machine). */
function group(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * A number for a readout. `decimals` fixed if given; otherwise by size: 100 or more gives none, 10 to 100 one, under 10 two (so 5,000 and 559 and 32.3 and 0.52 read naturally).
 * Trailing zeros are dropped ("52" not "52.0"). Not finite gives an em dash, never "NaN".
 */
export function formatNumber(x: number, decimals?: number): string {
  if (!Number.isFinite(x)) return DASH;
  const d = decimals ?? (Math.abs(x) >= 100 ? 0 : Math.abs(x) >= 10 ? 1 : 2);
  let s = Math.abs(x).toFixed(Math.max(0, Math.min(6, d)));
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  const [i, f] = s.split(".") as [string, string | undefined];
  const out = group(i) + (f ? `.${f}` : "");
  return x < 0 && Number(s) !== 0 ? `-${out}` : out;
}

/** The number only, in the chosen unit: formatDistanceValue(11340, "mi") = "7,046". */
export const formatDistanceValue = (km: number, units: Units, decimals?: number): string => formatNumber(kmToUnits(km, units), decimals);
export const formatSpeedValue = (kmh: number, units: Units, decimals?: number): string => formatNumber(kmToUnits(kmh, units), decimals);

/** "11,340 km" or "7,046 mi". */
export const formatDistance = (km: number, units: Units, decimals?: number): string => (Number.isFinite(km) ? `${formatDistanceValue(km, units, decimals)} ${DISTANCE_LABEL[units]}` : DASH);
/** "900 km/h" or "559 mph". */
export const formatSpeed = (kmh: number, units: Units, decimals?: number): string => (Number.isFinite(kmh) ? `${formatSpeedValue(kmh, units, decimals)} ${SPEED_LABEL[units]}` : DASH);

/* ------------------------------------------------------------------ sliders */

export interface SliderLimits {
  min: number;
  max: number;
  step: number;
  default: number;
}

/** 62.1 -> 50, 6.2 -> 5, 120 -> 100: the largest 1, 2 or 5 times a power of ten not above x (never 0). */
export function niceStep(x: number): number {
  if (!(x > 0) || !Number.isFinite(x)) return 1;
  const p = 10 ** Math.floor(Math.log10(x));
  const m = x / p;
  return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p;
}

export interface DisplaySlider extends SliderLimits {
  units: Units;
  unitLabel: string;
}

/**
 * Slider limits in the display unit, from limits in km (or km/h). In km they are returned as they are. In miles the step becomes a 1, 2 or 5 step near the converted one,
 * min is rounded UP and max DOWN to a multiple of it (so the slider never offers a value outside the km limits), and `default` is the exact converted default
 * (not rounded to the step: it is the notch the Reset puts the thumb on).
 * Keep the saved value in km. Only call sliderValueToKm when the person moves the slider, never to read the thumb back, because an <input type=range> rounds its value to its step.
 */
export function displaySlider(limits: SliderLimits, units: Units): DisplaySlider {
  if (units === "km") return { ...limits, units, unitLabel: DISTANCE_LABEL.km };
  const step = niceStep(limits.step / KM_PER_MILE);
  const eps = 1e-9;
  return {
    units,
    unitLabel: DISTANCE_LABEL.mi,
    step,
    min: Math.ceil(limits.min / KM_PER_MILE / step - eps) * step,
    max: Math.floor(limits.max / KM_PER_MILE / step + eps) * step,
    default: limits.default / KM_PER_MILE,
  };
}

/** The same for a speed slider: km/h limits to mph limits. */
export const displaySpeedSlider = (limits: SliderLimits, units: Units): DisplaySlider => {
  const s = displaySlider(limits, units);
  return { ...s, unitLabel: SPEED_LABEL[units] };
};

/**
 * What the person dragged to, back to km (or km/h) to store. Clamped to the km limits. A thumb within half a step of the default notch returns the exact default, so dragging to the
 * default (or pressing Reset) gives back 5,000 and not 4,999.9 or 5,010.
 */
export function sliderValueToKm(value: number, units: Units, limits: SliderLimits): number {
  if (!Number.isFinite(value)) return limits.default;
  const d = displaySlider(limits, units);
  if (Math.abs(value - d.default) < d.step / 2) return limits.default;
  const km = unitsToKm(value, units);
  return Math.min(limits.max, Math.max(limits.min, km));
}

/* ------------------------------------------------------------------ parameter rows */

export interface ParamRowLike {
  value: number | string;
  unit: string;
  default: number | string;
}

/** Rows from describeFlatParams (or the Moon's) in the chosen unit: only rows whose unit is "km" change; the label becomes "mi" and value and default are converted. Others pass through. */
export function paramRowsInUnits<T extends ParamRowLike>(rows: readonly T[], units: Units): T[] {
  return rows.map((r) =>
    r.unit === "km" && units === "mi" && typeof r.value === "number" && typeof r.default === "number"
      ? { ...r, value: kmToUnits(r.value, units), default: kmToUnits(r.default, units), unit: DISTANCE_LABEL.mi }
      : r,
  );
}
