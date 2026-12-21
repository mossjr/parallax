// The analemma: where the Sun stands at the SAME clock time on different days of one year. A fixed clock time means a fixed offset from UTC (the
// zone's standard time, no daylight-saving jumps), so the figure is the Sun's position at the observer's time of day sampled every few days.
// Globe model: the Sun's altitude and azimuth from Meeus (astro.ts). Other models call analemmaEpochs and put their own Sun through the same
// instants (flatSunView), so each model draws its own figure. Pure: no DOM, no three.js.
import { horizontalFrom, sunFull } from "./astro";
import { zoneOffsetMinutes } from "./time";
import type { LatLon } from "../contracts/core";

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

export interface AnalemmaEpoch {
  /** Days after 1 January of the year (0 = 1 January). */
  doy: number;
  epochMs: number;
}

export interface AnalemmaPoint extends AnalemmaEpoch {
  altDeg: number;
  azDeg: number;
  /** The Sun's declination at that instant, degrees. */
  declDeg: number;
  /** Equation of time, minutes: apparent solar time minus mean solar time (positive: a sundial reads ahead of the clock). */
  eotMin: number;
}

/** The zone's standard-time offset from UTC in hours for a year (the smaller of the January and July offsets: daylight saving only ever adds). */
export function standardOffsetHours(timeZone: string, year: number): number {
  const a = zoneOffsetMinutes(Date.UTC(year, 0, 1, 12), timeZone);
  const b = zoneOffsetMinutes(Date.UTC(year, 6, 1, 12), timeZone);
  return Math.min(a, b) / 60;
}

/** The clock time of day, 0 to 24 hours, at a fixed UTC offset. */
export function clockHours(epochMs: number, utcOffsetH: number): number {
  const h = ((epochMs / HOUR_MS + utcOffsetH) % 24 + 24) % 24;
  return h;
}

/** Instants for the Sun at one clock time, every `stepDays` days from 1 January: doy 0, step, 2 step, ... while doy < the length of the year. */
export function analemmaEpochs(year: number, utcOffsetH: number, clockH: number, stepDays = 4): AnalemmaEpoch[] {
  const step = Math.max(1, Math.round(stepDays));
  const start = Date.UTC(year, 0, 1);
  const days = (Date.UTC(year + 1, 0, 1) - start) / DAY_MS;
  const out: AnalemmaEpoch[] = [];
  for (let d = 0; d < days; d += step) out.push({ doy: d, epochMs: start + d * DAY_MS + (clockH - utcOffsetH) * HOUR_MS });
  return out;
}

/** The globe model's analemma for an observer (the Sun's true direction, no refraction). `clockH` defaults to local noon. */
export function analemmaPoints(lat: number, lon: number, utcOffsetH: number, year: number, stepDays = 4, clockH = 12): AnalemmaPoint[] {
  const obs: LatLon = { lat, lon };
  return analemmaEpochs(year, utcOffsetH, clockH, stepDays).map((e) => pointAt(obs, e));
}

export function pointAt(obs: LatLon, e: AnalemmaEpoch): AnalemmaPoint {
  const s = sunFull(e.epochMs);
  const a = horizontalFrom(s.raDeg, s.decDeg, obs, s.gastDeg);
  return { ...e, altDeg: a.altDeg, azDeg: a.azDeg, declDeg: s.decDeg, eotMin: s.equationOfTimeMin };
}

export type KeyDateKind = "equinox" | "solstice";
export interface AnalemmaKeyDate extends AnalemmaEpoch {
  kind: KeyDateKind;
  /** English month name of the date at the fixed offset ("March"). */
  month: string;
  /** "March equinox", "June solstice", ... */
  name: string;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

/** The two equinoxes and two solstices of the year, to the day (from the Sun's declination at this clock time), as instants to place on the figure. */
export function analemmaKeyDates(year: number, utcOffsetH: number, clockH: number): AnalemmaKeyDate[] {
  const all = analemmaEpochs(year, utcOffsetH, clockH, 1);
  const dec = all.map((e) => sunFull(e.epochMs).decDeg);
  const picks: { kind: KeyDateKind; i: number }[] = [];
  let max = 0;
  let min = 0;
  for (let i = 0; i < dec.length; i++) {
    if (dec[i]! > dec[max]!) max = i;
    if (dec[i]! < dec[min]!) min = i;
  }
  picks.push({ kind: "solstice", i: max }, { kind: "solstice", i: min });
  for (let i = 1; i < dec.length; i++) if (dec[i - 1]! * dec[i]! <= 0 && dec[i - 1]! !== dec[i]!) picks.push({ kind: "equinox", i: Math.abs(dec[i - 1]!) < Math.abs(dec[i]!) ? i - 1 : i });
  return picks
    .map(({ kind, i }) => {
      const e = all[i]!;
      const month = MONTHS[new Date(e.epochMs + utcOffsetH * HOUR_MS).getUTCMonth()]!;
      return { ...e, kind, month, name: `${month} ${kind}` };
    })
    .sort((a, b) => a.doy - b.doy);
}

export interface AnalemmaSummary {
  minAltDeg: number;
  maxAltDeg: number;
  /** Height range of the figure, degrees. */
  spanDeg: number;
  minDeclDeg: number;
  maxDeclDeg: number;
  /** Equation of time extremes, minutes, and the doy each falls on (daily sampling). */
  eotMax: { min: number; doy: number };
  eotMin: { min: number; doy: number };
}

export function analemmaSummary(points: readonly AnalemmaPoint[]): AnalemmaSummary {
  let lo = Infinity;
  let hi = -Infinity;
  let dlo = Infinity;
  let dhi = -Infinity;
  let emax = points[0]!;
  let emin = points[0]!;
  for (const p of points) {
    lo = Math.min(lo, p.altDeg);
    hi = Math.max(hi, p.altDeg);
    dlo = Math.min(dlo, p.declDeg);
    dhi = Math.max(dhi, p.declDeg);
    if (p.eotMin > emax.eotMin) emax = p;
    if (p.eotMin < emin.eotMin) emin = p;
  }
  return { minAltDeg: lo, maxAltDeg: hi, spanDeg: hi - lo, minDeclDeg: dlo, maxDeclDeg: dhi, eotMax: { min: emax.eotMin, doy: emax.doy }, eotMin: { min: emin.eotMin, doy: emin.doy } };
}

/** "Sun 14 min behind the clock": the sentence for an equation-of-time value (minutes, apparent minus mean). */
export function eotSentence(eotMin: number): string {
  const m = Math.abs(eotMin);
  const rounded = Math.round(m);
  if (rounded === 0) return "Sun on the clock";
  return `Sun ${rounded} min ${eotMin > 0 ? "ahead of" : "behind"} the clock`;
}
