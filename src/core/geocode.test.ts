import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPlaceSearch, normaliseQuery, OPEN_METEO_CREDIT, parsePlaces, placeLabel } from "./geocode";

// A real Open-Meteo answer for "Hervey Bay", recorded 2026-12-17 (scripts/geocode-smoke.ts re-checks it live).
const fixture = JSON.parse(readFileSync(new URL("./fixtures/geocode-hervey-bay.json", import.meta.url), "utf8")) as unknown;
const ok = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

describe("parsePlaces", () => {
  it("parses Hervey Bay with timezone, region, country and elevation, and merges the duplicate locality", () => {
    const places = parsePlaces(fixture)!;
    expect(places[0]).toMatchObject({ name: "Hervey Bay", region: "Queensland", country: "Australia", timezone: "Australia/Brisbane", id: 6354957, elevationM: 9 });
    expect(places[0]!.lat).toBeCloseTo(-25.29, 1);
    expect(places[0]!.lon).toBeCloseTo(152.77, 1);
    expect(placeLabel(places[0]!)).toBe("Hervey Bay, Queensland, Australia");
    expect(places.filter((p) => placeLabel(p) === "Hervey Bay, Queensland, Australia").length).toBe(1);
    expect(places.some((p) => p.name === "Hervey Bay Airport")).toBe(true);
  });
  it("no `results` key means no matches; anything else that is not an array is a bad answer", () => {
    expect(parsePlaces({ generationtime_ms: 0.1 })).toEqual([]);
    expect(parsePlaces(null)).toBeNull();
    expect(parsePlaces("x")).toBeNull();
    expect(parsePlaces({ results: "no" })).toBeNull();
  });
  it("drops rows with missing or impossible coordinates, strips control characters, bounds string lengths", () => {
    const places = parsePlaces({
      results: [
        { name: "Nowhere", latitude: 91, longitude: 0 },
        { name: "NoLat", longitude: 10 },
        { name: "Bad\u0000\u001bName", latitude: 10, longitude: 20, country: "X".repeat(500) },
        { name: "", latitude: 1, longitude: 1 },
        { name: "NaN", latitude: Number.NaN, longitude: 1 },
        null,
      ],
    })!;
    expect(places.length).toBe(1);
    expect(places[0]!.name).toBe("BadName");
    expect(places[0]!.country!.length).toBe(120);
  });
  it("labels do not repeat the region when it equals the name", () => {
    expect(placeLabel({ name: "Singapore", region: "Singapore", country: "Singapore" })).toBe("Singapore, Singapore");
  });
  it("names stay plain text (markup is data, never interpreted here)", () => {
    expect(parsePlaces({ results: [{ name: "<img src=x onerror=alert(1)>", latitude: 1, longitude: 1 }] })![0]!.name).toBe("<img src=x onerror=alert(1)>");
  });
});

