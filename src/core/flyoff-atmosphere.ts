// Demo 9, "Why don't we fly off?": the air (ARCHITECTURE 6.13, docs/FLYOFF-DATA.md section 3). Pure; no three, no DOM.
//
// The U.S. Standard Atmosphere 1976 (NOAA/NASA/USAF, NASA TM-X-74335) is used as the document gives it:
//   0 to 86 km (geometric): the hydrostatic layers, computed here from the document's own Tables 2, 3 and 4 (the constants, the composition, the layer bases and gradients).
//   86 to 100 km: the document's tabulated values (its Table I, geometric altitude, every 0.5 km), copied below, because above 86 km the Standard is no longer hydrostatic
//   (diffusion and vertical transport of each gas, its eq. 6): there is no layer formula to compute them from. Between rows we interpolate log-linearly.
// Every number in this file is either one of the document's printed values or arithmetic on them; tests/flyoff-atmosphere.test.ts checks the computed layers against the table's
// own rows at 11 and 86 km and the document's relation rho = P M0 / (R* T_M) on every row.
import { AVOGADRO_PER_MOL, BOLTZMANN_J_PER_K } from "./flyoff-constants";

/** Table 2 of the Standard: adopted constants (category I and II). */
export const US76 = Object.freeze({
  /** Sea-level pressure P0, Pa (1.013250e5 N/m^2). */
  seaLevelPressurePa: 101325,
  /** Sea-level temperature T0, K. */
  seaLevelTemperatureK: 288.15,
  /** Sea-level standard gravity g0, m/s^2 (also the geopotential g0'). */
  standardGravity: 9.80665,
  /** Effective Earth radius r0 used to turn geometric into geopotential height, m (6.356766e3 km). */
  geopotentialRadiusM: 6356766,
  /** Universal gas constant R*, J/(kmol K) (8.31432e3). */
  gasConstantJPerKmolK: 8314.32,
  /** Mean molecular weight of sea-level dry air M0, kg/kmol: 28.9644, the value that reproduces the document's own Table I rows (rho = P M0 / (R* T_M), to 4 in 10,000); the Table 3 composition sums to 28.9643 (tests). */
  meanMolecularWeight: 28.9644,
  /** The top of the hydrostatic part: 86 km geometric = 84.852 km geopotential. */
  hydrostaticTopGeometricM: 86000,
  /** The top of what this module serves. */
  topGeometricM: 100000,
});

/** Table 4: the base geopotential heights H_b (km'), the temperature gradients L_b (K per km') and the sea-level value T0 define the 0 to 84.852 km' profile. */
export const US76_LAYERS: readonly { baseKm: number; gradientKPerKm: number }[] = Object.freeze([
  { baseKm: 0, gradientKPerKm: -6.5 },
  { baseKm: 11, gradientKPerKm: 0 },
  { baseKm: 20, gradientKPerKm: 1 },
  { baseKm: 32, gradientKPerKm: 2.8 },
  { baseKm: 47, gradientKPerKm: 0 },
  { baseKm: 51, gradientKPerKm: -2.8 },
  { baseKm: 71, gradientKPerKm: -2 },
]);
/** Table 4's last base: 84.8520 km' (86 km geometric). */
export const US76_TOP_GEOPOTENTIAL_KM = 84.852;

/** Table 3: molecular weights M_i (kg/kmol) and fractional volumes F_i of sea-level dry air. */
export const US76_COMPOSITION: readonly { gas: string; formula: string; molecularWeight: number; fraction: number }[] = Object.freeze([
  { gas: "nitrogen", formula: "N2", molecularWeight: 28.0134, fraction: 0.78084 },
  { gas: "oxygen", formula: "O2", molecularWeight: 31.9988, fraction: 0.209476 },
  { gas: "argon", formula: "Ar", molecularWeight: 39.948, fraction: 0.00934 },
  { gas: "carbon dioxide", formula: "CO2", molecularWeight: 44.00995, fraction: 0.000314 },
  { gas: "neon", formula: "Ne", molecularWeight: 20.183, fraction: 0.00001818 },
  { gas: "helium", formula: "He", molecularWeight: 4.0026, fraction: 0.00000524 },
  { gas: "krypton", formula: "Kr", molecularWeight: 83.8, fraction: 0.00000114 },
  { gas: "xenon", formula: "Xe", molecularWeight: 131.3, fraction: 0.000000087 },
  { gas: "methane", formula: "CH4", molecularWeight: 16.04303, fraction: 0.000002 },
  { gas: "hydrogen", formula: "H2", molecularWeight: 2.01594, fraction: 0.0000005 },
]);

