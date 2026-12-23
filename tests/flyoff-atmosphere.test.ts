// Demo 9, the air (src/core/flyoff-atmosphere.ts): the U.S. Standard Atmosphere 1976 layers computed from its Tables 2 to 4 against the document's own Table I rows, the toy's scale height, escape and speeds.
import { describe, expect, it } from "vitest";
import {
  log10FractionFasterThan, SEA_LEVEL, US76, US76_BASES, US76_COMPOSITION, US76_LAYERS, US76_TABLE_I_ROWS, US76_TOP_GEOPOTENTIAL_KM, atmosphereProfile, erfc, escapeSpeedMs, fractionFasterThan, gasLeak, geopotentialKm,
  heightAtPressureFraction, isothermalRatioVariableG, jeansLambda, massFractionBelow, meanMoleculeSpeedMs, moleculeMassKg, mostProbableSpeedMs, pressureHalvingHeightM, rmsMoleculeSpeedMs, scaleHeightM,
  standardAtmosphere,
} from "../src/core/flyoff-atmosphere";
import { EARTH, EARTH_MEAN_RADIUS_M, gravityAtHeight, planetFrom, surfaceGravity } from "../src/core/flyoff";
import { AVOGADRO_PER_MOL, BOLTZMANN_J_PER_K } from "../src/core/flyoff-constants";

const Rs = US76.gasConstantJPerKmolK, M0 = US76.meanMolecularWeight;

