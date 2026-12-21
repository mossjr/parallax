// Methods & sources text for Demo 3, The Moon's face. Owner of the wording: Vikram. Pure data (no DOM, no three.js).
// See star-trails/methods.ts for the rules on constants and source ids.
import type { MethodsBlock } from "../../contracts/app";
import { DEFAULT_FLAT_PARAMS } from "../../core/flat";
import { DEFAULT_MOON_PARAMS, MOON_RADIUS_KM, OBSERVED_MOON_DIAMETER } from "../../core/moon";
import { MAGNIFY_RANGES, MOON_PARAM_RANGES } from "../../core/ranges";
import { flatMapLimits, flatMapRelatedClaims, flatMapStatedClaims } from "../../core/flat-map-demo-methods";
import { DISC_SCALE_FORMULA, DISC_SCALE_LIMIT, DISC_SCALE_PARAM, FLAT_MAP_LIMIT, FLAT_MAP_PARAM } from "../../core/disc-scale-methods";

const fmt = (n: number, digits = 2): string => n.toFixed(digits);

export const methods: MethodsBlock = {
  demoId: "moon-face",
  summary:
    "This demo compares how the Moon's face is tilted for observers in different places, in each model, and lets you drift from one city to another while keeping your eye on the Moon. It shows the tilt each model predicts next to photographs from the northern and southern hemispheres.",
  globe: [
    {
      text: `The Moon orbits the Earth and always shows the same face to it. It is about ${Math.round(MOON_RADIUS_KM * 2).toLocaleString("en-AU")} km across, and its distance from Earth changes through the month.`,
      sources: ["nasa-moon-fact"],
    },
    {
      text: "The Moon's spin axis is tilted about 1.5° from the perpendicular to the plane of the Earth's orbit. Lunar north therefore points almost the same way for everyone on Earth, while each observer's own \"up\" depends on where they stand.",
      sources: ["meeus-aa", "iau-wgccre"],
    },
    {
      text: "\"Show true scale\" draws the Moon at its real size (radius 1,737.4 km, 0.2727 of the Earth's) and at its real distance at that moment from the ephemeris, which stays between about 357,000 and 407,000 km (the average is 384,400 km). The rest of the time the Moon is drawn nearer and larger, and labelled so.",
      sources: ["nasa-moon-fact"],
    },
  ],
  flat: [
    {
      text: "The wiki says observers everywhere see the nearside of the Moon, the face that points straight down, because light bends upwards. It gives no size, distance or rule for turning the Moon toward a particular place.",
      sources: ["fes-wiki-nearside"],
    },
    {
      text: "The Moon is a body about 32 miles (about 51.5 km) across, circling above the disc. The wiki's Moon page gives its height only as \"several thousand miles\".",
      sources: ["fes-wiki-moon"],
    },
    {
      text: "Samuel Shenton, who founded the Flat Earth Society in 1956, put the Moon at 2,550 miles (about 4,104 km), lower than the Sun.",
      sources: ["shenton-moon"],
    },
    ...flatMapStatedClaims("moon-face"),
    ...flatMapRelatedClaims("moon-face"),
  ],
  params: [
    {
      label: "Moon height above the disc",
      key: "moonHeightKm",
      unit: "km",
      default: DEFAULT_MOON_PARAMS.moonHeightKm,
      min: MOON_PARAM_RANGES.moonHeightKm.min,
      max: MOON_PARAM_RANGES.moonHeightKm.max,
      basis: "ours",
      why: "The wiki's Moon page gives no number, so we use the same 3,000 miles as its straight-line estimate for the Sun. A lower Moon looks larger and its tilt changes more as you move.",
      sources: ["fes-wiki-moon", "fes-wiki-sun-distance"],
    },
    {
      label: "Moon diameter",
      key: "moonDiameterKm",
      unit: "km",
      default: DEFAULT_MOON_PARAMS.moonDiameterKm,
      min: MOON_PARAM_RANGES.moonDiameterKm.min,
      max: MOON_PARAM_RANGES.moonDiameterKm.max,
      basis: "stated-by-model",
      why: "The diameter the Flat Earth Wiki gives, 32 miles. With the height, it sets how big the Moon looks from each place.",
      sources: ["fes-wiki-moon"],
    },
    {
      label: "Which way the Moon's face points",
      default: DEFAULT_MOON_PARAMS.moonFace === "down" ? "Faces down, towards the disc" : "Faces the centre of the disc",
      basis: "ours",
      why: "The flat model does not say which way the Moon's face points, so we show two readings you can switch between: \"Faces down\" (the default) and \"Faces the centre\". We did not choose either to match a photograph.",
    },
    {
      label: "Where the Moon is over the ground",
      default: "Above the place where the globe model has it overhead",
      basis: "ours",
      why: "Same rule as the stars: both models use one ephemeris and one clock.",
    },
    {
      label: "Moon texture",
      default: "NASA CGI Moon Kit colour map",
      basis: "measured",
      why: "A map of the whole Moon built from the Lunar Reconnaissance Orbiter's images, near side and far side, so the pictures show the real markings wherever the sphere is turned.",
      sources: ["nasa-svs-4720"],
    },
    {
      label: "Lock the Moon's face to a place",
      default: "Off",
      basis: "ours",
      why: "A what-if, not something the model states. The wiki says everyone sees the face that points straight down; with straight lines, no source gives a rule for that. Turned on, the Moon's face is aimed from the Moon at one chosen place, and every other place sees the same sphere from where it stands: the face is turned away or foreshortened and the limb and far side show. Off is the face rule above.",
    },
    {
      label: "Lock place",
      default: "London",
      basis: "ours",
      why: "The place the face is aimed at. It is separate from the observer's place, and either can be changed on its own. The tilt an observer at the lock place sees is the one the flat model's own face rule gives them there.",
    },
    {
      label: "Magnify Moon (drawing only)",
      default: MAGNIFY_RANGES.moon.min,
      min: MAGNIFY_RANGES.moon.min,
      max: MAGNIFY_RANGES.moon.max,
      basis: "ours",
      why: "Draws the Moon larger in the outside view so it is visible. It never changes the inset, a number or a calculation.",
    },
    FLAT_MAP_PARAM,
    DISC_SCALE_PARAM,
  ],
  maths: {
    plain:
      "In both models we work out the direction from you to the Moon and the direction of the Moon's north pole, then measure the angle of lunar north from your \"up\" in the picture you would see. A tilt of 0° means north is at the top and 180° means it is upside down. The models differ in where the Moon is, which way its north points, and which way its face points. The small picture shows the Moon from your position, scaled to its apparent size in that model.",
    formulas: [
      DISC_SCALE_FORMULA,
      { label: "The picture's axes", text: "m = unit vector from you to the Moon;  U′ = U − (U·m) m, normalised;  R = m × U′", where: "U is your zenith (straight up). x = R is right, y = U′ is up in the picture" },
      { label: "Tilt of the Moon's face", text: "tilt = atan2( n·R , n·U′ )", where: "n is the unit vector of lunar north. Clockwise from your up" },
      { label: "Same thing, in textbook form", text: "tilt = q − P", where: "q is the parallactic angle, P the position angle of the Moon's axis. Meeus, ch. 53" },
      { label: "Lunar north", text: "n = (−sin I · sin Ω,  sin I · cos Ω,  cos I) in ecliptic coordinates, I = 1.5424°", where: "Ω is the longitude of the Moon's ascending node" },
      { label: "Apparent size", text: "angle = 2 · atan( radius / distance )", where: "globe: from the ephemeris distance; flat: from the straight line to the Moon at its stated height" },
      { label: "Flat: where the Moon is", text: "position = (point on the disc under the Moon) + height straight up", where: `defaults ${DEFAULT_FLAT_PARAMS.sunHeightKm.toLocaleString("en-AU")} km up` },
    ],
  },
  cameras: {
    text: "Photographs of the Moon taken from the northern and southern hemispheres, each credited, with the place and time where we know them. Where a photograph has both, we also show what each model predicts for that place and time. They are listed below.",
    photoDemo: "moon-face",
  },
  limits: [
    FLAT_MAP_LIMIT,
    ...flatMapLimits("moon-face"),
    DISC_SCALE_LIMIT,
    "The face lock turns the whole Moon sphere; libration is still not modelled. \"Far side visible\" is the share of the Moon's disc, as the observer sees it, that is far side: 0% looking straight at the face, 50% edge-on, 100% looking at the back. It is our arithmetic on the angle between the face and the line of sight. That angle is measured at the Moon between the locked place and the observer, so the far-side share rises with it, not with the distance on the ground: with the lock on London, Quito (10,083 km away) sees 20.8° and Calgary (7,220 km away) 30.5°, because the Moon is not over the lock place.",
    "Libration, the Moon's slow rocking of up to about 7°, is not modelled. We treat the middle of the Moon's face as the point directly facing you.",
    "No atmospheric refraction, so a low Moon is drawn where geometry puts it, not where it is seen.",
    "The flat model gives no rule for when the Moon drops out of view, so we apply none. The flat Moon is drawn above the disc whenever the clock puts it there.",
    "In the flat model the phase comes from the flat Sun's position, with the straight-line geometry described for the Sun.",
    `The apparent size of the real Moon ranges from about ${fmt(OBSERVED_MOON_DIAMETER.minDeg)}° to ${fmt(OBSERVED_MOON_DIAMETER.maxDeg)}° through the month; the average is about ${fmt(OBSERVED_MOON_DIAMETER.meanDeg)}°.`,
    "Our check of the tilt maths against NASA's JPL Horizons service agreed to within about 0.03° for the 54 combinations of place and time we tried (six cities, 24 to 26 December 2026).",
  ],
  disagreements: [
    {
      what: "Height of the Moon above the flat Earth",
      values: [
        { value: "3,000 miles (4,828 km), the wiki's straight-line estimate for the Sun", source: "fes-wiki-sun-distance" },
        { value: "2,550 miles (4,104 km), Shenton", source: "shenton-moon" },
      ],
      chosen: "4,828 km (3,000 miles)",
      why: "The wiki gives no Moon height, so we use the Sun's. The height slider covers both.",
    },
  ],
};
