// The star catalogue: Yale Bright Star Catalogue (V <= 6.0, J2000), sorted brightest first, as typed arrays.
// Loaded lazily (a dynamic import, so Vite makes it its own chunk): `loadStars()` is the only way the app gets the data.
import type { NamedStar, StarCatalogue } from "../contracts/core";
import { DEG, RAD, clamp } from "./geo";

interface StarFile {
  source: string;
  maxMagnitude: number;
  count: number;
  hr: number[];
  ra: number[];
  dec: number[];
  mag: number[];
  bv: (number | null)[];
  names: Record<string, string>;
}

export const CATALOGUE_CREDIT = "Yale Bright Star Catalogue, 5th revised edition (Hoffleit & Warren, 1991), via the Astronomical Data Center / CDS (catalogue V/50). Freely distributed.";
export const CATALOGUE_MAX_MAGNITUDE = 6.0;

/** The stars every demo labels, by Harvard Revised number, with the role the UI prints beside the name. */
export const NAMED_STARS: readonly { key: string; hr: number; name: string; role: string }[] = [
  { key: "polaris", hr: 424, name: "Polaris", role: "North Star" },
  { key: "sigma-octantis", hr: 7228, name: "Sigma Octantis", role: "South Star (faint)" },
  { key: "acrux", hr: 4730, name: "Acrux", role: "Southern Cross" },
  { key: "mimosa", hr: 4853, name: "Mimosa", role: "Southern Cross" },
  { key: "gacrux", hr: 4763, name: "Gacrux", role: "Southern Cross" },
  { key: "imai", hr: 4656, name: "Imai", role: "Southern Cross" },
  { key: "alpha-centauri", hr: 5459, name: "Alpha Centauri", role: "Pointer" },
  { key: "beta-centauri", hr: 5267, name: "Beta Centauri", role: "Pointer" },
];

/** Packs the JSON columns into typed arrays (unknown B-V becomes NaN) and resolves the named stars to indices. */
export type FullCatalogue = StarCatalogue & { /** Harvard Revised numbers, parallel to the other arrays. */ hr: Int32Array; /** HR number -> familiar name, for about 60 stars. */ properNames: ReadonlyMap<number, string> };

export function buildCatalogue(f: StarFile): FullCatalogue {
  const count = f.hr.length;
  const hr = Int32Array.from(f.hr);
  const index = new Map<number, number>();
  hr.forEach((h, i) => index.set(h, i));
  const named: NamedStar[] = [];
  for (const n of NAMED_STARS) {
    const i = index.get(n.hr);
    if (i === undefined) throw new Error(`catalogue is missing HR ${n.hr}`);
    named.push({ index: i, key: n.key, name: n.name, role: n.role });
  }
  return {
    count,
    hr,
    ra: Float32Array.from(f.ra),
    dec: Float32Array.from(f.dec),
    mag: Float32Array.from(f.mag),
    bv: Float32Array.from(f.bv, (v) => v ?? Number.NaN),
    named,
    properNames: new Map(Object.entries(f.names).map(([k, v]) => [Number(k), v])),
  };
}

let cached: Promise<FullCatalogue> | undefined;

/** Where the app serves the catalogue from (public/data/stars.json, copied into dist/ by Vite). */
export const STARS_URL = "/data/stars.json";

export interface LoadStarsOptions {
  /** Override for tests or a different base path. Defaults to STARS_URL. */
  url?: string;
  /** Injected fetch (tests). Defaults to the global one. */
  fetch?: typeof fetch;
}

/**
 * Fetches the catalogue once and shares it. Rejects with an AbortError if the signal fires first. A failed load is not cached, so a
 * retry can succeed. Errors carry a short message only. The file is same-origin (CSP connect-src 'self').
 */
export function loadStars(signal?: AbortSignal, opts: LoadStarsOptions = {}): Promise<FullCatalogue> {
  const abort = (): Error => Object.assign(new Error("aborted"), { name: "AbortError" });
  if (signal?.aborted) return Promise.reject(abort());
  if (!cached) {
    const doFetch = opts.fetch ?? fetch;
    const p = doFetch(opts.url ?? STARS_URL, { credentials: "same-origin" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Star catalogue failed to load (HTTP ${res.status})`);
        return buildCatalogue((await res.json()) as StarFile);
      })
      .catch((e: unknown) => {
        cached = undefined; // do not remember a failure
        throw e instanceof Error && e.message.startsWith("Star catalogue") ? e : new Error("Star catalogue failed to load");
      });
    cached = p;
  }
  return cached.then((cat) => {
    if (signal?.aborted) throw abort();
    return cat;
  });
}

/** Slider 0..1 -> magnitude limit: 2.0 (about 50 stars) at 0, 6.0 (everything) at 1. Monotonic. */
export function magnitudeLimitFor(complexity: number): number {
  return 2 + 4 * clamp(complexity, 0, 1);
}

/** How many leading stars are at or brighter than magLimit. Binary search: the catalogue is sorted by magnitude. */
export function countBrighterThan(cat: StarCatalogue, magLimit: number): number {
  const limit = magLimit + 1e-4; // magnitudes are stored as float32
  let lo = 0;
  let hi = cat.count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cat.mag[mid]! <= limit) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Names for the complexity slider's labelled steps. */
export const COMPLEXITY_TIERS: readonly { id: "few" | "some" | "many" | "all"; label: string; maxMagnitude: number }[] = [
  { id: "few", label: "Few", maxMagnitude: 2.9 },
  { id: "some", label: "Some", maxMagnitude: 4.15 },
  { id: "many", label: "Many", maxMagnitude: 5.15 },
  { id: "all", label: "All", maxMagnitude: CATALOGUE_MAX_MAGNITUDE },
];

/** Angular distance in degrees between two positions given in degrees. */
export function separationDeg(ra1: number, dec1: number, ra2: number, dec2: number): number {
  const c = Math.sin(dec1 * DEG) * Math.sin(dec2 * DEG) + Math.cos(dec1 * DEG) * Math.cos(dec2 * DEG) * Math.cos((ra1 - ra2) * DEG);
  return Math.acos(clamp(c, -1, 1)) * RAD;
}

/** Approximate sRGB (0..1) for a B-V colour index: Ballesteros temperature, then a blackbody fit (Tanner Helland). NaN gives a neutral white. */
export function starColorFromBV(bv: number): readonly [number, number, number] {
  if (Number.isNaN(bv)) return [1, 1, 1];
  const b = clamp(bv, -0.4, 2.0);
  const T = 4600 * (1 / (0.92 * b + 1.7) + 1 / (0.92 * b + 0.62));
  const t = clamp(T, 1000, 40000) / 100;
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492;
  const bl = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const c = (v: number): number => clamp(v, 0, 255) / 255;
  return [c(r), c(g), c(bl)];
}
