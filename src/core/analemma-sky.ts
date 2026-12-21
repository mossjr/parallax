// The analemma, the rest of what the panel needs (src/core/analemma.ts holds the figure itself): today's dot, the readouts, the outside view and the below-horizon rule.
// Same clock rule as analemma.ts: a fixed UTC offset (local mean time, or the zone's standard time), so the clock time is the same on every day and the only things that move the dot are the equation of time and the declination.
// Globe Sun only (astro.ts); another model puts its own Sun on the same instants (analemmaEpochs).
import type { LatLon } from "../contracts/core";
import { SUN_RISE_SET_ALT_DEG } from "./astro";
import { analemmaEpochs, analemmaPoints, analemmaSummary, clockHours, eotSentence, pointAt, type AnalemmaPoint, type AnalemmaSummary } from "./analemma";
import { subsolarPoint, sunFull } from "./astro";

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** The fixed-offset clock for a place that follows the Sun's own longitude: local mean time, hours east of UTC. */
export const localMeanOffsetH = (lonDeg: number): number => lonDeg / 15;

/** A dot below the sunrise/sunset line (-0.833 degrees): drawn faint and dashed. */
export const isBelowHorizon = (altDeg: number): boolean => altDeg < SUN_RISE_SET_ALT_DEG;

/** The calendar year and the days since 1 January (0 = 1 January) on the fixed-offset clock. */
export function clockYearDoy(epochMs: number, utcOffsetH: number): { year: number; doy: number } {
  const d = new Date(epochMs + utcOffsetH * HOUR_MS), year = d.getUTCFullYear();
  return { year, doy: Math.round((Date.UTC(year, d.getUTCMonth(), d.getUTCDate()) - Date.UTC(year, 0, 1)) / DAY_MS) };
}

export interface AnalemmaToday extends AnalemmaPoint {
  /** The figure's clock time (hours since midnight on the fixed-offset clock) and year, taken from the instant: draw the figure for these and today's dot sits on it. */
  clockH: number;
  year: number;
}
/** Today's dot: the Sun at this instant, with the figure's clock time, year and day taken from it. */
export function analemmaToday(lat: number, lon: number, utcOffsetH: number, epochMs: number): AnalemmaToday {
  const { year, doy } = clockYearDoy(epochMs, utcOffsetH), obs: LatLon = { lat, lon };
  return { ...pointAt(obs, { doy, epochMs }), clockH: clockHours(epochMs, utcOffsetH), year };
}

export interface AnalemmaReadouts extends AnalemmaSummary {
  /** Today's equation of time in minutes (apparent minus mean) and in words: "Sun 14 min behind the clock". */
  eotNowMin: number;
  eotNowText: string;
  /** Today's declination, degrees. */
  declNowDeg: number;
}
/** The readouts for a place and instant: today's equation of time and declination, and the figure's height range at the clock time of that instant (daily samples, so the extremes are exact to a day). */
export function analemmaReadouts(lat: number, lon: number, utcOffsetH: number, epochMs: number): AnalemmaReadouts {
  const t = analemmaToday(lat, lon, utcOffsetH, epochMs);
  return { ...analemmaSummary(analemmaPoints(lat, lon, utcOffsetH, t.year, 1, t.clockH)), eotNowMin: t.eotMin, eotNowText: eotSentence(t.eotMin), declNowDeg: t.declDeg };
}

export interface SubsolarAnalemmaPoint {
  doy: number;
  epochMs: number;
  /** The place where the Sun is overhead: latitude is the declination, longitude is east-positive. */
  lat: number;
  lon: number;
}
/** The globe analemma (the outside view): where the Sun is overhead at the same UTC time on each day, every `stepDays`: the figure 8 on the ground. */
export function subsolarAnalemma(year: number, stepDays = 4, utcHour = 12): SubsolarAnalemmaPoint[] {
  return analemmaEpochs(year, 0, utcHour, stepDays).map((e) => { const p = subsolarPoint(e.epochMs); return { doy: e.doy, epochMs: e.epochMs, lat: p.lat, lon: p.lon }; });
}
/** The equation of time and declination at an instant: for the readouts beside the figure when no observer is involved. */
export const sunEotDecl = (epochMs: number): { eotMin: number; declDeg: number } => { const s = sunFull(epochMs); return { eotMin: s.equationOfTimeMin, declDeg: s.decDeg }; };
