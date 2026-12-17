import { describe, expect, it } from "vitest";
import { telescope, ZOOM_REFERENCE_DEG } from "../src/demos/moon-face/inset";

// The inset is a telescope: it is zoomed so the Moon, at the angular size its model gives from this observer, fills a set share of the frame.
const DEG = Math.PI / 180;
/** The angular diameter a sphere of radius 1 shows from the telescope's distance. */
const shown = (distance: number): number => (2 * Math.asin(1 / distance)) / DEG;

describe("moon inset telescope", () => {
  it("frames the Moon at the angular size it is given: 72% of the frame's height, to well under 1%", () => {
    for (const theta of [0.17, 0.25, 0.29, 0.56, 0.6, 1, 5]) {
      const t = telescope(theta);
      expect(shown(t.distance)).toBeCloseTo(theta, 6);
      expect(theta / t.fovDeg).toBeCloseTo(0.72, 12);
    }
  });
  it("matches Vikram's worked numbers (globe 0.56, flat London 0.29, flat Quito 0.167)", () => {
    expect(telescope(0.56).fovDeg).toBeCloseTo(0.778, 2);
    expect(telescope(0.29).fovDeg).toBeCloseTo(0.403, 2);
    expect(telescope(0.167).fovDeg).toBeCloseTo(0.232, 2);
    expect(telescope(0.29).distance).toBeGreaterThan(390);
    expect(telescope(0.29).distance).toBeLessThan(400);
  });
  it("zoom is 40 degrees divided by the frame's field of view", () => {
    expect(ZOOM_REFERENCE_DEG).toBe(40);
    expect(telescope(0.29).zoom).toBeCloseTo(40 / (0.29 / 0.72), 9);
    expect(Math.round(telescope(0.29).zoom)).toBe(99);
  });
  it("a bigger Moon needs a wider frame and a smaller zoom", () => {
    expect(telescope(2).fovDeg).toBeGreaterThan(telescope(0.5).fovDeg);
    expect(telescope(2).zoom).toBeLessThan(telescope(0.5).zoom);
  });
  it("clamps silly sizes (0.005 to 20 degrees) and survives NaN", () => {
    expect(telescope(0).theta).toBe(0.005);
    expect(telescope(-3).theta).toBe(0.005);
    expect(telescope(90).theta).toBe(20);
    const n = telescope(Number.NaN);
    expect(Number.isFinite(n.distance) && Number.isFinite(n.fovDeg) && n.theta > 0).toBe(true);
  });
  it("stays in float32 range at the smallest Moon the sliders allow (10 km at 12,000 km is about 0.05 degrees)", () => {
    expect(telescope(0.0477).distance).toBeLessThan(1e4);
  });
});
