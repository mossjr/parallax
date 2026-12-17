import { describe, expect, it } from "vitest";
import {
  DEFAULT_EXPOSURE_SECONDS, EXPOSURE_NOTE, EXPOSURE_TICKS, MAX_EXPOSURE_SECONDS, MIN_EXPOSURE_SECONDS, SIDEREAL_DAY_FROM_RATE_SECONDS, SIDEREAL_DAY_SECONDS, arcDegreesForExposure, arcRadiansForExposure,
  clampExposure, describeExposure, exposureForArcDegrees, exposureFromSlider, formatDuration, isFullCircle, sliderFromExposure, snapExposure, trailArcAfterDegrees,
} from "./exposure";
import { starAltAz } from "./astro";
import { gmstDeg } from "./time";
import { norm180 } from "./geo";

describe("the sidereal day", () => {
  it("is 86164.0905 s, the same as 360 / 15.0410686 degrees per hour, and 23 h 56 min 4.09 s", () => {
    expect(SIDEREAL_DAY_SECONDS).toBe(86164.0905);
    expect(Math.abs(SIDEREAL_DAY_FROM_RATE_SECONDS - SIDEREAL_DAY_SECONDS)).toBeLessThan(0.01);
    expect(SIDEREAL_DAY_SECONDS / 3600).toBeCloseTo(23.9344696, 6);
    expect(Math.floor(SIDEREAL_DAY_SECONDS / 3600)).toBe(23);
    expect(Math.floor((SIDEREAL_DAY_SECONDS % 3600) / 60)).toBe(56);
  });
  it("the sky really does return after one sidereal day (GMST advances 360 degrees, plus the solar day's own 0.9856 deg/day is not in it)", () => {
    const t0 = Date.UTC(2026, 11, 14, 3);
    const adv = norm180(gmstDeg(t0 + SIDEREAL_DAY_SECONDS * 1000) - gmstDeg(t0));
    expect(Math.abs(adv)).toBeLessThan(0.0005); // a full 360 turns to 0 within a hair
    const star = [37.95, 20] as const;
    const a = starAltAz(star[0], star[1], { lat: -25.3, lon: 152.8 }, t0);
    const b = starAltAz(star[0], star[1], { lat: -25.3, lon: 152.8 }, t0 + SIDEREAL_DAY_SECONDS * 1000);
    expect(Math.abs(a.altDeg - b.altDeg)).toBeLessThan(0.002);
  });
});

describe("arc length", () => {
  it("is hours x 15.04 degrees: 30 min 7.5, 1 h 15.04, 2 h 30.08, 4 h 60.16, 12 h 180.4", () => {
    expect(arcDegreesForExposure(1800)).toBeCloseTo(7.52, 2);
    expect(arcDegreesForExposure(3600)).toBeCloseTo(15.041, 3);
    expect(arcDegreesForExposure(7200)).toBeCloseTo(30.082, 3);
    expect(arcDegreesForExposure(4 * 3600)).toBeCloseTo(60.164, 3);
    expect(arcDegreesForExposure(12 * 3600)).toBeCloseTo(180.49, 1);
    expect(arcDegreesForExposure(300)).toBeCloseTo(1.2534, 3);
  });
  it("one sidereal day is EXACTLY 360 degrees: the full circle closes with no gap and no overlap, and nothing exceeds it", () => {
    expect(arcDegreesForExposure(SIDEREAL_DAY_SECONDS)).toBe(360);
    expect(arcDegreesForExposure(MAX_EXPOSURE_SECONDS)).toBe(360);
    expect(arcDegreesForExposure(SIDEREAL_DAY_SECONDS * 2)).toBe(360);
    expect(arcRadiansForExposure(SIDEREAL_DAY_SECONDS)).toBeCloseTo(2 * Math.PI, 12);
    expect(arcDegreesForExposure(SIDEREAL_DAY_SECONDS - 60)).toBeLessThan(360);
    expect(arcDegreesForExposure(-5)).toBe(0);
  });
  it("is monotonic and the inverse works", () => {
    let prev = -1;
    for (let s = 60; s <= SIDEREAL_DAY_SECONDS; s += 997) {
      const a = arcDegreesForExposure(s);
      expect(a).toBeGreaterThan(prev);
      prev = a;
      expect(exposureForArcDegrees(a)).toBeCloseTo(s, 5);
    }
    expect(exposureForArcDegrees(90)).toBeCloseTo(SIDEREAL_DAY_SECONDS / 4, 6);
  });
});

