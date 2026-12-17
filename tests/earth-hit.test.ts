import { describe, expect, it } from "vitest";
import { rayHitsEarth } from "../src/engine/stage";

// PX-15: the title screen's Earth click used the surface pick, which does nothing in the title camera. This is a plain ray test instead.
const at = (x: number, y: number, z: number) => ({ x, y, z });
const unit = (x: number, y: number, z: number) => {
  const l = Math.hypot(x, y, z);
  return { x: x / l, y: y / l, z: z / l };
};

describe("rayHitsEarth", () => {
  it("a globe is hit by a ray at its middle and missed by one well off to the side", () => {
    expect(rayHitsEarth(at(0, 0, 4), unit(0, 0, -1), 0)).toBe(true);
    expect(rayHitsEarth(at(0, 0, 4), unit(0.3, 0, -1), 0)).toBe(false); // passes about 1.2 from the centre, radius 1
    expect(rayHitsEarth(at(0, 0, 4), unit(0.2, 0, -1), 0)).toBe(true); // passes about 0.78
  });
  it("a sphere behind the camera is not hit", () => {
    expect(rayHitsEarth(at(0, 0, 4), unit(0, 0, 1), 0)).toBe(false);
  });
  it("the disc is hit inside its radius (pi) and missed outside, seen from above at an angle", () => {
    const o = at(0, 5, 5);
    expect(rayHitsEarth(o, unit(0, -5, -5), 1)).toBe(true); // straight at the centre
    expect(rayHitsEarth(o, unit(3.0, -5, -5), 1)).toBe(true); // lands at x = 3.0 < pi
    expect(rayHitsEarth(o, unit(6.0, -5, -5), 1)).toBe(false); // lands at x = 6.0
  });
  it("a ray that points away from the disc plane misses it", () => {
    expect(rayHitsEarth(at(0, 5, 5), unit(0, 1, -1), 1)).toBe(false);
  });
  it("mid-morph accepts either shape, a globe only a sphere, a flat disc only the plane", () => {
    expect(rayHitsEarth(at(0, 5, 5), unit(3.0, -5, -5), 0)).toBe(false); // a globe has no disc to hit there
    expect(rayHitsEarth(at(0, 0, 4), unit(0, 0, -1), 1)).toBe(false); // edge-on to the flat disc
    expect(rayHitsEarth(at(0, 0, 4), unit(0, 0, -1), 0.5)).toBe(true);
    expect(rayHitsEarth(at(0, 5, 5), unit(3.0, -5, -5), 0.5)).toBe(true);
  });
});
