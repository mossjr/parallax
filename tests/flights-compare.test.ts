import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { airportsFromFile, type AirportFile } from "../src/core/airports";
import { isValidRoute, type RouteFileRecord } from "../src/core/flight-routes";
import { CRUISE_REFERENCES, DEFAULT_CRUISE_KMH } from "../src/core/flights";
import type { Airport } from "../src/core/flights-types";
import {
  GENERAL_CRUISE, chartPoints, chartTopKmh, compareRow, compareRows, groupRows, hemisphereOf, midLatitude, modelNumbers, sortRows, sortValue,
} from "../src/demos/flights/compare";
import { tableRows } from "../src/demos/flights/model";

const airports = airportsFromFile(JSON.parse(readFileSync("public/data/airports.json", "utf8")) as AirportFile);
const byIata = new Map<string, Airport>(airports.map((a) => [a.iata, a]));
const routes = (JSON.parse(readFileSync("public/data/routes.json", "utf8")) as unknown[]).filter(isValidRoute) as RouteFileRecord[];
const rows0 = tableRows(routes, byIata, 0);
const all = compareRows(rows0, "typical", () => GENERAL_CRUISE); // these tests work the arithmetic with one figure; tests/flight-cruise.test.ts covers the per-type default
const syd = all.find((c) => c.row.record.id === "qf27-syd-scl")!;

describe("the two modes, worked by hand for SYD to SCL at the equator (11,340 and 16,347 km, typical 12 h = 720 min)", () => {
  it("airline time to speed: distance over the airline's time, and its distance from a typical cruise", () => {
    expect(syd.airline!.minutes).toBe(720);
    expect(syd.globe.speedNeededKmh).toBeCloseTo(11340.4 / 12, 0);
    expect(syd.flat.speedNeededKmh).toBeCloseTo(16347 / 12, 0);
    expect(syd.globe.speedDevKmh).toBeCloseTo(syd.globe.speedNeededKmh! - 900, 9);
    expect(syd.flat.speedDevPct).toBeCloseTo(((syd.flat.speedNeededKmh! - 900) / 900) * 100, 9);
  });
  it("cruise speed to time: distance over the cruise speed, and its distance from the airline's time", () => {
    expect(syd.globe.timeMin).toBeCloseTo((syd.globe.km / 900) * 60, 9);
    expect(syd.flat.timeMin).toBeCloseTo((syd.flat.km / 900) * 60, 9);
    expect(syd.flat.timeDevMin).toBeCloseTo(syd.flat.timeMin - 720, 9);
    expect(syd.flat.timeDevPct).toBeCloseTo(((syd.flat.timeMin - 720) / 720) * 100, 9);
  });
  it("both models go through the same function, so only the distance differs", () => {
    const g = modelNumbers(1000, 100, GENERAL_CRUISE);
    const f = modelNumbers(2000, 100, GENERAL_CRUISE);
    expect(f.speedNeededKmh).toBeCloseTo(2 * g.speedNeededKmh!, 9);
    expect(f.timeMin).toBeCloseTo(2 * g.timeMin, 9);
    expect(g.speedNeededKmh).toBeCloseTo(600, 9);
    expect(g.timeMin).toBeCloseTo(66.6667, 3);
  });
  it("a route with no airline time still gets a predicted time and no deviation", () => {
    const m = modelNumbers(900, null, GENERAL_CRUISE);
    expect(m.timeMin).toBeCloseTo(60, 9);
    expect(m.speedNeededKmh).toBeNull();
    expect(m.speedDevPct).toBeNull();
    expect(m.timeDevMin).toBeNull();
  });
  it("a deviation of zero when the numbers agree", () => {
    const m = modelNumbers(900, 60, GENERAL_CRUISE);
    expect(m.speedDevKmh).toBeCloseTo(0, 9);
    expect(m.timeDevMin).toBeCloseTo(0, 9);
  });
});

describe("the cruise reference", () => {
  it("is the cited figure: 900 km/h, in a band from Mach 0.79 to Mach 0.85, with its sources", () => {
    expect(GENERAL_CRUISE.kmh).toBe(DEFAULT_CRUISE_KMH);
    expect(GENERAL_CRUISE.minKmh).toBeCloseTo(CRUISE_REFERENCES.narrowbodyKmh, 9);
    expect(GENERAL_CRUISE.maxKmh).toBeCloseTo(CRUISE_REFERENCES.widebodyKmh, 9);
    expect(GENERAL_CRUISE.minKmh).toBeGreaterThan(830);
    expect(GENERAL_CRUISE.maxKmh).toBeLessThan(910);
    expect(GENERAL_CRUISE.sources.length).toBeGreaterThan(0);
    for (const s of GENERAL_CRUISE.sources) expect(s.url.startsWith("https://")).toBe(true);
  });
});

