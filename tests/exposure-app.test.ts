import { describe, expect, it } from "vitest";
import {
  DEFAULT_EXPOSURE_SECONDS,
  EXPOSURE_NOTE,
  EXPOSURE_TICKS,
  SIDEREAL_DAY_SECONDS,
  arcDegreesForExposure,
  describeExposure,
  exposureFromSlider,
  sliderFromExposure,
  trailArcAfterDegrees,
} from "../src/core/exposure";
import { trackMap } from "../src/ui/marks";

// The star-trails exposure slider is the lens slider's cousin: marks on a log track. These tests pin what the demo relies on.
describe("trail length (exposure) slider", () => {
  const marks = EXPOSURE_TICKS.map((t) => ({ value: t.position }));
  const track = trackMap(marks, 0, 1, false);

  it("runs from 1 minute to exactly one sidereal day, and the end is the full circle", () => {
    expect(exposureFromSlider(0)).toBe(60);
    expect(exposureFromSlider(1)).toBe(SIDEREAL_DAY_SECONDS);
    expect(SIDEREAL_DAY_SECONDS).toBeCloseTo(86164.09, 1);
    expect(arcDegreesForExposure(SIDEREAL_DAY_SECONDS)).toBe(360);
    expect(describeExposure(SIDEREAL_DAY_SECONDS).text).toBe("Full circle \u00b7 23 h 56 min (one sidereal day) \u00b7 trails sweep 360\u00b0");
  });
  it("the six marks sit where Kyle asked: 5 min, 30 min, 1 h, 4 h, 12 h, full circle", () => {
    expect(EXPOSURE_TICKS.map((t) => t.seconds)).toEqual([300, 1800, 3600, 14400, 43200, SIDEREAL_DAY_SECONDS]);
    for (const t of EXPOSURE_TICKS) expect(exposureFromSlider(t.position)).toBeCloseTo(t.seconds, 6);
    expect(DEFAULT_EXPOSURE_SECONDS).toBe(4 * 3600);
  });
  it("is log-ish: the short exposures take real room on the track", () => {
    expect(sliderFromExposure(300)).toBeGreaterThan(0.2); // 5 min is already a fifth of the way along
    expect(sliderFromExposure(3600)).toBeGreaterThan(0.5); // an hour is past the middle
  });
  it("the readout gives hours times 15.04 degrees", () => {
    expect(describeExposure(2 * 3600).text).toBe("Exposure 2 h \u00b7 trails sweep 30\u00b0");
    expect(describeExposure(4 * 3600).text).toBe("Exposure 4 h \u00b7 trails sweep 60\u00b0");
    expect(arcDegreesForExposure(3600)).toBeCloseTo(15.0411, 3);
    expect(describeExposure(30 * 60).text).toBe("Exposure 30 min \u00b7 trails sweep 7.5\u00b0");
  });
  it("snaps to a mark near it and leaves other values alone", () => {
    expect(track.snap(EXPOSURE_TICKS[3]!.position + 0.015, 0.02, 7, 280)).toBeCloseTo(EXPOSURE_TICKS[3]!.position, 10);
    expect(track.snap(0.35, 0.02, 7, 280)).toBeNull();
  });
  it("while time plays a trail grows up to the exposure, then keeps that length", () => {
    const hour = 3600;
    expect(trailArcAfterDegrees(0, hour)).toBe(0);
    expect(trailArcAfterDegrees(900, hour)).toBeCloseTo(arcDegreesForExposure(900), 10);
    expect(trailArcAfterDegrees(hour, hour)).toBeCloseTo(arcDegreesForExposure(hour), 10);
    expect(trailArcAfterDegrees(5 * hour, hour)).toBeCloseTo(arcDegreesForExposure(hour), 10);
  });
  it("is honest that a real photograph cannot run all night", () => {
    expect(EXPOSURE_NOTE).toMatch(/daylight/i);
    expect(EXPOSURE_NOTE).toMatch(/visuali[sz]ation/i);
  });
});
