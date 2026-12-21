// Flight paths on each flat map (ARCHITECTURE 6.11, R1): the lines to draw and the numbers to print. The figures are Karan's (flat-model-flights.ts); this pins how the module uses them:
// the monopole and the plane keep the module's own numbers, the rectangle's seam cuts the line, the bi-polar map says nothing between its discs.
import { describe, expect, it } from "vitest";
import { flatMapDistanceKm } from "../src/core/flat-model-paths";
import { FLAT_MODELS } from "../src/core/flat-models";
import { haversineKm } from "../src/core/flights";
import { compareRows, modelNumbers, sortValue, chartPoints, GENERAL_CRUISE } from "../src/demos/flights/compare";
import { DOESNT_SAY, brokenLine, flightOnMap, kmOrSay, mapLines, pointAlong, usesDiscGeometry } from "../src/demos/flights/maps";
import { compare, planePlace, tableRows } from "../src/demos/flights/model";
import type { Airport } from "../src/core/flights-types";
import type { RouteFileRecord } from "../src/core/flight-routes";

const SYD = { lat: -33.946, lon: 151.177 };
const SCL = { lat: -33.393, lon: -70.786 };
const LAX = { lat: 33.942, lon: -118.408 };
const MEL = { lat: -37.673, lon: 144.843 };
const ap = (iata: string, p: { lat: number; lon: number }): Airport => ({ iata, name: iata, city: iata, country: "", lat: p.lat, lon: p.lon }) as unknown as Airport;
const sel = (a: Airport, b: Airport) => ({ from: a, to: b });
const SCALE = (id: "bipolar" | "periodic", lat = 0): number => FLAT_MODELS[id].scaleOf(lat);