/**
 * The document's Table I (Geometric Altitude, Metric Units), 86.0 to 100.0 km in 0.5 km steps: molecular-scale temperature T_M (K), pressure P (millibar, as printed) and density (kg/m^3).
 * Read from the scanned pages by eye; every row satisfies the Standard's own relation rho = P M0 / (R* T_M) to 4 in 10,000 (tests), which is what rules out a misread digit.
 * One density digit was unclear in the scan (93.5 km: 1.820 or 1.826 e-6); the value used is the one the relation gives, 1.828e-6.
 */
const TABLE_I_86_TO_100: readonly (readonly [number, number, number])[] = Object.freeze([
  [186.95, 3.7338e-3, 6.958e-6], [186.96, 3.4163e-3, 6.366e-6], [186.98, 3.1259e-3, 5.824e-6], [187.03, 2.8602e-3, 5.328e-6], [187.03, 2.6173e-3, 4.875e-6],
  [187.06, 2.3951e-3, 4.46e-6], [187.11, 2.1919e-3, 4.081e-6], [187.16, 2.006e-3, 3.734e-6], [187.21, 1.8359e-3, 3.416e-6], [187.28, 1.6804e-3, 3.126e-6],
  [187.36, 1.5381e-3, 2.86e-6], [187.47, 1.4078e-3, 2.616e-6], [187.64, 1.2887e-3, 2.393e-6], [187.87, 1.1798e-3, 2.188e-6], [188.16, 1.0801e-3, 2.0e-6],
  [188.51, 9.8896e-4, 1.828e-6], [188.92, 9.056e-4, 1.67e-6], [189.39, 8.2937e-4, 1.526e-6], [189.92, 7.5966e-4, 1.393e-6], [190.52, 6.9592e-4, 1.273e-6],
  [191.17, 6.3765e-4, 1.162e-6], [191.9, 5.8439e-4, 1.061e-6], [192.69, 5.3571e-4, 9.685e-7], [193.55, 4.9122e-4, 8.842e-7], [194.48, 4.5057e-4, 8.071e-7],
  [195.49, 4.1342e-4, 7.367e-7], [196.58, 3.7948e-4, 6.725e-7], [197.74, 3.4846e-4, 6.139e-7], [198.99, 3.2011e-4, 5.604e-7],
]);
export const US76_TABLE_I_STEP_M = 500;
export const US76_TABLE_I_ROWS = TABLE_I_86_TO_100.map(([tM, pMb, rho], i) => ({ geometricM: 86000 + US76_TABLE_I_STEP_M * i, molecularScaleTemperatureK: tM, pressurePa: pMb * 100, densityKgM3: rho }));

export interface AirState {
  /** Geometric height, m. */
  heightM: number;
  pressurePa: number;
  densityKgM3: number;
  /** The molecular-scale temperature T_M, K (equal to the kinetic temperature up to about 80 km; 0.04 % above the kinetic one at 86 km, where the mean molecular weight starts to fall). */
  molecularScaleTemperatureK: number;
  /** "layers": computed from the hydrostatic layers (0 to 86 km). "table": interpolated between the document's tabulated rows (86 to 100 km). */
  source: "layers" | "table";
}

/** Geopotential height H (km') from geometric height Z (km): H = r0 Z / (r0 + Z). */
export const geopotentialKm = (geometricKm: number): number => (US76.geopotentialRadiusM / 1000 * geometricKm) / (US76.geopotentialRadiusM / 1000 + geometricKm);

interface Base { hKm: number; tK: number; pPa: number }
const BASES: Base[] = (() => {
  const g0 = US76.standardGravity, M0 = US76.meanMolecularWeight, Rs = US76.gasConstantJPerKmolK;
  const out: Base[] = [{ hKm: 0, tK: US76.seaLevelTemperatureK, pPa: US76.seaLevelPressurePa }];
  for (let b = 0; b < US76_LAYERS.length; b++) {
    const lay = US76_LAYERS[b]!, prev = out[b]!;
    const topKm = b + 1 < US76_LAYERS.length ? US76_LAYERS[b + 1]!.baseKm : US76_TOP_GEOPOTENTIAL_KM;
    const dKm = topKm - lay.baseKm, tTop = prev.tK + lay.gradientKPerKm * dKm;
    const pTop = lay.gradientKPerKm === 0
      ? prev.pPa * Math.exp((-g0 * M0 * dKm * 1000) / (Rs * prev.tK))
      : prev.pPa * Math.pow(prev.tK / tTop, (g0 * M0) / (Rs * (lay.gradientKPerKm / 1000)));
    out.push({ hKm: topKm, tK: tTop, pPa: pTop });
  }
  return out;
})();

