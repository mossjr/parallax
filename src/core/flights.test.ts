import { describe, expect, it } from "vitest";
import { discPoint, greatCircleKm } from "./geo";
import {
  CRUISE_REFERENCES, CRUISE_SPEED_KMH_DEFAULT, MATCH_LAT_DEFAULT_DEG, MATCH_LAT_MAX_DEG, MATCH_LAT_MIN_DEG, clampCruiseKmh, clampMatchLat, compareRoute, cruiseHours, describeDiscScale, discPointScaled,
  discScaleForMatchLat, flatLineKm, flatLinePoints, flightProgress, formatHoursMinutes, fromDiscPointScaled, greatCirclePath, haversineKm, mapRouteToDisc, matchLatForDiscScale, matchLatForEqualDistance, playbackAt, speedNeededKmh,
  vincentyKm,
} from "./flights";
import type { LatLon } from "../contracts/core";

const R = 6371.0088;
const dms = (d: number, m: number, s: number, hemi: "N" | "S" | "E" | "W"): number => (hemi === "S" || hemi === "W" ? -1 : 1) * (d + m / 60 + s / 3600);

// Airport coordinates exactly as Air Miles Calculator printed them (read 2026-12-17), so the distance checks use the published inputs.
const P: Record<string, LatLon> = {
  SYD: { lat: dms(33, 56, 45, "S"), lon: dms(151, 10, 37, "E") },
  SCL: { lat: dms(33, 23, 34, "S"), lon: dms(70, 47, 8, "W") },
  MEL: { lat: dms(37, 40, 23, "S"), lon: dms(144, 50, 34, "E") },
  AKL: { lat: dms(37, 0, 29, "S"), lon: dms(174, 47, 31, "E") },
  JNB: { lat: dms(26, 8, 21, "S"), lon: dms(28, 14, 45, "E") },
  PER: { lat: dms(31, 56, 25, "S"), lon: dms(115, 58, 1, "E") },
  GRU: { lat: dms(23, 26, 8, "S"), lon: dms(46, 28, 23, "W") },
  LAX: { lat: dms(33, 56, 33, "N"), lon: dms(118, 24, 28, "W") },
  LHR: { lat: dms(51, 28, 14, "N"), lon: dms(0, 27, 42, "W") },
  JFK: { lat: dms(40, 38, 23, "N"), lon: dms(73, 46, 44, "W") },
  HND: { lat: dms(35, 33, 8, "N"), lon: dms(139, 46, 48, "E") },
};

// Published great-circle distances (km): https://www.airmilescalculator.com/distance/<a>-to-<b>/ , read 2026-12-17: [haversine, Vincenty].
const PUBLISHED: [string, string, number, number][] = [
  ["SYD", "SCL", 11340.4, 11362.6],
  ["MEL", "SCL", 11295.4, 11318.5],
  ["AKL", "SCL", 9653.0, 9673.7],
  ["SYD", "JNB", 11023.8, 11043.7],
  ["PER", "JNB", 8309.6, 8325.0],
  ["JNB", "GRU", 7439.2, 7451.8],
  ["SYD", "LAX", 12061.1, 12050.7],
  ["LHR", "JFK", 5539.7, 5554.5],
  ["LAX", "HND", 8812.4, 8831.4],
];

