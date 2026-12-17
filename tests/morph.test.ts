import { describe, expect, it } from "vitest";
import { morphFrame, morphPosition, morphRadius } from "../src/engine/morph";

const HB = { lat: -25.2876, lon: 152.7694 };
const near = (a: number, b: number, eps = 2e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);
const dot = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a: { x: number; y: number; z: number }) => Math.hypot(a.x, a.y, a.z);
const cross = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

describe("morph golden values (ARCHITECTURE 4.6, Hervey Bay)", () => {
  it("t = 0 is the unit sphere point and its normal", () => {
    const f = morphFrame(HB.lat, HB.lon, 0);
    near(f.position.x, 0.413726);
    near(f.position.y, -0.427162);
    near(f.position.z, -0.803967);
    near(f.up.x, 0.413726);
    near(f.up.y, -0.427162);
    near(f.up.z, -0.803967);
  });
  it("t = 0.5 is the half-unrolled surface", () => {
    const f = morphFrame(HB.lat, HB.lon, 0.5);
    near(f.position.x, 0.773058);
    near(f.position.y, -0.429638);
    near(f.position.z, -1.502234);
    near(f.up.x, 0.386529);
    near(f.up.y, 0.535181);
    near(f.up.z, -0.751117);
  });
  it("t = 1 is the disc point, 12,819 km from the centre, with up = +Y", () => {
    const f = morphFrame(HB.lat, HB.lon, 1);
    near(f.position.x, 0.920704);
    near(f.position.y, 0);
    near(f.position.z, -1.789146);
    near(f.up.x, 0);
    near(f.up.y, 1);
    near(f.up.z, 0);
    near(Math.hypot(f.position.x, f.position.z) * 6371.0088, 12819, 1);
  });
});

describe("morph invariants", () => {
  const places: Array<[number, number]> = [[-25.29, 152.77], [51.5, -0.12], [0, 0], [-33.87, 151.21], [70, -150], [89.9, 10], [-89.9, 10], [-60, 120]];
  const ts = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
  for (const [lat, lon] of places) {
    it(`frames at ${lat},${lon} stay orthonormal and right-handed for every t`, () => {
      for (const t of ts) {
        const f = morphFrame(lat, lon, t);
        near(len(f.east), 1, 1e-9);
        near(len(f.north), 1, 1e-9);
        near(len(f.up), 1, 1e-9);
        near(dot(f.east, f.north), 0, 1e-9);
        near(dot(f.east, f.up), 0, 1e-9);
        near(dot(f.north, f.up), 0, 1e-9);
        near(dot(cross(f.east, f.north), f.up), 1, 1e-9); // east x north = up
      }
    });
  }
  it("pole to rim distance along a meridian is PI at every t (meridian arc length preserved)", () => {
    for (const t of ts) {
      let total = 0;
      let prev = morphPosition(90, 20, t);
      const n = 4000;
      for (let i = 1; i <= n; i++) {
        const p = morphPosition(90 - (i / n) * 180, 20, t);
        total += Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
        prev = p;
      }
      near(total, Math.PI, 2e-3);
    }
  });
  it("north points toward the pole: moving north along the meridian moves along the north vector", () => {
    for (const t of [0, 0.4, 1]) {
      const p0 = morphPosition(20, 33, t);
      const p1 = morphPosition(20.01, 33, t);
      const f = morphFrame(20, 33, t);
      const d = { x: p1.x - p0.x, y: p1.y - p0.y, z: p1.z - p0.z };
      expect(dot(d, f.north) / len(d)).toBeGreaterThan(0.999999);
    }
  });
  it("east matches increasing longitude", () => {
    for (const t of [0, 0.4, 1]) {
      const p0 = morphPosition(-30, 40, t);
      const p1 = morphPosition(-30, 40.01, t);
      const f = morphFrame(-30, 40, t);
      const d = { x: p1.x - p0.x, y: p1.y - p0.y, z: p1.z - p0.z };
      expect(dot(d, f.east) / len(d)).toBeGreaterThan(0.99999);
    }
  });
  it("the radius about the origin matches the table: 1.000, 1.794, 2.500, 2.975, 3.142", () => {
    near(morphRadius(0), 1, 1e-6);
    near(morphRadius(0.25), 1.794, 2e-3);
    near(morphRadius(0.5), 2.5, 2e-3);
    near(morphRadius(0.75), 2.975, 2e-3);
    near(morphRadius(1), Math.PI, 1e-6);
  });
  it("is smooth near t = 1 (no singularity at a = 0)", () => {
    const a = morphPosition(-25, 150, 1);
    const b = morphPosition(-25, 150, 1 - 1e-7);
    near(a.x, b.x, 1e-6);
    near(a.y, b.y, 1e-6);
    near(a.z, b.z, 1e-6);
  });
});
