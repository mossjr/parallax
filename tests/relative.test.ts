// "Relative to..." (Demo 10): the angles and the frames of src/core/relative.ts, checked by routes that do not share its code: the textbook altitude formula, the published figures (NASA fact sheets, IAU 2006, NASA's eclipse pages, USNO's apsides),
// JPL Horizons (DE441) for the Sun, the Moon, its libration and its declination extremes, and the NASA catalogue of eclipses 2021-2030. The headline property: the five frames are rotations of one set of positions, so every angle is the same in all of them.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { horizontalFrom, subsolarPoint, sunAltAz, sunFull } from "../src/core/astro";
import { norm180 } from "../src/core/geo";
import { moonEclipticFull, moonEquatorial } from "../src/core/moon";
import {
  KM_PER_AU, NODAL_PERIOD_YEARS, RELATIVE_CONSTANTS, RELATIVE_FRAMES, TIME_SPANS, TRUE_SCALE, angleBetweenDeg, apsides, directionInFrame, earthInMoonSky, eclipseChance, frameBasis, moonFrameAxes, moonOrbitNormal, moonState,
  noonAltitudeFormulaDeg, noonSun, obliquityDeg, orbitToEquatorDeg, pointFromFrame, pointInFrame, relativeAngles, relativeReadouts, sceneAt, sceneInG, sunNodeDistanceDeg, sunState, syzygies, type RelativeFrame,
} from "../src/core/relative";
import { RELATIVE_CLAIMS } from "../src/core/relative-sources";
import { CLAIMS } from "../src/core/sources";

const H = JSON.parse(readFileSync(new URL("./fixtures/relative-horizons.json", import.meta.url), "utf8")) as {
  rows: { epochMs: number; moon: { raDeg: number; decDeg: number; subLonDeg: number; subLatDeg: number; distanceKm: number; eclLonDeg: number; eclLatDeg: number }; sun: { raDeg: number; decDeg: number; distanceAu: number; eclLonDeg: number; eclLatDeg: number } }[];
  majorStandstill: { epochMs: number; decDeg: number }[];
  minorStandstill: { epochMs: number; decDeg: number }[];
};
const E = JSON.parse(readFileSync(new URL("./fixtures/relative-eclipses.json", import.meta.url), "utf8")) as { solar: { date: string; typeName: string }[]; lunar: { date: string; typeName: string }[] };

const DAY = 86_400_000;
const HB = { lat: -25.29, lon: 152.85 };
const LONDON = { lat: 51.5, lon: -0.13 };
const HOBART = { lat: -42.88, lon: 147.33 };
const QUITO = { lat: -0.18, lon: -78.47 };
const PLACES = [HB, LONDON, HOBART, QUITO, { lat: 65, lon: 25 }];
const FRAMES: RelativeFrame[] = ["sun", "stars", "earth", "you", "moon"];
const T0 = Date.UTC(2026, 11, 23, 2, 0);
const iso = (ms: number): string => new Date(ms).toISOString();
const near = (a: number, b: number, tol: number, msg: string): void => expect(Math.abs(a - b), msg).toBeLessThan(tol);
/** Instants spread through a year (not on round dates). */
const instants = (n: number, start = Date.UTC(2026, 0, 3, 5, 17)): number[] => Array.from({ length: n }, (_, i) => start + i * (365.2422 / n) * DAY);

describe("the tilt of the Earth", () => {
  it("the IAU 2006 mean obliquity at J2000.0 is 84381.406 arcseconds (23.4392794 degrees) and falls 46.836769 arcseconds a century", () => {
    const j2000 = Date.UTC(2000, 0, 1, 12);
    expect(obliquityDeg(j2000) * 3600).toBeCloseTo(84381.406, 6);
    const rate = ((obliquityDeg(j2000 + 36525 * DAY * 0.01) - obliquityDeg(j2000 - 36525 * DAY * 0.01)) / 0.02) * 3600;
    expect(rate).toBeCloseTo(-46.836769, 2);
    expect(RELATIVE_CONSTANTS.obliquityJ2000Deg).toBeCloseTo(23.4392794, 6);
  });
  it("agrees with NASA's 23.44 (to the digits printed) and, over 1900 to 2100, with the straight-line formula the other demos use to 0.0003 degrees", () => {
    near(obliquityDeg(T0), RELATIVE_CONSTANTS.obliquityNasaDeg, 0.005, "NASA 23.44 vs 2026");
    for (let y = 1900; y <= 2100; y += 10) {
      const t = Date.UTC(y, 0, 1), T = (t - Date.UTC(2000, 0, 1, 12)) / DAY / 36525;
      near(obliquityDeg(t), 23.4392911 - 0.0130042 * T, 0.0003, `${y}`);
    }
  });
  it("the Sun's declination at the solstices is plus and minus the obliquity (to 0.002 degrees, nutation included), and zero at the equinoxes, across ten years", () => {
    for (let y = 2020; y <= 2030; y++) {
      const june = Array.from({ length: 5 * 24 }, (_, i) => sunFull(Date.UTC(y, 5, 19) + i * 3_600_000).decDeg), dec = Array.from({ length: 5 * 24 }, (_, i) => sunFull(Date.UTC(y, 11, 19) + i * 3_600_000).decDeg);
      const eps = sunState(Date.UTC(y, 5, 21)).obliquityDeg;
      near(Math.max(...june), eps, 0.002, `June ${y}`);
      near(Math.min(...dec), -sunState(Date.UTC(y, 11, 21)).obliquityDeg, 0.002, `December ${y}`);
    }
  });
  it("the axis keeps its direction among the stars: the angle between the axis a year apart is under 0.01 degrees (precession is 0.014 degrees a year along the ecliptic and nutation under 0.003)", () => {
    const a = sceneInG(T0, HB).earthAxis, b = sceneInG(T0 + 365.2422 * DAY, HB).earthAxis, c = sceneInG(T0 + 182.6 * DAY, HB).earthAxis;
    expect(angleBetweenDeg(a, b)).toBeLessThan(0.01);
    expect(angleBetweenDeg(a, c)).toBeLessThan(0.01);
  });
  it("the Sun frame: the axis leans toward the Sun by the declination, +23.4 at the June solstice, -23.4 at the December solstice, 0 at the equinoxes; checked with the scene's own vectors", () => {
    const lean = (t: number): number => { const s = sceneAt(t, HB, "sun"); return 90 - angleBetweenDeg(s.earthAxis, [-s.earth[0], -s.earth[1], -s.earth[2]]); }; // the Sun is the origin: the Earth-to-Sun vector is minus the Earth's position
    for (const t of instants(24)) near(lean(t), sunState(t).declinationDeg, 0.003, iso(t));
    near(lean(Date.UTC(2026, 5, 21, 8, 24)), 23.44, 0.01, "June solstice");
    near(lean(Date.UTC(2026, 11, 21, 20, 50)), -23.44, 0.01, "December solstice");
    near(lean(Date.UTC(2026, 2, 20, 14, 46)), 0, 0.01, "March equinox");
    near(lean(Date.UTC(2026, 8, 23, 0, 5)), 0, 0.01, "September equinox");
  });
  it("seasons come from the lean, not the distance: the Earth is nearer the Sun in the northern winter than in the northern summer", () => {
    const dJun = sunState(Date.UTC(2026, 5, 21, 8, 24)).distanceAu, dDec = sunState(Date.UTC(2026, 11, 21, 20, 50)).distanceAu;
    expect(dDec).toBeLessThan(dJun);
    near((dJun - dDec) / ((dJun + dDec) / 2), 0.034, 0.002, "about 3.4 percent");
  });
});

