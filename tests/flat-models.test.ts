// The flat-model registry (ARCHITECTURE 6.11): four maps behind one interface.
//  - the monopole's toPlane IS discPointK, its distances ARE flights' flatDistanceKm, and its Flights figures ARE flight-traced.routeMeasures': the existing goldens stay untouched;
//  - the periodic map is checked against an independent brute force (the nearest of the east-west copies), at the antimeridian, the equator, 45 degrees, and at ties;
//  - the bi-polar and plane maps against the monopole's own maths (the mirror about the equator; the same numbers);
//  - the support matrix: every "stated" cell names claims that exist, are flat-side, have a source and a quote.
import { describe, expect, it } from "vitest";
import type { LatLon } from "../src/contracts/core";
import { CLAIMS, SOURCES } from "../src/core/sources";
import { discPointK, matchScale, surfaceFrameK } from "../src/core/disc-scale";
import {
  DEFAULT_FLAT_MODEL, FLAT_MODELS, FLAT_MODEL_IDS, FLAT_MODULE_BODIES, FLAT_SUPPORT, clampFlatModel, flatModelById, flatModelOf, flatModelScale, flatModuleSaysNothing, flatSupport, flatSupportForModule,
  type FlatBody, type FlatModelId, type MapPath, type Plane,
} from "../src/core/flat-models";
import { routeMeasuresAt, routeMeasuresFor } from "../src/core/flat-model-flights";
import { routeMeasures } from "../src/core/flight-traced";
import { flatDistanceKm, haversineKm } from "../src/core/flights";
import { EARTH_RADIUS_KM, greatCircle } from "../src/core/geo";

const R = EARTH_RADIUS_KM;
/** east x north, to compare with up (avoiding -0 against +0). */
const cross = (e: readonly number[], n: readonly number[]): number[] => [e[1]! * n[2]! - e[2]! * n[1]!, e[2]! * n[0]! - e[0]! * n[2]!, e[0]! * n[1]! - e[1]! * n[0]!];
const sameVec = (got: readonly number[], want: readonly number[]): void => got.forEach((g, i) => expect(g).toBeCloseTo(want[i]!, 12));
const D2R = Math.PI / 180;
const PLACES: Record<string, LatLon> = {
  SYD: { lat: -33.9399, lon: 151.1753 }, SCL: { lat: -33.393, lon: -70.786 }, LHR: { lat: 51.47, lon: -0.4543 }, JFK: { lat: 40.6413, lon: -73.7781 }, LAX: { lat: 33.9425, lon: -118.4081 },
  HND: { lat: 35.5494, lon: 139.7798 }, AKL: { lat: -37.0082, lon: 174.785 }, JNB: { lat: -26.1337, lon: 28.246 }, GRU: { lat: -23.4356, lon: -46.4731 }, PER: { lat: -31.9403, lon: 115.9669 }, MEL: { lat: -37.669, lon: 144.841 },
};
const ROUTES: [string, string][] = [["SYD", "SCL"], ["MEL", "SCL"], ["AKL", "SCL"], ["SYD", "JNB"], ["PER", "JNB"], ["JNB", "GRU"], ["LHR", "JFK"], ["LAX", "HND"], ["SYD", "LAX"]];
const SCALES = [matchScale(90), matchScale(45), matchScale(0), matchScale(-45)];

