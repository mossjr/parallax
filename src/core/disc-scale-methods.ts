// The shared Methods entry "Disc scale (assumed)" (ARCHITECTURE 6.10): one parameter row, one formula and one limit, added to the Methods block of every demo that draws the flat disc,
// so the page says the same thing everywhere. The numbers are read from the same constants the app uses.
import type { MethodsParam } from "../contracts/app";
import { DISC_MATCH_LAT_DEFAULT_DEG, MATCH_LAT_MAX_DEG, MATCH_LAT_MIN_DEG } from "./disc-scale";

export const DISC_SCALE_PARAM: MethodsParam = {
  label: "Disc scale (assumed): the Match latitude",
  key: "matchLatDeg",
  unit: "°",
  default: DISC_MATCH_LAT_DEFAULT_DEG,
  min: MATCH_LAT_MIN_DEG,
  max: MATCH_LAT_MAX_DEG,
  basis: "ours",
  why: "No flat-model source publishes the disc's scale, so it is an assumption you can change. The Match latitude is the latitude where the disc's east-west distances equal the globe's; north-south distances on the disc are then k times the true ones, with k = sin(c₀) / c₀ and c₀ = 90° minus that latitude. The default is the Equator (k = 2/π), which makes the disc's equator the globe's 40,030 km; 90° N (k = 1) is the standard map centred on the North Pole that every demo drew before this setting existed. Only the map changes: where places, and the points under the Sun, the Moon and the stars, sit on the disc. Their heights and sizes stay in kilometres, as the model states them. The one derived figure that follows the map is the lit circle: its 14,153 km is worked out on the k = 1 map (the radius that gives the equator a 12-hour day at the equinox), so it is multiplied by k and the equator keeps its 12 hours at every setting.",
};

export const DISC_SCALE_FORMULA = {
  label: "Disc scale",
  text: "k = sin(c₀) / c₀;  a place at colatitude c sits k · R · c from the centre of the disc",
  where: "c₀ is the Match latitude's colatitude in radians; k is 1 at the North Pole and 2/π at the equator (a disc 12,742 km in radius, whose equator ring is 40,030 km, the globe's). Lit circle radius = 14,153 km × k",
} as const;

export const DISC_SCALE_LIMIT =
  "The disc's scale is an assumption, because no flat source publishes one. The default is the Equator (k = 2/π); 90° N is the standard map centred on the North Pole (k = 1). Other settings change only the map, not the stated heights and sizes.";

/** The shared Methods entry for the Flat map setting (ARCHITECTURE 6.11), in the Methods block of every demo that draws the flat side. */
export const FLAT_MAP_PARAM: MethodsParam = {
  label: "Flat map",
  key: "flatModel",
  default: "Monopole disc",
  basis: "ours",
  why: "The flat side can be drawn on four maps: the monopole disc (the default), a bi-polar pair of discs, a wrap-around rectangle (\"Pac-Man\") and an infinite plane. Where a source states how a map works, the demo uses it; where none does, the demo shows our own construction labelled \"What if\", or says \"This model doesn't say\". The Methods page's section on the flat maps lists what each source states.",
};
export const FLAT_MAP_LIMIT =
  "Only the monopole disc's layout is stated by its sources. The other three maps are layouts we construct, and wherever a map's sources are silent about the Sun, the Moon, the stars or a distance, the demo says so and shows no number.";
