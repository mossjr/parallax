import { describe, expect, it } from "vitest";
import { CRUISE_KMH_MAX, CRUISE_KMH_MIN, DEFAULT_CRUISE_KMH, flatDistanceKm, haversineKm, matchScale } from "./flights";
import { DEFAULT_FLAT_PARAMS, describeFlatParams } from "./flat";
import { DEFAULT_MOON_PARAMS } from "./moon";
import { FLAT_MOON_LIMITS, MOON_TRUE_SCALE } from "./moon-scale";
import {
  DEFAULT_UNITS, DISTANCE_LABEL, KM_PER_MILE, SPEED_LABEL, UNITS, UNIT_NAMES, displaySlider, displaySpeedSlider, formatDistance, formatDistanceValue, formatNumber, formatSpeed,
  kmToUnits, kmhToUnits, niceStep, paramRowsInUnits, parseUnits, sliderValueToKm, unitsToKm, unitsToKmh,
} from "./units";

describe("the conversion factor and the two functions", () => {
  it("1 mile is exactly 1.609344 km (NIST SP 811 B.8) and the names are the ones in the Settings menu", () => {
    expect(KM_PER_MILE).toBe(1.609344);
    expect(UNITS).toEqual(["km", "mi"]);
    expect(DEFAULT_UNITS).toBe("km");
    expect(UNIT_NAMES).toEqual({ km: "Kilometres", mi: "Miles" });
    expect(DISTANCE_LABEL).toEqual({ km: "km", mi: "mi" });
    expect(SPEED_LABEL).toEqual({ km: "km/h", mi: "mph" });
  });
  it("matches values worked out independently (Python, same factor): 11,340 km = 7,046.349 mi; 900 km/h = 559.234 mph; 1 km = 0.621371 mi", () => {
    expect(kmToUnits(11340, "mi")).toBeCloseTo(7046.349319971, 6);
    expect(kmToUnits(5540, "mi")).toBeCloseTo(3442.396404995, 6);
    expect(kmToUnits(384_400, "mi")).toBeCloseTo(238_855.0863, 3);
    expect(kmhToUnits(900, "mi")).toBeCloseTo(559.234073014, 6);
    expect(kmToUnits(1, "mi")).toBeCloseTo(0.621371192237, 11);
    expect(unitsToKm(100, "mi")).toBeCloseTo(160.9344, 10);
    expect(unitsToKmh(60, "mi")).toBeCloseTo(96.56064, 10);
  });
  it("km is the identity, and km -> mi -> km round-trips to 1e-12 relative over a spread of values including 0 and negatives", () => {
    for (const x of [0, 0.001, 1, 52, 3474.8, 5000, 12742, 40030.23, 384_400, -1234.5]) {
      expect(kmToUnits(x, "km")).toBe(x);
      expect(unitsToKm(x, "km")).toBe(x);
      expect(unitsToKm(kmToUnits(x, "mi"), "mi")).toBeCloseTo(x, 9);
    }
    expect(kmToUnits(0, "mi")).toBe(0);
  });
  it("parseUnits accepts only km and mi, so a bad saved value gives kilometres", () => {
    expect(parseUnits("mi")).toBe("mi");
    expect(parseUnits("km")).toBe("km");
    for (const bad of [undefined, null, "", "MI", "miles", "nm", 5, {}, ["mi"]]) expect(parseUnits(bad)).toBe("km");
  });
  it("converting the readout never changes the maths: a flight's globe and flat distances in miles are the km ones divided by 1.609344, and the speed needed scales the same way", () => {
    const a = { lat: -33.946, lon: 151.177 };
    const b = { lat: -33.393, lon: -70.786 };
    const g = haversineKm(a, b);
    const f = flatDistanceKm(a, b, matchScale(0));
    expect(f / g).toBeCloseTo(1.4416, 3); // the ratio is unit-free
    expect(kmToUnits(f, "mi") / kmToUnits(g, "mi")).toBeCloseTo(f / g, 12);
    expect(kmhToUnits(g / 12.83, "mi")).toBeCloseTo(kmToUnits(g, "mi") / 12.83, 9);
  });
});

