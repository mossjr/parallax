// Design 6.6.1's golden table (Vikram's independent script, R = 6,371,008.8 m), reproduced by the core to the digits the table prints (0.1% or better).
import { describe, expect, it } from "vitest";
import { EARTH_RADIUS_M, angularHeight, angularWidth, effectiveRadius, elevationAngles, entirelyHiddenDistance, eyeFrameBase, hiddenHeight, horizonDip, horizonDistance, resolutionFlags, visibleHeight } from "./horizon";
import { HORIZON_RANGES } from "./ranges";

const R = 6371008.8;
const ARCMIN = (rad: number): number => (rad * 180 * 60) / Math.PI;
const close = (got: number, want: number, rel: number, label: string): void => expect(Math.abs(got - want) / want, `${label}: ${got} vs ${want}`).toBeLessThanOrEqual(rel);

describe("design 6.6.1 golden values", () => {
  it("R is the IUGG mean radius in metres", () => {
    expect(EARTH_RADIUS_M).toBeCloseTo(R, 0);
    close(effectiveRadius(0.13, R), 7323000, 1e-3, "k=0.13");
    close(effectiveRadius(1 / 7, R), 7433000, 1e-3, "k=1/7");
    close(effectiveRadius(0.25, R), 8495000, 1e-3, "k=0.25");
  });
  const ks = [0, 0.13, 0.25];
  it("eye 1.7 m: horizon distance and dip", () => {
    [4.65, 4.99, 5.37].forEach((km, i) => close(horizonDistance(1.7, ks[i]!, R) / 1000, km, 2e-3, `horizon k=${ks[i]}`));
    [2.51, 2.34, 2.17].forEach((am, i) => close(ARCMIN(horizonDip(1.7, ks[i]!, R)), am, 3e-3, `dip k=${ks[i]}`));
  });
  it("eye 1.7 m: hidden height at 10, 20, 50, 100 and 200 km", () => {
    const table: [number, number[]][] = [
      [10, [2.2428, 1.7139, 1.2595]],
      [20, [18.4817, 15.3835, 12.5911]],
      [50, [161.378, 138.328, 117.22]],
      [100, [713.519, 616.385, 527.066]],
      [200, [2995.99, 2597.31, 2230.07]],
    ];
    for (const [km, want] of table) want.forEach((w, i) => close(hiddenHeight(1.7, km * 1000, ks[i]!, R), w, 1e-3, `hidden ${km} km k=${ks[i]}`));
  });
  it("other eye heights at k = 0", () => {
    [[0.5, 2.52, 1.36], [10, 11.29, 6.09], [100, 35.7, 19.26], [1000, 112.88, 60.91]].forEach(([h, km, am]) => {
      close(horizonDistance(h!, 0, R) / 1000, km!, 2e-3, `horizon h=${h}`);
      close(ARCMIN(horizonDip(h!, 0, R)), am!, 3e-3, `dip h=${h}`);
    });
    close(hiddenHeight(100, 100000, 0, R), 324.53, 1e-3, "eye 100 m, 100 km, k=0");
    close(hiddenHeight(100, 100000, 0.13, R), 260.19, 1e-3, "eye 100 m, 100 km, k=0.13");
  });
  it("entirely hidden distances for eye 1.7 m (k = 0 / 0.13)", () => {
    for (const [target, a, b] of [[1.8, 9.4, 10.1], [20, 20.6, 22.1], [553, 88.6, 95.0]] as const) {
      close(entirelyHiddenDistance(1.7, target, 0, R) / 1000, a, 6e-3, `${target} m k=0`);
      close(entirelyHiddenDistance(1.7, target, 0.13, R) / 1000, b, 6e-3, `${target} m k=0.13`);
    }
  });
  it("a person at 100 m hides less than a micron; a 100 m tower at 30 km hides about 50 m (the water hides the lower half)", () => {
    expect(hiddenHeight(1.7, 100, 0, R)).toBeLessThan(1e-6);
    close(hiddenHeight(1.7, 30000, 0, R), 50.4, 5e-3, "tower at 30 km");
  });
  it("the one-minute rule: a 1.8 m person drops below the eye's limit at 6.2 km on the flat plane, a 20 m ship at 69 km, a 553 m tower at 1,901 km", () => {
    const limit = Math.tan(Math.PI / 180 / 60);
    close(1.8 / limit / 1000, 6.19, 5e-3, "person");
    close(20 / limit / 1000, 68.8, 5e-3, "ship");
    close(553 / limit / 1000, 1901, 5e-3, "tower");
  });
  it("pixels: one pixel is hFOV / width, 0.09 arcmin at 1,000 mm and 0.03 at 3,000 mm on a 1,440 px panel", () => {
    const f1000 = resolutionFlags(0.5, (2 * Math.atan(18 / 1000) * 180) / Math.PI, 1440);
    expect(f1000.pixelArcmin).toBeCloseTo(0.0859, 3);
    const f3000 = resolutionFlags(0.5, (2 * Math.atan(18 / 3000) * 180) / Math.PI, 1440);
    expect(f3000.pixelArcmin).toBeCloseTo(0.0286, 3);
    expect(resolutionFlags(0.5 / 60, 10, 1440)).toMatchObject({ belowEye: true });
    expect(resolutionFlags(2 / 60, 10, 1440)).toMatchObject({ belowEye: false });
  });
});

