// ARCHITECTURE 6.11.5 (D61): the engine's CPU twin of the earth shader's map targets. The shader and these functions must agree; the endpoints are pinned here:
//   t = 0 is the globe, t = 1 is exactly the map's own point (toPlane at the scale), and the monopole's morph is today's, bit for bit.
import { describe, expect, it } from "vitest";
import { FLAT_MODELS } from "../src/core/flat-models";
import { surfacePointK } from "../src/core/flights";
import { axisScale, bakeTargets, boundsOf, extentKind, isUmbrellaMap, mapSurfacePoint, pickMapPlane, umbrellaScale } from "../src/engine/flatMap";
import { mapModelRadius, morphPosition } from "../src/engine/morph";
import { pickSurface } from "../src/engine/picking";

const PLACES = [
  { lat: 90, lon: 0 },
  { lat: 51.5, lon: -0.1 },
  { lat: 0, lon: 90 },
  { lat: -33.9, lon: 151.2 },
  { lat: -33.4, lon: -70.7 },
  { lat: -90, lon: 0 },
  { lat: 10, lon: 179.9 },
  { lat: -10, lon: -179.9 },
];
const SCALES = [1, 2 / Math.PI, 0.3];
const near = (a: number, b: number, d = 1e-9): void => expect(Math.abs(a - b)).toBeLessThan(d);

