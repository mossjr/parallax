// Flight paths round 3: each path measured on each model (the 2 x 2). Core only.
// The oracle here is deliberately a different method from the code under test: the code samples polylines; this integrates the speed of the curve (Simpson, analytic
// derivatives, 3-D vectors for the great circle) so a bug in the sampling or in the map cannot hide behind itself.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { airportsFromFile, type AirportFile } from "../src/core/airports";
import { isValidRoute, type RouteFileRecord } from "../src/core/flight-routes";
import {
  CONVERGENCE_TOLERANCE, flatRouteOnGlobe, flatRouteOnGlobeAtSamples, globeRouteOnDisc, globeRouteOnDiscAtSamples, routeMeasures,
} from "../src/core/flight-traced";
import { EARTH_RADIUS_KM } from "../src/core/geo";
import { flightRoute, flatDistanceKm, haversineKm, matchScale } from "../src/core/flights";
import type { LatLon } from "../src/contracts/core";

const R = EARTH_RADIUS_KM;
const D = Math.PI / 180;
const routes = (JSON.parse(readFileSync("public/data/routes.json", "utf8")) as unknown[]).filter(isValidRoute) as RouteFileRecord[];
const airports = airportsFromFile(JSON.parse(readFileSync("public/data/airports.json", "utf8")) as AirportFile);
const by = new Map(airports.map((a) => [a.iata, a]));
const pair = (r: RouteFileRecord): [LatLon, LatLon] => [by.get(r.from)!, by.get(r.to)!];
const MATCH_LATS = [0, 45, -30, 60, 90, -60];

function simpson(f: (t: number) => number, a: number, b: number, n: number): number {
  const h = (b - a) / n;
  let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 === 0 ? 2 : 4);
  return (s * h) / 3;
}
const vec = (p: LatLon): [number, number, number] => [Math.cos(p.lat * D) * Math.cos(p.lon * D), Math.cos(p.lat * D) * Math.sin(p.lon * D), Math.sin(p.lat * D)];

/** Oracle 1: arc length on the disc of the great circle a to b. p(s) = A cos s + T sin s, colatitude c = acos(z), longitude = atan2(y, x), disc speed = k R sqrt(c'^2 + (c lon')^2). */
function oracleGlobeOnDisc(a: LatLon, b: LatLon, k: number): number {
  const A = vec(a);
  const B = vec(b);
  const dot = A[0] * B[0] + A[1] * B[1] + A[2] * B[2];
  const sigma = Math.acos(Math.min(1, Math.max(-1, dot)));
  const w: [number, number, number] = [B[0] - dot * A[0], B[1] - dot * A[1], B[2] - dot * A[2]];
  const wl = Math.hypot(w[0], w[1], w[2]);
  const T: [number, number, number] = [w[0] / wl, w[1] / wl, w[2] / wl];
  const speed = (s: number): number => {
    const x = A[0] * Math.cos(s) + T[0] * Math.sin(s);
    const y = A[1] * Math.cos(s) + T[1] * Math.sin(s);
    const z = A[2] * Math.cos(s) + T[2] * Math.sin(s);
    const dx = -A[0] * Math.sin(s) + T[0] * Math.cos(s);
    const dy = -A[1] * Math.sin(s) + T[1] * Math.cos(s);
    const dz = -A[2] * Math.sin(s) + T[2] * Math.cos(s);
    const c = Math.acos(Math.min(1, Math.max(-1, z)));
    const sinc = Math.sqrt(1 - z * z);
    const dc = -dz / sinc;
    const dlon = (x * dy - y * dx) / (x * x + y * y);
    return k * R * Math.sqrt(dc * dc + c * c * dlon * dlon);
  };
  return simpson(speed, 0, sigma, 20000);
}

/** Oracle 2: length on the sphere of the disc's straight line a to b. P(u) = P0 + u (P1 - P0) in km; colatitude c = |P| / (k R); sphere speed = R sqrt(c'^2 + sin^2(c) lon'^2). */
function oracleFlatOnGlobe(a: LatLon, b: LatLon, k: number): number {
  const disc = (p: LatLon): [number, number] => {
    const rho = k * R * (90 - p.lat) * D;
    return [rho * Math.sin(p.lon * D), rho * Math.cos(p.lon * D)];
  };
  const [x0, z0] = disc(a);
  const [x1, z1] = disc(b);
  const dx = x1 - x0;
  const dz = z1 - z0;
  const speed = (u: number): number => {
    const x = x0 + u * dx;
    const z = z0 + u * dz;
    const rho = Math.hypot(x, z);
    const c = rho / (k * R);
    const drho = (x * dx + z * dz) / rho;
    const dlon = (z * dx - x * dz) / (rho * rho);
    return R * Math.sqrt((drho / (k * R)) ** 2 + Math.sin(c) ** 2 * dlon * dlon);
  };
  return simpson(speed, 0, 1, 20000);
}