describe("Flights on each flat map: what is the monopole's and what is not", () => {
  it("the monopole and the infinite plane share one geometry: the module's own numbers stand (no map flight)", () => {
    expect(usesDiscGeometry("monopole")).toBe(true);
    expect(usesDiscGeometry("plane")).toBe(true);
    expect(usesDiscGeometry("bipolar")).toBe(false);
    expect(usesDiscGeometry("periodic")).toBe(false);
    expect(flightOnMap("monopole", SYD, SCL, 0, 2 / Math.PI)).toBeNull();
    expect(flightOnMap("plane", SYD, SCL, 0, 2 / Math.PI)).toBeNull();
    expect(mapLines("plane", SYD, SCL, 2 / Math.PI)).toBeNull();
    const a = compare(sel(ap("SYD", SYD), ap("SCL", SCL)), 0, 900, "typical", "monopole");
    const b = compare(sel(ap("SYD", SYD), ap("SCL", SCL)), 0, 900, "typical", "plane");
    expect(a.mapFlight).toBeNull();
    expect(a.flatKm).toBeGreaterThan(16000); // Sydney to Santiago on the disc at the equator scale: the live figure is about 16,347 km
    expect(a.flatKm).toBeLessThan(16700);
    expect(b.flatKm).toBe(a.flatKm);
    expect(a.model).toBe("monopole");
  });

  it("the rectangle: the shortest line from Sydney to Santiago crosses the east-west seam; one cut, the line's length is the map's own", () => {
    const s = SCALE("periodic");
    const f = flightOnMap("periodic", SYD, SCL, 0, s)!;
    expect(f.said).toBe(true);
    expect(f.flat!.breaks.size).toBe(1);
    expect(f.flatKm!).toBeCloseTo(flatMapDistanceKm("periodic", SYD, SCL, s)!, 6);
    // both ends of the cut are on the map's edges, on the same parallel
    const i = [...f.flat!.breaks][0]!;
    const e0 = f.flat!.plane[i]!;
    const e1 = f.flat!.plane[i + 1]!;
    expect(Math.abs(e0.x)).toBeCloseTo(Math.PI * s, 9);
    expect(e1.x).toBeCloseTo(-e0.x, 9);
    expect(e1.z).toBeCloseTo(e0.z, 9);
    // the line starts at Sydney and ends at Santiago
    expect(f.flat!.points[0]!.lat).toBeCloseTo(SYD.lat, 6);
    expect(f.flat!.points[f.flat!.points.length - 1]!.lon).toBeCloseTo(SCL.lon, 6);
    // the four figures are read in the shape the card uses
    expect(f.measures!.flatOnDiscKm).toBeCloseTo(f.flatKm!, 6);
    expect(f.measures!.globeOnGlobeKm).toBeCloseTo(haversineKm(SYD, SCL), 6);
    // a line that stays inside the rectangle has no cut
    expect(flightOnMap("periodic", SYD, MEL, 0, s)!.flat!.breaks.size).toBe(0);
  });

  it("bi-polar: two places on one disc have a line; one on each does not: nothing measured, no number, the great circle cut where it passes between the discs", () => {
    const s = SCALE("bipolar");
    const same = flightOnMap("bipolar", SYD, SCL, 0, s)!;
    expect(same.said).toBe(true);
    expect(same.flatKm!).toBeGreaterThan(0);
    expect(same.flat!.breaks.size).toBe(0);
    const cross = flightOnMap("bipolar", LAX, SYD, 0, s)!;
    expect(cross.said).toBe(false);
    expect(cross.flatKm).toBeNull();
    expect(cross.measures).toBeNull();
    expect(cross.flat).toBeNull();
    expect(cross.globe).not.toBeNull(); // the great circle is still drawn (on each disc), in pieces
    expect(cross.globe!.breaks.size).toBeGreaterThan(0);
  });

  it("compare(): on a map that says nothing the flat figures are NaN and null (never the monopole's number), and the 'equal at latitude' row is dropped", () => {
    const c = compare(sel(ap("LAX", LAX), ap("SYD", SYD)), 0, 900, "scheduled", "bipolar");
    expect(Number.isNaN(c.flatKm)).toBe(true);
    expect(c.measures).toBeNull();
    expect(c.needFlatKmh).toBeNull();
    expect(c.equalAtLat).toBeNull();
    expect(c.globeKm).toBeCloseTo(haversineKm(LAX, SYD), 6);
    expect(Number.isNaN(c.rc.cruise.flatHours)).toBe(true);
    const ok = compare(sel(ap("SYD", SYD), ap("MEL", MEL)), 0, 900, "scheduled", "periodic");
    expect(Number.isFinite(ok.flatKm)).toBe(true);
    expect(ok.measures).not.toBeNull();
    expect(ok.needFlatKmh).toBeNull(); // no airline time without a record
  });

  it("the table: NaN where the map does not say, the map's own figure elsewhere; sorting and the chart leave the NaN rows out", () => {
    const rec = (id: string, from: string, to: string): RouteFileRecord => ({ id, from, to, flightNumber: id, airline: "x", blockMin: 600, typicalMin: 590 }) as unknown as RouteFileRecord;
    const byIata = new Map<string, Airport>([
      ["LAX", ap("LAX", LAX)],
      ["SYD", ap("SYD", SYD)],
      ["SCL", ap("SCL", SCL)],
    ]);
    const rows = tableRows([rec("a", "LAX", "SYD"), rec("b", "SYD", "SCL")], byIata, 0, "bipolar", SCALE("bipolar"));
    expect(Number.isNaN(rows[0]!.flatKm)).toBe(true);
    expect(rows[1]!.flatKm).toBeGreaterThan(0);
    const mono = tableRows([rec("a", "LAX", "SYD")], byIata, 0, "monopole");
    expect(Number.isFinite(mono[0]!.flatKm)).toBe(true);
    const cs = compareRows(rows, "typical", () => GENERAL_CRUISE);
    expect(cs[0]!.flat.speedNeededKmh).toBeNull();
    expect(sortValue(cs[0]!, "flatKm", "airline-time")).toBeNull();
    expect(chartPoints(cs).map((p) => p.id)).toEqual(["b"]);
    expect(modelNumbers(NaN, 600, GENERAL_CRUISE).speedNeededKmh).toBeNull();
    expect(kmOrSay(NaN, (v) => `${v} km`)).toBe(DOESNT_SAY);
    expect(kmOrSay(5, (v) => `${v} km`)).toBe("5 km");
  });

  it("the aircraft walks the map's own line: the flat aircraft starts at A, ends at B, and never jumps across the seam", () => {
    const s = SCALE("periodic");
    const c = compare(sel(ap("SYD", SYD), ap("SCL", SCL)), 0, 900, "typical", "periodic", s);
    const mf = c.mapFlight!;
    const at = (u: number) => planePlace("flat", u, SYD, SCL, s, undefined as never, mf);
    expect(at(0).lon).toBeCloseTo(SYD.lon, 5);
    expect(at(1).lon).toBeCloseTo(SCL.lon, 5);
    // successive points are close together on the plane (no jump), even where the line crosses the seam
    const map = FLAT_MODELS.periodic;
    let prev = map.toPlane(at(0).lat, at(0).lon, s);
    let widest = 0;
    for (let i = 1; i <= 200; i++) {
      const p = map.toPlane(at(i / 200).lat, at(i / 200).lon, s);
      const d = Math.abs(p.x - prev.x);
      if (d < Math.PI * s) widest = Math.max(widest, d); // a hop across the whole width is the seam itself (the same meridian), not a jump of the aircraft
      prev = p;
    }
    expect(widest).toBeLessThan(0.1);
    // the globe aircraft's great circle is not the map's business
    expect(planePlace("globe", 0, SYD, SCL, s, undefined as never, mf).lat).toBeCloseTo(SYD.lat, 6);
  });

  it("brokenLine and pointAlong: a cut is not a length, and standing on it is the far side", () => {
    const P = (x: number) => ({ x, z: 0, sheet: 0 as const });
    const path = { segments: [[P(0), P(1)], [P(-1), P(0)]], km: 0, wraps: 1 };
    const back = (p: { x: number; z: number }) => ({ lat: 0, lon: p.x * 10 });
    const line = brokenLine(path, (p) => back(p));
    expect([...line.breaks]).toEqual([1]);
    expect(line.points.length).toBe(4);
    // total drawn length 2 (1 + 1): the cut between x = 1 and x = -1 is not counted
    expect(pointAlong(line, 0, back).lon).toBeCloseTo(0, 9);
    expect(pointAlong(line, 0.25, back).lon).toBeCloseTo(5, 9);
    expect(pointAlong(line, 0.75, back).lon).toBeCloseTo(-5, 9);
    expect(pointAlong(line, 1, back).lon).toBeCloseTo(0, 9);
  });
});
