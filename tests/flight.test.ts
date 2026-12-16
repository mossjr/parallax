import { describe, expect, it } from "vitest";
import { arcRadians, clamp01, damp, easeInOutCubic, flightDistance, greatCirclePoint, normaliseLon, planFlight, routeProgress, shortestDelta, smoothstep } from "../src/engine/flight";

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps);
const SYD = { lat: -33.87, lon: 151.21 };
const SCL = { lat: -33.45, lon: -70.67 };
const HB = { lat: -25.2882, lon: 152.8531 };

describe("easing", () => {
  it("easeInOutCubic: 0, 1, half at half, monotonic, clamped", () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    close(easeInOutCubic(0.5), 0.5);
    expect(easeInOutCubic(9)).toBe(1);
    let prev = -1;
    for (let i = 0; i <= 100; i++) {
      const v = easeInOutCubic(i / 100);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });
  it("smoothstep and clamp01", () => {
    expect(clamp01(-1)).toBe(0);
    expect(smoothstep(1, 3, 0)).toBe(0);
    expect(smoothstep(1, 3, 3)).toBe(1);
    close(smoothstep(0, 2, 1), 0.5);
  });
  it("damp is frame-rate independent and never overshoots", () => {
    const one = damp(0, 10, 5, 0.1);
    close(one, damp(damp(0, 10, 5, 0.05), 10, 5, 0.05));
    expect(one).toBeLessThan(10);
  });
  it("shortestDelta and normaliseLon take the short way round the date line", () => {
    expect(shortestDelta(170, -170)).toBe(20);
    expect(shortestDelta(-170, 170)).toBe(-20);
    expect(normaliseLon(190)).toBe(-170);
    expect(normaliseLon(180)).toBe(180);
  });
});

describe("great circle", () => {
  it("endpoints and midpoint distance", () => {
    const a = greatCirclePoint(SYD, SCL, 0);
    const b = greatCirclePoint(SYD, SCL, 1);
    close(a.lat, SYD.lat, 1e-7);
    close(a.lon, SYD.lon, 1e-7);
    close(b.lat, SCL.lat, 1e-7);
    close(b.lon, SCL.lon, 1e-7);
    const mid = greatCirclePoint(SYD, SCL, 0.5);
    close(arcRadians(SYD, mid), arcRadians(mid, SCL), 1e-9);
  });
  it("Sydney to Santiago is about 11,300 km (arc about 1.78 rad)", () => {
    const km = arcRadians(SYD, SCL) * 6371;
    expect(km).toBeGreaterThan(11000);
    expect(km).toBeLessThan(11700);
  });
  it("identical points do not produce NaN", () => {
    const p = greatCirclePoint(HB, HB, 0.5);
    close(p.lat, HB.lat, 1e-7);
    close(p.lon, HB.lon, 1e-7);
  });
});

describe("flight plan (ARCHITECTURE 5.4)", () => {
  it("duration runs from 1.1 s for a hop to 2.6 s for the far side", () => {
    close(planFlight(0, 1, 0.55).duration, 1.1);
    close(planFlight(Math.PI, 1, 0.55).duration, 2.6);
    expect(planFlight(arcRadians(SYD, SCL), 1, 0.55).duration).toBeGreaterThan(1.9);
  });
  it("pulls back not at all under a degree, a lot for long trips", () => {
    close(planFlight(0.01, 1.5, 0.55).peak, 1.5);
    expect(planFlight(arcRadians(SYD, SCL), 1.5, 0.55).peak).toBeGreaterThan(3.5);
  });
  it("distance starts at d0, ends at d1, peaks in the middle and is continuous", () => {
    const plan = planFlight(arcRadians(SYD, SCL), 1.5, 0.55);
    close(flightDistance(plan, 0), 1.5);
    close(flightDistance(plan, 1), 0.55);
    close(flightDistance(plan, 0.45), plan.peak, 1e-9);
    let prev = flightDistance(plan, 0);
    for (let i = 1; i <= 200; i++) {
      const d = flightDistance(plan, i / 200);
      expect(Math.abs(d - prev)).toBeLessThan(0.1);
      prev = d;
    }
  });
  it("route progress holds, travels and settles", () => {
    expect(routeProgress(0)).toBe(0);
    expect(routeProgress(0.1)).toBe(0);
    expect(routeProgress(0.9)).toBe(1);
    expect(routeProgress(1)).toBe(1);
    close(routeProgress(0.5), 0.5);
  });
});
