import { describe, expect, it } from "vitest";
import type { LatLon, Vec3 } from "../contracts/core";
import { discPoint, fromDiscPoint, fromGlobePoint, globePoint, greatCircle, greatCircleKm, morphBounds, surfaceFrame, surfaceNormal, surfacePoint, EARTH_RADIUS_KM, norm180 } from "./geo";

const HB: LatLon = { lat: -25.2876, lon: 152.7694 };
const places: LatLon[] = [HB, { lat: 0, lon: 0 }, { lat: 51.5, lon: -0.12 }, { lat: -33.87, lon: 151.21 }, { lat: 89.9, lon: 20 }, { lat: -89.9, lon: -170 }, { lat: 90, lon: 45 }, { lat: -90, lon: 0 }, { lat: 64.1, lon: -21.9 }, { lat: -0.18, lon: -78.47 }, { lat: 35, lon: 179.9 }];
const near = (a: Vec3, b: Vec3, tol = 1e-6) => [0, 1, 2].forEach((i) => expect(a[i]!, `component ${i}`).toBeCloseTo(b[i]!, -Math.log10(tol)));
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

describe("conventions (ARCHITECTURE 4.1, 4.2)", () => {
  it("+Y is north; longitude 0 faces +Z; longitude 90 E faces +X", () => {
    near(globePoint(90, 0), [0, 1, 0]);
    near(globePoint(0, 0), [0, 0, 1]);
    near(globePoint(0, 90), [1, 0, 0]);
    near(globePoint(0, 180), [0, 0, -1]);
    near(globePoint(0, -90), [-1, 0, 0]);
  });
  it("disc: north pole at the centre, equator at PI/2, south pole on the rim at PI, in the XZ plane, same direction as the globe", () => {
    near(discPoint(90, 33), [0, 0, 0]);
    expect(len(discPoint(0, 33))).toBeCloseTo(Math.PI / 2, 12);
    expect(len(discPoint(-90, 33))).toBeCloseTo(Math.PI, 12);
    near(discPoint(0, 90), [Math.PI / 2, 0, 0]);
    near(discPoint(0, 0), [0, 0, Math.PI / 2]);
    for (const p of places) {
      const g = globePoint(p.lat, p.lon);
      const d = discPoint(p.lat, p.lon);
      // same bearing from the Y axis in both models
      if (Math.abs(p.lat) < 89.9) expect(Math.atan2(g[0], g[2])).toBeCloseTo(Math.atan2(d[0], d[2]), 9);
      expect(d[1]).toBe(0);
    }
  });
  it("disc radius is true arc length from the pole: 111.19 km per degree of latitude", () => {
    expect((len(discPoint(10, 0)) - len(discPoint(11, 0))) * EARTH_RADIUS_KM).toBeCloseTo(111.195, 2);
    expect(Math.PI * EARTH_RADIUS_KM).toBeCloseTo(20015.1, 0);
  });
  it("round-trips through the inverses; the disc inverse is null beyond the rim", () => {
    for (const p of places) {
      const g = fromGlobePoint(globePoint(p.lat, p.lon));
      expect(g.lat).toBeCloseTo(p.lat, 9);
      const d = fromDiscPoint(discPoint(p.lat, p.lon))!;
      expect(d.lat).toBeCloseTo(p.lat, 9);
      if (Math.abs(p.lat) < 89.999) {
        expect(norm180(g.lon - p.lon)).toBeCloseTo(0, 9);
        expect(norm180(d.lon - p.lon)).toBeCloseTo(0, 9);
      }
    }
    expect(fromDiscPoint([0, 0, Math.PI + 0.01])).toBeNull();
    expect(fromDiscPoint([0, 0, Math.PI])).not.toBeNull();
    expect(fromGlobePoint([0, 5, 0]).lat).toBeCloseTo(90, 9); // any non-zero vector
  });
});

