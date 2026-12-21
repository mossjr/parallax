// The shared "Disc scale" (ARCHITECTURE 6.10): the Match latitude, k = sin(c0) / c0, and every flat function that reads it.
//  1. GOLDEN: with the default (90, k = 1) every flat number is what the code gave before the disc scale existed. tests/fixtures/disc-scale-golden.json was written by running the
//     flat functions (flat.ts, moon.ts) of main at b3aae78, which have no scale, over 8 observers x 6 instants x 2 parameter sets (sun, 12 stars, axis, Moon with and without a lock,
//     light day, sun size range, dome heights, earthOcclusion).
//  2. ORACLE: at other scales the same quantities are worked out again here, in km on a plane (polar coordinates, own east and north), not through the code's scene units or frames.
//  3. INVARIANTS: the equator ring at k = 2 / pi is 40,030 km; the matching circle has the globe's radius R cos(matchLat); north-south distances are k times the true ones; heights and sizes stay in km.
// (tests/disc-scale.test.ts is the Flights engine's shader twin, a different test.)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { FlatParams, LatLon } from "../src/contracts/core";
import { precessFromJ2000 } from "../src/core/astro";
import {
  DISC_MATCH_LAT_DEFAULT_DEG, DISC_MATCH_LAT_MAX_DEG, DISC_MATCH_LAT_MIN_DEG, DISC_SCALE_PRESETS, LIT_RADIUS_POLICY,
  clampDiscMatchLat, discKOf, discPointK, discRimK, discScaleK, discScaleReadout, eastWestFactor, litRadiusKm, matchLatOf,
} from "../src/core/disc-scale";
import { DEFAULT_FLAT_PARAMS, flatAxisView, flatDomeHeight, flatLightDay, flatParams, flatStarPosition, flatStarView, flatSunPosition, flatSunSizeRange, flatSunView, flatSunViewFor } from "../src/core/flat";
import { matchScale } from "../src/core/flights";
import { EARTH_RADIUS_KM, norm360 } from "../src/core/geo";
import { earthOcclusion, flatMoonLockAxesAt, flatMoonPosition, flatMoonView, flatMoonViewFor, moonGroundPoint, resolveMoonParams } from "../src/core/moon";
import { gmstDeg } from "../src/core/time";

const R = EARTH_RADIUS_KM;
const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

/* ------------------------------------------------------------------ 1. golden */
interface Row {
  p?: number;
  o: LatLon;
  t?: number;
  sunPos?: number[];
  sun?: Record<string, unknown>;
  stars?: Record<string, number>[];
  starPos?: number[][];
  axis?: Record<string, number>;
  moonPos?: number[];
  moon?: Record<string, unknown>;
  moonLocked?: Record<string, unknown>;
  lockAxes?: { north: number[]; face: number[] };
  day?: Record<string, unknown>;
  size?: Record<string, unknown> | null;
}
const golden = JSON.parse(readFileSync(new URL("./fixtures/disc-scale-golden.json", import.meta.url), "utf8")) as {
  rows: Row[];
  dome: number[][];
  occlusion: [number[], number[], number, number][];
};
const STARS = [
  { raDeg: 37.95, decDeg: 89.26 }, { raDeg: 101.29, decDeg: -16.72 }, { raDeg: 213.92, decDeg: 19.18 }, { raDeg: 186.65, decDeg: -63.1 }, { raDeg: 88.79, decDeg: 7.41 },
  { raDeg: 279.23, decDeg: 38.78 }, { raDeg: 152.09, decDeg: 11.97 }, { raDeg: 24.43, decDeg: -57.24 }, { raDeg: 310.36, decDeg: 45.28 }, { raDeg: 0, decDeg: 0 }, { raDeg: 180, decDeg: -89 }, { raDeg: 90, decDeg: 60 },
];
const LOCK = { lat: 20, lon: 100 };
const PARAMS = [flatParams(), flatParams({ sunHeightKm: 3000, lightRadiusKm: 12000, starApexHeightKm: 6000, starSurface: "plane" })];

