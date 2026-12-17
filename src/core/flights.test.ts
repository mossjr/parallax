import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { discPoint, surfacePoint } from "./geo";
import {
  CRUISE_KMH_MAX, CRUISE_KMH_MIN, CRUISE_REFERENCES, DEFAULT_CRUISE_KMH, EQUATOR_MATCH_LAT_DEG, MATCH_LAT_MAX_DEG, MATCH_LAT_MIN_DEG, breakEvenMatchLat, clampCruiseKmh, discRadiusKm, flatDistanceKm,
  flightRoute, formatHoursMinutes, fromDiscPointK, haversineKm, hoursAtSpeed, matchLatForScale, matchScale, positionAlong, positionAlongCumulative, ringCircumferenceKm, ringRadiusOnDiscKm,
  speedNeededKmh, surfacePointK, vincentyKm,
} from "./flights";
import { airportsFromFile, type AirportFile } from "./airports";
import type { LatLon } from "../contracts/core";

const R = 6371.0088;
const file = JSON.parse(readFileSync(new URL("../../public/data/airports.json", import.meta.url), "utf8")) as AirportFile;
const AP = new Map(airportsFromFile(file).map((a) => [a.iata, a]));
const ap = (c: string): LatLon => AP.get(c)!;
const K_EQ = 2 / Math.PI;
const K_60S = matchScale(-60);

// Golden table, ARCHITECTURE 6.4.1 (Vikram's independent script, OurAirports coordinates, R = 6371.0088): globe km; flat straight km at k = 1, 2/pi, 60 S;
// the globe's route on the disc at k = 1 and 2/pi; k*; matching latitude for k*.
const GOLDEN: [string, string, number, [number, number, number], [number, number], number, number][] = [
  ["SYD", "SCL", 11340, [25678, 16347, 4904], [39438, 25107], 0.442, -26.3],
  ["MEL", "SCL", 11296, [26578, 16920, 5076], [42782, 27236], 0.425, -28.5],
  ["SYD", "JNB", 11024, [23457, 14933, 4480], [32556, 20726], 0.47, -22.6],
  ["PER", "JNB", 8310, [18349, 11682, 3504], [21387, 13616], 0.453, -24.8],
  ["JNB", "GRU", 7439, [15492, 9862, 2959], [17226, 10966], 0.48, -21.2],
  ["LHR", "JFK", 5540, [5914, 3765, 1130], [5949, 3787], 0.937, 54.3],
  ["LAX", "NRT", 8753, [9478, 6034, 1810], [9666, 6153], 0.924, 50.7],
  ["SYD", "LAX", 12061, [15167, 9656, 2897], [17622, 11219], 0.795, 24.4],
  ["LHR", "SYD", 17021, [17670, 11249, 3375], [20080, 12783], 0.963, 62.9],
  ["JFK", "HND", 10875, [11053, 7036, 2111], [11136, 7089], 0.984, 72.2],
];

// Published great-circle distances for the tolerance test. Air Miles Calculator, https://www.airmilescalculator.com/distance/<a>-to-<b>/ , read 2026-12-17.
// It prints a haversine (sphere) and a Vincenty (WGS-84 ellipsoid) figure and the airport coordinates it used (degrees, minutes, seconds, below).
// GCMap could not be reached from this machine, so it is not used.
const dms = (d: number, m: number, s: number, hemi: "N" | "S" | "E" | "W"): number => (hemi === "S" || hemi === "W" ? -1 : 1) * (d + m / 60 + s / 3600);
const P: Record<string, LatLon> = {
  SYD: { lat: dms(33, 56, 45, "S"), lon: dms(151, 10, 37, "E") }, SCL: { lat: dms(33, 23, 34, "S"), lon: dms(70, 47, 8, "W") }, MEL: { lat: dms(37, 40, 23, "S"), lon: dms(144, 50, 34, "E") },
  AKL: { lat: dms(37, 0, 29, "S"), lon: dms(174, 47, 31, "E") }, JNB: { lat: dms(26, 8, 21, "S"), lon: dms(28, 14, 45, "E") }, PER: { lat: dms(31, 56, 25, "S"), lon: dms(115, 58, 1, "E") },
  GRU: { lat: dms(23, 26, 8, "S"), lon: dms(46, 28, 23, "W") }, LAX: { lat: dms(33, 56, 33, "N"), lon: dms(118, 24, 28, "W") }, LHR: { lat: dms(51, 28, 14, "N"), lon: dms(0, 27, 42, "W") },
  JFK: { lat: dms(40, 38, 23, "N"), lon: dms(73, 46, 44, "W") }, HND: { lat: dms(35, 33, 8, "N"), lon: dms(139, 46, 48, "E") },
};
const PUBLISHED: [string, string, number, number][] = [
  ["SYD", "SCL", 11340.4, 11362.6], ["MEL", "SCL", 11295.4, 11318.5], ["AKL", "SCL", 9653.0, 9673.7], ["SYD", "JNB", 11023.8, 11043.7], ["PER", "JNB", 8309.6, 8325.0],
  ["JNB", "GRU", 7439.2, 7451.8], ["SYD", "LAX", 12061.1, 12050.7], ["LHR", "JFK", 5539.7, 5554.5], ["LAX", "HND", 8812.4, 8831.4],
];

