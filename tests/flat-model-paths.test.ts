// Distances, lines and traced paths on each flat map, and Flights' 2x2 on every map (src/core/flat-model-paths.ts, flat-model-flights.ts).
//  - the monopole and the plane give flights.flatDistanceKm and flight-traced.routeMeasures' numbers (the existing goldens);
//  - the rectangle is checked against an independent brute force (the nearest of the east-west copies) at the antimeridian, the equator, 45 degrees, at ties and on all 9 routes;
//  - the bi-polar discs against the monopole's own maths (mirrored about the equator), with null across the equator.
import { describe, expect, it } from "vitest";
import type { LatLon } from "../src/contracts/core";
import { matchScale } from "../src/core/disc-scale";
import { flatMapDistanceKm, flatMapPath, flatMapTrace } from "../src/core/flat-model-paths";
import { routeMeasuresAt, routeMeasuresFor } from "../src/core/flat-model-flights";
import { FLAT_MODELS, flatModelById, type MapPath, type Plane } from "../src/core/flat-models";
import { routeMeasures } from "../src/core/flight-traced";
import { flatDistanceKm, haversineKm } from "../src/core/flights";
import { EARTH_RADIUS_KM, greatCircle } from "../src/core/geo";

const R = EARTH_RADIUS_KM;
const D2R = Math.PI / 180;
const PLACES: Record<string, LatLon> = {
  SYD: { lat: -33.9399, lon: 151.1753 }, SCL: { lat: -33.393, lon: -70.786 }, LHR: { lat: 51.47, lon: -0.4543 }, JFK: { lat: 40.6413, lon: -73.7781 }, LAX: { lat: 33.9425, lon: -118.4081 },
  HND: { lat: 35.5494, lon: 139.7798 }, AKL: { lat: -37.0082, lon: 174.785 }, JNB: { lat: -26.1337, lon: 28.246 }, GRU: { lat: -23.4356, lon: -46.4731 }, PER: { lat: -31.9403, lon: 115.9669 }, MEL: { lat: -37.669, lon: 144.841 },
};
const ROUTES: [string, string][] = [["SYD", "SCL"], ["MEL", "SCL"], ["AKL", "SCL"], ["SYD", "JNB"], ["PER", "JNB"], ["JNB", "GRU"], ["LHR", "JFK"], ["LAX", "HND"], ["SYD", "LAX"]];
const SCALES = [matchScale(90), matchScale(45), matchScale(0), matchScale(-45)];
const P = (k: string): LatLon => PLACES[k]!;

/* ------------------------------------------------------------------ independent oracle for the rectangle */
const ind = {
  xKm(lon: number, s: number): number {
    let l = ((lon + 180) % 360 + 360) % 360 - 180;
    if (l === -180) l = 180;
    return R * s * l * D2R;
  },
  zKm: (lat: number): number => R * (90 - lat) * D2R,
  widthKm: (s: number): number => 2 * Math.PI * R * s,
  /** The shortest straight line to any of the copies of b in the strip's east-west repetition; `copy` is how many widths b was shifted by. */
  shortest(a: LatLon, b: LatLon, s: number): { km: number; copy: number } {
    const W = ind.widthKm(s);
    let best = { km: Infinity, copy: 0 };
    for (const copy of [-2, -1, 0, 1, 2]) {
      const d = Math.hypot(ind.xKm(b.lon, s) + copy * W - ind.xKm(a.lon, s), ind.zKm(b.lat) - ind.zKm(a.lat));
      if (d < best.km - 1e-9) best = { km: d, copy };
    }
    return best;
  },
};
const segKm = (p: MapPath): number => {
  let sum = 0;
  for (const seg of p.segments) for (let i = 1; i < seg.length; i++) sum += Math.hypot(seg[i]!.x - seg[i - 1]!.x, seg[i]!.z - seg[i - 1]!.z);
  return sum * R;
};

