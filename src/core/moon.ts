// The Moon for Demo 3 ("The Moon's face"): where it is, how the observer sees it tilted, in both models. Pure TS, no DOM, no three.js.
//
// ONE rule for the tilt, used by both models (ARCHITECTURE 6.3):
//   m  = unit vector observer -> Moon
//   U' = the observer's zenith, made perpendicular to m          (the image's "up")
//   R  = m x U'                                                  (the image's "right")
//   n  = unit vector of lunar north (the Moon's spin axis)
//   rollDeg = atan2(n . R, n . U')      clockwise angle of lunar north from "up"; 0 = north up, 180 = upside down.
// The globe and the flat model differ only in where the Moon is, which way n points, and which way the face points.
//
// Sources: Meeus, Astronomical Algorithms 2nd ed. ch. 47 (position, via moon-terms.ts), ch. 22 (nutation, low accuracy), ch. 11 (observer on
// the spheroid). Lunar north is the Cassini pole: the ecliptic pole tilted by I = 1.5424 deg toward ecliptic longitude (node + 90 deg),
// as ARCHITECTURE 6.3.2 states. Libration (the Moon's rocking, up to about 7 degrees) is NOT modelled: the face centre is the sub-observer
// point, and the code says so wherever it matters.
import type { FlatModelId, FlatParams, LatLon, MoonFaceRule, MoonParams, MoonView, Vec3 } from "../contracts/core";
import { sunEquatorial, subsolarPoint } from "./astro";
import { FLAT_BODY_DIAMETER_KM, FLAT_BODY_HEIGHT_KM } from "./flat-figures";
import { flatGround } from "./flat-ground";
import { FLAT_MODELS } from "./flat-models";
import { DEG, RAD, globePoint, greatCircle, norm180, norm360 } from "./geo";
import { TABLE_47A, TABLE_47B } from "./moon-terms";
import { MS_PER_HOUR, centuriesSinceJ2000, gmstDeg } from "./time";

export const MOON_RADIUS_KM = 1737.4;
export const EARTH_EQUATORIAL_RADIUS_KM = 6378.137;
const KM_PER_AU = 149_597_870.7;
/** TT - UT in 2026, seconds (IERS prediction, rounded). The Moon moves 0.55 arcsec per second, so a minute is 0.01 degrees. */
const DELTA_T_SECONDS = 69.2;
const MOON_NODE_TILT_DEG = 1.5424;

/* ------------------------------------------------------------------ small vector helpers (plain arrays, local) */
type V = readonly [number, number, number];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const len = (a: V): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V): V => {
  const l = len(a);
  return l === 0 ? [0, 0, 1] : [a[0] / l, a[1] / l, a[2] / l];
};
const eqUnit = (raDeg: number, decDeg: number): V => [Math.cos(decDeg * DEG) * Math.cos(raDeg * DEG), Math.cos(decDeg * DEG) * Math.sin(raDeg * DEG), Math.sin(decDeg * DEG)];

/* ------------------------------------------------------------------ parameters */
// Same figures as the Sun (flat-figures.ts): 32 miles across, 3,000 miles up. Was 5,000 km and 52 km until round 3.
export const DEFAULT_MOON_PARAMS: Readonly<MoonParams> = Object.freeze({ moonHeightKm: FLAT_BODY_HEIGHT_KM, moonDiameterKm: FLAT_BODY_DIAMETER_KM, moonFace: "down" as MoonFaceRule });

/** Fills missing Moon fields (for example from a FlatParams held in the store) with the defaults. Junk values fall back to the default. */
export function resolveMoonParams(p: Partial<MoonParams> = {}): MoonParams {
  const num = (v: unknown, d: number): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : d);
  return {
    moonHeightKm: num(p.moonHeightKm, DEFAULT_MOON_PARAMS.moonHeightKm),
    moonDiameterKm: num(p.moonDiameterKm, DEFAULT_MOON_PARAMS.moonDiameterKm),
    moonFace: p.moonFace === "inward" || p.moonFace === "down" ? p.moonFace : DEFAULT_MOON_PARAMS.moonFace,
  };
}

