import { describe, expect, it } from "vitest";
import type { FlatModelId, FlatParams } from "../src/contracts/core";
import { precessFromJ2000 } from "../src/core/astro";
import { flatAxes, flatAxisView, flatParams, flatStarPosition, flatStarView, flatSunPosition, flatSunViewFor } from "../src/core/flat";
import { flatGround } from "../src/core/flat-ground";
import { FLAT_MODEL_IDS, FLAT_MODELS } from "../src/core/flat-models";
import { DEG, EARTH_RADIUS_KM as R, norm180 } from "../src/core/geo";
import { earthOcclusion, flatMoonPosition, flatMoonViewFor, mapCoverage, resolveMoonParams } from "../src/core/moon";
import { gmstDeg } from "../src/core/time";

// An independent oracle, in kilometres on the plane, written out separately from the registry: the map of each model, the observer's east and north from the NUMERICAL
// derivatives of that map (not the registry's analytic frame), the nearest east-west copy on the rectangle, and alt / az / distance from those.
type P2 = [number, number];
function mapKm(model: FlatModelId, s: number, lat: number, lon: number): P2 {
  const l = lon * DEG;
  if (model === "monopole" || model === "plane") {
    const rho = s * R * (90 - lat) * DEG;
    return [rho * Math.sin(l), rho * Math.cos(l)];
  }
  if (model === "periodic") return [s * R * norm180(lon) * DEG, -R * lat * DEG];
  const rh = s * R * 90 * DEG;
  if (lat >= 0) {
    const rho = s * R * (90 - lat) * DEG;
    return [-rh + rho * Math.sin(l), rho * Math.cos(l)];
  }
  const rho = s * R * (90 + lat) * DEG;
  return [rh - rho * Math.sin(l), rho * Math.cos(l)];
}
const unit = (v: P2): P2 => [v[0] / Math.hypot(v[0], v[1]), v[1] / Math.hypot(v[0], v[1])];
function oracleView(model: FlatModelId, s: number, obs: { lat: number; lon: number }, target: { xz: P2; yKm: number }) {
  const h = 1e-4;
  const O = mapKm(model, s, obs.lat, obs.lon);
  const e1 = mapKm(model, s, obs.lat, obs.lon + h);
  const e0 = mapKm(model, s, obs.lat, obs.lon - h);
  const n1 = mapKm(model, s, obs.lat + h, obs.lon);
  const n0 = mapKm(model, s, obs.lat - h, obs.lon);
  const east = unit([e1[0] - e0[0], e1[1] - e0[1]]);
  const north = unit([n1[0] - n0[0], n1[1] - n0[1]]);
  let dx = target.xz[0] - O[0];
  const dz = target.xz[1] - O[1];
  if (model === "periodic") {
    const W = 2 * Math.PI * s * R;
    dx = [dx - W, dx, dx + W].reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
  }
  const e = dx * east[0] + dz * east[1];
  const n = dx * north[0] + dz * north[1];
  const alt = Math.atan2(target.yKm, Math.hypot(e, n)) / DEG;
  const az = (((Math.atan2(e, n) / DEG) % 360) + 360) % 360;
  return { alt, az, distanceKm: Math.hypot(e, n, target.yKm), groundKm: Math.hypot(dx, dz) };
}
const angDiff = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);

const MATCH = [0, 45, -45];
const OBSERVERS = [{ lat: 51.5, lon: -0.1 }, { lat: -24.9, lon: 152.4 }, { lat: 35, lon: 139.7 }, { lat: -33.9, lon: -70.6 }, { lat: 20, lon: 170 }, { lat: -60, lon: -175 }];
const GROUNDS = [{ lat: 10, lon: 60 }, { lat: -20, lon: -160 }, { lat: 22, lon: 179 }, { lat: -5, lon: 100 }, { lat: 40, lon: -30 }];
const params = (model: FlatModelId, ml: number): FlatParams => flatParams({ model, matchLatDeg: ml });

