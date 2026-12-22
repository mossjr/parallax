// The analemma in Sunrise & sunset: the sources and claims behind the figure (src/core/analemma.ts). Every quote is under 25 words and was found in the page text on the date shown; scripts/check-sources.ts re-opens the page.
// The Sun's position and the equation of time are Meeus's low-precision series already in astro.ts (claim globe.sunpos); the numbers the figure is checked against are the published extremes and zeros of the equation of time and the obliquity.
// Only types are imported from sources.ts (erased at build time), so there is no import cycle.
import type { Claim, Source } from "./sources";

const R = "2026-12-21";

/** The id of the Methods-page entry that carries one claim's quote: analemma.eot.fast is an-eot-fast. */
export const anEntryId = (claimId: string): string => `an-${claimId.replace(/\./g, "-").replace(/^analemma-/, "")}`;

export const ANALEMMA_SOURCES: readonly Source[] = Object.freeze([
  { id: "an-wiki-eot", side: "globe", kind: "web-page", title: "Equation of time", author: "Wikipedia contributors (CC BY-SA 4.0)", year: "revision 1390644842", url: "https://en.wikipedia.org/wiki/Equation_of_time", retrieved: R, read: "page", note: "A secondary source. Its prose and its table differ at the extremes (16 min 33 s and 14 min 6 s against 16 min 25 s and 14 min 15 s at epoch 2000); the Methods page lists both and says which value the demo uses." },
]);

const q = (id: string, side: Claim["side"], text: string, sourceIds: string[], quote: string | undefined, locator: string, more: Partial<Claim> = {}): Claim => ({ id, side, demos: ["sunset"], text, sourceIds, ...(quote ? { quote } : {}), locator, ...more });

export const ANALEMMA_CLAIMS: readonly Claim[] = Object.freeze([
  q("analemma.method", "globe", "The Sun's apparent position and the equation of time (apparent minus mean solar time, E = L0 - 0.0057183 - ra + dpsi cos eps) are Meeus's series for the Sun (chapter 25) and the equation of time (chapter 28), to about 0.01 degree; the figure evaluates them on each day at one fixed-offset clock time.", ["meeus"], undefined, "chapters 25 and 28, formula 28.1", { scriptCheck: false }),
  q("analemma.eot.fast", "data", "The sundial can run ahead of the clock by as much as about 16.5 minutes, around 3 November.", ["an-wiki-eot"], "can be ahead (fast) by as much as 16 min 33 s (around 3 November)", "opening section", { value: 16.55, unit: "min" }),
  q("analemma.eot.slow", "data", "The sundial can run behind the clock by as much as about 14 minutes, around 11 February.", ["an-wiki-eot"], "or behind (slow) by as much as 14 min 6 s (around 11 February)", "opening section", { value: -14.1, unit: "min" }),
  q("analemma.eot.table.max", "data", "The same page's table, for the year 2000, puts the November maximum at +16 min 25 s on 3 November.", ["an-wiki-eot"], "maximum +16 min 25 s 3 November", "table of extreme values, epoch 2000", { value: 16.42, unit: "min" }),
  q("analemma.eot.table.min", "data", "The same page's table, for the year 2000, puts the February minimum at -14 min 15 s on 11 February.", ["an-wiki-eot"], "minimum −14 min 15 s 11 February", "table of extreme values, epoch 2000", { value: -14.25, unit: "min" }),
  q("analemma.eot.zeros", "data", "The equation of time is zero near 15 April, 13 June, 1 September and 25 December.", ["an-wiki-eot"], "The equation of time has zeros near 15 April, 13 June, 1 September, and 25 December.", "opening section"),
  q("analemma.check", "globe", "Our Sun agrees with JPL Horizons (ephemeris DE441) on 8 dates at two places to 0.005 degrees in height, 0.04 degrees in direction and 2 seconds in the equation of time (derived from Horizons' own right ascension and local apparent sidereal time).", ["jpl-horizons"], undefined, "tests/analemma-horizons.test.ts, fixture tests/fixtures/analemma-horizons.json", { scriptCheck: false }),
  q("analemma.obliquity", "globe", "The Earth's axis is tilted 23.44 degrees to its orbit, so the Sun's declination runs from +23.44 degrees (June solstice) to -23.44 degrees (December solstice).", ["nasa-earth"], "Obliquity to orbit (deg) 23.44", "Bulk parameters", { value: 23.44, unit: "deg" }),
]);