describe("the engine's flat-map surface (6.11.5)", () => {
  it("the monopole (null) and the plane are today's morph: no offset at any t", () => {
    for (const s of SCALES) {
      for (const p of PLACES) {
        for (const t of [0, 0.25, 0.5, 1]) {
          const today = surfacePointK(p.lat, p.lon, t, s);
          const a = mapSurfacePoint(p.lat, p.lon, t, null, s);
          const b = mapSurfacePoint(p.lat, p.lon, t, FLAT_MODELS.plane, s);
          // the same surface as core's CPU twin to the last digit but one (two formulas for the same umbrella); and the plane is the monopole to the bit
          for (const q of [a, b]) {
            near(q.x, today[0], 1e-14);
            near(q.y, today[1], 1e-14);
            near(q.z, today[2], 1e-14);
          }
          expect(b.x).toBe(a.x);
          expect(b.y).toBe(a.y);
          expect(b.z).toBe(a.z);
        }
      }
    }
    expect(isUmbrellaMap(null)).toBe(true);
    expect(isUmbrellaMap(FLAT_MODELS.monopole)).toBe(true);
    expect(isUmbrellaMap(FLAT_MODELS.plane)).toBe(true);
    expect(isUmbrellaMap(FLAT_MODELS.bipolar)).toBe(false);
    expect(isUmbrellaMap(FLAT_MODELS.periodic)).toBe(false);
  });

  it("every map: t = 0 is the unit globe, t = 1 is exactly the map's own point at its scale (both disc and rectangle, both bi-polar sheets, the seam)", () => {
    for (const id of ["bipolar", "periodic"] as const) {
      const m = FLAT_MODELS[id];
      for (const matchLat of [0, 45, -45, 70]) {
        const s = m.scaleOf(matchLat);
        for (const p of PLACES) {
          const g = mapSurfacePoint(p.lat, p.lon, 0, m, s);
          near(Math.hypot(g.x, g.y, g.z), 1);
          const globe = morphPosition(p.lat, p.lon, 0);
          near(g.x, globe.x);
          near(g.y, globe.y);
          near(g.z, globe.z);
          const f = mapSurfacePoint(p.lat, p.lon, 1, m, s);
          const want = m.toPlane(p.lat, p.lon, s);
          near(f.x, want.x);
          near(f.z, want.z);
          expect(f.y).toBeCloseTo(0, 12);
        }
      }
    }
  });

  it("between: the surface moves continuously from the globe to the map (no jump between t = 0.99 and 1)", () => {
    const m = FLAT_MODELS.periodic;
    const s = m.scaleOf(0);
    for (const p of PLACES) {
      const a = mapSurfacePoint(p.lat, p.lon, 0.99, m, s);
      const b = mapSurfacePoint(p.lat, p.lon, 1, m, s);
      expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(0.2);
    }
  });

  it("the slide from one map to another: blend 0 is the first map, 1 the second, and in between a straight mix", () => {
    const a = FLAT_MODELS.periodic;
    const b = FLAT_MODELS.bipolar;
    const s = 0.7;
    for (const p of PLACES) {
      const at = (u: number) => mapSurfacePoint(p.lat, p.lon, 1, b, s, undefined, a, u);
      const from = mapSurfacePoint(p.lat, p.lon, 1, a, s);
      const to = mapSurfacePoint(p.lat, p.lon, 1, b, s);
      near(at(0).x, from.x);
      near(at(0).z, from.z);
      near(at(1).x, to.x);
      near(at(1).z, to.z);
      near(at(0.5).x, (from.x + to.x) / 2);
      near(at(0.5).z, (from.z + to.z) / 2);
    }
  });

  it("the scale is linear in each axis: the rectangle's x scales with s and its z does not; the discs scale both (so one baking serves every scale)", () => {
    const [px, pz] = axisScale(FLAT_MODELS.periodic, 0.4);
    near(px, 0.4);
    near(pz, 1);
    for (const id of ["monopole", "bipolar", "plane"] as const) {
      const [x, z] = axisScale(FLAT_MODELS[id], 0.4);
      near(x, 0.4);
      near(z, 0.4);
    }
    // ... and it is exact for every place, not only the probe
    for (const id of ["bipolar", "periodic"] as const) {
      const m = FLAT_MODELS[id];
      const [sx, sz] = axisScale(m, 0.55);
      for (const p of PLACES) {
        const one = m.toPlane(p.lat, p.lon, 1);
        const s = m.toPlane(p.lat, p.lon, 0.55);
        near(one.x * sx, s.x);
        near(one.z * sz, s.z);
      }
    }
    expect(umbrellaScale(FLAT_MODELS.periodic, 0.4)).toBe(1);
    expect(umbrellaScale(FLAT_MODELS.bipolar, 0.4)).toBe(0.4);
    expect(umbrellaScale(null, 0.4)).toBe(0.4);
  });

  it("baked targets: float32 mesh angles land on the right side (the seam's -PI is the west edge, the equator's two copies are on different discs)", () => {
    const f32 = (v: number): number => Math.fround(v);
    // colatitude 0, PI/2 (twice: the cut), PI; longitude -PI, 0, PI, all through float32 as the mesh stores them
    const colat = [0, f32(Math.PI / 2), f32(Math.PI / 2), f32(Math.PI), f32(Math.PI / 2), f32(Math.PI / 2)];
    const lon = [f32(-Math.PI), 0, 0, f32(Math.PI), f32(-Math.PI), f32(Math.PI)];
    const south = (i: number): boolean => i === 2;
    const per = bakeTargets(FLAT_MODELS.periodic, colat, lon);
    near(per[0]!, -Math.PI, 1e-6); // the west edge, not the east
    near(per[6]!, Math.PI, 1e-6);
    near(per[8]!, -Math.PI, 1e-6);
    near(per[10]!, Math.PI, 1e-6);
    const bip = bakeTargets(FLAT_MODELS.bipolar, colat, lon, south);
    // the equator's first copy is the northern disc, the second the southern one (x = -r and x = +r about their centres)
    expect(bip[2]).toBeLessThan(0);
    expect(bip[4]).toBeGreaterThan(0);
    // the same place, two copies, one on each disc: they are 2 radii apart at lon 0
    near(bip[4]! - bip[2]!, Math.PI, 1e-6);
  });

  it("bounds and picking: the rectangle is wider than it is deep; a pick is the map's own inverse, null outside it", () => {
    const m = FLAT_MODELS.periodic;
    const s = 0.8;
    const colat: number[] = [];
    const lon: number[] = [];
    for (let j = 0; j <= 8; j++) for (let i = 0; i <= 16; i++) {
      colat.push((j / 8) * Math.PI);
      lon.push(-Math.PI + (i / 16) * 2 * Math.PI);
    }
    const t = bakeTargets(m, colat, lon);
    const [sx, sz] = axisScale(m, s);
    const b = boundsOf(t, sx, sz);
    near(b.cx, 0, 1e-6);
    near(b.cz, 0, 1e-6);
    near(b.radius, Math.hypot(Math.PI * s, Math.PI / 2), 1e-5);
    const p = pickMapPlane(m, 0.5, 0.3, s)!;
    near(p.lat, -0.3 * (180 / Math.PI), 1e-9);
    near(p.lon, (0.5 / s) * (180 / Math.PI), 1e-9);
    expect(pickMapPlane(m, 4, 0, s)).toBeNull();
    expect(pickMapPlane(m, 0, 2, s)).toBeNull();
    // through the ray: from above the plane
    const hit = pickSurface({ x: 0.5, y: 5, z: 0.3 }, { x: 0, y: -1, z: 0 }, 1, s, m)!;
    near(hit.lat, p.lat, 1e-9);
    expect(pickSurface({ x: 9, y: 5, z: 0 }, { x: 0, y: -1, z: 0 }, 1, s, m)).toBeNull();
    // the monopole's ray pick is unchanged
    const d = pickSurface({ x: 0, y: 5, z: 0 }, { x: 0, y: -1, z: 0 }, 1, 1, null)!;
    near(d.lat, 90, 1e-9);
  });

  it("framing: the model's radius at t = 1 is the way to the far end of the map; at t = 0 it is the globe's", () => {
    expect(mapModelRadius(0, 1, { cx: 0, cz: 0, radius: 3.5 })).toBe(1);
    expect(mapModelRadius(1, 2, { cx: 0, cz: 0, radius: 3.5 })).toBe(3.5);
    expect(mapModelRadius(1, 2, { cx: 1, cz: 0, radius: 3.5 })).toBe(4.5);
    expect(extentKind(FLAT_MODELS.bipolar)).toBe("two-discs");
    expect(extentKind(FLAT_MODELS.periodic)).toBe("strip");
    expect(extentKind(FLAT_MODELS.plane)).toBe("open");
    expect(extentKind(FLAT_MODELS.monopole)).toBe("disc");
  });
});
