// Time scales and local-time helpers. All times are UTC epoch milliseconds (plain numbers). UT1 is taken to equal UTC: the difference
// is under a second, i.e. under 0.004 degrees of sky rotation.
import { norm360 } from "./geo";

export const MS_PER_HOUR = 3_600_000;
export const MS_PER_DAY = 86_400_000;
const J2000_JD = 2451545.0;

/** Julian Date (UT) of an instant. */
export const julianDate = (epochMs: number): number => epochMs / MS_PER_DAY + 2440587.5;

/** Julian centuries since J2000.0. */
export const centuriesSinceJ2000 = (epochMs: number): number => (julianDate(epochMs) - J2000_JD) / 36525;

/** Greenwich mean sidereal time in degrees [0, 360) (IAU 1982, Meeus 12.4). */
export function gmstDeg(epochMs: number): number {
  const jd = julianDate(epochMs);
  const T = (jd - J2000_JD) / 36525;
  return norm360(280.46061837 + 360.98564736629 * (jd - J2000_JD) + 0.000387933 * T * T - (T * T * T) / 38710000);
}

/** Sidereal rotation: degrees of sky turn per hour of clock time (a full turn takes 23 h 56 min 4.09 s). */
export const SIDEREAL_DEG_PER_HOUR = 15.0410686;

// ---------------------------------------------------------------- local time (IANA zone names, via Intl)

/** Offset of `timeZone` from UTC at an instant, in minutes (east positive). */
export function zoneOffsetMinutes(epochMs: number, timeZone: string): number {
  const f = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
  const p: Record<string, number> = {};
  for (const part of f.formatToParts(new Date(epochMs))) if (part.type !== "literal") p[part.type] = Number(part.value);
  const asUtc = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour! === 24 ? 0 : p.hour!, p.minute!, p.second!);
  return Math.round((asUtc - Math.floor(epochMs / 1000) * 1000) / 60000);
}

/** The instant at which the local calendar day containing `epochMs` began in `timeZone`. */
export function startOfLocalDay(epochMs: number, timeZone: string): number {
  const off = zoneOffsetMinutes(epochMs, timeZone);
  const local = new Date(epochMs + off * 60000);
  const localMidnightAsUtc = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  // two passes: on a daylight-saving change day the offset at midnight can differ from the offset at `epochMs`
  const guess = localMidnightAsUtc - off * 60000;
  return localMidnightAsUtc - zoneOffsetMinutes(guess, timeZone) * 60000;
}

/** "06:12" in the given zone (24 hour clock). */
export function formatClock(epochMs: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(epochMs));
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}
