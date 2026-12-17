// Demo 3 tuning (round 3): the Moon at true scale on the globe, the flat Moon's stated figures with their sources, and the inset's framing.
// Pure maths and cited constants; the animation, the sliders and the inset's drawing are the app's.
import type { FlatParams, Vec3 } from "../contracts/core";
import { FES_DIAMETER_MILES, FES_HEIGHT_EA_MILES, FES_HEIGHT_STRAIGHT_LINE_MILES, FLAT_BODY_DIAMETER_RANGE_KM, FLAT_BODY_HEIGHT_RANGE_KM, ROWBOTHAM_1865_SUN_UNDER_MILES, ROWBOTHAM_1881_SUN_HEIGHT_MILES } from "./flat-figures";
import { EARTH_RADIUS_KM } from "./geo";
import { LENS_DEFAULT_DEG } from "./lens";
import { KM_PER_MILE } from "./units";
import { DEFAULT_MOON_PARAMS, MOON_RADIUS_KM, OBSERVED_MOON_DIAMETER, moonEquatorial, moonSceneDirection } from "./moon";

const RAD = 180 / Math.PI;

/* ------------------------------------------------------------------ 1. the globe at true scale */

const EARTH_DIAMETER_KM = 2 * 6371.0; // NASA's volumetric mean radius, 6371.0 km

/**
 * The Moon at true scale. NASA Moon Fact Sheet (NSSDCA, last updated 11 January 2024, read 2026-12-17):
 * semimajor axis 0.3844 x 10^6 km; mean perigee 0.3633 and mean apogee 0.4055 x 10^6 km; "the distance from the Moon to Earth roughly ranges from 357,000 km to 407,000 km";
 * volumetric mean radius 1737.4 km (Earth 6371.0 km, ratio 0.2727). The diameter 3,474.8 km and "30 Earth diameters" are our arithmetic on those figures.
 */
export const MOON_TRUE_SCALE = Object.freeze({
  /** Semimajor axis of the orbit: the "mean distance", 384,400 km. */
  meanDistanceKm: 384_400,
  meanPerigeeKm: 363_300,
  meanApogeeKm: 405_500,
  /** The range over the year, as the page states it. */
  minDistanceKm: 357_000,
  maxDistanceKm: 407_000,
  /** 2 x 1737.4 km. People round it to 3,474 km. */
  diameterKm: 2 * MOON_RADIUS_KM,
  earthDiameterKm: EARTH_DIAMETER_KM,
  /** 384,400 / 12,742: about 30.2 Earth diameters. */
  meanDistanceInEarthDiameters: 384_400 / EARTH_DIAMETER_KM,
  source: "NASA Moon Fact Sheet (NSSDCA)",
  url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html",
  retrieved: "2026-12-17",
});

export interface MoonTrueScale {
  /** Distance from the Earth's centre to the Moon's centre at this instant (Meeus ch. 47), km. Usually inside NASA's "roughly 357,000 to 407,000 km", not always: 356,781 km on 2026-12-24. */
  distanceKm: number;
  diameterKm: number;
  distanceInEarthDiameters: number;
  /** Scene units (1 unit = one Earth radius, Y north, lon 0 faces +z): where the Moon's centre is at true distance, along the same direction as moonSceneDirection. */
  position: Vec3;
  distanceScene: number;
  /** The Moon's radius in scene units: 0.2727. */
  radiusScene: number;
  /** "True scale · Moon 391,234 km away" for this instant. */
  readout: string;
  /** The same with the mean distance: "True scale · Moon 384,400 km away (mean distance)". */
  meanReadout: string;
}

const thousands = (n: number): string => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** What the "Show true scale" animation ends on, for this instant. The visual (pulled-in) scale is the app's own; this is the real one. */
export function moonTrueScale(epochMs: number): MoonTrueScale {
  const { distanceKm } = moonEquatorial(epochMs);
  const dir = moonSceneDirection(epochMs);
  const s = distanceKm / EARTH_RADIUS_KM;
  return {
    distanceKm,
    diameterKm: MOON_TRUE_SCALE.diameterKm,
    distanceInEarthDiameters: distanceKm / EARTH_DIAMETER_KM,
    position: [dir[0] * s, dir[1] * s, dir[2] * s],
    distanceScene: s,
    radiusScene: MOON_RADIUS_KM / EARTH_RADIUS_KM,
    readout: `True scale \u00b7 Moon ${thousands(distanceKm)} km away`,
    meanReadout: `True scale \u00b7 Moon ${thousands(MOON_TRUE_SCALE.meanDistanceKm)} km away (mean distance)`,
  };
}