/** The temperature and pressure at the base of each hydrostatic layer (and the top), computed from Tables 2 to 4. */
export const US76_BASES: readonly Base[] = Object.freeze(BASES);

function layersState(zM: number): AirState {
  const g0 = US76.standardGravity, M0 = US76.meanMolecularWeight, Rs = US76.gasConstantJPerKmolK;
  const hKm = Math.min(US76_TOP_GEOPOTENTIAL_KM, geopotentialKm(zM / 1000));
  let b = 0;
  while (b + 1 < US76_LAYERS.length && hKm >= US76_LAYERS[b + 1]!.baseKm) b++;
  const base = BASES[b]!, L = US76_LAYERS[b]!.gradientKPerKm, dKm = hKm - base.hKm;
  const tK = base.tK + L * dKm;
  const pPa = L === 0 ? base.pPa * Math.exp((-g0 * M0 * dKm * 1000) / (Rs * base.tK)) : base.pPa * Math.pow(base.tK / tK, (g0 * M0) / (Rs * (L / 1000)));
  return { heightM: zM, pressurePa: pPa, densityKgM3: (pPa * M0) / (Rs * tK), molecularScaleTemperatureK: tK, source: "layers" };
}

function tableState(zM: number): AirState {
  const rows = US76_TABLE_I_ROWS;
  const f = Math.min(rows.length - 1 - 1e-9, Math.max(0, (zM - 86000) / US76_TABLE_I_STEP_M));
  const i = Math.floor(f), t = f - i, a = rows[i]!, b = rows[i + 1]!;
  const lerp = (x: number, y: number): number => x + (y - x) * t;
  const llerp = (x: number, y: number): number => Math.exp(Math.log(x) + (Math.log(y) - Math.log(x)) * t);
  return { heightM: zM, pressurePa: llerp(a.pressurePa, b.pressurePa), densityKgM3: llerp(a.densityKgM3, b.densityKgM3), molecularScaleTemperatureK: lerp(a.molecularScaleTemperatureK, b.molecularScaleTemperatureK), source: "table" };
}

/** The Standard Atmosphere at a geometric height from 0 to 100 km. Throws outside that range. */
export function standardAtmosphere(heightM: number): AirState {
  if (!Number.isFinite(heightM) || heightM < 0 || heightM > US76.topGeometricM) throw new RangeError(`standardAtmosphere serves 0 to 100 km, got ${heightM} m`);
  return heightM <= US76.hydrostaticTopGeometricM ? layersState(heightM) : tableState(heightM);
}

/** Sea-level values: 101,325 Pa and 1.2250 kg/m^3. */
export const SEA_LEVEL = Object.freeze({ pressurePa: standardAtmosphere(0).pressurePa, densityKgM3: standardAtmosphere(0).densityKgM3 });

/** The height at which the pressure has fallen to a fraction of its sea-level value (bisection on the Standard, 0 to 100 km). Null if it is not reached below 100 km. */
export function heightAtPressureFraction(fraction: number): number | null {
  if (!(fraction > 0 && fraction <= 1)) return null;
  const target = SEA_LEVEL.pressurePa * fraction;
  if (standardAtmosphere(US76.topGeometricM).pressurePa > target) return null;
  let lo = 0, hi: number = US76.topGeometricM;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (standardAtmosphere(mid).pressurePa > target) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/** How high you go for the pressure to halve, m. About 5.5 km. */
export const pressureHalvingHeightM = (): number => heightAtPressureFraction(0.5)!;

/** The share of the atmosphere's mass that lies below a height, from the hydrostatic pressure: 1 - P(h)/P(0) (weight of the air above is P(h)/g, g nearly constant). */
export const massFractionBelow = (heightM: number): number => 1 - standardAtmosphere(heightM).pressurePa / SEA_LEVEL.pressurePa;

/** n evenly spaced profile points from 0 to 100 km (for the graph and the shaded strip): ratios to sea level and the absolute values. */
export function atmosphereProfile(n: number): { heightM: number; pressurePa: number; densityKgM3: number; pressureRatio: number; densityRatio: number }[] {
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = standardAtmosphere((US76.topGeometricM * i) / (n - 1));
    out.push({ heightM: s.heightM, pressurePa: s.pressurePa, densityKgM3: s.densityKgM3, pressureRatio: s.pressurePa / SEA_LEVEL.pressurePa, densityRatio: s.densityKgM3 / SEA_LEVEL.densityKgM3 });
  }
  return out;
}