describe("createPlaceSearch", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const make = (fetchImpl: (u: string, init?: RequestInit) => Promise<Response>, opts = {}) => createPlaceSearch({ fetch: fetchImpl as typeof fetch, ...opts });
  const settled = <T>(p: Promise<T>) => p.then((v) => ({ v }), (e: Error) => ({ e }));

  it("queries only Open-Meteo with the expected parameters, no cookies and no referrer; 250 ms default debounce", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const g = make(async (url, init) => (calls.push({ url, init }), ok(fixture)));
    const p = g.search("Hervey  Bay ");
    await vi.advanceTimersByTimeAsync(249);
    expect(calls.length).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    const places = await p;
    expect(places[0]!.name).toBe("Hervey Bay");
    const u = new URL(calls[0]!.url);
    expect(u.origin).toBe("https://geocoding-api.open-meteo.com");
    expect(u.pathname).toBe("/v1/search");
    expect(Object.fromEntries(u.searchParams)).toEqual({ name: "Hervey Bay", count: "6", language: "en", format: "json" });
    expect(calls[0]!.init).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer" });
  });

  it("debounces: three quick keystrokes make one request; the first two promises reject with AbortError", async () => {
    const fetchSpy = vi.fn(async () => ok(fixture));
    const g = make(fetchSpy);
    const a = settled(g.search("he"));
    await vi.advanceTimersByTimeAsync(50);
    const b = settled(g.search("her"));
    await vi.advanceTimersByTimeAsync(50);
    const c = settled(g.search("herv"));
    await vi.advanceTimersByTimeAsync(300);
    expect(await a).toMatchObject({ e: { name: "AbortError" } });
    expect(await b).toMatchObject({ e: { name: "AbortError" } });
    expect(await c).toHaveProperty("v");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("a slow older response can never overwrite a newer search (the older request is aborted too)", async () => {
    let release!: (r: Response) => void;
    let firstSignal: AbortSignal | null | undefined;
    let n = 0;
    const g = make(
      (_u, init) => {
        if (++n === 1) {
          firstSignal = init?.signal;
          return new Promise<Response>((res) => (release = res));
        }
        return Promise.resolve(ok({ results: [{ name: "Second", latitude: 1, longitude: 2 }] }));
      },
      { debounceMs: 10 },
    );
    const first = settled(g.search("first"));
    await vi.advanceTimersByTimeAsync(10);
    const second = settled(g.search("second"));
    expect(firstSignal?.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(10);
    release(ok({ results: [{ name: "First", latitude: 5, longitude: 6 }] }));
    expect(await first).toMatchObject({ e: { name: "AbortError" } });
    expect(await second).toMatchObject({ v: [{ name: "Second" }] });
  });

  it("caches (LRU 50): the same query in any case or spacing is answered at once without a request", async () => {
    const fetchSpy = vi.fn(async () => ok(fixture));
    const g = make(fetchSpy);
    const p = g.search("hervey bay");
    await vi.advanceTimersByTimeAsync(250);
    await p;
    expect((await g.search("  HERVEY   Bay"))[0]!.name).toBe("Hervey Bay");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("evicts the least recently used query beyond the cache size", async () => {
    const fetchSpy = vi.fn(async () => ok({ results: [{ name: "X", latitude: 1, longitude: 1 }] }));
    const g = make(fetchSpy, { cacheSize: 2, debounceMs: 1 });
    for (const q of ["aa", "bb", "cc"]) {
      const p = g.search(q);
      await vi.advanceTimersByTimeAsync(1);
      await p;
    }
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    const again = g.search("aa"); // was evicted: a fresh request
    await vi.advanceTimersByTimeAsync(1);
    await again;
    expect(fetchSpy).toHaveBeenCalledTimes(4);
    await g.search("cc"); // still cached
    expect(fetchSpy).toHaveBeenCalledTimes(4);
  });

  it("the default cache holds 50 queries", async () => {
    const fetchSpy = vi.fn(async () => ok({ results: [{ name: "X", latitude: 1, longitude: 1 }] }));
    const g = make(fetchSpy, { debounceMs: 1 });
    for (let i = 0; i < 51; i++) {
      const p = g.search(`query${String(i).padStart(2, "0")}`);
      await vi.advanceTimersByTimeAsync(1);
      await p;
    }
    expect(fetchSpy).toHaveBeenCalledTimes(51);
    await g.search("query50");
    await g.search("query01");
    expect(fetchSpy).toHaveBeenCalledTimes(51); // 01..50 cached
    const p = g.search("query00");
    await vi.advanceTimersByTimeAsync(1);
    await p;
    expect(fetchSpy).toHaveBeenCalledTimes(52); // 00 was evicted
  });

  it("queries under 2 characters resolve to [] with no network work, and cancel anything pending", async () => {
    const fetchSpy = vi.fn(async () => ok(fixture));
    const g = make(fetchSpy);
    expect(await g.search("a")).toEqual([]);
    expect(await g.search("   ")).toEqual([]);
    const pending = settled(g.search("hervey"));
    await vi.advanceTimersByTimeAsync(100);
    expect(await g.search("")).toEqual([]);
    expect(await pending).toMatchObject({ e: { name: "AbortError" } });
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("cancel() rejects the pending search with AbortError", async () => {
    const g = make(vi.fn(async () => ok(fixture)));
    const pending = settled(g.search("hervey"));
    g.cancel();
    expect(await pending).toMatchObject({ e: { name: "AbortError" } });
  });

  it("no matches resolves to [] (and is cached)", async () => {
    const fetchSpy = vi.fn(async () => ok({ generationtime_ms: 0.08 }));
    const g = make(fetchSpy);
    const p = g.search("zzzzqqqq");
    await vi.advanceTimersByTimeAsync(250);
    expect(await p).toEqual([]);
    expect(await g.search("zzzzqqqq")).toEqual([]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("errors reject with a short message that never includes the URL, and are not cached", async () => {
    let mode: "http" | "net" | "badjson" | "shape" | "ok" = "http";
    const g = make(async () => {
      if (mode === "net") throw new TypeError("Failed to fetch https://geocoding-api.open-meteo.com/v1/search?name=hervey");
      if (mode === "badjson") return new Response("<html>", { status: 200 });
      if (mode === "shape") return ok({ results: 5 });
      if (mode === "http") return new Response("x", { status: 503 });
      return ok(fixture);
    });
    const run = async () => {
      const p = settled(g.search("hervey"));
      await vi.advanceTimersByTimeAsync(250);
      return p;
    };
    const messages: string[] = [];
    for (const m of ["http", "net", "badjson", "shape"] as const) {
      mode = m;
      const r = await run();
      expect(r).toHaveProperty("e");
      const msg = (r as { e: Error }).e.message;
      messages.push(msg);
      expect(msg).not.toMatch(/open-meteo|https?:|hervey/i);
      expect(msg.length).toBeLessThan(60);
    }
    expect(messages[0]).toBe("Place search failed (HTTP 503)");
    mode = "ok";
    expect((await run()) as { v: unknown }).toHaveProperty("v");
  });

  it("times out a hung request", async () => {
    const g = make((_u, init) => new Promise<Response>((_res, rej) => init?.signal?.addEventListener("abort", () => rej(new Error("aborted")))), { timeoutMs: 1000 });
    const p = settled(g.search("hervey"));
    await vi.advanceTimersByTimeAsync(250 + 1000);
    expect(await p).toMatchObject({ e: { message: "Place search timed out" } });
  });

  it("refuses to be pointed at any host other than open-meteo.com over https", () => {
    for (const bad of ["https://evil.example/v1/search", "http://geocoding-api.open-meteo.com/v1/search", "https://open-meteo.com.evil.example/", "https://notopen-meteo.com/"]) expect(() => createPlaceSearch({ baseUrl: bad })).toThrow(/only https/);
    expect(() => createPlaceSearch({ baseUrl: "https://geocoding-api.open-meteo.com/v1/search" })).not.toThrow();
  });

  it("long queries are cut to 80 characters; whitespace is normalised", async () => {
    const urls: string[] = [];
    const g = make(async (u) => (urls.push(u), ok({})));
    const p = g.search("x".repeat(500));
    await vi.advanceTimersByTimeAsync(250);
    await p;
    expect(new URL(urls[0]!).searchParams.get("name")!.length).toBe(80);
    expect(normaliseQuery("  a\u00a0 b\t\nc ")).toBe("a b c");
  });

  it("exports the credit line the Credits view needs", () => {
    expect(OPEN_METEO_CREDIT).toMatch(/Open-Meteo/);
    expect(OPEN_METEO_CREDIT).toMatch(/GeoNames/);
  });
});