// small deterministic generator for the property tests
let seed = 12345;
const rnd = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const randomPlace = (): LatLon => ({ lat: -85 + 170 * rnd(), lon: -180 + 360 * rnd() });

describe("1. matchScale: k = sin(c0) / c0", () => {
  it("is 1 at the pole, 2/pi at the equator (to 1e-12) and 0.1910 at 60 S; the domain is 90 N down to 75 S (D24)", () => {
    expect(EQUATOR_MATCH_LAT_DEG).toBe(0);
    expect([MATCH_LAT_MAX_DEG, MATCH_LAT_MIN_DEG]).toEqual([90, -75]);
    expect(matchScale(90)).toBe(1);
    expect(Math.abs(matchScale(0) - K_EQ)).toBeLessThan(1e-12);
    expect(matchScale(-60)).toBeCloseTo(0.191, 4);
    expect(matchScale(-60)).toBeCloseTo(Math.sin((5 * Math.PI) / 6) / ((5 * Math.PI) / 6), 12);
    let prev = 2;
    for (let lat = 90; lat >= -60; lat -= 3) {
      expect(matchScale(lat)).toBeLessThanOrEqual(prev);
      prev = matchScale(lat);
    }
  });
  it("matchLatForScale inverts it to 1e-9 on the allowed range, and is null outside [k at 75 S, 1]", () => {
    for (let lat = 90; lat >= -60; lat -= 7.5) expect(Math.abs(matchLatForScale(matchScale(lat))! - lat), String(lat)).toBeLessThan(1e-9);
    expect(matchLatForScale(1)).toBe(90);
    expect(matchLatForScale(1.01)).toBeNull();
    expect(matchLatForScale(0.05)).toBeNull();
    expect(matchLatForScale(matchScale(-75))!).toBeCloseTo(-75, 6);
    expect(matchLatForScale(Number.NaN)).toBeNull();
    expect(matchLatForScale(matchScale(-60))!).toBeCloseTo(-60, 7);
  });
  it("disc radius is k pi R: 12,742 km at the equator scale, 20,015 km at the pole, 3,823 km at 60 S", () => {
    expect(discRadiusKm(K_EQ)).toBeCloseTo(12742.0176, 3);
    expect(Math.abs(discRadiusKm(K_EQ) - 12742)).toBeLessThan(1);
    expect(discRadiusKm(1)).toBeCloseTo(20015.1, 1);
    expect(Math.abs(discRadiusKm(K_60S) - 3823)).toBeLessThan(1);
  });
});

describe("2. the ring invariant", () => {
  it("the ring's radius on the disc, k R c0, equals R cos(lat0), and its circumference is the same number both ways, at every matching latitude", () => {
    for (let lat = 90; lat >= -60; lat -= 5) {
      const k = matchScale(lat);
      const c0 = (90 - lat) * (Math.PI / 180);
      expect(k * R * c0, String(lat)).toBeCloseTo(R * Math.cos(lat * (Math.PI / 180)), 7);
      expect(ringRadiusOnDiscKm(lat), String(lat)).toBeCloseTo(R * Math.cos(lat * (Math.PI / 180)), 7);
      const globeCirc = 2 * Math.PI * R * Math.sin(c0); // the parallel on the sphere
      const discCirc = 2 * Math.PI * (k * R * c0); // the circle on the disc
      expect(discCirc, String(lat)).toBeCloseTo(globeCirc, 6);
      expect(ringCircumferenceKm(lat), String(lat)).toBeCloseTo(globeCirc, 6);
    }
  });
  it("40,030 km at the equator with R = 6371.0088 (the 40,075 km figure belongs to the ellipsoid), half that at 60 S, a point at the pole", () => {
    expect(ringCircumferenceKm(0)).toBeCloseTo(2 * Math.PI * R, 6); // 40,030.23
    expect(ringCircumferenceKm(0)).toBeCloseTo(40030.23, 1);
    expect(ringCircumferenceKm(-60)).toBeCloseTo(20015.11, 1);
    expect(ringCircumferenceKm(90)).toBeCloseTo(0, 6);
  });
});

