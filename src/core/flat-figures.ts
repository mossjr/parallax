// The flat-model figures we use, each as the number of miles a source states, so the defaults, the Methods & sources page and the tests all read one place.
// Where each figure comes from is in sources.ts (claim ids in the comments). Retrieved 2026-12-17. Nothing here is from memory.
import { KM_PER_MILE } from "./units";

/** FES wiki "Sun" and "Moon" pages: "It has a diameter of 32 miles" (both pages say it, in those words). claim: flat.sun.diameter, flat.moon.diameter */
export const FES_DIAMETER_MILES = 32;
/** FES wiki "Distance to the Sun": "Under a straight-line model, the Sun can be estimated to be about 3000 miles above the surface of the Earth." claim: flat.height.straight */
export const FES_HEIGHT_STRAIGHT_LINE_MILES = 3000;
/** The same page: "Under the celestial model of Electromagnetic Acceleration where light curves, the Sun and celestial bodies can be estimated to be about 6000 miles". claim: flat.height.ea */
export const FES_HEIGHT_EA_MILES = 6000;
/** Rowbotham, Earth Not a Globe (1881), Chapter V, p. 104: the vertical distance of the sun "is only 700 statute miles" (from his worked example). claim: flat.height.rowbotham1881 */
export const ROWBOTHAM_1881_SUN_HEIGHT_MILES = 700;
/** Same page: "all the visible luminaries in the firmament are contained within a vertical distance of 1000 statute miles". claim: flat.height.rowbotham1881.all */
export const ROWBOTHAM_1881_ALL_LUMINARIES_MILES = 1000;
/** Rowbotham, Zetetic Astronomy (1865), Section 3: "the actual distance of the Sun from the Earth is less than 4,000 miles". claim: flat.height.rowbotham1865 */
export const ROWBOTHAM_1865_SUN_UNDER_MILES = 4000;

/**
 * The defaults: the diameter the FES wiki states, and the height of its straight-line estimate (our flat model draws straight sight lines, so that is the one that fits).
 * The Sun and Moon pages say only "several thousand miles" for the height, so for the Moon this is the same figure the wiki's Distance page gives for
 * "the Sun and celestial bodies". Both are adjustable in the demo, over the range below.
 */
export const FLAT_BODY_DIAMETER_KM = FES_DIAMETER_MILES * KM_PER_MILE; // 51.499008
export const FLAT_BODY_HEIGHT_KM = FES_HEIGHT_STRAIGHT_LINE_MILES * KM_PER_MILE; // 4828.032

/** Slider range for the Sun and Moon height: covers every published height above (700 mi = 1,127 km up to 6,000 mi = 9,656 km). A design choice, not a cited figure. */
export const FLAT_BODY_HEIGHT_RANGE_KM = Object.freeze({ min: 1000, max: 10_000, step: 100 });
/** Slider range for the diameter: 10 to 200 km (the cited 32 miles is 51.5 km). A design choice, not a cited figure. */
export const FLAT_BODY_DIAMETER_RANGE_KM = Object.freeze({ min: 10, max: 200, step: 1 });