describe("the slider (logarithmic, 1 min to one sidereal day)", () => {
  it("ends exactly at 1 min and at the full circle, and round trips", () => {
    expect(exposureFromSlider(0)).toBe(MIN_EXPOSURE_SECONDS);
    expect(exposureFromSlider(1)).toBe(MAX_EXPOSURE_SECONDS);
    expect(exposureFromSlider(-3)).toBe(MIN_EXPOSURE_SECONDS);
    expect(exposureFromSlider(Number.NaN)).toBe(MIN_EXPOSURE_SECONDS);
    for (const t of [0.05, 0.2, 0.37, 0.5, 0.81, 0.99]) expect(sliderFromExposure(exposureFromSlider(t))).toBeCloseTo(t, 9);
    for (let t = 0.01; t < 1; t += 0.01) expect(exposureFromSlider(t)).toBeGreaterThan(exposureFromSlider(t - 0.01));
  });
  it("short exposures are easy to pick: the first third of the slider covers 1 min to about 11 min, and the middle is about 38 min", () => {
    expect(exposureFromSlider(1 / 3)).toBeLessThan(12 * 60);
    expect(exposureFromSlider(0.5)).toBeGreaterThan(36 * 60);
    expect(exposureFromSlider(0.5)).toBeLessThan(40 * 60);
  });
  it("has the six ticks in order, at increasing positions inside 0..1, the last being the full circle", () => {
    expect(EXPOSURE_TICKS.map((t) => t.id)).toEqual(["5min", "30min", "1h", "4h", "12h", "full"]);
    expect(EXPOSURE_TICKS.map((t) => t.seconds)).toEqual([300, 1800, 3600, 14400, 43200, SIDEREAL_DAY_SECONDS]);
    for (let i = 1; i < EXPOSURE_TICKS.length; i++) expect(EXPOSURE_TICKS[i]!.position).toBeGreaterThan(EXPOSURE_TICKS[i - 1]!.position);
    expect(EXPOSURE_TICKS.at(-1)!.position).toBe(1);
    expect(EXPOSURE_TICKS.at(-1)!.label).toBe("Full circle \u00b7 23 h 56 min (one sidereal day)");
    expect(EXPOSURE_TICKS[3]!.label).toMatch(/typical photo/);
    expect(DEFAULT_EXPOSURE_SECONDS).toBe(4 * 3600);
  });
  it("snaps to a tick when close, clamps otherwise", () => {
    expect(snapExposure(sliderFromExposure(3600) > 0 ? 3500 : 0)).toBe(3600);
    expect(snapExposure(2 * 3600)).toBe(2 * 3600);
    expect(snapExposure(SIDEREAL_DAY_SECONDS - 600)).toBe(SIDEREAL_DAY_SECONDS);
    expect(snapExposure(5)).toBe(MIN_EXPOSURE_SECONDS);
    expect(clampExposure(Number.NaN)).toBe(DEFAULT_EXPOSURE_SECONDS);
    expect(clampExposure(1e9)).toBe(MAX_EXPOSURE_SECONDS);
  });
});

describe("the readout", () => {
  it("says 'Exposure 2 h \u00b7 trails sweep 30\u00b0' and so on", () => {
    expect(describeExposure(7200).text).toBe("Exposure 2 h \u00b7 trails sweep 30\u00b0");
    expect(describeExposure(4 * 3600).text).toBe("Exposure 4 h \u00b7 trails sweep 60\u00b0");
    expect(describeExposure(1800).text).toBe("Exposure 30 min \u00b7 trails sweep 7.5\u00b0");
    expect(describeExposure(300).text).toBe("Exposure 5 min \u00b7 trails sweep 1.3\u00b0");
    expect(describeExposure(5400).text).toBe("Exposure 1 h 30 min \u00b7 trails sweep 23\u00b0");
    expect(describeExposure(12 * 3600).text).toBe("Exposure 12 h \u00b7 trails sweep 180\u00b0");
  });
  it("the end of the slider is 'Full circle \u00b7 23 h 56 min (one sidereal day)', never 23:59 or 24 h", () => {
    const r = describeExposure(MAX_EXPOSURE_SECONDS);
    expect(r.full).toBe(true);
    expect(r.arcDegrees).toBe(360);
    expect(r.text).toBe("Full circle \u00b7 23 h 56 min (one sidereal day) \u00b7 trails sweep 360\u00b0");
    expect(r.text).not.toMatch(/23:59|24 h/);
    expect(isFullCircle(MAX_EXPOSURE_SECONDS)).toBe(true);
    expect(isFullCircle(MAX_EXPOSURE_SECONDS - 120)).toBe(false);
    expect(describeExposure(SIDEREAL_DAY_SECONDS - 120).full).toBe(false);
  });
  it("formats durations without rounding artefacts", () => {
    expect(formatDuration(45)).toBe("45 s");
    expect(formatDuration(59.6 * 60)).toBe("1 h");
    expect(formatDuration(3600 + 29 * 60 + 40)).toBe("1 h 30 min");
    expect(formatDuration(23 * 3600 + 56 * 60)).toBe("23 h 56 min");
  });
  it("carries the honesty note about all-night photos", () => {
    expect(EXPOSURE_NOTE).toMatch(/daylight/);
    expect(EXPOSURE_NOTE).toMatch(/visualisation/);
  });
});

describe("a playing sky grows the trail to the exposure and then keeps that length", () => {
  it("grows with elapsed simulated time, stops at the exposure's arc", () => {
    expect(trailArcAfterDegrees(0, 3600)).toBe(0);
    expect(trailArcAfterDegrees(1800, 3600)).toBeCloseTo(7.52, 2);
    expect(trailArcAfterDegrees(3600, 3600)).toBeCloseTo(15.041, 3);
    expect(trailArcAfterDegrees(99999, 3600)).toBeCloseTo(15.041, 3);
    expect(trailArcAfterDegrees(-10, 3600)).toBe(0);
    expect(trailArcAfterDegrees(SIDEREAL_DAY_SECONDS, SIDEREAL_DAY_SECONDS)).toBe(360);
  });
});