describe("3. flat distance is linear in k, and reproduces the golden table", () => {
  it("flatDistanceKm(a, b, k) = k x flatDistanceKm(a, b, 1) for 20 random pairs and several k", () => {
    for (let i = 0; i < 20; i++) {
      const a = randomPlace();
      const b = randomPlace();
      const one = flatDistanceKm(a, b, 1);
      for (const k of [K_EQ, K_60S, 0.5, 0.9]) expect(flatDistanceKm(a, b, k), `${i} ${k}`).toBeCloseTo(k * one, 6);
    }
  });
  it("golden table (OurAirports coordinates, R = 6371.0088): globe and flat distances at k = 1, 2/pi and 60 S to 1 km", () => {
    for (const [a, b, globe, flat] of GOLDEN) {
      expect(Math.abs(haversineKm(ap(a), ap(b)) - globe), `${a}-${b} globe`).toBeLessThan(1);
      [1, K_EQ, K_60S].forEach((k, i) => expect(Math.abs(flatDistanceKm(ap(a), ap(b), k) - flat[i]!), `${a}-${b} flat k=${k.toFixed(3)}`).toBeLessThan(1));
    }
  });
  it("golden table: the globe's route drawn on the disc (k = 1 and 2/pi) within 1 km, and the break-even scale and latitude", () => {
    for (const [a, b, , , mapped, kStar, lat] of GOLDEN) {
      const r1 = flightRoute(ap(a), ap(b), 90);
      const r2 = flightRoute(ap(a), ap(b), 0);
      expect(Math.abs(r1.mappedKm - mapped[0]), `${a}-${b} mapped k=1`).toBeLessThan(1);
      expect(Math.abs(r2.mappedKm - mapped[1]), `${a}-${b} mapped k=2/pi`).toBeLessThan(1);
      const be = breakEvenMatchLat(ap(a), ap(b));
      expect(Math.abs(be.kStar - kStar), `${a}-${b} k*`).toBeLessThan(0.0006);
      expect(be.matchLatDeg, `${a}-${b} lat`).not.toBeNull();
      expect(Math.abs(be.matchLatDeg! - lat), `${a}-${b} lat`).toBeLessThan(0.1);
    }
  });
  it("the named examples: SYD-SCL 11,340 km on the globe and 16,347 km straight at the equator scale; LHR-JFK 5,540 and 3,765", () => {
    expect(haversineKm(ap("SYD"), ap("SCL"))).toBeCloseTo(11340, -1);
    expect(flatDistanceKm(ap("SYD"), ap("SCL"), K_EQ)).toBeCloseTo(16347, -1);
    expect(flatDistanceKm(ap("LHR"), ap("JFK"), K_EQ)).toBeCloseTo(3765, -1);
  });
  it("with the default (equator) scale the flat distance is longer than the globe's for the southern routes and shorter for the northern ones (the effect, not a verdict)", () => {
    for (const [a, b] of [["SYD", "SCL"], ["MEL", "SCL"], ["SYD", "JNB"], ["PER", "JNB"], ["JNB", "GRU"]] as const) expect(flatDistanceKm(ap(a), ap(b), K_EQ)).toBeGreaterThan(haversineKm(ap(a), ap(b)));
    for (const [a, b] of [["LHR", "JFK"], ["LAX", "NRT"], ["SYD", "LAX"], ["LHR", "SYD"], ["JFK", "HND"]] as const) expect(flatDistanceKm(ap(a), ap(b), K_EQ)).toBeLessThan(haversineKm(ap(a), ap(b)));
  });
});