/* ------------------------------------------------------------------ the Moon's position (Meeus 47) */
function centuriesTT(epochMs: number): number {
  return centuriesSinceJ2000(epochMs + DELTA_T_SECONDS * 1000);
}
const poly = (T: number, c: readonly number[]): number => c.reduceRight((acc, k) => acc * T + k, 0);

/** Mean longitude of the Moon's ascending node, degrees. */
function nodeDeg(T: number): number {
  return norm360(poly(T, [125.0445479, -1934.1362891, 0.0020754, 1 / 467441, -1 / 60616000]));
}

function meanObliquityDeg(T: number): number {
  return 23.4392911 - 0.0130042 * T;
}

/** Nutation in longitude and obliquity, degrees (Meeus 22, low accuracy: about 0.5 arcsec). */
function nutation(T: number): { dpsiDeg: number; depsDeg: number } {
  const om = nodeDeg(T) * DEG;
  const ls = (280.4665 + 36000.7698 * T) * DEG;
  const lm = (218.3165 + 481267.8813 * T) * DEG;
  const dpsi = -17.2 * Math.sin(om) - 1.32 * Math.sin(2 * ls) - 0.23 * Math.sin(2 * lm) + 0.21 * Math.sin(2 * om);
  const deps = 9.2 * Math.cos(om) + 0.57 * Math.cos(2 * ls) + 0.1 * Math.cos(2 * lm) - 0.09 * Math.cos(2 * om);
  return { dpsiDeg: dpsi / 3600, depsDeg: deps / 3600 };
}

interface MoonEcliptic {
  lonDeg: number; // mean equinox of date, no nutation
  latDeg: number;
  distanceKm: number;
}

function moonEcliptic(T: number): MoonEcliptic {
  const Lp = norm360(poly(T, [218.3164477, 481267.88123421, -0.0015786, 1 / 538841, -1 / 65194000]));
  const D = norm360(poly(T, [297.8501921, 445267.1114034, -0.0018819, 1 / 545868, -1 / 113065000])) * DEG;
  const M = norm360(poly(T, [357.5291092, 35999.0502909, -0.0001536, 1 / 24490000])) * DEG;
  const Mp = norm360(poly(T, [134.9633964, 477198.8675055, 0.0087414, 1 / 69699, -1 / 14712000])) * DEG;
  const F = norm360(poly(T, [93.272095, 483202.0175233, -0.0036539, -1 / 3526000, 1 / 863310000])) * DEG;
  const A1 = (119.75 + 131.849 * T) * DEG;
  const A2 = (53.09 + 479264.29 * T) * DEG;
  const A3 = (313.45 + 481266.484 * T) * DEG;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const Lr = Lp * DEG;
  let sl = 3958 * Math.sin(A1) + 1962 * Math.sin(Lr - F) + 318 * Math.sin(A2);
  let sr = 0;
  let sb = -2235 * Math.sin(Lr) + 382 * Math.sin(A3) + 175 * Math.sin(A1 - F) + 175 * Math.sin(A1 + F) + 127 * Math.sin(Lr - Mp) - 115 * Math.sin(Lr + Mp);
  for (const [d, m, mp, f, l, r] of TABLE_47A) {
    const arg = d * D + m * M + mp * Mp + f * F;
    const e = m === 0 ? 1 : Math.abs(m) === 1 ? E : E * E;
    sl += l * e * Math.sin(arg);
    sr += r * e * Math.cos(arg);
  }
  for (const [d, m, mp, f, b] of TABLE_47B) {
    const arg = d * D + m * M + mp * Mp + f * F;
    const e = m === 0 ? 1 : Math.abs(m) === 1 ? E : E * E;
    sb += b * e * Math.sin(arg);
  }
  return { lonDeg: norm360(Lp + sl / 1e6), latDeg: sb / 1e6, distanceKm: 385000.56 + sr / 1000 };
}

