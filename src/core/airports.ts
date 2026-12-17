// The airport list for Demo 4 ("any two airports" pickers). Data: public/data/airports.json, built by scripts/build-airports.ts from OurAirports
// (public domain, https://ourairports.com/data/): large and medium airports with scheduled service and an IATA code. Loaded lazily, like the stars.
import type { LatLon } from "../contracts/core";

export interface Airport extends LatLon {
  iata: string;
  icao: string;
  name: string;
  city: string;
  /** ISO 3166-1 alpha-2 country code. */
  country: string;
  /** L = OurAirports "large_airport", M = "medium_airport". */
  size: "L" | "M";
}

export interface AirportFile {
  source: string;
  sourceUrl: string;
  licence: string;
  licenceUrl: string;
  credit: string;
  retrievedOn: string;
  selection: string;
  count: number;
  fields: string[];
  airports: [string, string, string, string, string, number, number, "L" | "M"][];
}

export interface AirportList {
  airports: readonly Airport[];
  byIata: ReadonlyMap<string, Airport>;
  /** Credit line for the Credits view. */
  credit: string;
  licence: string;
  sourceUrl: string;
  retrievedOn: string;
}

export const AIRPORTS_URL = "/data/airports.json";
export const AIRPORTS_CREDIT = "Airport data: OurAirports (ourairports.com), public domain.";

export function buildAirportList(file: AirportFile): AirportList {
  const airports: Airport[] = file.airports.map(([iata, icao, name, city, country, lat, lon, size]) => ({ iata, icao, name, city, country, lat, lon, size }));
  return { airports, byIata: new Map(airports.map((a) => [a.iata, a])), credit: file.credit, licence: file.licence, sourceUrl: file.sourceUrl, retrievedOn: file.retrievedOn };
}

let cached: Promise<AirportList> | undefined;

export interface LoadAirportsOptions {
  url?: string;
  fetch?: typeof fetch;
}

/** Fetches the list once and shares it. A failed load is not cached. Errors carry a short message only. Same-origin (CSP connect-src 'self'). */
export function loadAirports(signal?: AbortSignal, opts: LoadAirportsOptions = {}): Promise<AirportList> {
  const abort = (): Error => Object.assign(new Error("aborted"), { name: "AbortError" });
  if (signal?.aborted) return Promise.reject(abort());
  if (!cached) {
    const doFetch = opts.fetch ?? fetch;
    const p = doFetch(opts.url ?? AIRPORTS_URL, { credentials: "same-origin" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Airport list failed to load (HTTP ${res.status})`);
        return buildAirportList((await res.json()) as AirportFile);
      })
      .catch((e: unknown) => {
        cached = undefined;
        throw e instanceof Error && e.message.startsWith("Airport list") ? e : new Error("Airport list failed to load");
      });
    cached = p;
  }
  return cached.then((list) => {
    if (signal?.aborted) throw abort();
    return list;
  });
}

/** Lower case, accents removed, punctuation to spaces: "São Paulo" matches "sao paulo". */
export const normaliseSearch = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Finds airports for the picker. Ranking: exact IATA code, exact ICAO code, city starts with the text, name starts with it, a word of the
 * city or name starts with it, then anything that contains it; within a rank, large airports first, then alphabetical by IATA. Empty text returns [].
 */
export function searchAirports(list: readonly Airport[], query: string, limit = 8): Airport[] {
  const q = normaliseSearch(query);
  if (q.length < 1) return [];
  const scored: { a: Airport; rank: number }[] = [];
  for (const a of list) {
    const city = normaliseSearch(a.city);
    const name = normaliseSearch(a.name);
    let rank = -1;
    if (a.iata.toLowerCase() === q) rank = 0;
    else if (a.icao.toLowerCase() === q) rank = 1;
    else if (city.startsWith(q)) rank = 2;
    else if (name.startsWith(q)) rank = 3;
    else if (city.split(" ").some((w) => w.startsWith(q)) || name.split(" ").some((w) => w.startsWith(q))) rank = 4;
    else if (q.length >= 3 && (city.includes(q) || name.includes(q))) rank = 5;
    if (rank >= 0) scored.push({ a, rank });
  }
  scored.sort((x, y) => x.rank - y.rank || (x.a.size === y.a.size ? 0 : x.a.size === "L" ? -1 : 1) || x.a.iata.localeCompare(y.a.iata));
  return scored.slice(0, Math.max(0, limit)).map((s) => s.a);
}

/** "Sydney (SYD)", the label the pickers show. */
export const airportLabel = (a: Airport): string => `${a.city || a.name} (${a.iata})`;
