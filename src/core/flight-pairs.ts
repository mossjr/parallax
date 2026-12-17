// Flight paths round 2 (6.4.10): the two optional corrections to the airline's time, as pure functions.
//   D45  "Time not spent at cruise": 0 to 60 minutes taken off the airline's time before dividing (default 0, so the table is exactly the brief's).
//   D46  "Both directions averaged": a route and its return flight are averaged, T = (T1 + T2) / 2, which cancels a steady wind to first order (the error is (w/c)^2).
// The distance is the same both ways, so the averaged speed is 2 d / (T1 + T2).
export const NOT_CRUISE_MIN = 0;
export const NOT_CRUISE_MAX = 60;
export const NOT_CRUISE_DEFAULT = 0;

export const clampNotCruiseMin = (m: number): number => (Number.isFinite(m) ? Math.min(NOT_CRUISE_MAX, Math.max(NOT_CRUISE_MIN, m)) : NOT_CRUISE_DEFAULT);

/** The airline's time less the time not spent at cruise, minutes. null if nothing would be left (the correction is then not applied, and the caller says so). */
export function minutesAtCruise(airlineMin: number, notCruiseMin: number = NOT_CRUISE_DEFAULT): number | null {
  const left = airlineMin - clampNotCruiseMin(notCruiseMin);
  return left > 0 ? left : null;
}

export interface EndsAndAirline {
  id: string;
  from: string;
  to: string;
  airline: string;
}

/**
 * The return flight of a route: a record whose ends are the same two airports the other way round. Prefer the same airline; otherwise use the single other record that
 * qualifies; if several different-airline records qualify the pair is ambiguous and there is none (so no average is invented).
 */
export function returnFlight<T extends EndsAndAirline>(records: readonly T[], record: T): T | undefined {
  const back = records.filter((r) => r.id !== record.id && r.from === record.to && r.to === record.from);
  const same = back.filter((r) => r.airline === record.airline);
  if (same.length === 1) return same[0];
  if (same.length > 1) return undefined;
  return back.length === 1 ? back[0] : undefined;
}

/** The mean of the two published times, minutes. */
export const meanMinutes = (t1: number, t2: number): number => (t1 + t2) / 2;

/** Speed needed over a distance that is the same both ways, from the two times: 2 d / (T1 + T2), km/h. */
export const averagedSpeedKmh = (km: number, t1Min: number, t2Min: number): number => (2 * km) / ((t1Min + t2Min) / 60);