/* ------------------------------------------------------------------ independent oracle for the rectangle */
const ind = {
  /** x of a place on the rectangle, km (not scene units), longitude in (-180, 180]. */
  xKm(lon: number, s: number): number {
    let l = ((lon + 180) % 360 + 360) % 360 - 180;
    if (l === -180) l = 180;
    return R * s * l * D2R;
  },
  zKm: (lat: number): number => R * (90 - lat) * D2R,
  widthKm: (s: number): number => 2 * Math.PI * R * s,
  /** The shortest straight line to any of the copies of b in the strip's east-west repetition. */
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

describe("the registry", () => {
  it("four maps, the monopole the default, unknown values fall back to it", () => {
    expect(FLAT_MODEL_IDS).toEqual(["monopole", "bipolar", "periodic", "plane"]);
    expect(FLAT_MODELS.map((m) => m.id)).toEqual([...FLAT_MODEL_IDS]);
    expect(DEFAULT_FLAT_MODEL).toBe("monopole");
    for (const bad of [undefined, null, "", "disc", 3, {}, "MONOPOLE"]) expect(clampFlatModel(bad)).toBe("monopole");
    expect(flatModelOf(undefined).id).toBe("monopole");
    expect(flatModelOf({}).id).toBe("monopole");
    expect(flatModelOf({ model: "periodic" }).id).toBe("periodic");
    expect(flatModelById("nonsense").id).toBe("monopole");
  });
  it("the layout is a what-if for every map but the monopole (the stage chip, D67); every map names claims that exist", () => {
    expect(FLAT_MODELS.map((m) => [m.id, m.layoutIsWhatIf])).toEqual([["monopole", false], ["bipolar", true], ["periodic", true], ["plane", true]]);
    for (const m of FLAT_MODELS) {
      expect(m.sourceClaims.length, m.id).toBeGreaterThan(0);
      for (const c of m.sourceClaims) expect(CLAIMS.find((x) => x.id === c), `${m.id} ${c}`).toBeDefined();
    }
  });
  it("each map's scale from the shared Match latitude: k = sin(c0) / c0 on the discs, cos(phi0) on the rectangle (held to +-75 degrees)", () => {
    for (const id of ["monopole", "bipolar", "plane"] as const) for (const phi of [90, 45, 0, -45, -75]) expect(flatModelById(id).scaleOf(phi), `${id} ${phi}`).toBe(matchScale(phi));
    const p = flatModelById("periodic");
    expect(p.scaleOf(0)).toBe(1);
    expect(p.scaleOf(45)).toBeCloseTo(Math.SQRT1_2, 12);
    expect(p.scaleOf(-45)).toBeCloseTo(Math.SQRT1_2, 12);
    expect(p.scaleOf(90)).toBeCloseTo(Math.cos(75 * D2R), 12); // the pole would collapse the width: held at 75
    expect(p.scaleOf(NaN)).toBe(1); // the default Match latitude is the equator
    for (const m of FLAT_MODELS) expect(m.defaultMatchLatDeg).toBe(0);
  });
  it("flatModelScale: the engine's eased discK wins; else the map's own scale; the disc maps keep k = 1 when no match latitude is set (an old caller)", () => {
    expect(flatModelScale({ discK: 0.8, model: "periodic", matchLatDeg: 10 })).toBe(0.8);
    expect(flatModelScale({})).toBe(1);
    expect(flatModelScale({ matchLatDeg: 0 })).toBeCloseTo(2 / Math.PI, 12);
    expect(flatModelScale({ model: "periodic", matchLatDeg: 45 })).toBeCloseTo(Math.SQRT1_2, 12);
    expect(flatModelScale({ model: "periodic" })).toBe(1);
    expect(flatModelScale({ model: "bipolar", matchLatDeg: 45 })).toBe(matchScale(45));
    expect(flatModelScale({ discK: NaN, matchLatDeg: 0 })).toBeCloseTo(2 / Math.PI, 12);
  });
  it("extents: disc radius k pi; bi-polar two discs of radius k pi / 2 whose centres are 2 radii apart; the strip k pi each side of the middle, pi high; the plane's known region is the disc", () => {
    const k = matchScale(30);
    expect(flatModelById("monopole").extent(k)).toEqual({ kind: "disc", radius: k * Math.PI });
    expect(flatModelById("plane").extent(k)).toEqual({ kind: "open", knownRadius: k * Math.PI });
    expect(flatModelById("bipolar").extent(k)).toEqual({ kind: "two-discs", radius: (k * Math.PI) / 2, centres: [[0, 0], [k * Math.PI, 0]] });
    expect(flatModelById("periodic").extent(0.7)).toEqual({ kind: "strip", halfWidth: 0.7 * Math.PI, height: Math.PI, wrapX: true, hardTopBottom: true });
  });
});

describe("the monopole and the infinite plane are the existing disc, exactly", () => {
  const places: LatLon[] = [];
  for (let lat = -90; lat <= 90; lat += 15) for (let lon = -180; lon < 180; lon += 30) places.push({ lat, lon });
  for (const id of ["monopole", "plane"] as const) {
    it(`${id}: toPlane is discPointK, the frame is surfaceFrameK, distances are flatDistanceKm, fromPlane inverts toPlane`, () => {
      const m = flatModelById(id);
      for (const k of SCALES) {
        for (const q of places) {
          const p = m.toPlane(q.lat, q.lon, k);
          const d = discPointK(q.lat, q.lon, k);
          expect([p.x, p.z, p.sheet]).toEqual([d[0], d[2], 0]);
          expect(m.frame(q.lat, q.lon, k)).toEqual(surfaceFrameK(q.lat, q.lon, k));
          const back = m.fromPlane(p, k);
          if (q.lat === -90) continue; // the rim: any longitude
          expect(back, `${q.lat},${q.lon}`).not.toBeNull();
          expect(back!.lat).toBeCloseTo(q.lat, 9);
          if (q.lat !== 90) expect(Math.abs(((back!.lon - q.lon + 540) % 360) - 180)).toBeLessThan(1e-7);
        }
      }
      for (const [x, y] of ROUTES) expect(m.distanceKm(PLACES[x]!, PLACES[y]!, SCALES[2]!)).toBe(flatDistanceKm(PLACES[x]!, PLACES[y]!, SCALES[2]!));
      expect(m.fromPlane({ x: 4, z: 0 }, 1)).toBeNull(); // outside the rim
    });
  }
  it("the monopole's Flights figures are flight-traced.routeMeasures' to the last digit, on every route and scale", () => {
    for (const [x, y] of ROUTES) {
      for (const phi of [90, 45, 0, -45]) {
        const old = routeMeasures(PLACES[x]!, PLACES[y]!, phi);
        const now = routeMeasuresAt("monopole", PLACES[x]!, PLACES[y]!, matchScale(phi));
        expect(now.flatOnMapKm, `${x}${y}${phi}`).toBeCloseTo(old.flatOnDiscKm, 9);
        expect(now.globeOnGlobeKm).toBeCloseTo(old.globeOnGlobeKm, 9);
        expect(Math.abs(now.flatOnGlobeKm! / old.flatOnGlobeKm - 1), `${x}${y}${phi} flat on globe`).toBeLessThan(2e-4);
        expect(Math.abs(now.globeOnMapKm! / old.globeOnDiscKm - 1), `${x}${y}${phi} globe on disc`).toBeLessThan(2e-4);
        const pl = routeMeasuresAt("plane", PLACES[x]!, PLACES[y]!, matchScale(phi));
        expect([pl.flatOnMapKm, pl.globeOnMapKm, pl.flatOnGlobeKm]).toEqual([now.flatOnMapKm, now.globeOnMapKm, now.flatOnGlobeKm]);
      }
    }
  });
});

describe("the periodic map (an independent brute force over the east-west copies)", () => {
  const m = flatModelById("periodic");
  const SC = [1, Math.SQRT1_2, Math.cos(75 * D2R)];
  it("toPlane: x = s lon, z = colatitude, north at the top; the seam is longitude 180; frames are east +x, north -z, up +y and right-handed", () => {
    for (const s of SC) {
      expect(m.toPlane(90, 0, s)).toEqual({ x: 0, z: 0, sheet: 0 });
      expect(m.toPlane(0, 90, s).x).toBeCloseTo(s * Math.PI / 2, 12);
      expect(m.toPlane(0, 90, s).z).toBeCloseTo(Math.PI / 2, 12);
      expect(m.toPlane(0, 180, s).x).toBeCloseTo(s * Math.PI, 12);
      expect(m.toPlane(0, -180, s).x).toBeCloseTo(s * Math.PI, 12); // -180 is the same place as 180
      expect(m.toPlane(-90, 10, s).z).toBeCloseTo(Math.PI, 12);
      for (const q of [{ lat: 20, lon: 30 }, { lat: -60, lon: -150 }]) {
        const f = m.frame(q.lat, q.lon, s);
        sameVec(cross(f.east, f.north), f.up);
      }
    }
  });
  it("fromPlane inverts toPlane everywhere on the rectangle and is null outside it (including past the seam)", () => {
    for (const s of SC) {
      for (let lat = -90; lat <= 90; lat += 15) for (let lon = -180; lon <= 180; lon += 20) {
        const back = m.fromPlane(m.toPlane(lat, lon, s), s)!;
        expect(back.lat).toBeCloseTo(lat, 9);
        expect(Math.abs(((back.lon - lon + 540) % 360) - 180)).toBeLessThan(1e-7);
      }
      expect(m.fromPlane({ x: s * Math.PI + 0.01, z: 1 }, s)).toBeNull();
      expect(m.fromPlane({ x: 0, z: -0.01 }, s)).toBeNull();
      expect(m.fromPlane({ x: 0, z: Math.PI + 0.01 }, s)).toBeNull();
    }
  });
  it("distances: the shortest of the east-west copies, on all 9 routes and 3 scales, plus the antimeridian, the equator and 45 degrees", () => {
    for (const s of SC) {
      for (const [x, y] of ROUTES) expect(m.distanceKm(PLACES[x]!, PLACES[y]!, s)!, `${x}${y} s=${s}`).toBeCloseTo(ind.shortest(PLACES[x]!, PLACES[y]!, s).km, 6);
      // across the antimeridian: 2 degrees of longitude, not 358
      expect(m.distanceKm({ lat: 0, lon: 179 }, { lat: 0, lon: -179 }, s)).toBeCloseTo(R * s * 2 * D2R, 6);
      // on the equator, 90 degrees east: R s pi / 2; at 45 N the same longitudes are the same x distance (the rectangle does not shrink with latitude)
      expect(m.distanceKm({ lat: 0, lon: 0 }, { lat: 0, lon: 90 }, s)).toBeCloseTo(R * s * Math.PI / 2, 6);
      expect(m.distanceKm({ lat: 45, lon: 0 }, { lat: 45, lon: 90 }, s)).toBeCloseTo(R * s * Math.PI / 2, 6);
      // north-south is the true meridian distance
      expect(m.distanceKm({ lat: -20, lon: 40 }, { lat: 50, lon: 40 }, s)).toBeCloseTo(R * 70 * D2R, 6);
      // symmetric, zero for the same place
      expect(m.distanceKm(PLACES.SYD!, PLACES.SCL!, s)).toBeCloseTo(m.distanceKm(PLACES.SCL!, PLACES.SYD!, s)!, 9);
      expect(m.distanceKm(PLACES.SYD!, PLACES.SYD!, s)).toBe(0);
      // the match latitude is where east-west distances are the globe's: at s = cos(phi0) a degree of longitude on that parallel is R cos(phi0) * pi/180
      expect(m.distanceKm({ lat: 10, lon: 0 }, { lat: 10, lon: 1 }, s)).toBeCloseTo(R * s * D2R, 9);
    }
    const s45 = Math.cos(45 * D2R);
    expect(m.distanceKm({ lat: 45, lon: 0 }, { lat: 45, lon: 1 }, s45)).toBeCloseTo(R * Math.cos(45 * D2R) * D2R, 9); // equals the globe's parallel arc at 45 N
  });
  it("a line that crosses the seam is two segments with wraps = 1, each end on the edge at the same height, and its two lengths add up to the distance", () => {
    for (const s of SC) {
      for (const [a, b] of [[{ lat: 10, lon: 170 }, { lat: 30, lon: -170 }], [{ lat: -33.9, lon: 151.2 }, { lat: -33.4, lon: -70.8 }], [{ lat: 0, lon: -175 }, { lat: 0, lon: 170 }]] as [LatLon, LatLon][]) {
        const p = m.path(a, b, s)!;
        const d = ind.shortest(a, b, s);
        expect(p.km).toBeCloseTo(d.km, 6);
        if (d.copy === 0) { expect(p.wraps).toBe(0); expect(p.segments).toHaveLength(1); continue; }
        expect(p.wraps).toBe(1);
        expect(p.segments).toHaveLength(2);
        const [s1, s2] = p.segments as [Plane[], Plane[]];
        const edge = Math.PI * s;
        const eastbound = d.copy > 0; // the nearest copy of b is east of the strip when b is shifted by +W
        expect(Math.abs(s1[s1.length - 1]!.x)).toBeCloseTo(edge, 12);
        expect(Math.abs(s2[0]!.x)).toBeCloseTo(edge, 12);
        expect(s1[s1.length - 1]!.x).toBeCloseTo(-s2[0]!.x, 12);
        expect(s1[s1.length - 1]!.z).toBeCloseTo(s2[0]!.z, 12);
        expect(eastbound ? s1[s1.length - 1]!.x : -s1[s1.length - 1]!.x).toBeGreaterThan(0);
        expect(segKm(p)).toBeCloseTo(d.km, 6); // the two parts add up; the join is not a length
        const pa = m.toPlane(a.lat, a.lon, s);
        const pb = m.toPlane(b.lat, b.lon, s);
        expect(s1[0]).toEqual(pa);
        expect(s2[s2.length - 1]).toEqual(pb);
        for (const pt of [...s1, ...s2]) expect(Math.abs(pt.x)).toBeLessThanOrEqual(edge + 1e-12);
      }
    }
  });
  it("a line that does not cross the seam is one straight segment with both ends and n + 1 samples", () => {
    const p = m.path({ lat: 10, lon: -40 }, { lat: -20, lon: 60 }, 0.8, 50)!;
    expect(p.wraps).toBe(0);
    expect(p.segments).toHaveLength(1);
    expect(p.segments[0]).toHaveLength(51);
    expect(p.segments[0]![0]).toEqual(m.toPlane(10, -40, 0.8));
    expect(p.segments[0]![50]).toEqual(m.toPlane(-20, 60, 0.8));
    expect(segKm(p)).toBeCloseTo(p.km, 9);
  });
  it("two places exactly 180 degrees apart: either way is the same length, the line does not wrap", () => {
    const p = m.path({ lat: 0, lon: -90 }, { lat: 0, lon: 90 }, 1)!;
    expect(p.wraps).toBe(0);
    expect(p.km).toBeCloseTo(R * Math.PI, 6);
  });
  it("trace: a great circle across the seam is cut there; km is the length of the pieces; one that does not cross is one piece; pole to pole", () => {
    const s = 1;
    const a = PLACES.SYD!, b = PLACES.SCL!;
    const pts: LatLon[] = [];
    for (let i = 0; i <= 400; i++) pts.push(i === 400 ? b : greatCircle(a, b, i / 400));
    const t = m.trace(pts, s);
    expect(t.wraps).toBeGreaterThanOrEqual(1);
    expect(t.segments).toHaveLength(t.wraps + 1);
    for (const seg of t.segments) for (const pt of seg) expect(Math.abs(pt.x)).toBeLessThanOrEqual(Math.PI * s + 1e-12);
    // independent: sum the great circle's steps on the plane with the longitude step wrapped (the seam crossed through, not across the map)
    let sum = 0;
    for (let i = 1; i < pts.length; i++) {
      const dl = ((pts[i]!.lon - pts[i - 1]!.lon + 540) % 360) - 180;
      sum += Math.hypot(s * dl * D2R, (pts[i]!.lat - pts[i - 1]!.lat) * D2R);
    }
    expect(t.km).toBeCloseTo(sum * R, 6);
    const flat = m.trace([{ lat: 10, lon: 10 }, { lat: 20, lon: 40 }, { lat: 30, lon: 60 }], 1);
    expect(flat.wraps).toBe(0);
    expect(flat.segments).toHaveLength(1);
  });
  it("meshCuts: the seam at longitude 180", () => {
    expect(m.meshCuts).toEqual([{ lon: 180 }]);
  });
});

describe("the bi-polar map: two discs, one about each pole, touching at one point of the equator", () => {
  const m = flatModelById("bipolar");
  const pts: LatLon[] = [];
  for (let lat = -90; lat <= 90; lat += 15) for (let lon = -180; lon < 180; lon += 30) pts.push({ lat, lon });
  it("the north disc is the monopole's (to the equator); the south disc is its mirror image about the South Pole, centred 2 radii to the east; the discs touch at (radius, 0)", () => {
    for (const k of SCALES) {
      const re = (k * Math.PI) / 2;
      for (const q of pts) {
        const p = m.toPlane(q.lat, q.lon, k);
        if (q.lat >= 0) {
          expect([p.x, p.z, p.sheet]).toEqual([discPointK(q.lat, q.lon, k)[0], discPointK(q.lat, q.lon, k)[2], 0]);
          expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(re + 1e-12);
        } else {
          expect(p.sheet).toBe(1);
          expect(Math.hypot(p.x - 2 * re, p.z)).toBeCloseTo(k * (90 + q.lat) * D2R, 12); // radius from the south centre is k times the colatitude from the South Pole
          expect(Math.hypot(p.x - 2 * re, p.z)).toBeLessThanOrEqual(re + 1e-12);
        }
      }
      // equator points on the north rim; the tangent point is longitude 90 E on the equator and the south disc's equator reaches it from the other side
      expect(m.toPlane(0, 90, k).x).toBeCloseTo(re, 12);
      expect(m.toPlane(-1e-9, 90, k).x).toBeCloseTo(re, 6);
      const sp = m.toPlane(-90, 0, k);
      expect([sp.x, sp.z, sp.sheet]).toEqual([2 * re, 0, 1]);
    }
  });
  it("fromPlane inverts toPlane on both discs and is null in the gap and outside", () => {
    for (const k of SCALES) {
      for (const q of pts) {
        if (Math.abs(q.lat) === 90) continue;
        const p = m.toPlane(q.lat, q.lon, k);
        const back = m.fromPlane(p, k)!;
        expect(back, `${q.lat},${q.lon}`).not.toBeNull();
        expect(back.lat).toBeCloseTo(q.lat, 9);
        expect(Math.abs(((back.lon - q.lon + 540) % 360) - 180)).toBeLessThan(1e-7);
        expect(m.fromPlane({ x: p.x, z: p.z }, k)!.lat).toBeCloseTo(q.lat, 9); // the sheet is found from the position too
      }
      expect(m.fromPlane({ x: (k * Math.PI) / 2, z: k * 2 }, k)).toBeNull();
      expect(m.fromPlane({ x: -2, z: 0 }, k)).toBeNull();
      expect(m.fromPlane({ x: 5 * k * Math.PI, z: 0 }, k)).toBeNull();
    }
  });
  it("frames: right-handed on both discs, north is toward the pole's centre on the north disc and away from the South Pole on the south one; east is where longitude increases", () => {
    const k = matchScale(0);
    for (const q of [{ lat: 40, lon: 20 }, { lat: -40, lon: 20 }, { lat: -10, lon: -100 }, { lat: 10, lon: 100 }]) {
      const f = m.frame(q.lat, q.lon, k);
      const e = f.east, n = f.north;
      sameVec(cross(e, n), f.up);
      const here = m.toPlane(q.lat, q.lon, k);
      const step = 1e-6;
      const east = m.toPlane(q.lat, q.lon + step, k);
      const north = m.toPlane(q.lat + step, q.lon, k);
      const de = [east.x - here.x, east.z - here.z];
      const dn = [north.x - here.x, north.z - here.z];
      const norm = (v: number[]): number[] => v.map((c) => c / Math.hypot(v[0]!, v[1]!));
      expect(norm(de)[0]).toBeCloseTo(e[0], 4);
      expect(norm(de)[1]).toBeCloseTo(e[2], 4);
      expect(norm(dn)[0]).toBeCloseTo(n[0], 4);
      expect(norm(dn)[1]).toBeCloseTo(n[2], 4);
    }
  });
  it("distances: within the northern disc the monopole's, within the southern disc the same numbers mirrored about the equator, and null across the equator", () => {
    for (const k of SCALES) {
      expect(m.distanceKm(PLACES.LHR!, PLACES.JFK!, k)).toBe(flatDistanceKm(PLACES.LHR!, PLACES.JFK!, k));
      expect(m.distanceKm(PLACES.LAX!, PLACES.HND!, k)).toBe(flatDistanceKm(PLACES.LAX!, PLACES.HND!, k));
      const mirror = (q: LatLon): LatLon => ({ lat: -q.lat, lon: q.lon });
      expect(m.distanceKm(PLACES.SYD!, PLACES.SCL!, k)).toBe(flatDistanceKm(mirror(PLACES.SYD!), mirror(PLACES.SCL!), k));
      // independent: on the south disc, straight line between the two plane points
      const a = m.toPlane(PLACES.SYD!.lat, PLACES.SYD!.lon, k), b = m.toPlane(PLACES.SCL!.lat, PLACES.SCL!.lon, k);
      expect(m.distanceKm(PLACES.SYD!, PLACES.SCL!, k)!).toBeCloseTo(Math.hypot(b.x - a.x, b.z - a.z) * R, 6);
      for (const [x, y] of [["SYD", "LAX"], ["SYD", "HND"], ["JNB", "LHR"], ["GRU", "JFK"]] as [string, string][]) {
        expect(m.distanceKm(PLACES[x]!, PLACES[y]!, k), `${x}${y}`).toBeNull();
        expect(m.path(PLACES[x]!, PLACES[y]!, k)).toBeNull();
      }
    }
  });
  it("trace: a route that crosses the equator is cut into one piece per disc, with a note; km is the sum of the pieces", () => {
    const pts2: LatLon[] = [];
    for (let i = 0; i <= 200; i++) pts2.push(greatCircle(PLACES.SYD!, PLACES.LAX!, i / 200));
    const t = m.trace(pts2, 1);
    expect(t.segments.length).toBeGreaterThanOrEqual(2);
    expect(new Set(t.segments.map((s) => s[0]!.sheet))).toEqual(new Set([0, 1]));
    expect(t.note).toMatch(/between the two discs/);
    expect(t.km).toBeCloseTo(segKm(t), 9);
    expect(m.trace(pts2.slice(0, 10), 1).note).toBeUndefined(); // the first part of the route stays in one disc
  });
  it("meshCuts: the equator", () => expect(m.meshCuts).toEqual([{ lat: 0 }]));
});

describe("Flights on each map: the 2x2, with null where the model doesn't say", () => {
  it("every figure is present on the monopole, plane and periodic maps for all 9 routes; the straight line is the shortest (traced >= route's own on each side)", () => {
    for (const id of ["monopole", "plane", "periodic"] as const) {
      for (const s of SCALES) {
        for (const [x, y] of ROUTES) {
          const r = routeMeasuresAt(id, PLACES[x]!, PLACES[y]!, s);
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
      const a = PLACES.SYD!, b = PLACES.SCL!;
      const r = routeMeasuresAt("periodic", a, b, s);
      const want = ind.shortest(a, b, s);
      expect(r.flatOnMapKm).toBeCloseTo(want.km, 6);
      expect(want.copy).not.toBe(0); // SYD (151 E) to SCL (71 W) is 138 degrees east through the seam, shorter than 222 west
      expect(r.flatWraps).toBe(1);
      expect(r.globeWraps).toBeGreaterThanOrEqual(1);
      // independent: the straight line's samples mapped back with plain trigonometry, summed with haversine
      const dLon = ((b.lon - a.lon + 540) % 360) - 180;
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
      // independent: the great circle's steps on the plane
      let g = 0;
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
  it("the plane gives the monopole's numbers; a bi-polar line across the equator gives null everywhere with a 'doesn't say' note; within a hemisphere it is the disc's", () => {
    const k = SCALES[2]!;
    const bi = routeMeasuresAt("bipolar", PLACES.SYD!, PLACES.LAX!, k);
    expect([bi.flatOnMapKm, bi.globeOnMapKm, bi.flatOnGlobeKm, bi.flatPath, bi.globePath]).toEqual([null, null, null, null, null]);
    expect(bi.note).toMatch(/doesn't say/);
    expect(bi.globeOnGlobeKm).toBeCloseTo(haversineKm(PLACES.SYD!, PLACES.LAX!), 9); // the globe side is unaffected
    const inside = routeMeasuresAt("bipolar", PLACES.LHR!, PLACES.JFK!, k);
    const mono = routeMeasuresAt("monopole", PLACES.LHR!, PLACES.JFK!, k);
    expect(inside.flatOnMapKm).toBe(mono.flatOnMapKm);
    expect(inside.globeOnMapKm!).toBeCloseTo(mono.globeOnMapKm!, 6);
    expect(inside.flatOnGlobeKm!).toBeCloseTo(mono.flatOnGlobeKm!, 6);
    const south = routeMeasuresAt("bipolar", PLACES.SYD!, PLACES.SCL!, k);
    const southMono = routeMeasuresAt("monopole", { lat: -PLACES.SYD!.lat, lon: PLACES.SYD!.lon }, { lat: -PLACES.SCL!.lat, lon: PLACES.SCL!.lon }, k);
    expect(south.flatOnMapKm).toBe(southMono.flatOnMapKm);
    expect(south.flatOnGlobeKm!).toBeCloseTo(southMono.flatOnGlobeKm!, 6);
  });
  it("a route from a place to itself is zero everywhere; routeMeasuresFor reads the model and the (eased) scale from the parameters", () => {
    const z = routeMeasuresAt("periodic", PLACES.SYD!, PLACES.SYD!, 1);
    expect([z.flatOnMapKm, z.globeOnMapKm, z.flatOnGlobeKm, z.globeOnGlobeKm]).toEqual([0, 0, 0, 0]);
    const a = routeMeasuresFor({ model: "periodic", matchLatDeg: 45 }, PLACES.LHR!, PLACES.JFK!);
    expect(a.scale).toBeCloseTo(Math.SQRT1_2, 12);
    expect(a.model).toBe("periodic");
    const b = routeMeasuresFor({ model: "periodic", matchLatDeg: 45, discK: 0.9 }, PLACES.LHR!, PLACES.JFK!);
    expect(b.scale).toBe(0.9);
    expect(routeMeasuresFor({}, PLACES.LHR!, PLACES.JFK!).model).toBe("monopole");
  });
});

describe("the support matrix (D63)", () => {
  const BODIES = Object.keys(FLAT_SUPPORT.monopole) as FlatBody[];
  it("every model has every body", () => {
    for (const id of FLAT_MODEL_IDS) expect(Object.keys(FLAT_SUPPORT[id]).sort(), id).toEqual([...BODIES].sort());
    expect(BODIES.sort()).toEqual(["distances", "eclipse-shadow", "lit-area", "map", "moon", "moon-face", "stars", "sun"]);
  });
  it("a 'stated' cell names at least one claim, and every claim named anywhere exists, is on the flat side, has a source and a quote", () => {
    for (const id of FLAT_MODEL_IDS) {
      for (const body of BODIES) {
        const c = FLAT_SUPPORT[id][body];
        const claims = c.status === "not-stated" ? [] : c.claims ?? [];
        if (c.status === "stated") expect(claims.length, `${id} ${body}`).toBeGreaterThan(0);
        if (c.status === "what-if") {
          expect(c.label.length, `${id} ${body}`).toBeGreaterThan(5);
          expect(c.rule.length).toBeGreaterThan(3);
        }
        if (c.status === "not-stated") expect(c.why.length, `${id} ${body}`).toBeGreaterThan(10);
        for (const cid of claims) {
          const claim = CLAIMS.find((x) => x.id === cid);
          expect(claim, `${id} ${body} ${cid}`).toBeDefined();
          expect(claim!.side).toBe("flat");
          expect(claim!.sourceIds.length).toBeGreaterThan(0);
          expect(claim!.quote!.split(/\s+/).length, cid).toBeLessThan(25);
          for (const sid of claim!.sourceIds) expect(SOURCES.find((s) => s.id === sid), `${cid} ${sid}`).toBeDefined();
        }
      }
    }
  });
  it("the matrix says what the research found: the monopole's Sun, Moon and stars are stated; bi-polar's stars are stated for the two centres but its Sun, Moon and lit area are not; the others are what-ifs", () => {
    const st = (id: FlatModelId, b: FlatBody): string => flatSupport(id, b).status;
    expect(["sun", "moon", "stars", "map", "distances"].map((b) => st("monopole", b as FlatBody))).toEqual(["stated", "stated", "stated", "stated", "stated"]);
    expect(["map", "distances", "stars"].map((b) => st("bipolar", b as FlatBody))).toEqual(["what-if", "what-if", "stated"]);
    expect(["sun", "moon", "moon-face", "lit-area", "eclipse-shadow"].map((b) => st("bipolar", b as FlatBody))).toEqual(["not-stated", "not-stated", "not-stated", "not-stated", "not-stated"]);
    expect(["map", "distances", "sun", "moon", "stars"].map((b) => st("periodic", b as FlatBody))).toEqual(["what-if", "what-if", "what-if", "what-if", "what-if"]);
    expect(["map", "distances", "sun", "moon", "stars"].map((b) => st("plane", b as FlatBody))).toEqual(["what-if", "what-if", "what-if", "what-if", "what-if"]);
    for (const id of FLAT_MODEL_IDS) expect(st(id, "eclipse-shadow")).toBe("not-stated");
    const bi = flatSupport("bipolar", "stars");
    expect(bi.status === "stated" && bi.claims).toEqual(["flat.bipolar.centres.stars", "flat.bipolar.centres.wiki"]);
    expect(bi.status === "stated" && bi.notStated).toMatch(/height/);
  });
  it("modules: each reads its own bodies; the panel says 'This model doesn't say' only where a body other than the map is not stated; unknown models are the monopole", () => {
    expect(FLAT_MODULE_BODIES.flights).toEqual(["map", "distances"]);
    expect(flatSupportForModule("periodic", "flights").map((c) => c.body)).toEqual(["map", "distances"]);
    expect(flatModuleSaysNothing("monopole", "flights")).toBe(false);
    expect(flatModuleSaysNothing("bipolar", "flights")).toBe(false); // distances within a disc are a what-if; the cross-equator line is null per route
    expect(flatModuleSaysNothing("bipolar", "sunrise-sunset")).toBe(true);
    expect(flatModuleSaysNothing("bipolar", "star-trails")).toBe(false);
    expect(flatModuleSaysNothing("periodic", "moon-face")).toBe(true);
    expect(flatSupport("nonsense", "sun").status).toBe("stated");
  });
});
