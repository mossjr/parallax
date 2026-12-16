import { describe, expect, it } from "vitest";
import { DEG, discFrame, discPoint, discToLatLon, globeFrame, globePoint, globeToLatLon, greatCircleKm, normaliseLon } from "../src/geo/projection";
import { clamp01, damp, easeInOutCubic, flyDistance, planFly, shortestDelta } from "../src/geo/ease";

const R = 1;
const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps);
const dot = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a: { x: number; y: number; z: number }) => Math.hypot(a.x, a.y, a.z);

describe("globe and disc positions", () => {
  it("north pole is the top of the globe and the centre of the disc", () => {
    expect(globePoint(90, 123, R).y).toBeCloseTo(1);
    const d = discPoint(90, 123, R);
    close(d.x, 0);
    close(d.z, 0);
  });

  it("the equator is half way out on the disc, and the south pole is the rim", () => {
    const rim = Math.PI * R;
    close(Math.hypot(discPoint(0, 40, R).x, discPoint(0, 40, R).z), rim / 2);
    close(Math.hypot(discPoint(-90, 0, R).x, discPoint(-90, 0, R).z), rim);
  });

  it("north to equator distance is the same on both models (true to scale along a meridian)", () => {
    const g = globePoint(0, 0, R);
    const arc = Math.acos(dot(globePoint(90, 0, R), g)); // radians on the unit globe
    close(Math.hypot(discPoint(0, 0, R).x, discPoint(0, 0, R).z), arc);
  });

  it("round trips lat/lon on both models", () => {
    for (const [lat, lon] of [[-25.29, 152.85], [51.5, -0.12], [0, 179], [-33.9, 18.4], [89, 10], [-60, -120]] as const) {
      const g = globeToLatLon(globePoint(lat, lon, 6.37));
      close(g.lat, lat, 1e-6);
      close(g.lon, lon, 1e-6);
      const d = discToLatLon(discPoint(lat, lon, 6.37), 6.37);
      close(d.lat, lat, 1e-6);
      close(d.lon, lon, 1e-6);
    }
  });

  it("the disc is seen like the globe from above the north pole: longitude 90E is to the right of longitude 0", () => {
    // looking down from +Y, with lon 0 toward +Z (screen bottom if north-up is -Z). East of lon 0 must be +X on both models.
    expect(globePoint(45, 90, R).x).toBeGreaterThan(0);
    expect(discPoint(45, 90, R).x).toBeGreaterThan(0);
    expect(Math.sign(globePoint(45, 90, R).x)).toBe(Math.sign(discPoint(45, 90, R).x));
    expect(Math.sign(globePoint(45, -90, R).x)).toBe(Math.sign(discPoint(45, -90, R).x));
  });
});

describe("observer frames", () => {
  const places: Array<[number, number]> = [[-25.29, 152.85], [51.5, -0.12], [0, 0], [-33.9, 18.4], [70, -150]];
  for (const [lat, lon] of places) {
    it(`globe frame at ${lat},${lon} is orthonormal and right-handed (east x north = up)`, () => {
      const f = globeFrame(lat, lon, 1);
      for (const v of [f.east, f.north, f.up]) close(len(v), 1, 1e-9);
      close(dot(f.east, f.north), 0);
      close(dot(f.east, f.up), 0);
      close(dot(f.north, f.up), 0);
      const cross = { x: f.east.y * f.north.z - f.east.z * f.north.y, y: f.east.z * f.north.x - f.east.x * f.north.z, z: f.east.x * f.north.y - f.east.y * f.north.x };
      close(dot(cross, f.up), 1, 1e-9);
    });
    it(`disc frame at ${lat},${lon} is orthonormal and right-handed`, () => {
      const f = discFrame(lat, lon, 1);
      for (const v of [f.east, f.north, f.up]) close(len(v), 1, 1e-9);
      close(dot(f.east, f.north), 0);
      const cross = { x: f.east.y * f.north.z - f.east.z * f.north.y, y: f.east.z * f.north.x - f.east.x * f.north.z, z: f.east.x * f.north.y - f.east.y * f.north.x };
      close(dot(cross, f.up), 1, 1e-9);
    });
  }

  it("on the globe, north points toward the north pole; on the disc, toward the centre", () => {
    const g = globeFrame(30, 50, 1);
    const toPole = { x: 0 - g.position.x, y: 1 - g.position.y, z: 0 - g.position.z };
    expect(dot(g.north, toPole)).toBeGreaterThan(0);
    const d = discFrame(30, 50, 1);
    const toCentre = { x: -d.position.x, y: 0, z: -d.position.z };
    close(dot(d.north, toCentre) / len(toCentre), 1, 1e-9);
  });

  it("east matches the direction of increasing longitude on both models", () => {
    const eps = 1e-5;
    const g = globeFrame(20, 30, 1);
    const g2 = globePoint(20, 30 + eps, 1);
    expect(dot(g.east, { x: g2.x - g.position.x, y: g2.y - g.position.y, z: g2.z - g.position.z })).toBeGreaterThan(0);
    const d = discFrame(20, 30, 1);
    const d2 = discPoint(20, 30 + eps, 1);
    expect(dot(d.east, { x: d2.x - d.position.x, y: d2.y - d.position.y, z: d2.z - d.position.z })).toBeGreaterThan(0);
  });
});