describe("flat ground: the Sun and the Moon on each map follow the sub-point rule (oracle in km on the plane)", () => {
  for (const model of FLAT_MODEL_IDS) {
    it(`${model}: flatSunViewFor and flatMoonViewFor equal the oracle's alt, azimuth and distance, at three scales`, () => {
      for (const ml of MATCH) {
        const P = params(model, ml);
        const s = FLAT_MODELS[model].scaleOf(ml);
        const moonH = resolveMoonParams(P).moonHeightKm;
        for (const obs of OBSERVERS) {
          for (const g of GROUNDS) {
            // the observer's sheet matters on the bi-polar map: skip an observer right on the equator
            const sun = flatSunViewFor(obs, g, P);
            const want = oracleView(model, s, obs, { xz: mapKm(model, s, g.lat, g.lon), yKm: P.sunHeightKm });
            expect(sun.altDeg, `${model} ${ml} sun alt`).toBeCloseTo(want.alt, 6);
            expect(angDiff(sun.azDeg, want.az), `${model} ${ml} sun az`).toBeLessThan(1e-6);
            expect(sun.distanceKm / want.distanceKm).toBeCloseTo(1, 9);
            expect(sun.groundDistanceKm / want.groundKm).toBeCloseTo(1, 9);
            const moon = flatMoonViewFor(obs, g, { lat: 0, lon: 0 }, P);
            const wantM = oracleView(model, s, obs, { xz: mapKm(model, s, g.lat, g.lon), yKm: moonH });
            expect(moon.altDeg, `${model} ${ml} moon alt`).toBeCloseTo(wantM.alt, 6);
            expect(angDiff(moon.azDeg, wantM.az), `${model} ${ml} moon az`).toBeLessThan(1e-6);
            expect(moon.distanceKm / wantM.distanceKm).toBeCloseTo(1, 9);
          }
        }
      }
    });
  }
  it("the Sun's and the Moon's scene positions are the map point at their own height (km stay km)", () => {
    for (const model of FLAT_MODEL_IDS) {
      const P = params(model, 45);
      const s = FLAT_MODELS[model].scaleOf(45);
      const t = Date.UTC(2026, 5, 1, 3);
      const pos = flatSunPosition(t, P);
      expect(pos[1] * R).toBeCloseTo(P.sunHeightKm, 6);
      const mp = flatMoonPosition(t, P);
      expect(mp[1] * R).toBeCloseTo(resolveMoonParams(P).moonHeightKm, 6);
      expect(Math.hypot(pos[0], pos[2])).toBeLessThan(10 * s + 4);
    }
  });
  it("on the rectangle the body nearest across the seam is the one in view: an observer at 170 E sees a body at 170 W to the east, 20 degrees of longitude away", () => {
    const P = params("periodic", 0);
    const v = flatSunViewFor({ lat: 0, lon: 170 }, { lat: 0, lon: -170 }, P);
    expect(angDiff(v.azDeg, 90)).toBeLessThan(1e-9);
    expect(v.groundDistanceKm).toBeCloseTo(20 * DEG * R, 6); // s = 1 at the Equator match
    const far = flatSunViewFor({ lat: 0, lon: 170 }, { lat: 0, lon: -10 }, P);
    expect(far.groundDistanceKm).toBeCloseTo(180 * DEG * R, 6);
  });
  it("the infinite plane and the monopole give identical numbers; so does leaving the model out", () => {
    for (const obs of OBSERVERS) {
      for (const g of GROUNDS) {
        const a = flatSunViewFor(obs, g, params("monopole", 0));
        expect(flatSunViewFor(obs, g, params("plane", 0))).toEqual(a);
        expect(flatSunViewFor(obs, g, flatParams({ matchLatDeg: 0 }))).toEqual(a);
        const m = flatMoonViewFor(obs, g, { lat: 3, lon: 4 }, params("monopole", 0));
        expect(flatMoonViewFor(obs, g, { lat: 3, lon: 4 }, params("plane", 0))).toEqual(m);
      }
    }
  });
});

