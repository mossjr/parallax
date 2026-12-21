// Demo 9 figures against two outside routes: (1) tests/fixtures/flyoff-golden.json, recomputed in Python from the cited constants alone (not from this code); (2) the figures ARCHITECTURE 6.13.2 prints,
// to the digits it prints (Vikram's throwaway script). FO-1: "every row recomputed independently and equal to this note's figures to the digits shown".
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ASSUMED_GRIP_MU, EARTH, EARTH_MEAN_RADIUS_M, EARTH_OMEGA, centripetalMs2, criticalDayS, criticalSpinMultiple, discOutwardPush, gravityFractionAtHeight, gripNeeded, groundSpeedMs, kmhToMs, liftOffHalfWidthDeg,
  criticalAngularRate, msToKmh, oneInEquatorShare, plumbLeanDeg, slideDayS, spinPush, surfaceGravity, verticalThrow, weightShare, lighterByKg, averageAcceleration,
} from "../src/core/flyoff";
import {
  escapeSpeedMs, geopotentialM, heightAtPressureFraction, jeansLambda, meanMoleculeSpeedMs, rmsMoleculeSpeedMs, scaleHeightM, standardAtmosphere, standardAtmosphereTable, US76_BASES, US76, pressureHalvingHeightM,
} from "../src/core/flyoff-atmosphere";

const G = JSON.parse(readFileSync(new URL("./fixtures/flyoff-golden.json", import.meta.url), "utf8")) as Record<string, any>;
const rel = (a: number, b: number): number => Math.abs(a / b - 1);
const gN = surfaceGravity(EARTH), w = EARTH_OMEGA, a = EARTH.radiusM;

