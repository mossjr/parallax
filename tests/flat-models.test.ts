import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, parseSettings } from "../src/app/settings";
import { discPointK, matchScale } from "../src/core/disc-scale";
import { DEG, EARTH_RADIUS_KM } from "../src/core/geo";
import { FLAT_MODEL_IDS, FLAT_MODELS, PERIODIC_MATCH_LAT_LIMIT_DEG, flatModelOf, flatScale, parseFlatModel, planePoint } from "../src/core/flat-models";
import type { FlatModelId } from "../src/contracts/core";

const R = EARTH_RADIUS_KM;
const PLACES: [number, number][] = [[51.5, -0.1], [-24.9, 152.4], [0, 0], [-33.9, 151.2], [10, 179], [-70, -120], [89, 10], [0.5, 90], [-0.5, 90], [45, -45]];
const MATCH_LATS = [90, 45, 0, -45, -75];

const cross = (a: readonly number[], b: readonly number[]): number[] => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const norm = (v: readonly number[]): number => Math.hypot(v[0]!, v[1]!, v[2]!);

describe("flat models: the registry", () => {
  it("has the four maps, and an unknown value parses to the monopole", () => {
    expect([...FLAT_MODEL_IDS]).toEqual(["monopole", "bipolar", "periodic", "plane"]);
    expect(parseFlatModel("periodic")).toBe("periodic");
    for (const bad of [undefined, null, 3, "disc", "", {}]) expect(parseFlatModel(bad)).toBe("monopole");
    expect(flatModelOf({}).id).toBe("monopole");
  });
  it("only the monopole's layout is a source's; the other three are what-ifs (D67)", () => {
    expect(FLAT_MODEL_IDS.map((id) => FLAT_MODELS[id].layoutIsWhatIf)).toEqual([false, true, true, true]);
  });
  it("every map's default match latitude is the Equator (D58)", () => {
    for (const id of FLAT_MODEL_IDS) expect(FLAT_MODELS[id].defaultMatchLatDeg).toBe(0);
  });
  it("the setting: Settings.flatModel defaults to the monopole, keeps a known value, and an old blob or a bad value parses to the monopole", () => {
    expect(DEFAULT_SETTINGS.flatModel).toBe("monopole");
    expect(parseSettings(null).flatModel).toBe("monopole");
    expect(parseSettings(JSON.stringify({ music: 0.3 })).flatModel).toBe("monopole");
    expect(parseSettings(JSON.stringify({ flatModel: "bipolar" })).flatModel).toBe("bipolar");
    expect(parseSettings(JSON.stringify({ flatModel: "Pac-Man" })).flatModel).toBe("monopole");
    expect(parseSettings(JSON.stringify({ flatModel: 4 })).flatModel).toBe("monopole");
    expect(parseSettings("not json").flatModel).toBe("monopole");
  });
});

describe("flat models: the monopole and the plane are today's map exactly", () => {
  it("toPlane equals discPointK to the last digit at every scale", () => {
    for (const id of ["monopole", "plane"] as FlatModelId[]) {
      for (const ml of MATCH_LATS) {
        const k = matchScale(ml);
        for (const [lat, lon] of PLACES) {
          const q = FLAT_MODELS[id].toPlane(lat, lon, k);
          const d = discPointK(lat, lon, k);
          expect([q.x, 0, q.z]).toEqual([d[0], 0, d[2]]);
        }
      }
    }
  });
  it("the stock parameters mean scale 1 and the monopole; an eased discK wins; the match latitude goes through the model", () => {
    expect(flatScale({})).toBe(1);
    expect(flatScale({ matchLatDeg: 0 })).toBeCloseTo(2 / Math.PI, 15);
    expect(flatScale({ matchLatDeg: 0, discK: 0.8 })).toBe(0.8);
    expect(flatScale({ model: "periodic", matchLatDeg: 60 })).toBeCloseTo(0.5, 12);
    expect(flatScale({ model: "periodic", matchLatDeg: 0 })).toBe(1);
    expect(planePoint({ matchLatDeg: 90 }, 40, 10)).toEqual([...discPointK(40, 10, 1)]);
  });
  it("the plane has no rim: its extent is open; the monopole's is the disc", () => {
    expect(FLAT_MODELS.monopole.extent(1)).toEqual({ kind: "disc", radius: Math.PI });
    expect(FLAT_MODELS.plane.extent(1)).toEqual({ kind: "open", radius: Math.PI });
  });
});

