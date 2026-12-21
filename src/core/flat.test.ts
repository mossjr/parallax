import { describe, expect, it } from "vitest";
import type { FlatParams, LatLon } from "../contracts/core";
import { subsolarPoint, sunAltAz, sunAngularDiameterDeg, sunDay } from "./astro";
import {
  DEFAULT_FLAT_PARAMS, OBSERVED_SUN_DIAMETER, describeFlatParams, flatSunSizeRange, flatAxisView, flatDomeHeight, flatLightDay, flatParams, flatStarPosition, flatStarView, flatSunPosition, flatSunView, flatSunViewFor,
} from "./flat";
import { discPoint, EARTH_RADIUS_KM, norm180 } from "./geo";
import { gmstDeg, MS_PER_HOUR } from "./time";

const R = EARTH_RADIUS_KM;
// The ARCHITECTURE 4.6 and 6.3 golden tables were computed with a 5,000 km, 52 km Sun (Vikram's script), so the tests that reproduce them pass those inputs explicitly.
// The defaults themselves (32 miles, 3,000 miles, round 3) are tested in "default parameters" below and in sources.test.ts.
const P: FlatParams = flatParams({ sunHeightKm: 5000, sunDiameterKm: 52 });
const HB: LatLon = { lat: -25.2876, lon: 152.7694 };

describe("golden tables (ARCHITECTURE 4.6), apex and sun 5000 km", () => {
  it("where the rotation axis appears: altitude, azimuth and distance, against the globe's celestial-pole altitude", () => {
    // formula: the axis is the point (0, apex, 0); the observer is at ground radius rho = (90 - lat) * R from the centre, so
    // altitude = atan(apex / rho), azimuth = 0 (north is toward the centre), distance = hypot(rho, apex)
    const cases: [string, LatLon, number, number][] = [["Hervey Bay", HB, 21.31, 13760], ["Sydney", { lat: -33.87, lon: 151.21 }, 19.95, 14653], ["Equator", { lat: 0, lon: 0 }, 26.55, 11187], ["London", { lat: 51.5, lon: -0.12 }, 49.43, 6582]];
    for (const [name, obs, alt, dist] of cases) {
      const v = flatAxisView(obs, P);
      expect(v.altDeg, name).toBeCloseTo(alt, 2);
      expect(Math.min(v.azDeg, 360 - v.azDeg), name).toBeLessThan(0.01);
      expect(v.distanceKm, name).toBeCloseTo(dist, -1);
    }
  });

  it("the equinox sun under 0 N, 0 E: altitude, azimuth, distance, angular diameter and ground distance", () => {
    // formula: alt = atan2(height, ground distance on the disc), az from north through east at the observer, distance = hypot(ground, height),
    // angular diameter = 2 atan(D / 2 / distance); the sun's ground point is discPoint(0, 0) = (0, 0, PI/2)
    const sun: LatLon = { lat: 0, lon: 0 };
    const under = flatSunViewFor(sun, sun, P);
    expect(under.altDeg).toBeCloseTo(90, 6);
    expect(under.distanceKm).toBeCloseTo(5000, 3);
    expect(under.angularDiameterDeg).toBeCloseTo(0.596, 3);
    expect(under.groundDistanceKm).toBeCloseTo(0, 3);
    const rows: [string, LatLon, number, number, number, number, number][] = [
      ["London", { lat: 51.5, lon: -0.12 }, 41.12, 179.79, 7602, 0.392, 5727],
      ["Equator 90E", { lat: 0, lon: 90 }, 19.46, 315.0, 15010, 0.198, 14153],
      ["Hervey Bay", HB, 12.7, 348.09, 22752, 0.131, 22195],
    ];
    for (const [name, obs, alt, az, dist, ang, ground] of rows) {
      const v = flatSunViewFor(obs, sun, P);
      expect(v.altDeg, name).toBeCloseTo(alt, 2);
      expect(v.azDeg, name).toBeCloseTo(az, 1);
      expect(v.distanceKm, name).toBeCloseTo(dist, -1);
      expect(v.angularDiameterDeg, name).toBeCloseTo(ang, 3);
      expect(v.groundDistanceKm, name).toBeCloseTo(ground, -1);
    }
  });

  it("the lit-circle edge is at atan(5000 / 14153) = 19.45 degrees, and Equator 90E sits exactly on it (inLight is 'ground distance <= radius')", () => {
    expect((Math.atan(5000 / 14153) * 180) / Math.PI).toBeCloseTo(19.45, 1);
    const edge = flatSunViewFor({ lat: 0, lon: 90 }, { lat: 0, lon: 0 }, P);
    expect(Math.abs(edge.groundDistanceKm - P.lightRadiusKm)).toBeLessThan(1);
    expect(flatSunViewFor({ lat: 0, lon: 89 }, { lat: 0, lon: 0 }, P).inLight).toBe(true);
    expect(flatSunViewFor({ lat: 0, lon: 91 }, { lat: 0, lon: 0 }, P).inLight).toBe(false);
  });

  it("default parameters: the Sun is the Flat Earth Wiki's 32 miles across and 3,000 miles up (round 3; sources.ts), the lit circle and the star dome are the architecture's", () => {
    const D = DEFAULT_FLAT_PARAMS;
    expect(D.sunDiameterKm).toBeCloseTo(51.499008, 6); // 32 mi x 1.609344
    expect(D.sunHeightKm).toBeCloseTo(4828.032, 6); // 3,000 mi x 1.609344
    expect(D.sunDiameterKm / 1.609344).toBeCloseTo(32, 12);
    expect(D.sunHeightKm / 1.609344).toBeCloseTo(3000, 9);
    expect({ ...D, sunHeightKm: 0, sunDiameterKm: 0 }).toEqual({ sunHeightKm: 0, sunDiameterKm: 0, lightRadiusKm: 14153, starApexHeightKm: 5000, starSurface: "dome", matchLatDeg: 90 });
    expect(Object.isFrozen(DEFAULT_FLAT_PARAMS)).toBe(true);
    expect(Math.SQRT2 * (Math.PI / 2) * R).toBeCloseTo(14153, 0);
    // overhead at the defaults: 2 atan(25.7495 / 4828.032) = 0.6111 degrees
    expect(flatSunViewFor({ lat: 0, lon: 0 }, { lat: 0, lon: 0 }, flatParams()).angularDiameterDeg).toBeCloseTo(0.6111, 3);
  });
});