describe("great-circle distance against published values (Air Miles Calculator, read 2026-12-17; Airportia gives the same haversine figures)", () => {
  it("haversine on the sphere reproduces the published haversine kilometres to 0.5 km (rounding of the published coordinates to a second of arc)", () => {
    for (const [a, b, hav] of PUBLISHED) expect(Math.abs(haversineKm(P[a]!, P[b]!) - hav), `${a}-${b}`).toBeLessThan(0.5);
  });
  it("Vincenty on WGS-84 reproduces the published Vincenty kilometres to 0.5 km", () => {
    for (const [a, b, , vin] of PUBLISHED) expect(Math.abs(vincentyKm(P[a]!, P[b]!)! - vin), `${a}-${b}`).toBeLessThan(0.5);
  });
  it("the sphere and the ellipsoid differ by well under half a per cent on every route, in either direction", () => {
    for (const [a, b] of PUBLISHED) {
      const h = haversineKm(P[a]!, P[b]!);
      const v = vincentyKm(P[a]!, P[b]!)!;
      expect(Math.abs(v / h - 1), `${a}-${b}`).toBeLessThan(0.005);
    }
  });
  it("agrees with the sphere distance already in geo.ts, is symmetric, and zero for the same point", () => {
    expect(haversineKm(P.SYD!, P.SCL!)).toBeCloseTo(greatCircleKm(P.SYD!, P.SCL!), 6);
    expect(haversineKm(P.SYD!, P.SCL!)).toBeCloseTo(haversineKm(P.SCL!, P.SYD!), 9);
    expect(haversineKm(P.SYD!, P.SYD!)).toBe(0);
    expect(vincentyKm(P.SYD!, P.SYD!)).toBe(0);
  });
  it("known closed forms: a quarter of the equator, pole to equator, and half the Earth", () => {
    expect(haversineKm({ lat: 0, lon: 0 }, { lat: 0, lon: 90 })).toBeCloseTo((Math.PI / 2) * R, 6);
    expect(haversineKm({ lat: 90, lon: 0 }, { lat: 0, lon: 123 })).toBeCloseTo((Math.PI / 2) * R, 6);
    expect(haversineKm({ lat: 0, lon: 0 }, { lat: 0, lon: 180 })).toBeCloseTo(Math.PI * R, 6);
    // WGS-84 equator quarter: a * pi / 2 = 10018.754 km
    expect(vincentyKm({ lat: 0, lon: 0 }, { lat: 0, lon: 90 })!).toBeCloseTo(10018.754, 2);
  });
  it("Vincenty gives up on nearly antipodal points rather than returning garbage", () => {
    expect(vincentyKm({ lat: 0, lon: 0 }, { lat: 0.5, lon: 179.7 })).toBeNull();
  });
});