/** Apparent geocentric position of date (nutation included, light time and aberration not), distance Earth centre to Moon centre. */
export function moonEquatorial(epochMs: number): { raDeg: number; decDeg: number; distanceKm: number } {
  const T = centuriesTT(epochMs);
  const m = moonEcliptic(T);
  const { dpsiDeg, depsDeg } = nutation(T);
  const lam = (m.lonDeg + dpsiDeg) * DEG;
  const beta = m.latDeg * DEG;
  const eps = (meanObliquityDeg(T) + depsDeg) * DEG;
  const ra = Math.atan2(Math.sin(lam) * Math.cos(eps) - Math.tan(beta) * Math.sin(eps), Math.cos(lam));
  const dec = Math.asin(Math.sin(beta) * Math.cos(eps) + Math.cos(beta) * Math.sin(eps) * Math.sin(lam));
  return { raDeg: norm360(ra * RAD), decDeg: dec * RAD, distanceKm: m.distanceKm };
}

export interface MoonEclipticFull {
  /** Apparent geocentric ecliptic longitude of date (nutation in longitude included) and latitude, degrees. */
  lonDeg: number;
  latDeg: number;
  distanceKm: number;
  /** Mean longitude of the Moon (Meeus 47.1) and mean longitude of the ascending node, degrees, equinox of date. */
  meanLonDeg: number;
  ascendingNodeDeg: number;
  /** True obliquity of the ecliptic (mean plus nutation), degrees. */
  trueObliquityDeg: number;
}
/** The Moon's ecliptic position and the elements the Relative to... demo draws (src/core/relative.ts): the same series as moonEquatorial, before it is turned into right ascension and declination. */
export function moonEclipticFull(epochMs: number): MoonEclipticFull {
  const T = centuriesTT(epochMs);
  const m = moonEcliptic(T);
  const { dpsiDeg, depsDeg } = nutation(T);
  return {
    lonDeg: norm360(m.lonDeg + dpsiDeg),
    latDeg: m.latDeg,
    distanceKm: m.distanceKm,
    meanLonDeg: norm360(poly(T, [218.3164477, 481267.88123421, -0.0015786, 1 / 538841, -1 / 65194000])),
    ascendingNodeDeg: nodeDeg(T),
    trueObliquityDeg: meanObliquityDeg(T) + depsDeg,
  };
}

/** Lunar north, equatorial of date: the Cassini-state pole (ARCHITECTURE 6.3.2). */
export function moonPoleEquatorial(epochMs: number): { raDeg: number; decDeg: number } {
  const v = poleVector(epochMs);
  return { raDeg: norm360(Math.atan2(v[1], v[0]) * RAD), decDeg: Math.asin(v[2]) * RAD };
}

function poleVector(epochMs: number): V {
  const T = centuriesTT(epochMs);
  const I = MOON_NODE_TILT_DEG * DEG;
  const om = nodeDeg(T) * DEG;
  const eps = meanObliquityDeg(T) * DEG;
  const x = -Math.sin(I) * Math.sin(om);
  const y = Math.sin(I) * Math.cos(om);
  const z = Math.cos(I);
  return unit([x, y * Math.cos(eps) - z * Math.sin(eps), y * Math.sin(eps) + z * Math.cos(eps)]);
}

/** Scene axes (Y north, lon 0 faces +z, 90E faces +x): Earth-fixed, so the direction is d(ra - GMST, dec). Unit vector. */
export function moonSceneDirection(epochMs: number): Vec3 {
  const m = moonEquatorial(epochMs);
  return globePoint(m.decDeg, m.raDeg - gmstDeg(epochMs));
}

export function moonScenePole(epochMs: number): Vec3 {
  const p = moonPoleEquatorial(epochMs);
  return globePoint(p.decDeg, p.raDeg - gmstDeg(epochMs));
}

/* ------------------------------------------------------------------ the sight frame */
interface SightFrame {
  right: V;
  up: V;
  toward: V; // z: back along the line of sight, toward the observer
}

/** Builds the sight frame from the unit direction observer -> Moon and the observer's zenith. `fallbackUp` is used at the exact zenith. */
function sightFrame(m: V, zenith: V, fallbackUp: V): SightFrame {
  let up: V = sub(zenith, scale(m, dot(zenith, m)));
  if (len(up) < 1e-6) up = sub(fallbackUp, scale(m, dot(fallbackUp, m))); // |U.m| > 0.999999: Moon at the zenith or nadir, "up" is undefined
  up = unit(up);
  return { right: cross(m, up), up, toward: scale(m, -1) };
}