describe("the named functions agree with each other and with the ranges", () => {
  it("visible = target - hidden, capped at 0; angular width = 2 atan(w / 2d)", () => {
    expect(visibleHeight(100, 1.7, 30000, 0, R)).toBeCloseTo(100 - hiddenHeight(1.7, 30000, 0, R), 9);
    expect(visibleHeight(10, 1.7, 30000, 0, R)).toBe(0);
    expect(angularWidth(10, 1000)).toBeCloseTo((2 * Math.atan(0.005) * 180) / Math.PI, 12);
  });
  it("angular height: globe is cut at the horizon line, flat is plain perspective", () => {
    const g = angularHeight("globe", 1.7, 30000, 100, 0, R);
    const e = elevationAngles(1.7, 30000, 100, 0, R);
    expect(g).toBeCloseTo(e.globe.top + (horizonDip(1.7, 0, R) * 180) / Math.PI, 9);
    expect(angularHeight("flat", 1.7, 30000, 100, 0, R)).toBeCloseTo(e.flat.top - e.flat.base, 12);
  });
  it("eye frame: the foot sits 2 R sin^2(beta/2) + h below the eye and R sin(beta) ahead; up leans away by beta (0.9 degrees at 100 km, 1.8 at 200 km)", () => {
    const f = eyeFrameBase(1.7, 100000, 0, R);
    expect(f.foot[2]).toBeCloseTo(R * Math.sin(100000 / R), 6);
    expect(f.foot[1]).toBeCloseTo(-1.7 - (100000 * 100000) / (2 * R), 1);
    expect((f.betaRad * 180) / Math.PI).toBeCloseTo(0.8993, 3);
    expect((eyeFrameBase(1.7, 200000, 0, R).betaRad * 180) / Math.PI).toBeCloseTo(1.7987, 3);
    expect(Math.hypot(...f.up)).toBeCloseTo(1, 14);
  });
  it("ranges: eye height 0.5 to 1,000 m and distance 0.1 to 200 km (log), waves 0 to 2 m, radius 1,000 to 20,000 km", () => {
    expect(HORIZON_RANGES.eyeHeightM).toMatchObject({ min: 0.5, max: 1000, scale: "log" });
    expect(HORIZON_RANGES.distanceKm).toMatchObject({ min: 0.1, max: 200, scale: "log" });
    expect(HORIZON_RANGES.waveHeightM.max).toBe(2);
    expect(HORIZON_RANGES.radiusKm).toMatchObject({ min: 1000, max: 20000 });
  });
});
