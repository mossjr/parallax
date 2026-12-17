import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { airportsFromFile, type AirportFile } from "./airports";
import { FLIGHT_CREDITS, ROUTE_GROUP_LABELS, findRoute, isValidRoute, loadRoutes, routesAtScale, routesInGroup, timeFor, type RouteFileRecord } from "./flight-routes";
import { flatDistanceKm, haversineKm, matchScale, speedNeededKmh } from "./flights";

const airports = new Map(airportsFromFile(JSON.parse(readFileSync(new URL("../../public/data/airports.json", import.meta.url), "utf8")) as AirportFile).map((a) => [a.iata, a]));
const routes = JSON.parse(readFileSync(new URL("../../public/data/routes.json", import.meta.url), "utf8")) as RouteFileRecord[];

// Distances published by Air Miles Calculator (haversine km, read 2026-12-17) for the airport pairs behind the routes, to cross-check the airports file.
const PUBLISHED_HAV: Record<string, number> = {
  "SYD-SCL": 11340.4, "MEL-SCL": 11295.4, "AKL-SCL": 9653.0, "SYD-JNB": 11023.8, "PER-JNB": 8309.6, "JNB-GRU": 7439.2, "SYD-LAX": 12061.1, "LHR-JFK": 5539.7, "LAX-HND": 8812.4,
};
const pairKey = (r: { from: string; to: string }): string => (`${r.from}-${r.to}` in PUBLISHED_HAV ? `${r.from}-${r.to}` : `${r.to}-${r.from}`);

describe("public/data/routes.json", () => {
  it("has 19 directional records with unique ids, in both groups, with both directions of each covered pair", () => {
    expect(routes.length).toBe(19);
    expect(new Set(routes.map((r) => r.id)).size).toBe(19);
    expect(routesInGroup(routes, "southern").length).toBe(13);
    expect(routesInGroup(routes, "northern").length).toBe(6);
    expect(Object.keys(ROUTE_GROUP_LABELS)).toEqual(["southern", "northern"]);
    for (const [a, b] of [["SYD", "SCL"], ["MEL", "SCL"], ["SYD", "JNB"], ["PER", "JNB"], ["JNB", "GRU"], ["LHR", "JFK"], ["LAX", "HND"], ["SYD", "LAX"]] as const) {
      expect(findRoute(routes, a, b).length, `${a}-${b}`).toBeGreaterThanOrEqual(1);
      expect(findRoute(routes, b, a).length, `${b}-${a}`).toBeGreaterThanOrEqual(1);
    }
    expect(findRoute(routes, "SYD", "SCL").map((r) => r.flightNumber).sort()).toEqual(["LA810", "QF27"]);
    expect(findRoute(routes, "AKL", "SCL").length).toBe(1);
  });
  it("every record passes validation: https sources with a retrieved date on every time, and no record carries an uncited time", () => {
    for (const r of routes) {
      expect(isValidRoute(r), r.id).toBe(true);
      expect(r.blockSource.retrieved, r.id).toMatch(/^2026-12-17$/);
      expect(r.blockSource.note, r.id).toMatch(/Scheduled Duration \d\d:\d\d/);
      expect(r.blockSource.url, r.id).toContain(`/flights/${r.flightNumber.toLowerCase()}/`);
      if (r.typicalMin !== undefined) expect(r.typicalSource!.url, r.id).toContain(`/flights/${r.flightNumber.toLowerCase()}/`);
      expect(r.airborneMin, r.id).toBeUndefined(); // no source read gives wheels-up to wheels-down times
      expect(r.period, r.id).toBeTruthy();
    }
  });
  it("the Scheduled Duration quoted in each source note is the blockMin (hh:mm to minutes), and the typical note agrees with typicalMin", () => {
    const toMin = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
    for (const r of routes) {
      const m = /Scheduled Duration (\d\d:\d\d)/.exec(r.blockSource.note ?? "")!;
      expect(toMin(m[1]!), r.id).toBe(r.blockMin);
      if (r.typicalMin !== undefined) {
        const t = /Typical Duration (\d\d:\d\d)/.exec(r.typicalSource!.note ?? "");
        const w = /(?:about|flight time) (\d+) h(?: (\d+) min)?/.exec(r.typicalSource!.note ?? "");
        const want = t ? toMin(t[1]!) : Number(w![1]) * 60 + Number(w![2] ?? 0);
        expect(want, r.id).toBe(r.typicalMin);
      }
    }
  });
  it("every airport resolves in airports.json, the group is a label, and from and to are different airports", () => {
    for (const r of routes) {
      expect(airports.has(r.from), `${r.id} ${r.from}`).toBe(true);
      expect(airports.has(r.to), `${r.id} ${r.to}`).toBe(true);
      expect(r.from).not.toBe(r.to);
      expect(r.flightNumber).toMatch(/^[A-Z0-9]{2}\d{1,4}$/);
    }
  });
  it("times are sane: typical is under the scheduled block (by under 90 minutes), both between 4 and 20 hours", () => {
    for (const r of routes) {
      expect(r.blockMin, r.id).toBeGreaterThan(4 * 60);
      expect(r.blockMin, r.id).toBeLessThan(20 * 60);
      if (r.typicalMin !== undefined) {
        expect(r.typicalMin, r.id).toBeLessThan(r.blockMin);
        expect(r.blockMin - r.typicalMin, r.id).toBeLessThan(90);
      }
    }
  });
  it("the airports file reproduces the published great-circle distance for every covered pair to 0.15% (a few km of reference-point difference)", () => {
    for (const r of routes) {
      const d = haversineKm(airports.get(r.from)!, airports.get(r.to)!);
      expect(Math.abs(d / PUBLISHED_HAV[pairKey(r)]! - 1), r.id).toBeLessThan(0.0015);
    }
  });
  it("the implied average speeds (distance / block time, and / typical time) are plausible, typical above block", () => {
    for (const r of routes) {
      const d = haversineKm(airports.get(r.from)!, airports.get(r.to)!);
      const vb = speedNeededKmh(d, r.blockMin / 60);
      expect(vb, r.id).toBeGreaterThan(550);
      expect(vb, r.id).toBeLessThan(950);
      if (r.typicalMin !== undefined) expect(speedNeededKmh(d, r.typicalMin / 60), r.id).toBeGreaterThan(vb);
    }
  });
  it("directions differ: for every covered pair the two directions' scheduled times are not identical (so one record per direction was right)", () => {
    for (const [a, b] of [["SYD", "SCL"], ["MEL", "SCL"], ["SYD", "JNB"], ["PER", "JNB"], ["JNB", "GRU"], ["LHR", "JFK"], ["LAX", "HND"], ["SYD", "LAX"]] as const) {
      const f = findRoute(routes, a, b).map((r) => r.blockMin);
      const g = findRoute(routes, b, a).map((r) => r.blockMin);
      expect(Math.min(...f), `${a}-${b}`).not.toBe(Math.min(...g));
    }
  });
});

