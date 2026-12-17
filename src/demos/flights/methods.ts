// Methods & sources text for Demo 4, Flight paths. Owner of the wording: Vikram (docs/METHODS-HANDOFF.md section 5); Karan changed only the
// time wording ("typical scheduled time, source and date checked", Arjun) and took the numbers from the constants the app uses.
// Pure data (no DOM, no three.js).
import type { MethodsBlock } from "../../contracts/app";
import { CRUISE_KMH_MAX, CRUISE_KMH_MIN, DEFAULT_CRUISE_KMH } from "../../core/flights";
import { MATCH_LAT_DEFAULT_DEG, SLIDER_MATCH_LAT_MAX_DEG, SLIDER_MATCH_LAT_MIN_DEG } from "../../core/flights-ui";

export const methods: MethodsBlock = {
  demoId: "flight-paths",
  summary:
    "This demo draws a flight between two airports on both models and compares the distance, the time at a cruising speed, and the speed each model would need to match the time airlines schedule. A red circle shows where the two models' circumferences are made equal.",
  globe: [
    { text: "The Earth is very nearly a sphere, with a mean radius of 6,371.0088 km. The shortest path between two places is the great circle through them.", sources: ["iugg-mean-radius"] },
    { text: "The real Earth is slightly flattened, so distances measured on its ellipsoid differ from the spherical figure by up to about 0.3%.", sources: ["wgs84"] },
  ],
  flat: [
    {
      text: "The Earth is a disc centred on the North Pole. The usual map of it is described as an azimuthal equidistant projection from the pole (Gleason's 1892 map is described that way, by a secondary source). On a flat disc the shortest path between two places is a straight line.",
      sources: ["gleason-1892", "fes-wiki-earth-shape"],
    },
  ],
  params: [
    {
      label: "Matching latitude (the red circle)",
      unit: "°",
      default: MATCH_LAT_DEFAULT_DEG,
      min: SLIDER_MATCH_LAT_MIN_DEG,
      max: SLIDER_MATCH_LAT_MAX_DEG,
      basis: "ours",
      why: "The flat model does not say how big its disc is, so we let you choose the circle of latitude whose circumference is the same on both models. The default is the equator, 40,030 km on both. Drag it north and the disc grows towards the standard map; drag it south and the disc shrinks. Every flat-model distance on this page scales with it.",
    },
    {
      label: "Cruise speed",
      unit: "km/h",
      default: DEFAULT_CRUISE_KMH,
      min: CRUISE_KMH_MIN,
      max: CRUISE_KMH_MAX,
      basis: "measured",
      why: "A modern wide-body airliner cruises at about Mach 0.85, roughly 900 km/h at flight altitude. It sets the time each model needs for its own distance.",
      sources: ["cruise-references"],
    },
    {
      label: "Typical scheduled time of each route",
      default: "Typical scheduled time, with the page and the date we checked it",
      basis: "measured",
      why: "Each route's time is the typical scheduled time shown by a public flight-information site, with its link and the date we checked it. For seven routes we also give what the airline's own page says for the route; the two differ by up to 25 minutes. They are a snapshot and change from day to day.",
      sources: ["airportia"],
    },
    { label: "Airports", default: "Large and medium airports with scheduled service", basis: "measured", why: "From the OurAirports public-domain data set.", sources: ["ourairports"] },
  ],
  maths: {
    plain:
      "On the globe we measure the great-circle distance. On the disc we place each airport at its distance from the pole, scaled so the matching circle has the same circumference on both models, and measure the straight line between them. Time at cruise is distance divided by speed. The speed a model needs to match a published time is its distance divided by that time.",
    formulas: [
      { label: "Disc scale", text: "k = sin(c₀) / c₀", where: "c₀ is the colatitude of the matching circle in radians. k is 1 at the North Pole and 2/π at the equator" },
      { label: "Place on the disc", text: "radius = k · R · c;  direction = longitude", where: "c is the colatitude of the place and R the Earth's radius" },
      { label: "Flat distance", text: "d = |P₁ − P₂|", where: "the straight line between the two places on the disc; it scales exactly with k" },
      { label: "Globe distance", text: "d = R · acos( sin φ₁ sin φ₂ + cos φ₁ cos φ₂ cos Δλ )" },
      { label: "Speed needed", text: "v = d / t", where: "t is the scheduled or typical time" },
      { label: "Where flat equals globe, for one route", text: "k* = globe distance / flat distance at k = 1", where: "then the matching latitude follows from k = sin c₀ / c₀" },
    ],
  },
  cameras: {
    text: "For flights, the record we show is what airlines publish and what recent flights took. These are times from schedules and flight-tracking sites, not photographs. Each has its source and the date we checked it.",
    photoDemo: null,
    sources: ["airportia"],
  },
  limits: [
    "Winds, air routes, taxiing, holding and traffic are not modelled. Scheduled and typical times include them; neither model does.",
    "The speeds shown are distance divided by time, not measured speeds.",
    "Real flights do not follow great circles exactly. We draw the shortest path on each model, not the path flown.",
    "Scheduled and typical times are a snapshot from third-party sites and change; the card shows the source and the date we checked.",
    "Spherical distances can differ from ellipsoidal ones by up to about 0.3%.",
    "The matching latitude is our own control, not part of either model. The slider stops at the limits shown because the disc shrinks towards a point beyond them.",
  ],
};
