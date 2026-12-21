import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { airportsFromFile, type AirportFile } from "../src/core/airports";
import { isValidRoute, type RouteFileRecord } from "../src/core/flight-routes";
import { flightRoute, matchScale } from "../src/core/flights";
import { discPointScaled, mapRouteToDisc } from "../src/core/flights-ui";
import type { Airport } from "../src/core/flights-types";
import {
  CLOCK_SECONDS_AT_1X, clockRate, compare, defaultBasis, hm, latText, planePlace, progressAt, tableRows, timeOf, timing,
  type RouteSel,
} from "../src/demos/flights/model";
import { dateText, hostOf } from "../src/demos/flights/ui";

const airports = airportsFromFile(JSON.parse(readFileSync("public/data/airports.json", "utf8")) as AirportFile);
const byIata = new Map<string, Airport>(airports.map((a) => [a.iata, a]));
const routes = (JSON.parse(readFileSync("public/data/routes.json", "utf8")) as unknown[]).filter(isValidRoute) as RouteFileRecord[];
const sel = (id: string): RouteSel => {
  const r = routes.find((x) => x.id === id)!;
  return { from: byIata.get(r.from)!, to: byIata.get(r.to)!, record: r };
};

describe("the comparison for the default route (Vikram's golden values, ARCHITECTURE 6.4.1)", () => {
  it("SYD to SCL at the equator: 11,340 km on the globe, 16,347 km on the disc, equal at 26.3 S", () => {
    const c = compare(sel("qf27-syd-scl"), 0, 900, "typical");
    expect(Math.round(c.globeKm)).toBe(11340);
    expect(Math.round(c.flatKm)).toBe(16347);
    expect(c.equalAtLat).toBeCloseTo(-26.3, 1);
  });
  it("London to New York is shorter on the disc at the equator and equal at 54.3 N", () => {
    const c = compare(sel("ba175-lhr-jfk"), 0, 900, "typical");
    expect(Math.round(c.globeKm)).toBe(5540);
    expect(Math.round(c.flatKm)).toBe(3765);
    expect(c.equalAtLat).toBeCloseTo(54.3, 1);
  });
  it("the speed needed is distance over the chosen time", () => {
    const s = sel("qf27-syd-scl");
    const typical = compare(s, 0, 900, "typical");
    expect(typical.time!.minutes).toBe(720);
    expect(typical.needGlobeKmh).toBeCloseTo(typical.globeKm / 12, 6);
    expect(typical.needFlatKmh).toBeCloseTo(typical.flatKm / 12, 6);
    const scheduled = compare(s, 0, 900, "scheduled");
    expect(scheduled.time!.minutes).toBe(750);
    expect(scheduled.needGlobeKmh).toBeCloseTo(scheduled.globeKm / 12.5, 6);
  });
  it("any two airports have no time, and so no speed needed", () => {
    const c = compare({ from: byIata.get("SYD")!, to: byIata.get("LHR")! }, 0, 900, "typical");
    expect(c.time).toBeNull();
    expect(c.needGlobeKmh).toBeNull();
    expect(Math.round(c.globeKm)).toBe(17021);
  });
  it("the flat distance scales with k exactly", () => {
    const s = sel("qf27-syd-scl");
    const at0 = compare(s, 0, 900, "typical").flatKm;
    const at34 = compare(s, -34, 900, "typical").flatKm;
    expect(at34 / at0).toBeCloseTo(matchScale(-34) / matchScale(0), 9);
  });
});

