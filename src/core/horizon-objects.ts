// Demo 5, "Over the horizon": the objects a person can stand on the water at a distance, each with a cited height above the water. Heights only: widths and shapes are the renderer's choice.
// Every height is a CLAIM in horizon-sources.ts (a source, a short quote, the date it was read); horizon.objects.test.ts checks the two lists agree.
// Skipped, because no figure could be found that two sources agree on: an oil platform. Hibernia's published pages give 50 m of topsides out of the water on one page and a 224 m total height
// (80 m of it under water, so 144 m above) on another; the Statfjord A and Snorre B documents give decks 18 to 25 m up, not a top. Add one when a cited height exists.
import { HORIZON_CLAIMS } from "./horizon-sources";

export type MeasuredFrom = "water" | "feet" | "base";
export interface HorizonObject {
  id: string;
  /** For the picker: short and plain. */
  label: string;
  /** Height above the water (or its stated base), metres. */
  heightM: number;
  /** What the height is measured from: the water (waterline or mean sea level), the person's feet, or the object's own base (towers on land: the base's height above the water is not included). */
  measuredFrom: MeasuredFrom;
  /** What is at the top of that height ("mast top", "the light"...). */
  topIs: string;
  /** The claim in horizon-sources.ts that carries the source, quote and date. */
  claimId: string;
  /** A one-line caveat for the card, if any. */
  note?: string;
  /** Calibrated band length, for the survey pole. */
  bandM?: number;
}

export const HORIZON_OBJECTS: readonly HorizonObject[] = Object.freeze([
  { id: "person", label: "Person", heightM: 1.75, measuredFrom: "feet", topIs: "head", claimId: "obj.person" },
  { id: "pole", label: "Survey pole (3 m, striped)", heightM: 3, measuredFrom: "water", topIs: "top of the pole", claimId: "obj.pole", bandM: 0.5, note: "Bands of 0.5 m, so you can read how much is showing." },
  { id: "buoy", label: "Weather buoy", heightM: 5, measuredFrom: "water", topIs: "highest sensors", claimId: "obj.buoy", note: "Nominal sensor height on NDBC 3 m discus buoys." },
  { id: "sailboat", label: "Sailboat (mast top)", heightM: 18.33, measuredFrom: "water", topIs: "mast top with aerial", claimId: "obj.sailboat" },
  { id: "lighthouse", label: "Lighthouse (Cape Hatteras light)", heightM: 58.58, measuredFrom: "water", topIs: "the light", claimId: "obj.lighthouse", note: "Height of the light above mean sea level; the tower rises a little higher." },
  { id: "container", label: "Container ship", heightM: 61.7, measuredFrom: "water", topIs: "collapsed antennas", claimId: "obj.container", note: "Second-generation Maersk Triple-E at a 14.0 m draft." },
  { id: "cruise", label: "Cruise ship", heightM: 72, measuredFrom: "water", topIs: "funnels, extended", claimId: "obj.cruise", note: "Oasis class." },
  { id: "turbine", label: "Offshore wind turbine (blade tip)", heightM: 260, measuredFrom: "water", topIs: "blade tip", claimId: "obj.turbine", note: "Generator 150 m above the sea; 220 m rotor." },
  { id: "willis", label: "Willis Tower, Chicago", heightM: 442.1, measuredFrom: "base", topIs: "architectural top", claimId: "obj.willis", note: "527 m to the antenna tips. Measured from its base, not from the lake." },
  { id: "cntower", label: "CN Tower, Toronto", heightM: 553.33, measuredFrom: "base", topIs: "tip of the antenna", claimId: "obj.cntower", note: "Measured from its base, not from the lake." },
]);

export const objectById = (id: string): HorizonObject | undefined => HORIZON_OBJECTS.find((o) => o.id === id);
export const objectClaim = (o: HorizonObject) => HORIZON_CLAIMS.find((c) => c.id === o.claimId);
