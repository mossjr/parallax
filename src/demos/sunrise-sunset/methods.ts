// Methods & sources text for Demo 2, Sunrise and sunset. Owner of the wording: Vikram. Pure data (no DOM, no three.js).
// See star-trails/methods.ts for the rules on constants and source ids.
import type { MethodsBlock } from "../../contracts/app";
import { SUN_RISE_SET_ALT_DEG } from "../../core/astro";
import { DEFAULT_FLAT_PARAMS } from "../../core/flat";
import { FLAT_PARAM_RANGES, MAGNIFY_RANGES } from "../../core/ranges";
import { flatMapLimits, flatMapRelatedClaims, flatMapStatedClaims } from "../../core/flat-map-demo-methods";
import { DISC_SCALE_FORMULA, DISC_SCALE_LIMIT, DISC_SCALE_PARAM, FLAT_MAP_LIMIT, FLAT_MAP_PARAM } from "../../core/disc-scale-methods";

export const methods: MethodsBlock = {
  demoId: "sunrise-sunset",
  summary:
    "This demo follows the Sun through a day, or a year, for any place, in each model. It compares when the Sun rises and sets, how high it is, how big it looks, and how long the day is.",
  globe: [
    {
      text: "The Earth is a sphere that orbits the Sun. At any moment the Sun is directly overhead at one point, and half the globe is lit. Where you are on that globe decides when the Sun is above your horizon.",
      sources: ["meeus-aa"],
    },
    {
      text: `Sunrise and sunset are the moments the top edge of the Sun crosses the horizon. Allowing for the Sun's radius and standard refraction, that is when its centre is ${Math.abs(SUN_RISE_SET_ALT_DEG)}° below the horizon.`,
      sources: ["meeus-aa", "noaa-solar-calc"],
    },
    {
      text: "The Sun's apparent diameter is about 0.53°, between 0.52° and 0.54° over the year.",
      sources: ["nasa-sun-fact"],
    },
    {
      text: "The Analemma toggle plots the Sun's position at one clock time on days spread through a year (every 4 days, 92 points). The Sun's apparent position and the equation of time are Meeus's series for the Sun (chapter 25) and his equation of time (chapter 28), the same Sun as above, evaluated for each day. The clock is a fixed offset from UTC (the place's standard time), so there is no daylight-saving jump and the only things that move the dot are the equation of time (east and west) and the declination (north and south), which together draw a figure 8.",
      sources: ["an-method", "meeus-aa"],
    },
    {
      text: "The declination runs from +23.44° at the June solstice to −23.44° at the December solstice, the tilt of the Earth's axis to its orbit, so the figure is 46.9° tall at noon (where the Sun stays off the zenith).",
      sources: ["an-obliquity"],
    },
    {
      text: "The equation of time is the sundial's lead over the clock: ahead by as much as about 16.5 minutes around 3 November, behind by about 14 minutes around 11 February, and zero near 15 April, 13 June, 1 September and 25 December. Our Sun gives +16.4 and −14.2 minutes.",
      sources: ["an-eot-fast", "an-eot-slow", "an-eot-zeros", "an-eot-table-max", "an-eot-table-min"],
    },
    {
      text: "Against JPL Horizons (ephemeris DE441) on 8 dates at two places, our Sun agrees to 0.005° in height, 0.04° in direction and 2 seconds in the equation of time.",
      sources: ["an-check"],
    },
  ],
  flat: [
    {
      text: "The Sun is a body about 32 miles (about 51.5 km) across, circling above the disc. Between the tropics, its path over the ground follows the seasons.",
      sources: ["fes-wiki-sun"],
    },
    {
      text: "The wiki's Sun page gives its height only as \"several thousand miles\". Its page on the distance to the Sun gives about 3,000 miles (about 4,828 km) for a straight-line model, and about 6,000 miles if light curves.",
      sources: ["fes-wiki-sun-distance"],
    },
    {
      text: "Daylight is where the Sun's light reaches: a lit area around the point beneath the Sun, like a spotlight.",
      sources: ["fes-wiki-daynight"],
    },
    ...flatMapStatedClaims("sunrise-sunset"),
    ...flatMapRelatedClaims("sunrise-sunset"),
  ],
  params: [
    {
      label: "Sun height",
      key: "sunHeightKm",
      unit: "km",
      default: DEFAULT_FLAT_PARAMS.sunHeightKm,
      min: FLAT_PARAM_RANGES.sunHeightKm.min,
      max: FLAT_PARAM_RANGES.sunHeightKm.max,
      basis: "stated-by-model",
      why: "The Flat Earth Wiki's straight-line estimate, 3,000 miles. We draw straight sight lines, so that is the estimate that fits. Raising it makes the Sun look smaller and higher at sunrise.",
      sources: ["fes-wiki-sun-distance"],
    },
    {
      label: "Sun diameter",
      key: "sunDiameterKm",
      unit: "km",
      default: DEFAULT_FLAT_PARAMS.sunDiameterKm,
      min: FLAT_PARAM_RANGES.sunDiameterKm.min,
      max: FLAT_PARAM_RANGES.sunDiameterKm.max,
      basis: "stated-by-model",
      why: "The diameter the Flat Earth Wiki gives, 32 miles. It sets how large the Sun looks from any place.",
      sources: ["fes-wiki-sun"],
    },
    {
      label: "Light radius (how far the Sun's light reaches)",
      key: "lightRadiusKm",
      unit: "km",
      default: DEFAULT_FLAT_PARAMS.lightRadiusKm,
      min: FLAT_PARAM_RANGES.lightRadiusKm.min,
      max: FLAT_PARAM_RANGES.lightRadiusKm.max,
      basis: "ours",
      why: "The model describes a lit area but gives no radius. We chose the radius that gives a place on the equator a 12-hour day at the equinox, which is the generous reading for the model: a smaller circle shortens that day (10,007 km gives about 8 hours). This is the one place where we picked the number with an observation in mind, so we say so. Move it and watch the day length change.",
    },
    {
      label: "Where the Sun is over the ground",
      default: "Under the same point as the globe model's Sun",
      basis: "ours",
      why: "The flat model has the Sun circling between the tropics through the year. We use the same date and time as the globe model to decide which point of the disc is beneath it, so both models use one clock and one calendar.",
    },
    {
      label: "Magnify Sun (drawing only)",
      default: MAGNIFY_RANGES.sun.min,
      min: MAGNIFY_RANGES.sun.min,
      max: MAGNIFY_RANGES.sun.max,
      basis: "ours",
      why: "Draws the Sun larger so changes are easier to see. It changes the picture only, never a number or a calculation.",
    },
    {
      label: "Analemma: clock time",
      default: "The time of day now at the place, on a fixed-offset clock (local mean time)",
      basis: "ours",
      why: "An analemma needs one clock time. We use the time of day shown, so the figure moves as you change the place or the time of day. A fixed offset keeps the clock time the same on every day.",
    },
    {
      label: "Analemma: days between dots",
      unit: "days",
      default: 4,
      basis: "ours",
      why: "Four days gives 92 dots a year: enough to show the figure 8 and light enough to draw on a phone. Fewer days draws more dots and the same shape.",
    },
    {
      label: "Analemma on the flat model",
      default: "Each map's own Sun, at the same instants",
      basis: "ours",
      why: "We give each flat map's Sun the dates and clock times of the globe's dots and show what it draws, with no comment. A map that does not place the Sun shows \"This model doesn't say\" in place of the figure.",
    },
    FLAT_MAP_PARAM,
    DISC_SCALE_PARAM,
  ],
  maths: {
    plain:
      "Globe: we compute where the Sun is for the date and time (Meeus's low-accuracy formulas, checked against an independent ephemeris), then its height and direction at your place, and find the moments it crosses the horizon. Flat: the Sun is at its stated height above a point of the disc; we measure the straight line from you to it, so its height above your horizon, its direction and its apparent size follow from simple geometry. You are in daylight when you are inside the lit area.",
    formulas: [
      DISC_SCALE_FORMULA,
      { label: "Globe: height of the Sun", text: "sin(alt) = sin φ · sin δ + cos φ · cos δ · cos H", where: "φ latitude, δ the Sun's declination, H its hour angle" },
      { label: "Analemma: equation of time", text: "E = L₀ − 0.0057183° − α + Δψ · cos ε", where: "apparent minus mean solar time; L₀ the Sun's mean longitude, α its apparent right ascension, Δψ the nutation in longitude, ε the obliquity. Meeus, ch. 28, formula 28.1. Each dot is the Sun's height and direction (formula above) at one clock time on one day" },
      { label: "Globe: sunrise and sunset", text: `alt = ${SUN_RISE_SET_ALT_DEG}°`, where: "Sun's radius 16′ plus standard refraction 34′. Meeus, ch. 15" },
      { label: "Flat: straight-line distance across the disc", text: "g = |P_you − P_sun| on the map, in km", where: "positions on the azimuthal equidistant map centred on the North Pole, true distances from the pole" },
      { label: "Flat: the Sun's height above your horizon", text: "elevation = atan(h / g)", where: "h is the Sun's height above the disc, g the ground distance" },
      { label: "Flat: distance to the Sun and apparent size", text: "s = √(g² + h²);   apparent diameter = 2 · atan(D / (2 s))", where: "D is the Sun's diameter" },
      { label: "Flat: day or night", text: "daylight if g ≤ lightRadius", where: "with a soft 2% edge in the picture" },
    ],
  },
  cameras: {
    text: "Photographs of sunrises and sunsets from different places, each credited, with the place and time where we know them. They are listed below.",
    photoDemo: "sunrise-sunset",
  },
  limits: [
    FLAT_MAP_LIMIT,
    ...flatMapLimits("sunrise-sunset"),
    DISC_SCALE_LIMIT,
    "The analemma's dots are geometric (no refraction) and the Sun is a point, not a disc 0.53° across. The figure is for one clock time; a different time of day gives a tilted copy, higher or lower in the sky.",
    "The figure's published extremes differ between sources (see the table below); the demo uses the value it computes.",
    "Straight-line geometry in the flat model. Atmospheric refraction and perspective convergence are not modelled there.",
    "Globe: sunrise and sunset include standard refraction, but the height and direction readouts are geometric, so near the horizon they differ from what you see by up to about 0.6°.",
    "The soft band at the day/night edge in the picture is a drawing aid, not a model of twilight.",
    "No terrain, buildings, clouds or height above sea level. The horizon is level and the observer is on the ground.",
    "Our check against an independent ephemeris (PyEphem) puts the Sun's position within about 0.01° and sunrise and sunset within about 15 seconds.",
    "The light radius is our own choice (see above). It is adjustable, and every flat-model day length on this page depends on it.",
  ],
  disagreements: [
    {
      what: "The extremes of the equation of time",
      values: [
        { value: "+16 min 33 s in early November and −14 min 6 s in mid February (the page's text)", source: "an-eot-fast" },
        { value: "+16 min 25 s on 3 November and −14 min 15 s on 11 February (the page's table, epoch 2000)", source: "an-eot-table-max" },
        { value: "+16 min 26 s and −14 min 12 s (our Sun, 2026; the extremes drift slowly with the date of perihelion)", source: "an-method" },
      ],
      chosen: "The value our Sun computes for the year shown",
      why: "It is checked against JPL Horizons to 2 seconds, and sits inside both published pairs. The published pairs differ from each other by up to 9 seconds, because they are for different years.",
    },
    {
      what: "Height of the Sun above the flat Earth",
      values: [
        { value: "3,000 miles (4,828 km), straight-line model", source: "fes-wiki-sun-distance" },
        { value: "6,000 miles (9,656 km), if light curves upwards", source: "fes-wiki-sun-bending" },
        { value: "700 miles (1,127 km), Rowbotham, third edition (1881)", source: "rowbotham-1881" },
      ],
      chosen: "4,828 km (3,000 miles)",
      why: "It is the wiki's own estimate for a straight-line model, and the app draws straight sight lines. The slider covers all three.",
    },
  ],
};
