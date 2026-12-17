import { describe, expect, it, vi } from "vitest";
import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { buildCatalogue, CATALOGUE_CREDIT, STARS_URL, COMPLEXITY_TIERS, countBrighterThan, loadStars, magnitudeLimitFor, NAMED_STARS, separationDeg, starColorFromBV } from "./stars";
import { starAltAz } from "./astro";

const STARS_FILE = new URL("../../public/data/stars.json", import.meta.url);
const file = JSON.parse(readFileSync(STARS_FILE, "utf8"));
// The app fetches /data/stars.json; here the same file is served from disk.
const diskFetch = (async (url: string) => (url === STARS_URL ? new Response(readFileSync(STARS_FILE), { status: 200 }) : new Response("no", { status: 404 }))) as unknown as typeof fetch;
const cat = await loadStars(undefined, { fetch: diskFetch });
const named = (key: string) => {
  const n = cat.named.find((s) => s.key === key)!;
  return { ...n, ra: cat.ra[n.index]!, dec: cat.dec[n.index]!, mag: cat.mag[n.index]!, bv: cat.bv[n.index]! };
};

describe("catalogue", () => {
  it("5,080 stars to magnitude 6.0, brightest first, finite positions in range, B-V NaN only where the catalogue has none", () => {
    expect(cat.count).toBe(5080);
    expect(cat.ra.length).toBe(5080);
    expect(cat.dec.length).toBe(5080);
    expect(cat.mag.length).toBe(5080);
    expect(cat.bv.length).toBe(5080);
    for (let i = 1; i < cat.count; i++) expect(cat.mag[i]!).toBeGreaterThanOrEqual(cat.mag[i - 1]!);
    let noBv = 0;
    for (let i = 0; i < cat.count; i++) {
      expect(cat.ra[i]!).toBeGreaterThanOrEqual(0);
      expect(cat.ra[i]!).toBeLessThan(360);
      expect(Math.abs(cat.dec[i]!)).toBeLessThanOrEqual(90);
      expect(cat.mag[i]!).toBeLessThanOrEqual(6.0001);
      if (Number.isNaN(cat.bv[i]!)) noBv++;
    }
    expect(noBv).toBe(53);
    expect(new Set(file.hr).size).toBe(5080);
    expect(CATALOGUE_CREDIT).toMatch(/Hoffleit & Warren/);
  });

  it("the data file is within the 120 KB gzip budget", () => {
    expect(gzipSync(readFileSync(STARS_FILE)).length).toBeLessThan(120 * 1024);
  });

  it("known stars have the published positions and magnitudes (J2000)", () => {
    // Polaris 02h31m48.7s +89 15 51 V 2.02; Sirius 06h45m08.9s -16 42 58 V -1.46; Sigma Octantis 21h08m46.2s -88 57 23 V 5.47 (BSC5)
    const p = named("polaris");
    expect(p.ra).toBeCloseTo((2 + 31 / 60 + 48.7 / 3600) * 15, 2);
    expect(p.dec).toBeCloseTo(89 + 15 / 60 + 51 / 3600, 3);
    expect(p.mag).toBeCloseTo(2.02, 2);
    expect(cat.mag[0]).toBeCloseTo(-1.46, 2);
    expect(cat.ra[0]).toBeCloseTo((6 + 45 / 60 + 8.9 / 3600) * 15, 2);
    expect(cat.dec[0]).toBeCloseTo(-(16 + 42 / 60 + 58 / 3600), 3);
    const s = named("sigma-octantis");
    expect(s.dec).toBeCloseTo(-(88 + 57 / 60 + 23 / 3600), 3);
    expect(s.mag).toBeCloseTo(5.47, 2);
  });

  it("named stars: the eight labelled stars have the right roles and sit where they should", () => {
    expect(cat.named.map((n) => n.key)).toEqual(NAMED_STARS.map((n) => n.key));
    expect(cat.named.map((n) => n.role)).toEqual(["North Star", "South Star (faint)", "Southern Cross", "Southern Cross", "Southern Cross", "Southern Cross", "Pointer", "Pointer"]);
    for (const n of cat.named) {
      expect(n.index).toBeGreaterThanOrEqual(0);
      expect(n.index).toBeLessThan(cat.count);
    }
    // Polaris ~0.74 deg and Sigma Octantis ~1.04 deg from their poles (J2000)
    expect(90 - named("polaris").dec).toBeCloseTo(0.736, 2);
    expect(90 + named("sigma-octantis").dec).toBeCloseTo(1.04, 2);
    // Southern Cross: Gacrux-Acrux about 6 degrees; pointers Alpha Centauri-Beta Centauri about 4.5
    const a = named("acrux");
    const g = named("gacrux");
    expect(separationDeg(a.ra, a.dec, g.ra, g.dec)).toBeGreaterThan(5.8);
    expect(separationDeg(a.ra, a.dec, g.ra, g.dec)).toBeLessThan(6.2);
    const ac = named("alpha-centauri");
    const bc = named("beta-centauri");
    expect(separationDeg(ac.ra, ac.dec, bc.ra, bc.dec)).toBeGreaterThan(4.3);
    expect(separationDeg(ac.ra, ac.dec, bc.ra, bc.dec)).toBeLessThan(4.7);
    // Mimosa and Imai are the cross-arm stars: Mimosa-Imai about 4 degrees, Gacrux-Acrux crossing them
    const m = named("mimosa");
    const im = named("imai");
    expect(separationDeg(m.ra, m.dec, im.ra, im.dec)).toBeGreaterThan(3.8);
    expect(separationDeg(m.ra, m.dec, im.ra, im.dec)).toBeLessThan(4.4);
  });

  it("the bright stars everyone knows are near the top of the list", () => {
    const top = new Set(Array.from({ length: 30 }, (_, i) => cat.hr[i]));
    for (const hr of [2491, 2326, 5340, 7001, 1708, 1713, 2943, 472, 2061, 7557, 1457, 6134, 5056, 8728, 7924, 4730, 4853, 3982]) expect(top.has(hr), `HR ${hr}`).toBe(true);
    expect(cat.properNames.get(2061)).toBe("Betelgeuse");
    expect(cat.properNames.size).toBe(64);
  });

  it("buildCatalogue refuses a file that lacks a named star", () => {
    const broken = { ...file, hr: file.hr.map((h: number) => (h === 424 ? 999999 : h)) };
    expect(() => buildCatalogue(broken)).toThrow(/HR 424/);
  });

  it("loads from /data/stars.json; a failed load is reported briefly and not remembered (fresh module, so the shared cache is empty)", async () => {
    expect(STARS_URL).toBe("/data/stars.json");
    vi.resetModules();
    const fresh = await import("./stars");
    const calls: string[] = [];
    const failing = (async (u: string) => (calls.push(u), new Response("boom https://secret.example", { status: 503 }))) as unknown as typeof fetch;
    await expect(fresh.loadStars(undefined, { fetch: failing })).rejects.toThrow("Star catalogue failed to load (HTTP 503)");
    const throwing = (async () => { throw new TypeError("Failed to fetch https://secret.example/x"); }) as unknown as typeof fetch;
    await expect(fresh.loadStars(undefined, { fetch: throwing })).rejects.toThrow(/^Star catalogue failed to load$/);
    const ok = await fresh.loadStars(undefined, { fetch: diskFetch });
    expect(ok.count).toBe(5080);
    expect(calls).toEqual(["/data/stars.json"]);
    expect(await fresh.loadStars()).toBe(ok); // cached: no fetch needed any more
  });

  it("loadStars shares one catalogue and honours an abort signal", async () => {
    expect(await loadStars()).toBe(cat);
    const ctl = new AbortController();
    ctl.abort();
    await expect(loadStars(ctl.signal)).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("complexity", () => {
  it("magnitudeLimitFor is monotonic from 2.0 to 6.0 and clamped", () => {
    expect(magnitudeLimitFor(0)).toBe(2);
    expect(magnitudeLimitFor(1)).toBe(6);
    expect(magnitudeLimitFor(0.5)).toBe(4);
    expect(magnitudeLimitFor(-3)).toBe(2);
    expect(magnitudeLimitFor(8)).toBe(6);
    let prev = -1;
    for (let c = 0; c <= 1.0001; c += 0.01) {
      expect(magnitudeLimitFor(c)).toBeGreaterThan(prev);
      prev = magnitudeLimitFor(c);
    }
  });
  it("countBrighterThan is monotonic, exact at the ends, and consistent with the data", () => {
    expect(countBrighterThan(cat, -5)).toBe(0);
    expect(countBrighterThan(cat, -1)).toBe(1); // Sirius only
    expect(countBrighterThan(cat, 6)).toBe(5080);
    expect(countBrighterThan(cat, 99)).toBe(5080);
    let prev = 0;
    for (let m = -2; m <= 6.5; m += 0.05) {
      const n = countBrighterThan(cat, m);
      expect(n).toBeGreaterThanOrEqual(prev);
      prev = n;
    }
    for (const m of [2, 3.5, 4.5, 5.5]) expect(countBrighterThan(cat, m)).toBe(Array.from(cat.mag).filter((x) => x <= m + 1e-4).length);
  });
  it("tier counts: about 150 / 600 / 2,000 / 5,000 stars (reported to the team)", () => {
    const counts = COMPLEXITY_TIERS.map((t) => countBrighterThan(cat, t.maxMagnitude));
    expect(counts[0]!).toBeGreaterThan(130);
    expect(counts[0]!).toBeLessThan(190);
    expect(counts[1]!).toBeGreaterThan(550);
    expect(counts[1]!).toBeLessThan(700);
    expect(counts[2]!).toBeGreaterThan(1800);
    expect(counts[2]!).toBeLessThan(2200);
    expect(counts[3]!).toBe(5080);
    expect(COMPLEXITY_TIERS.map((t) => t.label)).toEqual(["Few", "Some", "Many", "All"]);
  });
  it("the slider's lowest setting (mag 2.0) still includes Polaris (2.02 is just fainter: it is a named star, drawn regardless), and Sigma Octantis needs 5.5", () => {
    expect(named("polaris").mag).toBeGreaterThan(2.0);
    expect(named("sigma-octantis").mag).toBeGreaterThan(5.4);
    expect(countBrighterThan(cat, 5.46)).toBeLessThan(cat.named.find((n) => n.key === "sigma-octantis")!.index + 1);
  });
});

describe("colour", () => {
  it("blue-white for hot stars, red-orange for cool ones, white when unknown", () => {
    const rigel = starColorFromBV(cat.bv[cat.hr.indexOf(1713)]!);
    const betelgeuse = starColorFromBV(cat.bv[cat.hr.indexOf(2061)]!);
    expect(rigel[2]).toBeGreaterThan(rigel[0]);
    expect(betelgeuse[0]).toBeGreaterThan(betelgeuse[2] + 0.3);
    for (const c of [...rigel, ...betelgeuse]) expect(c >= 0 && c <= 1).toBe(true);
    expect(starColorFromBV(Number.NaN)).toEqual([1, 1, 1]);
  });
});

describe("what the catalogue implies (globe model)", () => {
  it("Polaris never rises at Hervey Bay, Sigma Octantis never sets there, and from the equator both poles sit on the horizon", () => {
    const hb = { lat: -25.29, lon: 152.85 };
    const p = named("polaris");
    const s = named("sigma-octantis");
    let pMax = -90;
    let sMin = 90;
    for (let m = 0; m < 1440; m += 10) {
      const when = Date.UTC(2026, 11, 14, 0, m);
      pMax = Math.max(pMax, starAltAz(p.ra, p.dec, hb, when).altDeg);
      sMin = Math.min(sMin, starAltAz(s.ra, s.dec, hb, when).altDeg);
    }
    expect(pMax).toBeLessThan(-24);
    expect(sMin).toBeGreaterThan(23);
    expect(Math.abs(starAltAz(p.ra, p.dec, { lat: 0, lon: 0 }, Date.UTC(2026, 11, 14)).altDeg)).toBeLessThan(1);
    expect(Math.abs(starAltAz(s.ra, s.dec, { lat: 0, lon: 0 }, Date.UTC(2026, 11, 14)).altDeg)).toBeLessThan(1.2);
  });
});
