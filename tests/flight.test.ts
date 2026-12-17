import { describe, expect, it } from "vitest";
import { arcRadians, clamp01, damp, discLinePoint, easeInOutCubic, flightDistance, greatCirclePoint, normaliseLon, planFlight, routeProgress, shortestDelta, smoothstep } from "../src/engine/flight";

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

describe("flight plan (Aditya's motion spec)", () => {
  it("duration is 1.6 s + 0.5 s per 1,000 km of surface, capped at 3.4 s", () => {
    close(planFlight(0, 1, 0.55).duration, 1.6);
    // Sydney to Santiago is about 11,400 km: capped
    close(planFlight(arcRadians(SYD, SCL), 1, 0.55).duration, 3.4);
    // 1,000 km of arc
    close(planFlight(1000 / 6371.0088, 1, 0.55).duration, 2.1, 1e-9);
    close(planFlight(Math.PI, 1, 0.55).duration, 3.4);
  });
  it("pulls back not at all under a degree, a lot for long trips", () => {
    close(planFlight(0.01, 1.5, 0.55).peak, 1.5);
    expect(planFlight(arcRadians(SYD, SCL), 1.5, 0.55).peak).toBeGreaterThan(3.5);
  });
  it("distance: out over the first 30%, held through the glide, in over the last 30%, continuous", () => {
    const plan = planFlight(arcRadians(SYD, SCL), 1.5, 0.55);
    close(flightDistance(plan, 0), 1.5);
    close(flightDistance(plan, 1), 0.55);
    close(flightDistance(plan, 0.3), plan.peak, 1e-9);
    close(flightDistance(plan, 0.5), plan.peak, 1e-9);
    close(flightDistance(plan, 0.7), plan.peak, 1e-9);
    let prev = flightDistance(plan, 0);
    for (let i = 1; i <= 400; i++) {
      const d = flightDistance(plan, i / 400);
      expect(Math.abs(d - prev)).toBeLessThan(0.1);
      prev = d;
    }
  });
  it("route progress waits during the pull-out, glides in the middle 40%, waits while settling", () => {
    expect(routeProgress(0)).toBe(0);
    expect(routeProgress(0.3)).toBe(0);
    expect(routeProgress(0.7)).toBe(1);
    expect(routeProgress(1)).toBe(1);
    close(routeProgress(0.5), 0.5);
  });
});

describe("the same journey on the flat disc", () => {
  it("starts and ends at the two places", () => {
    const a = discLinePoint(HB, SCL, 0);
    const b = discLinePoint(HB, SCL, 1);
    close(a.lat, HB.lat, 1e-9);
    close(a.lon, HB.lon, 1e-9);
    close(b.lat, SCL.lat, 1e-9);
    close(b.lon, SCL.lon, 1e-9);
  });
  it("is a straight line on the map: the halfway point is the midpoint of the two map positions", () => {
    const mid = discLinePoint({ lat: 0, lon: 0 }, { lat: 0, lon: 90 }, 0.5);
    // map positions (0, 90) and (90, 0): midpoint (45, 45), radius 63.64 from the pole
    close(mid.lat, 90 - Math.hypot(45, 45), 1e-9);
    close(mid.lon, 45, 1e-9);
  });
});