describe("the monopole and the infinite plane draw the disc's own straight lines", () => {
  for (const id of ["monopole", "plane"] as const) {
    it(`${id}: distances are flatDistanceKm; the path is one straight segment of n + 1 samples from the first place to the second; trace is the polyline of the points`, () => {
      for (const k of SCALES) {
        for (const [x, y] of ROUTES) {
          expect(flatMapDistanceKm(id, P(x), P(y), k)!, `${x}${y}`).toBeCloseTo(flatDistanceKm(P(x), P(y), k), 9);
          const p = flatMapPath(id, P(x), P(y), k, 40)!;
          expect(p.wraps).toBe(0);
          expect(p.segments).toHaveLength(1);
          expect(p.segments[0]).toHaveLength(41);
          expect(p.segments[0]![0]).toEqual(flatModelById(id).toPlane(P(x).lat, P(x).lon, k));
          expect(p.segments[0]![40]).toEqual(flatModelById(id).toPlane(P(y).lat, P(y).lon, k));
          expect(p.km).toBeCloseTo(segKm(p), 9);
        }
      }
      const t = flatMapTrace(id, [{ lat: 10, lon: 10 }, { lat: 20, lon: 40 }, { lat: 30, lon: 60 }], 1);
      expect(t.segments).toHaveLength(1);
      expect(t.wraps).toBe(0);
    });
  }
  it("the monopole's Flights figures are flight-traced.routeMeasures' on every route and scale, and the plane's are the monopole's", () => {
    for (const [x, y] of ROUTES) {
      for (const phi of [90, 45, 0, -45]) {
        const old = routeMeasures(P(x), P(y), phi);
        const now = routeMeasuresAt("monopole", P(x), P(y), matchScale(phi));
        expect(now.flatOnMapKm, `${x}${y}${phi}`).toBeCloseTo(old.flatOnDiscKm, 9);
        expect(now.globeOnGlobeKm).toBeCloseTo(old.globeOnGlobeKm, 9);
        expect(Math.abs(now.flatOnGlobeKm! / old.flatOnGlobeKm - 1), `${x}${y}${phi} flat on globe`).toBeLessThan(2e-4);
        expect(Math.abs(now.globeOnMapKm! / old.globeOnDiscKm - 1), `${x}${y}${phi} globe on disc`).toBeLessThan(2e-4);
        const pl = routeMeasuresAt("plane", P(x), P(y), matchScale(phi));
        expect([pl.flatOnMapKm, pl.globeOnMapKm, pl.flatOnGlobeKm]).toEqual([now.flatOnMapKm, now.globeOnMapKm, now.flatOnGlobeKm]);
      }
    }
  });
});