/* ------------------------------------------------------------------ the toy: scale height, escape and molecule speeds (sliders for gravity and temperature) */

/** Mass of one molecule (kg) from a molar mass in grams per mole (kg/kmol is the same number). */
export const moleculeMassKg = (molarMassGPerMol: number): number => molarMassGPerMol / 1000 / AVOGADRO_PER_MOL;

/** The pressure scale height H = k T / (m g), m: the height over which the pressure of an isothermal gas falls by a factor e, at gravity g. */
export const scaleHeightM = (temperatureK: number, molarMassGPerMol: number, gravityMs2: number): number => (BOLTZMANN_J_PER_K * temperatureK) / (moleculeMassKg(molarMassGPerMol) * gravityMs2);

/** Pressure (or density) of an isothermal gas at height h as a fraction of its value at the surface, with gravity falling as 1/r^2: exp(-lambda (1 - R/(R+h))), lambda = GM m / (R k T). */
export const isothermalRatioVariableG = (heightM: number, gm: number, radiusM: number, temperatureK: number, molarMassGPerMol: number): number =>
  Math.exp(-jeansLambda(gm, radiusM, temperatureK, molarMassGPerMol) * (1 - radiusM / (radiusM + heightM)));

/** Jeans parameter lambda = GM m / (r k T): the escape energy of a molecule over its thermal energy at that radius. Large: it stays. Near 1 to a few: the gas escapes freely. */
export const jeansLambda = (gm: number, radiusM: number, temperatureK: number, molarMassGPerMol: number): number => (gm * moleculeMassKg(molarMassGPerMol)) / (radiusM * BOLTZMANN_J_PER_K * temperatureK);

/** Escape speed from radius r: sqrt(2 GM / r), m/s. */
export const escapeSpeedMs = (gm: number, radiusM: number): number => Math.sqrt((2 * gm) / radiusM);

/** Mean speed of the Maxwell distribution, sqrt(8 k T / (pi m)), m/s (the "particle speed" of the Standard's Table II). */
export const meanMoleculeSpeedMs = (temperatureK: number, molarMassGPerMol: number): number => Math.sqrt((8 * BOLTZMANN_J_PER_K * temperatureK) / (Math.PI * moleculeMassKg(molarMassGPerMol)));
/** Root-mean-square speed, sqrt(3 k T / m), m/s. */
export const rmsMoleculeSpeedMs = (temperatureK: number, molarMassGPerMol: number): number => Math.sqrt((3 * BOLTZMANN_J_PER_K * temperatureK) / moleculeMassKg(molarMassGPerMol));
/** Most probable speed, sqrt(2 k T / m), m/s. */
export const mostProbableSpeedMs = (temperatureK: number, molarMassGPerMol: number): number => Math.sqrt((2 * BOLTZMANN_J_PER_K * temperatureK) / moleculeMassKg(molarMassGPerMol));

/** erfc(x) for x >= 0 to near double precision: the Taylor series of erf below 2, the Lentz continued fraction above (accurate in the far tail, where 1 - erf would be lost to rounding). */
export function erfc(x: number): number {
  if (x < 0) return 2 - erfc(-x);
  if (x < 2) {
    let term = x, sum = x;
    for (let n = 1; n < 80; n++) {
      term *= (-x * x) / n;
      const add = term / (2 * n + 1);
      sum += add;
      if (Math.abs(add) < 1e-18 * Math.abs(sum)) break;
    }
    return 1 - (2 / Math.sqrt(Math.PI)) * sum;
  }
  // erfc(x) = exp(-x^2) / (x sqrt(pi)) * 1 / (1 + (1/(2x^2)) / (1 + (2/(2x^2)) / (1 + (3/(2x^2)) / ...)))  by the continued fraction in K = 1/(2x^2)
  const t = 1 / (2 * x * x);
  let f = 1;
  for (let k = 60; k >= 1; k--) f = 1 + (k * t) / f;
  return Math.exp(-x * x) / (x * Math.sqrt(Math.PI)) / f;
}