describe("text for readouts", () => {
  it("formatNumber: thousands commas, size-based decimals, trailing zeros dropped, never NaN, no minus zero", () => {
    expect(formatNumber(11340.4)).toBe("11,340");
    expect(formatNumber(5000)).toBe("5,000");
    expect(formatNumber(559.234)).toBe("559");
    expect(formatNumber(52)).toBe("52");
    expect(formatNumber(32.311)).toBe("32.3");
    expect(formatNumber(0.5179)).toBe("0.52");
    expect(formatNumber(99.96)).toBe("100");
    expect(formatNumber(1234567.8)).toBe("1,234,568");
    expect(formatNumber(1234.5678, 2)).toBe("1,234.57");
    expect(formatNumber(12, 3)).toBe("12");
    expect(formatNumber(-1234.5)).toBe("-1,235");
    expect(formatNumber(-0.0001)).toBe("0");
    expect(formatNumber(Number.NaN)).toBe("\u2014");
    expect(formatNumber(Number.POSITIVE_INFINITY)).toBe("\u2014");
  });
  it("distances: the headline numbers in both units", () => {
    expect(formatDistance(11340, "km")).toBe("11,340 km");
    expect(formatDistance(11340, "mi")).toBe("7,046 mi");
    expect(formatDistance(16347, "mi")).toBe("10,158 mi");
    expect(formatDistance(5540, "mi")).toBe("3,442 mi");
    expect(formatDistance(3765, "mi")).toBe("2,339 mi");
    expect(formatDistance(MOON_TRUE_SCALE.meanDistanceKm, "mi")).toBe("238,855 mi"); // NASA's fact sheet gives 238,855 miles as well
    expect(formatDistance(MOON_TRUE_SCALE.meanDistanceKm, "km")).toBe("384,400 km");
    expect(formatDistance(MOON_TRUE_SCALE.diameterKm, "mi")).toBe("2,159 mi");
    expect(formatDistance(52, "mi")).toBe("32.3 mi");
    expect(formatDistance(51.5, "mi", 0)).toBe("32 mi"); // the 32 miles the Flat Earth Wiki states
    expect(formatDistance(40030.23, "mi")).toBe("24,874 mi");
    expect(formatDistance(Number.NaN, "mi")).toBe("\u2014");
    expect(formatDistanceValue(5000, "mi")).toBe("3,107");
  });
  it("speeds: km/h and mph", () => {
    expect(formatSpeed(900, "km")).toBe("900 km/h");
    expect(formatSpeed(900, "mi")).toBe("559 mph");
    expect(formatSpeed(CRUISE_KMH_MIN, "mi")).toBe("373 mph");
    expect(formatSpeed(CRUISE_KMH_MAX, "mi")).toBe("621 mph");
    expect(formatSpeed(Number.NaN, "km")).toBe("\u2014");
  });
});

