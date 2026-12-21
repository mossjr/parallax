// Methods & sources text for Demo 4, Flight paths. Owner of the wording: Vikram (docs/METHODS-HANDOFF.md section 5); Karan changed only the
// time wording ("typical scheduled time, source and date checked", Arjun) and took the numbers from the constants the app uses.
// Pure data (no DOM, no three.js).
import type { MethodsBlock } from "../../contracts/app";
import { FLAT_MAP_LIMIT, FLAT_MAP_PARAM } from "../../core/disc-scale-methods";
import { CRUISE_KMH_MAX, CRUISE_KMH_MIN, DEFAULT_CRUISE_KMH, ISA_SPEED_OF_SOUND_11KM_MS } from "../../core/flights";
import { AIRCRAFT_TYPES, machToKmh } from "../../core/flight-cruise";

const typeList = AIRCRAFT_TYPES.map((t) => `${t.label} Mach ${t.mach} (${machToKmh(t.mach).toFixed(1)} km/h)`).join("; ");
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
    FLAT_MAP_PARAM,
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
      label: "Typical cruise speed of each route's aircraft type (the comparison table)",
      default: typeList,
      basis: "measured",
      why: "Each type's cruise Mach number is the manufacturer's (SKYbrary's indicative table for the A340-300). The aircraft type of each flight is what a public flight-information page listed for it when we read it; airlines swap types, so it is a typical, not a promise. A route whose type no source we could read states uses the general figure, Mach 0.85 rounded to 900 km/h, and its row says 'General figure'.",
      sources: ["cruise-787", "cruise-a380", "cruise-references", "cruise-b777", "cruise-a330", "cruise-a343-skybrary", "airportia", "flightradar24"],
    },
    {
      label: "Mach number to km/h",
      default: `Mach x ${ISA_SPEED_OF_SOUND_11KM_MS} m/s x 3.6, at 11 km in standard air`,
      basis: "ours",
      why: "Our arithmetic: the speed of sound at 11 km in the International Standard Atmosphere (295.07 m/s) times the Mach number. It gives a true airspeed at that height. It is not a ground speed, and real cruise varies with altitude, temperature and weight.",
      sources: ["cruise-references"],
    },
    {
      label: "Samples for the traced lengths",
      default: "256 points to start, doubled until the length changes by 0.01% or less (at least 512 points are used)",
      basis: "ours",
      why: "A sampled path is a polyline, never longer than the curve it stands for, so we double the number of points until the length stops changing. The test suite checks the result against an independent integration of the curve's speed, and checks that doubling from 256 points up changes each length by less than 0.1%.",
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
      { label: "Flat distance on the wrap-around rectangle", text: "d = R · √( (s · Δλ)² + Δφ² ),  Δλ taken the short way round, −180° to 180°", where: "s = cos of the Match latitude; Δλ and Δφ in radians; north-south is the true distance" },
      { label: "Disc scale", text: "k = sin(c₀) / c₀", where: "c₀ is the colatitude of the matching circle in radians. k is 1 at the North Pole and 2/π at the equator" },
      { label: "Place on the disc", text: "radius = k · R · c;  direction = longitude", where: "c is the colatitude of the place and R the Earth's radius" },
      { label: "Flat distance", text: "d = |P₁ − P₂|", where: "the straight line between the two places on the disc; it scales exactly with k" },
      { label: "Globe distance", text: "d = R · acos( sin φ₁ sin φ₂ + cos φ₁ cos φ₂ cos Δλ )" },
      { label: "Speed needed", text: "v = d / t", where: "t is the scheduled or typical time" },
      { label: "Mode 'airline time to speed' (the comparison table)", text: "v = d / T;  difference from typical cruise = v - c, and v / c - 1", where: "d is each model's own distance, T the airline's time and c the typical cruise speed of the route's aircraft type, the same arithmetic for both models" },
      { label: "Mode 'cruise speed to time'", text: "t = d / c;  difference from the airline's time = t - T, and t / T - 1", where: "the same arithmetic for both models" },
      { label: "The two modes are one comparison", text: "t / T = (d / c) / (d / v) = v / c", where: "so the percentage is the same in both modes, for every route and both models; only the unit differs (km/h or minutes). They are not two independent checks" },
      { label: "Latitude of a route's midpoint (the chart's x axis)", text: "latitude of normalise( uA + uB )", where: "uA and uB are the unit vectors of the two airports. It is the same for both models and for the return flight, and is not the mean of the two latitudes" },
      { label: "'Traced': each path measured on the other model", text: "the same ground points, drawn in the other model's geometry; the length of what results", where: "'Globe route, traced on the disc' is the great circle placed on the disc point by point. 'Flat route, traced on the globe' is the disc's straight line mapped back to places on the sphere. It is geometry only: no time, speed, wind or routing comes into it" },
      { label: "Traced length on the disc", text: "L = Σ |P(sᵢ₊₁) − P(sᵢ)|  over points sᵢ along the great circle", where: "P is the place on the disc, radius k · R · c, direction = longitude; the segments are straight, so the sum approaches the curve's length from below" },
      { label: "Traced length on the globe", text: "L = Σ great-circle distance( Q(uᵢ), Q(uᵢ₊₁) )  over points uᵢ along the disc's straight line", where: "Q is the place under a disc point (the inverse of P); it is never shorter than the great circle between the two airports, since that is the shortest path on the sphere" },
      { label: "Where flat equals globe, for one route", text: "k* = globe distance / flat distance at k = 1", where: "then the matching latitude follows from k = sin c₀ / c₀" },
    ],
  },
  cameras: {
    text: "For flights, the record we show is what airlines publish and what recent flights took. These are times from schedules and flight-tracking sites, not photographs. Each has its source and the date we checked it.",
    photoDemo: null,
    sources: ["airportia"],
  },
  limits: [
    FLAT_MAP_LIMIT,
    "On the wrap-around rectangle the flat line is the shortest of the straight lines to the east and west copies of the destination, so a route may leave one edge and re-enter at the other. On the bi-polar discs a line from one disc to the other is not stated, so no flat figure is given for it; on the infinite plane the lines are the monopole's.",
    "Winds, air routes, taxiing, holding and traffic are not modelled. Scheduled and typical times include them; neither model does.",
    "The speeds shown are distance divided by time, not measured speeds.",
    "The traced distances are geometric only. They say how long the same ground points are when drawn in the other model's geometry; they are not a flight time, not a route anyone flew, and they use no schedule, wind or speed. The times and speeds in the table use each model's own route.",
    "Real flights do not follow great circles exactly. We draw the shortest path on each model, not the path flown.",
    "Scheduled and typical times are a snapshot from third-party sites and change; the card shows the source and the date we checked.",
    "Spherical distances can differ from ellipsoidal ones by up to about 0.3%.",
    "The comparison table's speeds and times are distance divided by an airline's published gate-to-gate time. That time includes taxiing, climb, descent, routing and the wind; neither model includes any of them, and both models use the same time, so only the distance differs between them.",
    "The same route in its two directions can differ in time by a good deal on the globe model alone, which is what winds and timetable padding do. The table shows each flight as published and does not correct for this.",
    "The typical cruise speed is a true airspeed at about 11 km in standard air, from a type's cruise Mach number; it is not a ground speed.",
    "A route's aircraft type is the one a flight-information page listed for that flight when we read it. Where none is stated, the general figure (Mach 0.85, 900 km/h) is used and the row says so. The chart's shaded band runs from the lowest to the highest typical cruise among the routes' types.",
    "Real flights follow neither the great circle nor the straight line on the disc exactly (air-traffic routes, weather, a stop). A route known to differ is marked.",
    "The matching latitude is our own control, not part of either model. The slider stops at the limits shown because the disc shrinks towards a point beyond them.",
  ],
  disagreements: [
    {
      what: "The A330-200's cruise Mach number",
      values: [
        { value: "0.82 (Airbus A330 Family Facts and Figures; its table lists the neo's Trent 7000 engines)", source: "cruise-a330" },
        { value: "0.81 (SKYbrary's indicative table for the A330-200: TAS 470 kts)", source: "cruise-a332-skybrary" },
      ],
      chosen: "0.82",
      why: "It is the manufacturer's figure. The difference is 0.01 Mach, about 11 km/h, a little over 1% of the cruise speed.",
    },
  ],
};