describe("the Standard Atmosphere, 0 to 86 km: the layers from Tables 2 to 4", () => {
  it("sea level is 101,325 Pa, 288.15 K and 1.2250 kg/m^3", () => {
    const s = standardAtmosphere(0);
    expect(s.pressurePa).toBe(101325);
    expect(s.molecularScaleTemperatureK).toBe(288.15);
    expect(s.densityKgM3).toBeCloseTo(1.225, 4);
    expect(s.source).toBe("layers");
    expect(SEA_LEVEL.pressurePa).toBe(101325);
  });
  it("the layer bases follow the gradients: 288.15, 216.65, 216.65, 228.65, 270.65, 270.65, 214.65, 186.946 K at 0, 11, 20, 32, 47, 51, 71 and 84.852 km'", () => {
    expect(US76_BASES.map((b) => b.hKm)).toEqual([0, 11, 20, 32, 47, 51, 71, 84.852]);
    US76_BASES.forEach((b, i) => expect(b.tK).toBeCloseTo([288.15, 216.65, 216.65, 228.65, 270.65, 270.65, 214.65, 186.946][i]!, 9));
    expect(US76_LAYERS).toHaveLength(7);
  });
  it("pressure falls from layer to layer without a jump, the pressure at each joint is the same from both sides, and every layer is monotonic", () => {
    let prev = Infinity;
    for (let z = 0; z <= 86000; z += 250) { const p = standardAtmosphere(z).pressurePa; expect(p, `${z}`).toBeLessThan(prev); prev = p; }
    for (const b of US76_BASES.slice(1, 7)) {
      const zKm = (US76.geopotentialRadiusM / 1000 * b.hKm) / (US76.geopotentialRadiusM / 1000 - b.hKm); // geometric height of the joint
      const lo = standardAtmosphere(zKm * 1000 - 1e-6).pressurePa, hi = standardAtmosphere(zKm * 1000 + 1e-6).pressurePa;
      expect(Math.abs(lo / hi - 1), `joint ${b.hKm}`).toBeLessThan(1e-9);
      expect(standardAtmosphere(zKm * 1000).pressurePa / b.pPa - 1).toBeCloseTo(0, 8);
    }
  });
  it("THE CHECK THAT TIES THE LAYERS TO THE DOCUMENT: at 86 km the seven layers, from Tables 2 to 4 alone, give 0.37338 Pa and 6.958e-6 kg/m^3, the first row of the document's own Table I", () => {
    const s = standardAtmosphere(86000), row = US76_TABLE_I_ROWS[0]!;
    expect(row.geometricM).toBe(86000);
    expect(Math.abs(s.pressurePa / row.pressurePa - 1)).toBeLessThan(2e-4); // 0.37338 Pa printed to 5 digits
    expect(Math.abs(s.densityKgM3 / row.densityKgM3 - 1)).toBeLessThan(5e-4);
    expect(s.molecularScaleTemperatureK).toBeCloseTo(row.molecularScaleTemperatureK, 1); // 186.946 against the printed 186.95
  });
  it("the geopotential transform: 86 km geometric is 84.852 km', and the document's gravity-free layers use g0 = 9.80665 throughout", () => {
    expect(geopotentialKm(86)).toBeCloseTo(US76_TOP_GEOPOTENTIAL_KM, 3);
    expect(geopotentialKm(0)).toBe(0);
    expect(US76.standardGravity).toBe(9.80665);
  });
  it("the air thins as the air above weighs less: the pressure at a height equals the weight of the column above it per unit area (the hydrostatic integral of density, with g falling with height)", () => {
    // Independent route: integrate dP = -rho g dz upward from 40 km to 60 km with the Standard's own densities and inverse-square g, compare P(60)/P(40).
    const n = 4000, z0 = 40000, z1 = 60000, dz = (z1 - z0) / n;
    let lnRatio = 0;
    for (let i = 0; i < n; i++) {
      const z = z0 + (i + 0.5) * dz, s = standardAtmosphere(z);
      lnRatio -= (s.densityKgM3 * gravityAtHeight(US76.standardGravity, 6356766, z)) / s.pressurePa * dz;
    }
    expect(Math.abs(Math.exp(lnRatio) / (standardAtmosphere(z1).pressurePa / standardAtmosphere(z0).pressurePa) - 1)).toBeLessThan(2e-3);
  });
  it("the pressure halves about every 5.5 km: 5.5 km (the Standard's own layers), and it falls to a thousandth at about 48 km and to a millionth near 93 km", () => {
    expect(pressureHalvingHeightM() / 1000).toBeGreaterThan(5.4);
    expect(pressureHalvingHeightM() / 1000).toBeLessThan(5.6);
    expect(heightAtPressureFraction(1e-3)! / 1000).toBeGreaterThan(47);
    expect(heightAtPressureFraction(1e-3)! / 1000).toBeLessThan(49);
    expect(heightAtPressureFraction(1e-6)! / 1000).toBeGreaterThan(90);
    expect(heightAtPressureFraction(1e-6)! / 1000).toBeLessThan(96);
    expect(heightAtPressureFraction(0.5 * 1e-9)).toBeNull(); // not reached below 100 km? 100 km is about 3e-7 of sea level
    expect(heightAtPressureFraction(0)).toBeNull();
    expect(heightAtPressureFraction(1)).toBeCloseTo(0, 6);
  });
  it("each halving of the pressure takes 4.3 to 7 km of height through the lower atmosphere (5.5 km from the ground)", () => {
    for (const z of [0, 3000, 8000, 15000]) {
      const p0 = standardAtmosphere(z).pressurePa, h = heightAtPressureFraction(p0 / SEA_LEVEL.pressurePa / 2)! - z;
      expect(h / 1000).toBeGreaterThan(4.3);
      expect(h / 1000).toBeLessThan(7.0);
    }
  });
});

