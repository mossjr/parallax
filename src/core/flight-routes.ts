// The curated route library for Demo 4 (public/data/routes.json, lazy-loaded). Records are directional and every time has a SourceRef.
// No figure here is from memory: each was read from the page named in its SourceRef on the date given. A route that could not be cited is not shipped.
//
// What the times are (the page does not say more, so neither do we):
//   blockMin:   Airportia's "Scheduled Duration" for the flight, the timetable's departure-to-arrival time (gate to gate, as published).
//   airborneMin: NOT filled. No source read here gives wheels-up to wheels-down times, which is what the contract's airborneMin means.
//   typicalMin: extra to the contract. Airportia's "Typical Duration": the median flight time of recent flights that landed. Its flight pages list
//               ACTUAL departure and arrival times, so this is typical actual departure-to-arrival time, not wheels-up to wheels-down.
// These are third-party aggregator figures and they move day to day (LA810's typical time read 12 h 5 min and then 12 h 10 min within one afternoon).
import type { Airport, RouteRecord, RouteTimeBasis, SourceRef } from "./flights-types";
import { aircraftTypeById, type RouteAircraft } from "./flight-cruise";
import { DEFAULT_CRUISE_KMH, clampCruiseKmh, flatDistanceKm, haversineKm, hoursAtSpeed, matchScale, speedNeededKmh } from "./flights";

/** The contract's RouteRecord plus Airportia's typical time (see the header: not wheels-up to wheels-down). */
export interface RouteFileRecord extends RouteRecord {
  typicalMin?: number;
  typicalSource?: SourceRef;
  /** A cross-check against the airline's own page (a general route figure, not a dated timetable); absent where no airline page could be read. */
  airlineCheck?: { minutes: number; differenceMin: number; source: SourceRef };
  /** The aircraft type a flight-information page listed for this flight, with that page and the words used; it sets the typical cruise speed in the comparison (flight-cruise.ts). Absent: the general figure. */
  aircraft?: RouteAircraft;
}

export const ROUTES_URL = "/data/routes.json";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isHttps = (u: unknown): boolean => {
  if (typeof u !== "string") return false;
  try {
    return new URL(u).protocol === "https:";
  } catch {
    return false;
  }
};
const goodRef = (s: unknown): s is SourceRef => !!s && typeof s === "object" && isHttps((s as SourceRef).url) && DATE.test(String((s as SourceRef).retrieved));

/**
 * A record is kept only if it is well formed and every time it carries has a source with an https URL and a date. Anything else is dropped, so the card
 * can never show an uncited time. Strings are shown as text only (never HTML).
 */
export function isValidRoute(r: unknown): r is RouteFileRecord {
  if (!r || typeof r !== "object") return false;
  const x = r as Partial<RouteFileRecord>;
  if (typeof x.id !== "string" || (x.group !== "southern" && x.group !== "northern")) return false;
  if (!/^[A-Z]{3}$/.test(String(x.from)) || !/^[A-Z]{3}$/.test(String(x.to)) || x.from === x.to) return false;
  if (typeof x.flightNumber !== "string" || typeof x.airline !== "string") return false;
  if (!(typeof x.blockMin === "number" && x.blockMin > 0 && x.blockMin < 48 * 60) || !goodRef(x.blockSource)) return false;
  if (x.airborneMin !== undefined && (!(typeof x.airborneMin === "number" && x.airborneMin > 0) || !goodRef(x.airborneSource))) return false;
  if (x.typicalMin !== undefined && (!(typeof x.typicalMin === "number" && x.typicalMin > 0) || !goodRef(x.typicalSource))) return false;
  if (x.aircraft !== undefined && !(aircraftTypeById(x.aircraft.typeId) && goodRef(x.aircraft.source))) return false; // a type we hold no cited cruise Mach for, or an uncited listing, drops the record
  if (x.airlineCheck !== undefined) {
    const a = x.airlineCheck;
    if (!(typeof a.minutes === "number" && a.minutes > 0) || a.differenceMin !== x.blockMin - a.minutes || !goodRef(a.source)) return false;
  }
  return true;
}

let cached: Promise<readonly RouteFileRecord[]> | undefined;