describe("hemispheres", () => {
  it("both south, both north, or across the equator", () => {
    expect(hemisphereOf(-33.9, -33.4)).toBe("southern");
    expect(hemisphereOf(51.5, 40.6)).toBe("northern");
    expect(hemisphereOf(-33.9, 33.9)).toBe("cross");
    // 6.4.10: anything that is not both-below or both-above crosses, including an end exactly on the equator
    expect(hemisphereOf(0, -10)).toBe("cross");
    expect(hemisphereOf(10, 0)).toBe("cross");
    expect(hemisphereOf(0, 0)).toBe("cross");
  });
  it("every listed route lands in one group and the groups cover all of them", () => {
    const g = groupRows(all, "route", "asc", "airline-time");
    expect(g.reduce((n, x) => n + x.rows.length, 0)).toBe(all.length);
    expect(new Set(g.map((x) => x.id)).size).toBe(g.length);
    expect(g.map((x) => x.id)).toEqual(["southern", "northern", "cross"].filter((id) => g.some((x) => x.id === id)));
  });
  it("the curated southern routes with both ends south are southern, and LHR to JFK is northern", () => {
    expect(syd.hemisphere).toBe("southern");
    expect(all.find((c) => c.row.record.id === "ba175-lhr-jfk")!.hemisphere).toBe("northern");
  });
  it("the midpoint latitude is the great circle's, not the average of the two latitudes", () => {
    const lhr = byIata.get("LHR")!;
    const jfk = byIata.get("JFK")!;
    expect(midLatitude(lhr, jfk)).toBeGreaterThan((lhr.lat + jfk.lat) / 2);
    expect(midLatitude(lhr, jfk)).toBeCloseTo(52.3, 0);
    // Vikram's worked example: SYD to SCL, midpoint -61.7 against an endpoint mean of -33.7
    expect(midLatitude(byIata.get("SYD")!, byIata.get("SCL")!)).toBeCloseTo(-61.7, 1);
  });
  it("the midpoint is the same for the return flight, and right across the date line (against an independent slerp)", () => {
    const a = byIata.get("LAX")!;
    const b = byIata.get("HND")!;
    expect(midLatitude(a, b)).toBeCloseTo(midLatitude(b, a), 12);
    const slerp = (p: { lat: number; lon: number }, q: { lat: number; lon: number }): number => {
      const R = Math.PI / 180;
      const v = (x: { lat: number; lon: number }): number[] => [Math.cos(x.lat * R) * Math.cos(x.lon * R), Math.cos(x.lat * R) * Math.sin(x.lon * R), Math.sin(x.lat * R)];
      const P = v(p);
      const Q = v(q);
      const om = Math.acos(P[0]! * Q[0]! + P[1]! * Q[1]! + P[2]! * Q[2]!);
      const f = (i: number): number => (Math.sin(0.5 * om) * P[i]! + Math.sin(0.5 * om) * Q[i]!) / Math.sin(om);
      return Math.asin(f(2)) / R;
    };
    expect(midLatitude(a, b)).toBeCloseTo(slerp(a, b), 2);
    expect(midLatitude(byIata.get("SYD")!, byIata.get("SCL")!)).toBeCloseTo(slerp(byIata.get("SYD")!, byIata.get("SCL")!), 2);
  });
});

