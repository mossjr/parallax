import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildAirportList, type AirportFile } from "./airports";
import { FLIGHT_CREDITS, FLIGHT_ROUTES, ROUTE_GROUP_LABELS, resolveRoute, routeById, routesInGroup } from "./flight-routes";
import { compareRoute, haversineKm, speedNeededKmh } from "./flights";

const list = buildAirportList(JSON.parse(readFileSync(new URL("../../public/data/airports.json", import.meta.url), "utf8")) as AirportFile);

describe("the curated route library", () => {
  it("has 10 routes with unique ids and flight numbers, covering the southern headline routes, a crossing and the northern comparisons", () => {
    expect(FLIGHT_ROUTES.length).toBe(10);
    expect(new Set(FLIGHT_ROUTES.map((r) => r.id)).size).toBe(10);
    expect(new Set(FLIGHT_ROUTES.map((r) => r.flightNumber + r.from + r.to)).size).toBe(10);
    const pairs = FLIGHT_ROUTES.map((r) => `${r.from}-${r.to}`);
    for (const p of ["SYD-SCL", "MEL-SCL", "PER-JNB", "SYD-JNB", "JNB-GRU", "AKL-SCL", "LHR-JFK", "LAX-HND", "SYD-LAX"]) expect(pairs).toContain(p);
    expect(routesInGroup("southern").length).toBe(7);
    expect(routesInGroup("northern").length).toBe(2);
    expect(routesInGroup("crossing").length).toBe(1);
    expect(Object.keys(ROUTE_GROUP_LABELS)).toEqual(["southern", "northern", "crossing"]);
    expect(routeById("la810-syd-scl")!.flightNumber).toBe("LA810");
    expect(routeById("nope")).toBeUndefined();
  });
  it("every airport resolves in the OurAirports list, and the group matches the hemisphere of both ends", () => {
    for (const r of FLIGHT_ROUTES) {
      const ends = resolveRoute(r, list.byIata);
      expect(ends, r.id).not.toBeNull();
      const { from, to } = ends!;
      if (r.group === "southern") expect(from.lat < 0 && to.lat < 0, r.id).toBe(true);
      if (r.group === "northern") expect(from.lat > 0 && to.lat > 0, r.id).toBe(true);
      if (r.group === "crossing") expect(from.lat * to.lat < 0, r.id).toBe(true);
    }
  });
  it("every route carries sources: https URLs, a retrieved date, the flight page named after its flight number, and the distance cross-check page for its airport pair", () => {
    for (const r of FLIGHT_ROUTES) {
      expect(r.sources.length, r.id).toBeGreaterThanOrEqual(3);
      for (const s of r.sources) {
        expect(s.url, r.id).toMatch(/^https:\/\//);
        expect(s.retrieved, r.id).toMatch(/^2026-12-17$/);
        expect(s.supports, r.id).not.toBe("");
      }
      expect(r.sources.some((s) => s.url.includes(`/flights/${r.flightNumber.toLowerCase()}/`)), r.id).toBe(true);
      expect(r.sources.some((s) => s.url.endsWith(`/distance/${r.from.toLowerCase()}-to-${r.to.toLowerCase()}/`)), r.id).toBe(true);
      expect(r.flightNumber, r.id).toMatch(/^[A-Z0-9]{2}\d{1,4}$/);
      expect(r.nonstop).toBe(true);
    }
  });
  it("times are sane: typical is under scheduled, both between 4 and 20 hours, whole minutes", () => {
    for (const r of FLIGHT_ROUTES) {
      expect(r.typicalMin, r.id).toBeLessThan(r.scheduledMin);
      expect(r.scheduledMin - r.typicalMin, r.id).toBeLessThan(90);
      expect(r.typicalMin, r.id).toBeGreaterThan(4 * 60);
      expect(r.scheduledMin, r.id).toBeLessThan(20 * 60);
      expect(Number.isInteger(r.scheduledMin) && Number.isInteger(r.typicalMin), r.id).toBe(true);
    }
  });
  it("the published distances match our haversine on the OurAirports positions to 0.15 per cent (the airport reference points differ from the aggregator's by a few km)", () => {
    for (const r of FLIGHT_ROUTES) {
      const { from, to } = resolveRoute(r, list.byIata)!;
      const ours = haversineKm(from, to);
      expect(Math.abs(ours / r.published.haversineKm - 1), `${r.id}: ours ${ours.toFixed(1)} vs published ${r.published.haversineKm}`).toBeLessThan(0.0015);
      expect(Math.abs(r.published.ellipsoidKm / r.published.haversineKm - 1), r.id).toBeLessThan(0.005);
    }
  });
  it("the implied average speeds (distance / time) are plausible and the typical one is higher than the scheduled one", () => {
    for (const r of FLIGHT_ROUTES) {
      const { from, to } = resolveRoute(r, list.byIata)!;
      const d = haversineKm(from, to);
      const vs = speedNeededKmh(d, r.scheduledMin);
      const vt = speedNeededKmh(d, r.typicalMin);
      expect(vs, r.id).toBeGreaterThan(600);
      expect(vt, r.id).toBeLessThan(1000);
      expect(vt, r.id).toBeGreaterThan(vs);
    }
  });
  it("feeds the comparison card for every route, in both extreme matching latitudes, with finite numbers", () => {
    for (const r of FLIGHT_ROUTES) {
      const { from, to } = resolveRoute(r, list.byIata)!;
      for (const lat of [85, 0, -75]) {
        const c = compareRoute(from, to, { matchLatDeg: lat, cruiseKmh: 900, scheduledMin: r.scheduledMin, typicalMin: r.typicalMin });
        for (const v of [c.globeKm, c.flatLineKm, c.flatRouteKm, c.cruise.globeHours, c.cruise.flatHours, c.needed.scheduled!.flatLineKmh, c.needed.typical!.globeKmh]) expect(Number.isFinite(v), `${r.id} ${lat}`).toBe(true);
        expect(c.flatRouteKm).toBeGreaterThanOrEqual(c.flatLineKm - 1e-6);
      }
    }
  });
  it("credits name each third-party source once", () => {
    expect(FLIGHT_CREDITS.map((c) => c.name)).toEqual(["OurAirports", "Airportia", "Air Miles Calculator"]);
    expect(FLIGHT_CREDITS[0]!.licence).toMatch(/Public Domain/);
  });
});