export interface LoadRoutesOptions {
  url?: string;
  fetch?: typeof fetch;
}

/** Fetches the library once and shares it; invalid records are dropped. A failed load is not remembered. */
export function loadRoutes(signal?: AbortSignal, opts: LoadRoutesOptions = {}): Promise<readonly RouteFileRecord[]> {
  const abort = (): Error => Object.assign(new Error("aborted"), { name: "AbortError" });
  if (signal?.aborted) return Promise.reject(abort());
  if (!cached) {
    const doFetch = opts.fetch ?? fetch;
    cached = doFetch(opts.url ?? ROUTES_URL, { credentials: "same-origin" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Route list failed to load (HTTP ${res.status})`);
        const data = (await res.json()) as unknown;
        return Array.isArray(data) ? data.filter(isValidRoute) : [];
      })
      .catch((e: unknown) => {
        cached = undefined;
        throw e instanceof Error && e.message.startsWith("Route list") ? e : new Error("Route list failed to load");
      });
  }
  return cached.then((list) => {
    if (signal?.aborted) throw abort();
    return list;
  });
}

export const ROUTE_GROUP_LABELS = { southern: "Southern hemisphere routes", northern: "Northern hemisphere routes" } as const;
export const routesInGroup = (routes: readonly RouteRecord[], g: RouteRecord["group"]): RouteRecord[] => routes.filter((r) => r.group === g);
export const findRoute = (routes: readonly RouteRecord[], from: string, to: string): RouteRecord[] => routes.filter((r) => r.from === from && r.to === to);

/** The time a card should use: airborne if the record has one, else block, always labelled with which it is. */
export function timeFor(r: RouteRecord, basis?: RouteTimeBasis): { minutes: number; basis: RouteTimeBasis } {
  const b: RouteTimeBasis = basis ?? (r.airborneMin !== undefined ? "airborne" : "block");
  if (b === "airborne" && r.airborneMin !== undefined) return { minutes: r.airborneMin, basis: "airborne" };
  return { minutes: r.blockMin, basis: "block" };
}

export interface RouteTableRow {
  id: string;
  flightNumber: string;
  from: string;
  to: string;
  globeKm: number;
  flatKm: number;
  /** minutes and which basis they are */
  scheduledMin: number;
  basis: RouteTimeBasis;
  cruiseGlobeHours: number;
  cruiseFlatHours: number;
  needGlobeKmh: number;
  needFlatKmh: number;
}

/** The "All routes at this scale" table (D27): pure computation over the routes and airports. Routes whose airports are missing are skipped. */
export function routesAtScale(routes: readonly RouteRecord[], byIata: ReadonlyMap<string, Airport>, matchLatDeg: number, cruiseKmh = DEFAULT_CRUISE_KMH, basis?: RouteTimeBasis): RouteTableRow[] {
  const k = matchScale(matchLatDeg);
  const v = clampCruiseKmh(cruiseKmh);
  const rows: RouteTableRow[] = [];
  for (const r of routes) {
    const a = byIata.get(r.from);
    const b = byIata.get(r.to);
    if (!a || !b) continue;
    const globeKm = haversineKm(a, b);
    const flatKm = flatDistanceKm(a, b, k);
    const t = timeFor(r, basis);
    rows.push({
      id: r.id, flightNumber: r.flightNumber, from: r.from, to: r.to, globeKm, flatKm, scheduledMin: t.minutes, basis: t.basis,
      cruiseGlobeHours: hoursAtSpeed(globeKm, v), cruiseFlatHours: hoursAtSpeed(flatKm, v),
      needGlobeKmh: speedNeededKmh(globeKm, t.minutes / 60), needFlatKmh: speedNeededKmh(flatKm, t.minutes / 60),
    });
  }
  return rows;
}

/** Third-party sources behind the library, once each, for the Credits view. */
export const FLIGHT_CREDITS = Object.freeze([
  { name: "OurAirports", url: "https://ourairports.com/data/", licence: "Public Domain, no guarantee of accuracy or fitness for use", use: "airport names and coordinates" },
  { name: "Airportia", url: "https://www.airportia.com/", licence: "third-party page; figures quoted as read, with the date", use: "scheduled and typical flight times per flight number" },
]);