const toSight = (f: SightFrame, v: V): Vec3 => [dot(v, f.right), dot(v, f.up), dot(v, f.toward)];

function rollOf(north: Vec3): number {
  return Math.atan2(north[0], north[1]) * RAD;
}

/* ------------------------------------------------------------------ globe model */
interface ObserverEq {
  zenith: V;
  northHorizon: V;
  east: V;
  position: V; // km, equatorial of date, observer on the spheroid at sea level
  lstDeg: number;
}

function observerEq(obs: LatLon, epochMs: number): ObserverEq {
  const lst = norm360(gmstDeg(epochMs) + obs.lon) * DEG;
  const phi = obs.lat * DEG;
  const u = Math.atan(0.99664719 * Math.tan(phi));
  const rhoSin = 0.99664719 * Math.sin(u);
  const rhoCos = Math.cos(u);
  return {
    zenith: [Math.cos(phi) * Math.cos(lst), Math.cos(phi) * Math.sin(lst), Math.sin(phi)],
    northHorizon: [-Math.sin(phi) * Math.cos(lst), -Math.sin(phi) * Math.sin(lst), Math.cos(phi)],
    east: [-Math.sin(lst), Math.cos(lst), 0],
    position: [EARTH_EQUATORIAL_RADIUS_KM * rhoCos * Math.cos(lst), EARTH_EQUATORIAL_RADIUS_KM * rhoCos * Math.sin(lst), EARTH_EQUATORIAL_RADIUS_KM * rhoSin],
    lstDeg: lst * RAD,
  };
}

function azOf(dir: V, o: ObserverEq): number {
  return norm360(Math.atan2(dot(dir, o.east), dot(dir, o.northHorizon)) * RAD);
}

/** Globe model: everything the observer sees (altitude, azimuth, distance, tilt, phase) from the TOPOCENTRIC direction, parallax applied. */
export function moonView(obs: LatLon, epochMs: number): MoonView {
  const geo = moonEquatorial(epochMs);
  const o = observerEq(obs, epochMs);
  const mHat = eqUnit(geo.raDeg, geo.decDeg);
  const moonPos = scale(mHat, geo.distanceKm);
  const topo = sub(moonPos, o.position);
  const topoDist = len(topo);
  const topoHat = scale(topo, 1 / topoDist);

  const f = sightFrame(topoHat, o.zenith, o.northHorizon);
  const north = toSight(f, poleVector(epochMs));
  const s = sunEquatorial(epochMs);
  const sunPos = scale(eqUnit(s.raDeg, s.decDeg), s.distanceAu * KM_PER_AU);
  const sunDir = unit(sub(sunPos, moonPos));
  const sun = toSight(f, sunDir);
  return {
    altDeg: Math.asin(Math.max(-1, Math.min(1, dot(topoHat, o.zenith)))) * RAD,
    azDeg: azOf(topoHat, o),
    distanceKm: topoDist,
    angularDiameterDeg: 2 * Math.atan(MOON_RADIUS_KM / topoDist) * RAD,
    north,
    face: [0, 0, 1], // sub-observer point by definition: libration ignored
    sun,
    rollDeg: rollOf(north),
    faceOffsetDeg: 0,
    illuminatedFraction: (1 + sun[2]) / 2,
  };
}

/**
 * The observer's sight frame on the Moon, in the same equatorial-of-date axes as `moonEquatorial` (Demo 6, the lunar eclipse). `right`, `up` and `toward` are exactly the ones
 * `moonView` uses to build its `north`, `sun` and `rollDeg`, so anything projected through them (the Earth's shadow, in `eclipse.ts`) is rotated the same way as the Moon's
 * face. `moonKm` is the geocentric vector to the Moon's centre, `topoKm` the observer-to-Moon vector.
 */