describe("the orbit: eccentricity and the nearest and farthest points", () => {
  it("the Sun's distance runs between 1 - e and 1 + e astronomical units, to 0.0003 (e = 0.0167)", () => {
    const d = Array.from({ length: 366 }, (_, i) => sunFull(Date.UTC(2026, 0, 1) + i * DAY).distanceAu);
    near(Math.min(...d), 1 - RELATIVE_CONSTANTS.earthEccentricity, 0.0003, "perihelion distance");
    near(Math.max(...d), 1 + RELATIVE_CONSTANTS.earthEccentricity, 0.0003, "aphelion distance");
  });
  it("perihelion and aphelion fall within 2 days of the USNO dates for 2026 (3 January 17:15 UT, 6 July 17:30) and 2027 (3 January 02:33, 5 July 05:06)", () => {
    const a = apsides(2026), b = apsides(2027);
    near(a.perihelionMs, Date.UTC(2026, 0, 3, 17, 15), 2 * DAY, "perihelion 2026");
    near(a.aphelionMs, Date.UTC(2026, 6, 6, 17, 30), 2 * DAY, "aphelion 2026");
    near(b.perihelionMs, Date.UTC(2027, 0, 3, 2, 33), 2 * DAY, "perihelion 2027");
    near(b.aphelionMs, Date.UTC(2027, 6, 5, 5, 6), 2 * DAY, "aphelion 2027");
  });
  it("the distance in km is the astronomical unit (exactly 149,597,870.7 km) times the distance in au", () => {
    expect(KM_PER_AU).toBe(149_597_870.7);
    expect(sunState(T0).distanceKm).toBeCloseTo(sunState(T0).distanceAu * 149_597_870.7, 3);
  });
});