describe("Demo 9 against the independent Python recomputation (flyoff-golden.json)", () => {
  it("omega, the pull, the ground speed, the push and its two parts at 0, 30, 45, 60 and 90 degrees (to 1e-9; the pole's zeros to 1e-12 absolute)", () => {
    expect(rel(w, G.omega)).toBeLessThan(1e-12);
    expect(rel(gN, G.gN)).toBeLessThan(1e-12);
    for (const l of [0, 30, 45, 60, 90]) {
      const p = spinPush(EARTH, w, l), key = String(l);
      expect(Math.abs(groundSpeedMs(EARTH, w, l) - G.speed[key]), `speed ${l}`).toBeLessThan(1e-9);
      expect(Math.abs(p.outward - G.push[key]), `push ${l}`).toBeLessThan(1e-12);
      expect(Math.abs(p.up - G.up[key]), `up ${l}`).toBeLessThan(1e-12);
      expect(Math.abs(p.towardEquator - G.along[key]), `along ${l}`).toBeLessThan(1e-12);
    }
  });
  it("the share of gravity the spin cancels, 1 in N, the plumb line, the critical day and the lift-off bands", () => {
    expect(rel(weightShare(EARTH, w, 0), G.share_equator)).toBeLessThan(1e-12);
    expect(rel(oneInEquatorShare(EARTH, w), G.one_in)).toBeLessThan(1e-12);
    expect(Math.abs(plumbLeanDeg(EARTH, w, 45) - G.lean45)).toBeLessThan(1e-12);
    expect(rel(criticalDayS(EARTH), G.Tc_s)).toBeLessThan(1e-12);
    expect(rel(criticalSpinMultiple(EARTH), G.Tc_over_day)).toBeLessThan(1e-12);
    const wc = criticalAngularRate(EARTH);
    for (const m of [1.5, 2, 5]) expect(Math.abs(liftOffHalfWidthDeg(EARTH, m * wc)! - G.lift_deg[String(m)]), `x${m}`).toBeLessThan(1e-9);
    expect(liftOffHalfWidthDeg(EARTH, 0.99 * wc)).toBeNull();
    expect(liftOffHalfWidthDeg(EARTH, 1e6 * wc)!).toBeLessThan(90); // the pole itself never lifts
  });
  it("gravity at height (mean radius), the escape speed, the molecule speeds and the scale height, the Jeans parameter and the chance of escape", () => {
    for (const h of [8848.86, 10700, 100000, 402300, 408000]) expect(rel(gravityFractionAtHeight(EARTH_MEAN_RADIUS_M + 8.8, h), G.g_frac[String(h)]), `${h}`).toBeLessThan(1e-12);
    expect(rel(escapeSpeedMs(EARTH.gm, EARTH_MEAN_RADIUS_M + 8.8), G.escape)).toBeLessThan(1e-12);
    for (const [n, m] of [["air", 28.9644], ["N2", 28.0134], ["O2", 31.9988], ["H2", 2.01594], ["He", 4.0026]] as const) expect(rel(meanMoleculeSpeedMs(288.15, m), G.mean_speed_288[n]), n).toBeLessThan(1e-12);
    expect(rel(rmsMoleculeSpeedMs(288.15, 28.9644), G.rms_speed_288_air)).toBeLessThan(1e-12);
    const H = scaleHeightM(288.15, 28.9644, gN);
    expect(rel(H, G.H)).toBeLessThan(1e-12);
    expect(rel(H * Math.LN2, G.H_ln2)).toBeLessThan(1e-12);
    expect(rel(a / H, G.lambda)).toBeLessThan(1e-12);
    expect(rel(jeansLambda(EARTH.gm, a, 288.15, 28.9644), G.lambda)).toBeLessThan(1e-12); // lambda = GM m / (R k T) = R / H, two ways
    expect(Math.abs(-(a / H) / Math.LN10 - G.log10_escape_chance)).toBeLessThan(1e-9);
  });
  it("the ball thrown up at 3, 10 and 30 m/s at the equator (flight time, and the westward drift in metres)", () => {
    for (const u of [3, 10, 30]) {
      const t = verticalThrow(u, gN - w * w * a, w, 0), g = G.throw[String(u)];
      expect(rel(t.flightTimeS, g.t)).toBeLessThan(1e-12);
      expect(rel(-t.landingEastM, g.west_m)).toBeLessThan(1e-12);
    }
  });
  it("orbit speed, the Earth round the Sun, the disc's push and grip at the unscaled rim, the sliding day, and the car", () => {
    expect(rel(Math.sqrt(EARTH.gm / a), G.orbit)).toBeLessThan(1e-12);
    expect(rel(groundSpeedMs(EARTH, criticalAngularRate(EARTH), 0), G.orbit)).toBeLessThan(1e-12); // at the critical day the equator moves at the orbit speed
    expect(rel(centripetalMs2(29780, 149.598e9), G.sun_accel)).toBeLessThan(1e-12);
    const rim = Math.PI * (EARTH_MEAN_RADIUS_M + 8.8);
    expect(rel(rim, G.disc_rim_m)).toBeLessThan(1e-12);
    expect(rel(discOutwardPush(w, rim), G.disc_push_rim)).toBeLessThan(1e-12);
    expect(rel(gripNeeded(discOutwardPush(w, rim), 9.80665), G.disc_grip_rim)).toBeLessThan(1e-12);
    expect(rel(slideDayS(ASSUMED_GRIP_MU, 9.80665, rim) / 3600, G.slide_day_h)).toBeLessThan(1e-12);
    expect(rel(gripNeeded(spinPush(EARTH, w, 45).towardEquator, gN), G.grip_45_globe)).toBeLessThan(1e-12);
    expect(rel(averageAcceleration(kmhToMs(100), 9.3), G.car)).toBeLessThan(1e-12);
  });
  it("the Standard's seven layers, coded a second way in Python: base pressures and 12 heights from 0 to 80 km to 1e-9 (pressure, temperature, density)", () => {
    for (const b of US76_BASES) expect(rel(b.pPa, G.base_pressure[String(Math.round(b.hKm * 1000))]), `${b.hKm}`).toBeLessThan(1e-9);
    for (const [z, v] of Object.entries(G.standard) as [string, { P: number; T: number }][]) { // 0 to 80 km; 86 km is the first row of Table I

      const s = standardAtmosphere(Number(z));
      expect(rel(s.pressurePa, v.P), `P ${z}`).toBeLessThan(1e-9);
      expect(Math.abs(s.molecularScaleTemperatureK - v.T), `T ${z}`).toBeLessThan(1e-9);
      expect(rel(s.densityKgM3, G.standard_rho[z]), `rho ${z}`).toBeLessThan(1e-9);
    }
    // the pressure-halving heights: geometric (the graph's axis) and geopotential (what the Standard's layer tables are written in)
    [0.5, 0.25, 0.125, 0.0625].forEach((f, i) => {
      const z = heightAtPressureFraction(f)!;
      expect(Math.abs(z - G.halving_geometric[i]), `z ${f}`).toBeLessThan(1e-4);
      expect(Math.abs(geopotentialM(z) - G.halving_geopotential[i]), `H ${f}`).toBeLessThan(1e-4);
    });
    expect(pressureHalvingHeightM()).toBeCloseTo(G.halving_geometric[0], 3);
    expect(US76.gasConstantJPerKmolK).toBe(8314.32);
  });
});