describe("the periodic map (an independent brute force over the east-west copies)", () => {
  const model = flatModelById("periodic");
  const SC = [1, Math.SQRT1_2, Math.cos(75 * D2R)];
  it("distances: the shortest of the east-west copies, on all 9 routes and 3 scales, plus the antimeridian, the equator and 45 degrees", () => {
    for (const s of SC) {
      for (const [x, y] of ROUTES) expect(flatMapDistanceKm("periodic", P(x), P(y), s)!, `${x}${y} s=${s}`).toBeCloseTo(ind.shortest(P(x), P(y), s).km, 6);
      expect(flatMapDistanceKm("periodic", { lat: 0, lon: 179 }, { lat: 0, lon: -179 }, s)).toBeCloseTo(R * s * 2 * D2R, 6); // 2 degrees across the seam, not 358
      expect(flatMapDistanceKm("periodic", { lat: 0, lon: 0 }, { lat: 0, lon: 90 }, s)).toBeCloseTo((R * s * Math.PI) / 2, 6);
      expect(flatMapDistanceKm("periodic", { lat: 45, lon: 0 }, { lat: 45, lon: 90 }, s)).toBeCloseTo((R * s * Math.PI) / 2, 6); // the rectangle does not shrink with latitude
      expect(flatMapDistanceKm("periodic", { lat: -20, lon: 40 }, { lat: 50, lon: 40 }, s)).toBeCloseTo(R * 70 * D2R, 6); // north-south is true
      expect(flatMapDistanceKm("periodic", P("SYD"), P("SCL"), s)).toBeCloseTo(flatMapDistanceKm("periodic", P("SCL"), P("SYD"), s)!, 9);
      expect(flatMapDistanceKm("periodic", P("SYD"), P("SYD"), s)).toBe(0);
      expect(flatMapDistanceKm("periodic", { lat: 10, lon: 0 }, { lat: 10, lon: 1 }, s)).toBeCloseTo(R * s * D2R, 9);
    }
    // at s = cos(phi0) a degree of longitude on every parallel is R cos(phi0) degrees: equal to the globe's arc on the match latitude itself
    const s45 = Math.cos(45 * D2R);
    expect(flatMapDistanceKm("periodic", { lat: 45, lon: 0 }, { lat: 45, lon: 1 }, s45)).toBeCloseTo(R * Math.cos(45 * D2R) * D2R, 9);
  });
  it("a line that crosses the seam is two segments with wraps = 1, each end on the edge at the same height, and its two lengths add up to the distance", () => {
    for (const s of SC) {
      for (const [a, b] of [[{ lat: 10, lon: 170 }, { lat: 30, lon: -170 }], [{ lat: -33.9, lon: 151.2 }, { lat: -33.4, lon: -70.8 }], [{ lat: 0, lon: -175 }, { lat: 0, lon: 170 }]] as [LatLon, LatLon][]) {
        const p = flatMapPath("periodic", a, b, s)!;
        const d = ind.shortest(a, b, s);
        expect(p.km).toBeCloseTo(d.km, 6);
        if (d.copy === 0) { expect(p.wraps).toBe(0); expect(p.segments).toHaveLength(1); continue; }
        expect(p.wraps).toBe(1);
        expect(p.segments).toHaveLength(2);
        const [s1, s2] = p.segments as [Plane[], Plane[]];
        const edge = Math.PI * s;
        const eastbound = d.copy > 0; // b's nearest copy is east of the strip when b is shifted by +W
        expect(Math.abs(s1[s1.length - 1]!.x)).toBeCloseTo(edge, 12);
        expect(Math.abs(s2[0]!.x)).toBeCloseTo(edge, 12);
        expect(s1[s1.length - 1]!.x).toBeCloseTo(-s2[0]!.x, 12);
        expect(s1[s1.length - 1]!.z).toBeCloseTo(s2[0]!.z, 12);
        expect(eastbound ? s1[s1.length - 1]!.x : -s1[s1.length - 1]!.x).toBeGreaterThan(0);
        expect(segKm(p)).toBeCloseTo(d.km, 6); // the two parts add up; the join is not a length
        expect(s1[0]).toEqual(model.toPlane(a.lat, a.lon, s));
        expect(s2[s2.length - 1]).toEqual(model.toPlane(b.lat, b.lon, s));
        for (const pt of [...s1, ...s2]) expect(Math.abs(pt.x)).toBeLessThanOrEqual(edge + 1e-12);
        // every point of the line is on the map, and maps back to a place
        for (const pt of [...s1, ...s2]) expect(model.fromPlane(pt, s), `${s} ${pt.x}`).not.toBeNull();
      }
    }
  });
  it("a line that does not cross the seam is one straight segment with both ends and n + 1 samples", () => {
    const p = flatMapPath("periodic", { lat: 10, lon: -40 }, { lat: -20, lon: 60 }, 0.8, 50)!;
    expect(p.wraps).toBe(0);
    expect(p.segments).toHaveLength(1);
    expect(p.segments[0]).toHaveLength(51);
    expect(p.segments[0]![0]).toEqual(model.toPlane(10, -40, 0.8));
    expect(p.segments[0]![50]).toEqual(model.toPlane(-20, 60, 0.8));
    expect(segKm(p)).toBeCloseTo(p.km, 9);
  });
  it("two places exactly 180 degrees apart: either way is the same length, and the line does not wrap", () => {
    const p = flatMapPath("periodic", { lat: 0, lon: -90 }, { lat: 0, lon: 90 }, 1)!;
    expect(p.wraps).toBe(0);
    expect(p.km).toBeCloseTo(R * Math.PI, 6);
  });
  it("a place on the seam itself (longitude 180 or -180) to a place just across it: a short line, not the way round", () => {
    for (const [a, b] of [[{ lat: 5, lon: 180 }, { lat: 5, lon: -170 }], [{ lat: 5, lon: -180 }, { lat: 5, lon: 170 }], [{ lat: 5, lon: 180 }, { lat: 5, lon: 170 }]] as [LatLon, LatLon][]) {
      const p = flatMapPath("periodic", a, b, 1)!;
      expect(p.km, `${a.lon} to ${b.lon}`).toBeCloseTo(R * 10 * D2R, 6);
      expect(segKm(p), `${a.lon} to ${b.lon}`).toBeCloseTo(R * 10 * D2R, 6);
    }
  });
  it("trace: a great circle across the seam is cut there; km is the length of the pieces; one that does not cross is one piece", () => {
    const s = 1;
    const a = P("SYD"), b = P("SCL");
    const pts: LatLon[] = [];
    for (let i = 0; i <= 400; i++) pts.push(i === 400 ? b : greatCircle(a, b, i / 400));
    const t = flatMapTrace("periodic", pts, s);
    expect(t.wraps).toBeGreaterThanOrEqual(1);
    expect(t.segments).toHaveLength(t.wraps + 1);
    for (const seg of t.segments) for (const pt of seg) expect(Math.abs(pt.x)).toBeLessThanOrEqual(Math.PI * s + 1e-12);
    let sum = 0; // independent: the great circle's steps with the longitude step taken the short way (through the seam, not across the map)
    for (let i = 1; i < pts.length; i++) {
      const dl = ((pts[i]!.lon - pts[i - 1]!.lon + 540) % 360) - 180;
      sum += Math.hypot(s * dl * D2R, (pts[i]!.lat - pts[i - 1]!.lat) * D2R);
    }
    expect(t.km).toBeCloseTo(sum * R, 6);
    const flat = flatMapTrace("periodic", [{ lat: 10, lon: 10 }, { lat: 20, lon: 40 }, { lat: 30, lon: 60 }], 1);
    expect(flat.wraps).toBe(0);
    expect(flat.segments).toHaveLength(1);
  });
});

