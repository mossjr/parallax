// Demo 10, "Relative to...": the angle rows of the panel (ARCHITECTURE 6.14.4). One row per toggle; the core's `angles()` gives each value and its two directions, so this file holds only names, colours, the frames where
// each reads best, and the flat model's rows (each reads "This model doesn't say" unless a source states it).
import type { AngleId, RelativeFrame } from "../../core/relative";
import type { ArcColour } from "./arcs";

export type ArcId = Exclude<AngleId, "moon-orbit-equator-true"> | "orbit-shape";
export interface ArcRow {
  id: ArcId;
  /** The short name on the row and on the chip. */
  name: string;
  colour: ArcColour;
  /** The core arcs this row draws (the second, if any, is the \"from the Moon's position now\" one, which is read out, not drawn). */
  core?: AngleId;
  /** Frames where it can be seen at all; elsewhere the row says "Not drawn in this view". */
  frames: readonly RelativeFrame[];
  /** The globe model's one-line meaning (the core carries the long sentence). */
  needsPlace?: boolean;
  /** Draw dashed. */
  dashed?: boolean;
}
export const ARC_ROWS: readonly ArcRow[] = Object.freeze([
  { id: "earth-axial-tilt", name: "Earth\u2019s axial tilt", colour: "ivory", core: "earth-axial-tilt", frames: ["sun", "stars", "earth", "moon"] },
  { id: "ecliptic-equator", name: "Ecliptic to sky\u2019s equator", colour: "gold", core: "ecliptic-equator", frames: ["stars", "earth"] },
  { id: "moon-orbit-ecliptic", name: "Moon\u2019s orbit to ecliptic", colour: "silver", core: "moon-orbit-ecliptic", frames: ["sun", "stars", "earth", "moon"], dashed: true },
  { id: "sun-node", name: "Sun to the nearest node", colour: "gold", core: "sun-node", frames: ["sun", "stars", "earth", "moon"] },
  { id: "moon-orbit-equator", name: "Moon\u2019s orbit to equator", colour: "silver", core: "moon-orbit-equator", frames: ["sun", "stars", "earth", "moon"], dashed: true },
  { id: "moon-axis", name: "Moon\u2019s axis to ecliptic", colour: "silver", core: "moon-axis", frames: ["moon", "sun", "stars"] },
  { id: "orbit-shape", name: "Orbit shape (eccentricity)", colour: "ivory", frames: ["sun"] },
  { id: "sun-declination", name: "Sun\u2019s declination now", colour: "gold", core: "sun-declination", frames: ["earth", "stars", "you"] },
  { id: "noon-sun-height", name: "Noon Sun height here", colour: "gold", core: "noon-sun-height", frames: ["you", "earth"], needsPlace: true },
]);