describe("the Standard Atmosphere, 86 to 100 km: the document's Table I rows", () => {
  const rows = US76_TABLE_I_ROWS;
  it("29 rows from 86.0 to 100.0 km every 0.5 km; pressure and density fall; T_M rises", () => {
    expect(rows).toHaveLength(29);
    expect(rows[0]!.geometricM).toBe(86000);
    expect(rows[28]!.geometricM).toBe(100000);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i]!.pressurePa).toBeLessThan(rows[i - 1]!.pressurePa);
      expect(rows[i]!.densityKgM3).toBeLessThan(rows[i - 1]!.densityKgM3);
      expect(rows[i]!.molecularScaleTemperatureK).toBeGreaterThanOrEqual(rows[i - 1]!.molecularScaleTemperatureK);
    }
  });
  it("every row satisfies the Standard's own relation rho = P M0 / (R* T_M) to 5 in 10,000: a misread digit in any printed value would break it", () => {
    for (const r of rows) expect(Math.abs((r.densityKgM3 * Rs * r.molecularScaleTemperatureK) / (r.pressurePa * M0) - 1), `${r.geometricM}`).toBeLessThan(5e-4);
  });
  it("the rows are hydrostatic to the printed precision: the pressure falls by exp(-g M / (R* T_M) dz) between rows, with g at that height, to 0.5 % (the table is no longer exactly hydrostatic above 86 km, the document says so)", () => {
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1]!, b = rows[i]!, zMid = (a.geometricM + b.geometricM) / 2, g = gravityAtHeight(US76.standardGravity, 6356766, zMid);
      const tMid = (a.molecularScaleTemperatureK + b.molecularScaleTemperatureK) / 2;
      const predicted = Math.exp((-g * M0 * 500) / (Rs * tMid));
      expect(Math.abs(b.pressurePa / a.pressurePa / predicted - 1), `${a.geometricM}`).toBeLessThan(5e-3);
    }
  });
  it("the pressure at 90, 95 and 100 km: 0.1836, 0.07597 and 0.03201 Pa; the density at 100 km 5.604e-7 kg/m^3", () => {
    expect(standardAtmosphere(90000).pressurePa).toBeCloseTo(0.18359, 5);
    expect(standardAtmosphere(95000).pressurePa).toBeCloseTo(0.075966, 6);
    expect(standardAtmosphere(100000).pressurePa).toBeCloseTo(0.032011, 6);
    expect(standardAtmosphere(100000).densityKgM3).toBeCloseTo(5.604e-7, 10);
    expect(standardAtmosphere(90000).source).toBe("table");
  });
  it("it is continuous at 86 km (layers on one side, the table on the other) and interpolates log-linearly between rows, to the row values at the rows", () => {
    const below = standardAtmosphere(86000), above = standardAtmosphere(86000.001);
    expect(Math.abs(above.pressurePa / below.pressurePa - 1)).toBeLessThan(3e-4);
    const mid = standardAtmosphere(86250), a = rows[0]!, b = rows[1]!;
    expect(mid.pressurePa).toBeCloseTo(Math.sqrt(a.pressurePa * b.pressurePa), 8);
    expect(mid.densityKgM3).toBeCloseTo(Math.sqrt(a.densityKgM3 * b.densityKgM3), 12);
    for (const r of rows.filter((_, i) => i > 0 && i % 7 === 0)) expect(standardAtmosphere(r.geometricM).pressurePa / r.pressurePa).toBeCloseTo(1, 8);
  });
  it("refuses heights below 0 or above 100 km, and non-numbers", () => {
    for (const z of [-1, 100001, NaN, Infinity]) expect(() => standardAtmosphere(z)).toThrow(RangeError);
  });
  it("the air is almost gone at 100 km: 99.9999 % of it by weight is below, and the density there is about 4.6e-7 of sea level", () => {
    expect(massFractionBelow(100000)).toBeGreaterThan(0.9999996);
    expect(massFractionBelow(5500)).toBeCloseTo(0.5, 1);
    expect(standardAtmosphere(100000).densityKgM3 / SEA_LEVEL.densityKgM3).toBeCloseTo(4.575e-7, 9);
  });
  it("the profile for the graph: n evenly spaced points from 0 to 100 km with ratios to sea level", () => {
    const p = atmosphereProfile(101);
    expect(p).toHaveLength(101);
    expect(p[0]!.pressureRatio).toBe(1);
    expect(p[0]!.densityRatio).toBeCloseTo(1, 14);
    expect(p[100]!.heightM).toBe(100000);
    expect(p[50]!.heightM).toBe(50000);
  });
});

describe("the composition (Table 3)", () => {
  it("the fractions sum to 1 within 4e-6 and the mean molecular weight comes to M0 within 2e-4", () => {
    const sum = US76_COMPOSITION.reduce((s, g) => s + g.fraction, 0), mw = US76_COMPOSITION.reduce((s, g) => s + g.fraction * g.molecularWeight, 0);
    expect(Math.abs(sum - 1)).toBeLessThan(4e-6);
    expect(Math.abs(mw - M0)).toBeLessThan(2e-4);
    expect(US76_COMPOSITION.map((g) => g.formula)).toEqual(["N2", "O2", "Ar", "CO2", "Ne", "He", "Kr", "Xe", "CH4", "H2"]);
  });
});

