import { describe, expect, it } from "vitest";
import { shadowAt } from "../src/core/eclipse";
import { eclipseById, greatestMs } from "../src/core/eclipses";
import { moonSceneDirection } from "../src/core/moon";
import { gmstDeg } from "../src/core/time";
import { DIAGRAM_AXIAL_RE, SCENE_RE_KM, coneRadius, equatorialToScene, outsideGeometry } from "../src/demos/lunar-eclipse/geometry";

const E = eclipseById("2025-09-07")!;
const t = greatestMs(E);
const s = shadowAt(t, { enlargement: 0.01, deltaTSeconds: E.deltaTSeconds });
const gm = gmstDeg(t);
const len = (v: readonly number[]): number => Math.hypot(v[0]!, v[1]!, v[2]!);

describe("outside view geometry (Earth radii, Earth-fixed scene frame)", () => {
  it("the Moon's drawn direction at true scale is the core's own Moon direction", () => {
    const g = outsideGeometry(s, gm, 1);
    const d = moonSceneDirection(t);
    const m = g.moon;
    const L = len(m);
    expect(Math.abs(m[0] / L - d[0])).toBeLessThan(2e-3);
    expect(Math.abs(m[1] / L - d[1])).toBeLessThan(2e-3);
    expect(Math.abs(m[2] / L - d[2])).toBeLessThan(2e-3);
    // about 60 Earth radii away
    expect(L).toBeGreaterThan(55);
    expect(L).toBeLessThan(65);
  });
  it("the diagram shortens only the length: the offset from the axis and every width are the same at e = 0 and e = 1", () => {
    const a = outsideGeometry(s, gm, 0);
    const b = outsideGeometry(s, gm, 1);
    expect(a.axialDrawn).toBeCloseTo(DIAGRAM_AXIAL_RE, 9);
    expect(b.axialDrawn).toBeCloseTo(b.axialTrue, 9);
    expect(a.offset).toBeCloseTo(b.offset, 9);
    expect(a.umbraAtMoon).toBeCloseTo(b.umbraAtMoon, 12);
    expect(a.penumbraAtMoon).toBeCloseTo(b.penumbraAtMoon, 12);
    // the Moon's distance from the axis, measured in the drawing, is the same number
    for (const g of [a, b]) {
      const along = g.moon[0] * g.axis[0] + g.moon[1] * g.axis[1] + g.moon[2] * g.axis[2];
      expect(along).toBeCloseTo(g.axialDrawn, 6);
      expect(Math.sqrt(Math.max(0, g.moon[0] ** 2 + g.moon[1] ** 2 + g.moon[2] ** 2 - along * along))).toBeCloseTo(g.offset, 6);
    }
  });
  it("the umbra at the Moon is 0.74 Earth radii wide (4,735 km), the penumbra about 1.28, and the cones are straight lines between", () => {
    const g = outsideGeometry(s, gm, 0);
    expect(g.umbraAtMoon * SCENE_RE_KM).toBeGreaterThan(4600);
    expect(g.umbraAtMoon * SCENE_RE_KM).toBeLessThan(4850);
    expect(g.umbraAtMoon).toBeGreaterThan(0.72);
    expect(g.umbraAtMoon).toBeLessThan(0.76);
    expect(g.penumbraAtMoon).toBeGreaterThan(1.2);
    expect(g.penumbraAtMoon).toBeLessThan(1.35);
    expect(coneRadius(g.umbraAtEarth, g.umbraAtMoon, g.axialDrawn, 0)).toBeCloseTo(g.umbraAtEarth, 12);
    expect(coneRadius(g.umbraAtEarth, g.umbraAtMoon, g.axialDrawn, g.axialDrawn)).toBeCloseTo(g.umbraAtMoon, 12);
    // the enlarged Earth is the start of both cones (about 1.01 Earth radii, for the equatorial radius and 1%)
    expect(g.umbraAtEarth).toBeGreaterThan(1.0);
    expect(g.umbraAtEarth).toBeLessThan(1.03);
    expect(g.penumbraAtEarth).toBeGreaterThan(1.0);
    expect(g.penumbraAtEarth).toBeLessThan(1.03);
  });
  it("at true scale the umbra's tip is about 217 Earth radii behind the Earth, well past the Moon", () => {
    const g = outsideGeometry(s, gm, 1);
    expect(g.umbraTipDrawn).toBeGreaterThan(200);
    expect(g.umbraTipDrawn).toBeLessThan(230);
    expect(g.umbraTipDrawn).toBeGreaterThan(g.axialDrawn + 100);
  });
  it("the Sun's direction is the opposite of the axis, a unit vector, and the equatorial-to-scene map keeps lengths", () => {
    const g = outsideGeometry(s, gm, 0);
    expect(len(g.axis)).toBeCloseTo(1, 12);
    expect(g.sunDir[0] + g.axis[0]).toBeCloseTo(0, 12);
    expect(len(equatorialToScene([3, 4, 12], 37))).toBeCloseTo(13, 9);
  });
});
