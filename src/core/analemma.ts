// The analemma: where the Sun stands at the SAME clock time on days spread over a year. Pure maths on the Sun of astro.ts (Meeus ch. 25 with nutation and aberration: about 0.01 degree).
//
// The clock is a fixed-offset clock (local mean time, or any whole UTC offset the caller gives): no daylight-saving jump, so the clock time is the same every day and the only things that move the dot are the
// equation of time (east-west) and the declination (north-south), which together draw the figure 8. A point is computed from the globe Sun for the instant; the flat model puts its Sun on the same instants
// (use `epochMs` of each point through the flat maps' own Sun path: this file says nothing about any model but the globe's).
// Altitudes are geometric (no refraction), as sunAltAz is. The subsolar-point analemma (`subsolarAnalemma`) is the same figure on the ground: where the Sun is overhead at one UTC time on each day.
import type { LatLon } from "../contracts/core";
import { norm180 } from "./geo";
import { horizontalFrom, subsolarPoint, sunFull, SUN_RISE_SET_ALT_DEG } from "./astro";
import { MS_PER_DAY, MS_PER_HOUR } from "./time";

export const MONTH_NAMES: readonly string[] = Object.freeze(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]);

/** The fixed-offset clock for a place: local mean time, the offset the Sun's own longitude gives (hours east of UTC). */
export const localMeanOffsetH = (lonDeg: number): number => lonDeg / 15;