describe("sliders in the display unit", () => {
  it("niceStep gives 1, 2 or 5 times a power of ten not above its argument", () => {
    expect(niceStep(62.137)).toBe(50);
    expect(niceStep(6.2137)).toBe(5);
    expect(niceStep(1)).toBe(1);
    expect(niceStep(1.9)).toBe(1);
    expect(niceStep(2)).toBe(2);
    expect(niceStep(0.62)).toBe(0.5);
    expect(niceStep(120)).toBe(100);
    for (const bad of [0, -3, Number.NaN, Number.POSITIVE_INFINITY]) expect(niceStep(bad)).toBe(1);
  });
  it("kilometres: the limits come back unchanged", () => {
    const d = displaySlider(FLAT_MOON_LIMITS.moonHeightKm, "km");
    expect(d).toMatchObject({ min: 1000, max: 10_000, step: 100, default: DEFAULT_MOON_PARAMS.moonHeightKm, units: "km", unitLabel: "km" });

  });
  it("miles: min rounds up and max down to the step, so no value is outside the km limits; the default is exact; the label is mi", () => {
    const L = FLAT_MOON_LIMITS.moonHeightKm;
    const d = displaySlider(L, "mi");
    expect(d.unitLabel).toBe("mi");
    expect(d.step).toBe(50);
    expect(d.min).toBe(650); // 1,000 km is 621.4 mi, the next multiple of 50
    expect(d.max).toBe(6200); // 10,000 km is 6,213.7 mi
    expect(d.min * KM_PER_MILE).toBeGreaterThanOrEqual(L.min);
    expect(d.max * KM_PER_MILE).toBeLessThanOrEqual(L.max);
    expect(d.default).toBeCloseTo(3000, 9); // the wiki's 3,000 miles: the default is exactly a round number in miles
    expect(displaySlider({ min: 1000, max: 10_000, step: 100, default: 5000 }, "mi").default).toBeCloseTo(3106.856, 3); // and a default off the grid is kept exact too
    expect(d.default).toBeGreaterThan(d.min);
    expect(d.default).toBeLessThan(d.max);
  });
  it("every limited slider in core converts with its default inside the range and a step that divides the shown range", () => {
    const list = [FLAT_MOON_LIMITS.moonHeightKm, FLAT_MOON_LIMITS.moonDiameterKm, { min: 1000, max: 10_000, step: 100, default: DEFAULT_FLAT_PARAMS.sunHeightKm }];
    for (const L of list) {
      const d = displaySlider(L, "mi");
      expect(d.min, JSON.stringify(L)).toBeLessThan(d.max);
      expect(d.default).toBeGreaterThanOrEqual(d.min);
      expect(d.default).toBeLessThanOrEqual(d.max);
      expect(Math.abs((d.max - d.min) / d.step - Math.round((d.max - d.min) / d.step))).toBeLessThan(1e-9);
    }
    const s = displaySpeedSlider({ min: CRUISE_KMH_MIN, max: CRUISE_KMH_MAX, step: 10, default: DEFAULT_CRUISE_KMH }, "mi");
    expect(s).toMatchObject({ step: 5, min: 375, max: 620, unitLabel: "mph" });
    expect(s.default).toBeCloseTo(559.234, 3);
    expect(displaySpeedSlider({ min: CRUISE_KMH_MIN, max: CRUISE_KMH_MAX, step: 10, default: DEFAULT_CRUISE_KMH }, "km").unitLabel).toBe("km/h");
  });
  it("sliderValueToKm: the default notch gives the exact default; other values convert; the result is clamped to the km limits; junk gives the default", () => {
    const L = FLAT_MOON_LIMITS.moonHeightKm;
    const G = { min: 1000, max: 10_000, step: 100, default: 5000 }; // a default that is not a round number of miles
    expect(sliderValueToKm(3100, "mi", G)).toBe(5000); // a thumb on the step beside the default notch
    expect(sliderValueToKm(3000, "mi", L)).toBe(L.default);
    expect(sliderValueToKm(3020, "mi", L)).toBe(L.default);
    expect(sliderValueToKm(3050, "mi", L)).toBeCloseTo(3050 * 1.609344, 9);
    expect(sliderValueToKm(3106.856, "mi", G)).toBe(5000);
    expect(sliderValueToKm(2000, "mi", L)).toBeCloseTo(3218.688, 6);
    expect(sliderValueToKm(650, "mi", L)).toBeCloseTo(1046.0736, 6);
    expect(sliderValueToKm(1, "mi", L)).toBe(1000);
    expect(sliderValueToKm(99_999, "mi", L)).toBe(10_000);
    expect(sliderValueToKm(7000, "km", L)).toBe(7000);
    expect(sliderValueToKm(Number.NaN, "mi", L)).toBe(L.default);
  });
  it("what the slider shows after the person moves it, and what is stored, agree to within half a step (display -> km -> display)", () => {
    const L = FLAT_MOON_LIMITS.moonHeightKm;
    const d = displaySlider(L, "mi");
    for (let v = d.min; v <= d.max; v += d.step * 7) {
      const km = sliderValueToKm(v, "mi", L);
      expect(Math.abs(kmToUnits(km, "mi") - v)).toBeLessThan(d.step / 2 + 1e-9);
    }
  });
});

describe("Model-parameter rows in miles", () => {
  it("rows with unit km convert (value and default) and say mi; the dome/plane row passes through; kilometres changes nothing", () => {
    const rows = describeFlatParams({ ...DEFAULT_FLAT_PARAMS });
    expect(paramRowsInUnits(rows, "km")).toEqual(rows);
    const mi = paramRowsInUnits(rows, "mi");
    expect(mi.length).toBe(rows.length);
    for (let i = 0; i < rows.length; i++) {
      if (rows[i]!.unit === "km") {
        expect(mi[i]!.unit).toBe("mi");
        expect(mi[i]!.value as number).toBeCloseTo((rows[i]!.value as number) / KM_PER_MILE, 9);
        expect(mi[i]!.default as number).toBeCloseTo((rows[i]!.default as number) / KM_PER_MILE, 9);
      } else expect(mi[i]).toEqual(rows[i]);
      expect(mi[i]!.key).toBe(rows[i]!.key);
      expect(mi[i]!.label).toBe(rows[i]!.label);
    }
    expect(mi.find((r) => r.key === "sunHeightKm")!.value as number).toBeCloseTo(3000, 9);
    expect(mi.find((r) => r.key === "sunDiameterKm")!.value as number).toBeCloseTo(32, 12);
    expect(rows.find((r) => r.key === "starSurface")!.unit).toBe("");
  });
});