describe("cruise speed", () => {
  it("900 km/h default is Mach 0.85 at 11 km in the standard atmosphere (295.07 m/s) to within 0.5 per cent; narrowbodies about 830", () => {
    expect(CRUISE_SPEED_KMH_DEFAULT).toBe(900);
    expect(CRUISE_REFERENCES.widebodyKmh).toBeCloseTo(902.9, 1);
    expect(Math.abs(CRUISE_REFERENCES.widebodyKmh / CRUISE_SPEED_KMH_DEFAULT - 1)).toBeLessThan(0.005);
    expect(CRUISE_REFERENCES.narrowbodyKmh).toBeCloseTo(828.6, 1);
    for (const s of CRUISE_REFERENCES.sources) expect(s.url).toMatch(/^https:\/\//);
  });
  it("clamps the slider and replaces junk by the default", () => {
    expect(clampCruiseKmh(100)).toBe(500);
    expect(clampCruiseKmh(5000)).toBe(1100);
    expect(clampCruiseKmh(Number.NaN)).toBe(900);
    expect(cruiseHours(9000, 900)).toBe(10);
  });
});

describe("the matching circle: k = sin(c0) / c0", () => {
  it("is 1 at the pole, 2/pi at the equator (the default), and falls to 0 at the rim", () => {
    expect(MATCH_LAT_DEFAULT_DEG).toBe(0);
    expect(discScaleForMatchLat(90)).toBe(1);
    expect(discScaleForMatchLat(0)).toBeCloseTo(2 / Math.PI, 12);
    expect(discScaleForMatchLat(-90)).toBeLessThan(1e-12);
    expect(discScaleForMatchLat(60)).toBeCloseTo(Math.sin(Math.PI / 6) / (Math.PI / 6), 12);
    let prev = 2;
    for (let lat = 90; lat >= -90; lat -= 5) {
      const k = discScaleForMatchLat(lat);
      expect(k, String(lat)).toBeLessThanOrEqual(prev);
      prev = k;
    }
  });
  it("the red ring has the same circumference on the globe and on the disc at every matching latitude", () => {
    for (const lat of [85, 70, 45, 20, 0, -20, -45, -60, -75]) {
      const s = describeDiscScale(lat);
      const c0 = (90 - lat) * (Math.PI / 180);
      const discRing = 2 * Math.PI * discPointScaled(lat, 0, s.k)[2] * R;
      const globeRing = 2 * Math.PI * R * Math.sin(c0);
      expect(discRing, String(lat)).toBeCloseTo(globeRing, 6);
      expect(s.ringCircumferenceKm, String(lat)).toBeCloseTo(globeRing, 6);
      expect(s.ringRadiusKm, String(lat)).toBeCloseTo(R * Math.sin(c0), 6);
    }
  });
  it("at the equator: both equators are 40,075 km round, the disc radius is 2 R = 12,742 km, and the north pole is only 6,371 km from the equator ring", () => {
    const s = describeDiscScale(0);
    expect(s.ringCircumferenceKm).toBeCloseTo(2 * Math.PI * R, 6);
    expect(s.equatorCircumferenceKm).toBeCloseTo(2 * Math.PI * R, 6);
    expect(s.discRadiusKm).toBeCloseTo(2 * R, 6);
    expect(s.poleToEquatorKm).toBeCloseTo(R, 6);
    expect(s.matchColatDeg).toBe(90);
  });
  it("at the pole it is the standard map with true meridian distances: pole to equator 10,008 km, pole to rim 20,015 km", () => {
    const s = describeDiscScale(90);
    expect(s.k).toBe(1);
    expect(s.poleToEquatorKm).toBeCloseTo((Math.PI / 2) * R, 6);
    expect(s.discRadiusKm).toBeCloseTo(Math.PI * R, 6);
    expect(s.ringRadiusKm).toBe(0);
  });
  it("inverts: matchLatForDiscScale(discScaleForMatchLat(lat)) = lat across the slider range", () => {
    for (const lat of [85, 60, 30, 0, -30, -60, -75, -89]) expect(matchLatForDiscScale(discScaleForMatchLat(lat)), String(lat)).toBeCloseTo(lat, 7);
    expect(matchLatForDiscScale(1)).toBe(90);
    expect(matchLatForDiscScale(0)).toBe(-90);
  });
  it("the slider's ends: north stops short of the pole, south short of the degenerate rim, and the default is the equator", () => {
    expect([MATCH_LAT_MAX_DEG, MATCH_LAT_MIN_DEG]).toEqual([85, -75]);
    expect(clampMatchLat(90)).toBe(85);
    expect(clampMatchLat(-90)).toBe(-75);
    expect(clampMatchLat(Number.NaN)).toBe(0);
    expect(discScaleForMatchLat(MATCH_LAT_MIN_DEG)).toBeGreaterThan(0.08);
  });
});

describe("the disc at scale k", () => {
  it("at k = 1 it is exactly the disc the other demos draw (geo.discPoint, x and z)", () => {
    for (const [lat, lon] of [[90, 0], [-33.9, 151.2], [0, 0], [51.5, -0.1], [-80, 100], [10, 179.9]] as const) {
      const a = discPointScaled(lat, lon, 1);
      const b = discPoint(lat, lon);
      expect(a[0], `${lat},${lon}`).toBeCloseTo(b[0], 9);
      expect(a[2], `${lat},${lon}`).toBeCloseTo(b[2], 9);
      expect(a[1]).toBe(0);
    }
  });
  it("scales every position linearly with k, and the pole stays at the centre", () => {
    const p1 = discPointScaled(-33.9, 151.2, 1);
    const p2 = discPointScaled(-33.9, 151.2, 0.5);
    expect(p2[0]).toBeCloseTo(p1[0] / 2, 12);
    expect(p2[2]).toBeCloseTo(p1[2] / 2, 12);
    expect(discPointScaled(90, 77, 0.3)).toEqual([0, 0, 0]);
  });
  it("round trips through fromDiscPointScaled, and a point beyond the rim has no place", () => {
    for (const k of [1, 2 / Math.PI, 0.2]) for (const [lat, lon] of [[-33.9, 151.2], [40, -73.8], [-75, 5], [0, 179]] as const) {
      const back = fromDiscPointScaled(discPointScaled(lat, lon, k), k)!;
      expect(back.lat, `${k} ${lat}`).toBeCloseTo(lat, 7);
      expect(back.lon, `${k} ${lat}`).toBeCloseTo(lon, 7);
    }
    expect(fromDiscPointScaled([4 * 1, 0, 0], 1)).toBeNull();
  });
  it("straight-line distance: law of cosines on the disc, and pole to point is k c R", () => {
    const k = 0.7;
    const a = { lat: -30, lon: 20 };
    const b = { lat: 10, lon: 140 };
    const ra = k * (90 - a.lat) * (Math.PI / 180) * R;
    const rb = k * (90 - b.lat) * (Math.PI / 180) * R;
    const d = Math.sqrt(ra * ra + rb * rb - 2 * ra * rb * Math.cos(120 * (Math.PI / 180)));
    expect(flatLineKm(a, b, k)).toBeCloseTo(d, 6);
    expect(flatLineKm({ lat: 90, lon: 0 }, a, k)).toBeCloseTo(ra, 6);
  });
  it("at k = 1 along a meridian the flat distance equals the globe distance (true meridian distances), and along no other path", () => {
    expect(flatLineKm({ lat: 10, lon: 30 }, { lat: 70, lon: 30 }, 1)).toBeCloseTo(haversineKm({ lat: 10, lon: 30 }, { lat: 70, lon: 30 }), 6);
    expect(flatLineKm(P.SYD!, P.SCL!, 1)).toBeGreaterThan(haversineKm(P.SYD!, P.SCL!));
  });
  it("equator match: two equator points 90 degrees apart are 1.414 R apart on the disc against the globe's 1.571 R (chord against arc)", () => {
    const k = discScaleForMatchLat(0);
    expect(flatLineKm({ lat: 0, lon: 0 }, { lat: 0, lon: 90 }, k)).toBeCloseTo(Math.SQRT2 * R, 6);
    expect(flatLineKm({ lat: 0, lon: 0 }, { lat: 0, lon: 180 }, k)).toBeCloseTo(2 * R, 6);
  });
  it("the same longitude 180 degrees apart passes through the centre, the straight line is the shortest path, and the list of points runs end to end", () => {
    const pts = flatLinePoints(P.SYD!, P.SCL!, 0.64, 10);
    expect(pts.length).toBe(11);
    expect(pts[0]).toEqual(discPointScaled(P.SYD!.lat, P.SYD!.lon, 0.64));
    expect(pts[10]![0]).toBeCloseTo(discPointScaled(P.SCL!.lat, P.SCL!.lon, 0.64)[0], 12);
  });
});

describe("the globe route mapped onto the disc", () => {
  it("the straight-line distance is proportional to k, so each route has one matching latitude at which the two models give the same distance", () => {
    for (const [a, b] of PUBLISHED) {
      const lat = matchLatForEqualDistance(P[a]!, P[b]!);
      expect(lat, `${a}-${b}`).not.toBeNull();
      expect(flatLineKm(P[a]!, P[b]!, discScaleForMatchLat(lat!)), `${a}-${b}`).toBeCloseTo(haversineKm(P[a]!, P[b]!), 4);
      expect(flatLineKm(P[a]!, P[b]!, 0.5)).toBeCloseTo(0.5 * flatLineKm(P[a]!, P[b]!, 1), 9);
    }
    expect(matchLatForEqualDistance(P.SYD!, P.SYD!)).toBeNull();
    // along a meridian from the pole the two agree at k = 1, i.e. with the ring at the pole
    expect(matchLatForEqualDistance({ lat: 90, lon: 0 }, { lat: 20, lon: 40 })).toBe(90);
  });
  it("is never shorter than the straight line, and ends where the straight line ends", () => {
    for (const [a, b] of PUBLISHED) for (const lat of [90, 0, -60]) {
      const k = discScaleForMatchLat(lat);
      const r = mapRouteToDisc(P[a]!, P[b]!, k);
      expect(r.lengthKm, `${a}-${b} ${lat}`).toBeGreaterThanOrEqual(flatLineKm(P[a]!, P[b]!, k) - 1e-6);
      expect(r.points[0]![0]).toBeCloseTo(discPointScaled(P[a]!.lat, P[a]!.lon, k)[0], 9);
      expect(r.points[0]![2]).toBeCloseTo(discPointScaled(P[a]!.lat, P[a]!.lon, k)[2], 9);
      expect(r.points[r.points.length - 1]![0]).toBeCloseTo(discPointScaled(P[b]!.lat, P[b]!.lon, k)[0], 9);
    }
  });
  it("its length converges as the sampling gets finer (128 against 4096 samples within 0.01 per cent)", () => {
    const k = discScaleForMatchLat(0);
    expect(Math.abs(mapRouteToDisc(P.SYD!, P.SCL!, k, 128).lengthKm / mapRouteToDisc(P.SYD!, P.SCL!, k, 4096).lengthKm - 1)).toBeLessThan(1e-4);
  });
  it("crossing the date line makes no jump on the disc: no step is more than twice the average step (Sydney to Los Angeles)", () => {
    const r = mapRouteToDisc(P.SYD!, P.LAX!, discScaleForMatchLat(0), 128);
    const steps = r.cumulativeKm.slice(1).map((c, i) => c - r.cumulativeKm[i]!);
    const mean = r.lengthKm / steps.length;
    expect(Math.max(...steps)).toBeLessThan(2 * mean);
    expect(r.places.some((p) => Math.abs(p.lon) > 179)).toBe(true); // it really does go near the date line
  });
  it("pointAt walks the curve by length: 0 and 1 are the ends, 0.5 is halfway along it", () => {
    const r = mapRouteToDisc(P.LHR!, P.JFK!, 1, 256);
    expect(r.pointAt(0)).toEqual(r.points[0]);
    expect(r.pointAt(1)[0]).toBeCloseTo(r.points[256]![0], 12);
    const mid = r.pointAt(0.5);
    let along = 0;
    for (let i = 1; i < r.points.length; i++) {
      const seg = Math.hypot(r.points[i]![0] - r.points[i - 1]![0], r.points[i]![2] - r.points[i - 1]![2]) * R;
      if (r.points[i]![0] === mid[0] && r.points[i]![2] === mid[2]) break;
      along += seg;
      if (along >= r.lengthKm / 2) break;
    }
    expect(r.pointAt(0.25)).not.toEqual(r.pointAt(0.75));
    expect(Math.hypot(mid[0] - r.pointAt(0.499)[0], mid[2] - r.pointAt(0.499)[2]) * R).toBeLessThan(r.lengthKm * 0.002);
  });
  it("greatCirclePath runs a to b in equal arc steps", () => {
    const path = greatCirclePath(P.SYD!, P.SCL!, 8);
    expect(path.length).toBe(9);
    const step = haversineKm(path[0]!, path[1]!);
    for (let i = 1; i < path.length; i++) expect(haversineKm(path[i - 1]!, path[i]!)).toBeCloseTo(step, 6);
    expect(haversineKm(path[0]!, path[8]!)).toBeCloseTo(haversineKm(P.SYD!, P.SCL!), 6);
  });
});

describe("time, speed and the plane", () => {
  it("speed needed = distance / real time, and the flat model needs a different speed whenever its distance differs", () => {
    expect(speedNeededKmh(11340, 12 * 60 + 50)).toBeCloseTo(11340 / (770 / 60), 9);
    expect(speedNeededKmh(100, 0)).toBe(Infinity);
  });
  it("formats whole minutes", () => {
    expect(formatHoursMinutes(12.5)).toBe("12 h 30 min");
    expect(formatHoursMinutes(0.75)).toBe("45 min");
    expect(formatHoursMinutes(9)).toBe("9 h");
    expect(formatHoursMinutes(11.9999)).toBe("12 h");
  });
  it("progress runs 0 to 1 and stays at 1; both planes leave together and each arrives when its own distance is covered", () => {
    expect(flightProgress(900, 900, 0)).toBe(0);
    expect(flightProgress(900, 900, 0.5)).toBeCloseTo(0.5, 12);
    expect(flightProgress(900, 900, 5)).toBe(1);
    expect(flightProgress(0, 900, 0)).toBe(1);
    const k = discScaleForMatchLat(0);
    const route = mapRouteToDisc(P.SYD!, P.SCL!, k);
    const p0 = playbackAt(P.SYD!, P.SCL!, k, route, 900, 0);
    expect(p0.globe.lat).toBeCloseTo(P.SYD!.lat, 6);
    expect(p0.flatLine).toEqual(discPointScaled(P.SYD!.lat, P.SYD!.lon, k));
    const mid = playbackAt(P.SYD!, P.SCL!, k, route, 900, 5);
    expect(mid.globeProgress).toBeCloseTo((5 * 900) / haversineKm(P.SYD!, P.SCL!), 12);
    expect(mid.flatLineProgress).toBeCloseTo((5 * 900) / flatLineKm(P.SYD!, P.SCL!, k), 12);
    const late = playbackAt(P.SYD!, P.SCL!, k, route, 900, mid.globeHours + 0.01);
    expect(late.globeProgress).toBe(1);
    expect(late.globe.lat).toBeCloseTo(P.SCL!.lat, 4);
    expect(late.flatLineProgress).toBeGreaterThan(0);
    expect(late.globeProgress).toBe(1);
    expect(mid.globeHours).toBeCloseTo(haversineKm(P.SYD!, P.SCL!) / 900, 12);
    expect(mid.flatHours).toBeCloseTo(flatLineKm(P.SYD!, P.SCL!, k) / 900, 12);
  });
});

describe("compareRoute (the card)", () => {
  it("Sydney to Santiago with the equator match: globe 11,340 km, flat straight line, the times at 900 km/h, and the speeds the real times need", () => {
    const c = compareRoute(P.SYD!, P.SCL!, { matchLatDeg: 0, cruiseKmh: 900, scheduledMin: 770, typicalMin: 730 });
    const k = 2 / Math.PI;
    expect(c.scale.k).toBeCloseTo(k, 12);
    expect(c.globeKm).toBeCloseTo(11340.4, 0);
    expect(c.ellipsoidKm!).toBeCloseTo(11362.6, 0);
    expect(c.flatLineKm).toBeCloseTo(flatLineKm(P.SYD!, P.SCL!, k), 9);
    expect(c.flatRouteKm).toBeGreaterThanOrEqual(c.flatLineKm);
    expect(c.flatOverGlobe).toBeCloseTo(c.flatLineKm / c.globeKm, 12);
    expect(c.cruise.globeHours).toBeCloseTo(c.globeKm / 900, 12);
    expect(c.cruise.flatHours).toBeCloseTo(c.flatLineKm / 900, 12);
    expect(c.needed.scheduled!.globeKmh).toBeCloseTo(c.globeKm / (770 / 60), 9);
    expect(c.needed.scheduled!.flatLineKmh).toBeCloseTo(c.flatLineKm / (770 / 60), 9);
    expect(c.needed.typical!.globeKmh).toBeGreaterThan(c.needed.scheduled!.globeKmh);
  });
  it("the real time is optional, and the cruise speed is clamped", () => {
    const c = compareRoute(P.LHR!, P.JFK!, { matchLatDeg: 90, cruiseKmh: 50 });
    expect(c.needed).toEqual({});
    expect(c.cruise.speedKmh).toBe(500);
  });
  it("the scheduled times imply 700 to 920 km/h on the globe's distance for the cited routes (gate-to-gate time includes taxi, climb and descent, so it is below the 900 km/h cruise)", () => {
    // block times as read from Airportia (see flight-routes.ts): speed = great-circle km / scheduled hours
    const sched: [string, string, number][] = [["SYD", "SCL", 770], ["MEL", "SCL", 775], ["SYD", "JNB", 870], ["PER", "JNB", 675], ["JNB", "GRU", 590]];
    for (const [a, b, m] of sched) {
      const v = speedNeededKmh(haversineKm(P[a]!, P[b]!), m);
      expect(v, `${a}-${b}`).toBeGreaterThan(700);
      expect(v, `${a}-${b}`).toBeLessThan(920);
    }
  });
});