describe("distance and longitude helpers", () => {
  it("great circle distances", () => {
    expect(greatCircleKm(0, 0, 0, 0)).toBe(0);
    expect(greatCircleKm(0, 0, 0, 90)).toBeCloseTo((Math.PI / 2) * 6371, 3);
    // Sydney to Santiago is about 11,340 km by great circle
    const syd = greatCircleKm(-33.87, 151.21, -33.45, -70.67);
    expect(syd).toBeGreaterThan(11000);
    expect(syd).toBeLessThan(11700);
  });
  it("normaliseLon and shortestDelta take the short way round the date line", () => {
    expect(normaliseLon(190)).toBe(-170);
    expect(normaliseLon(-190)).toBe(170);
    expect(normaliseLon(180)).toBe(180);
    expect(shortestDelta(170, -170)).toBe(20);
    expect(shortestDelta(-170, 170)).toBe(-20);
    expect(shortestDelta(10, 20)).toBe(10);
  });
  it("DEG converts", () => close(180 * DEG, Math.PI));
});

describe("easing and fly plan", () => {
  it("easeInOutCubic is 0 at 0, 1 at 1, 0.5 at 0.5 and monotonic", () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    close(easeInOutCubic(0.5), 0.5);
    let prev = -1;
    for (let i = 0; i <= 100; i++) {
      const v = easeInOutCubic(i / 100);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });
  it("clamps out-of-range input", () => {
    expect(clamp01(-3)).toBe(0);
    expect(clamp01(3)).toBe(1);
    expect(easeInOutCubic(5)).toBe(1);
  });
  it("short trips are brief and long trips sweep further out", () => {
    const short = planFly(50, 1.8, 1.8);
    const long = planFly(11000, 1.8, 1.8);
    expect(long.duration).toBeGreaterThan(short.duration);
    expect(long.peakDistance).toBeGreaterThan(short.peakDistance);
    expect(short.duration).toBeLessThan(2);
    expect(long.duration).toBeLessThanOrEqual(3.6);
  });
  it("fly distance starts and ends where asked, rises in the middle, and never dips below the end distances", () => {
    const plan = planFly(9000, 3, 1.4);
    close(flyDistance(plan, 0), 3);
    close(flyDistance(plan, 1), 1.4);
    expect(flyDistance(plan, 0.5)).toBeGreaterThan(3);
    for (let i = 0; i <= 100; i++) expect(flyDistance(plan, i / 100)).toBeGreaterThanOrEqual(1.4 - 1e-9);
  });
  it("damp moves toward the target without overshooting and is frame-rate independent", () => {
    const one = damp(0, 10, 5, 0.1);
    expect(one).toBeGreaterThan(0);
    expect(one).toBeLessThan(10);
    const twoSteps = damp(damp(0, 10, 5, 0.05), 10, 5, 0.05);
    close(one, twoSteps, 1e-9);
  });
});