describe("the basis of the airline time", () => {
  it("typical when the route has one, scheduled when not", () => {
    expect(defaultBasis(routes.find((r) => r.typicalMin !== undefined))).toBe("typical");
    expect(defaultBasis(routes.find((r) => r.typicalMin === undefined))).toBe("scheduled");
    expect(defaultBasis(undefined)).toBe("scheduled");
  });
  it("a route with no typical time gives none for that basis, and every time carries a source", () => {
    const none = routes.find((r) => r.typicalMin === undefined);
    if (none) expect(timeOf(none, "typical")).toBeNull();
    for (const r of routes) {
      const t = timeOf(r, "scheduled")!;
      expect(t.source.url.startsWith("https://")).toBe(true);
      expect(t.source.retrieved).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});

describe("the clock and the aircraft", () => {
  const a = { lat: -33.95, lon: 151.18 };
  const b = { lat: -33.39, lon: -70.79 };
  const k = matchScale(0);
  const route = mapRouteToDisc(a, b, k, 128);
  const t = timing(11340, 16347, route.lengthKm, 900, false);

  it("each aircraft flies its own distance at the same speed and the clock spans the longest", () => {
    expect(t.globeHours).toBeCloseTo(12.6, 2);
    expect(t.flatHours).toBeCloseTo(18.163, 2);
    expect(t.spanHours).toBeCloseTo(t.flatHours, 9);
    const p = progressAt(7, t);
    expect(p.globe).toBeCloseTo(7 / 12.6, 6);
    expect(p.flat).toBeCloseTo(7 / t.flatHours, 6);
    expect(progressAt(t.spanHours, t).flat).toBe(1);
    expect(progressAt(t.spanHours, t).globe).toBe(1);
    expect(progressAt(0, t).globe).toBe(0);
  });
  it("the third plane counts toward the span only when it is switched on", () => {
    const with3 = timing(11340, 16347, route.lengthKm, 900, true);
    expect(with3.spanHours).toBeGreaterThanOrEqual(t.spanHours);
    expect(with3.spanHours).toBeCloseTo(Math.max(t.flatHours, route.lengthKm / 900), 9);
  });
  it("the longest flight takes 20 seconds at 1x and a speed step multiplies the rate", () => {
    expect(CLOCK_SECONDS_AT_1X).toBe(20);
    expect(clockRate(18, 1) * 20).toBeCloseTo(18, 9);
    expect(clockRate(18, 4)).toBeCloseTo(4 * clockRate(18, 1), 9);
  });
  it("every aircraft starts at the first airport and ends at the second", () => {
    for (const kind of ["globe", "flat", "third"] as const) {
      const start = planePlace(kind, 0, a, b, k, route);
      const end = planePlace(kind, 1, a, b, k, route);
      expect(start.lat).toBeCloseTo(a.lat, 4);
      expect(start.lon).toBeCloseTo(a.lon, 4);
      expect(end.lat).toBeCloseTo(b.lat, 4);
      expect(Math.cos(((end.lon - b.lon) * Math.PI) / 180)).toBeCloseTo(1, 6);
    }
  });
  it("the straight-line aircraft stays on the chord between the two disc points", () => {
    const pa = discPointScaled(a.lat, a.lon, k);
    const pb = discPointScaled(b.lat, b.lon, k);
    const mid = planePlace("flat", 0.5, a, b, k, route);
    const pm = discPointScaled(mid.lat, mid.lon, k);
    expect(pm[0]).toBeCloseTo((pa[0] + pb[0]) / 2, 6);
    expect(pm[2]).toBeCloseTo((pa[2] + pb[2]) / 2, 6);
  });
  it("the great-circle aircraft, mapped onto the disc, is on the route's curve", () => {
    const fr = flightRoute(a, b, 0, 128);
    expect(fr.globeKm).toBeCloseTo(11340, -1);
    const mid = planePlace("globe", 0.5, a, b, k, route);
    const onDisc = discPointScaled(mid.lat, mid.lon, k);
    const nearest = Math.min(...route.points.map((p) => Math.hypot(p[0] - onDisc[0], p[2] - onDisc[2])));
    expect(nearest).toBeLessThan(0.02);
  });
});

describe("the table, formats and dates", () => {
  it("lists every route whose airports are known, at the current scale", () => {
    const rows = tableRows(routes, byIata, 0);
    expect(rows.length).toBe(routes.length);
    const syd = rows.find((r) => r.record.id === "qf27-syd-scl")!;
    expect(Math.round(syd.flatKm / syd.globeKm * 100) / 100).toBe(1.44);
    expect(tableRows(routes, byIata, -34)[0]!.flatKm).toBeLessThan(rows[0]!.flatKm);
  });
  it("hm, latText, dateText and hostOf", () => {
    expect(hm(12.6)).toBe("12 h 36 min");
    expect(hm(0.75)).toBe("45 min");
    expect(hm(9)).toBe("9 h");
    expect(latText(0)).toBe("0° (Equator)");
    expect(latText(-34)).toBe("34° S");
    expect(latText(26.3)).toBe("26.3° N");
    expect(dateText("2026-12-17")).toBe("17 Dec 2026");
    expect(hostOf("https://www.airportia.com/flights/qf27/")).toBe("airportia.com");
  });
});

describe("the demo is wired in", () => {
  const src = (f: string): string => readFileSync(f, "utf8");
  it("is registered as ready with no place on Earth, and loads its own module", () => {
    expect(src("src/demos/flights/meta.ts")).toMatch(/status: "ready"/);
    expect(src("src/demos/flights/meta.ts")).toMatch(/usesLocation: false/);
    expect(src("src/demos/registry.ts")).toMatch(/load: \(\) => import\('\.\/flights'\)/);
  });
  it("hides the pin on the way in and puts it back on the way out; the disc scale is the shared setting, not this module's (ARCHITECTURE 6.10)", () => {
    const s = src("src/demos/flights/index.ts");
    expect(s).toMatch(/stage\.setPinVisible\?\.\(false\)/);
    expect(s.match(/stage\.setPinVisible\?\.\(true\)/g)?.length).toBeGreaterThanOrEqual(2);
    // no module calls setDiscScale: the stage follows state.flat.matchLatDeg
    expect(s).not.toMatch(/setDiscScale/);
    expect(s).toMatch(/discSection\(state, panel/);
    // Flights starts at the equator until the person chooses a scale, as it always has
    expect(src("src/demos/flights/meta.ts")).not.toMatch(/defaultMatchLatDeg:/); // D58: no screen default; every screen starts at the shared Equator
  });
  it("uses the fixed, neutral wording", () => {
    const all = src("src/demos/flights/index.ts") + src("src/demos/flights/ui.ts");
    expect(all).toMatch(/Globe model predicts/);
    expect(all).toMatch(/Flat model predicts/);
    expect(all).toMatch(/What airlines schedule/);
    expect(all).not.toMatch(/impossible|fake|hoax|proves?\b|debunk/i);
  });
  it("shows route-file text as text only", () => {
    expect(src("src/demos/flights/ui.ts")).not.toMatch(/innerHTML/);
  });
});
