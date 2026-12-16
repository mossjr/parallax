// Place search through Open-Meteo's geocoding API (https://open-meteo.com/en/docs/geocoding-api): free, no key, CORS enabled.
// The ONLY network call the sky core makes, and it only ever contacts that one host. `fetch` is injected, so tests never touch the network.
//  - debounced (250 ms): a newer search supersedes a pending or in-flight one; the older promise REJECTS with an AbortError
//  - cached: LRU of the last 50 queries; a cached query answers at once
//  - queries under 2 characters resolve to [] and cancel anything pending
//  - defensive: the response is validated, bad rows dropped, and errors carry a short message that never includes the URL
import type { Place, PlaceSearch } from "../contracts/core";

export const OPEN_METEO_GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
/** Required credit (Open-Meteo's geocoding data is GeoNames, CC BY 4.0). Shown in the Credits view. */
export const OPEN_METEO_CREDIT = "Place search: Open-Meteo geocoding API (open-meteo.com), using GeoNames data (CC BY 4.0).";
const MAX_QUERY = 80;

export const normaliseQuery = (q: string): string => q.normalize("NFC").trim().replace(/\s+/g, " ").slice(0, MAX_QUERY);

/** "Hervey Bay, Queensland, Australia" */
export const placeLabel = (p: Pick<Place, "name" | "region" | "country">): string => [p.name, p.region && p.region !== p.name ? p.region : undefined, p.country].filter(Boolean).join(", ");

interface RawRow {
  id?: unknown;
  name?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  elevation?: unknown;
  timezone?: unknown;
  country?: unknown;
  admin1?: unknown;
}

const str = (v: unknown, max = 120): string | undefined => (typeof v === "string" && v.trim() ? v.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max) : undefined);
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** Validates an Open-Meteo response. null means "not the shape we expect"; no `results` key means no matches. */
export function parsePlaces(json: unknown): Place[] | null {
  if (typeof json !== "object" || json === null) return null;
  const results = (json as { results?: unknown }).results;
  if (results === undefined) return [];
  if (!Array.isArray(results)) return null;
  const out: Place[] = [];
  for (const row of results as RawRow[]) {
    const name = str(row?.name);
    const lat = num(row?.latitude);
    const lon = num(row?.longitude);
    if (!name || lat === undefined || lon === undefined || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    const region = str(row.admin1);
    const country = str(row.country);
    const label = placeLabel({ name, region, country });
    // Open-Meteo often lists the same town twice (a locality and an administrative point a few km apart): keep the first, which ranks higher.
    if (out.some((o) => placeLabel(o) === label && Math.abs(o.lat - lat) < 0.25 && Math.abs(o.lon - lon) < 0.25)) continue;
    const p: Place = { name, lat, lon };
    const id = num(row.id);
    if (id !== undefined) p.id = id;
    if (region) p.region = region;
    if (country) p.country = country;
    const el = num(row.elevation);
    if (el !== undefined) p.elevationM = el;
    const tz = str(row.timezone, 60);
    if (tz) p.timezone = tz;
    out.push(p);
  }
  return out;
}

export interface PlaceSearchOptions {
  fetch?: typeof fetch;
  /** Default: Open-Meteo. Only https URLs on open-meteo.com are accepted. */
  baseUrl?: string;
  debounceMs?: number;
  cacheSize?: number;
  count?: number;
  language?: string;
  timeoutMs?: number;
}

const abortError = (): Error => Object.assign(new Error("superseded"), { name: "AbortError" });

export function createPlaceSearch(options: PlaceSearchOptions = {}): PlaceSearch {
  const baseUrl = options.baseUrl ?? OPEN_METEO_GEOCODING_URL;
  const u = new URL(baseUrl);
  if (u.protocol !== "https:" || !(u.hostname === "open-meteo.com" || u.hostname.endsWith(".open-meteo.com"))) throw new Error("place search: only https://*.open-meteo.com is allowed");
  const debounceMs = options.debounceMs ?? 250;
  const cacheSize = options.cacheSize ?? 50;
  const count = options.count ?? 6;
  const language = options.language ?? "en";
  const timeoutMs = options.timeoutMs ?? 6000;
  const doFetch: typeof fetch = options.fetch ?? ((input, init) => fetch(input, init));

  const cache = new Map<string, Place[]>();
  let seq = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let rejectPending: ((e: Error) => void) | undefined;
  let inflight: AbortController | undefined;

  function cancel(): void {
    seq++;
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    inflight?.abort();
    inflight = undefined;
    rejectPending?.(abortError());
    rejectPending = undefined;
  }

  async function run(q: string, key: string, mine: number): Promise<Place[]> {
    const ctl = new AbortController();
    inflight = ctl;
    let timedOut = false;
    const killer = setTimeout(() => {
      timedOut = true;
      ctl.abort();
    }, timeoutMs);
    try {
      const url = `${baseUrl}?${new URLSearchParams({ name: q, count: String(count), language, format: "json" })}`;
      let res: Response;
      try {
        res = await doFetch(url, { signal: ctl.signal, headers: { accept: "application/json" }, credentials: "omit", referrerPolicy: "no-referrer" });
      } catch {
        if (mine !== seq) throw abortError();
        throw new Error(timedOut ? "Place search timed out" : "Place search failed (network)");
      }
      if (mine !== seq) throw abortError();
      if (!res.ok) throw new Error(`Place search failed (HTTP ${res.status})`);
      let json: unknown;
      try {
        json = await res.json();
      } catch {
        throw new Error("Place search returned an unreadable answer");
      }
      if (mine !== seq) throw abortError();
      const places = parsePlaces(json);
      if (!places) throw new Error("Place search returned an unexpected answer");
      cache.set(key, places);
      while (cache.size > cacheSize) cache.delete(cache.keys().next().value as string);
      return places;
    } finally {
      clearTimeout(killer);
      if (inflight === ctl) inflight = undefined;
    }
  }

  return {
    cancel,
    search(query: string): Promise<Place[]> {
      const q = normaliseQuery(query);
      cancel();
      const mine = seq;
      if (q.length < 2) return Promise.resolve([]);
      const key = q.toLowerCase();
      const hit = cache.get(key);
      if (hit) {
        cache.delete(key); // refresh recency
        cache.set(key, hit);
        return Promise.resolve(hit);
      }
      return new Promise<Place[]>((resolve, reject) => {
        rejectPending = reject;
        timer = setTimeout(() => {
          timer = undefined;
          rejectPending = undefined;
          run(q, key, mine).then(resolve, reject);
        }, debounceMs);
      });
    },
  };
}