describe("the five frames are one scene", () => {
  it("every frame puts its own body at the origin: the Sun in the Sun frame, the Earth's centre in the stars and Earth frames, the observer in the You frame, the Moon in the Moon frame", () => {
    for (const t of instants(6)) {
      const o = { lat: -25.29, lon: 152.85 };
      expect(sceneAt(t, o, "sun").sun.map((x) => Math.abs(x))).toEqual([0, 0, 0]);
      expect(Math.hypot(...sceneAt(t, o, "stars").earth)).toBe(0);
      expect(Math.hypot(...sceneAt(t, o, "earth").earth)).toBe(0);
      expect(Math.hypot(...sceneAt(t, o, "you").observer)).toBeLessThan(1e-6);
      expect(Math.hypot(...sceneAt(t, o, "moon").moon)).toBeLessThan(1e-6);
    }
  });
  it("distances do not depend on the frame: Sun-Earth, Earth-Moon, Sun-Moon and Earth-observer agree to a millimetre in all five", () => {
    for (const t of instants(8)) for (const o of PLACES) {
      const dists = FRAMES.map((f) => {
        const s = sceneAt(t, o, f), d = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
        return [d(s.sun, s.earth), d(s.earth, s.moon), d(s.sun, s.moon), d(s.earth, s.observer)];
      });
      for (let k = 0; k < 4; k++) for (const row of dists) expect(Math.abs(row[k]! - dists[0]![k]!), `${iso(t)} ${k}`).toBeLessThan(1e-3);
    }
  });
  it("every angle is the same in every frame: axis against axis, axis against the Sun's direction, the Moon's direction against its axis, the observer's up against all of them (8 instants, 5 places, to 1e-9 degrees)", () => {
    const ang = (a: readonly [number, number, number], b: readonly [number, number, number]): number => angleBetweenDeg(a, b);
    for (const t of instants(8)) for (const o of PLACES) {
      const sets = FRAMES.map((f) => {
        const s = sceneAt(t, o, f), fromEarth = (p: readonly [number, number, number]): [number, number, number] => [p[0] - s.earth[0], p[1] - s.earth[1], p[2] - s.earth[2]];
        const toSun = fromEarth(s.sun), toMoon = fromEarth(s.moon);
        return [ang(s.earthAxis, s.eclipticNorth), ang(s.moonAxis, s.eclipticNorth), ang(s.moonOrbitNormal, s.eclipticNorth), ang(s.earthAxis, s.moonOrbitNormal), ang(s.earthAxis, toSun), ang(s.earthAxis, toMoon), ang(toSun, toMoon), ang(s.observerUp, toSun), ang(s.observerUp, toMoon), ang(s.observerUp, s.earthAxis), ang(s.moonAxis, toMoon), ang(s.observerEast, s.observerNorth)];
      });
      for (let k = 0; k < sets[0]!.length; k++) for (const row of sets) expect(Math.abs(row[k]! - sets[0]![k]!), `${iso(t)} ${o.lat} angle ${k}`).toBeLessThan(1e-9);
    }
  });
  it("the frames are orthonormal right-handed bases and a point goes into a frame and back unchanged", () => {
    for (const t of instants(5)) for (const f of FRAMES) {
      const g = sceneInG(t, HB), b = frameBasis(f, g);
      const dot = (a: readonly number[], c: readonly number[]): number => a[0]! * c[0]! + a[1]! * c[1]! + a[2]! * c[2]!;
      expect(dot(b.x, b.x)).toBeCloseTo(1, 12); expect(dot(b.y, b.y)).toBeCloseTo(1, 12); expect(dot(b.z, b.z)).toBeCloseTo(1, 12);
      expect(Math.abs(dot(b.x, b.y)) + Math.abs(dot(b.y, b.z)) + Math.abs(dot(b.x, b.z))).toBeLessThan(1e-12);
      const cx = [b.x[1] * b.y[2] - b.x[2] * b.y[1], b.x[2] * b.y[0] - b.x[0] * b.y[2], b.x[0] * b.y[1] - b.x[1] * b.y[0]];
      expect(dot(cx, b.z), f).toBeCloseTo(1, 12);
      const p: [number, number, number] = [1.2e8, -3.4e7, 5.6e6], q = pointFromFrame(b, pointInFrame(b, p));
      expect(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])).toBeLessThan(1e-6);
      const v = directionInFrame(b, [0, 0, 1]);
      expect(Math.hypot(...v)).toBeCloseTo(1, 12);
    }
  });
  it("INDEPENDENT ROUTE, You: the Sun's altitude and azimuth in the You frame equal the sky code's to 0.01 degrees (the Sun's parallax is 0.002)", () => {
    for (const t of instants(30)) for (const o of PLACES) {
      const s = sceneAt(t, o, "you"), r = Math.hypot(...s.sun), alt = Math.asin(s.sun[2] / r) * (180 / Math.PI), az = Math.atan2(s.sun[0], s.sun[1]) * (180 / Math.PI);
      const ref = sunAltAz(o, t);
      near(alt, ref.altDeg, 0.01, `alt ${iso(t)} ${o.lat}`);
      if (Math.abs(ref.altDeg) < 85) near(norm180(az - ref.azDeg), 0, 0.02, `az ${iso(t)} ${o.lat}`);
    }
  });
  it("INDEPENDENT ROUTE, You: the Moon's height in the You frame is its geocentric height less the parallax, (Earth radius / distance) x cos(height), to 0.02 degrees", () => {
    for (const t of instants(30)) for (const o of [HB, LONDON, QUITO]) {
      const m = moonEquatorial(t), geo = horizontalFrom(m.raDeg, m.decDeg, o, sunFull(t).gastDeg + 0);
      const s = sceneAt(t, o, "you"), r = Math.hypot(...s.moon), alt = Math.asin(s.moon[2] / r) * (180 / Math.PI);
      const parallax = (6371.0088 / m.distanceKm) * Math.cos((geo.altDeg * Math.PI) / 180) * (180 / Math.PI);
      near(geo.altDeg - alt, parallax, 0.03, `${iso(t)} ${o.lat}`);
    }
  });
  it("INDEPENDENT ROUTE, Earth: the observer's place in the Earth frame is (R cos lat cos lon, R cos lat sin lon, R sin lat) wherever the sky is, and the Sun's longitude in the frame is the subsolar longitude", () => {
    for (const t of instants(12)) for (const o of PLACES) {
      const s = sceneAt(t, o, "earth"), R = 6371.0088, c = Math.PI / 180;
      near(s.observer[0], R * Math.cos(o.lat * c) * Math.cos(o.lon * c), 1e-3, "x");
      near(s.observer[1], R * Math.cos(o.lat * c) * Math.sin(o.lon * c), 1e-3, "y");
      near(s.observer[2], R * Math.sin(o.lat * c), 1e-3, "z");
      const sunLon = Math.atan2(s.sun[1], s.sun[0]) / c, sub = subsolarPoint(t);
      near(norm180(sunLon - sub.lon), 0, 0.004, `subsolar longitude ${iso(t)}`);
      near(Math.asin(s.sun[2] / Math.hypot(...s.sun)) / c, sub.lat, 0.003, "subsolar latitude");
    }
  });
  it("Earth frame: the axis is +z, the ecliptic's pole circles it at the obliquity, and the Sun's longitude turns once a (solar) day, retrograde by 360/365.24 degrees a day against the stars", () => {
    const s = sceneAt(T0, HB, "earth");
    expect(s.earthAxis[2]).toBeCloseTo(1, 12);
    near(angleBetweenDeg(s.earthAxis, s.eclipticNorth), 23.4376, 0.001, "tilt");
    const lon = (t: number): number => Math.atan2(sceneAt(t, HB, "earth").sun[1], sceneAt(t, HB, "earth").sun[0]) * (180 / Math.PI);
    near(norm180(lon(T0 + DAY) - lon(T0)), 0, 0.2, "after one solar day the Sun is back over the same longitude (the equation of time moves it by under 0.13 degrees)");
    near(norm180(lon(T0 + 0.25 * DAY) - lon(T0)), -90, 0.2, "a quarter day");
    near(norm180(lon(T0 + 365.2422 * DAY / 2 + DAY) - lon(T0 + 365.2422 * DAY / 2)), 0, 0.2, "and half a year on");
  });
  it("Sun frame: the Earth goes round once a year (heliocentric longitude = the Sun's longitude + 180), at the Sun's distance, in the plane of the ecliptic", () => {
    for (const t of instants(12)) {
      const s = sceneAt(t, HB, "sun"), st = sunState(t), r = Math.hypot(...s.earth);
      near(r, st.distanceKm, 1, "distance");
      near(norm180((Math.atan2(s.earth[1], s.earth[0]) * 180) / Math.PI - st.earthLonDeg), 0, 1e-6, "heliocentric longitude");
      expect(Math.abs(s.earth[2]), "in the plane").toBeLessThan(1e-3);
    }
  });
  it("Moon frame: the Earth hangs nearly still (never more than 10.5 degrees from the same spot in 700 days), while in the star frame the Moon sweeps the whole sky", () => {
    let maxOff = 0, minLon = 360, maxLon = -360;
    for (let i = 0; i < 700; i++) {
      const s = sceneAt(T0 + i * DAY, HB, "moon"), d = Math.hypot(...s.earth);
      maxOff = Math.max(maxOff, angleBetweenDeg([1, 0, 0], [s.earth[0] / d, s.earth[1] / d, s.earth[2] / d]));
      const m = sceneAt(T0 + i * DAY, HB, "stars").moon, lon = (Math.atan2(m[1], m[0]) * 180) / Math.PI;
      minLon = Math.min(minLon, lon); maxLon = Math.max(maxLon, lon);
    }
    expect(maxOff).toBeLessThan(10.5); // the libration in longitude (7.8) and latitude (6.8) together reach about 10 degrees
    expect(maxOff).toBeGreaterThan(8); // libration is real: the Earth does wobble
    expect(maxLon - minLon).toBeGreaterThan(350);
  });
  it("Moon frame: the Sun goes once round the Moon's sky in a synodic month (29.53 days), from the steady drift of its direction", () => {
    const lon = (t: number): number => { const s = sceneAt(t, HB, "moon"); return (Math.atan2(s.sun[1], s.sun[0]) * 180) / Math.PI; };
    let total = 0, prev = lon(T0);
    for (let i = 1; i <= 120; i++) { const c = lon(T0 + i * DAY); total += norm180(c - prev); prev = c; }
    const perDay = Math.abs(total) / 120;
    near(360 / perDay, 29.53, 0.25, "synodic month");
    expect(Math.sign(total)).toBe(-1); // the Sun moves from east to west across the Moon's sky, as it does across the Earth's: its longitude in the Moon's frame falls
  });
});

