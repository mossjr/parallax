import type { Units } from "../core/units";
import { DISTANCE_LABEL, SPEED_LABEL, displaySlider, formatDistance, formatNumber, formatSpeed, kmToUnits, sliderValueToKm, type SliderLimits } from "../core/units";
import { currentSettings } from "./settings";

/**
 * The display edge for the Units setting (round 3). Everything in the app stays in km and km/h; these read `settings().units` at the moment
 * a number is written to the screen, through Karan's helpers in core/units.ts. A demo is built after the person has chosen (Settings is on
 * the title and menu screens), so reading it at build time and again when a readout is repainted is enough.
 */
export const currentUnits = (): Units => currentSettings().units;

/** "11,340 km" or "7,046 mi". */
export const fmtKm = (km: number, decimals?: number): string => formatDistance(km, currentUnits(), decimals);
/** "900 km/h" or "559 mph". */
export const fmtKmh = (kmh: number, decimals?: number): string => formatSpeed(kmh, currentUnits(), decimals);
/** The number only, with the unit written separately ("52 km across" reads "32 mi across"). */
export const fmtKmValue = (km: number, decimals?: number): string => formatNumber(kmToUnits(km, currentUnits()), decimals);
export const distanceUnit = (): string => DISTANCE_LABEL[currentUnits()];
export const speedUnit = (): string => SPEED_LABEL[currentUnits()];
/** A km value as the slider shows it (miles when that is the setting). Use for `panel.update(id, { value })`. */
export const kmToControl = (km: number): number => kmToUnits(km, currentUnits());

/** The properties of a slider whose stored value is in km. Spread it into a slider control. */
export interface KmSlider {
  min: number;
  max: number;
  step: number;
  value: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}

/**
 * A km slider shown in the chosen unit. The state keeps km: moving the thumb converts back with sliderValueToKm (clamped to the km limits, and
 * snapped to the exact default near the default notch, so Reset and dragging to the default give 4,828 and not 4,827.9). Limits are in km.
 */
export function kmSlider(limits: SliderLimits, valueKm: number, onKm: (km: number) => void, units: Units = currentUnits()): KmSlider {
  const d = displaySlider(limits, units);
  return {
    min: d.min,
    max: d.max,
    step: d.step,
    value: kmToUnits(valueKm, units),
    // a thumb within half a step of the default notch reads as the exact default (51.5 km, not the 52 the step grid rounds it to), as sliderValueToKm stores it
    format: (v) => `${formatNumber(Math.abs(v - d.default) < d.step / 2 ? d.default : v)} ${d.unitLabel}`,
    onChange: (v) => onKm(sliderValueToKm(v, units, limits)),
  };
}