export function moonSightAxes(obs: LatLon, epochMs: number): { right: Vec3; up: Vec3; toward: Vec3; moonKm: Vec3; topoKm: Vec3 } {
  const geo = moonEquatorial(epochMs);
  const o = observerEq(obs, epochMs);
  const moonPos = scale(eqUnit(geo.raDeg, geo.decDeg), geo.distanceKm);
  const topo = sub(moonPos, o.position);
  const f = sightFrame(unit(topo), o.zenith, o.northHorizon);
  return { right: f.right, up: f.up, toward: f.toward, moonKm: moonPos, topoKm: topo };
}

/** Illuminated fraction of the disc as seen from the Earth's centre (what Horizons' "Illu%" is). The observer's own value differs by under 1 percentage point. */
export function moonIlluminatedFractionGeocentric(epochMs: number): number {
  const geo = moonEquatorial(epochMs);
  const mHat = eqUnit(geo.raDeg, geo.decDeg);
  const s = sunEquatorial(epochMs);
  const sunPos = scale(eqUnit(s.raDeg, s.decDeg), s.distanceAu * KM_PER_AU);
  const toSun = unit(sub(sunPos, scale(mHat, geo.distanceKm)));
  return (1 - dot(toSun, mHat)) / 2;
}

/**
 * Position angle of the lunar axis, east of celestial north, degrees 0..360 (Meeus ch. 53's P; Horizons' NP.ang).
 * With an observer it is the topocentric one Horizons reports; without, the geocentric one (differs by up to about 0.5 degrees).
 */
export function moonPositionAngleDeg(epochMs: number, obs?: LatLon): number {
  const geo = moonEquatorial(epochMs);
  let m = eqUnit(geo.raDeg, geo.decDeg);
  if (obs) m = unit(sub(scale(m, geo.distanceKm), observerEq(obs, epochMs).position));
  const pole: V = [0, 0, 1];
  const northSky = unit(sub(pole, scale(m, dot(pole, m))));
  const eastSky = unit(cross(pole, m));
  const n = poleVector(epochMs);
  return norm360(Math.atan2(dot(n, eastSky), dot(n, northSky)) * RAD);
}

/** The parallactic angle q (angle at the Moon between celestial north and the zenith, positive west of the meridian), degrees, topocentric Moon. */
export function moonParallacticAngleDeg(obs: LatLon, epochMs: number): number {
  const geo = moonEquatorial(epochMs);
  const o = observerEq(obs, epochMs);
  const t = sub(scale(eqUnit(geo.raDeg, geo.decDeg), geo.distanceKm), o.position);
  const ra = Math.atan2(t[1], t[0]) * RAD;
  const dec = Math.asin(t[2] / len(t)) * RAD;
  const H = (o.lstDeg - ra) * DEG;
  const phi = obs.lat * DEG;
  const d = dec * DEG;
  return Math.atan2(Math.sin(H), Math.tan(phi) * Math.cos(d) - Math.sin(d) * Math.cos(H)) * RAD;
}

/** The textbook closed form, rollDeg = q - P, kept as an independent check of the vector rule (they agree to about 0.01 degrees). */
export function moonRollClosedFormDeg(obs: LatLon, epochMs: number): number {
  return norm180(moonParallacticAngleDeg(obs, epochMs) - moonPositionAngleDeg(epochMs, obs));
}

/* ------------------------------------------------------------------ flat model */
const R_KM = 6371.0088; // EARTH_RADIUS_KM, scene unit

/** Ground point under the Moon: the stars' rule, (dec, ra - GMST), through the disc map. */
export function moonGroundPoint(epochMs: number): LatLon {
  const m = moonEquatorial(epochMs);
  return { lat: m.decDeg, lon: norm180(m.raDeg - gmstDeg(epochMs)) };
}

/** Scene position of the flat-model Moon: the ground point on the disc plus moonHeightKm straight up. */
export function flatMoonPosition(epochMs: number, params: FlatParams): Vec3 {
  const p = resolveMoonParams(params);
  const g = moonGroundPoint(epochMs);
  const d = flatGround(params).point(g.lat, g.lon); // the sub-point rule on the chosen map (flat-ground.ts)
  return [d[0], p.moonHeightKm / R_KM, d[2]];
}