describe("4. great-circle distances against published values (Air Miles Calculator, read 2026-12-17)", () => {
  it("our haversine on the published coordinates is within 0.05% of the published haversine (same sphere), and within 0.5% of the published Vincenty (ellipsoid)", () => {
    for (const [a, b, hav, vin] of PUBLISHED) {
      const d = haversineKm(P[a]!, P[b]!);
      expect(Math.abs(d / hav - 1), `${a}-${b} vs haversine`).toBeLessThan(0.0005);
      expect(Math.abs(d / vin - 1), `${a}-${b} vs Vincenty`).toBeLessThan(0.005);
    }
  });
  it("tighter: haversine within 0.5 km of the published haversine; our Vincenty within 0.5 km of the published Vincenty", () => {
    for (const [a, b, hav, vin] of PUBLISHED) {
      expect(Math.abs(haversineKm(P[a]!, P[b]!) - hav), `${a}-${b}`).toBeLessThan(0.5);
      expect(Math.abs(vincentyKm(P[a]!, P[b]!)! - vin), `${a}-${b}`).toBeLessThan(0.5);
    }
  });
  it("on the OurAirports positions it stays within 0.15% of the published haversine (the airport reference points differ by a few km)", () => {
    for (const [a, b, hav] of PUBLISHED) expect(Math.abs(haversineKm(ap(a), ap(b)) / hav - 1), `${a}-${b}`).toBeLessThan(0.0015);
  });
  it("closed forms: a quarter of the equator, pole to equator, half the Earth; WGS-84 equator quarter 10,018.754 km", () => {
    expect(haversineKm({ lat: 0, lon: 0 }, { lat: 0, lon: 90 })).toBeCloseTo((Math.PI / 2) * R, 6);
    expect(haversineKm({ lat: 90, lon: 0 }, { lat: 0, lon: 123 })).toBeCloseTo((Math.PI / 2) * R, 6);
    expect(haversineKm({ lat: 0, lon: 0 }, { lat: 0, lon: 180 })).toBeCloseTo(Math.PI * R, 6);
    expect(vincentyKm({ lat: 0, lon: 0 }, { lat: 0, lon: 90 })!).toBeCloseTo(10018.754, 2);
  });
  it("an identical pair and an antipodal pair never give NaN, anywhere in the route maths", () => {
    const a = { lat: -33.9, lon: 151.2 };
    const anti = { lat: 33.9, lon: -28.8 };
    for (const [p, q] of [[a, a], [a, anti], [{ lat: 90, lon: 0 }, { lat: -90, lon: 0 }]] as [LatLon, LatLon][]) {
      expect(Number.isNaN(haversineKm(p, q))).toBe(false);
      for (const lat of [90, 0, -60]) {
        const r = flightRoute(p, q, lat, 32);
        for (const v of [r.globeKm, r.flatKm, r.mappedKm, ...r.mappedCumKm, ...r.globePath.flatMap((x) => [x.lat, x.lon]), ...r.flatPath.flatMap((x) => [x.lat, x.lon])]) expect(Number.isFinite(v), `${lat}`).toBe(true);
      }
      const be = breakEvenMatchLat(p, q);
      expect(Number.isFinite(be.kStar)).toBe(true);
    }
    expect(haversineKm(a, anti)).toBeCloseTo(Math.PI * R, 3);
    expect(vincentyKm(a, a)).toBe(0);
    expect(vincentyKm({ lat: 0, lon: 0 }, { lat: 0.5, lon: 179.7 })).toBeNull();
  });
  it("the sphere and the ellipsoid differ by well under half a per cent in either direction", () => {
    for (const [a, b] of PUBLISHED) expect(Math.abs(vincentyKm(P[a]!, P[b]!)! / haversineKm(P[a]!, P[b]!) - 1), `${a}-${b}`).toBeLessThan(0.005);
  });
});