describe("flat models: every map inverts itself and has right-handed local axes that follow the map", () => {
  for (const id of FLAT_MODEL_IDS) {
    const m = FLAT_MODELS[id];
    it(`${id}: fromPlane(toPlane) returns the place at every scale (the equator points can land on either disc)`, () => {
      for (const ml of MATCH_LATS) {
        const s = m.scaleOf(ml);
        for (const [lat, lon] of PLACES) {
          if (id === "periodic" && Math.abs(lon) > 180) continue;
          const q = m.toPlane(lat, lon, s);
          const back = m.fromPlane(q, s);
          expect(back, `${id} ${lat},${lon} at ${ml}`).not.toBeNull();
          expect(back!.lat).toBeCloseTo(lat, 7);
          const dl = ((back!.lon - lon + 540) % 360) - 180;
          if (Math.abs(lat) < 89.999) expect(Math.abs(dl)).toBeLessThan(1e-6);
        }
      }
    });
    it(`${id}: east, north, up are unit, perpendicular, right-handed (east x north = up) and are the map's own derivatives`, () => {
      for (const ml of [90, 0, -45]) {
        const s = m.scaleOf(ml);
        for (const [lat, lon] of PLACES) {
          if (Math.abs(lat) > 85 || Math.abs(lat) < 1e-6) continue;
          const f = m.frame(lat, lon, s);
          expect(norm(f.east)).toBeCloseTo(1, 12);
          expect(norm(f.north)).toBeCloseTo(1, 12);
          const up = cross(f.east, f.north);
          for (let i = 0; i < 3; i++) expect(up[i]!).toBeCloseTo(f.up[i]!, 12);
          // the numerical derivative of toPlane agrees in direction: a step east moves along `east`, a step north along `north`
          const h = 1e-5;
          const p0 = m.toPlane(lat, lon, s);
          const pe = m.toPlane(lat, lon + h, s, p0.sheet);
          const pn = m.toPlane(lat + h, lon, s, p0.sheet);
          const de = [pe.x - p0.x, 0, pe.z - p0.z];
          const dn = [pn.x - p0.x, 0, pn.z - p0.z];
          const dotE = (de[0]! * f.east[0]! + de[2]! * f.east[2]!) / norm(de);
          const dotN = (dn[0]! * f.north[0]! + dn[2]! * f.north[2]!) / norm(dn);
          expect(dotE, `${id} east at ${lat},${lon}`).toBeCloseTo(1, 6);
          expect(dotN, `${id} north at ${lat},${lon}`).toBeCloseTo(1, 6);
          expect([f.origin[0], f.origin[2]]).toEqual([p0.x, p0.z]);
        }
      }
    });
  }
});

describe("flat models: the bi-polar map is two touching discs (what-if layout, stated centres)", () => {
  const m = FLAT_MODELS.bipolar;
  it("each disc reaches the equator at radius s * pi/2, and the two touch at one point (90 E) on the equator", () => {
    for (const ml of MATCH_LATS) {
      const s = m.scaleOf(ml);
      const rh = s * (Math.PI / 2);
      const n = m.toPlane(0, 90, s, 0);
      const so = m.toPlane(0, 90, s, 1);
      expect(n.x).toBeCloseTo(0, 12);
      expect(n.z).toBeCloseTo(0, 12);
      expect(so.x).toBeCloseTo(0, 12);
      expect(so.z).toBeCloseTo(0, 12);
      expect(m.extent(s)).toEqual({ kind: "two-discs", radius: rh, centres: [-rh, rh] });
      for (const lon of [0, 45, 135, -90, 180]) {
        const a = m.toPlane(0, lon, s, 0);
        const b = m.toPlane(0, lon, s, 1);
        expect(Math.hypot(a.x + rh, a.z)).toBeCloseTo(rh, 12);
        expect(Math.hypot(b.x - rh, b.z)).toBeCloseTo(rh, 12);
      }
    }
  });
  it("the poles are the two centres, in different discs; north is sheet 0, south sheet 1", () => {
    const s = m.scaleOf(0);
    const rh = s * (Math.PI / 2);
    expect(m.toPlane(90, 0, s)).toEqual({ x: -rh, z: 0, sheet: 0 });
    const sp = m.toPlane(-90, 0, s);
    expect(sp.sheet).toBe(1);
    expect(sp.x).toBeCloseTo(rh, 12);
    expect(sp.z).toBeCloseTo(0, 12);
  });
  it("a point between the discs (or outside) is no place; the middle of each disc is its pole", () => {
    const s = 1;
    expect(m.fromPlane({ x: 0, z: 1 }, s)).toBeNull();
    expect(m.fromPlane({ x: 100, z: 0 }, s)).toBeNull();
    expect(m.fromPlane({ x: -(Math.PI / 2), z: 0 }, s)!.lat).toBeCloseTo(90, 9);
    expect(m.fromPlane({ x: Math.PI / 2, z: 0 }, s)!.lat).toBeCloseTo(-90, 9);
  });
  it("within one disc the distances are the monopole's (meridian arcs keep their length times s)", () => {
    const s = m.scaleOf(45);
    const a = m.toPlane(60, 10, s);
    const b = m.toPlane(30, 10, s);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(s * 30 * DEG, 12);
  });
});