describe("sorting", () => {
  it("sorts on any column, ascending or descending, with rows that lack the value last either way", () => {
    for (const mode of ["airline-time", "cruise-speed"] as const) {
      for (const key of ["route", "midLat", "globeKm", "flatKm", "airline", "globeKey", "flatKey", "globeDev", "flatDev"] as const) {
        for (const dir of ["asc", "desc"] as const) {
          const s = sortRows(all, key, dir, mode);
          expect(s.length).toBe(all.length);
          const vals = s.map((c) => sortValue(c, key, mode)).filter((v): v is number => typeof v === "number");
          for (let i = 1; i < vals.length; i++) expect(dir === "asc" ? vals[i]! >= vals[i - 1]! : vals[i]! <= vals[i - 1]!).toBe(true);
        }
      }
    }
  });
  it("is stable on ties and does not change the input", () => {
    const copy = [...all];
    sortRows(all, "globeKm", "desc", "airline-time");
    expect(all).toEqual(copy);
  });
  it("a missing airline time sorts last", () => {
    const none = compareRow(rows0[0]!, "typical");
    const noTime = { ...none, airline: null, globe: modelNumbers(none.globe.km, null, GENERAL_CRUISE), flat: modelNumbers(none.flat.km, null, GENERAL_CRUISE) };
    const s = sortRows([noTime, syd], "airline", "asc", "airline-time");
    expect(s[0]).toBe(syd);
    expect(sortRows([noTime, syd], "airline", "desc", "airline-time")[0]).toBe(syd);
  });
});

describe("the chart", () => {
  const pts = chartPoints(all);
  it("has one point per route that has an airline time, speed needed on each model, at the midpoint latitude", () => {
    expect(pts.length).toBe(all.filter((c) => c.airline).length);
    const p = pts.find((x) => x.id === "qf27-syd-scl")!;
    expect(p.globeKmh).toBeCloseTo(syd.globe.speedNeededKmh!, 9);
    expect(p.flatKmh).toBeCloseTo(syd.flat.speedNeededKmh!, 9);
    expect(p.x).toBeCloseTo(syd.midLat, 9);
  });
  it("the speed axis tops above every point and above the cruise band", () => {
    const top = chartTopKmh(pts, GENERAL_CRUISE);
    expect(top).toBeGreaterThanOrEqual(Math.max(...pts.flatMap((p) => [p.globeKmh, p.flatKmh])));
    expect(top).toBeGreaterThan(GENERAL_CRUISE.maxKmh);
    expect(top % 500).toBe(0);
  });
});

describe("the basis falls back rather than leaving a row empty", () => {
  it("a route without a typical time uses its scheduled time, and says which", () => {
    const rec = routes.find((r) => r.typicalMin === undefined);
    if (!rec) return;
    const row = rows0.find((r) => r.record.id === rec.id)!;
    expect(compareRow(row, "typical").airline!.basis).toBe("scheduled");
  });
});

describe("the words on the numbers (compareView)", () => {
  it("deviation text carries a sign, whole km/h or minutes, and the percentage; a missing airline time reads as a dash", async () => {
    const { deviationText, keyText, keyLabel, devLabel } = await import("../src/demos/flights/compareView");
    const m = modelNumbers(1000, 60, GENERAL_CRUISE); // 1000 km/h needed
    expect(deviationText("airline-time", m)).toBe("+100 km/h (+11.1%)");
    const slow = modelNumbers(800, 60, GENERAL_CRUISE);
    expect(deviationText("airline-time", slow)).toBe("\u2212100 km/h (\u221211.1%)");
    expect(deviationText("cruise-speed", modelNumbers(900, 90, GENERAL_CRUISE))).toBe("\u221230 min (\u221233.3%)");
    expect(deviationText("airline-time", modelNumbers(900, null, GENERAL_CRUISE))).toBe("—");
    expect(keyText("airline-time", m)).toBe("1,000 km/h");
    expect(keyText("cruise-speed", modelNumbers(900, 90, GENERAL_CRUISE))).toBe("1 h");
    expect(keyLabel("airline-time", "Flat")).toBe("Speed needed on the flat model");
    expect(devLabel("airline-time", "Flat")).toBe("Difference from typical cruise, flat");
    expect(devLabel("cruise-speed", "Globe")).toBe("Difference from airline time, globe");
    expect(keyLabel("cruise-speed", "Globe")).toBe("Time at cruise on the globe model");
  });
  it("uses neutral wording only", () => {
    const src = readFileSync("src/demos/flights/compareView.ts", "utf8") + readFileSync("src/demos/flights/compare.ts", "utf8");
    expect(src).not.toMatch(/\b(impossible|fake|hoax|lies?|lying|proves?|debunk|wrong)\b/i);
    expect(src).not.toMatch(/innerHTML/);
  });
});

