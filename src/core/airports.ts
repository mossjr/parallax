// The airport list for Demo 4 ("any two airports" pickers). Data: public/data/airports.json, built by scripts/build-airports.ts from OurAirports
// (public domain, https://ourairports.com/data/): large and medium airports with scheduled service and an IATA code. Lazy-loaded on first picker use.
import type { Airport } from "../contracts/core";

/** The contract's Airport plus OurAirports' size class, kept only to rank search results (large airports first). */
export interface AirportRow extends Airport {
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
  /** iata, name, city, country, lat, lon, size */
  fields: string[];
  airports: [string, string, string, string, number, number, "L" | "M"][];
}

export const AIRPORTS_URL = "/data/airports.json";
/** The credit line for the Credits view and THIRD_PARTY.md. */
export const AIRPORTS_CREDIT = "Airport data: OurAirports (public domain)";

export const airportsFromFile = (file: AirportFile): AirportRow[] =>
  file.airports.map(([iata, name, city, country, lat, lon, size]) => ({ iata, name, city, country, lat, lon, size }));

let cached: Promise<readonly AirportRow[]> | undefined;

export interface LoadOptions {
  url?: string;
  fetch?: typeof fetch;
}

/** Fetches the list once and shares it. A failed load is not remembered. Errors carry a short message only. Same-origin (CSP connect-src 'self'). */
export function loadAirports(signal?: AbortSignal, opts: LoadOptions = {}): Promise<readonly AirportRow[]> {
  const abort = (): Error => Object.assign(new Error("aborted"), { name: "AbortError" });
  if (signal?.aborted) return Promise.reject(abort());
  if (!cached) {
    const doFetch = opts.fetch ?? fetch;
    const p = doFetch(opts.url ?? AIRPORTS_URL, { credentials: "same-origin" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Airport list failed to load (HTTP ${res.status})`);
        return airportsFromFile((await res.json()) as AirportFile);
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
 * Finds airports for the picker. Ranking: exact IATA code, city starts with the text, name starts with it, a word of the city or name starts with it,
 * then anything that contains it (3+ characters); within a rank large airports come first, then alphabetical by IATA. Empty text returns [].
 */
export function searchAirports(airports: readonly Airport[], query: string, limit = 8): Airport[] {
  const q = normaliseSearch(query);
  if (q.length < 1 || limit < 1) return [];
  const scored: { a: Airport; rank: number }[] = [];
  for (const a of airports) {
    const city = normaliseSearch(a.city);
    const name = normaliseSearch(a.name);
    let rank = -1;
    if (a.iata.toLowerCase() === q) rank = 0;
    else if (city.startsWith(q)) rank = 1;
    else if (name.startsWith(q)) rank = 2;
    else if (city.split(" ").some((w) => w.startsWith(q)) || name.split(" ").some((w) => w.startsWith(q))) rank = 3;
    else if (q.length >= 3 && (city.includes(q) || name.includes(q))) rank = 4;
    if (rank >= 0) scored.push({ a, rank });
  }
  const large = (a: Airport): number => ((a as Partial<AirportRow>).size === "L" ? 0 : 1);
  scored.sort((x, y) => x.rank - y.rank || large(x.a) - large(y.a) || x.a.iata.localeCompare(y.a.iata));
  return scored.slice(0, limit).map((s) => s.a);
}

/** "Sydney (SYD)", the label the pickers show. */
export const airportLabel = (a: Airport): string => `${a.city || a.name} (${a.iata})`;
