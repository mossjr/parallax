import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EARTH_RADIUS_KM } from "./geo";
import { LENS_DEFAULT_DEG } from "./lens";
import { DEFAULT_MOON_PARAMS, flatMoonViewFor, moonGroundPoint, moonSceneDirection, moonView } from "./moon";
import {
  FLAT_MOON_LIMITS, FLAT_MOON_SOURCES, MOON_TRUE_SCALE, OBSERVED_MOON_MEAN_ORBIT_DEG, drawnMoonDiameterKm, insetFraming, moonSizeReadout, moonTrueScale, sphereAngularDiameterDeg, visibleCapDeg,
} from "./moon-scale";
import { subsolarPoint } from "./astro";
import { flatParams } from "./flat";

const t = (iso: string): number => Date.parse(iso);
const fx = JSON.parse(readFileSync(new URL("./fixtures/moon-horizons.json", import.meta.url), "utf8")) as { geocentric: { utc: string; distanceKm: number }[] };

describe("the Moon at true scale (globe, 'Show true scale')", () => {
  it("the cited figures: 384,400 km mean distance, 357,000 to 407,000 km range, 3,474.8 km across, about 30.2 Earth diameters away", () => {
    expect(MOON_TRUE_SCALE.meanDistanceKm).toBe(384_400);
    expect([MOON_TRUE_SCALE.minDistanceKm, MOON_TRUE_SCALE.maxDistanceKm]).toEqual([357_000, 407_000]);
    expect(MOON_TRUE_SCALE.diameterKm).toBeCloseTo(3474.8, 6);
    expect(MOON_TRUE_SCALE.earthDiameterKm).toBeCloseTo(12742, 6);
    expect(MOON_TRUE_SCALE.meanDistanceInEarthDiameters).toBeCloseTo(30.17, 2);
    expect(MOON_TRUE_SCALE.diameterKm / MOON_TRUE_SCALE.earthDiameterKm).toBeCloseTo(0.2727, 4); // NASA's ratio
    expect(MOON_TRUE_SCALE.url).toBe("https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html");
    expect(MOON_TRUE_SCALE.retrieved).toBe("2026-12-17");
    // the perigee and apogee means and the semimajor axis are consistent: the mean of the two is the semimajor axis to within 0.1%
    expect(Math.abs((MOON_TRUE_SCALE.meanPerigeeKm + MOON_TRUE_SCALE.meanApogeeKm) / 2 / MOON_TRUE_SCALE.meanDistanceKm - 1)).toBeLessThan(0.001);
  });
  it("at any instant the distance is NASA's 'roughly 357,000 to 407,000 km' (356,781 km on 2026-12-24 is just outside it, so the range is not a hard bound), the position points the way moonSceneDirection does at that distance, and the radius is 0.2727 of the Earth's", () => {
    for (const g of fx.geocentric) {
      const s = moonTrueScale(t(g.utc));
      expect(s.distanceKm, g.utc).toBeGreaterThan(355_000);
      expect(s.distanceKm, g.utc).toBeLessThan(408_000);
      expect(Math.abs(s.distanceKm / g.distanceKm - 1), g.utc).toBeLessThan(0.0005); // against the JPL Horizons distance in the fixture
      const d = moonSceneDirection(t(g.utc));
      const len = Math.hypot(...s.position);
      expect(len).toBeCloseTo(s.distanceKm / EARTH_RADIUS_KM, 9);
      expect(s.position[0] / len).toBeCloseTo(d[0], 12);
      expect(s.position[1] / len).toBeCloseTo(d[1], 12);
      expect(s.position[2] / len).toBeCloseTo(d[2], 12);
      expect(s.radiusScene).toBeCloseTo(0.2727, 4);
      expect(s.distanceScene).toBeCloseTo(s.distanceKm / 6371.0088, 9);
      expect(s.distanceInEarthDiameters).toBeGreaterThan(27.5);
      expect(s.distanceInEarthDiameters).toBeLessThan(32);
    }
  });
  it("the readouts say 'True scale \u00b7 Moon 384,400 km away (mean distance)' and, for the instant, the actual distance with thousands separators", () => {
    const s = moonTrueScale(t("2026-12-17T12:00:00Z"));
    expect(s.meanReadout).toBe("True scale \u00b7 Moon 384,400 km away (mean distance)");
    expect(s.readout).toMatch(/^True scale \u00b7 Moon \d{3},\d{3} km away$/);
    expect(s.diameterKm).toBeCloseTo(3474.8, 6);
  });
});