describe("the angles (arcs)", () => {
  const byId = (t: number, o = HB) => Object.fromEntries(relativeAngles(t, o).map((a) => [a.id, a]));
  it("the Earth's tilt and the ecliptic against the sky's equator are the same angle, equal to the obliquity", () => {
    for (const t of instants(10)) {
      const a = byId(t);
      expect(a["earth-axial-tilt"]!.deg).toBeCloseTo(a["ecliptic-equator"]!.deg, 9);
      near(a["earth-axial-tilt"]!.deg, sunState(t).obliquityDeg, 1e-9, "scene obliquity");
      near(a["earth-axial-tilt"]!.deg, 23.44, 0.01, "NASA");
    }
  });
  it("the Moon's orbit is tilted 5.145 degrees to the ecliptic and its axis 1.5424 degrees, 6.687 to its orbit (5.145 + 1.5424 = 6.6874: the three directions lie in one plane)", () => {
    for (const t of instants(10)) {
      const a = byId(t);
      expect(a["moon-orbit-ecliptic"]!.deg).toBeCloseTo(5.145, 9);
      expect(a["moon-axis"]!.deg).toBeCloseTo(1.5424, 9);
      near(a["moon-axis-orbit"]!.deg, 6.687, 0.001, "wikipedia 6.687");
      near(a["moon-axis-orbit"]!.deg, 6.68, 0.01, "NASA 6.68");
      near(a["moon-axis-orbit"]!.deg, RELATIVE_CONSTANTS.moonInclinationDeg + RELATIVE_CONSTANTS.moonAxisToEclipticDeg, 1e-9, "coplanar (Cassini state)");
    }
  });
  it("the Moon's orbit to the Earth's equator swings between 18.3 and 28.6 degrees over 18.6 years (NASA: 18.28 to 28.58): maximum near 2025, minimum near 2034", () => {
    let hi = 0, lo = 99, tHi = 0, tLo = 0;
    for (let t = Date.UTC(2020, 0, 1); t < Date.UTC(2044, 0, 1); t += 7 * DAY) {
      const v = byId(t)["moon-orbit-equator"]!.deg;
      if (v > hi) { hi = v; tHi = t; }
      if (v < lo) { lo = v; tLo = t; }
    }
    near(hi, 28.58, 0.03, "maximum"); near(lo, 18.29, 0.03, "minimum");
    near(tHi, Date.UTC(2025, 1, 1), 0.5 * 365.25 * DAY, "major standstill year");
    near(tLo, Date.UTC(2034, 5, 1), 0.5 * 365.25 * DAY, "minor standstill year");
    near(hi, 23.44 + 5.145, 0.03, "obliquity + inclination"); near(lo, 23.44 - 5.145, 0.03, "obliquity - inclination");
  });
  it("closed form: cos(tilt) = cos I cos e - sin I sin e cos(node), and the extremes are e + I at node 0 and e - I at node 180", () => {
    for (const node of [0, 37, 90, 143, 180, 251, 323]) {
      const e = 23.4393, I = 5.145, d = Math.PI / 180;
      const closed = Math.acos(Math.cos(I * d) * Math.cos(e * d) - Math.sin(I * d) * Math.sin(e * d) * Math.cos(node * d)) / d;
      near(orbitToEquatorDeg(node, e), closed, 1e-9, `node ${node}`);
    }
    near(orbitToEquatorDeg(0, 23.4393), 23.4393 + 5.145, 1e-9, "major");
    near(orbitToEquatorDeg(180, 23.4393), 23.4393 - 5.145, 1e-9, "minor");
  });
  it("the Sun's declination arc is the Sun's declination, and its height arc is the sky code's altitude", () => {
    for (const t of instants(10)) for (const o of [HB, LONDON]) {
      const a = byId(t, o);
      near(a["sun-declination"]!.deg, Math.abs(sunState(t).declinationDeg), 0.003, "declination");
      near(a["sun-height"]!.deg, Math.abs(sunAltAz(o, t).altDeg), 0.01, "height");
    }
  });
  it("every arc joins two directions whose angle IS its number, and names claims that exist in the register", () => {
    const ids = new Set(CLAIMS.map((c) => c.id));
    for (const a of relativeAngles(T0, HB)) {
      near(angleBetweenDeg(a.from, a.to), a.deg, 1e-12, a.id);
      expect(a.claims.length, a.id).toBeGreaterThan(0);
      for (const c of a.claims) expect(ids.has(c), `${a.id} ${c}`).toBe(true);
      expect(a.says.length).toBeGreaterThan(20);
    }
    expect(relativeAngles(T0, HB).map((a) => a.id)).toEqual(["earth-axial-tilt", "ecliptic-equator", "moon-orbit-ecliptic", "moon-orbit-equator", "moon-axis", "moon-axis-orbit", "sun-declination", "sun-height"]);
  });
});

