// The shared Methods entry "Disc scale (assumed)" (ARCHITECTURE 6.10): one parameter row, one formula and one limit, added to the Methods block of every demo that draws the flat disc,
// so the page says the same thing everywhere. The numbers are read from the same constants the app uses.
import type { MethodsParam } from "../contracts/app";
import { DISC_MATCH_LAT_DEFAULT_DEG, DISC_MATCH_LAT_MAX_DEG, DISC_MATCH_LAT_MIN_DEG } from "./disc-scale";

export const DISC_SCALE_PARAM: MethodsParam = {
  label: "Disc scale (assumed): the Match latitude",
  key: "matchLatDeg",
  unit: "°",
  default: DISC_MATCH_LAT_DEFAULT_DEG,
  min: DISC_MATCH_LAT_MIN_DEG,
  max: DISC_MATCH_LAT_MAX_DEG,
  basis: "ours",
  why: "No flat-model source publishes the disc's scale, so it is an assumption you can change. The Match latitude is the latitude where the disc's east-west distances equal the globe's; north-south distances on the disc are then k times the true ones, with k = sin(c₀) / c₀ and c₀ = 90° minus that latitude. The default, 90° N (k = 1), is the standard map centred on the North Pole that every demo has always drawn. Only the map changes: where places, and the points under the Sun, the Moon and the stars, sit on the disc. Their heights and sizes stay in kilometres, as the model states them.",
};

export const DISC_SCALE_FORMULA = {
  label: "Disc scale",
  text: "k = sin(c₀) / c₀;  a place at colatitude c sits k · R · c from the centre of the disc",
  where: "c₀ is the Match latitude's colatitude in radians; k is 1 at the North Pole and 2/π at the equator (a disc 12,742 km across, whose equator ring is 40,030 km, the globe's)",
} as const;

export const DISC_SCALE_LIMIT =
  "The disc's scale is an assumption, because no flat source publishes one. At the default the map is the standard one centred on the North Pole; other settings change only the map, not the stated heights and sizes.";