/** Every number in `got` is `want`'s to 1e-12 (relative to the larger of the two, or absolute 1e-12 near zero). Objects, arrays and null are walked. */
function same(got: unknown, want: unknown, path: string): void {
  if (typeof want === "number") {
    expect(typeof got, path).toBe("number");
    const g = got as number;
    expect(Math.abs(g - want) <= 1e-12 * Math.max(1, Math.abs(g), Math.abs(want)), `${path}: ${g} vs ${want}`).toBe(true);
  } else if (Array.isArray(want)) {
    expect(Array.isArray(got), path).toBe(true);
    expect((got as unknown[]).length, path).toBe(want.length);
    want.forEach((w, i) => same((got as unknown[])[i], w, `${path}[${i}]`));
  } else if (want && typeof want === "object") {
    for (const [k, w] of Object.entries(want)) same((got as Record<string, unknown>)[k], w, `${path}.${k}`);
  } else expect(got, path).toEqual(want);
}

describe("k = 1 (the default, 90) reproduces today's numbers exactly", () => {
  for (const [label, withMatchLat] of [["no matchLatDeg at all (an old caller)", false], ["matchLatDeg = 90", true]] as const) {
    it(`${label}: sun, stars, axis, Moon (with and without a lock), light day, sun size, to 1e-12`, () => {
      const P = PARAMS.map((p) => (withMatchLat ? { ...p, matchLatDeg: 90 } : (({ matchLatDeg: _m, ...rest }) => rest as FlatParams)(p)));
      for (const row of golden.rows) {
        const p = P[row.p!]!;
        const at = `${row.p}/${row.o.lat},${row.o.lon}${row.t ? "/" + row.t : ""}`;
        if (row.sun) {
          same(flatSunPosition(row.t!, p), row.sunPos, `${at} sunPos`);
          same(flatSunView(row.o, row.t!, p), row.sun, `${at} sun`);
          STARS.forEach((s, i) => same(flatStarView(s.raDeg, s.decDeg, row.o, row.t!, p), row.stars![i], `${at} star ${i}`));
          STARS.slice(0, 3).forEach((s, i) => same(flatStarPosition(s.raDeg, s.decDeg, row.t!, p), row.starPos![i], `${at} starPos ${i}`));
          same(flatAxisView(row.o, p), row.axis, `${at} axis`);
          same(flatMoonPosition(row.t!, p), row.moonPos, `${at} moonPos`);
          same(flatMoonView(row.o, row.t!, p, null), row.moon, `${at} moon`);
          same(flatMoonView(row.o, row.t!, p, LOCK), row.moonLocked, `${at} moon locked`);
          same(flatMoonLockAxesAt(LOCK, row.t!, p), row.lockAxes, `${at} lock axes`);
        } else {
          same(flatLightDay(row.o, Date.UTC(2026, 2, 20), p, 24), row.day, `${at} light day`);
          same(flatSunSizeRange(row.o, Date.UTC(2026, 2, 20), p, 24, 10), row.size, `${at} sun size`);
        }
      }
    });
  }
  it("the dome's height at every radius and earthOcclusion (the disc's rim at pi) are unchanged", () => {
    for (const [r, a, b] of golden.dome) {
      same(flatDomeHeight(r!, PARAMS[0]!), a, `dome ${r} dome`);
      same(flatDomeHeight(r!, PARAMS[1]!), b, `dome ${r} plane`);
    }
    for (const [a, b, m, v] of golden.occlusion) {
      same(earthOcclusion(a as [number, number, number], b as [number, number, number], m!), v, `occlusion ${String(a)}`);
      same(earthOcclusion(a as [number, number, number], b as [number, number, number], m!, 1), v, `occlusion k=1 ${String(a)}`);
    }
  });
  it("the default parameters carry matchLatDeg = 90, and 90 is k = 1", () => {
    expect(DEFAULT_FLAT_PARAMS.matchLatDeg).toBe(90);
    expect(discKOf(DEFAULT_FLAT_PARAMS)).toBe(1);
    expect(discKOf({})).toBe(1);
    expect(discKOf(undefined)).toBe(1);
    expect(Object.isFrozen(DEFAULT_FLAT_PARAMS)).toBe(true);
  });
});