/** Hours since midnight on the fixed-offset clock, 0 to 24. */
export function clockHourOf(epochMs: number, utcOffsetH: number): number {
  const local = epochMs + utcOffsetH * MS_PER_HOUR;
  return (((local % MS_PER_DAY) + MS_PER_DAY) % MS_PER_DAY) / MS_PER_HOUR;
}
/** The calendar year, month (0 to 11) and day of year (1 to 366) on the fixed-offset clock. */
export function clockDate(epochMs: number, utcOffsetH: number): { year: number; month: number; dayOfYear: number } {
  const d = new Date(epochMs + utcOffsetH * MS_PER_HOUR);
  const year = d.getUTCFullYear();
  return { year, month: d.getUTCMonth(), dayOfYear: Math.round((Date.UTC(year, d.getUTCMonth(), d.getUTCDate()) - Date.UTC(year, 0, 1)) / MS_PER_DAY) + 1 };
}
export const daysInYear = (year: number): number => (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / MS_PER_DAY;

/** The instant a fixed-offset clock shows `clockHour` on day `dayOfYear` (1 = 1 January; may be fractional only through clockHour). */
export const instantAt = (year: number, dayOfYear: number, clockHour: number, utcOffsetH: number): number =>
  Date.UTC(year, 0, 1) + (dayOfYear - 1) * MS_PER_DAY + (clockHour - utcOffsetH) * MS_PER_HOUR;

export interface AnalemmaPoint {
  /** The instant: hand this to any model's own Sun to see what it draws at the same clock time. */
  epochMs: number;
  /** 1 = 1 January. */
  dayOfYear: number;
  /** 0 = January. */
  month: number;
  /** Degrees above the horizon (geometric) and from north through east. */
  altDeg: number;
  azDeg: number;
  /** Below the sunrise/sunset line (-0.833 degrees): drawn faint and dashed. */
  below: boolean;
  /** Apparent minus mean solar time, minutes: positive, the sundial is ahead of the clock. */
  eotMin: number;
  decDeg: number;
}

function pointAt(obs: LatLon, epochMs: number, dayOfYear: number, month: number): AnalemmaPoint {
  const s = sunFull(epochMs);
  const h = horizontalFrom(s.raDeg, s.decDeg, obs, s.gastDeg);
  return { epochMs, dayOfYear, month, altDeg: h.altDeg, azDeg: h.azDeg, below: h.altDeg < SUN_RISE_SET_ALT_DEG, eotMin: s.equationOfTimeMin, decDeg: s.decDeg };
}

/** The Sun on one day of a year at the given clock time. */
export function analemmaDay(lat: number, lon: number, utcOffsetH: number, year: number, dayOfYear: number, clockHour = 12): AnalemmaPoint {
  const epochMs = instantAt(year, dayOfYear, clockHour, utcOffsetH);
  return pointAt({ lat, lon }, epochMs, dayOfYear, clockDate(epochMs, utcOffsetH).month);
}

/**
 * The figure: the Sun at `clockHour` on the fixed-offset clock, every `stepDays` days from 1 January, so 92 points a year at the default of 4 days.
 * `clockHour` is the time of day at the observer (default noon); the figure moves and tilts as it changes.
 */
export function analemmaPoints(lat: number, lon: number, utcOffsetH: number, year: number, stepDays = 4, clockHour = 12): AnalemmaPoint[] {
  if (!(stepDays > 0)) throw new RangeError("stepDays must be positive");
  const n = daysInYear(year), out: AnalemmaPoint[] = [];
  for (let d = 1; d <= n; d += stepDays) out.push(analemmaDay(lat, lon, utcOffsetH, year, d, clockHour));
  return out;
}

/** Today's dot: the Sun at this instant, with the figure's clock time and day taken from it, so it sits exactly on the figure drawn for that time of day. */
export function analemmaToday(lat: number, lon: number, utcOffsetH: number, epochMs: number): AnalemmaPoint & { clockHour: number; year: number } {
  const c = clockDate(epochMs, utcOffsetH);
  return { ...pointAt({ lat, lon }, epochMs, c.dayOfYear, c.month), clockHour: clockHourOf(epochMs, utcOffsetH), year: c.year };
}

export type MarkKind = "march-equinox" | "june-solstice" | "september-equinox" | "december-solstice";
export interface AnalemmaMark extends AnalemmaPoint {
  kind: MarkKind;
  /** "March equinox" and so on, and the month it falls in on the clock ("March"). */
  label: string;
  monthName: string;
}
const MARKS: readonly { kind: MarkKind; lonDeg: number; label: string }[] = Object.freeze([
  { kind: "march-equinox", lonDeg: 0, label: "March equinox" },
  { kind: "june-solstice", lonDeg: 90, label: "June solstice" },
  { kind: "september-equinox", lonDeg: 180, label: "September equinox" },
  { kind: "december-solstice", lonDeg: 270, label: "December solstice" },
]);
/** The instant the Sun's apparent ecliptic longitude reaches `targetDeg` near `guessMs` (bisection over 30 days either side). */
function ecliptic(targetDeg: number, guessMs: number): number {
  const f = (ms: number): number => norm180(sunFull(ms).eclipticLonDeg - targetDeg);
  let lo = guessMs - 30 * MS_PER_DAY, hi = guessMs + 30 * MS_PER_DAY;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (f(mid) < 0) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
/**
 * The two equinoxes and two solstices of the year, each at the figure's clock time on the day it falls on (the dot you label), with the month name.
 * The day is the one the event falls on, by the fixed-offset clock.
 */
export function analemmaMarks(lat: number, lon: number, utcOffsetH: number, year: number, clockHour = 12): AnalemmaMark[] {
  const guess = [Date.UTC(year, 2, 20), Date.UTC(year, 5, 21), Date.UTC(year, 8, 22), Date.UTC(year, 11, 21)];
  return MARKS.map((m, i) => {
    const event = ecliptic(m.lonDeg, guess[i]!);
    const c = clockDate(event, utcOffsetH);
    return { ...analemmaDay(lat, lon, utcOffsetH, year, c.dayOfYear, clockHour), kind: m.kind, label: m.label, monthName: MONTH_NAMES[c.month]! };
  });
}

/** "Sun 14 min behind the clock": the equation of time in words (apparent minus mean solar time; the clock here is mean solar time). */
export function eotText(eotMin: number): string {
  const m = Math.round(Math.abs(eotMin));
  if (m === 0) return "Sun on the clock";
  return `Sun ${m} min ${eotMin > 0 ? "ahead of" : "behind"} the clock`;
}

export interface AnalemmaReadouts {
  eotMin: number;
  eotText: string;
  decDeg: number;
  /** The figure's height range over the year at this clock time, degrees (geometric). */
  altMinDeg: number;
  altMaxDeg: number;
  altRangeDeg: number;
  /** Over the year: the equation of time's extremes and the declination's range, for the labels beside the figure. */
  eotMaxMin: number;
  eotMinMin: number;
  decMaxDeg: number;
  decMinDeg: number;
}
/** The readouts for a place and instant: today's equation of time and declination, and the year's figure range at the clock time of that instant. */
export function analemmaReadouts(lat: number, lon: number, utcOffsetH: number, epochMs: number): AnalemmaReadouts {
  const today = analemmaToday(lat, lon, utcOffsetH, epochMs);
  let altMin = Infinity, altMax = -Infinity, eotMax = -Infinity, eotMin = Infinity, decMax = -Infinity, decMin = Infinity;
  for (let d = 1; d <= daysInYear(today.year); d++) {
    const p = analemmaDay(lat, lon, utcOffsetH, today.year, d, today.clockHour);
    altMin = Math.min(altMin, p.altDeg); altMax = Math.max(altMax, p.altDeg);
    eotMax = Math.max(eotMax, p.eotMin); eotMin = Math.min(eotMin, p.eotMin);
    decMax = Math.max(decMax, p.decDeg); decMin = Math.min(decMin, p.decDeg);
  }
  return { eotMin: today.eotMin, eotText: eotText(today.eotMin), decDeg: today.decDeg, altMinDeg: altMin, altMaxDeg: altMax, altRangeDeg: altMax - altMin, eotMaxMin: eotMax, eotMinMin: eotMin, decMaxDeg: decMax, decMinDeg: decMin };
}

export interface SubsolarAnalemmaPoint {
  epochMs: number;
  dayOfYear: number;
  month: number;
  /** The place where the Sun is overhead: latitude is the declination; longitude east-positive. */
  lat: number;
  lon: number;
}
/** The globe analemma: where the Sun is overhead at the same UTC time (`utcHour`) on each day; the figure 8 it traces on the ground (the outside view). */
export function subsolarAnalemma(year: number, stepDays = 4, utcHour = 12): SubsolarAnalemmaPoint[] {
  if (!(stepDays > 0)) throw new RangeError("stepDays must be positive");
  const n = daysInYear(year), out: SubsolarAnalemmaPoint[] = [];
  for (let d = 1; d <= n; d += stepDays) {
    const epochMs = instantAt(year, d, utcHour, 0), p = subsolarPoint(epochMs);
    out.push({ epochMs, dayOfYear: d, month: new Date(epochMs).getUTCMonth(), lat: p.lat, lon: p.lon });
  }
  return out;
}
