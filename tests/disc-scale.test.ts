import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { surfacePointK, matchScale } from "../src/core/flights";
import { pickDisc, pickSurface } from "../src/engine/picking";
import { rayHitsEarth } from "../src/engine/stage";

// Demo 4 (ARCHITECTURE 6.4.2): the Earth vertex shader scales x and z by mix(1, k, morph). This ports the shader's position maths and checks it against
// core's CPU twin, so a drift in either one fails here.
const DEG = Math.PI / 180;
function shaderPosition(latDeg: number, lonDeg: number, morph: number, k: number): [number, number, number] {
  const c = (90 - latDeg) * DEG;
  const lon = lonDeg * DEG;
  const a = (1 - morph) * c;
  const sa = Math.sin(a);
  const ca = Math.cos(a);
  const sinc = Math.abs(a) < 1e-4 ? 1 - (a * a) / 6 : sa / a;
  const omc = Math.abs(a) < 1e-4 ? a * 0.5 : (1 - ca) / a;
  const rho = c * sinc;
  const rh = [Math.sin(lon), 0, Math.cos(lon)];
  const ds = 1 * (1 - morph) + k * morph;
  return [rho * rh[0]! * ds, 1 - morph - c * omc, rho * rh[2]! * ds];
}

describe("the disc scale in the vertex shader", () => {
  it("matches core's surfacePointK at three vertices, three scales, three morphs", () => {
    const places: [number, number][] = [[-33.9, 151.2], [51.5, -0.1], [-70, 20]];
    for (const k of [1, matchScale(0), 0.19]) {
      for (const t of [0, 0.5, 1]) {
        for (const [lat, lon] of places) {
          const sp = shaderPosition(lat, lon, t, k);
          const cp = surfacePointK(lat, lon, t, k);
          expect(sp[0]).toBeCloseTo(cp[0], 9);
          expect(sp[1]).toBeCloseTo(cp[1], 9);
          expect(sp[2]).toBeCloseTo(cp[2], 9);
        }
      }
    }
  });
  it("at morph 0 the globe is untouched by k", () => {
    expect(shaderPosition(10, 20, 0, 0.19)).toEqual(shaderPosition(10, 20, 0, 1));
  });
  it("the shader source applies the scale to x and z and to the normal", () => {
    const src = readFileSync("src/engine/earth.ts", "utf8");
    expect(src).toMatch(/uniform float uDiscScale;/);
    expect(src).toMatch(/float ds = mix\(1\.0, uDiscScale, uMorph\);/);
    expect(src).toMatch(/pos\.xz \*= ds;/);
    expect(src).toMatch(/vN = normalize\(vec3\(sa \* rh\.x \/ ds, ca, sa \* rh\.z \/ ds\)\);/);
    expect(src).toMatch(/uDiscScale: \{ value: 1 \}/);
  });
});

describe("picking and hit tests on a scaled disc", () => {
  it("a ray at the disc's own scaled point picks that place back", () => {
    const k = matchScale(0);
    for (const [lat, lon] of [[-33.9, 151.2], [51.5, -0.1], [10, -100]] as [number, number][]) {
      const p = surfacePointK(lat, lon, 1, k);
      const got = pickDisc({ x: p[0], y: 6, z: p[2] }, { x: 0, y: -1, z: 0 }, k);
      expect(got).not.toBeNull();
      expect(got!.lat).toBeCloseTo(lat, 6);
      expect(got!.lon).toBeCloseTo(lon, 6);
    }
  });
  it("the scaled disc ends at PI * k", () => {
    const k = 0.4;
    expect(pickDisc({ x: Math.PI * k * 0.99, y: 5, z: 0 }, { x: 0, y: -1, z: 0 }, k)).not.toBeNull();
    expect(pickDisc({ x: Math.PI * k * 1.02, y: 5, z: 0 }, { x: 0, y: -1, z: 0 }, k)).toBeNull();
    expect(pickSurface({ x: 2, y: 5, z: 0 }, { x: 0, y: -1, z: 0 }, 1, k)).toBeNull(); // 2 > PI * 0.4 = 1.26
    expect(pickSurface({ x: 2, y: 5, z: 0 }, { x: 0, y: -1, z: 0 }, 1, 1)).not.toBeNull();
  });
  it("the title-screen hit test uses the scaled radius too", () => {
    const o = { x: 2, y: 5, z: 0 };
    const d = { x: 0, y: -1, z: 0 };
    expect(rayHitsEarth(o, d, 1, 1)).toBe(true);
    expect(rayHitsEarth(o, d, 1, 0.4)).toBe(false);
  });
});
