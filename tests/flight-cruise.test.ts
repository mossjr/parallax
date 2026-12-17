// Flight paths round 2 (ARCHITECTURE 6.4.10): the cited cruise speed of each route's aircraft type, the per-route cruise in the comparison, the chart band, the
// airline-time corrections (D45, D46), and the data the Methods block is built from.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isValidRoute, type RouteFileRecord } from "../src/core/flight-routes";
import { AIRCRAFT_TYPES, GENERAL_CRUISE_SPEC, aircraftTypeById, cruiseBand, machToKmh, routeCruise } from "../src/core/flight-cruise";
import { averagedSpeedKmh, clampNotCruiseMin, meanMinutes, minutesAtCruise, returnFlight } from "../src/core/flight-pairs";
import { ISA_SPEED_OF_SOUND_11KM_MS } from "../src/core/flights";
import { SOURCE_ENTRIES } from "../src/core/sources";
import { methods } from "../src/demos/flights/methods";
import { GENERAL_CRUISE, bandCruise, compareRow, compareRows, modelNumbers } from "../src/demos/flights/compare";
import { airportsFromFile, type AirportFile } from "../src/core/airports";
import type { Airport } from "../src/core/flights-types";
import { tableRows } from "../src/demos/flights/model";

const raw = JSON.parse(readFileSync("public/data/routes.json", "utf8")) as unknown[];
const routes = raw.filter(isValidRoute) as RouteFileRecord[];
const airports = airportsFromFile(JSON.parse(readFileSync("public/data/airports.json", "utf8")) as AirportFile);
const byIata = new Map<string, Airport>(airports.map((a) => [a.iata, a]));
const rows0 = tableRows(routes, byIata, 0);
const rec = (id: string): RouteFileRecord => routes.find((r) => r.id === id)!;