describe("golden values for Hervey Bay (-25.2876, 152.7694), ARCHITECTURE 4.6", () => {
  it("surfacePoint and normal at t = 0, 0.5, 1", () => {
    near(surfacePoint(HB.lat, HB.lon, 0), [0.413726, -0.427162, -0.803967]);
    near(surfaceNormal(HB.lat, HB.lon, 0), [0.413726, -0.427162, -0.803967]);
    near(surfacePoint(HB.lat, HB.lon, 0.5), [0.773058, -0.429638, -1.502234]);
    near(surfaceNormal(HB.lat, HB.lon, 0.5), [0.386529, 0.535181, -0.751117]);
    near(surfacePoint(HB.lat, HB.lon, 1), [0.920704, 0, -1.789146]);
    near(surfaceNormal(HB.lat, HB.lon, 1), [0, 1, 0]);
  });
  it("12,819 km from the disc centre; disc radius 20,015 km; rim circumference 125,759 km", () => {
    expect(len(discPoint(HB.lat, HB.lon)) * EARTH_RADIUS_KM).toBeCloseTo(12819, 0);
    expect(Math.PI * EARTH_RADIUS_KM).toBeCloseTo(20015, 0);
    expect(2 * Math.PI * Math.PI * EARTH_RADIUS_KM).toBeCloseTo(125759, 0);
  });
  it("t = 0 is exactly the globe, t = 1 exactly the disc, for every test place", () => {
    for (const p of places) {
      near(surfacePoint(p.lat, p.lon, 0), globePoint(p.lat, p.lon), 1e-9);
      near(surfacePoint(p.lat, p.lon, 1), discPoint(p.lat, p.lon), 1e-9);
    }
  });
});

describe("the morph", () => {
  const profile = (t: number, n = 4000): Vec3[] => Array.from({ length: n + 1 }, (_, i) => surfacePoint(90 - (i / n) * 180, 0, t));

  it("meridian arc length from the pole to the rim is PI at every t (the surface is only bent, never stretched)", () => {
    for (const t of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
      const pts = profile(t);
      let length = 0;
      for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1], pts[i]![2] - pts[i - 1]![2]);
      expect(length, `t=${t}`).toBeCloseTo(Math.PI, 4);
    }
  });

  it("the arc length from the pole to any latitude is the colatitude, at every t", () => {
    for (const t of [0.3, 0.6]) {
      let length = 0;
      const n = 2000;
      let prev = surfacePoint(90, 0, t);
      for (let i = 1; i <= n; i++) {
        const lat = 90 - (i / n) * 115; // down to -25
        const p = surfacePoint(lat, 0, t);
        length += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
        prev = p;
      }
      expect(length).toBeCloseTo((115 * Math.PI) / 180, 4);
    }
  });

  it("the analytic normal and north tangent match numerical derivatives of the position", () => {
    for (const t of [0, 0.2, 0.5, 0.8, 1]) {
      for (const p of places.filter((q) => Math.abs(q.lat) < 85)) {
        const h = 1e-5;
        const f = surfaceFrame(p.lat, p.lon, t);
        const dLat = (a: Vec3, b: Vec3): Vec3 => [(a[0] - b[0]) / (2 * h * (Math.PI / 180)), (a[1] - b[1]) / (2 * h * (Math.PI / 180)), (a[2] - b[2]) / (2 * h * (Math.PI / 180))];
        const north = dLat(surfacePoint(p.lat + h, p.lon, t), surfacePoint(p.lat - h, p.lon, t)); // d position / d latitude, in scene units per radian
        near(north, f.north, 1e-4); // meridian is parametrised by arc length, so this is a unit vector
        const dLon = (surfacePoint(p.lat, p.lon + h, t)[0] - surfacePoint(p.lat, p.lon - h, t)[0]) / (2 * h * (Math.PI / 180));
        // moving east changes position along E at the rate of the parallel's radius
        const rho = Math.hypot(f.origin[0], f.origin[2]);
        expect(dLon).toBeCloseTo(rho * f.east[0], 4);
      }
    }
  });

  it("frames are orthonormal and right-handed (east x north = up) at every t, including the poles; origin and normal agree with the other functions", () => {
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      for (const p of places) {
        const f = surfaceFrame(p.lat, p.lon, t);
        for (const v of [f.east, f.north, f.up]) expect(len(v)).toBeCloseTo(1, 9);
        expect(Math.abs(dot(f.east, f.north))).toBeLessThan(1e-9);
        expect(Math.abs(dot(f.east, f.up))).toBeLessThan(1e-9);
        expect(Math.abs(dot(f.north, f.up))).toBeLessThan(1e-9);
        near(cross(f.east, f.north), f.up, 1e-9);
        near(f.origin, surfacePoint(p.lat, p.lon, t), 1e-12);
        near(f.up, surfaceNormal(p.lat, p.lon, t), 1e-12);
      }
    }
  });

  it("at t=0 the frame is the usual globe frame (north points up the meridian toward +Y); at t=1 up is +Y and north points at the centre", () => {
    const g = surfaceFrame(HB.lat, HB.lon, 0);
    expect(g.north[1]).toBeGreaterThan(0);
    near(g.up, globePoint(HB.lat, HB.lon), 1e-9);
    const d = surfaceFrame(HB.lat, HB.lon, 1);
    near(d.up, [0, 1, 0], 1e-12);
    expect(dot(d.north, [-d.origin[0], 0, -d.origin[2]])).toBeGreaterThan(0);
  });

  it("morphBounds contains every point and is no larger than the sphere about the origin (1.000, 1.794, 2.500, 2.975, 3.142)", () => {
    const originRadius: Record<number, number> = { 0: 1.0, 0.25: 1.794, 0.5: 2.5, 0.75: 2.975, 1: 3.142 };
    for (const [ts, bound] of Object.entries(originRadius)) {
      const t = Number(ts);
      const b = morphBounds(t);
      expect(b.radius, `t=${t}`).toBeLessThanOrEqual(bound + 0.0006);
      let worst = 0;
      for (const p of profile(t, 3000)) worst = Math.max(worst, Math.hypot(p[0] - b.center[0], p[1] - b.center[1], p[2] - b.center[2]));
      expect(worst).toBeLessThanOrEqual(b.radius + 1e-6);
      expect(b.center[0]).toBe(0);
      expect(b.center[2]).toBe(0);
    }
    expect(morphBounds(0).radius).toBeCloseTo(1, 6);
    expect(morphBounds(1).radius).toBeCloseTo(Math.PI, 6);
    // for the disc the best centre is the middle of the disc (y = 0)
    expect(morphBounds(1).center[1]).toBeCloseTo(0, 6);
    // and it is strictly tighter than the origin-centred sphere in the middle of the morph
    expect(morphBounds(0.5).radius).toBeLessThan(2.5);
  });
});