describe("flat sun in time", () => {
  const t = Date.UTC(2026, 11, 14, 3);
  it("sits above discPoint(subsolarPoint) at the sun height", () => {
    const sub = subsolarPoint(t);
    const g = discPoint(sub.lat, sub.lon);
    const p = flatSunPosition(t, P);
    expect(p[0]).toBeCloseTo(g[0], 12);
    expect(p[2]).toBeCloseTo(g[2], 12);
    expect(p[1] * R).toBeCloseTo(5000, 6);
  });
  it("its ground radius moves between the tropics: 7,400 km at the June solstice, 12,600 km at the December solstice, PI/2 R at the equinox", () => {
    const radius = (when: number) => Math.hypot(flatSunPosition(when, P)[0], flatSunPosition(when, P)[2]) * R;
    expect(radius(Date.UTC(2026, 5, 21, 8))).toBeCloseTo(7402, -2);
    expect(radius(Date.UTC(2026, 11, 21, 20))).toBeCloseTo(12613, -2);
    expect(radius(Date.UTC(2026, 2, 20, 15))).toBeCloseTo((Math.PI * R) / 2, -2);
  });
  it("an observer under the sun sees it overhead; at 5,000 km on the ground it is at 45 degrees; the sun is due south of someone on the pole side", () => {
    const sub = subsolarPoint(t);
    expect(flatSunView(sub, t, P).altDeg).toBeCloseTo(90, 4);
    const lat = 90 - (Math.hypot(flatSunPosition(t, P)[0], flatSunPosition(t, P)[2]) * R - 5000) / R * (180 / Math.PI);
    const v = flatSunView({ lat, lon: sub.lon }, t, P);
    expect(v.altDeg).toBeCloseTo(45, 3);
    expect(v.distanceKm).toBeCloseTo(5000 * Math.SQRT2, 2);
    expect(v.azDeg).toBeCloseTo(180, 3);
  });
  it("the apparent size shrinks with distance (the model's own prediction); overhead 0.596 degrees", () => {
    const sub = subsolarPoint(t);
    const overhead = flatSunView(sub, t, P).angularDiameterDeg;
    expect(overhead).toBeCloseTo(0.596, 3);
    expect(flatSunView({ lat: -60, lon: norm180(sub.lon + 150) }, t, P).angularDiameterDeg).toBeLessThan(overhead / 2);
  });
  it("the straight-line altitude is never below 0 for any place and time (sampled 1,500 combinations)", () => {
    let min = 90;
    for (let i = 0; i < 1500; i++) {
      const obs = { lat: -89.5 + ((i * 37) % 179), lon: -180 + ((i * 53) % 360) };
      const v = flatSunView(obs, Date.UTC(2026, (i * 3) % 12, 1 + (i % 28), (i * 7) % 24), P);
      min = Math.min(min, v.altDeg);
    }
    expect(min).toBeGreaterThanOrEqual(0);
  });
  it("a taller sun is higher in the sky; a smaller lit circle leaves more places dark", () => {
    expect(flatSunView(HB, t, flatParams({ sunHeightKm: 8000 })).altDeg).toBeGreaterThan(flatSunView(HB, t, flatParams({ sunHeightKm: 3000 })).altDeg);
    expect(flatSunView(HB, t, flatParams({ lightRadiusKm: 100 })).inLight).toBe(false);
    expect(flatSunView(HB, t, flatParams({ lightRadiusKm: 40000 })).inLight).toBe(true);
  });
  it("with the default lit circle the equator has a 12 hour day at the equinox (within 1 minute); 10,007 km would give 8 hours", () => {
    const len = (d: ReturnType<typeof flatLightDay>) => {
      const h = (d.sunset! - d.sunrise!) / MS_PER_HOUR;
      return h > 0 ? h : h + 24;
    };
    const day = flatLightDay({ lat: 0, lon: 100 }, Date.UTC(2026, 2, 20, 0), P);
    expect(day.state).toBe("normal");
    expect(Math.abs(len(day) - 12)).toBeLessThan(1 / 60);
    expect(Math.abs(len(flatLightDay({ lat: 0, lon: 100 }, Date.UTC(2026, 2, 20, 0), flatParams({ lightRadiusKm: (Math.PI * R) / 2 }))) - 8)).toBeLessThan(0.3);
  });
  it("lit-all-window and dark-all-window states", () => {
    expect(flatLightDay({ lat: 10, lon: 10 }, Date.UTC(2026, 5, 1), flatParams({ lightRadiusKm: 100000 })).state).toBe("lit-all-window");
    expect(flatLightDay({ lat: -80, lon: 10 }, Date.UTC(2026, 5, 1), flatParams({ lightRadiusKm: 100 })).state).toBe("dark-all-window");
  });
  it("both models agree WHEN solar noon is, and the flat sun is due north at that moment at Hervey Bay (it is north of the latitude in December)", () => {
    const d = sunDay(HB, Date.UTC(2026, 11, 13, 14));
    const globe = sunAltAz(HB, d.solarNoon);
    const flat = flatSunView(HB, d.solarNoon, P);
    expect(globe.altDeg).toBeGreaterThan(85);
    expect(flat.altDeg).toBeGreaterThan(60);
    expect(Math.min(flat.azDeg, 360 - flat.azDeg)).toBeLessThan(3);
  });
  it("lists its parameters with defaults for the 'Model parameters' section", () => {
    const rows = describeFlatParams(P);
    expect(rows.map((r) => r.key)).toEqual(["sunHeightKm", "sunDiameterKm", "lightRadiusKm", "starSurface", "starApexHeightKm"]);
    expect(rows.find((r) => r.key === "sunHeightKm")).toMatchObject({ value: 5000, default: DEFAULT_FLAT_PARAMS.sunHeightKm, unit: "km" });
    expect(describeFlatParams(flatParams({ starSurface: "plane" })).find((r) => r.key === "starApexHeightKm")!.label).toBe("Star height");
  });
});