describe("5. flightRoute: sampling", () => {
  const a = ap("SYD");
  const b = ap("SCL");
  for (const lat of [90, 0, -60]) {
    it(`matching latitude ${lat}: n samples, both paths start and end exactly at the airports, equal steps on their own surface (0.1%), mappedCumKm monotone and ends at mappedKm`, () => {
      const n = 256;
      const r = flightRoute(a, b, lat, n);
      expect(r.matchLatDeg).toBe(lat);
      expect(r.k).toBeCloseTo(matchScale(lat), 12);
      expect(r.globePath.length).toBe(n);
      expect(r.flatPath.length).toBe(n);
      expect(r.mappedCumKm.length).toBe(n);
      expect(r.globePath[0]).toEqual({ lat: a.lat, lon: a.lon });
      expect(r.globePath[n - 1]).toEqual({ lat: b.lat, lon: b.lon });
      expect(r.flatPath[0]).toEqual({ lat: a.lat, lon: a.lon });
      expect(r.flatPath[n - 1]).toEqual({ lat: b.lat, lon: b.lon });
      const gStep = r.globeKm / (n - 1);
      for (let i = 1; i < n; i++) expect(Math.abs(haversineKm(r.globePath[i - 1]!, r.globePath[i]!) / gStep - 1), `globe ${i}`).toBeLessThan(0.001);
      const fStep = r.flatKm / (n - 1);
      for (let i = 1; i < n; i++) expect(Math.abs(flatDistanceKm(r.flatPath[i - 1]!, r.flatPath[i]!, r.k) / fStep - 1), `flat ${i}`).toBeLessThan(0.001);
      expect(r.mappedCumKm[0]).toBe(0);
      for (let i = 1; i < n; i++) expect(r.mappedCumKm[i]!).toBeGreaterThan(r.mappedCumKm[i - 1]!);
      expect(r.mappedCumKm[n - 1]).toBe(r.mappedKm);
      expect(r.mappedKm).toBeGreaterThanOrEqual(r.flatKm - 1e-6);
      expect(r.globeKm).toBeCloseTo(haversineKm(a, b), 9);
      expect(r.flatKm).toBeCloseTo(flatDistanceKm(a, b, r.k), 9);
    });
  }
  it("the flat path is a straight line on the disc: every sample lies on the chord (to a metre) when put back on the disc", () => {
    const r = flightRoute(a, b, 0, 64);
    const [x0, , z0] = surfacePointK(a.lat, a.lon, 1, r.k);
    const [x1, , z1] = surfacePointK(b.lat, b.lon, 1, r.k);
    for (const p of r.flatPath) {
      const [x, , z] = surfacePointK(p.lat, p.lon, 1, r.k);
      const cross = ((x1 - x0) * (z - z0) - (z1 - z0) * (x - x0)) / Math.hypot(x1 - x0, z1 - z0);
      expect(Math.abs(cross) * R).toBeLessThan(0.001);
    }
  });
  it("the matching latitude is clamped to the slider range, a bad n falls back to the default, and n = 2 is just the ends", () => {
    expect(flightRoute(a, b, -80).matchLatDeg).toBe(-75);
    expect(flightRoute(a, b, -75).matchLatDeg).toBe(-75);
    expect(flightRoute(a, b, 120).matchLatDeg).toBe(90);
    expect(flightRoute(a, b, Number.NaN).matchLatDeg).toBe(0);
    expect(flightRoute(a, b, 0).globePath.length).toBe(256);
    expect(flightRoute(a, b, 0, 2).globePath.length).toBe(2);
    expect(flightRoute(a, b, 0, 0).globePath.length).toBe(2);
  });
  it("crossing the date line makes no jump on the disc (Sydney to Los Angeles): no step is more than twice the average", () => {
    const r = flightRoute(ap("SYD"), ap("LAX"), 0, 256);
    const steps = r.mappedCumKm.slice(1).map((c, i) => c - r.mappedCumKm[i]!);
    expect(Math.max(...steps)).toBeLessThan(2 * (r.mappedKm / steps.length));
    expect(r.globePath.some((p) => Math.abs(p.lon) > 178)).toBe(true);
  });
});