/* ------------------------------------------------------------------ 2. an independent oracle, in km on a plane */
/** The point on the disc at scale k, km: radius k R colatitude, direction (sin lon, cos lon). */
const planar = (lat: number, lon: number, k: number): [number, number] => {
  const rho = k * R * (90 - lat) * D2R;
  return [rho * Math.sin(lon * D2R), rho * Math.cos(lon * D2R)];
};
/** Altitude, azimuth, slant distance and ground distance to a point `h` km above ground point `g`, from an observer on the disc. East = (cos lon, -sin lon), north = toward the centre = (-sin lon, -cos lon). */
function planarView(obs: LatLon, g: [number, number], h: number, k: number): { altDeg: number; azDeg: number; distanceKm: number; groundKm: number } {
  const o = planar(obs.lat, obs.lon, k);
  const dx = g[0] - o[0];
  const dz = g[1] - o[1];
  const l = obs.lon * D2R;
  const e = dx * Math.cos(l) - dz * Math.sin(l);
  const n = -dx * Math.sin(l) - dz * Math.cos(l);
  const ground = Math.hypot(dx, dz);
  return { altDeg: Math.atan2(h, Math.hypot(e, n)) * R2D, azDeg: norm360(Math.atan2(e, n) * R2D), distanceKm: Math.hypot(ground, h), groundKm: ground };
}
const ANGLE = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);

const OBS: LatLon[] = [{ lat: 0, lon: 0 }, { lat: 51.5, lon: -0.12 }, { lat: -33.87, lon: 151.21 }, { lat: 64.1, lon: -21.9 }, { lat: -54.8, lon: -68.3 }, { lat: 35.7, lon: 139.7 }];
const TIMES = [Date.UTC(2026, 2, 20, 12), Date.UTC(2026, 5, 21, 3, 30), Date.UTC(2026, 8, 22, 18, 15), Date.UTC(2026, 11, 21, 0)];
const MATCH_LATS = [90, 45, 0, -45, -75, 20];