describe("Demo 9 against the figures ARCHITECTURE 6.13.2 prints (to the digits it shows)", () => {
  it("speeds 465.1 m/s = 1,674.4 km/h, 402.8, 328.9, 232.6, 0", () => {
    expect(groundSpeedMs(EARTH, w, 0)).toBeCloseTo(465.1, 1);
    expect(msToKmh(groundSpeedMs(EARTH, w, 0))).toBeCloseTo(1674.4, 1);
    expect([30, 45, 60].map((l) => +groundSpeedMs(EARTH, w, l).toFixed(1))).toEqual([402.8, 328.9, 232.6]);
    expect(groundSpeedMs(EARTH, w, 90)).toBeLessThan(1e-9);
  });
  it("push 0.03392; its upward part 0.03392, 0.02544, 0.01696, 0.00848, 0; along the ground 0, 0.01469, 0.01696, 0.01469, 0", () => {
    expect(+spinPush(EARTH, w, 0).outward.toFixed(5)).toBe(0.03392);
    expect([0, 30, 45, 60].map((l) => +spinPush(EARTH, w, l).up.toFixed(5))).toEqual([0.03392, 0.02544, 0.01696, 0.00848]);
    expect([0, 30, 45, 60].map((l) => +spinPush(EARTH, w, l).towardEquator.toFixed(5))).toEqual([0, 0.01469, 0.01696, 0.01469]);
    expect(spinPush(EARTH, w, 90).up).toBeLessThan(1e-9);
    expect(spinPush(EARTH, w, 90).towardEquator).toBeLessThan(1e-9);
  });
  it("0.3461 percent = 1 in 288.9 (about 1 in 290); 0.346 kg off a 100 kg person; the plumb line leans 0.0993 degrees at 45", () => {
    expect(+(100 * weightShare(EARTH, w, 0)).toFixed(4)).toBe(0.3461);
    expect(+oneInEquatorShare(EARTH, w).toFixed(1)).toBe(288.9);
    expect(+lighterByKg(100, EARTH, w, 0).toFixed(3)).toBe(0.346);
    expect(+plumbLeanDeg(EARTH, w, 45).toFixed(4)).toBe(0.0993);
    expect(Math.max(...Array.from({ length: 91 }, (_, l) => plumbLeanDeg(EARTH, w, l)))).toBeCloseTo(plumbLeanDeg(EARTH, w, 45), 3); // 45 is the most (to 1e-3 degrees: the maximum is not exactly at 45)
  });
  it("the critical day 5,069.3 s = 84.49 min = 16.997 times faster; lift-off within 48.2, 60.0 and 78.5 degrees; the poles never", () => {
    expect(+criticalDayS(EARTH).toFixed(1)).toBe(5069.3);
    expect(+(criticalDayS(EARTH) / 60).toFixed(2)).toBe(84.49);
    expect(+criticalSpinMultiple(EARTH).toFixed(3)).toBe(16.997);
    const wc = criticalAngularRate(EARTH);
    expect([1.5, 2, 5].map((m) => +liftOffHalfWidthDeg(EARTH, m * wc)!.toFixed(1))).toEqual([48.2, 60, 78.5]);
  });
  it("gravity at height with Rm = 6,371.0088 km: 96.93 percent at 100 km, 88.33 at 408 km, 99.72 at Everest, 99.66 at 10.7 km", () => {
    const rm = 6371008.8;
    expect([100000, 408000, 8848.86, 10700].map((h) => +(100 * gravityFractionAtHeight(rm, h)).toFixed(2))).toEqual([96.93, 88.33, 99.72, 99.66]);
    expect(+escapeSpeedMs(EARTH.gm, rm).toFixed(0)).toBe(11186);
  });
  it("molecules at 288.15 K: air mean 459, N2 467, O2 437, r.m.s. 498, hydrogen 1,740, helium 1,235; scale height 8.43 km; halving 5.85 km in the isothermal toy; lambda 756", () => {
    expect([28.9644, 28.0134, 31.9988, 2.01594, 4.0026].map((m) => Math.round(meanMoleculeSpeedMs(288.15, m)))).toEqual([459, 467, 437, 1740, 1235]);
    expect(Math.round(rmsMoleculeSpeedMs(288.15, 28.9644))).toBe(498);
    const H = scaleHeightM(288.15, 28.9644, 9.80665);
    expect(+(H / 1000).toFixed(2)).toBe(8.43);
    expect(+((scaleHeightM(288.15, 28.9644, gN) * Math.LN2) / 1000).toFixed(2)).toBe(5.85);
    expect(Math.round(a / scaleHeightM(288.15, 28.9644, gN))).toBe(756);
    expect(Math.round(-(a / scaleHeightM(288.15, 28.9644, gN)) / Math.LN10)).toBe(-328);
  });
  it("the ball: 2.048 s and 1.020 mm west at 10 m/s, 0.0275 mm at 3 m/s, 27.53 mm at 30 m/s; the orbit speed 7,905 m/s; the Earth round the Sun 0.00593 m/s^2; the car 0 to 100 in 9 s 3.09", () => {
    const geff = gN - w * w * a;
    expect(+verticalThrow(10, geff, w, 0).flightTimeS.toFixed(3)).toBe(2.048);
    expect([3, 10, 30].map((u) => +(-verticalThrow(u, geff, w, 0).landingEastM * 1000).toFixed(4))).toEqual([0.0275, 1.0198, 27.5339]);
    expect(Math.round(Math.sqrt(EARTH.gm / a))).toBe(7905);
    expect(+centripetalMs2(29780, 149.598e9).toFixed(5)).toBe(0.00593);
    expect(+averageAcceleration(kmhToMs(100), 9).toFixed(2)).toBe(3.09);
  });
  it("the Standard: base pressures 22,632.06; 5,474.889; 868.0187; 110.9063; 66.9389; 3.9564; 0.3734 Pa; halving at 5,477, 10,278, 14,681 and 19,077 geopotential metres", () => {
    const printed = [22632.06, 5474.889, 868.0187, 110.9063, 66.9389, 3.9564, 0.3734];
    US76_BASES.slice(1).forEach((b, i) => expect(rel(b.pPa, printed[i]!), `${b.hKm}`).toBeLessThan(i === 6 ? 2e-4 : 6e-6)); // to the digits printed (0.3734 has four)
    expect([0.5, 0.25, 0.125, 0.0625].map((f) => Math.round(geopotentialM(heightAtPressureFraction(f)!)))).toEqual([5477, 10278, 14681, 19077]);
    expect(Math.round(pressureHalvingHeightM())).toBe(5482); // geometric: 5,477 geopotential
  });
  it("the graph's table: 1,001 samples every 100 m, the first row sea level, the last the 100 km row; every row agrees with standardAtmosphere", () => {
    const t = standardAtmosphereTable();
    expect(t.heightM).toHaveLength(1001);
    expect(t.pressurePa[0]).toBe(101325);
    expect(t.heightM[1000]).toBe(100000);
    expect(t.pressurePa[1000]).toBeCloseTo(0.032011, 6);
    for (const i of [0, 55, 110, 500, 861, 870, 1000]) {
      const s = standardAtmosphere(t.heightM[i]!);
      expect(t.pressurePa[i]).toBe(s.pressurePa);
      expect(t.densityKgM3[i]).toBe(s.densityKgM3);
      expect(t.temperatureK[i]).toBe(s.molecularScaleTemperatureK);
    }
    for (let i = 1; i < t.pressurePa.length; i++) expect(t.pressurePa[i]!).toBeLessThan(t.pressurePa[i - 1]!);
    expect(standardAtmosphereTable(1000).heightM).toHaveLength(101);
  });
});
