// Methods & sources text for Demo 1, Star trails. Owner of the wording: Vikram. Pure data (no DOM, no three.js).
// Every number that the app also uses is READ from the same constant, never typed again. Source ids resolve in src/core/sources.ts (Karan);
// the list of what each id must support is in docs/METHODS-HANDOFF.md. A claim whose source does not resolve fails the build.
import type { MethodsBlock } from "../../contracts/app";
import { DEFAULT_FLAT_PARAMS } from "../../core/flat";
import { FLAT_PARAM_RANGES } from "../../core/ranges";
import { flatMapLimits, flatMapRelatedClaims, flatMapStatedClaims } from "../../core/flat-map-demo-methods";
import { DISC_SCALE_FORMULA, DISC_SCALE_LIMIT, DISC_SCALE_PARAM, FLAT_MAP_LIMIT, FLAT_MAP_PARAM } from "../../core/disc-scale-methods";

export const methods: MethodsBlock = {
  demoId: "star-trails",
  summary:
    "This demo draws the long-exposure photograph you would take of the night sky from any place, as each model predicts it. It compares the circles the stars trace and the point they turn around.",
  globe: [
    {
      text: "The Earth is a sphere that turns once on its axis in a sidereal day, about 23 hours 56 minutes. The whole sky appears to turn about two points, the celestial poles, which sit directly above the Earth's own poles.",
      sources: ["globe-sidereal-day"],
    },
    {
      text: "The stars are so far away that each one is, for an observer on Earth, a fixed direction in space. They are modelled as infinitely distant.",
      sources: ["globe-stars-distant"],
    },
    {
      text: "The height of the celestial pole above the horizon equals the observer's latitude.",
      sources: ["globe-pole-altitude"],
    },
  ],
  flat: [
    {
      text: "The Earth is a disc with the North Pole at its centre and Antarctica as an outer ring or wall at its edge.",
      sources: ["fes-wiki-earth-shape", "gleason-1892"],
    },
    {
      text: "The stars are above the disc and turn around the point above the North Pole.",
      sources: ["fes-wiki-stars"],
    },
    ...flatMapStatedClaims("star-trails"),
    ...flatMapRelatedClaims("star-trails"),
  ],
  params: [
    {
      label: "Star height (dome apex)",
      key: "starApexHeightKm",
      unit: "km",
      default: DEFAULT_FLAT_PARAMS.starApexHeightKm,
      min: FLAT_PARAM_RANGES.starApexHeightKm.min,
      max: FLAT_PARAM_RANGES.starApexHeightKm.max,
      basis: "ours",
      why: "We found no published height for the stars, so we chose a round 5,000 km. A lower dome pulls the star trails closer to the observer; a higher one flattens them.",
    },
    {
      label: "Star layer shape",
      key: "starSurface",
      default: DEFAULT_FLAT_PARAMS.starSurface === "dome" ? "Dome" : "Flat layer",
      basis: "ours",
      why: "A dome that falls to the ground at the rim, or a flat layer at one height. Both are one click apart in Model parameters.",
    },
    {
      label: "Where each star sits",
      default: "Above the place where the globe model has it overhead",
      basis: "ours",
      why: "The flat model describes a layer of stars but gives no rule for where each one is. We place each star above the one point on the disc that is directly beneath it at that moment, so both models use the same catalogue and the same clock.",
    },
    {
      label: "Number of stars (Complexity)",
      default: "Few, Some, Many, All (up to 5,080 stars)",
      basis: "measured",
      why: "All stars brighter than magnitude 6.0 in the Bright Star Catalogue, which is about the faintest a person can see under dark skies. Fainter stars are not drawn.",
      sources: ["bsc5"],
    },
    FLAT_MAP_PARAM,
    DISC_SCALE_PARAM,
  ],
  maths: {
    plain:
      "For each star we take its catalogue position (right ascension and declination), correct it for the slow wobble of the Earth's axis (precession) to today's date, and work out where it is for the observer at the chosen moment. A trail is the arc the star sweeps while the Earth turns during the exposure. In both models a star is directly overhead at one place on Earth. The models differ only in what the star is: an infinitely distant direction (globe), or an object at a stated height above that place on the disc (flat).",
    formulas: [
      DISC_SCALE_FORMULA,
      { label: "The place where a star is overhead", text: "latitude = δ   longitude = α − GMST", where: "α right ascension, δ declination, GMST Greenwich mean sidereal time" },
      { label: "Greenwich mean sidereal time", text: "GMST = 280.46061837° + 360.98564736629° × (JD − 2451545.0) + two small correction terms", where: "JD is the Julian date. Meeus, Astronomical Algorithms, ch. 12" },
      { label: "Globe: direction of a star", text: "d = (cos δ · sin α, sin δ, cos δ · cos α)", where: "a unit vector; the whole sky is turned about the vertical axis by −GMST" },
      { label: "Flat: position of a star", text: "ρ = (90° − δ) in radians;  position = (ρ · sin α′, h(ρ), ρ · cos α′);  h(ρ) = apex · √(1 − (ρ/π)²)", where: "α′ = α − GMST; ρ is the distance from the centre of the disc in Earth radii; apex is the star height above" },
      { label: "Precession", text: "IAU 1976 angles ζ, z, θ applied to the J2000 position", where: "Meeus, ch. 21" },
    ],
  },
  cameras: {
    text: "Long-exposure photographs of the night sky from different latitudes, each credited to the photographer, with the place where we know it. They are listed below.",
    photoDemo: "star-trails",
  },
  limits: [
    FLAT_MAP_LIMIT,
    ...flatMapLimits("star-trails"),
    DISC_SCALE_LIMIT,
    "No atmospheric refraction. Stars near the horizon are drawn where geometry puts them, which is up to about 0.6° lower than where they are seen.",
    "Positions are the catalogue's year-2000 positions corrected for precession only. Proper motion, nutation and aberration are ignored; together they stay under about 0.05° until 2100.",
    "Only stars brighter than magnitude 6.0 are drawn. Colours come from each star's colour index and are approximate, and brightness is a visual aid, not a measurement of light.",
    "No Moon, planets, twilight, clouds or light pollution.",
    "The observer stands on level ground with a clear horizon. In the flat model, everything is straight lines.",
    "Trails are exact arcs, not an accumulation of frames, and show up to 24 sidereal hours.",
    "The flat model's star layer follows our convention above, not a published rule; if you know of one, please tell us.",
  ],
};