describe("the 2 x 2 on all 19 routes", () => {
  it("there are 19 routes and every airport is known", () => {
    expect(routes).toHaveLength(19);
    for (const r of routes) {
      expect(by.get(r.from), r.id).toBeDefined();
      expect(by.get(r.to), r.id).toBeDefined();
    }
  });

  it("matches an independent integration (Simpson on the analytic speed) within 0.03% for both traced lengths, at six matching latitudes", () => {
    for (const lat of MATCH_LATS) {
      const k = matchScale(lat);
      for (const r of routes) {
        const [a, b] = pair(r);
        const m = routeMeasures(a, b, lat);
        expect(Math.abs(m.globeOnDiscKm / oracleGlobeOnDisc(a, b, k) - 1), `${r.id} @${lat} globe on disc`).toBeLessThan(3e-4);
        expect(Math.abs(m.flatOnGlobeKm / oracleFlatOnGlobe(a, b, k) - 1), `${r.id} @${lat} flat on globe`).toBeLessThan(3e-4);
      }
    }
  });

  it("the two own-model figures are the ones the demo already shows: haversine on the sphere, the straight chord on the disc", () => {
    for (const r of routes) {
      const [a, b] = pair(r);
      const m = routeMeasures(a, b, 0);
      expect(m.globeOnGlobeKm).toBe(haversineKm(a, b));
      expect(m.flatOnDiscKm).toBe(flatDistanceKm(a, b, matchScale(0)));
    }
  });

  it("the numbers in Kyle's example: Sydney to Santiago at the equator ring is 11,340 km on the globe and 16,347 km on the disc, with the traced figures 23,587 and 25,107 km", () => {
    const m = routeMeasures(by.get("SYD")!, by.get("SCL")!, 0);
    expect(m.globeOnGlobeKm).toBeCloseTo(11340, -1);
    expect(m.flatOnDiscKm).toBeCloseTo(16347, -1);
    expect(m.flatOnGlobeKm).toBeCloseTo(23587, -2);
    expect(m.globeOnDiscKm).toBeCloseTo(25107, -2);
    expect(m.flatOnGlobeExtraPct!).toBeCloseTo(108.0, 0);
    expect(m.globeOnDiscExtraPct!).toBeCloseTo(53.6, 0);
  });

  it("on the globe the flat line traced onto it is never shorter than the great circle; on the disc the traced great circle is never shorter than the straight line (6 latitudes, 19 routes)", () => {
    for (const lat of MATCH_LATS) {
      for (const r of routes) {
        const [a, b] = pair(r);
        const m = routeMeasures(a, b, lat);
        expect(m.flatOnGlobeKm, `${r.id} @${lat}`).toBeGreaterThanOrEqual(m.globeOnGlobeKm * (1 - 1e-9));
        expect(m.globeOnDiscKm, `${r.id} @${lat}`).toBeGreaterThanOrEqual(m.flatOnDiscKm * (1 - 1e-9));
        expect(m.flatOnGlobeExtraPct!).toBeGreaterThanOrEqual(-1e-7);
        expect(m.globeOnDiscExtraPct!).toBeGreaterThanOrEqual(-1e-7);
      }
    }
  });

  it("southern routes are stretched hugely and northern routes only slightly at the equator ring: the largest extra is over 100%, London to New York under 1%", () => {
    const at = (id: string) => {
      const r = routes.find((x) => x.id === id)!;
      return routeMeasures(...pair(r), 0);
    };
    expect(at("la804-mel-scl").flatOnGlobeExtraPct!).toBeGreaterThan(100);
    expect(at("la804-mel-scl").globeOnDiscExtraPct!).toBeGreaterThan(50);
    expect(at("ba175-lhr-jfk").flatOnGlobeExtraPct!).toBeLessThan(1);
    expect(at("ba175-lhr-jfk").globeOnDiscExtraPct!).toBeLessThan(1);
  });
});