/**
 * The flat model through the same sight-frame code as the globe. Explicit ground points under the Moon and the sun, for golden tests and previews.
 * Body axes are stated assumptions (MoonFaceRule), shown in Model parameters:
 *  - 'down':   face axis = straight down (-Y); lunar north = horizontal, toward the disc centre.
 *  - 'inward': face axis = horizontal toward the disc centre; lunar north = +Y.
 * Libration, refraction and any rule for the Moon dropping out of view are not modelled.
 */
export function flatMoonViewFor(obs: LatLon, moonGround: LatLon, sunGround: LatLon, params: FlatParams, lock?: LatLon | null): MoonView {
  const p = resolveMoonParams(params);
  const gr = flatGround(params); // the chosen map and its scale (flat-ground.ts): only the map scales, the heights stay in km
  const O = gr.point(obs.lat, obs.lon) as V; // y = 0
  const g = gr.point(moonGround.lat, moonGround.lon);
  const M: V = [g[0], p.moonHeightKm / R_KM, g[2]];
  const sg = gr.point(sunGround.lat, sunGround.lon);
  const sunH = (params.sunHeightKm ?? FLAT_BODY_HEIGHT_KM) / R_KM;
  const S: V = [sg[0], sunH, sg[2]];

  const relRaw = sub(M, O);
  const rel: V = [gr.wrapDx(relRaw[0]), relRaw[1], relRaw[2]]; // the rectangle repeats east-west: the nearest copy of the Moon is the one in view
  const distKm = len(rel) * R_KM;
  const m = unit(rel);
  // The observer's frame on the disc: up = +Y, north = toward the disc centre.
  const up: V = [0, 1, 0];
  const northH: V = gr.northAt(obs.lat, obs.lon) as V; // toward the centre on the disc maps (at the pole itself any horizontal direction will do; -Z), the map's own north elsewhere
  const eastH: V = cross(northH, up);
  const f = sightFrame(m, up, northH);

  const inwardH: V = gr.northAt(moonGround.lat, moonGround.lon) as V; // horizontal, from the Moon toward the disc centre (the face rules are defined on the monopole)
  let northBody: V = p.moonFace === "down" ? inwardH : [0, 1, 0];
  let faceBody: V = p.moonFace === "down" ? [0, -1, 0] : inwardH;
  if (lock) {
    const ax = lockedBodyAxes(lock, M, moonGround, sunGround, params);
    northBody = ax.north;
    faceBody = ax.face;
  }

  const north = toSight(f, northBody);
  const face = toSight(f, faceBody);
  const sunDir = unit(sub(S, M));
  const sun = toSight(f, sunDir);
  return {
    altDeg: Math.asin(Math.max(-1, Math.min(1, m[1]))) * RAD,
    azDeg: norm360(Math.atan2(dot(m, eastH), dot(m, northH)) * RAD),
    distanceKm: distKm,
    angularDiameterDeg: 2 * Math.atan(p.moonDiameterKm / 2 / distKm) * RAD,
    north,
    face,
    sun,
    rollDeg: rollOf(north),
    faceOffsetDeg: Math.acos(Math.max(-1, Math.min(1, face[2]))) * RAD,
    illuminatedFraction: (1 + sun[2]) / 2,
  };
}

/** The flat model at a given instant: the Moon over (dec, ra - GMST), the sun over the sub-solar point. `lock`: see lockedBodyAxes. */
export function flatMoonView(obs: LatLon, epochMs: number, params: FlatParams, lock?: LatLon | null): MoonView {
  return flatMoonViewFor(obs, moonGroundPoint(epochMs), subsolarPoint(epochMs), params, lock);
}

/**
 * "Lock the Moon's face to a place" (Demo 3, round 4; a what-if, ARCHITECTURE 6.3.12). Flat model only. The Moon sphere is turned so the middle of its
 * near-side face points at the chosen ground point (straight from the Moon to that point), and its lunar north is set so that an observer standing AT
 * that point sees exactly the tilt (rollDeg) the flat model's own rule gives them there. Every other observer then sees the same sphere from where they
 * stand: the face is turned away or foreshortened, and the limb and far side show. Axes are in the disc's scene frame (y up), like flatMoonPosition.
 */