describe("6. surfacePointK, the CPU twin of the shader", () => {
  it("at t = 0 it equals surfacePoint whatever k is", () => {
    for (const k of [1, K_EQ, 0.19]) for (const [lat, lon] of [[-33.9, 151.2], [51.5, -0.1], [90, 0], [-60, 179]] as const) expect(surfacePointK(lat, lon, 0, k)).toEqual(surfacePoint(lat, lon, 0));
  });
  it("at t = 1 it is the disc at scale k: radius k c, x = k c sin(lon), z = k c cos(lon), y = 0; at k = 1 it is geo.discPoint", () => {
    for (const k of [1, K_EQ, 0.19]) for (const [lat, lon] of [[-33.9, 151.2], [51.5, -0.1], [0, 90]] as const) {
      const c = (90 - lat) * (Math.PI / 180);
      const l = lon * (Math.PI / 180);
      const p = surfacePointK(lat, lon, 1, k);
      expect(p[0]).toBeCloseTo(k * c * Math.sin(l), 12);
      expect(p[2]).toBeCloseTo(k * c * Math.cos(l), 12);
      expect(Math.abs(p[1])).toBeLessThan(1e-12);
    }
    expect(surfacePointK(-33.9, 151.2, 1, 1)[0]).toBeCloseTo(discPoint(-33.9, 151.2)[0], 12);
  });
  it("three vertices, k = 1, 2/pi and 0.19, t = 0, 0.5, 1: x and z carry the factor (1 - t) + t k, y is unchanged", () => {
    for (const k of [1, K_EQ, 0.19]) for (const t of [0, 0.5, 1]) for (const [lat, lon] of [[-33.9, 151.2], [40.6, -73.8], [-26.1, 28.2]] as const) {
      const base = surfacePoint(lat, lon, t);
      const p = surfacePointK(lat, lon, t, k);
      const s = 1 - t + t * k;
      expect(p[0]).toBeCloseTo(base[0] * s, 12);
      expect(p[1]).toBe(base[1]);
      expect(p[2]).toBeCloseTo(base[2] * s, 12);
    }
  });
  it("fromDiscPointK inverts the disc position at scale k, and returns null outside the rim", () => {
    for (const k of [1, K_EQ, 0.19]) for (const [lat, lon] of [[-33.9, 151.2], [40.6, -73.8], [-59, 5], [0, 179]] as const) {
      const back = fromDiscPointK(surfacePointK(lat, lon, 1, k), k)!;
      expect(back.lat).toBeCloseTo(lat, 7);
      expect(back.lon).toBeCloseTo(lon, 7);
    }
    expect(fromDiscPointK([discRadiusKm(K_EQ) / R + 0.1, 0, 0], K_EQ)).toBeNull();
    expect(fromDiscPointK([0, 0, 0], 0.5)).toEqual({ lat: 90, lon: 0 });
    expect(fromDiscPointK([1, 0, 0], 0)).toBeNull();
  });
});

describe("breakEvenMatchLat", () => {
  it("is where the flat distance equals the globe distance, with null when k* is above 1 or below the cap, and 90 / k* = 1 for identical points", () => {
    const be = breakEvenMatchLat(ap("SYD"), ap("SCL"));
    expect(flatDistanceKm(ap("SYD"), ap("SCL"), be.kStar)).toBeCloseTo(haversineKm(ap("SYD"), ap("SCL")), 6);
    expect(be.matchLatDeg).toBeCloseTo(-26.3, 1);
    expect(breakEvenMatchLat(ap("SYD"), ap("SYD"))).toEqual({ kStar: 1, matchLatDeg: 90 });
    // k* below the cap: a pair so far south that only a smaller disc would make them agree
    const be2 = breakEvenMatchLat({ lat: -80, lon: 0 }, { lat: -80, lon: 120 });
    expect(be2.kStar).toBeLessThan(matchScale(-60));
    expect(be2.matchLatDeg).toBeNull();
    // meridian from the pole: equal at k = 1
    expect(breakEvenMatchLat({ lat: 90, lon: 0 }, { lat: 20, lon: 40 }).kStar).toBeCloseTo(1, 12);
  });
});

