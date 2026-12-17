import { describe, expect, it } from "vitest";
import { flatMoonRadius } from "../src/demos/moon-face/body";
import { DEFAULT_MOON_PARAMS } from "../src/core/moon";

// The flat-model Moon is drawn at the size the model states, and Magnify only enlarges the picture.
describe("flat-model Moon size", () => {
  it("at the default diameter and no magnify it is the stated size: radius 0.00408 Earth radii at 52 km", () => {
    expect(flatMoonRadius(52, 1)).toBeCloseTo(0.00408, 5);
    expect(flatMoonRadius(DEFAULT_MOON_PARAMS.moonDiameterKm)).toBeCloseTo(DEFAULT_MOON_PARAMS.moonDiameterKm / 2 / 6371.0088, 12);
  });
  it("scales with the diameter slider", () => {
    expect(flatMoonRadius(104) / flatMoonRadius(52)).toBeCloseTo(2, 12);
  });
  it("magnify multiplies the drawn radius and never goes below true size", () => {
    expect(flatMoonRadius(52, 40) / flatMoonRadius(52, 1)).toBeCloseTo(40, 10);
    expect(flatMoonRadius(52, 0.2)).toBe(flatMoonRadius(52, 1));
  });
});