describe("flat models: the Pac-Man rectangle (east-west periodic, hard top and bottom, what-if)", () => {
  const m = FLAT_MODELS.periodic;
  it("at the Equator match the map is 40,030 km wide and 20,015 km deep, north at the far edge", () => {
    const s = m.scaleOf(0);
    expect(s).toBe(1);
    const e = m.extent(s);
    expect(e.kind).toBe("strip");
    if (e.kind === "strip") {
      expect(2 * e.halfWidth * R).toBeCloseTo(2 * Math.PI * R, 6);
      expect(2 * e.halfDepth * R).toBeCloseTo(Math.PI * R, 6);
    }
    expect(m.toPlane(90, 0, s).z).toBeCloseTo(-Math.PI / 2, 12);
    expect(m.toPlane(-90, 0, s).z).toBeCloseTo(Math.PI / 2, 12);
    expect(m.toPlane(0, 90, s).x).toBeCloseTo(Math.PI / 2, 12);
  });
  it("the east-west scale is cos(match latitude): east-west distances equal the globe's at that latitude, north-south are true", () => {
    for (const ml of [60, 45, 0, -45]) {
      const s = m.scaleOf(ml);
      expect(s).toBeCloseTo(Math.cos(ml * DEG), 12);
      const a = m.toPlane(ml, 0, s);
      const b = m.toPlane(ml, 10, s);
      expect(Math.abs(b.x - a.x) * R).toBeCloseTo(10 * DEG * R * Math.cos(ml * DEG), 9);
      const c = m.toPlane(ml, 0, s);
      const d = m.toPlane(ml + 10, 0, s);
      expect(Math.abs(d.z - c.z) * R).toBeCloseTo(10 * DEG * R, 9);
    }
    // beyond 75 degrees the rectangle holds at the limit (a value stored from a disc map, say 90 N, is not a dead map)
    expect(m.scaleOf(90)).toBeCloseTo(Math.cos(PERIODIC_MATCH_LAT_LIMIT_DEG * DEG), 15);
    expect(m.scaleOf(-75)).toBeCloseTo(m.scaleOf(75), 15);
  });
  it("the seam: +180 and -180 are the two east and west edges", () => {
    const s = 1;
    expect(m.toPlane(10, 180, s).x).toBeCloseTo(Math.PI, 12);
    expect(m.toPlane(10, -180, s).x).toBeCloseTo(-Math.PI, 12);
    expect(m.toPlane(10, 190, s).x).toBeCloseTo(-170 * DEG, 12); // beyond the seam wraps
    expect(m.meshCuts).toEqual([{ lon: 180 }]);
  });
  it("beyond the top, the bottom or the sides there is no map", () => {
    expect(m.fromPlane({ x: 0, z: -2 }, 1)).toBeNull();
    expect(m.fromPlane({ x: 0, z: 2 }, 1)).toBeNull();
    expect(m.fromPlane({ x: 4, z: 0 }, 1)).toBeNull();
    expect(m.fromPlane({ x: 0, z: 0 }, 1)).toEqual({ lat: -0, lon: 0 });
  });
});
