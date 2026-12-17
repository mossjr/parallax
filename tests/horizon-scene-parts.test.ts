import { describe, expect, it } from "vitest";
import { HORIZON_OBJECTS } from "../src/core/horizon-objects";
import { horizonView } from "../src/core/horizon";
import { buildObject, KNOWN_OBJECT_IDS } from "../src/demos/over-the-horizon/objects";
import { axisKm, fitExaggeration, formatHeight, profileFor, sagAtAxisM, stripScale } from "../src/demos/over-the-horizon/profile";

describe("over-the-horizon objects (6.6.8)", () => {
  it("every object in the cited list has a mesh, and the mesh top is the cited height", () => {
    for (const o of HORIZON_OBJECTS) {
      expect(KNOWN_OBJECT_IDS).toContain(o.id);
      const g = buildObject(o.id, o.heightM);
      expect(Math.abs(g.topM - o.heightM)).toBeLessThan(0.005 * o.heightM + 0.01);
      expect(g.geometry.getAttribute("position").count).toBeGreaterThan(0);
      expect(g.geometry.getAttribute("position").count / 3).toBeLessThan(5000); // under 5,000 triangles (design 6.6.4)
      expect(g.geometry.getAttribute("color").count).toBe(g.geometry.getAttribute("position").count);
      expect(g.geometry.boundingBox!.min.y).toBeGreaterThanOrEqual(-1e-3); // nothing below the base
    }
  });

  it("an unknown id still builds something (the pole)", () => {
    expect(buildObject("nope", 3).topM).toBeCloseTo(3, 6);
  });
});

describe("over-the-horizon side profile (6.6.5)", () => {
  const v = horizonView({ eyeHeightM: 2, distanceKm: 20, targetHeightM: 50, k: 1 / 7 });

  it("the axis is the larger of the distance and the horizon distance, plus 10%", () => {
    expect(axisKm(v)).toBeCloseTo(22, 6);
    const hi = horizonView({ eyeHeightM: 1000, distanceKm: 1, targetHeightM: 5, k: 0 });
    expect(axisKm(hi)).toBeCloseTo(hi.globe.horizonDistanceKm! * 1.1, 6);
  });

  it("true scale: heights and distances share one pixel scale; exaggeration multiplies only the height", () => {
    const a = stripScale(v, 500, 120, 1);
    const b = stripScale(v, 500, 120, 100);
    expect(a.pxPerM).toBeCloseTo(a.pxPerKm / 1000, 12);
    expect(b.pxPerKm).toBe(a.pxPerKm);
    expect(b.pxPerM / a.pxPerM).toBeCloseTo(100, 9);
  });

  it("at true scale the strip is nearly empty: the sag over 22 km is a few pixels", () => {
    const s = stripScale(v, 500, 120, 1);
    const sagPx = sagAtAxisM(v) * s.pxPerM;
    expect(sagPx).toBeLessThan(2);
    expect(profileFor(v, "globe", 1).surface.length).toBe(65);
  });

  it("Fit makes the sag about a quarter of the strip and snaps to 1, 2 or 5 x 10^n", () => {
    const n = fitExaggeration(v, 500, 120);
    expect(n).toBeGreaterThan(1);
    const m = n / Math.pow(10, Math.floor(Math.log10(n)));
    expect([1, 2, 5]).toContain(Math.round(m * 1e6) / 1e6);
    const s = stripScale(v, 500, 120, n);
    const frac = (sagAtAxisM(v) * s.pxPerM) / s.plotH;
    expect(frac).toBeGreaterThan(0.1);
    expect(frac).toBeLessThan(0.55);
  });

  it("the globe's profile carries the hidden part; the flat one never does", () => {
    const g = horizonView({ eyeHeightM: 1.7, distanceKm: 10, targetHeightM: 20, k: 0 });
    expect(profileFor(g, "globe", 1).hidden).not.toBeNull();
    expect(profileFor(g, "flat", 1).hidden).toBeNull();
  });

  it("heights are written with units that fit", () => {
    expect(formatHeight(0)).toBe("under 1 mm");
    expect(formatHeight(0.0042)).toBe("4.2 mm");
    expect(formatHeight(2.2428)).toBe("2.2 m");
    expect(formatHeight(713.2)).toBe("713 m");
    expect(formatHeight(2995.99)).toBe("3 km");
  });
});