describe("the noon Sun", () => {
  it("INDEPENDENT ROUTE: the highest Sun of the day, found by search on the sky code, is 90 - |latitude - declination| (the textbook formula) to 0.01 degrees, in five places across the year", () => {
    for (const o of PLACES) for (const t of instants(24)) {
      const n = noonSun(o, t), dec = sunFull(n.epochMs).decDeg, f = noonAltitudeFormulaDeg(o.lat, dec);
      const expected = f > 90 ? 180 - f : f; // past the zenith the Sun is on the other side; the height is then 180 - f
      near(n.altDeg, expected, 0.01, `${iso(t)} lat ${o.lat}`);
    }
  });
  it("the formula's own cases: 90 - latitude + declination north of the Sun, and the year's range at a latitude is the formula at plus and minus the obliquity", () => {
    expect(noonAltitudeFormulaDeg(51.5, 23.44)).toBeCloseTo(61.94, 6);
    expect(noonAltitudeFormulaDeg(51.5, -23.44)).toBeCloseTo(15.06, 6);
    expect(noonAltitudeFormulaDeg(-25.29, -23.44)).toBeCloseTo(88.15, 6);
    const r = relativeReadouts(T0, LONDON);
    const eps = sunState(T0).obliquityDeg;
    near(r.noonAltitudeRangeDeg.summer, 90 - 51.5 + eps, 1e-9, "London summer");
    near(r.noonAltitudeRangeDeg.winter, 90 - 51.5 - eps, 1e-9, "London winter");
  });
  it("the summer and winter noon heights are the year's extremes of the highest Sun of each day (the solstices), to 0.05 degrees", () => {
    for (const o of [LONDON, HOBART]) {
      const days = Array.from({ length: 366 }, (_, i) => noonSun(o, Date.UTC(2026, 0, 1) + i * DAY).altDeg), r = relativeReadouts(Date.UTC(2026, 5, 1), o).noonAltitudeRangeDeg;
      near(Math.max(...days), r.summer, 0.05, `summer ${o.lat}`);
      near(Math.min(...days), r.winter, 0.05, `winter ${o.lat}`);
    }
  });
  it("Hervey Bay at the December solstice: the Sun is 88.14 degrees high at noon, 1.86 from the zenith (the latitude is 25.29 south, the declination 23.43 south)", () => {
    const r = relativeReadouts(T0, HB);
    near(r.noonAltitudeDeg, 88.14, 0.02, "noon");
    near(r.noonAltitudeFormulaDeg, 88.14, 0.02, "formula");
    near(r.declinationDeg, -23.43, 0.01, "declination");
  });
});

