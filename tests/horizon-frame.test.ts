import { describe, expect, it } from "vitest";
import { horizonView, type HorizonParams } from "../src/core/horizon";
import { aimPitchDeg, cutHeightM, panelFrame, rowOffsetPx, vFovDeg } from "../src/demos/over-the-horizon/frame";

const view = (p: Partial<HorizonParams>) => horizonView(p);

describe("over-the-horizon eye frame (design 6.6.3)", () => {
  it("the cut in the eye frame equals the core's hidden height (grid of eye, distance, k, waves)", () => {
    let n = 0;
    for (const eye of [0.5, 1.7, 10, 100, 1000]) {
      for (const d of [0.1, 5, 10, 20, 50, 100, 200]) {
        for (const k of [0, 0.13, 1 / 7, 0.25]) {
          for (const wave of [0, 2]) {
            const v = view({ eyeHeightM: eye, distanceKm: d, targetHeightM: 500, k, waveHeightM: wave });
            const cut = cutHeightM(panelFrame(v, "globe"));
            const core = v.globe.hiddenM;
            // the cut is up to the core's hidden height; allow 0.1% or 0.2 mm
            expect(Math.abs(cut - core)).toBeLessThanOrEqual(Math.max(0.001 * core, 0.0002));
            n++;
          }
        }
      }
    }
    expect(n).toBe(280);
  });

  it("the flat panel never cuts anything and has no horizon dip", () => {
    const f = panelFrame(view({ eyeHeightM: 1.7, distanceKm: 100, targetHeightM: 50 }), "flat");
    expect(cutHeightM(f)).toBe(0);
    expect(f.dipRad).toBe(0);
    expect(f.horizonZ).toBe(Infinity);
    expect(f.foot).toEqual([0, -1.7, 100000]);
  });

  it("golden: eye 1.7 m, 10 km, k 0, 20 m ship: 2.2428 m hidden (design 6.6.1)", () => {
    const v = view({ eyeHeightM: 1.7, distanceKm: 10, targetHeightM: 20, k: 0 });
    expect(cutHeightM(panelFrame(v, "globe"))).toBeCloseTo(2.2428, 3);
  });

  it("a target nearer than the horizon is not clipped", () => {
    const v = view({ eyeHeightM: 100, distanceKm: 20, targetHeightM: 30, k: 0 }); // horizon at 35.7 km
    expect(cutHeightM(panelFrame(v, "globe"))).toBe(0);
  });

  it("precision: the float32 positions that reach the GPU are within 2 cm at 200 km and 0.1 mm at 0.1 km, and none exceeds 250 km", () => {
    for (const [d, tol] of [
      [200, 0.02],
      [0.1, 0.0001],
    ] as const) {
      for (const k of [0, 1 / 7]) {
        const f = panelFrame(view({ eyeHeightM: 2, distanceKm: d, targetHeightM: 60, k }), "globe");
        for (const c of f.foot) {
          expect(Math.abs(Math.fround(c) - c)).toBeLessThan(tol);
          expect(Math.abs(c)).toBeLessThan(250_000);
        }
        expect(f.horizonZ).toBeLessThan(250_000);
      }
    }
    // a 20,000 km Earth, the slider's largest, still keeps everything under 250 km
    const big = panelFrame(view({ eyeHeightM: 1000, distanceKm: 200, radiusKm: 20000 }), "globe");
    for (const c of big.foot) expect(Math.abs(c)).toBeLessThan(250_000);
    expect(big.horizonZ).toBeLessThan(250_000);
  });

  it("the globe target leans away from the observer by d / R'", () => {
    const v = view({ distanceKm: 100, k: 0 });
    const f = panelFrame(v, "globe");
    expect(f.leanRad).toBeCloseTo(100 / 6371.0088, 6);
    expect(f.up[1] ** 2 + f.up[2] ** 2).toBeCloseTo(1, 12);
  });

  it("both panels aim at the same pitch: the middle of the target along straight lines", () => {
    const v = view({ eyeHeightM: 2, distanceKm: 20, targetHeightM: 50 });
    expect(aimPitchDeg(v)).toBeCloseTo((Math.atan2(25 - 2, 20000) * 180) / Math.PI, 9);
    expect(aimPitchDeg(view({ eyeHeightM: 1000, distanceKm: 0.1, targetHeightM: 1 }))).toBe(-20); // clamped
  });

  it("pixel helpers: the horizontal edge is half the width at hFov/2; vertical fov follows aspect", () => {
    expect(rowOffsetPx(2.5, 0, 5, 1000)).toBeGreaterThan(499.9);
    expect(rowOffsetPx(2.5, 0, 5, 1000)).toBeLessThan(500.1);
    expect(rowOffsetPx(0, 0, 5, 1000)).toBe(0);
    expect(vFovDeg(90, 1)).toBeCloseTo(90, 9);
    expect(vFovDeg(5.153, 16 / 9)).toBeLessThan(5.153);
  });
});