describe("flat ground: the stars", () => {
  const t = Date.UTC(2026, 5, 1, 12);
  const STARS: [number, number][] = [[37.95456, 89.26411], [317.19, -88.956], [101.287, -16.716], [213.9, 19.18], [279.23, 38.78], [186.65, -63.1]];
  const starTarget = (model: FlatModelId, s: number, P: FlatParams, ra: number, dec: number) => {
    const p = precessFromJ2000(ra, dec, t);
    const lon = p.raDeg - gmstDeg(t);
    const apex = P.starApexHeightKm;
    if (model === "periodic") return { xz: mapKm(model, s, p.decDeg, lon), yKm: apex };
    // dome: apex * sqrt(1 - (rho / (pi s R))^2), rho the distance from the star's own centre; the dome's rim is that of the monopole (the height is ours)
    const rho = s * R * (model === "bipolar" && p.decDeg < 0 ? 90 + p.decDeg : 90 - p.decDeg) * DEG;
    return { xz: mapKm(model, s, p.decDeg, lon), yKm: apex * Math.sqrt(Math.max(0, 1 - (rho / (Math.PI * s * R)) ** 2)) };
  };
  for (const model of FLAT_MODEL_IDS) {
    it(`${model}: flatStarView equals the oracle (positions through each map, height through the dome or the ceiling)`, () => {
      for (const ml of MATCH) {
        const P = params(model, ml);
        const s = FLAT_MODELS[model].scaleOf(ml);
        for (const obs of OBSERVERS) {
          for (const [ra, dec] of STARS) {
            const v = flatStarView(ra, dec, obs, t, P);
            const w = oracleView(model, s, obs, starTarget(model, s, P, ra, dec));
            expect(v.altDeg, `${model} ${ml} ${ra},${dec} alt`).toBeCloseTo(w.alt, 6);
            expect(angDiff(v.azDeg, w.az)).toBeLessThan(1e-6);
            expect(v.distanceKm / w.distanceKm).toBeCloseTo(1, 9);
          }
        }
      }
    });
  }
  it("monopole, plane and an unset model give the same star positions to the last digit", () => {
    for (const [ra, dec] of STARS) {
      const a = flatStarPosition(ra, dec, t, params("monopole", 45));
      expect(flatStarPosition(ra, dec, t, params("plane", 45))).toEqual(a);
      expect(flatStarPosition(ra, dec, t, flatParams({ matchLatDeg: 45 }))).toEqual(a);
    }
  });
  it("bi-polar: northern stars circle the north centre and southern stars the south centre, a day apart they are back where they were", () => {
    const P = params("bipolar", 0);
    const s = FLAT_MODELS.bipolar.scaleOf(0);
    const rh = s * (Math.PI / 2);
    for (const [ra, dec] of [[101.287, -16.716], [213.9, 19.18]] as [number, number][]) {
      const a = flatStarPosition(ra, dec, t, P);
      const centre = dec < 0 ? rh : -rh;
      const radius = Math.hypot(a[0] - centre, a[2]);
      for (let h = 1; h < 24; h += 5) {
        const b = flatStarPosition(ra, dec, t + h * 3600_000, P);
        expect(Math.hypot(b[0] - centre, b[2])).toBeCloseTo(radius, 6); // a circle about its own centre (precession moves the declination a hair in a day)
        expect(b[1]).toBeCloseTo(a[1], 5); // at one height
      }
    }
  });
  it("rectangle: a star drifts west along its parallel at s * 15 degrees an hour and keeps its latitude and height", () => {
    const P = params("periodic", 60);
    const s = FLAT_MODELS.periodic.scaleOf(60);
    const a = flatStarPosition(213.9, 19.18, t, P);
    const b = flatStarPosition(213.9, 19.18, t + 3600_000, P);
    expect(b[2]).toBeCloseTo(a[2], 6);
    expect(b[1]).toBeCloseTo(a[1], 12);
    const dx = b[0] - a[0];
    const wrapped = dx - 2 * Math.PI * s * Math.round(dx / (2 * Math.PI * s));
    expect(wrapped).toBeCloseTo(-s * 15.04107 * DEG, 4); // the sidereal rate, westward
  });
});

describe("flat ground: the points the stars turn round", () => {
  it("monopole and plane have one (the centre), bi-polar two (north first), the rectangle none; flatAxisView picks the observer's own", () => {
    const o = { lat: 40, lon: 10 };
    expect(flatAxes(o, params("monopole", 0)).map((a) => a.pole)).toEqual(["north"]);
    expect(flatAxes(o, params("plane", 0)).map((a) => a.pole)).toEqual(["north"]);
    expect(flatAxes(o, params("bipolar", 0)).map((a) => a.pole)).toEqual(["north", "south"]);
    expect(flatAxes(o, params("periodic", 0))).toEqual([]);
    const N = flatAxes({ lat: 40, lon: 10 }, params("bipolar", 0));
    expect(flatAxisView({ lat: 40, lon: 10 }, params("bipolar", 0))).toEqual(N[0]!.view);
    const S = flatAxes({ lat: -40, lon: 10 }, params("bipolar", 0));
    expect(flatAxisView({ lat: -40, lon: 10 }, params("bipolar", 0))).toEqual(S[1]!.view);
  });
  it("from the observer's own hemisphere the bi-polar pivot is where the monopole's would be (same distance and elevation); the other centre is lower and further", () => {
    const own = flatAxes({ lat: 40, lon: 10 }, params("bipolar", 0));
    const mono = flatAxisView({ lat: 40, lon: 10 }, params("monopole", 0));
    expect(own[0]!.view.altDeg).toBeCloseTo(mono.altDeg, 9);
    expect(own[0]!.view.distanceKm).toBeCloseTo(mono.distanceKm, 6);
    expect(own[1]!.view.altDeg).toBeLessThan(own[0]!.view.altDeg);
    expect(own[1]!.view.distanceKm).toBeGreaterThan(own[0]!.view.distanceKm);
  });
  it("the pivot is the centre of the trails: a north star's direction circles the north pivot's elevation on the bi-polar map as it does on the monopole", () => {
    const o = { lat: 50, lon: 0 };
    const t = Date.UTC(2026, 5, 1, 12);
    const a = flatAxes(o, params("bipolar", 0))[0]!.view;
    const polaris = flatStarView(37.95456, 89.26411, o, t, params("bipolar", 0));
    expect(Math.abs(polaris.altDeg - a.altDeg)).toBeLessThan(1); // Polaris is 0.74 degrees of declination off the centre, about 80 km on the map
  });
});