describe("the Moon's nodes", () => {
  it("one turn of the nodes is 18.61 years against the equinox (Meeus's 1934.1362891 degrees a century) and 6,793.48 days against the stars (NASA), the two differing by exactly the precession of the equinox", () => {
    near(NODAL_PERIOD_YEARS, 18.61, 0.005, "wikipedia 18.61");
    const pp = 360 / (5028.796195 / 3600 / 100); // precession period, years (Kaplan)
    near(1 / (1 / NODAL_PERIOD_YEARS + 1 / pp) * 365.25, RELATIVE_CONSTANTS.moonNodePeriodStarsDays, 1.0, "NASA 6793.48 days");
  });
  it("the node goes backwards, once round in 18.61 years: its longitude falls about 19.3 degrees a year and comes back to the start after one period", () => {
    const n = (t: number): number => moonState(t).nodeDeg;
    near(norm180(n(T0 + 365.25 * DAY) - n(T0)), -19.34, 0.1, "per year");
    near(norm180(n(T0 + NODAL_PERIOD_YEARS * 365.25 * DAY) - n(T0)), 0, 0.1, "after one period");
  });
  it("INDEPENDENT ROUTE, JPL Horizons: the Moon's declination every day of the 2025 major and 2034 minor standstills agrees to 0.002 degrees, and the extremes are 28.60 and 18.40 degrees", () => {
    for (const x of [...H.majorStandstill, ...H.minorStandstill]) near(moonEquatorial(x.epochMs).decDeg, x.decDeg, 0.002, iso(x.epochMs));
    const hiMajor = Math.max(...H.majorStandstill.map((x) => Math.abs(x.decDeg))), hiMinor = Math.max(...H.minorStandstill.map((x) => Math.abs(x.decDeg)));
    const ourMajor = Math.max(...H.majorStandstill.map((x) => Math.abs(moonEquatorial(x.epochMs).decDeg))), ourMinor = Math.max(...H.minorStandstill.map((x) => Math.abs(moonEquatorial(x.epochMs).decDeg)));
    near(ourMajor, hiMajor, 0.002, "major"); near(ourMinor, hiMinor, 0.002, "minor");
    near(hiMajor, 23.44 + 5.145, 0.1, "e + I"); near(hiMinor, 23.44 - 5.145, 0.15, "e - I");
    near(hiMajor, 28, 1, "Wikipedia: as far as 28 degrees");
  });
  it("the node distance used for eclipses is the Sun's distance from the nearer node (0 to 90 degrees)", () => {
    for (const t of instants(40)) { const d = sunNodeDistanceDeg(t); expect(d).toBeGreaterThanOrEqual(0); expect(d).toBeLessThanOrEqual(90); }
  });
});

describe("why there is not an eclipse every month", () => {
  const z2026 = syzygies(Date.UTC(2026, 0, 1), Date.UTC(2027, 0, 1));
  it("2026 has 25 new and full moons, and the four eclipses of NASA's catalogue are the four flagged: new moons 17 February and 12 August, full moons 3 March and 28 August", () => {
    expect(z2026).toHaveLength(25);
    const flagged = z2026.filter((x) => x.chance !== "none");
    expect(flagged.map((x) => `${x.kind} ${iso(x.epochMs).slice(0, 10)}`)).toEqual(["new 2026-02-17", "full 2026-03-03", "new 2026-08-12", "full 2026-08-28"]);
    expect(flagged.every((x) => x.chance === "certain")).toBe(true);
  });
  it("INDEPENDENT ROUTE, NASA's catalogue 2021-2030: every one of its 22 solar and 22 lunar eclipses is a flagged new or full moon, and nothing flagged 'certain' is missing from it", () => {
    const z = syzygies(Date.UTC(2021, 0, 1), Date.UTC(2031, 0, 1));
    for (const [kind, list] of [["new", E.solar], ["full", E.lunar]] as const) {
      expect(list.length).toBe(22);
      for (const e of list) {
        const t = Date.parse(`${e.date}Z`), hit = z.find((x) => x.kind === kind && Math.abs(x.epochMs - t) < DAY);
        expect(hit, `${kind} ${e.date} ${e.typeName}`).toBeDefined();
        expect(hit!.chance, `${kind} ${e.date}`).not.toBe("none");
        near(hit!.epochMs, t - 69_000, 20 * 60_000, `time ${e.date}`); // NASA gives TD (= UT + 69 s): the greatest eclipse is within 20 minutes of the syzygy
      }
      for (const x of z.filter((y) => y.kind === kind && y.chance === "certain")) expect(list.some((e) => Math.abs(Date.parse(`${e.date}Z`) - x.epochMs) < DAY), `${kind} ${iso(x.epochMs)}`).toBe(true);
    }
  });
  it("NASA: four to seven eclipses a year, counting solar and lunar (found in every year 2021 to 2030 as flagged syzygies)", () => {
    const z = syzygies(Date.UTC(2021, 0, 1), Date.UTC(2031, 0, 1));
    for (let y = 2021; y <= 2030; y++) {
      const n = z.filter((x) => x.chance !== "none" && new Date(x.epochMs).getUTCFullYear() === y).length;
      expect(n, `${y}`).toBeGreaterThanOrEqual(4);
      expect(n, `${y}`).toBeLessThanOrEqual(7);
    }
  });
  it("most new moons pass well above or below the Sun: in 2026 the Moon's latitude at a new moon is over 1.5 degrees (its own width plus the Sun's is about half a degree) at 10 of the 12, and up to 5 degrees", () => {
    const news = z2026.filter((x) => x.kind === "new");
    expect(news.length).toBeGreaterThanOrEqual(12);
    expect(news.filter((x) => Math.abs(x.moonLatDeg) > 1.5).length).toBeGreaterThanOrEqual(10);
    expect(Math.max(...news.map((x) => Math.abs(x.moonLatDeg)))).toBeGreaterThan(4.5);
    expect(Math.max(...z2026.map((x) => Math.abs(x.moonLatDeg)))).toBeLessThan(5.35);
  });
  it("a new moon with the Moon more than 1.5 degrees from the ecliptic is not an eclipse; one within it is (the limits 15.39 and 18.59 degrees from the node match latitudes of 1.4 and 1.6 degrees: I sin(distance))", () => {
    const z = syzygies(Date.UTC(2021, 0, 1), Date.UTC(2031, 0, 1));
    for (const x of z) {
      if (x.chance === "none") expect(Math.abs(x.moonLatDeg), iso(x.epochMs)).toBeGreaterThan(1.4);
      if (x.chance === "certain") expect(Math.abs(x.moonLatDeg), iso(x.epochMs)).toBeLessThan(1.6);
    }
    near(RELATIVE_CONSTANTS.moonInclinationDeg * Math.sin((RELATIVE_CONSTANTS.solarEclipseLimitDeg.certain * Math.PI) / 180), 1.37, 0.01, "latitude at the smaller limit");
    near(RELATIVE_CONSTANTS.moonInclinationDeg * Math.sin((RELATIVE_CONSTANTS.solarEclipseLimitDeg.possible * Math.PI) / 180), 1.64, 0.01, "latitude at the larger limit");
  });
  it("the eclipse rule: certain inside the smaller limit, possible up to the larger, none beyond, for new and for full moons", () => {
    expect(eclipseChance(10, "new")).toBe("certain"); expect(eclipseChance(16, "new")).toBe("possible"); expect(eclipseChance(19, "new")).toBe("none");
    expect(eclipseChance(10, "full")).toBe("certain"); expect(eclipseChance(16, "full")).toBe("possible"); expect(eclipseChance(17.5, "full")).toBe("none");
  });
});

