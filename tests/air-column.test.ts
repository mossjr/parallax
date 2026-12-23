// Demo 9 air toy (FO-3, ARCHITECTURE 6.13.5): the acceptance tests in the note. Seeded, so they are repeatable.
import { describe, expect, it } from "vitest";
import { AIR_MOLAR_MASS, AirColumn, isothermalFractionAbove, makeRng, timeLapseFactor } from "../src/core/air-column";
import { BOLTZMANN_J_PER_K, AVOGADRO_PER_MOL } from "../src/core/flyoff-constants";
import { EARTH } from "../src/core/flyoff";

const earth = { gm: EARTH.gm, radiusM: EARTH.radiusM, temperatureK: 288.15, molarMassGPerMol: AIR_MOLAR_MASS };

describe("the air toy", () => {
  it("the generator is seeded and repeatable", () => {
    const a = makeRng(7), b = makeRng(7), c = makeRng(8);
    const xs = [a(), a(), a()], ys = [b(), b(), b()];
    expect(xs).toEqual(ys);
    expect(c()).not.toBe(xs[0]);
    for (const x of xs) expect(x).toBeGreaterThanOrEqual(0), expect(x).toBeLessThan(1);
  });

  it("reproduces the exponential atmosphere: the mean height is H within 3 percent (Earth's values, 20,000 parcels, settled)", () => {
    const col = new AirColumn(20_000, 11);
    col.setParams(earth);
    col.seedParcels();
    col.settle(12);
    const H = col.scaleHeightM;
    expect(H).toBeGreaterThan(8300);
    expect(H).toBeLessThan(8600); // 8.43 km at 288.15 K
    expect(Math.abs(col.meanHeightM() / H - 1)).toBeLessThan(0.03);
    // and the fraction above 5.85 km (H ln 2) is one half
    expect(Math.abs(col.fractionAbove(H * Math.LN2) - 0.5)).toBeLessThan(0.02);
  }, 60_000);

  it("a thermal launch escapes with the chance exp(-lambda): within 10 percent at lambda = 2", () => {
    const col = new AirColumn(4_000, 3);
    const m = AIR_MOLAR_MASS / 1000 / AVOGADRO_PER_MOL;
    const T = (earth.gm * m) / (earth.radiusM * BOLTZMANN_J_PER_K * 2);
    col.setParams({ ...earth, temperatureK: T });
    expect(col.lambda).toBeCloseTo(2, 9);
    col.seedParcels();
    col.settle(40);
    expect(col.launches).toBeGreaterThan(10_000);
    const p = col.escapes / col.launches;
    expect(Math.abs(p / Math.exp(-2) - 1)).toBeLessThan(0.1);
  }, 120_000);

  it("Earth today: lambda is about 756 and the escape chance is about 1 in 10^328", () => {
    const col = new AirColumn(10, 1);
    col.setParams(earth);
    expect(col.lambda).toBeGreaterThan(750);
    expect(col.lambda).toBeLessThan(762);
    expect(-col.lambda / Math.LN10).toBeLessThan(-326);
    expect(-col.lambda / Math.LN10).toBeGreaterThan(-331);
  });

  it("an elastic floor conserves each parcel's energy to 1e-6 over 10,000 steps", () => {
    const col = new AirColumn(200, 5);
    col.setParams(earth);
    col.floor = "elastic";
    col.seedParcels();
    const e0 = new Float64Array(col.n);
    for (let i = 0; i < col.n; i++) e0[i] = col.energyPerMass(i);
    const dt = col.stableDt;
    for (let k = 0; k < 10_000; k++) col.stepOnce(dt);
    let worst = 0;
    for (let i = 0; i < col.n; i++) worst = Math.max(worst, Math.abs(col.energyPerMass(i) - e0[i]!) / Math.abs(e0[i]!));
    expect(worst).toBeLessThan(1e-6);
  });

  it("step allocates nothing: the arrays are the same objects before and after, and no parcel count changes", () => {
    const col = new AirColumn(500, 2);
    col.setParams(earth);
    const arrays = [col.r, col.v, col.gone, col.x];
    for (let k = 0; k < 100; k++) col.advance(col.stableDt * 3);
    expect([col.r, col.v, col.gone, col.x].every((a, i) => a === arrays[i])).toBe(true);
    expect(col.r.length).toBe(500);
  });

  it("is deterministic for a seed, and different for another", () => {
    const run = (seed: number): number => {
      const c = new AirColumn(300, seed);
      c.setParams(earth);
      c.seedParcels();
      c.settle(3);
      return c.meanHeightM();
    };
    expect(run(4)).toBe(run(4));
    expect(run(4)).not.toBe(run(5));
  });

  it("the leak is real but only at the extreme end: 0.003 g loses a large share, Earth none (6.13.5)", () => {
    const low = new AirColumn(2_000, 9);
    low.setParams({ ...earth, gm: earth.gm * 0.003 });
    low.seedParcels();
    low.settle(12);
    expect(low.goneFraction()).toBeGreaterThan(0.1);
    const here = new AirColumn(2_000, 9);
    here.setParams(earth);
    here.seedParcels();
    here.settle(12);
    expect(here.goneFraction()).toBe(0);
  }, 120_000);

  it("the time-lapse factor puts one flight over a scale height at about 1.5 s on screen, and the comparison curve halves at H ln 2", () => {
    const col = new AirColumn(10, 1);
    col.setParams(earth);
    const f = timeLapseFactor(col.flightTimeS);
    expect(col.flightTimeS / f).toBeCloseTo(1.5, 9);
    expect(f).toBeGreaterThan(10);
    expect(f).toBeLessThan(25);
    expect(isothermalFractionAbove(col.scaleHeightM * Math.LN2, col.scaleHeightM)).toBeCloseTo(0.5, 12);
  });
});