describe("validation", () => {
  const good = routes[0]!;
  it("rejects a record with an uncited or badly cited time, a bad group, a non-https URL or a missing date", () => {
    expect(isValidRoute({ ...good, blockSource: undefined })).toBe(false);
    expect(isValidRoute({ ...good, blockSource: { url: "http://example.com/x", retrieved: "2026-12-17" } })).toBe(false);
    expect(isValidRoute({ ...good, blockSource: { url: "javascript:alert(1)", retrieved: "2026-12-17" } })).toBe(false);
    expect(isValidRoute({ ...good, blockSource: { url: "https://example.com/x", retrieved: "yesterday" } })).toBe(false);
    expect(isValidRoute({ ...good, group: "crossing" })).toBe(false);
    expect(isValidRoute({ ...good, from: "SY" })).toBe(false);
    expect(isValidRoute({ ...good, to: good.from })).toBe(false);
    expect(isValidRoute({ ...good, blockMin: 0 })).toBe(false);
    expect(isValidRoute({ ...good, airborneMin: 700 })).toBe(false); // an airborne time needs its source
    expect(isValidRoute({ ...good, typicalMin: 700, typicalSource: undefined })).toBe(false);
    expect(isValidRoute(null)).toBe(false);
    expect(isValidRoute(good)).toBe(true);
  });
  it("loadRoutes keeps only valid records, shares one fetch, and reports a short error on a failed load", async () => {
    let calls = 0;
    const f = (async () => {
      calls++;
      return new Response(JSON.stringify([...routes, { id: "bad", group: "southern" }]), { status: 200 });
    }) as unknown as typeof fetch;
    const a = await loadRoutes(undefined, { fetch: f });
    const b = await loadRoutes(undefined, { fetch: f });
    expect(a.length).toBe(19);
    expect(a).toBe(b);
    expect(calls).toBe(1);
    const ctl = new AbortController();
    ctl.abort();
    await expect(loadRoutes(ctl.signal, { fetch: f })).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("timeFor and the 'all routes at this scale' table", () => {
  it("uses the airborne time if the record has one, otherwise the block time, and always says which", () => {
    const r = routes[0]!;
    expect(timeFor(r)).toEqual({ minutes: r.blockMin, basis: "block" });
    expect(timeFor({ ...r, airborneMin: 700, airborneSource: r.blockSource })).toEqual({ minutes: 700, basis: "airborne" });
    expect(timeFor({ ...r, airborneMin: 700, airborneSource: r.blockSource }, "block")).toEqual({ minutes: r.blockMin, basis: "block" });
    expect(timeFor(r, "airborne")).toEqual({ minutes: r.blockMin, basis: "block" });
  });
  it("gives one row per route with finite numbers; flat = k x flat at k = 1; at the equator scale the southern rows are longer on the flat model and the northern ones shorter", () => {
    const rows = routesAtScale(routes, airports, 0);
    expect(rows.length).toBe(19);
    const k = matchScale(0);
    for (const row of rows) {
      const r = routes.find((x) => x.id === row.id)!;
      const a = airports.get(r.from)!;
      const b = airports.get(r.to)!;
      expect(row.globeKm).toBeCloseTo(haversineKm(a, b), 9);
      expect(row.flatKm).toBeCloseTo(flatDistanceKm(a, b, k), 9);
      expect(row.needGlobeKmh).toBeCloseTo(row.globeKm / (r.blockMin / 60), 9);
      expect(row.needFlatKmh).toBeCloseTo(row.flatKm / (r.blockMin / 60), 9);
      expect(row.cruiseGlobeHours).toBeCloseTo(row.globeKm / 900, 9);
      expect(row.basis).toBe("block");
      for (const v of [row.globeKm, row.flatKm, row.needFlatKmh, row.cruiseFlatHours]) expect(Number.isFinite(v)).toBe(true);
    }
    const kmh = (id: string): [number, number] => {
      const w = rows.find((x) => x.id === id)!;
      return [w.flatKm, w.globeKm];
    };
    expect(kmh("la810-syd-scl")[0]).toBeGreaterThan(kmh("la810-syd-scl")[1]);
    expect(kmh("ba175-lhr-jfk")[0]).toBeLessThan(kmh("ba175-lhr-jfk")[1]);
  });
  it("skips routes whose airports are missing and clamps the cruise speed", () => {
    expect(routesAtScale(routes, new Map(), 0)).toEqual([]);
    expect(routesAtScale(routes.slice(0, 1), airports, 0, 5000)[0]!.cruiseGlobeHours).toBeCloseTo(routesAtScale(routes.slice(0, 1), airports, 0, 1000)[0]!.cruiseGlobeHours, 12);
  });
});

describe("credits", () => {
  it("name OurAirports and Airportia once each", () => {
    expect(FLIGHT_CREDITS.map((c) => c.name)).toEqual(["OurAirports", "Airportia"]);
    expect(FLIGHT_CREDITS[0]!.licence).toMatch(/Public Domain/);
  });
});

describe("airline cross-checks (public/data/routes.json)", () => {
  const file = JSON.parse(readFileSync(new URL("../../public/data/routes.json", import.meta.url), "utf8")) as RouteFileRecord[];
  it("every record is still valid, and 7 carry a check read on the airline's own page", () => {
    expect(file.every(isValidRoute)).toBe(true);
    const checked = file.filter((r) => r.airlineCheck);
    expect(checked.map((r) => r.id).sort()).toEqual(["ba175-lhr-jfk", "la800-akl-scl", "la804-mel-scl", "qf11-syd-lax", "qf12-lax-syd", "qf27-syd-scl", "qf63-syd-jnb"]);
    for (const r of checked) expect(new URL(r.airlineCheck!.source.url).hostname).toMatch(/(qantas|latamairlines|britishairways)\.com$/);
  });
  it("the stated difference is the timetable time minus the airline's figure, and none is more than half an hour", () => {
    for (const r of file.filter((x) => x.airlineCheck)) {
      expect(r.airlineCheck!.differenceMin).toBe(r.blockMin - r.airlineCheck!.minutes);
      expect(Math.abs(r.airlineCheck!.differenceMin)).toBeLessThanOrEqual(30);
    }
  });
  it("a record whose difference does not add up is dropped", () => {
    const r = file.find((x) => x.airlineCheck)!;
    expect(isValidRoute({ ...r, airlineCheck: { ...r.airlineCheck!, differenceMin: 99 } })).toBe(false);
  });
});