describe("the flat Moon's stated figures", () => {
  it("the diameter default is exactly the 32 miles the Flat Earth Wiki states; the Moon page gives no height figure, and the published ones are listed with their sources", () => {
    expect(FLAT_MOON_SOURCES.diameter.statedMiles).toBe(32);
    expect(FLAT_MOON_SOURCES.diameter.statedKm).toBeCloseTo(51.499008, 6);
    expect(DEFAULT_MOON_PARAMS.moonDiameterKm).toBeCloseTo(FLAT_MOON_SOURCES.diameter.statedKm, 12);
    expect(FLAT_MOON_SOURCES.diameter.quote).toBe("It has a diameter of 32 miles");
    expect(FLAT_MOON_SOURCES.diameter.url).toBe("https://wiki.tfes.org/Moon");
    expect(FLAT_MOON_SOURCES.height.statedFigure).toBeNull();
    expect(FLAT_MOON_SOURCES.height.quote).toMatch(/several thousand miles/);
    expect(FLAT_MOON_SOURCES.height.published.map((p) => p.miles)).toEqual([700, 3000, 4000, 6000]);
    const chosen = FLAT_MOON_SOURCES.height.published.find((p) => p.claim === "flat.height.straight")!;
    expect(chosen.km).toBeCloseTo(4828.032, 6);
    expect(DEFAULT_MOON_PARAMS.moonHeightKm).toBeCloseTo(chosen.km, 12);
    expect(FLAT_MOON_SOURCES.assumption).toMatch(/chosen from published figures/);
  });
  it("the slider limits contain the default and every published height (700 to 6,000 miles); the magnifier is off (1) by default and the drawn size follows it, the model's size does not", () => {
    const L = FLAT_MOON_LIMITS;
    expect(L.moonHeightKm.default).toBe(DEFAULT_MOON_PARAMS.moonHeightKm);
    expect(L.moonDiameterKm.default).toBe(DEFAULT_MOON_PARAMS.moonDiameterKm);
    for (const p of FLAT_MOON_SOURCES.height.published) {
      expect(L.moonHeightKm.min, `${p.miles} mi`).toBeLessThanOrEqual(p.km);
      expect(L.moonHeightKm.max, `${p.miles} mi`).toBeGreaterThanOrEqual(p.km);
    }
    expect(L.moonDiameterKm.min).toBeLessThan(51.499);
    expect(L.moonDiameterKm.max).toBeGreaterThan(51.499);
    expect(L.magnify.default).toBe(1);
    expect(drawnMoonDiameterKm({}, 1)).toBe(DEFAULT_MOON_PARAMS.moonDiameterKm);
    expect(drawnMoonDiameterKm({ moonDiameterKm: 40 }, 10)).toBe(400);
    expect(drawnMoonDiameterKm({ moonDiameterKm: 40 }, 0.2)).toBe(40);
  });
  it("directly under the flat Moon at the default figures: 3,000 miles (4,828 km) away, 2 atan(25.75 / 4828.03) = 0.611 degrees across, the face straight at the observer", () => {
    const m = moonGroundPoint(t("2026-12-17T12:00:00Z"));
    const v = flatMoonViewFor(m, m, subsolarPoint(t("2026-12-17T12:00:00Z")), flatParams());
    expect(v.altDeg).toBeCloseTo(90, 6);
    expect(v.distanceKm).toBeCloseTo(4828.032, 6);
    expect(v.angularDiameterDeg).toBeCloseTo((2 * Math.atan(51.499008 / 2 / 4828.032) * 180) / Math.PI, 9);
    expect(v.angularDiameterDeg).toBeCloseTo(0.6111, 3);
    expect(v.faceOffsetDeg).toBeLessThan(0.01);
  });
  it("the sliders move the inset's numbers: diameter scales the angular size, height shrinks it, both in the stated proportion", () => {
    const at = t("2026-12-17T12:00:00Z");
    const m = moonGroundPoint(at);
    const sg = subsolarPoint(at);
    const H = DEFAULT_MOON_PARAMS.moonHeightKm;
    const D = DEFAULT_MOON_PARAMS.moonDiameterKm;
    const base = flatMoonViewFor(m, m, sg, flatParams()).angularDiameterDeg;
    expect(flatMoonViewFor(m, m, sg, flatParams({ moonDiameterKm: 2 * D })).angularDiameterDeg / base).toBeCloseTo(2, 3);
    expect(flatMoonViewFor(m, m, sg, flatParams({ moonHeightKm: 2 * H })).angularDiameterDeg / base).toBeCloseTo(0.5, 3);
    expect(flatMoonViewFor(m, m, sg, flatParams({ moonHeightKm: H / 2, moonDiameterKm: D / 2 })).angularDiameterDeg).toBeCloseTo(base, 3);
  });
  it("an observer far from the point under the Moon sees it low, small, and turned: the visible side is offset from the face (the inset's 'side and underside')", () => {
    const at = t("2026-12-17T12:00:00Z");
    const m = moonGroundPoint(at);
    const far = { lat: m.lat - 50, lon: m.lon + 60 };
    const v = flatMoonViewFor(far, m, subsolarPoint(at), flatParams());
    const under = flatMoonViewFor(m, m, subsolarPoint(at), flatParams());
    expect(v.altDeg).toBeLessThan(40);
    expect(v.angularDiameterDeg).toBeLessThan(under.angularDiameterDeg / 2);
    expect(v.faceOffsetDeg).toBeGreaterThan(45);
  });
});