describe("at other scales every flat view matches an independent calculation (km on a plane)", () => {
  for (const lat0 of MATCH_LATS) {
    const k = matchScale(lat0);
    const p: FlatParams = flatParams({ matchLatDeg: lat0 });
    it(`match latitude ${lat0} (k = ${k.toFixed(4)}): sun, five stars, the dome's axis and the Moon`, () => {
      for (const o of OBS) {
        for (const t of TIMES) {
          // the sun: over the sub-solar ground point, sunHeightKm up
          const s = flatSunView(o, t, p);
          const sg = flatSunPosition(t, p);
          const sunGround: [number, number] = [sg[0] * R, sg[2] * R];
          const w = planarView(o, sunGround, p.sunHeightKm, k);
          expect(s.altDeg).toBeCloseTo(w.altDeg, 7);
          expect(ANGLE(s.azDeg, w.azDeg)).toBeLessThan(1e-7);
          expect(s.groundDistanceKm).toBeCloseTo(w.groundKm, 5);
          expect(s.distanceKm).toBeCloseTo(w.distanceKm, 5);
          expect(sg[1]).toBeCloseTo(p.sunHeightKm / R, 12); // its height is the stated km
          // stars
          for (const st of STARS.slice(0, 5)) {
            const pr = precessFromJ2000(st.raDeg, st.decDeg, t);
            const lon = pr.raDeg - gmstDeg(t);
            const g = planar(pr.decDeg, lon, k);
            const rho = Math.hypot(g[0], g[1]);
            const rim = k * Math.PI * R;
            const h = p.starApexHeightKm * Math.sqrt(Math.max(0, 1 - (rho / rim) ** 2));
            const v = flatStarView(st.raDeg, st.decDeg, o, t, p);
            const wv = planarView(o, g, h, k);
            expect(v.altDeg).toBeCloseTo(wv.altDeg, 6);
            expect(ANGLE(v.azDeg, wv.azDeg)).toBeLessThan(1e-6);
            expect(v.distanceKm).toBeCloseTo(wv.distanceKm, 4);
          }
          // the axis: above the centre at the apex height
          const ax = flatAxisView(o, p);
          const wa = planarView(o, [0, 0], p.starApexHeightKm, k);
          expect(ax.altDeg).toBeCloseTo(wa.altDeg, 7);
          expect(ANGLE(ax.azDeg, wa.azDeg)).toBeLessThan(1e-6);
          // the Moon: over the (dec, ra - gmst) ground point at its own height
          const mg = moonGroundPoint(t);
          const mv = flatMoonView(o, t, p, null);
          const wm = planarView(o, planar(mg.lat, mg.lon, k), resolveMoonParams(p).moonHeightKm, k);
          expect(mv.altDeg).toBeCloseTo(wm.altDeg, 6);
          expect(ANGLE(mv.azDeg, wm.azDeg)).toBeLessThan(1e-6);
          expect(mv.distanceKm).toBeCloseTo(wm.distanceKm, 4);
        }
      }
    });
  }
  it("the sun's and the Moon's size and height stay in km: the slant distance straight overhead is the stated height, whatever k", () => {
    for (const lat0 of MATCH_LATS) {
      const p = flatParams({ matchLatDeg: lat0 });
      const v = flatSunViewFor({ lat: 10, lon: 20 }, { lat: 10, lon: 20 }, p);
      expect(v.distanceKm).toBeCloseTo(p.sunHeightKm, 9);
      expect(v.altDeg).toBeCloseTo(90, 9);
      expect(v.angularDiameterDeg).toBeCloseTo(2 * Math.atan(p.sunDiameterKm / 2 / p.sunHeightKm) * R2D, 9);
      const mp = resolveMoonParams(p);
      const mv = flatMoonViewFor({ lat: 10, lon: 20 }, { lat: 10, lon: 20 }, { lat: 0, lon: 0 }, p);
      expect(mv.distanceKm).toBeCloseTo(mp.moonHeightKm, 9);
      expect(mv.angularDiameterDeg).toBeCloseTo(2 * Math.atan(mp.moonDiameterKm / 2 / mp.moonHeightKm) * R2D, 9);
    }
  });
  it("the Moon with its face locked to a place: the face axis points from the Moon straight at the place on the scaled disc, and the axes are unit vectors", () => {
    for (const lat0 of [90, 0, -45]) {
      const p = flatParams({ matchLatDeg: lat0 });
      const a = flatMoonLockAxesAt(LOCK, TIMES[0]!, p);
      expect(Math.hypot(...a.face)).toBeCloseTo(1, 9);
      expect(Math.hypot(...a.north)).toBeCloseTo(1, 9);
      const mp = flatMoonPosition(TIMES[0]!, p);
      const L = discPointK(LOCK.lat, LOCK.lon, matchScale(lat0));
      const d = [L[0] - mp[0], L[1] - mp[1], L[2] - mp[2]];
      const dl = Math.hypot(d[0]!, d[1]!, d[2]!);
      for (let i = 0; i < 3; i++) expect(a.face[i]!).toBeCloseTo(d[i]! / dl, 9);
    }
  });
});