/* ------------------------------------------------------------------ 2. the flat model's Moon */

/**
 * Where the flat Moon's figures come from (details and exact quotes: sources.ts; read 2026-12-17).
 *  - Diameter: The Flat Earth Wiki, "Moon" (https://wiki.tfes.org/Moon): "It has a diameter of 32 miles". The default is exactly 32 miles (51.499 km).
 *  - Height: the same page says only "several thousand miles above the surface of the earth". The wiki's "Distance to the Sun" page gives two figures for "the Sun and
 *    celestial bodies": about 3,000 miles (straight-line model) and about 6,000 miles (Electromagnetic Acceleration). The default is 3,000 miles (4,828 km) because this
 *    demo draws straight sight lines. Rowbotham, Earth Not a Globe (1881) ch. V, has the Sun at 700 miles and the Moon nearer than the Sun; the 1865 edition says "less than 4,000 miles".
 *    The Moon's height is therefore a choice among published figures, and the demo says so and lets you change it.
 */
export const FLAT_MOON_SOURCES = Object.freeze({
  diameter: { statedMiles: FES_DIAMETER_MILES, statedKm: FES_DIAMETER_MILES * KM_PER_MILE, defaultKm: DEFAULT_MOON_PARAMS.moonDiameterKm, url: "https://wiki.tfes.org/Moon", quote: "It has a diameter of 32 miles", retrieved: "2026-12-17" },
  height: {
    /** The Moon page gives no number. */
    statedFigure: null,
    quote: "several thousand miles above the surface of the earth",
    url: "https://wiki.tfes.org/Moon",
    /** Published figures, in miles, with where each is from. */
    published: Object.freeze([
      { miles: ROWBOTHAM_1881_SUN_HEIGHT_MILES, km: ROWBOTHAM_1881_SUN_HEIGHT_MILES * KM_PER_MILE, what: "Rowbotham 1881, ch. V (the Sun; the Moon is nearer)", claim: "flat.height.rowbotham1881" },
      { miles: FES_HEIGHT_STRAIGHT_LINE_MILES, km: FES_HEIGHT_STRAIGHT_LINE_MILES * KM_PER_MILE, what: "FES wiki, Distance to the Sun: straight-line model (our default)", claim: "flat.height.straight" },
      { miles: ROWBOTHAM_1865_SUN_UNDER_MILES, km: ROWBOTHAM_1865_SUN_UNDER_MILES * KM_PER_MILE, what: "Rowbotham 1865, section 3: 'less than 4,000 miles' (an upper bound)", claim: "flat.height.rowbotham1865" },
      { miles: FES_HEIGHT_EA_MILES, km: FES_HEIGHT_EA_MILES * KM_PER_MILE, what: "FES wiki, Distance to the Sun: Electromagnetic Acceleration model", claim: "flat.height.ea" },
    ]),
    defaultKm: DEFAULT_MOON_PARAMS.moonHeightKm,
    retrieved: "2026-12-17",
  },
  assumption: "The Moon's height is chosen from published figures: the wiki's Moon page says only 'several thousand miles', so the demo uses the 3,000 miles the wiki's Distance page gives for the Sun and celestial bodies in a straight-line model, and lets you change it.",
});

/** Slider limits for "Moon height" and "Moon diameter" (design choices, not cited): wide enough to cover every published height (700 to 6,000 miles). */
export const FLAT_MOON_LIMITS = Object.freeze({
  moonHeightKm: { ...FLAT_BODY_HEIGHT_RANGE_KM, default: DEFAULT_MOON_PARAMS.moonHeightKm },
  moonDiameterKm: { ...FLAT_BODY_DIAMETER_RANGE_KM, default: DEFAULT_MOON_PARAMS.moonDiameterKm },
  /** The optional, clearly labelled visibility magnifier. Off (1) by default. It scales the drawn size only; the angular-size readout never uses it. */
  magnify: { min: 1, max: 50, default: 1 },
});

/** The Moon's drawn diameter in km with the optional magnifier applied (drawing only). */
export const drawnMoonDiameterKm = (p: Pick<FlatParams, "moonDiameterKm">, magnify = 1): number => (p.moonDiameterKm ?? DEFAULT_MOON_PARAMS.moonDiameterKm) * Math.max(1, magnify);

/* ------------------------------------------------------------------ 3. the observer's inset */