describe("the observer's inset framing and readout", () => {
  it("the Moon fills 78% of the inset: insetFov = angular size / 0.78, zoom = reference / insetFov, against the 39.6 degree normal-lens view by default", () => {
    const f = insetFraming(0.52);
    expect(f.fill).toBe(0.78);
    expect(f.insetFovDeg).toBeCloseTo(0.52 / 0.78, 12);
    expect(f.referenceFovDeg).toBe(LENS_DEFAULT_DEG);
    expect(f.zoomFactor).toBeCloseTo(LENS_DEFAULT_DEG / (0.52 / 0.78), 9);
    expect(f.text).toBe("Inset zoom \u00d759 (against a 39.6\u00b0 view)");
    // the Moon is always the same fraction of the inset, whatever its angular size
    for (const a of [0.2, 0.49, 0.52, 0.56, 0.6, 1.3]) expect(a / insetFraming(a).insetFovDeg).toBeCloseTo(0.78, 12);
    expect(insetFraming(0.52, 0.78, 62).zoomFactor).toBeCloseTo(62 / (0.52 / 0.78), 9);
  });
  it("a smaller (farther) Moon gets a larger zoom, a bigger flat Moon a smaller one; junk falls back to the mean apparent size and a clamped fill", () => {
    expect(insetFraming(0.3).zoomFactor).toBeGreaterThan(insetFraming(0.6).zoomFactor);
    expect(insetFraming(Number.NaN).insetFovDeg).toBeCloseTo(OBSERVED_MOON_MEAN_ORBIT_DEG / 0.78, 12);
    expect(insetFraming(0.5, 5).fill).toBe(0.95);
    expect(insetFraming(0.5, 0).fill).toBe(0.2);
    expect(insetFraming(0.5, Number.NaN).fill).toBe(0.78);
    expect(insetFraming(0.5, 0.78, -3).referenceFovDeg).toBe(LENS_DEFAULT_DEG);
  });
  it("the readout: 'Angular size 0.58\u00b0 \u00b7 observed \u2248 0.52\u00b0'; the observed mean is the Moon's size at the mean distance (0.518) and the range is 0.49 to 0.56", () => {
    expect(OBSERVED_MOON_MEAN_ORBIT_DEG).toBeCloseTo(0.5179, 3);
    const r = moonSizeReadout(0.58);
    expect(r.text).toBe("Angular size 0.58\u00b0 \u00b7 observed \u2248 0.52\u00b0");
    expect(r.observedMinDeg).toBeCloseTo(0.489, 3);
    expect(r.observedMaxDeg).toBeCloseTo(0.558, 3);
    expect(r.rangeText).toBe("observed range 0.49\u00b0 to 0.56\u00b0 over the orbit (NASA Moon Fact Sheet distances 357,000 to 407,000 km)");
  });
  it("the globe's own inset value reads inside the observed range at the instants Horizons gave", () => {
    for (const g of fx.geocentric) {
      const v = moonView({ lat: 0, lon: 0 }, t(g.utc));
      expect(v.angularDiameterDeg, g.utc).toBeGreaterThan(0.48);
      expect(v.angularDiameterDeg, g.utc).toBeLessThan(0.57);
    }
  });
  it("a sphere's exact angular diameter is 2 asin(r/d); the model's 2 atan form differs by under 0.01% at 5,000 km; the visible cap is 89.7 degrees", () => {
    const exact = sphereAngularDiameterDeg(5000, 52);
    const tangent = (2 * Math.atan(26 / 5000) * 180) / Math.PI;
    expect(Math.abs(exact / tangent - 1)).toBeLessThan(1e-4);
    expect(exact).toBeGreaterThan(tangent);
    expect(visibleCapDeg(5000, 52)).toBeCloseTo(89.702, 2);
    expect(visibleCapDeg(26, 52)).toBe(0);
    expect(sphereAngularDiameterDeg(10, 52)).toBe(180);
    expect(visibleCapDeg(384_400, 3474.8)).toBeCloseTo(89.74, 2); // the real Moon: a hair under a hemisphere
  });
});