/** The fraction of molecules of a gas whose speed exceeds v (the Maxwell tail): erfc(x) + 2 x exp(-x^2) / sqrt(pi), x = v / sqrt(2 k T / m). */
export function fractionFasterThan(speedMs: number, temperatureK: number, molarMassGPerMol: number): number {
  const x = speedMs / mostProbableSpeedMs(temperatureK, molarMassGPerMol);
  return erfc(x) + (2 * x * Math.exp(-x * x)) / Math.sqrt(Math.PI);
}

/**
 * log10 of that fraction, for tails that fall below the smallest number a computer holds (nitrogen above escape speed is about 10^-317): the same expression with the exponential taken out.
 * "1 in 10^N" is what the page can print. Exact to the same precision as fractionFasterThan wherever that is not zero.
 */
export function log10FractionFasterThan(speedMs: number, temperatureK: number, molarMassGPerMol: number): number {
  const x = speedMs / mostProbableSpeedMs(temperatureK, molarMassGPerMol);
  if (x < 2) return Math.log10(fractionFasterThan(speedMs, temperatureK, molarMassGPerMol));
  const t = 1 / (2 * x * x);
  let f = 1;
  for (let k = 60; k >= 1; k--) f = 1 + (k * t) / f;
  const bracket = 1 / (x * Math.sqrt(Math.PI) * f) + (2 * x) / Math.sqrt(Math.PI); // erfc(x) exp(x^2) + 2 x / sqrt(pi)
  return (-x * x + Math.log(bracket)) / Math.LN10;
}

export interface GasLeak {
  gas: string;
  molarMassGPerMol: number;
  scaleHeightM: number;
  meanSpeedMs: number;
  rmsSpeedMs: number;
  escapeSpeedMs: number;
  /** Escape speed over the rms speed: the "how many times too fast to stay" figure. */
  escapeOverRms: number;
  jeansLambda: number;
  /** The Maxwell fraction of the molecules already faster than the escape speed. Not a loss rate: a loss needs the molecule also to be going outward and above the layer where collisions stop. */
  fractionAboveEscape: number;
  /** log10 of it: the page prints "1 in 10^N". */
  log10FractionAboveEscape: number;
}
/** What the gravity and temperature sliders show for one gas on one planet: speeds against the escape speed. */
export function gasLeak(gm: number, radiusM: number, temperatureK: number, gas: string, molarMassGPerMol: number): GasLeak {
  const vEsc = escapeSpeedMs(gm, radiusM), rms = rmsMoleculeSpeedMs(temperatureK, molarMassGPerMol);
  return {
    gas, molarMassGPerMol, scaleHeightM: scaleHeightM(temperatureK, molarMassGPerMol, gm / (radiusM * radiusM)), meanSpeedMs: meanMoleculeSpeedMs(temperatureK, molarMassGPerMol), rmsSpeedMs: rms,
    escapeSpeedMs: vEsc, escapeOverRms: vEsc / rms, jeansLambda: jeansLambda(gm, radiusM, temperatureK, molarMassGPerMol), fractionAboveEscape: fractionFasterThan(vEsc, temperatureK, molarMassGPerMol), log10FractionAboveEscape: log10FractionFasterThan(vEsc, temperatureK, molarMassGPerMol),
  };
}

/** Samples of the Standard for the graph, every `stepM` from 0 to 100 km inclusive (default 100 m: 1,001 samples): the graph never recomputes physics. */
export function standardAtmosphereTable(stepM = 100): { heightM: Float64Array; pressurePa: Float64Array; densityKgM3: Float64Array; temperatureK: Float64Array } {
  const n = Math.round(100000 / stepM) + 1;
  const heightM = new Float64Array(n), pressurePa = new Float64Array(n), densityKgM3 = new Float64Array(n), temperatureK = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const z = Math.min(100000, i * stepM), s = standardAtmosphere(z);
    heightM[i] = z; pressurePa[i] = s.pressurePa; densityKgM3[i] = s.densityKgM3; temperatureK[i] = s.molecularScaleTemperatureK;
  }
  return { heightM, pressurePa, densityKgM3, temperatureK };
}
/** Geopotential metres from geometric metres (what the Standard's layer tables are written in): H = r0 z / (r0 + z). The halving heights 5,477 m, 10,278 m, 14,681 m and 19,077 m are in these. */
export const geopotentialM = (geometricM: number): number => geopotentialKm(geometricM / 1000) * 1000;