describe("cruise Mach by aircraft type", () => {
  it("six types, each with a Mach between 0.8 and 0.9, an https source with a date, and a statement of what it says", () => {
    expect(AIRCRAFT_TYPES.map((t) => t.id).sort()).toEqual(["a332", "a343", "a35k", "a388", "b772", "b789"]);
    for (const t of AIRCRAFT_TYPES) {
      expect(t.mach, t.id).toBeGreaterThanOrEqual(0.8);
      expect(t.mach, t.id).toBeLessThanOrEqual(0.9);
      expect(t.sources.length, t.id).toBeGreaterThan(0);
      for (const s of t.sources) {
        expect(s.url, t.id).toMatch(/^https:\/\//);
        expect(s.retrieved, t.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(s.note, t.id).toBeTruthy();
      }
      expect(t.said.length, t.id).toBeGreaterThan(10);
    }
  });
  it("the Mach numbers are the ones read: 787-9, A380, A350-1000 0.85; 777-200 0.84; A330-200, A340-300 0.82 (with SKYbrary's 0.81 kept for the A330-200)", () => {
    const m = (id: string): number => aircraftTypeById(id)!.mach;
    expect([m("b789"), m("a388"), m("a35k"), m("b772"), m("a332"), m("a343")]).toEqual([0.85, 0.85, 0.85, 0.84, 0.82, 0.82]);
    expect(aircraftTypeById("a332")!.alsoRead!.mach).toBe(0.81);
  });
  it("km/h is Mach x 295.07 x 3.6, to the digit: 0.85 is 902.9 (Vikram's figure), 0.84 is 892.3, 0.82 is 871.0", () => {
    expect(machToKmh(0.85)).toBeCloseTo(0.85 * ISA_SPEED_OF_SOUND_11KM_MS * 3.6, 12);
    expect(machToKmh(0.85)).toBeCloseTo(902.9, 1);
    expect(machToKmh(0.84)).toBeCloseTo(892.3, 1);
    expect(machToKmh(0.82)).toBeCloseTo(871.0, 1);
  });
});

describe("the aircraft of each route", () => {
  it("all 19 routes pass the route validator with an aircraft; each type is one we hold a Mach for and each listing has an https page and a date", () => {
    expect(raw).toHaveLength(19);
    expect(routes).toHaveLength(19);
    for (const r of routes) {
      expect(r.aircraft, r.id).toBeDefined();
      expect(aircraftTypeById(r.aircraft!.typeId), r.id).toBeDefined();
      expect(r.aircraft!.source.url, r.id).toMatch(/^https:\/\/(www\.airportia\.com|www\.flightradar24\.com)\//);
      expect(r.aircraft!.source.note, r.id).toMatch(/Aircraft/i);
    }
  });
  it("the validator drops a record with an unknown type or an uncited listing", () => {
    const good = rec("qf27-syd-scl");
    expect(isValidRoute({ ...good, aircraft: { typeId: "b999", source: good.aircraft!.source } })).toBe(false);
    expect(isValidRoute({ ...good, aircraft: { typeId: "b789", source: { url: "http://x.example/", retrieved: "2026-12-17" } } })).toBe(false);
    expect(isValidRoute({ ...good, aircraft: undefined })).toBe(true);
  });
  it("what was read: LATAM 787-9s, Qantas A380s on SYD-JNB and SYD-LAX, A350-1000 on JL16, 777-200 for BA, A340-300 for SA281, A330-200 for QF66", () => {
    const t = (id: string): string => rec(id).aircraft!.typeId;
    expect([t("la810-syd-scl"), t("qf27-syd-scl"), t("la800-akl-scl"), t("jj8059-jnb-gru")]).toEqual(["b789", "b789", "b789", "b789"]);
    expect([t("qf63-syd-jnb"), t("qf11-syd-lax"), t("qf12-lax-syd")]).toEqual(["a388", "a388", "a388"]);
    expect([t("jl15-lax-hnd"), t("jl16-hnd-lax")]).toEqual(["a35k", "a35k"]);
    expect([t("ba175-lhr-jfk"), t("sa281-per-jnb"), t("qf66-jnb-per")]).toEqual(["b772", "a343", "a332"]);
  });
});

describe("the cruise for a route, and the chart band", () => {
  it("a route with an aircraft gets its type's speed, the Mach and the type in its label, and every source (the listing first)", () => {
    const c = routeCruise(rec("ba175-lhr-jfk"));
    expect(c.general).toBe(false);
    expect(c.kmh).toBeCloseTo(machToKmh(0.84), 12);
    expect(c.label).toBe("Boeing 777-200, Mach 0.84");
    expect(c.sources[0]!.url).toContain("airportia.com/flights/ba175");
    expect(c.sources.length).toBe(1 + aircraftTypeById("b772")!.sources.length);
    expect(c.basis).toMatch(/our arithmetic/);
  });
  it("a route with no aircraft gets the general figure, 900 km/h, and says so", () => {
    const c = routeCruise({});
    expect(c).toBe(GENERAL_CRUISE_SPEC);
    expect(c.general).toBe(true);
    expect(c.kmh).toBe(900);
    expect(c.label).toBe("General figure");
    expect(routeCruise(undefined).general).toBe(true);
    expect(routeCruise({ aircraft: { typeId: "nonsense", source: { url: "https://x.example/", retrieved: "2026-12-17" } } }).general).toBe(true);
  });
  it("the band over the 19 routes runs from the A330/A340 (Mach 0.82, 871.0) to the Mach 0.85 types (902.9)", () => {
    const b = cruiseBand(routes);
    expect(b.minKmh).toBeCloseTo(machToKmh(0.82), 12);
    expect(b.maxKmh).toBeCloseTo(machToKmh(0.85), 12);
    expect(cruiseBand([]).minKmh).toBe(GENERAL_CRUISE_SPEC.minKmh);
  });
  it("the comparison uses the route's own cruise by default, and the band for the chart", () => {
    const all = compareRows(rows0, "typical");
    const ba = all.find((c) => c.row.record.id === "ba175-lhr-jfk")!;
    expect(ba.cruise.kmh).toBeCloseTo(machToKmh(0.84), 12);
    const qf66 = all.find((c) => c.row.record.id === "qf66-jnb-per")!;
    expect(qf66.cruise.kmh).toBeCloseTo(machToKmh(0.82), 12);
    expect(new Set(all.map((c) => c.cruise.kmh.toFixed(3))).size).toBe(3); // 902.9 (787-9, A380, A350-1000), 892.3 (777-200), 871.0 (A330-200, A340-300)
    const band = bandCruise(all);
    expect(band.minKmh).toBeCloseTo(871.0, 1);
    expect(band.maxKmh).toBeCloseTo(902.9, 1);
    expect(compareRow(rows0[0]!, "typical", GENERAL_CRUISE).cruise.kmh).toBe(900);
  });
  it("the identity tX / T = vX / c still holds with a different c for each route, both models, to 1e-9", () => {
    for (const c of compareRows(rows0, "typical")) {
      for (const m of [c.globe, c.flat]) {
        if (c.airline === null) continue;
        expect(m.timeMin / c.airline.minutes, c.row.record.id).toBeCloseTo(m.speedNeededKmh! / c.cruise.kmh, 9);
      }
    }
  });
  it("the percentage difference is relative to the route's own cruise: a 777 flying 892.3 km/h needs +0% at 892.3", () => {
    const c = routeCruise(rec("ba175-lhr-jfk"));
    const n = modelNumbers(c.kmh * 8, 8 * 60, c);
    expect(n.speedDevPct).toBeCloseTo(0, 9);
    expect(n.timeDevPct).toBeCloseTo(0, 9);
  });
});

describe("D46: a route and its return flight", () => {
  it("finds the return, preferring the same airline: LA810 and LA809, QF27 and QF28; SA281 and QF66 (the only reversed record)", () => {
    expect(returnFlight(routes, rec("la810-syd-scl"))!.id).toBe("la809-scl-syd");
    expect(returnFlight(routes, rec("qf27-syd-scl"))!.id).toBe("qf28-scl-syd");
    expect(returnFlight(routes, rec("la809-scl-syd"))!.id).toBe("la810-syd-scl");
    expect(returnFlight(routes, rec("sa281-per-jnb"))!.id).toBe("qf66-jnb-per");
    expect(returnFlight(routes, rec("qf11-syd-lax"))!.id).toBe("qf12-lax-syd");
  });
  it("Auckland to Santiago has no return in the data, and nothing is invented", () => {
    expect(returnFlight(routes, rec("la800-akl-scl"))).toBeUndefined();
  });
  it("8 of the 9 city pairs have a return; 18 of the 19 flights", () => {
    const pairs = new Set(routes.map((r) => [r.from, r.to].sort().join("-")));
    expect(pairs.size).toBe(9);
    const withReturn = routes.filter((r) => returnFlight(routes, r) !== undefined);
    expect(withReturn).toHaveLength(18);
    expect(new Set(withReturn.map((r) => [r.from, r.to].sort().join("-"))).size).toBe(8);
  });
  it("ambiguous pairs are not guessed: two other airlines' return flights and none of the same airline gives none", () => {
    const mk = (id: string, from: string, to: string, airline: string) => ({ id, from, to, airline });
    expect(returnFlight([mk("a", "X", "Y", "One"), mk("b", "Y", "X", "Two"), mk("c", "Y", "X", "Three")], mk("a", "X", "Y", "One"))).toBeUndefined();
    expect(returnFlight([mk("a", "X", "Y", "One"), mk("b", "Y", "X", "Two")], mk("a", "X", "Y", "One"))!.id).toBe("b");
  });
  it("the average of the two published times is (T1 + T2) / 2, and the speed is 2 d / (T1 + T2), the same as d over the mean time", () => {
    const a = rec("ba175-lhr-jfk");
    const b = rec("ba182-jfk-lhr");
    const t1 = a.typicalMin!;
    const t2 = b.typicalMin!;
    const d = 5540.2;
    expect(meanMinutes(t1, t2)).toBe((t1 + t2) / 2);
    expect(averagedSpeedKmh(d, t1, t2)).toBeCloseTo(d / (meanMinutes(t1, t2) / 60), 9);
    expect(averagedSpeedKmh(d, t1, t2)).toBeCloseTo((2 * d) / ((t1 + t2) / 60), 9);
    // a steady wind w: d/(c+w) and d/(c-w) average to d c / (c^2 - w^2), so the average's error against d / c is (w/c)^2, 1% at 90 km/h in 900
    const c = 900;
    const w = 90;
    const avg = (d / (c + w) + d / (c - w)) / 2;
    expect(avg / (d / c) - 1).toBeCloseTo((w / c) ** 2 / (1 - (w / c) ** 2), 9);
    expect(avg / (d / c) - 1).toBeLessThan(0.0102);
  });
  it("the two directions of one route differ on the globe model alone by 8% to 26% of their mean (the design note says 8% to 27%): the size of effect winds and timetable padding have", () => {
    const all = compareRows(rows0, "typical", () => GENERAL_CRUISE);
    const sp = (id: string): number => all.find((c) => c.row.record.id === id)!.globe.speedNeededKmh!;
    const diff = (x: string, y: string): number => Math.abs(sp(x) - sp(y)) / ((sp(x) + sp(y)) / 2);
    const pairs: [string, string][] = [["la810-syd-scl", "la809-scl-syd"], ["qf27-syd-scl", "qf28-scl-syd"], ["la804-mel-scl", "la805-scl-mel"], ["qf63-syd-jnb", "qf64-jnb-syd"], ["sa281-per-jnb", "qf66-jnb-per"], ["jj8059-jnb-gru", "jj8058-gru-jnb"], ["ba175-lhr-jfk", "ba182-jfk-lhr"], ["jl15-lax-hnd", "jl16-hnd-lax"], ["qf11-syd-lax", "qf12-lax-syd"]];
    const d = pairs.map(([x, y]) => diff(x, y));
    expect(Math.min(...d)).toBeGreaterThan(0.075);
    expect(Math.min(...d)).toBeLessThan(0.085);
    expect(Math.max(...d)).toBeGreaterThan(0.255);
    expect(Math.max(...d)).toBeLessThan(0.275);
    // the two figures quoted in the design note: JFK to LHR 911 km/h against LHR to JFK 747, HND to LAX 998 against LAX to HND 766
    expect(sp("ba182-jfk-lhr")).toBeCloseTo(911, -1);
    expect(sp("ba175-lhr-jfk")).toBeCloseTo(747, -1);
    expect(sp("jl16-hnd-lax")).toBeCloseTo(998, -1);
    expect(sp("jl15-lax-hnd")).toBeCloseTo(766, -1);
  });
});

describe("D45: time not spent at cruise", () => {
  it("0 to 60 minutes, default 0: with 0 the table is exactly the brief's", () => {
    expect(minutesAtCruise(720)).toBe(720);
    expect(minutesAtCruise(720, 0)).toBe(720);
    expect(minutesAtCruise(720, 30)).toBe(690);
    expect(minutesAtCruise(720, 60)).toBe(660);
  });
  it("is clamped, and nothing is left, nothing is applied", () => {
    expect(clampNotCruiseMin(-5)).toBe(0);
    expect(clampNotCruiseMin(90)).toBe(60);
    expect(clampNotCruiseMin(Number.NaN)).toBe(0);
    expect(minutesAtCruise(40, 60)).toBeNull();
  });
  it("30 minutes off moves the globe model's percentage up by about 4 points on a 13-hour route and 7 on a 7-hour one (the design note's sensitivity)", () => {
    const up = (hours: number): number => {
      const v0 = 1000 / hours;
      const v1 = 1000 / (hours - 0.5);
      return ((v1 - v0) / v0) * 100; // percentage points of the same cruise-normalised ratio when c is fixed at v0
    };
    expect(up(13)).toBeCloseTo(4.0, 0);
    expect(up(7)).toBeCloseTo(7.7, 0);
  });
});

describe("the Methods block for Flight paths", () => {
  it("lists the cruise by type with its sources, Mach to km/h as ours, the two modes and the four limits; every source resolves", () => {
    const labels = methods.params.map((p) => p.label);
    expect(labels).toContain("Typical cruise speed of each route's aircraft type (the comparison table)");
    expect(labels).toContain("Mach number to km/h");
    expect(methods.params.find((p) => p.label === "Mach number to km/h")!.basis).toBe("ours");
    expect(methods.maths.formulas.map((f) => f.label).join(" | ")).toMatch(/airline time to speed.*cruise speed to time.*one comparison/);
    const limits = methods.limits.join(" ");
    for (const w of [/gate-to-gate/, /two directions/, /true airspeed/, /aircraft type/]) expect(limits).toMatch(w);
    const ids = [...methods.params.flatMap((p) => p.sources ?? []), ...methods.globe.flatMap((c) => c.sources), ...(methods.disagreements ?? []).flatMap((d) => d.values.map((v) => v.source))];
    for (const id of ids) expect(SOURCE_ENTRIES[id], id).toBeDefined();
  });
  it("the A330 cruise disagreement lists both readings and picks Airbus's", () => {
    const d = methods.disagreements!.find((x) => x.what.includes("A330"))!;
    expect(d.values.map((v) => v.source)).toEqual(["cruise-a330", "cruise-a332-skybrary"]);
    expect(d.chosen).toBe("0.82");
  });
  it("uses neutral wording only", () => {
    const text = JSON.stringify(methods);
    expect(text).not.toMatch(/\b(wrong|impossible|fake|hoax|lying|liars?|debunk\w*|proves?)\b/i);
  });
});