describe("flat ground: the edge of each map for the Earth's occlusion", () => {
  const above = (x: number, z: number): [number, number, number] => [x, 1, z];
  const below = (x: number, z: number): [number, number, number] => [x, -1, z];
  it("monopole: inside the rim hides, outside does not; the same as before at k = 1", () => {
    expect(earthOcclusion(above(0, 1), below(0, 1), 1)).toBe(1);
    expect(earthOcclusion(above(0, 4), below(0, 4), 1)).toBe(0);
    expect(earthOcclusion(above(0, 1), below(0, 1), 1, 0.5)).toBe(1);
    expect(earthOcclusion(above(0, 2), below(0, 2), 1, 0.5)).toBe(0);
  });
  it("infinite plane: no rim, so anything that crosses the plane is hidden, however far out", () => {
    expect(earthOcclusion(above(0, 50), below(0, 50), 1, 1, "plane")).toBe(1);
    expect(mapCoverage(1e6, 1e6, "plane", 0.6)).toBe(1);
  });
  it("bi-polar: inside either disc hides, the gap between them and beyond do not", () => {
    const rh = Math.PI / 2;
    expect(earthOcclusion(above(-rh, 0.5), below(-rh, 0.5), 1, 1, "bipolar")).toBe(1);
    expect(earthOcclusion(above(rh, 0.5), below(rh, 0.5), 1, 1, "bipolar")).toBe(1);
    expect(earthOcclusion(above(0, 1.2), below(0, 1.2), 1, 1, "bipolar")).toBe(0); // between the discs, off the touching point
    expect(earthOcclusion(above(0, 0.01), below(0, 0.01), 1, 1, "bipolar")).toBeCloseTo(0.5, 1); // at the touching point itself both rims are there: the half-way of the ramp
    expect(earthOcclusion(above(-4 * rh, 0), below(-4 * rh, 0), 1, 1, "bipolar")).toBe(0);
  });
  it("rectangle: inside the strip hides, past the sides or the top and bottom does not", () => {
    expect(earthOcclusion(above(3, 1), below(3, 1), 1, 1, "periodic")).toBe(1);
    expect(earthOcclusion(above(-3, -1), below(-3, -1), 1, 1, "periodic")).toBe(1);
    expect(earthOcclusion(above(3.5, 0), below(3.5, 0), 1, 1, "periodic")).toBe(0);
    expect(earthOcclusion(above(0, 1.7), below(0, 1.7), 1, 1, "periodic")).toBe(0);
    expect(earthOcclusion(above(1, 0), below(1, 0), 1, 0.5, "periodic")).toBe(1);
    expect(earthOcclusion(above(2, 0), below(2, 0), 1, 0.5, "periodic")).toBe(0); // half the width at s = 0.5
  });
  it("the globe side is untouched: morph 0 is the sphere whatever the map", () => {
    for (const id of FLAT_MODEL_IDS) expect(earthOcclusion([0, 0, 5], [0, 0, -5], 0, 1, id)).toBe(1);
  });
});

describe("flat ground: the model is read from the parameters, not assumed", () => {
  it("flatGround reports the registry's scale and the right number of pivots", () => {
    expect(flatGround(params("periodic", 60)).s).toBeCloseTo(0.5, 12);
    expect(flatGround(flatParams({})).s).toBe(1);
    expect(flatGround({ ...flatParams({ matchLatDeg: 0 }), discK: 0.8 }).s).toBe(0.8);
    expect(flatGround(params("bipolar", 0)).pivots(flatParams()).length).toBe(2);
  });
});