/** Exact angular diameter of a sphere seen from distance d (centre to eye): 2 asin(r / d). The model's tangent form 2 atan(r / d) differs by about (r/d)^2 / 6. */
export const sphereAngularDiameterDeg = (distanceKm: number, diameterKm: number): number => (distanceKm <= diameterKm / 2 ? 180 : 2 * Math.asin(diameterKm / 2 / distanceKm) * RAD);

/** Angular radius, seen from the sphere's centre, of the cap an observer at this distance can see: 90 degrees minus asin(r / d). For the flat Moon at 5,000 km it is 89.7 degrees. */
export const visibleCapDeg = (distanceKm: number, diameterKm: number): number => (distanceKm <= diameterKm / 2 ? 0 : 90 - Math.asin(diameterKm / 2 / distanceKm) * RAD);

/** The mean apparent diameter of the Moon over the orbit: the Moon's diameter at the mean distance, 0.518 degrees. */
export const OBSERVED_MOON_MEAN_ORBIT_DEG = 2 * Math.atan(MOON_RADIUS_KM / MOON_TRUE_SCALE.meanDistanceKm) * RAD;

export interface InsetFraming {
  /** The angle the inset's height (and width, for a square inset) spans, degrees: the Moon's angular diameter over the fill fraction. */
  insetFovDeg: number;
  /** How many times larger than a view of `referenceFovDeg` across: referenceFovDeg / insetFovDeg. */
  zoomFactor: number;
  referenceFovDeg: number;
  /** Fraction of the inset the Moon's diameter fills (0.78 in ARCHITECTURE 6.3.8). */
  fill: number;
  text: string;
}

/**
 * Auto-zoom for the observer's inset: choose the inset's field of view so the Moon fills `fill` of it, whatever its computed angular size (0.52 degrees on the
 * globe, about 0.6 degrees overhead in the flat model, smaller when it is farther away). The zoom factor is measured against `referenceFovDeg`, by default the
 * 50 mm "normal lens" view (39.6 degrees); pass the current lens to compare with what the main view shows.
 */
export function insetFraming(angularDiameterDeg: number, fill = 0.78, referenceFovDeg: number = LENS_DEFAULT_DEG): InsetFraming {
  const f = Number.isFinite(fill) ? Math.min(0.95, Math.max(0.2, fill)) : 0.78;
  const a = Number.isFinite(angularDiameterDeg) && angularDiameterDeg > 0 ? angularDiameterDeg : OBSERVED_MOON_MEAN_ORBIT_DEG;
  const ref = Number.isFinite(referenceFovDeg) && referenceFovDeg > 0 ? referenceFovDeg : LENS_DEFAULT_DEG;
  const insetFovDeg = a / f;
  const zoomFactor = ref / insetFovDeg;
  return { insetFovDeg, zoomFactor, referenceFovDeg: ref, fill: f, text: `Inset zoom \u00d7${Math.round(zoomFactor)} (against a ${Math.round(ref * 10) / 10}\u00b0 view)` };
}

export interface MoonSizeReadout {
  /** "Angular size 0.58\u00b0 \u00b7 observed \u2248 0.52\u00b0" */
  text: string;
  angularDiameterDeg: number;
  /** What cameras record: 0.518 degrees at the mean distance, and the range over the orbit (0.489 to 0.558). */
  observedMeanDeg: number;
  observedMinDeg: number;
  observedMaxDeg: number;
  rangeText: string;
}

/** The inset's readout. The angular size is the model's own (it never includes the optional magnifier). */
export function moonSizeReadout(angularDiameterDeg: number): MoonSizeReadout {
  const two = (x: number): string => x.toFixed(2);
  return {
    text: `Angular size ${two(angularDiameterDeg)}\u00b0 \u00b7 observed \u2248 ${two(OBSERVED_MOON_MEAN_ORBIT_DEG)}\u00b0`,
    angularDiameterDeg,
    observedMeanDeg: OBSERVED_MOON_MEAN_ORBIT_DEG,
    observedMinDeg: OBSERVED_MOON_DIAMETER.minDeg,
    observedMaxDeg: OBSERVED_MOON_DIAMETER.maxDeg,
    rangeText: `observed range ${two(OBSERVED_MOON_DIAMETER.minDeg)}\u00b0 to ${two(OBSERVED_MOON_DIAMETER.maxDeg)}\u00b0 over the orbit (NASA Moon Fact Sheet distances 357,000 to 407,000 km)`,
  };
}