describe("the toy's physics: scale height, escape and speeds", () => {
  const N2 = 28.0134, O2 = 31.9988, He = 4.0026, H2 = 2.01594;
  it("against the Standard's own sea-level row of Table II (printed p. 77): scale height 8,434.5 m, number density 2.5470e25 /m^3, particle speed 458.94 m/s, M = 28.964 kg/kmol", () => {
    // with the Standard's own constants (R* = 8314.32 J/(kmol K), k = 1.380622e-23 J/K as Table 2 prints them) the match is to 2e-5; with the 2019 SI constants the code uses, to 3e-5
    const Hp = (Rs * 288.15) / (M0 * US76.standardGravity);
    expect(Math.abs(Hp / 8434.5 - 1)).toBeLessThan(2e-5);
    expect(Math.abs(scaleHeightM(288.15, M0, US76.standardGravity) / 8434.5 - 1)).toBeLessThan(3e-5);
    expect(Math.abs(Math.sqrt((8 * Rs * 288.15) / (Math.PI * M0)) / 458.94 - 1)).toBeLessThan(2e-5);
    expect(Math.abs(meanMoleculeSpeedMs(288.15, M0) / 458.94 - 1)).toBeLessThan(5e-5);
    expect(Math.abs(US76.seaLevelPressurePa / (1.380622e-23 * 288.15) / 2.547e25 - 1)).toBeLessThan(1e-4);
    expect(Math.abs(US76.meanMolecularWeight - 28.964)).toBeLessThan(5e-4); // the table prints three decimals
  });
  it("a molecule's mass is its molar mass over Avogadro's number; k N_A is the gas constant 8.31446 J/(mol K)", () => {
    expect(moleculeMassKg(N2)).toBeCloseTo(28.0134e-3 / 6.02214076e23, 36);
    expect(moleculeMassKg(N2) / 4.6517e-26 - 1).toBeCloseTo(0, 4);
    expect(BOLTZMANN_J_PER_K * AVOGADRO_PER_MOL).toBeCloseTo(8.314462618, 8);
  });
  it("the scale height of air at 288.15 K and g0 is 8.43 km, and equals R* T / (M g) written the other way", () => {
    const H = scaleHeightM(288.15, M0, 9.80665);
    expect(H).toBeCloseTo((8.314462618 * 288.15) / (M0 / 1000 * 9.80665), 3);
    expect(H / 1000).toBeCloseTo(8.43, 2);
    expect(scaleHeightM(2 * 288.15, M0, 9.80665)).toBeCloseTo(2 * H, 6); // hotter: puffs out
    expect(scaleHeightM(288.15, M0, 0.5 * 9.80665)).toBeCloseTo(2 * H, 6); // weaker gravity: spreads out
  });
  it("the isothermal air with gravity falling as 1/r^2 matches a numerical integration of dP/dh = -rho g(h) at 250 K, N2, from the surface to 2,000 km", () => {
    const gm = EARTH.gm, R = EARTH_MEAN_RADIUS_M, T = 250;
    let lnp = 0;
    const n = 200000, top = 2_000_000, dh = top / n;
    for (let i = 0; i < n; i++) { const h = (i + 0.5) * dh; lnp -= ((moleculeMassKg(N2) * gm) / ((R + h) ** 2) / (BOLTZMANN_J_PER_K * T)) * dh; }
    expect(isothermalRatioVariableG(top, gm, R, T, N2) / Math.exp(lnp) - 1).toBeCloseTo(0, 8);
    expect(isothermalRatioVariableG(0, gm, R, T, N2)).toBe(1);
  });
  it("escape speed from the mean radius is NASA's 11.186 km/s; from the equatorial radius 11.18 km/s", () => {
    expect(escapeSpeedMs(EARTH.gm, EARTH_MEAN_RADIUS_M) / 1000).toBeCloseTo(11.186, 3);
    expect(escapeSpeedMs(EARTH.gm, EARTH.radiusM) / 1000).toBeCloseTo(11.18, 2);
    expect(escapeSpeedMs(EARTH.gm, 4 * EARTH.radiusM) / escapeSpeedMs(EARTH.gm, EARTH.radiusM)).toBeCloseTo(0.5, 12);
  });
  it("air molecules at 288.15 K move at about half a kilometre a second: N2 mean 467 m/s, rms 507 m/s, most probable 414 m/s; H2 and He are several times faster", () => {
    expect(meanMoleculeSpeedMs(288.15, N2)).toBeCloseTo(Math.sqrt((8 * 8.314462618 * 288.15) / (Math.PI * 0.0280134)), 3);
    expect(meanMoleculeSpeedMs(288.15, N2)).toBeCloseTo(466.7, 0);
    expect(rmsMoleculeSpeedMs(288.15, N2)).toBeCloseTo(506.5, 0);
    expect(mostProbableSpeedMs(288.15, N2)).toBeCloseTo(413.6, 0);
    expect(meanMoleculeSpeedMs(288.15, M0)).toBeCloseTo(458.9, 0);
    expect(rmsMoleculeSpeedMs(288.15, H2) / rmsMoleculeSpeedMs(288.15, N2)).toBeCloseTo(Math.sqrt(N2 / H2), 10);
    expect(rmsMoleculeSpeedMs(288.15, He)).toBeGreaterThan(1300);
    // the three speeds are in the Maxwell order and ratio: vp : mean : rms = 1 : 2/sqrt(pi) : sqrt(3/2)
    const vp = mostProbableSpeedMs(300, O2);
    expect(meanMoleculeSpeedMs(300, O2) / vp).toBeCloseTo(2 / Math.sqrt(Math.PI), 12);
    expect(rmsMoleculeSpeedMs(300, O2) / vp).toBeCloseTo(Math.sqrt(1.5), 12);
  });
  it("erfc: the two branches meet at 2; matches numerical integration of (2/sqrt(pi)) exp(-t^2) from x to infinity; erfc(0) = 1 and erfc(-x) = 2 - erfc(x)", () => {
    expect(erfc(0)).toBe(1);
    expect(Math.abs(erfc(1.9999999) / erfc(2.0000001) - 1)).toBeLessThan(1e-6);
    for (const x of [0.3, 1, 1.5, 2.5, 3.5, 5]) {
      const n = 200000, hi = x + 8, h = (hi - x) / n;
      let s = Math.exp(-x * x) + Math.exp(-hi * hi);
      for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * Math.exp(-((x + i * h) ** 2));
      const exact = ((2 / Math.sqrt(Math.PI)) * s * h) / 3;
      expect(Math.abs(erfc(x) / exact - 1), `${x}`).toBeLessThan(1e-9);
    }
    expect(erfc(-1)).toBeCloseTo(2 - erfc(1), 14);
    expect(erfc(6)).toBeGreaterThan(0);
    expect(erfc(6)).toBeLessThan(1e-15);
  });
  it("the Maxwell tail: the fraction faster than v matches numerical integration of the speed distribution, and falls to nothing for the speeds that matter", () => {
    const m = N2, T = 288.15, vp = mostProbableSpeedMs(T, m);
    for (const x of [0.5, 1, 2, 3, 4]) {
      const v0 = x * vp, n = 200000, hi = 12 * vp, h = (hi - v0) / n;
      const f = (v: number): number => (4 / (Math.sqrt(Math.PI) * vp ** 3)) * v * v * Math.exp(-((v / vp) ** 2));
      let s = f(v0) + f(hi);
      for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(v0 + i * h);
      expect(Math.abs(fractionFasterThan(v0, T, m) / ((s * h) / 3) - 1), `${x}`).toBeLessThan(1e-7);
    }
    expect(fractionFasterThan(0, T, m)).toBeCloseTo(1, 12);
    expect(fractionFasterThan(11186, T, N2)).toBeLessThan(1e-200);
    expect(fractionFasterThan(11186, T, N2)).toBeGreaterThan(0);
  });
  it("log10 of the tail agrees with the tail where the tail is a number, and gives the exponent where it is not: N2 above escape is 1 in 10^316.2, H2 1 in 10^21.9, He 1 in 10^44.3 at 288.15 K", () => {
    for (const v of [300, 800, 1500, 2500, 3300]) expect(log10FractionFasterThan(v, 288.15, N2)).toBeCloseTo(Math.log10(fractionFasterThan(v, 288.15, N2)), 9);
    const vEsc = escapeSpeedMs(EARTH.gm, EARTH_MEAN_RADIUS_M);
    expect(log10FractionFasterThan(vEsc, 288.15, H2)).toBeCloseTo(Math.log10(fractionFasterThan(vEsc, 288.15, H2)), 8);
    expect(log10FractionFasterThan(vEsc, 288.15, He)).toBeCloseTo(Math.log10(fractionFasterThan(vEsc, 288.15, He)), 8);
    expect(log10FractionFasterThan(vEsc, 288.15, N2)).toBeCloseTo(-316.2, 1);
    expect(log10FractionFasterThan(vEsc, 288.15, H2)).toBeCloseTo(-21.9, 1);
    expect(log10FractionFasterThan(vEsc, 288.15, He)).toBeCloseTo(-44.3, 1);
    // for a large x the exponent is -x^2 / ln 10 plus a slowly varying log: a second route
    const xN2 = vEsc / mostProbableSpeedMs(288.15, N2);
    expect(log10FractionFasterThan(vEsc, 288.15, N2)).toBeCloseTo((-xN2 * xN2 + Math.log((2 * xN2) / Math.sqrt(Math.PI))) / Math.LN10, 1);
    expect(gasLeak(EARTH.gm, EARTH_MEAN_RADIUS_M, 288.15, "N2", N2).log10FractionAboveEscape).toBeCloseTo(-316.2, 1);
  });
  it("the Jeans parameter: ~730 for N2 at 288 K on the Earth; much smaller for H2 and He; it falls as the planet's gravity weakens or the air heats up", () => {
    const lam = jeansLambda(EARTH.gm, EARTH_MEAN_RADIUS_M, 288.15, N2);
    expect(lam).toBeCloseTo(731, -1);
    expect(jeansLambda(EARTH.gm, EARTH_MEAN_RADIUS_M, 288.15, H2)).toBeCloseTo(lam * (H2 / N2), 8);
    expect(jeansLambda(planetFrom(0.1, 1).gm, EARTH_MEAN_RADIUS_M, 288.15, N2)).toBeCloseTo(lam / 10, 8);
    expect(jeansLambda(EARTH.gm, EARTH_MEAN_RADIUS_M, 2 * 288.15, N2)).toBeCloseTo(lam / 2, 8);
  });
  it("gasLeak: on the Earth N2 is 22.1 times too slow to escape (rms), H2 5.9 times, He 8.35 times; on a planet with a hundredth of the mass the same air is 2.2 times too slow", () => {
    const n2 = gasLeak(EARTH.gm, EARTH_MEAN_RADIUS_M, 288.15, "N2", N2), h2 = gasLeak(EARTH.gm, EARTH_MEAN_RADIUS_M, 288.15, "H2", H2), he = gasLeak(EARTH.gm, EARTH_MEAN_RADIUS_M, 288.15, "He", He);
    expect(n2.escapeOverRms).toBeCloseTo(22.08, 1);
    expect(h2.escapeOverRms).toBeCloseTo(5.9, 1);
    expect(he.escapeOverRms).toBeCloseTo(8.35, 1);
    expect(n2.escapeSpeedMs).toBeCloseTo(11186, -1);
    expect(n2.fractionAboveEscape).toBeLessThan(he.fractionAboveEscape);
    expect(he.fractionAboveEscape).toBeLessThan(h2.fractionAboveEscape);
    const small = gasLeak(planetFrom(0.01, 1).gm, EARTH_MEAN_RADIUS_M, 288.15, "N2", N2);
    expect(small.escapeOverRms).toBeCloseTo(2.21, 2);
    expect(small.scaleHeightM / n2.scaleHeightM).toBeCloseTo(100, 6); // a hundredth of the gravity: a hundred times the scale height (surface gravity from GM / R^2)
    expect(surfaceGravity(planetFrom(0.01, 1)) / surfaceGravity(EARTH)).toBeCloseTo(0.01, 12);
  });
});