/* ------------------------------------------------------------------ 3. invariants */
describe("invariants of the disc scale", () => {
  it("k = sin(c0) / c0: 1 at the pole, 2 / pi at the equator, one function for every module (it is Flights' matchScale)", () => {
    expect(discScaleK(90)).toBe(1);
    expect(discScaleK(0)).toBeCloseTo(2 / Math.PI, 15);
    expect(discScaleK(45)).toBeCloseTo(Math.sin(45 * D2R) / (45 * D2R), 15);
    expect(discScaleK(-45)).toBeCloseTo(Math.sin(135 * D2R) / (135 * D2R), 15);
    expect(discScaleK(-75)).toBeCloseTo(Math.sin(165 * D2R) / (165 * D2R), 15);
    for (const lat of [90, 60, 45, 30, 0, -30, -45, -75]) expect(discScaleK(lat)).toBe(matchScale(lat));
  });
  it("at k = 2 / pi (the equator) the disc's equator is a ring of 40,030 km, the same as the globe's; the whole disc is 4 R across", () => {
    const k = discScaleK(0);
    const ring = 2 * Math.PI * Math.hypot(...planar(0, 33, k));
    expect(ring).toBeCloseTo(2 * Math.PI * R, 6);
    expect(ring).toBeCloseTo(40030.23, 1);
    const r = discScaleReadout(0);
    expect(r.equatorRingKm).toBeCloseTo(40030.23, 1);
    expect(r.globeEquatorKm).toBeCloseTo(40030.23, 1);
    expect(r.discRadiusKm).toBeCloseTo(2 * R, 6); // radius k pi R = 2 R
  });
  it("at the match latitude the disc's parallel has the globe's own radius R cos(lat): east-west distances are the globe's there, for every match latitude", () => {
    for (const lat0 of [85, 60, 45, 30, 0, -30, -45, -75]) {
      const k = discScaleK(lat0);
      expect(Math.hypot(...planar(lat0, 70, k))).toBeCloseTo(R * Math.cos(lat0 * D2R), 6);
      expect(eastWestFactor(lat0, k)).toBeCloseTo(1, 12);
      expect(discScaleReadout(lat0).matchRingKm).toBeCloseTo(2 * Math.PI * R * Math.cos(lat0 * D2R), 6);
    }
  });
  it("north-south distances are k times the true ones, at every latitude (a straight radial line)", () => {
    for (const lat0 of [90, 45, 0, -45]) {
      const p = flatParams({ matchLatDeg: lat0 });
      const k = discKOf(p);
      for (const [a, b] of [[10, 40], [-20, 5], [60, 80], [-50, -10]] as const) {
        const v = flatSunViewFor({ lat: a, lon: 25 }, { lat: b, lon: 25 }, p);
        expect(v.groundDistanceKm).toBeCloseTo(k * R * Math.abs(b - a) * D2R, 6);
      }
    }
  });
  it("east-west distances at latitude phi are k c / sin(c) times the true ones (c = colatitude): 1 at the match latitude, k at the pole, more to the south", () => {
    const k = discScaleK(0);
    expect(eastWestFactor(0, k)).toBeCloseTo(1, 12);
    expect(eastWestFactor(90, k)).toBeCloseTo(k, 12);
    expect(eastWestFactor(45, k)).toBeLessThan(1);
    expect(eastWestFactor(-45, k)).toBeGreaterThan(1);
    expect(eastWestFactor(-45, k)).toBeCloseTo((k * (135 * D2R)) / Math.sin(135 * D2R), 12);
    expect(eastWestFactor(-90, k)).toBe(Infinity);
    // at k = 1: pi / 2 at the equator (the disc's equator ring is 62,879 km against 40,030)
    expect(eastWestFactor(0, 1)).toBeCloseTo(Math.PI / 2, 12);
    const r = discScaleReadout(90);
    expect(r.equatorRingKm).toBeCloseTo(Math.PI * Math.PI * R, 6); // 62,879 km: pi^2 R, with the app's R = 6,371.0088
    expect(r.discRadiusKm).toBeCloseTo(20015.09, 1);
  });
  it("a longitude difference at the match latitude is the globe's arc R cos(lat0) dlon: two places 10 degrees apart on that parallel are that far apart along the ring", () => {
    for (const lat0 of [45, 0, -45]) {
      const k = discScaleK(lat0);
      const a = planar(lat0, 10, k);
      const b = planar(lat0, 20, k);
      const ring = Math.hypot(...a);
      const angle = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);
      expect(ring * Math.abs(angle)).toBeCloseTo(R * Math.cos(lat0 * D2R) * 10 * D2R, 6);
    }
  });
  it("the dome's rim is the disc's rim, k pi: height 0 there, the apex at the centre, and the dome is the same shape scaled", () => {
    for (const lat0 of [90, 45, 0, -45, -75]) {
      const p = flatParams({ matchLatDeg: lat0 });
      const rim = discRimK(discKOf(p));
      expect(flatDomeHeight(0, p)).toBeCloseTo(p.starApexHeightKm / R, 12);
      expect(flatDomeHeight(rim, p)).toBeCloseTo(0, 12);
      expect(flatDomeHeight(rim * 0.6, p)).toBeCloseTo((p.starApexHeightKm / R) * Math.sqrt(1 - 0.36), 12);
      expect(flatDomeHeight(rim * 1.2, p)).toBe(0);
      const plane = { ...p, starSurface: "plane" as const };
      expect(flatDomeHeight(rim * 0.9, plane)).toBeCloseTo(p.starApexHeightKm / R, 12);
    }
  });
  it("the disc point: k times the colatitude, in the same direction as the unscaled map", () => {
    expect(discPointK(90, 40, 0.5)).toEqual([0, 0, 0]);
    const k = 0.7;
    const [x, y, z] = discPointK(30, 60, k);
    expect(y).toBe(0);
    expect(Math.hypot(x, z)).toBeCloseTo(k * (60 * D2R), 12);
    expect(Math.atan2(x, z) * R2D).toBeCloseTo(60, 9);
  });
  it("earthOcclusion's disc rim moves with the scale: a line through the plane at radius 2 is blocked at k = 1 and not at k = 0.5 (rim 1.57)", () => {
    const a: [number, number, number] = [0, 5, 2];
    const b: [number, number, number] = [0, -3, 2];
    expect(earthOcclusion(a, b, 1, 1)).toBe(1);
    expect(earthOcclusion(a, b, 1, 0.5)).toBe(0);
    expect(earthOcclusion([0, 5, 1], [0, -3, 1], 1, 0.5)).toBe(1);
  });
  it("the light day: with the lit circle's km figure unchanged, the equator at k = 2 / pi is lit all day at the equinox, and with the circle scaled by k it has the same 12 hours as at k = 1", () => {
    const eq: LatLon = { lat: 0, lon: 0 };
    const t0 = Date.UTC(2026, 2, 20, 0);
    const day = (p: FlatParams): number => {
      const d = flatLightDay(eq, t0, p, 24);
      return d.state === "normal" && d.sunrise !== null && d.sunset !== null ? ((d.sunset - d.sunrise + 86_400_000) % 86_400_000) / 3_600_000 : d.state === "lit-all-window" ? 24 : 0;
    };
    expect(day(flatParams())).toBeCloseTo(12, 0);
    const k = discScaleK(0);
    // these two use the km figure as given, so they hold under the "km" policy only; under "scale" litRadiusKm would multiply it again
    if (LIT_RADIUS_POLICY === "km") {
      expect(day(flatParams({ matchLatDeg: 0, lightRadiusKm: 14153 }))).toBe(24); // the km figure kept: the whole disc is within it
      expect(day(flatParams({ matchLatDeg: 0, lightRadiusKm: 14153 * k }))).toBeCloseTo(12, 0); // the figure scaled with the map
    } else {
      expect(day(flatParams({ matchLatDeg: 0, lightRadiusKm: 14153 }))).toBeCloseTo(12, 0);
    }
  });
});

