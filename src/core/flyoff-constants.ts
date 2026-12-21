// Demo 9: the physical constants the module uses, each with its source (docs/FLYOFF-DATA.md section 5, claims in flyoff-sources.ts). No imports, so every other flyoff file can use it.

/** Boltzmann constant, J/K: exactly 1.380649e-23 (2019 SI; NIST CODATA, "(exact)"). */
export const BOLTZMANN_J_PER_K = 1.380649e-23;
/** Avogadro constant, 1/mol: exactly 6.02214076e23 (2019 SI; NIST CODATA, "(exact)"). */
export const AVOGADRO_PER_MOL = 6.02214076e23;
/** One sidereal day, s: 86,164.0905 (the figure the star demos use, claim globe.sidereal). */
export const SIDEREAL_DAY_S = 86164.0905;
/** The Earth's spin, rad/s: 2 pi over the sidereal day, 7.29212e-5. */
export const OMEGA_FROM_SIDEREAL_DAY = (2 * Math.PI) / SIDEREAL_DAY_S;