function lockedBodyAxes(lock: LatLon, M: V, moonGround: LatLon, sunGround: LatLon, params: FlatParams): { north: V; face: V } {
  const gr = flatGround(params);
  const L = gr.point(lock.lat, lock.lon) as V; // y = 0
  const face = unit(sub(L, M));
  const m = scale(face, -1); // from the lock place to the Moon
  const northH: V = gr.northAt(lock.lat, lock.lon) as V;
  const f = sightFrame(m, [0, 1, 0], northH);
  const own = flatMoonViewFor(lock, moonGround, sunGround, params); // the unlocked flat view from the lock place: its roll is kept
  const rho = own.rollDeg * DEG;
  const north: V = [f.right[0] * Math.sin(rho) + f.up[0] * Math.cos(rho), f.right[1] * Math.sin(rho) + f.up[1] * Math.cos(rho), f.right[2] * Math.sin(rho) + f.up[2] * Math.cos(rho)];
  return { north, face };
}

/** Body axes (lunar north, middle of the near-side face) of the flat Moon locked on `lock`, at this instant, in the disc's scene frame. For orienting the sphere in the outside view. */
export function flatMoonLockAxesAt(lock: LatLon, epochMs: number, params: FlatParams): { north: Vec3; face: Vec3 } {
  const g = moonGroundPoint(epochMs);
  const p = resolveMoonParams(params);
  const d = flatGround(params).point(g.lat, g.lon);
  const M: V = [d[0], p.moonHeightKm / R_KM, d[2]];
  return lockedBodyAxes(lock, M, g, subsolarPoint(epochMs), params);
}

/**
 * Share of the DISC you see that is far side, 0 to 1, for a sphere whose near-side face axis is `faceOffsetDeg` from your line of sight.
 * The boundary between near and far side is a great circle whose normal is the face axis; it projects to an ellipse with semi-minor axis |cos(offset)|,
 * so the near side covers (1 + cos(offset)) / 2 of the disc. 0 at face-on, 0.5 at edge-on, 1 when the face points directly away.
 */
export const farSideShare = (faceOffsetDeg: number): number => (1 - Math.cos(faceOffsetDeg * DEG)) / 2;

/* ------------------------------------------------------------------ hiding the Moon behind the Earth */
const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

function distanceFromOriginToSegment(a: V, b: V): number {
  const d = sub(b, a);
  const dd = dot(d, d);
  const t = dd === 0 ? 0 : Math.max(0, Math.min(1, -dot(a, d) / dd));
  return len([a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t]);
}

/**
 * How much of the segment a -> b (camera to Moon) is hidden by the Earth, 0..1, blended by morph (0 = globe, 1 = disc).
 * Globe: the unit sphere (a smooth ramp over 4% of the radius at the limb, so a Moon crossing the edge does not flicker).
 * Disc: the plane y = 0 inside radius PI (the same ramp at the rim).
 */
const rampOut = (v: number, edge: number): number => 1 - smoothstep(edge - 0.05, edge + 0.05, v);

/**
 * How much of the plane y = 0 is there at (x, z) on this map, 0..1: 1 inside the map's edge, 0 outside, the same 0.05 ramp at the edge. The edge is the registry's (flat-models.extent):
 * a disc of radius pi k (the monopole), two discs (bi-polar), a rectangle (Pac-Man), or none at all (the infinite plane: always 1).
 */
export function mapCoverage(x: number, z: number, model: FlatModelId, s: number): number {
  const e = FLAT_MODELS[model].extent(s);
  switch (e.kind) {
    case "open":
      return 1;
    case "disc":
      return rampOut(Math.hypot(x, z), e.radius);
    case "two-discs":
      return Math.max(rampOut(Math.hypot(x - e.centres[0], z), e.radius), rampOut(Math.hypot(x - e.centres[1], z), e.radius));
    case "strip":
      return Math.min(rampOut(Math.abs(x), e.halfWidth), rampOut(Math.abs(z), e.halfDepth));
  }
}