describe("flat stars and the dome", () => {
  const t = Date.UTC(2026, 11, 14, 12);
  it("dome height: apex over the pole, 0 at the rim, a half-ellipsoid between; plane is constant", () => {
    expect(flatDomeHeight(0, P) * R).toBeCloseTo(5000, 6);
    expect(flatDomeHeight(Math.PI, P)).toBeCloseTo(0, 9);
    expect(flatDomeHeight(Math.PI / 2, P) * R).toBeCloseTo(5000 * Math.sqrt(0.75), 6);
    expect(flatDomeHeight(1.234, flatParams({ starSurface: "plane", starApexHeightKm: 7000 })) * R).toBeCloseTo(7000, 6);
  });
  it("Polaris sits almost over the centre (within about 70 km), at nearly the apex; Sigma Octantis almost on the rim ring", () => {
    const p = flatStarPosition(37.95456, 89.26411, t, P);
    expect(Math.hypot(p[0], p[2]) * R).toBeLessThan(80);
    expect(p[1] * R).toBeGreaterThan(4990);
    const s = flatStarPosition(317.19, -88.956, t, P);
    expect(Math.hypot(s[0], s[2]) * R).toBeGreaterThan(Math.PI * R - 130);
    expect(s[1] * R).toBeLessThan(700); // the dome is only 540 km up there
  });
  it("a star is above the point where it is overhead (dec, ra - GMST), with precession applied", () => {
    // base longitude for a star at (ra, dec): ra' - GMST; the position is rho * r(lon) with rho = (90 - dec') in radians
    const ra = 100;
    const dec = 20;
    const p = flatStarPosition(ra, dec, t, P);
    const lon = Math.atan2(p[0], p[2]) * (180 / Math.PI);
    const rho = Math.hypot(p[0], p[2]);
    expect(rho * (180 / Math.PI)).toBeGreaterThan(69.9); // about 90 - 20 = 70 degrees
    expect(rho * (180 / Math.PI)).toBeLessThan(70.2);
    expect(Math.abs(norm180(lon - (ra + 0.4 - gmstDeg(t))))).toBeLessThan(0.5); // precession shifts RA by about 0.4 degrees by 2026
  });
  it("stars turn about the vertical axis: back after one sidereal day, 15.041 degrees an hour, in the westward direction (ground angle decreasing)", () => {
    const a = flatStarPosition(100, 20, t, P);
    const b = flatStarPosition(100, 20, t + 23.9344696 * MS_PER_HOUR, P);
    for (let k = 0; k < 3; k++) expect(b[k]! * R).toBeCloseTo(a[k]! * R, 0);
    const c = flatStarPosition(100, 20, t + MS_PER_HOUR, P);
    const ang = (v: readonly number[]) => (Math.atan2(v[0]!, v[2]!) * 180) / Math.PI;
    expect(norm180(ang(c) - ang(a))).toBeCloseTo(-15.041, 1);
  });
  it("every star gives finite horizon coordinates for observers all over the disc, including the centre and the rim", () => {
    const obsList: LatLon[] = [HB, { lat: 90, lon: 0 }, { lat: -90, lon: 0 }, { lat: 0, lon: 180 }, { lat: 45, lon: -120 }];
    for (const obs of obsList) {
      for (const [ra, dec] of [[0, 0], [90, 60], [200, -50], [300, -89], [10, 89]] as const) {
        const v = flatStarView(ra, dec, obs, t, P);
        expect(Number.isFinite(v.altDeg)).toBe(true);
        expect(v.azDeg).toBeGreaterThanOrEqual(0);
        expect(v.azDeg).toBeLessThan(360);
        expect(v.distanceKm).toBeGreaterThan(0);
      }
    }
  });
  it("the pivot of every trail is the axis: a star's apparent direction circles flatAxisView, at the same elevation as that point for the star at the pole", () => {
    const axis = flatAxisView(HB, P);
    const polaris = flatStarView(37.95456, 89.26411, HB, t, P);
    expect(Math.abs(polaris.altDeg - axis.altDeg)).toBeLessThan(0.3);
    expect(angDiff(polaris.azDeg, axis.azDeg)).toBeLessThan(1);
  });
});
describe("sun size over a day (the flat model's own prediction) and the observed value", () => {
  const dayStart = Date.UTC(2026, 11, 13, 14); // 00:00 14 Dec, Brisbane
  it("observed range is the NASA Sun Fact Sheet's: 1887 to 1952 arcsec, mean 1919 (0.5331 degrees)", () => {
    expect(OBSERVED_SUN_DIAMETER.meanDeg).toBeCloseTo(0.5331, 4);
    expect(OBSERVED_SUN_DIAMETER.minDeg).toBeCloseTo(0.5242, 4);
    expect(OBSERVED_SUN_DIAMETER.maxDeg).toBeCloseTo(0.5422, 4);
    expect(OBSERVED_SUN_DIAMETER.url).toMatch(/nssdc\.gsfc\.nasa\.gov/);
  });
  it("the sun's apparent size at every sample of Hervey Bay's lit day lies between the overhead size and the lit-edge size, and the range is wide", () => {
    const r = flatSunSizeRange(HB, dayStart, P)!;
    const overhead = 2 * Math.atan(26 / 5000) * (180 / Math.PI);
    const edge = 2 * Math.atan(26 / Math.hypot(14153, 5000)) * (180 / Math.PI);
    expect(r.maxDeg).toBeLessThanOrEqual(overhead + 1e-9);
    expect(r.minDeg).toBeGreaterThanOrEqual(edge - 1e-9);
    expect(r.maxDeg / r.minDeg).toBeGreaterThan(1.5); // clearly visible change, which is what a reader is meant to see
    expect(r.litSamples).toBeGreaterThan(100);
    expect(r.maxAtMs).toBeGreaterThan(r.minAtMs - 24 * MS_PER_HOUR);
  });
  it("the reported extremes are real samples of flatSunView, and sizes shrink with a taller sun and grow with a wider one", () => {
    const r = flatSunSizeRange(HB, dayStart, P)!;
    expect(flatSunView(HB, r.minAtMs, P).angularDiameterDeg).toBeCloseTo(r.minDeg, 12);
    expect(flatSunView(HB, r.maxAtMs, P).angularDiameterDeg).toBeCloseTo(r.maxDeg, 12);
    expect(flatSunSizeRange(HB, dayStart, flatParams({ sunHeightKm: 9000, sunDiameterKm: 52 }))!.maxDeg).toBeLessThan(r.maxDeg);
    expect(flatSunSizeRange(HB, dayStart, flatParams({ sunHeightKm: 5000, sunDiameterKm: 104 }))!.maxDeg).toBeCloseTo(r.maxDeg * 2, 2);
  });
  it("null when the observer is never inside the lit circle in the window", () => {
    expect(flatSunSizeRange(HB, dayStart, flatParams({ lightRadiusKm: 100 }))).toBeNull();
  });
  it("the globe model's own sun size stays inside the observed range through the year", () => {
    let lo = 1;
    let hi = 0;
    for (let d = 0; d < 365; d += 5) {
      const v = sunAngularDiameterDeg(Date.UTC(2026, 0, 1 + d));
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    expect(lo).toBeGreaterThan(OBSERVED_SUN_DIAMETER.minDeg - 0.0005);
    expect(hi).toBeLessThan(OBSERVED_SUN_DIAMETER.maxDeg + 0.0005);
  });
});

const angDiff = (a: number, b: number) => Math.abs(norm180(a - b));