describe("the bi-polar discs: the monopole's maths within a hemisphere, null across the equator", () => {
  it("within the northern disc the monopole's distance, within the southern disc the same numbers mirrored about the equator, and null across the equator (also for the path)", () => {
    for (const k of SCALES) {
      expect(flatMapDistanceKm("bipolar", P("LHR"), P("JFK"), k)!).toBeCloseTo(flatDistanceKm(P("LHR"), P("JFK"), k), 9);
      expect(flatMapDistanceKm("bipolar", P("LAX"), P("HND"), k)!).toBeCloseTo(flatDistanceKm(P("LAX"), P("HND"), k), 9);
      const mirror = (q: LatLon): LatLon => ({ lat: -q.lat, lon: q.lon });
      expect(flatMapDistanceKm("bipolar", P("SYD"), P("SCL"), k)!).toBeCloseTo(flatDistanceKm(mirror(P("SYD")), mirror(P("SCL")), k), 9);
      // independent: on the south disc, the straight line between the two plane points
      const m = flatModelById("bipolar");
      const a = m.toPlane(P("SYD").lat, P("SYD").lon, k), b = m.toPlane(P("SCL").lat, P("SCL").lon, k);
      expect(flatMapDistanceKm("bipolar", P("SYD"), P("SCL"), k)!).toBeCloseTo(Math.hypot(b.x - a.x, b.z - a.z) * R, 6);
      expect(a.sheet).toBe(1);
      for (const [x, y] of [["SYD", "LAX"], ["SYD", "HND"], ["JNB", "LHR"], ["GRU", "JFK"]] as [string, string][]) {
        expect(flatMapDistanceKm("bipolar", P(x), P(y), k), `${x}${y}`).toBeNull();
        expect(flatMapPath("bipolar", P(x), P(y), k)).toBeNull();
      }
    }
  });
  it("a place exactly on the equator belongs to the northern disc: a line from it to a southern place is across the equator (null); to a northern place it is the monopole's", () => {
    const k = SCALES[2]!;
    expect(flatMapDistanceKm("bipolar", { lat: 0, lon: 10 }, { lat: -5, lon: 10 }, k)).toBeNull();
    expect(flatMapDistanceKm("bipolar", { lat: 0, lon: 10 }, { lat: 5, lon: 10 }, k)!).toBeCloseTo(flatDistanceKm({ lat: 0, lon: 10 }, { lat: 5, lon: 10 }, k), 9);
  });
  it("trace: a route that crosses the equator is cut into one piece per disc, with a note; km is the sum of the pieces", () => {
    const pts: LatLon[] = [];
    for (let i = 0; i <= 200; i++) pts.push(greatCircle(P("SYD"), P("LAX"), i / 200));
    const t = flatMapTrace("bipolar", pts, 1);
    expect(t.segments.length).toBeGreaterThanOrEqual(2);
    expect(new Set(t.segments.map((s) => s[0]!.sheet))).toEqual(new Set([0, 1]));
    expect(t.note).toMatch(/between the two discs/);
    expect(t.km).toBeCloseTo(segKm(t), 9);
    expect(flatMapTrace("bipolar", pts.slice(0, 10), 1).note).toBeUndefined(); // the first part stays in one disc
  });
});