describe("great circles", () => {
  it("endpoints, midpoint of a quarter turn, and length", () => {
    const a: LatLon = { lat: 0, lon: 0 };
    const b: LatLon = { lat: 0, lon: 90 };
    expect(greatCircle(a, b, 0)).toEqual({ lat: 0, lon: 0 });
    const m = greatCircle(a, b, 0.5);
    expect(m.lat).toBeCloseTo(0, 9);
    expect(m.lon).toBeCloseTo(45, 9);
    expect(greatCircleKm(a, b)).toBeCloseTo((Math.PI / 2) * EARTH_RADIUS_KM, 6);
    const e = greatCircle(a, b, 1);
    expect(e.lon).toBeCloseTo(90, 9);
  });
  it("Sydney to Santiago is about 11,340 km and the route stays on the great circle at every u", () => {
    const syd: LatLon = { lat: -33.87, lon: 151.21 };
    const scl: LatLon = { lat: -33.45, lon: -70.67 };
    const d = greatCircleKm(syd, scl);
    expect(d).toBeGreaterThan(11200);
    expect(d).toBeLessThan(11500);
    let prev = syd;
    let sum = 0;
    for (let i = 1; i <= 40; i++) {
      const p = greatCircle(syd, scl, i / 40);
      sum += greatCircleKm(prev, p);
      prev = p;
    }
    expect(sum).toBeCloseTo(d, 3);
    expect(greatCircleKm(syd, greatCircle(syd, scl, 0.3))).toBeCloseTo(0.3 * d, 3);
  });
  it("identical points, poles and antipodes do not produce NaN", () => {
    const a: LatLon = { lat: 10, lon: 20 };
    expect(greatCircle(a, a, 0.5)).toEqual(a);
    for (const u of [0, 0.25, 0.5, 0.75, 1]) {
      const p = greatCircle({ lat: 10, lon: 20 }, { lat: -10, lon: -160 }, u);
      expect(Number.isFinite(p.lat) && Number.isFinite(p.lon)).toBe(true);
      const q = greatCircle({ lat: 90, lon: 0 }, { lat: -20, lon: 70 }, u);
      expect(Number.isFinite(q.lat) && Number.isFinite(q.lon)).toBe(true);
    }
    expect(greatCircleKm({ lat: 90, lon: 0 }, { lat: -90, lon: 0 })).toBeCloseTo(Math.PI * EARTH_RADIUS_KM, 6);
  });
});
