import { describe, expect, it } from "vitest";
import type { Topology } from "topojson-specification";
import land110 from "world-atlas/land-110m.json";
import land50 from "world-atlas/land-50m.json";
import { landGeometries, unwrapRing } from "../src/engine/earthTexture";

type Ring = number[][];

/** Even-odd point-in-land test over the same rings the canvas draws (unwrapped, with their 360 degree copies). */
function insideLand(geoms: ReturnType<typeof landGeometries>, lat: number, lon: number): boolean {
  let inside = false;
  const rings: Ring[] = [];
  for (const g of geoms) {
    if (g.type === "Polygon") rings.push(...(g.coordinates as Ring[]));
    else if (g.type === "MultiPolygon") for (const p of g.coordinates as Ring[][]) rings.push(...p);
  }
  for (const r of rings) {
    const pts = unwrapRing(r);
    if (!pts) continue;
    for (const off of [-360, 0, 360]) {
      let c = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const xi = pts[i]![0]! + off;
        const yi = pts[i]![1]!;
        const xj = pts[j]![0]! + off;
        const yj = pts[j]![1]!;
        if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c;
      }
      if (c) inside = !inside;
    }
  }
  return inside;
}

const CASES: Array<[string, number, number, boolean]> = [
  ["Siberia, inland", 65, 100, true],
  ["Arctic Ocean north of Siberia", 82, 100, false],
  ["Chukotka, west of the antimeridian", 66, 175, true],
  ["Chukotka, east of the antimeridian", 66, -172, true],
  ["Bering Sea", 58, -178, false],
  ["Siberian coast band, 70N 120E (land to the south of the coast)", 69, 120, true],
  ["Laptev Sea, 76N 120E", 76, 120, false],
  ["Alaska", 65, -150, true],
  ["Beaufort Sea", 76, -150, false],
  ["Greenland", 72, -40, true],
  ["Antarctica, near the pole", -85, 20, true],
  ["Antarctica, 175E side, south of the Ross Sea", -88, 175, true],
  ["Antarctica, 175W side, south of the Ross Sea", -88, -175, true],
  ["Ross Sea, an inlet at 180", -80, 178, false],
  ["Southern Ocean", -62, 20, false],
  ["Africa", 5, 20, true],
  ["Atlantic", 10, -40, false],
  ["Fiji, Viti Levu", -17.8, 178, true],
];

describe("land drawn with the antimeridian and the poles handled", () => {
  for (const [name, geoms] of [["110m", landGeometries(land110 as unknown as Topology)], ["50m", landGeometries(land50 as unknown as Topology)]] as const) {
    describe(name, () => {
      for (const [label, lat, lon, want] of CASES) {
        // the 110m set is too coarse for Fiji
        if (name === "110m" && label.startsWith("Fiji")) continue;
        it(`${label}: ${want ? "land" : "ocean"}`, () => {
          expect(insideLand(geoms, lat, lon)).toBe(want);
        });
      }
    });
  }
  it("closes a ring that circles the south pole along the pole", () => {
    const ring: Ring = [[-180, -84], [-90, -80], [0, -75], [90, -80], [179, -84], [-180, -84]];
    const out = unwrapRing(ring)!;
    expect(out.some((p) => p[1] === -90)).toBe(true);
    expect(out[out.length - 1]![0]).toBe(-180);
  });
  it("makes a ring that crosses the antimeridian continuous", () => {
    const ring: Ring = [[170, 60], [-175, 62], [-170, 66], [175, 66], [170, 60]];
    const out = unwrapRing(ring)!;
    for (let i = 1; i < out.length; i++) expect(Math.abs(out[i]![0]! - out[i - 1]![0]!)).toBeLessThan(180);
  });
});