/* ------------------------------------------------------------------ the module itself */
describe("disc-scale.ts", () => {
  it("clampDiscMatchLat: a finite number is kept inside -75..90; anything else is the default 90", () => {
    expect(clampDiscMatchLat(45)).toBe(45);
    expect(clampDiscMatchLat(95)).toBe(90);
    expect(clampDiscMatchLat(-90)).toBe(-75);
    expect(clampDiscMatchLat(-75)).toBe(-75);
    for (const bad of [NaN, Infinity, -Infinity, "45", null, undefined, {}]) expect(clampDiscMatchLat(bad)).toBe(90);
    expect([DISC_MATCH_LAT_DEFAULT_DEG, DISC_MATCH_LAT_MIN_DEG, DISC_MATCH_LAT_MAX_DEG]).toEqual([90, -75, 90]);
  });
  it("a set of parameters with a bad matchLatDeg falls back to k = 1 rather than NaN; a hand-edited value is clamped", () => {
    expect(matchLatOf({ matchLatDeg: NaN })).toBe(90);
    expect(discKOf({ matchLatDeg: 500 })).toBe(1);
    expect(discKOf({ matchLatDeg: -500 })).toBeCloseTo(matchScale(-75), 15);
    const p = flatParams({ matchLatDeg: NaN });
    expect(Number.isFinite(flatSunView({ lat: 10, lon: 10 }, TIMES[0]!, p).altDeg)).toBe(true);
  });
  it("the presets: North Pole (90, the default), 45 N, Equator (k = 2 / pi), 45 S", () => {
    expect(DISC_SCALE_PRESETS.map((x) => [x.label, x.matchLatDeg])).toEqual([["North Pole", 90], ["45° N", 45], ["Equator", 0], ["45° S", -45]]);
    expect(DISC_SCALE_PRESETS[0]!.matchLatDeg).toBe(DISC_MATCH_LAT_DEFAULT_DEG);
    expect(discScaleK(DISC_SCALE_PRESETS[2]!.matchLatDeg)).toBeCloseTo(2 / Math.PI, 15);
    for (const x of DISC_SCALE_PRESETS) expect(clampDiscMatchLat(x.matchLatDeg)).toBe(x.matchLatDeg);
  });
  it("the readouts at k = 1: disc radius 20,015 km, equator ring 62,879 km (globe 40,030), north-south x1; at 45 S: k and the matching ring", () => {
    const r = discScaleReadout(90);
    expect(Math.round(r.discRadiusKm)).toBe(20015);
    expect(Math.round(r.equatorRingKm)).toBe(62879); // pi^2 R (the brief's 62,875 is a rounding of R = 6,370.6)
    expect(Math.round(r.globeEquatorKm)).toBe(40030);
    expect(r.northSouthFactor).toBe(1);
    const s = discScaleReadout(-45);
    expect(s.k).toBeCloseTo(Math.sin(135 * D2R) / (135 * D2R), 12);
    expect(Math.round(s.matchRingKm)).toBe(Math.round(2 * Math.PI * R * Math.cos(45 * D2R)));
  });
  it("the lit circle's policy is one switch: 'km' keeps the figure, 'scale' multiplies it by k; the current policy is the one the app uses", () => {
    const p = flatParams({ matchLatDeg: 0 });
    expect(litRadiusKm(p, "km")).toBe(14153);
    expect(litRadiusKm(p, "scale")).toBeCloseTo(14153 * (2 / Math.PI), 9);
    expect(litRadiusKm(flatParams(), "scale")).toBe(14153);
    expect(["km", "scale"]).toContain(LIT_RADIUS_POLICY);
    expect(litRadiusKm(p)).toBe(litRadiusKm(p, LIT_RADIUS_POLICY));
  });
});