describe("convergence", () => {
  it("doubling the samples changes each traced length by less than 0.1% (the brief) from 256 samples up, on every route and six matching latitudes", () => {
    for (const lat of MATCH_LATS) {
      const k = matchScale(lat);
      for (const r of routes) {
        const [a, b] = pair(r);
        for (const n of [256, 512, 1024]) {
          const g1 = globeRouteOnDiscAtSamples(a, b, k, n);
          const g2 = globeRouteOnDiscAtSamples(a, b, k, 2 * n);
          const f1 = flatRouteOnGlobeAtSamples(a, b, k, n);
          const f2 = flatRouteOnGlobeAtSamples(a, b, k, 2 * n);
          expect(Math.abs(g2 / g1 - 1), `${r.id} @${lat} n=${n} globe on disc`).toBeLessThan(1e-3);
          expect(Math.abs(f2 / f1 - 1), `${r.id} @${lat} n=${n} flat on globe`).toBeLessThan(1e-3);
          expect(g2, "a polyline never exceeds its curve, so more samples never shorten it much").toBeGreaterThanOrEqual(g1 * (1 - 1e-12));
          expect(f2).toBeGreaterThanOrEqual(f1 * (1 - 1e-12));
        }
      }
    }
  });
  it("the accepted figures report a last-doubling change at or under 0.01%, and the sample counts used", () => {
    for (const r of routes) {
      const [a, b] = pair(r);
      const m = routeMeasures(a, b, 0);
      expect(m.relChange, r.id).toBeLessThanOrEqual(CONVERGENCE_TOLERANCE);
      expect(m.samples.flatOnGlobe).toBeGreaterThanOrEqual(512);
      expect(m.samples.globeOnDisc).toBeGreaterThanOrEqual(512);
    }
  });
  it("the sampled paths the demo draws (flightRoute, 256 samples) give the same traced distance to 0.1%", () => {
    for (const r of routes) {
      const [a, b] = pair(r);
      const m = routeMeasures(a, b, 0);
      const fr = flightRoute(a, b, 0);
      expect(Math.abs(fr.mappedKm / m.globeOnDiscKm - 1), r.id).toBeLessThan(1e-3);
      let len = 0;
      for (let i = 1; i < fr.flatPath.length; i++) len += haversineKm(fr.flatPath[i - 1]!, fr.flatPath[i]!);
      expect(Math.abs(len / m.flatOnGlobeKm - 1), r.id).toBeLessThan(1e-3);
    }
  });
});

describe("cases with a known answer", () => {
  it("along one meridian the disc's straight line is the great circle's image: globe route on the disc = k x great circle, flat route on the globe = great circle (any k)", () => {
    for (const lat of [0, 60, -30, 90]) {
      const k = matchScale(lat);
      for (const [a, b] of [[{ lat: 40, lon: 30 }, { lat: -20, lon: 30 }], [{ lat: -10, lon: -75 }, { lat: -60, lon: -75 }], [{ lat: 70, lon: 120 }, { lat: 5, lon: 120 }]] as [LatLon, LatLon][]) {
        const g = haversineKm(a, b);
        const m = routeMeasures(a, b, lat);
        expect(m.flatOnDiscKm / (k * g), `${a.lat},${b.lat} @${lat}`).toBeCloseTo(1, 9);
        expect(m.globeOnDiscKm / (k * g)).toBeCloseTo(1, 6);
        expect(m.flatOnGlobeKm / g).toBeCloseTo(1, 6);
        expect(m.globeOnGlobeKm).toBe(g);
      }
    }
  });
  it("a route over the pole (the opposite meridian) passes through the disc's centre: all four distances are k-scaled copies of the same line", () => {
    const a = { lat: 60, lon: 30 };
    const b = { lat: 60, lon: -150 };
    const m = routeMeasures(a, b, 0);
    const g = haversineKm(a, b); // 60 degrees of arc over the pole
    expect(g).toBeCloseTo(R * 60 * D, 3);
    expect(m.flatOnDiscKm / (matchScale(0) * g)).toBeCloseTo(1, 9);
    expect(m.globeOnDiscKm / m.flatOnDiscKm).toBeCloseTo(1, 6);
    expect(m.flatOnGlobeKm / g).toBeCloseTo(1, 6);
  });
  it("at the matching latitude, a short east-west hop is the same length on both models and by both routes (ring circumference is shared): within 0.01%, at four latitudes", () => {
    for (const lat of [0, 30, -20, 55]) {
      const a = { lat, lon: 10 };
      const b = { lat, lon: 10.2 };
      const m = routeMeasures(a, b, lat);
      const hop = R * Math.cos(lat * D) * 0.2 * D;
      for (const v of [m.globeOnGlobeKm, m.flatOnGlobeKm, m.globeOnDiscKm, m.flatOnDiscKm]) expect(Math.abs(v / hop - 1), `lat ${lat}`).toBeLessThan(1e-4);
    }
  });
  it("away from the matching latitude a short east-west hop scales by k c / sin c: shrunk poleward of the ring (northern routes), stretched equatorward and south of it", () => {
    const hop = (lat: number, matchLat: number) => {
      const m = routeMeasures({ lat, lon: 10 }, { lat, lon: 10.1 }, matchLat);
      const c = (90 - lat) * D;
      return { ratio: m.globeOnDiscKm / m.globeOnGlobeKm, expected: (matchScale(matchLat) * c) / Math.sin(c) };
    };
    for (const [lat, ml] of [[60, 30], [45, 0], [-30, 0], [-50, 0], [20, 60], [0, 45]] as const) {
      const h = hop(lat, ml);
      expect(h.ratio / h.expected, `${lat}/${ml}`).toBeCloseTo(1, 4);
    }
    expect(hop(60, 30).ratio).toBeLessThan(1);
    expect(hop(45, 0).ratio).toBeLessThan(1);
    expect(hop(-30, 0).ratio).toBeGreaterThan(1);
    expect(hop(-50, 0).ratio).toBeGreaterThan(1.3);
  });
});