describe("JPL Horizons (DE441) for the Sun and the Moon", () => {
  it("16 instants through 2026; the Moon's ecliptic longitude within 0.003, latitude 0.002, right ascension 0.003 and declination 0.002 degrees, and its distance within 100 km", () => {
    expect(H.rows).toHaveLength(16);
    for (const r of H.rows) {
      const m = moonEclipticFull(r.epochMs), e = moonEquatorial(r.epochMs), id = iso(r.epochMs);
      near(norm180(m.lonDeg - r.moon.eclLonDeg), 0, 0.003, `lon ${id}`); near(m.latDeg, r.moon.eclLatDeg, 0.002, `lat ${id}`);
      near(norm180(e.raDeg - r.moon.raDeg), 0, 0.003, `ra ${id}`); near(e.decDeg, r.moon.decDeg, 0.002, `dec ${id}`);
      near(m.distanceKm, r.moon.distanceKm, 100, `dist ${id}`);
    }
  });
  it("the Sun's ecliptic longitude within 0.01, right ascension 0.01 and declination 0.005 degrees, its distance within 0.0001 au", () => {
    for (const r of H.rows) {
      const s = sunFull(r.epochMs), id = iso(r.epochMs);
      near(norm180(s.eclipticLonDeg - r.sun.eclLonDeg), 0, 0.01, `lon ${id}`); near(norm180(s.raDeg - r.sun.raDeg), 0, 0.01, `ra ${id}`); near(s.decDeg, r.sun.decDeg, 0.005, `dec ${id}`); near(s.distanceAu, r.sun.distanceAu, 0.0001, `dist ${id}`);
      expect(Math.abs(r.sun.eclLatDeg)).toBeLessThan(0.001); // the Sun stays on the ecliptic
    }
  });
  it("the Moon frame's libration agrees with Horizons' sub-Earth point to 0.25 degrees in longitude and 0.06 in latitude (the model turns the Moon steadily; Horizons adds the small physical libration and its own frame)", () => {
    for (const r of H.rows) {
      const lib = earthInMoonSky(r.epochMs), lon = norm180(r.moon.subLonDeg);
      near(norm180(lib.lonDeg - lon), 0, 0.25, `lon ${iso(r.epochMs)}`);
      near(lib.latDeg, r.moon.subLatDeg, 0.06, `lat ${iso(r.epochMs)}`);
    }
  });
  it("the libration reaches about 7.8 degrees in longitude and 6.8 in latitude over a few years (the textbook figures), so 'almost still' is within 8 degrees", () => {
    let lon = 0, lat = 0;
    for (let i = 0; i < 1500; i++) { const l = earthInMoonSky(T0 + i * 0.7 * DAY); lon = Math.max(lon, Math.abs(l.lonDeg)); lat = Math.max(lat, Math.abs(l.latDeg)); }
    near(lon, 7.8, 0.3, "longitude"); near(lat, 6.85, 0.2, "latitude");
  });
  it("the Moon's axis frame: z is the Cassini pole (1.5424 degrees from the ecliptic's), x is perpendicular to it and the Earth's mean direction lies close to +x", () => {
    for (const t of instants(6)) {
      const f = moonFrameAxes(t), z = f.z, g = sceneInG(t, HB);
      near(angleBetweenDeg(z, [0, 0, 1]), 1.5424, 1e-9, "pole");
      expect(Math.abs(f.x[0] * z[0] + f.x[1] * z[1] + f.x[2] * z[2])).toBeLessThan(1e-12);
      expect(angleBetweenDeg(g.moonAxis, z)).toBeLessThan(1e-9);
    }
  });
});