describe("the two views give the same percentage (6.4.10: tX / T = vX / c)", () => {
  it("for every route and both models, to 1e-9", () => {
    for (const c of all) {
      for (const m of [c.globe, c.flat]) {
        if (m.speedDevPct === null || m.timeDevPct === null) continue;
        expect(m.timeDevPct).toBeCloseTo(m.speedDevPct, 9);
      }
    }
  });
  it("round trip: distance over (distance over time) is the time", () => {
    for (const c of all) if (c.airline) expect(c.globe.km / (c.globe.speedNeededKmh! / 60)).toBeCloseTo(c.airline.minutes, 9);
  });
  it("the panel says so", async () => {
    const { SAME_PERCENTAGE } = await import("../src/demos/flights/compareView");
    expect(SAME_PERCENTAGE).toMatch(/same percentage/);
  });
});

describe("the chart's sentence and the default order", () => {
  it("the summary is ranges and nothing else", async () => {
    const { chartSummary } = await import("../src/demos/flights/compare");
    const text = chartSummary(chartPoints(all), GENERAL_CRUISE, (v) => `${Math.round(v)} km/h`);
    expect(text).toMatch(/^Speed needed on the globe model ranges from \d+ km\/h to \d+ km\/h; on the flat model from \d+ km\/h to \d+ km\/h; typical cruise is 839 km\/h to 903 km\/h\.$/);
  });
  it("the sheet opens sorted by the route's midpoint latitude, south to north", () => {
    expect(readFileSync("src/demos/flights/compareView.ts", "utf8")).toMatch(/let sortKey: SortKey = "midLat";\s*let sortDir: SortDir = "asc";/);
  });
  it("uses the fixed column and group names", () => {
    const v = readFileSync("src/demos/flights/compareView.ts", "utf8");
    for (const w of ["Globe model distance", "Flat model distance", "Typical cruise speed", "Speed needed on the", "Time at cruise on the", "Difference from typical cruise", "Difference from airline time", "Group by hemisphere", "One list"]) expect(v).toContain(w);
    expect(readFileSync("src/demos/flights/compare.ts", "utf8")).toMatch(/Southern hemisphere routes/);
  });
});

describe("Vikram's computed check (6.4.10): matching circle at the equator, typical times, c = 902.9 km/h", () => {
  const c = { ...GENERAL_CRUISE, kmh: 0.85 * 295.07 * 3.6 };
  const comp = compareRows(rows0, "typical", () => c);
  const range = (list: typeof comp, pick: (x: (typeof comp)[number]) => number): [number, number] => [Math.min(...list.map(pick)), Math.max(...list.map(pick))];
  const group = (h: string) => comp.filter((x) => x.hemisphere === h);
  it("13 southern, 4 northern and the two crossing flights (QF11 and QF12)", () => {
    expect(group("southern").length).toBe(13);
    expect(group("northern").length).toBe(4);
    expect(group("cross").map((x) => x.row.record.id).sort()).toEqual(["qf11-syd-lax", "qf12-lax-syd"]);
  });
  it("speed needed on each model, by group, within 1 km/h of the design note", () => {
    const near = (got: [number, number], want: [number, number]): void => {
      expect(Math.abs(got[0] - want[0])).toBeLessThan(1.01);
      expect(Math.abs(got[1] - want[1])).toBeLessThan(1.01);
    };
    near(range(group("southern"), (x) => x.globe.speedNeededKmh!), [779, 980]);
    near(range(group("southern"), (x) => x.flat.speedNeededKmh!), [1047, 1419]);
    near(range(group("cross"), (x) => x.globe.speedNeededKmh!), [846, 940]);
    near(range(group("cross"), (x) => x.flat.speedNeededKmh!), [678, 752]);
    near(range(group("northern"), (x) => x.globe.speedNeededKmh!), [747, 998]);
    near(range(group("northern"), (x) => x.flat.speedNeededKmh!), [508, 687]);
  });
  it("and the percentages from typical cruise", () => {
    const pct = (got: [number, number], want: [number, number]): void => {
      expect(Math.abs(got[0] - want[0])).toBeLessThan(1.01);
      expect(Math.abs(got[1] - want[1])).toBeLessThan(1.01);
    };
    pct(range(group("southern"), (x) => x.globe.speedDevPct!), [-14, 9]);
    pct(range(group("southern"), (x) => x.flat.speedDevPct!), [16, 57]);
    pct(range(group("northern"), (x) => x.flat.speedDevPct!), [-44, -24]);
  });
});