export function earthOcclusion(a: Vec3, b: Vec3, morph: number, discK = 1, model: FlatModelId = "monopole"): number {
  const globe = 1 - smoothstep(0.98, 1.02, distanceFromOriginToSegment(a, b));
  let disc = 0;
  const ya = a[1];
  const yb = b[1];
  if ((ya <= 0 && yb >= 0 && ya !== yb) || (ya >= 0 && yb <= 0 && ya !== yb)) {
    const t = ya / (ya - yb);
    const x = a[0] + (b[0] - a[0]) * t;
    const z = a[2] + (b[2] - a[2]) * t;
    disc = mapCoverage(x, z, model, discK); // the map's edge: the rim k * pi on the monopole (the disc scale), the other maps' own (6.11.9)
  }
  const k = Math.max(0, Math.min(1, morph));
  return (1 - k) * globe + k * disc;
}

/* ------------------------------------------------------------------ "find a good time" for the drift */
const PATH_SAMPLES = 24;

/**
 * First hour boundary at or after fromMs, within spanDays, at which the globe-model Moon is above minAltDeg (default 5) at every point of the
 * great circle a -> b (topocentric, with parallax). Hourly steps. null if none.
 */
export function findMoonUpTime(a: LatLon, b: LatLon, fromMs: number, spanDays: number, minAltDeg = 5): number | null {
  const path: LatLon[] = [];
  for (let i = 0; i <= PATH_SAMPLES; i++) path.push(greatCircle(a, b, i / PATH_SAMPLES));
  const start = Math.ceil(fromMs / MS_PER_HOUR) * MS_PER_HOUR;
  const end = fromMs + spanDays * 24 * MS_PER_HOUR;
  const sinMin = Math.sin(minAltDeg * DEG);
  for (let t = start; t <= end; t += MS_PER_HOUR) {
    const geo = moonEquatorial(t);
    const mPos = scale(eqUnit(geo.raDeg, geo.decDeg), geo.distanceKm);
    const gmst = gmstDeg(t);
    let ok = true;
    for (const p of path) {
      const lst = (gmst + p.lon) * DEG;
      const phi = p.lat * DEG;
      const u = Math.atan(0.99664719 * Math.tan(phi));
      const rc = EARTH_EQUATORIAL_RADIUS_KM * Math.cos(u);
      const rz = EARTH_EQUATORIAL_RADIUS_KM * 0.99664719 * Math.sin(u);
      const topo: V = [mPos[0] - rc * Math.cos(lst), mPos[1] - rc * Math.sin(lst), mPos[2] - rz];
      const sinAlt = (topo[0] * Math.cos(phi) * Math.cos(lst) + topo[1] * Math.cos(phi) * Math.sin(lst) + topo[2] * Math.sin(phi)) / len(topo);
      if (sinAlt < sinMin) {
        ok = false;
        break;
      }
    }
    if (ok) return t;
  }
  return null;
}

/* ------------------------------------------------------------------ what cameras record */
/**
 * What a camera records for the Moon's apparent size. NASA Moon Fact Sheet (NSSDCA, page last updated 11 January 2024, read 2026-12-17):
 * "Apparent diameter (seconds of arc) 1896" for the mean values at opposition, and a distance that "roughly ranges from 357,000 km to 407,000 km".
 * The mean is the page's number; the range is OUR arithmetic from the page's distance range and the Moon's radius (1737.4 km).
 */
const apparentDeg = (distanceKm: number): number => 2 * Math.atan(MOON_RADIUS_KM / distanceKm) * RAD;
export const OBSERVED_MOON_DIAMETER = Object.freeze({
  meanDeg: 1896 / 3600,
  minDeg: apparentDeg(407_000),
  maxDeg: apparentDeg(357_000),
  source: "NASA Moon Fact Sheet (NSSDCA), apparent diameter from Earth",
  url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html",
});
export const OBSERVED_MOON_DIAMETER_DEG = OBSERVED_MOON_DIAMETER.meanDeg;
