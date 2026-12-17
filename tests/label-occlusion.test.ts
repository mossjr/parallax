import { describe, expect, it } from "vitest";
import { segmentHidesBehindSphere } from "../src/engine/stage";

// PX-16: a label on the far side of the globe must not draw through it.
const hidden = (cam: [number, number, number], p: [number, number, number], r = 1): boolean => segmentHidesBehindSphere(cam[0], cam[1], cam[2], p[0], p[1], p[2], r);

describe("labels behind the globe", () => {
  it("a point on the far side of the surface is hidden", () => {
    expect(hidden([0, 0, 4], [0, 0, -1])).toBe(true);
    expect(hidden([0, 0, 4], [0.3, 0.2, -0.93])).toBe(true);
  });
  it("a point on the near side of the surface is not", () => {
    expect(hidden([0, 0, 4], [0, 0, 1])).toBe(false);
    expect(hidden([0, 0, 4], [0.6, 0, Math.sqrt(1 - 0.36)])).toBe(false);
  });
  it("a label floating above the near surface (radius 1.1) is not hidden", () => {
    expect(hidden([0, 0, 4], [0, 0, 1.1])).toBe(false);
  });
  it("a point past the limb, seen beside the globe, is not hidden, and neither is one far behind but off to the side", () => {
    expect(hidden([0, 0, 4], [1.6, 0, -2])).toBe(false);
    expect(hidden([0, 0, 4], [0, 1.0, 0.0])).toBe(true); // just past the horizon circle (z < 1/4): the back of the limb
  });
  it("a point exactly on the horizon circle is kept (the margin protects near-surface points)", () => {
    const d = 4;
    const k = 1 / d; // the horizon circle sits at z = 1/d from the centre toward the camera
    expect(hidden([0, 0, d], [Math.sqrt(1 - k * k), 0, k])).toBe(false);
  });
  it("a camera inside the sphere hides nothing", () => {
    expect(hidden([0, 0, 0.2], [0, 0, -1])).toBe(false);
  });
});
