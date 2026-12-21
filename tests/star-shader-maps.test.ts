// The star field's vertex shader places each star on the chosen map (ARCHITECTURE 6.11.9, D69/D70). This is a line-for-line port of that GLSL (src/engine/starfield.ts, starAt), pinned to the
// core's own star placement (core/flat-ground.ts), so a change to either shows up here. The oracle for the core is tests/flat-ground.test.ts.
import { describe, expect, it } from "vitest";
import { flatGround } from "../src/core/flat-ground";
import { FLAT_MODELS } from "../src/core/flat-models";
import { DEG } from "../src/core/geo";
import type { FlatParams } from "../src/contracts/core";
import { DEFAULT_FLAT_PARAMS } from "../src/core";
import { readFileSync } from "node:fs";

const PI = Math.PI;
type V3 = [number, number, number];

/** GLSL starAt(age) for FLAT, in JS. d is the unit direction of the (precessed) star: y = sin(dec), (x, z) = (cos dec sin ra, cos dec cos ra). */
function shaderStar(d: V3, age: number, kind: 0 | 1 | 2, k: number, gm: number, p: { apexKm: number; dome: boolean }, wrapObs: { x: number; on: boolean }): V3 {
  const R = 6371.0088;
  const apex = p.apexKm / R;
  const domeH = (rho: number): number => (p.dome ? apex * Math.sqrt(Math.max(0, 1 - (rho / PI) ** 2)) : apex);
  const wrapPi = (a: number): number => a - 2 * PI * Math.floor((a + PI) / (2 * PI));
  const rho = Math.acos(Math.max(-1, Math.min(1, d[1])));
  const lon = Math.atan2(d[0], d[2]);
  if (kind === 0) {
    const q: V3 = [k * rho * Math.sin(lon), domeH(rho), k * rho * Math.cos(lon)];
    // rotY(age): (c x + s z, y, -s x + c z)
    return [Math.cos(age) * q[0] + Math.sin(age) * q[2], q[1], -Math.sin(age) * q[0] + Math.cos(age) * q[2]];
  }
  const l = lon - gm + age;
  if (kind === 1) {
    const rh = k * PI * 0.5;
    if (d[1] >= 0) return [-rh + k * rho * Math.sin(l), domeH(rho), k * rho * Math.cos(l)];
    const rs = PI - rho;
    return [rh - k * rs * Math.sin(l), domeH(rs), k * rs * Math.cos(l)];
  }
  let x = k * wrapPi(l);
  if (wrapObs.on) x -= 2 * PI * k * Math.floor((x - wrapObs.x + PI * k) / (2 * PI * k));
  return [x, apex, rho - PI * 0.5];
}

const dirOf = (raDeg: number, decDeg: number): V3 => [Math.cos(decDeg * DEG) * Math.sin(raDeg * DEG), Math.sin(decDeg * DEG), Math.cos(decDeg * DEG) * Math.cos(raDeg * DEG)];
const STARS = [
  [10, 89.2],
  [37.95, 89.26],
  [120, 45],
  [200, 10],
  [310, 0.5],
  [15, -0.5],
  [250, -30],
  [300, -75],
  [191, -59.7],
  [0, -89.9],
  [179.9, 20],
  [-179.9, -20],
];

describe("the star shader's map placement equals the core's (ARCHITECTURE 6.11.9)", () => {
  for (const id of ["monopole", "bipolar", "periodic", "plane"] as const) {
    for (const matchLat of [0, 40, -50]) {
      it(`${id}, match latitude ${matchLat}: every star, at three moments of an exposure`, () => {
        const params: FlatParams = { ...DEFAULT_FLAT_PARAMS, ...(id === "monopole" ? {} : { model: id }), matchLatDeg: matchLat };
        const gr = flatGround(params);
        const k = gr.s;
        const kind = id === "bipolar" ? 1 : id === "periodic" ? 2 : 0;
        for (const gmDeg of [0, 77.7, 211]) {
          for (const ageDeg of [0, 25, 200]) {
            for (const [ra, dec] of STARS) {
              // the moment being drawn is `age` earlier: GMST was smaller by `age`, so the hour-angle longitude is larger
              const lonDeg = ra! - gmDeg + ageDeg;
              const want = gr.star(dec!, lonDeg, params);
              // disc maps: the layer carries the turn by -GMST, so the shader's point is the one at GMST = 0 turned by the layer
              const got = shaderStar(dirOf(ra!, dec!), ageDeg * DEG, kind as 0 | 1 | 2, k, gmDeg * DEG, { apexKm: params.starApexHeightKm, dome: params.starSurface === "dome" }, { x: 0, on: false });
              if (kind === 0) {
                // rotate by the layer's -GMST about Y (three's rotation.y = -g)
                const g = gmDeg * DEG;
                const gx = Math.cos(-g) * got[0] + Math.sin(-g) * got[2];
                const gz = -Math.sin(-g) * got[0] + Math.cos(-g) * got[2];
                expect(gx).toBeCloseTo(want[0], 9);
                expect(got[1]).toBeCloseTo(want[1], 9);
                expect(gz).toBeCloseTo(want[2], 9);
              } else if (id === "periodic") {
                // the seam is the same place from either side: compare modulo the map's width
                const W = 2 * PI * k;
                const dx = (got[0] - want[0]) / W;
                expect(Math.abs(dx - Math.round(dx))).toBeLessThan(1e-9);
                expect(got[1]).toBeCloseTo(want[1], 9);
                expect(got[2]).toBeCloseTo(want[2], 9);
              } else {
                expect(got[0]).toBeCloseTo(want[0], 9);
                expect(got[1]).toBeCloseTo(want[1], 9);
                expect(got[2]).toBeCloseTo(want[2], 9);
              }
            }
          }
        }
      });
    }
  }

  it("on the rectangle from the ground a star is drawn at the east-west copy nearest the observer, and that is a copy of the same point", () => {
    const k = FLAT_MODELS.periodic.scaleOf(0);
    const W = 2 * PI * k;
    for (const obsX of [-3, -1, 0, 0.4, 2.9]) {
      for (const [ra, dec] of STARS) {
        const a = shaderStar(dirOf(ra!, dec!), 0, 2, k, 1.1, { apexKm: 8000, dome: true }, { x: obsX, on: false });
        const b = shaderStar(dirOf(ra!, dec!), 0, 2, k, 1.1, { apexKm: 8000, dome: true }, { x: obsX, on: true });
        const n = (b[0] - a[0]) / W;
        expect(Math.abs(n - Math.round(n))).toBeLessThan(1e-9);
        expect(Math.abs(b[0] - obsX)).toBeLessThanOrEqual(W / 2 + 1e-9);
      }
    }
  });

  it("the source: the shader and the stage carry the map kind, the observer's x and GMST; the layer is turned only on the one-centre maps", () => {
    const sf = readFileSync("src/engine/starfield.ts", "utf8");
    expect(sf).toMatch(/uMapKind/);
    expect(sf).toMatch(/uWrapObs/);
    const st = readFileSync("src/engine/stage.ts", "utf8");
    expect(st).toMatch(/get flatSkyTurn\(\)/);
    expect(st).toMatch(/L\.skyFlat\.rotation\.set\(0, -this\.flatSkyTurn, 0\)/);
    expect(st).toMatch(/observerFromFlatSky\(lat, lon, this\.flatSkyTurn/);
  });
});