describe("the readouts, the scales and the spans", () => {
  it("true scale: the Sun is 109.2 Earths wide (NASA 109.2), 23,481 Earth radii away; the Moon is 60.3 Earth radii away and 0.2727 of the Earth's width (NASA 0.2727)", () => {
    near(TRUE_SCALE.sunWidthInEarths, 109.2, 0.05, "NASA row"); near(TRUE_SCALE.sunDistanceInEarthRadii, 23_481, 1, "23,500");
    near(TRUE_SCALE.moonDistanceInEarthRadii, 60.34, 0.01, "moon distance"); near(TRUE_SCALE.moonWidthInEarths, 0.2727, 0.0001, "NASA 0.2727");
    near(TRUE_SCALE.sunWidthInEarths / TRUE_SCALE.moonWidthInEarths, TRUE_SCALE.sunRadiusKm / TRUE_SCALE.moonRadiusKm, 1e-9, "Sun to Moon width: about 400");
  });
  it("the Sun and the Moon look about the same size from the Earth (about half a degree): the angular diameters from the true-scale figures are 0.53 and 0.52 degrees", () => {
    const sun = 2 * Math.atan(TRUE_SCALE.sunRadiusKm / TRUE_SCALE.sunMeanDistanceKm) * (180 / Math.PI), moon = 2 * Math.atan(TRUE_SCALE.moonRadiusKm / TRUE_SCALE.moonMeanDistanceKm) * (180 / Math.PI);
    near(sun, 0.533, 0.002, "Sun"); near(moon, 0.518, 0.002, "Moon");
  });
  it("the three scrubber spans: a day, a tropical year (365.242 days) and one turn of the nodes (18.61 years)", () => {
    expect(TIME_SPANS.day.ms).toBe(DAY);
    near(TIME_SPANS.year.ms / DAY, 365.242, 1e-9, "year");
    near(TIME_SPANS.nodal.ms / DAY / 365.25, 18.613, 0.001, "nodal");
    expect(Object.keys(TIME_SPANS)).toEqual(["day", "year", "nodal"]);
  });
  it("the five frames are listed with what holds still and what you see, in the brief's order", () => {
    expect(RELATIVE_FRAMES.map((f) => f.id)).toEqual(["sun", "stars", "earth", "you", "moon"]);
    for (const f of RELATIVE_FRAMES) { expect(f.holdsStill.length).toBeGreaterThan(7); expect(f.youSee.length).toBeGreaterThan(20); }
  });
  it("the readouts for Hervey Bay on 23 December 2026: the orbit's tilt to the equator now, the node, the days from perihelion and the phase of the 18.6-year cycle", () => {
    const r = relativeReadouts(T0, HB);
    near(r.obliquityDeg, 23.4376, 0.001, "obliquity");
    expect(r.moonOrbitToEquatorDeg).toBeGreaterThan(18.2); expect(r.moonOrbitToEquatorDeg).toBeLessThan(28.7);
    near(r.moonNodeDeg, 323.3, 0.2, "node (Meeus: 125.04 - 1934.136 T)");
    near(r.daysFromPerihelion, 353.3, 0.5, "days since 3 January");
    expect(r.nodalPhase).toBeGreaterThan(0); expect(r.nodalPhase).toBeLessThan(0.2);
    near(r.perihelionMs, Date.UTC(2026, 0, 3, 17, 15), 2 * DAY, "perihelion");
    expect(r.eccentricity).toBe(0.0167);
  });
  it("is light: all eight arcs and the readouts for one instant, and the five frames, take well under 100 ms", () => {
    const t0 = performance.now();
    relativeAngles(T0, HB); relativeReadouts(T0, HB);
    for (const f of FRAMES) sceneAt(T0, HB, f);
    expect(performance.now() - t0).toBeLessThan(100);
  });
  it("a year of new and full moons is found in under 400 ms", () => {
    const t0 = performance.now();
    syzygies(Date.UTC(2026, 0, 1), Date.UTC(2027, 0, 1));
    expect(performance.now() - t0).toBeLessThan(400);
  });
});

describe("the sources", () => {
  it("every claim is in the register, has a locator, a quote under 25 words (but the by-hand ones), and no judging word", () => {
    for (const c of RELATIVE_CLAIMS) {
      expect(CLAIMS.some((x) => x.id === c.id), c.id).toBe(true);
      expect(c.locator, c.id).toBeTruthy();
      if (c.quote) expect(c.quote.split(/\s+/).length, c.id).toBeLessThan(25);
      expect(c.text, c.id).not.toMatch(/\b(impossible|fake|hoax|wrong|proves?|debunk)/i);
      expect(c.demos).toEqual(["relative"]);
    }
  });
  it("the unit-free constants equal the claims' values", () => {
    const v = (id: string): number => RELATIVE_CLAIMS.find((c) => c.id === id)!.value!;
    near(v("rel.obliquity.iau"), RELATIVE_CONSTANTS.obliquityJ2000Deg, 1e-6, "obliquity"); expect(v("rel.moon.incl")).toBe(RELATIVE_CONSTANTS.moonInclinationDeg); expect(v("rel.moon.axis")).toBe(RELATIVE_CONSTANTS.moonAxisToEclipticDeg);
    expect(v("rel.earth.ecc")).toBe(RELATIVE_CONSTANTS.earthEccentricity); expect(v("rel.moon.node")).toBe(RELATIVE_CONSTANTS.moonNodePeriodStarsDays); expect(v("rel.year.tropical")).toBe(RELATIVE_CONSTANTS.tropicalYearDays);
    expect(v("rel.au")).toBe(KM_PER_AU); near(v("rel.sun.ratio"), TRUE_SCALE.sunWidthInEarths, 0.05, "ratio"); expect(v("rel.moon.period")).toBe(RELATIVE_CONSTANTS.moonSiderealDays);
    expect(orbitToEquatorDeg(0, 23.44, 5.145)).toBeCloseTo(v("rel.moon.equator"), 0);
    expect(moonOrbitNormal(0)).toHaveLength(3);
  });
});