describe("edge cases and the traced functions on their own", () => {
  it("identical points give zero for all four numbers and no percentages", () => {
    const p = { lat: -33.9, lon: 151.2 };
    const m = routeMeasures(p, p, 0);
    expect([m.globeOnGlobeKm, m.flatOnGlobeKm, m.globeOnDiscKm, m.flatOnDiscKm]).toEqual([0, 0, 0, 0]);
    expect(m.flatOnGlobeExtraPct).toBeNull();
    expect(m.globeOnDiscExtraPct).toBeNull();
  });
  it("the route is symmetric: a to b and b to a give the same four numbers", () => {
    for (const r of routes) {
      const [a, b] = pair(r);
      const m1 = routeMeasures(a, b, 0);
      const m2 = routeMeasures(b, a, 0);
      expect(m2.globeOnGlobeKm).toBeCloseTo(m1.globeOnGlobeKm, 6);
      expect(m2.flatOnDiscKm).toBeCloseTo(m1.flatOnDiscKm, 6);
      expect(Math.abs(m2.flatOnGlobeKm / m1.flatOnGlobeKm - 1), r.id).toBeLessThan(2e-4);
      expect(Math.abs(m2.globeOnDiscKm / m1.globeOnDiscKm - 1), r.id).toBeLessThan(2e-4);
    }
  });
  it("the matching latitude is clamped to the slider's domain and bad values fall back to the equator", () => {
    const [a, b] = pair(routes[0]!);
    expect(routeMeasures(a, b, 200).matchLatDeg).toBe(90);
    expect(routeMeasures(a, b, -200).matchLatDeg).toBe(-75);
    expect(routeMeasures(a, b, Number.NaN).matchLatDeg).toBe(0);
  });
  it("flatRouteOnGlobe and globeRouteOnDisc expose the sample count and the last change", () => {
    const [a, b] = pair(routes[0]!);
    const f = flatRouteOnGlobe(a, b, matchScale(0));
    const g = globeRouteOnDisc(a, b, matchScale(0));
    expect(f.samples).toBeGreaterThanOrEqual(512);
    expect(g.samples).toBeGreaterThanOrEqual(512);
    expect(f.relChange).toBeLessThanOrEqual(CONVERGENCE_TOLERANCE);
    expect(g.relChange).toBeLessThanOrEqual(CONVERGENCE_TOLERANCE);
  });
  it("is fast enough to recompute all 19 routes on every slider step: well under 200 ms", () => {
    // Load-tolerant: the fastest of three passes must be under 200 ms (a real slowdown raises every pass; a busy machine only some)
    let best = Infinity;
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      for (const r of routes) routeMeasures(...pair(r), 0);
      best = Math.min(best, performance.now() - t0);
    }
    expect(best).toBeLessThan(200);
  });
});