describe("playback helpers", () => {
  const r = flightRoute(ap("SYD"), ap("SCL"), 0, 256);
  it("positionAlong: 0 at the start, the end at the full distance and beyond, halfway is halfway (equal steps), negative clamps", () => {
    expect(positionAlong(r.globePath, r.globeKm, 0)).toEqual(r.globePath[0]);
    const end = positionAlong(r.globePath, r.globeKm, r.globeKm + 5000);
    expect(end.lat).toBeCloseTo(ap("SCL").lat, 9);
    expect(end.lon).toBeCloseTo(ap("SCL").lon, 9);
    expect(positionAlong(r.globePath, r.globeKm, -10)).toEqual(r.globePath[0]);
    const mid = positionAlong(r.globePath, r.globeKm, r.globeKm / 2);
    expect(haversineKm(ap("SYD"), mid)).toBeCloseTo(r.globeKm / 2, 0);
    const q = positionAlong(r.globePath, r.globeKm, r.globeKm * 0.3);
    expect(haversineKm(ap("SYD"), q)).toBeCloseTo(r.globeKm * 0.3, 0);
  });
  it("positionAlong follows the flat path at equal steps on the disc, and handles the date line (longitude wraps the short way)", () => {
    const f = positionAlong(r.flatPath, r.flatKm, r.flatKm / 2);
    expect(flatDistanceKm(ap("SYD"), f, r.k)).toBeCloseTo(r.flatKm / 2, 0);
    const across = positionAlong([{ lat: 0, lon: 170 }, { lat: 0, lon: -170 }], 100, 50);
    expect(Math.abs(across.lon)).toBeCloseTo(180, 6);
  });
  it("positionAlongCumulative walks the mapped route by its own cumulative distance: the cumulative value at a sample returns that sample", () => {
    for (const i of [0, 1, 50, 128, 254, 255]) {
      const p = positionAlongCumulative(r.globePath, r.mappedCumKm, r.mappedCumKm[i]!);
      expect(p.lat).toBeCloseTo(r.globePath[i]!.lat, 6);
      expect(p.lon).toBeCloseTo(r.globePath[i]!.lon, 6);
    }
    expect(positionAlongCumulative(r.globePath, r.mappedCumKm, r.mappedKm * 2).lat).toBeCloseTo(ap("SCL").lat, 9);
    expect(positionAlongCumulative(r.globePath, r.mappedCumKm, -1)).toEqual(r.globePath[0]);
    expect(positionAlongCumulative([], [], 5)).toEqual({ lat: 0, lon: 0 });
  });
  it("hours and speed: distance / speed, distance / time, and the inverse of each other", () => {
    expect(hoursAtSpeed(9000, 900)).toBe(10);
    expect(speedNeededKmh(11340, 770 / 60)).toBeCloseTo(11340 / (770 / 60), 9);
    expect(speedNeededKmh(100, 0)).toBe(Infinity);
    expect(hoursAtSpeed(100, 0)).toBe(Infinity);
    expect(speedNeededKmh(hoursAtSpeed(5000, 850) * 850, hoursAtSpeed(5000, 850))).toBeCloseTo(850, 9);
    expect(formatHoursMinutes(12.5)).toBe("12 h 30 min");
    expect(formatHoursMinutes(0.75)).toBe("45 min");
    expect(formatHoursMinutes(9)).toBe("9 h");
  });
});

describe("cruise speed default and range, with their sources", () => {
  it("900 km/h is Mach 0.85 at 11 km (902.9) to within 0.5%; the slider is 600 to 1,000 and clamps; narrowbodies Mach 0.79 is about 841", () => {
    expect(DEFAULT_CRUISE_KMH).toBe(900);
    expect([CRUISE_KMH_MIN, CRUISE_KMH_MAX]).toEqual([600, 1000]);
    expect(CRUISE_REFERENCES.widebodyKmh).toBeCloseTo(902.9, 1);
    expect(Math.abs(CRUISE_REFERENCES.widebodyKmh / DEFAULT_CRUISE_KMH - 1)).toBeLessThan(0.005);
    expect(CRUISE_REFERENCES.narrowbodyKmh).toBeCloseTo(839.2, 1);
    expect(CRUISE_REFERENCES.turbopropMaxCruiseKmh).toBeGreaterThan(CRUISE_KMH_MIN);
    expect(CRUISE_REFERENCES.soundSpeed11kmKmh).toBeCloseTo(1062.3, 1); // "about 1,060 km/h"
    expect(CRUISE_KMH_MAX).toBeGreaterThan(CRUISE_REFERENCES.widebodyKmh);
    expect(clampCruiseKmh(100)).toBe(600);
    expect(clampCruiseKmh(5000)).toBe(1000);
    expect(clampCruiseKmh(Number.NaN)).toBe(900);
  });
  it("every reference is an https URL with a retrieved date and a note naming what the page says", () => {
    expect(CRUISE_REFERENCES.sources.length).toBeGreaterThanOrEqual(4);
    for (const s of CRUISE_REFERENCES.sources) {
      expect(s.url).toMatch(/^https:\/\//);
      expect(s.retrieved).toMatch(/^2026-12-17$/);
      expect(s.note.length).toBeGreaterThan(20);
    }
    expect(CRUISE_REFERENCES.sources.some((s) => /airbus/.test(s.url))).toBe(true);
    expect(CRUISE_REFERENCES.sources.some((s) => /boeing/.test(s.url))).toBe(true);
  });
});