describe("Flights on each map: the 2x2, with null where the model doesn't say", () => {
  it("every figure is present on the monopole, plane and periodic maps for all 9 routes; the straight line is the shortest (traced >= the route's own on each side)", () => {
    for (const id of ["monopole", "plane", "periodic"] as const) {
      for (const s of SCALES) {
        for (const [x, y] of ROUTES) {
          const r = routeMeasuresAt(id, P(x), P(y), s);
          const at = `${id} ${x}${y} s=${s.toFixed(3)}`;
          expect(r.flatOnMapKm, at).not.toBeNull();
          expect(r.globeOnMapKm!, at).toBeGreaterThanOrEqual(r.flatOnMapKm! * (1 - 1e-4)); // the great circle drawn on the map is no shorter than the straight line
          expect(r.flatOnGlobeKm!, at).toBeGreaterThanOrEqual(r.globeOnGlobeKm * (1 - 1e-4)); // the map's straight line drawn on the globe is no shorter than the great circle
          expect(r.relChange, at).toBeLessThan(2e-4);
        }
      }
    }
  });
  it("the periodic map: the flat line, the great circle on the map and the line back on the globe agree with an independent calculation (SYD-SCL goes east through the seam)", () => {
    for (const s of [1, Math.SQRT1_2]) {
      const a = P("SYD"), b = P("SCL");
      const r = routeMeasuresAt("periodic", a, b, s);
      const want = ind.shortest(a, b, s);
      expect(r.flatOnMapKm).toBeCloseTo(want.km, 6);
      expect(want.copy).not.toBe(0); // SYD (151 E) to SCL (71 W) is 138 degrees east through the seam, shorter than 222 west
      expect(r.flatWraps).toBe(1);
      expect(r.globeWraps).toBeGreaterThanOrEqual(1);
      const dLon = ((b.lon - a.lon + 540) % 360) - 180; // independent: the straight line's samples mapped back with plain trigonometry, summed with haversine
      let prev: LatLon = a;
      let sum = 0;
      const N = 20000;
      for (let i = 1; i <= N; i++) {
        const t = i / N;
        const q: LatLon = { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + dLon * t };
        sum += haversineKm(prev, q);
        prev = q;
      }
      expect(Math.abs(r.flatOnGlobeKm! / sum - 1)).toBeLessThan(3e-4);
      let g = 0; // independent: the great circle's steps on the plane
      let pr = a;
      for (let i = 1; i <= 20000; i++) {
        const q = i === 20000 ? b : greatCircle(a, b, i / 20000);
        const dl = ((q.lon - pr.lon + 540) % 360) - 180;
        g += Math.hypot(s * dl * D2R, (q.lat - pr.lat) * D2R) * R;
        pr = q;
      }
      expect(Math.abs(r.globeOnMapKm! / g - 1)).toBeLessThan(3e-4);
    }
  });
  it("a bi-polar line across the equator gives null everywhere with a 'doesn't say' note and leaves the globe side alone; within a hemisphere it is the monopole's numbers", () => {
    const k = SCALES[2]!;
    const bi = routeMeasuresAt("bipolar", P("SYD"), P("LAX"), k);
    expect([bi.flatOnMapKm, bi.globeOnMapKm, bi.flatOnGlobeKm, bi.flatPath, bi.globePath]).toEqual([null, null, null, null, null]);
    expect(bi.note).toMatch(/doesn't say/);
    expect(bi.globeOnGlobeKm).toBeCloseTo(haversineKm(P("SYD"), P("LAX")), 9);
    const inside = routeMeasuresAt("bipolar", P("LHR"), P("JFK"), k);
    const mono = routeMeasuresAt("monopole", P("LHR"), P("JFK"), k);
    expect(inside.flatOnMapKm).toBeCloseTo(mono.flatOnMapKm!, 9);
    expect(inside.globeOnMapKm!).toBeCloseTo(mono.globeOnMapKm!, 6);
    expect(inside.flatOnGlobeKm!).toBeCloseTo(mono.flatOnGlobeKm!, 6);
    const south = routeMeasuresAt("bipolar", P("SYD"), P("SCL"), k);
    const southMono = routeMeasuresAt("monopole", { lat: -P("SYD").lat, lon: P("SYD").lon }, { lat: -P("SCL").lat, lon: P("SCL").lon }, k);
    expect(south.flatOnMapKm).toBeCloseTo(southMono.flatOnMapKm!, 9);
    expect(south.flatOnGlobeKm!).toBeCloseTo(southMono.flatOnGlobeKm!, 6);
  });
  it("a route from a place to itself is zero everywhere; routeMeasuresFor reads the model and the (eased) scale from the parameters", () => {
    const z = routeMeasuresAt("periodic", P("SYD"), P("SYD"), 1);
    expect([z.flatOnMapKm, z.globeOnMapKm, z.flatOnGlobeKm, z.globeOnGlobeKm]).toEqual([0, 0, 0, 0]);
    const a = routeMeasuresFor({ model: "periodic", matchLatDeg: 45 }, P("LHR"), P("JFK"));
    expect(a.scale).toBeCloseTo(Math.SQRT1_2, 12);
    expect(a.model).toBe("periodic");
    const b = routeMeasuresFor({ model: "periodic", matchLatDeg: 45, discK: 0.9 }, P("LHR"), P("JFK"));
    expect(b.scale).toBe(0.9);
    expect(routeMeasuresFor({}, P("LHR"), P("JFK")).model).toBe("monopole");
    expect(Object.keys(FLAT_MODELS)).toEqual(["monopole", "bipolar", "periodic", "plane"]);
  });
});

describe("places exactly on the seam (longitude 180 or -180) are not drawn across the whole map (FM-1)", () => {
  const half = (s: number): number => Math.PI * s;
  const A: LatLon = { lat: -20, lon: -120 };
  const B: LatLon = { lat: 0, lon: 180 };
  it("the drawn line is as long as the distance, both ways round, for either spelling of the seam", () => {
    for (const s of [1, Math.SQRT1_2]) {
      for (const seam of [180, -180]) {
        const Bs: LatLon = { lat: 0, lon: seam };
        for (const [x, y] of [[A, Bs], [Bs, A], [{ lat: 5, lon: 100 }, Bs], [Bs, { lat: 5, lon: 100 }], [Bs, { lat: 5, lon: -170 }], [{ lat: 5, lon: 170 }, Bs], [Bs, { lat: -30, lon: 10 }]] as [LatLon, LatLon][]) {
          const p = flatMapPath("periodic", x, y, s)!;
          const want = ind.shortest(x, y, s).km;
          expect(p.km, `${x.lon} to ${y.lon}`).toBeCloseTo(want, 6);
          expect(segKm(p), `drawn ${x.lon} to ${y.lon} s=${s}`).toBeCloseTo(want, 6);
          for (const seg of p.segments) for (const pt of seg) expect(Math.abs(pt.x)).toBeLessThanOrEqual(half(s) + 1e-12);
        }
      }
    }
    expect(segKm(flatMapPath("periodic", A, B, 1)!)).toBeCloseTo(7032.6, 0); // Siddharth's number, not the 33,432.6 km that was drawn
  });
  it("a line that really does cross still crosses once (a place on the seam does not add a wrap, nor remove one)", () => {
    expect(flatMapPath("periodic", { lat: 0, lon: 170 }, { lat: 0, lon: -170 }, 1)!.wraps).toBe(1);
    expect(flatMapPath("periodic", { lat: 0, lon: 180 }, { lat: 0, lon: -170 }, 1)!.wraps).toBe(0);
    expect(flatMapPath("periodic", { lat: 0, lon: -180 }, { lat: 0, lon: 170 }, 1)!.wraps).toBe(0);
    expect(flatMapPath("periodic", A, B, 1)!.wraps).toBe(0);
  });
  it("traces: a great circle that ends, starts or passes through the seam is drawn as long as its km, and none of its pieces spans the map", () => {
    for (const s of [1, Math.SQRT1_2]) {
      const routes: [LatLon, LatLon][] = [[A, B], [B, A], [{ lat: 40, lon: 150 }, { lat: -20, lon: -180 }], [{ lat: -20, lon: 180 }, { lat: 30, lon: -140 }]];
      for (const [x, y] of routes) {
        const pts: LatLon[] = [];
        for (let i = 0; i <= 200; i++) pts.push(i === 0 ? x : i === 200 ? y : greatCircle(x, y, i / 200));
        const t = flatMapTrace("periodic", pts, s);
        expect(segKm(t), `${x.lon} to ${y.lon}`).toBeCloseTo(t.km, 9);
        let sum = 0; // independent: the steps taken the short way round
        for (let i = 1; i < pts.length; i++) {
          const dl = ((pts[i]!.lon - pts[i - 1]!.lon + 540) % 360) - 180;
          sum += Math.hypot(s * dl * D2R, (pts[i]!.lat - pts[i - 1]!.lat) * D2R);
        }
        expect(t.km, `${x.lon} to ${y.lon}`).toBeCloseTo(sum * R, 6);
        for (const seg of t.segments) {
          const xs = seg.map((q) => q.x);
          expect(Math.max(...xs) - Math.min(...xs), `${x.lon} to ${y.lon} piece`).toBeLessThan(half(s) * 1.2);
        }
      }
    }
  });
});
