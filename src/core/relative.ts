// "Relative to..." (Demo 10): the angles between the Sun, the Earth, the Moon and the stars, and the five frames that hold one of them still.
// Pure TypeScript, no three.js, no DOM. docs/RELATIVE-DATA.md has every figure and its source; claims are in relative-sources.ts.
//
// ONE set of positions, five cameras. Every position is first computed in G: the geocentric ecliptic of date (origin the Earth's centre, x toward the March equinox, z toward the ecliptic's north pole),
// from the Sun and Moon series already used by the other demos (astro.ts, moon.ts). A frame is then only a rotation (and a shift of origin) of G, so the angle between any two directions is the SAME
// number in every frame: that is the property the tests lean on. The frames:
//   stars  origin the Earth's centre, axes fixed among the stars (G itself).
//   sun    origin the Sun, same fixed axes: the Earth goes round and its axis keeps its direction.
//   earth  origin the Earth's centre, axes fixed to the ground (z the axis, x the Greenwich meridian): the sky turns once a day.
//   you    origin the observer, axes east, north, up: the sky dome.
//   moon   origin the Moon, axes fixed to the Moon (x toward the Earth's mean position, z the Moon's axis): the Earth hangs nearly still.
// The Earth is a sphere of the mean radius here (the observer is 6,371.0088 km from the centre), which moves a direction by under 0.2 degree (the Moon's parallax difference is not drawn).
import type { LatLon, Vec3 } from "../contracts/core";
import { sunAltAz, sunFull } from "./astro";
import { EARTH_RADIUS_KM, DEG, RAD, norm180, norm360 } from "./geo";
import { moonEclipticFull } from "./moon";
import { MS_PER_DAY, MS_PER_HOUR, centuriesSinceJ2000 } from "./time";

/* ------------------------------------------------------------------ constants (every one has a claim in relative-sources.ts) */

export const KM_PER_AU = 149_597_870.7; // IAU 2012 B2, exactly 149,597,870,700 m (rel.au)
/** Figures the demo states. `claim` names the register entry that carries the source and the quote. */
export const RELATIVE_CONSTANTS = Object.freeze({
  /** IAU 2006 mean obliquity at J2000.0, degrees (84381.406 arcseconds), rel.obliquity.iau. */
  obliquityJ2000Deg: 84381.406 / 3600,
  /** NASA's rounded figure for the same angle, rel.obliquity.nasa. */
  obliquityNasaDeg: 23.44,
  /** Mean inclination of the Moon's orbit to the ecliptic, rel.moon.incl. The instantaneous value wobbles by about 0.15 degree. */
  moonInclinationDeg: 5.145,
  /** The Moon's axis to the ecliptic's axis (rel.moon.axis) and to its orbit's axis (6.687, rel.moon.axis.orbit; NASA rounds it to 6.68). */
  moonAxisToEclipticDeg: 1.5424,
  moonAxisToOrbitDeg: 6.687,
  /** Earth's orbital eccentricity, rel.earth.ecc. */
  earthEccentricity: 0.0167,
  /** The Moon's node goes round once in 6,793.48 days against the stars (rel.moon.node; 18.61 years against the equinox, rel.moon.node.wp). */
  moonNodePeriodStarsDays: 6793.48,
  /** The tropical year, days (rel.year.tropical). */
  tropicalYearDays: 365.242,
  /** The Moon's sidereal period and rotation: both 27.3217 days (655.720 h), rel.moon.period, rel.moon.rotation. */
  moonSiderealDays: 27.3217,
  /** Solar eclipse limits: the Sun within this many degrees of a node at new moon (rel.eclipse.limit: about 17, from 15.39 to 18.59). */
  solarEclipseLimitDeg: { certain: 15.39, typical: 17, possible: 18.59 },
  /** Lunar eclipse limits (NASA lunar periodicity page: about 17, ranging 15.3 to 17.1), the same kind of footnote. */
  lunarEclipseLimitDeg: { certain: 15.3, typical: 17, possible: 17.1 },
});

/** The Moon's node goes round once, with respect to the equinox, in this many Julian years (Meeus 47: 1934.1362891 degrees a century). */
export const NODAL_PERIOD_YEARS = 360 / (1934.1362891 / 100);

/** The three spans of the time scrubber (ARCHITECTURE 6.14): a day, a tropical year, one turn of the Moon's nodes (18.6 years). */
export const TIME_SPANS = Object.freeze({
  day: { label: "A day", ms: MS_PER_DAY },
  year: { label: "A year", ms: RELATIVE_CONSTANTS.tropicalYearDays * MS_PER_DAY },
  nodal: { label: "18.6 years", ms: NODAL_PERIOD_YEARS * 365.25 * MS_PER_DAY },
});
export type TimeSpanId = keyof typeof TIME_SPANS;

/** The true sizes and distances, in km, for the "True scale" switch (claims: globe.sun.radius, globe.earth.mean, globe.moon.radius, globe.moon.distance, rel.au, rel.sun.ratio). */
export const TRUE_SCALE = Object.freeze({
  sunRadiusKm: 695_700,
  earthRadiusKm: EARTH_RADIUS_KM,
  moonRadiusKm: 1737.4,
  moonMeanDistanceKm: 384_400,
  sunMeanDistanceKm: KM_PER_AU,
  sunWidthInEarths: 695_700 / EARTH_RADIUS_KM,
  sunDistanceInEarthRadii: KM_PER_AU / EARTH_RADIUS_KM,
  moonDistanceInEarthRadii: 384_400 / EARTH_RADIUS_KM,
  moonWidthInEarths: 1737.4 / EARTH_RADIUS_KM,
});

/* ------------------------------------------------------------------ small vector helpers */
type V = readonly [number, number, number];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const len = (a: V): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V): V => { const l = len(a); return l === 0 ? [0, 0, 1] : [a[0] / l, a[1] / l, a[2] / l]; };
/** The angle between two directions, degrees (0 to 180). */
export const angleBetweenDeg = (a: Vec3, b: Vec3): number => Math.atan2(len(cross(a, b)), dot(a, b)) * RAD;
const spherical = (lonDeg: number, latDeg: number): V => [Math.cos(latDeg * DEG) * Math.cos(lonDeg * DEG), Math.cos(latDeg * DEG) * Math.sin(lonDeg * DEG), Math.sin(latDeg * DEG)];
/** Equatorial of date to ecliptic of date (a turn about x by the obliquity). */
const eqToEcl = (v: V, epsDeg: number): V => { const c = Math.cos(epsDeg * DEG), s = Math.sin(epsDeg * DEG); return [v[0], v[1] * c + v[2] * s, -v[1] * s + v[2] * c]; };

/* ------------------------------------------------------------------ the Earth: tilt, orbit, seasons */

/** The IAU 2006 mean obliquity of the ecliptic, degrees, for an instant (Kaplan 2005, formula 5.12; T in centuries from J2000, terms in arcseconds). */
export function obliquityDeg(epochMs: number): number {
  const T = centuriesSinceJ2000(epochMs);
  const a = 84381.406 - 46.836769 * T - 0.0001831 * T ** 2 + 0.0020034 * T ** 3 - 0.000000576 * T ** 4 - 0.0000000434 * T ** 5;
  return a / 3600;
}
/** The Sun-and-Moon series' true obliquity (mean plus nutation): the angle the scene uses, so the Sun's declination from the scene is the one the other demos show. */
function trueObliquityDeg(epochMs: number): number {
  const m = moonEclipticFull(epochMs);
  const T = centuriesSinceJ2000(epochMs);
  const meanMeeus = 23.4392911 - 0.0130042 * T;
  return obliquityDeg(epochMs) + (m.trueObliquityDeg - meanMeeus);
}

export interface SunState {
  epochMs: number;
  /** Apparent ecliptic longitude of the Sun seen from the Earth, and of the Earth seen from the Sun (180 degrees on). */
  sunLonDeg: number;
  earthLonDeg: number;
  distanceAu: number;
  distanceKm: number;
  declinationDeg: number;
  raDeg: number;
  /** Apparent minus mean solar time, minutes. */
  eotMin: number;
  /** How far the Earth's north axis leans toward the Sun, degrees: the declination (negative: away, toward the south). */
  leanTowardSunDeg: number;
  /** True obliquity used by the scene, degrees. */
  obliquityDeg: number;
}
export function sunState(epochMs: number): SunState {
  const s = sunFull(epochMs);
  return {
    epochMs, sunLonDeg: s.eclipticLonDeg, earthLonDeg: norm360(s.eclipticLonDeg + 180), distanceAu: s.distanceAu, distanceKm: s.distanceAu * KM_PER_AU,
    declinationDeg: s.decDeg, raDeg: s.raDeg, eotMin: s.equationOfTimeMin, leanTowardSunDeg: s.decDeg, obliquityDeg: trueObliquityDeg(epochMs),
  };
}

/** The time of the Earth's nearest and farthest points from the Sun in the calendar year (minimum and maximum of the Sun's distance, golden-section search). */
export function apsides(year: number): { perihelionMs: number; aphelionMs: number } {
  const find = (from: number, to: number, sign: 1 | -1): number => {
    const f = (t: number): number => sign * sunFull(t).distanceAu;
    const g = (Math.sqrt(5) - 1) / 2;
    let a = from, b = to, c = b - g * (b - a), d = a + g * (b - a);
    while (b - a > 60_000) { if (f(c) < f(d)) b = d; else a = c; c = b - g * (b - a); d = a + g * (b - a); }
    return (a + b) / 2;
  };
  return { perihelionMs: find(Date.UTC(year, 0, 1), Date.UTC(year, 0, 12), 1), aphelionMs: find(Date.UTC(year, 5, 25), Date.UTC(year, 6, 15), -1) };
}

/** The Sun's height at local noon at a latitude, degrees: 90 minus the difference of latitude and declination (Meeus 13.6 with the hour angle zero). Above 90 means the Sun is past the zenith: the height is then 180 minus this. */
export const noonAltitudeFormulaDeg = (latDeg: number, decDeg: number): number => 90 - Math.abs(latDeg - decDeg);

/** The Sun at the highest point of the day on the local mean-time date of `epochMs` at the observer (found by search on the same Sun the sky uses), not by the formula. */
export function noonSun(obs: LatLon, epochMs: number): { epochMs: number; altDeg: number; azDeg: number } {
  const day = Math.floor((epochMs + (obs.lon / 15) * MS_PER_HOUR) / MS_PER_DAY);
  const mean = day * MS_PER_DAY + 12 * MS_PER_HOUR - (obs.lon / 15) * MS_PER_HOUR;
  const alt = (t: number): number => sunAltAz(obs, t).altDeg;
  let a = mean - 3 * MS_PER_HOUR, b = mean + 3 * MS_PER_HOUR;
  const g = (Math.sqrt(5) - 1) / 2;
  let c = b - g * (b - a), d = a + g * (b - a);
  while (b - a > 1000) { if (alt(c) > alt(d)) b = d; else a = c; c = b - g * (b - a); d = a + g * (b - a); }
  const t = (a + b) / 2, p = sunAltAz(obs, t);
  return { epochMs: t, altDeg: p.altDeg, azDeg: p.azDeg };
}

/* ------------------------------------------------------------------ the Moon: orbit, nodes, axis */

export interface MoonState {
  epochMs: number;
  lonDeg: number;
  latDeg: number;
  distanceKm: number;
  /** Longitude of the ascending node (mean), degrees. */
  nodeDeg: number;
  /** How far the Moon is along its orbit from the ascending node, degrees (0 at the node going north, 90 at its northmost point). */
  argumentOfLatitudeDeg: number;
  /** Elongation from the Sun, degrees east (0 new, 180 full). */
  elongationDeg: number;
  /** The tilt of the Moon's orbit plane to the Earth's equator, degrees (mean inclination, mean node): 18.3 to 28.6. */
  orbitToEquatorDeg: number;
}

/** The unit normal of the Moon's mean orbit plane in G (ecliptic of date): the ecliptic's north tilted by I away from the ascending node's longitude plus 90 degrees. */
export function moonOrbitNormal(nodeDeg: number, inclinationDeg = RELATIVE_CONSTANTS.moonInclinationDeg): V {
  const i = inclinationDeg * DEG, o = nodeDeg * DEG;
  return [Math.sin(i) * Math.sin(o), -Math.sin(i) * Math.cos(o), Math.cos(i)];
}
/** The Moon's spin axis (lunar north) in G: the Cassini pole, 1.5424 degrees from the ecliptic's north, on the side of longitude node + 90 degrees (Meeus 53; the same pole moon.ts draws). */
export function moonAxis(nodeDeg: number): V {
  const i = RELATIVE_CONSTANTS.moonAxisToEclipticDeg * DEG, o = nodeDeg * DEG;
  return [-Math.sin(i) * Math.sin(o), Math.sin(i) * Math.cos(o), Math.cos(i)];
}
/** The tilt of the Moon's mean orbit plane to the Earth's equator, degrees, for a node longitude and obliquity: cos = cos I cos eps - sin I sin eps cos(node). */
export function orbitToEquatorDeg(nodeDeg: number, epsDeg: number, inclinationDeg = RELATIVE_CONSTANTS.moonInclinationDeg): number {
  return angleBetweenDeg(moonOrbitNormal(nodeDeg, inclinationDeg), [0, Math.sin(epsDeg * DEG), Math.cos(epsDeg * DEG)]);
}

export function moonState(epochMs: number): MoonState {
  const m = moonEclipticFull(epochMs), s = sunFull(epochMs);
  return {
    epochMs, lonDeg: m.lonDeg, latDeg: m.latDeg, distanceKm: m.distanceKm, nodeDeg: m.ascendingNodeDeg,
    argumentOfLatitudeDeg: norm360(m.lonDeg - m.ascendingNodeDeg), elongationDeg: norm360(m.lonDeg - s.eclipticLonDeg),
    orbitToEquatorDeg: orbitToEquatorDeg(m.ascendingNodeDeg, trueObliquityDeg(epochMs)),
  };
}

/** The Moon's frame in G: z is lunar north; x points from the Moon toward the Earth's MEAN position (the point of the orbit at the Moon's mean longitude), made perpendicular to z; y = z cross x.
 *  The Moon turns once per orbit at a steady rate, so the Earth's true direction wanders in this frame by the Moon's librations (optical: about 7 to 8 degrees in longitude, 6 to 7 in latitude). */
export function moonFrameAxes(epochMs: number): { x: V; y: V; z: V } {
  const m = moonEclipticFull(epochMs);
  const u = (m.meanLonDeg - m.ascendingNodeDeg) * DEG, I = RELATIVE_CONSTANTS.moonInclinationDeg * DEG;
  const lon = m.ascendingNodeDeg * DEG + Math.atan2(Math.cos(I) * Math.sin(u), Math.cos(u)), lat = Math.asin(Math.sin(I) * Math.sin(u));
  const meanDir = spherical(lon * RAD, lat * RAD);
  const z = moonAxis(m.ascendingNodeDeg);
  const x0 = mul(meanDir, -1);
  const x = unit(sub(x0, mul(z, dot(x0, z))));
  return { x, y: cross(z, x), z };
}

/** Where the Earth sits in the Moon's sky: east longitude and latitude of the sub-Earth point on the Moon, degrees (the libration), in the frame of moonFrameAxes. */
export function earthInMoonSky(epochMs: number): { lonDeg: number; latDeg: number } {
  const m = moonEclipticFull(epochMs), toEarth = mul(spherical(m.lonDeg, m.latDeg), -1), f = moonFrameAxes(epochMs);
  return { lonDeg: Math.atan2(dot(toEarth, f.y), dot(toEarth, f.x)) * RAD, latDeg: Math.asin(dot(toEarth, f.z)) * RAD };
}

/** The Sun's distance from the nearest node, degrees (0 to 90): the number the eclipse limits are about. */
export function sunNodeDistanceDeg(epochMs: number): number {
  const d = Math.abs(norm180(sunFull(epochMs).eclipticLonDeg - moonEclipticFull(epochMs).ascendingNodeDeg));
  return d > 90 ? 180 - d : d;
}
export type EclipseChance = "certain" | "possible" | "none";
/** NASA's rule: a new moon within about 17 degrees of a node gives a solar eclipse (certain inside the smaller limit, possible inside the larger one); a full moon likewise for a lunar eclipse. */
export function eclipseChance(nodeDistanceDeg: number, kind: "new" | "full"): EclipseChance {
  const lim = kind === "new" ? RELATIVE_CONSTANTS.solarEclipseLimitDeg : RELATIVE_CONSTANTS.lunarEclipseLimitDeg;
  return nodeDistanceDeg < lim.certain ? "certain" : nodeDistanceDeg < lim.possible ? "possible" : "none";
}

export interface Syzygy {
  kind: "new" | "full";
  epochMs: number;
  /** The Moon's ecliptic latitude at that moment, degrees: how far above or below the Sun's path it passes. */
  moonLatDeg: number;
  nodeDistanceDeg: number;
  chance: EclipseChance;
}
/** Every new and full moon between two instants, with how far the Moon is from the ecliptic and whether the node is close enough for an eclipse. */
export function syzygies(fromMs: number, toMs: number): Syzygy[] {
  const out: Syzygy[] = [];
  const el = (t: number): number => norm180(moonState(t).elongationDeg); // 0 at new
  const elFull = (t: number): number => norm180(moonState(t).elongationDeg - 180); // 0 at full
  const step = 6 * MS_PER_HOUR;
  const scan = (f: (t: number) => number, kind: "new" | "full"): void => {
    let t0 = fromMs - step, f0 = f(t0);
    for (let t1 = fromMs; t1 <= toMs + step; t1 += step) {
      const f1 = f(t1);
      if (f0 < 0 && f1 >= 0 && Math.abs(f1 - f0) < 90) {
        let a = t0, b = t1;
        while (b - a > 1000) { const m = (a + b) / 2; if (f(m) < 0) a = m; else b = m; }
        const t = (a + b) / 2;
        if (t >= fromMs && t <= toMs) { const nd = sunNodeDistanceDeg(t); out.push({ kind, epochMs: t, moonLatDeg: moonState(t).latDeg, nodeDistanceDeg: nd, chance: eclipseChance(nd, kind) }); }
      }
      t0 = t1; f0 = f1;
    }
  };
  scan(el, "new");
  scan(elFull, "full");
  return out.sort((a, b) => a.epochMs - b.epochMs);
}

/* ------------------------------------------------------------------ the scene and the five frames */

export type RelativeFrame = "sun" | "stars" | "earth" | "you" | "moon";
export const RELATIVE_FRAMES: readonly { id: RelativeFrame; label: string; holdsStill: string; youSee: string }[] = Object.freeze([
  { id: "sun", label: "The Sun", holdsStill: "The Sun and the plane of the Earth's orbit", youSee: "The Earth goes round once a year with its axis pointing the same way, so each hemisphere leans toward the Sun, then away." },
  { id: "stars", label: "The stars", holdsStill: "The distant stars, with the Earth at the centre", youSee: "The Sun goes round the Earth along the ecliptic once a year, tilted 23.44 degrees to the sky's equator." },
  { id: "earth", label: "The Earth", holdsStill: "The ground, turning with the Earth", youSee: "The Sun, Moon and stars sweep round daily; the Sun's path creeps north and south over the year." },
  { id: "you", label: "You", holdsStill: "Your horizon at a chosen place", youSee: "The sky dome: the Sun's noon height is 90 degrees minus the latitude plus the declination." },
  { id: "moon", label: "The Moon", holdsStill: "The Moon", youSee: "The Earth hangs almost still in the Moon's sky, because the Moon always faces it." },
]);

export interface FrameBasis {
  /** Origin of the frame in G, km. */
  origin: Vec3;
  /** The frame's axes as unit vectors in G. */
  x: Vec3;
  y: Vec3;
  z: Vec3;
}
export interface RelativeScene {
  epochMs: number;
  frame: RelativeFrame;
  basis: FrameBasis;
  /** Positions in the frame's own coordinates, km. */
  sun: Vec3;
  earth: Vec3;
  moon: Vec3;
  observer: Vec3;
  /** Directions (unit vectors) in the frame's own coordinates. */
  earthAxis: Vec3;
  eclipticNorth: Vec3;
  moonAxis: Vec3;
  moonOrbitNormal: Vec3;
  observerUp: Vec3;
  observerEast: Vec3;
  observerNorth: Vec3;
}

/** Everything in G at one instant: the shared truth the frames are cut from. */
export interface SceneInG {
  epochMs: number;
  eps: number;
  sun: V;
  moon: V;
  observer: V;
  earthAxis: V;
  eclipticNorth: V;
  moonAxis: V;
  moonOrbitNormal: V;
  east: V;
  north: V;
  up: V;
  /** The ground's own axes in G (the Earth-fixed frame): x the Greenwich meridian on the equator, z the axis. */
  groundX: V;
  groundY: V;
  moonFrame: { x: V; y: V; z: V };
}
export function sceneInG(epochMs: number, obs: LatLon): SceneInG {
  const s = sunFull(epochMs), m = moonEclipticFull(epochMs), eps = trueObliquityDeg(epochMs);
  const theta = (s.gastDeg + obs.lon) * DEG, phi = obs.lat * DEG;
  const eqUp: V = [Math.cos(phi) * Math.cos(theta), Math.cos(phi) * Math.sin(theta), Math.sin(phi)];
  const eqEast: V = [-Math.sin(theta), Math.cos(theta), 0];
  const eqNorth: V = [-Math.sin(phi) * Math.cos(theta), -Math.sin(phi) * Math.sin(theta), Math.cos(phi)];
  const g = s.gastDeg * DEG;
  return {
    epochMs, eps,
    sun: mul(spherical(s.eclipticLonDeg, 0), s.distanceAu * KM_PER_AU),
    moon: mul(spherical(m.lonDeg, m.latDeg), m.distanceKm),
    observer: mul(eqToEcl(eqUp, eps), EARTH_RADIUS_KM),
    earthAxis: eqToEcl([0, 0, 1], eps),
    eclipticNorth: [0, 0, 1],
    moonAxis: moonAxis(m.ascendingNodeDeg),
    moonOrbitNormal: moonOrbitNormal(m.ascendingNodeDeg),
    east: eqToEcl(eqEast, eps), north: eqToEcl(eqNorth, eps), up: eqToEcl(eqUp, eps),
    groundX: eqToEcl([Math.cos(g), Math.sin(g), 0], eps), groundY: eqToEcl([-Math.sin(g), Math.cos(g), 0], eps),
    moonFrame: moonFrameAxes(epochMs),
  };
}

/** The frame's basis for a scene. */
export function frameBasis(frame: RelativeFrame, g: SceneInG): FrameBasis {
  switch (frame) {
    case "stars": return { origin: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
    case "sun": return { origin: g.sun, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
    case "earth": return { origin: [0, 0, 0], x: g.groundX, y: g.groundY, z: g.earthAxis };
    case "you": return { origin: g.observer, x: g.east, y: g.north, z: g.up };
    case "moon": return { origin: g.moon, x: g.moonFrame.x, y: g.moonFrame.y, z: g.moonFrame.z };
  }
}
/** A point in G (km) in a frame's coordinates. */
export const pointInFrame = (b: FrameBasis, p: Vec3): Vec3 => { const d = sub(p, b.origin); return [dot(d, b.x), dot(d, b.y), dot(d, b.z)]; };
/** A direction in G in a frame's coordinates (no shift of origin). */
export const directionInFrame = (b: FrameBasis, v: Vec3): Vec3 => [dot(v, b.x), dot(v, b.y), dot(v, b.z)];
/** The other way: a point or direction in the frame's coordinates back to G. */
export const pointFromFrame = (b: FrameBasis, p: Vec3): Vec3 => add(b.origin, add(add(mul(b.x, p[0]), mul(b.y, p[1])), mul(b.z, p[2])));

/** The Sun, Earth, Moon, observer and the five axes at one instant, seen in one frame. The same instant gives the same angles in every frame (see tests/relative.test.ts). */
export function sceneAt(epochMs: number, obs: LatLon, frame: RelativeFrame): RelativeScene {
  const g = sceneInG(epochMs, obs), b = frameBasis(frame, g);
  return {
    epochMs, frame, basis: b,
    sun: pointInFrame(b, g.sun), earth: pointInFrame(b, [0, 0, 0]), moon: pointInFrame(b, g.moon), observer: pointInFrame(b, g.observer),
    earthAxis: directionInFrame(b, g.earthAxis), eclipticNorth: directionInFrame(b, g.eclipticNorth), moonAxis: directionInFrame(b, g.moonAxis), moonOrbitNormal: directionInFrame(b, g.moonOrbitNormal),
    observerUp: directionInFrame(b, g.up), observerEast: directionInFrame(b, g.east), observerNorth: directionInFrame(b, g.north),
  };
}

/* ------------------------------------------------------------------ the angles (arcs) */

export type AngleId =
  | "earth-axial-tilt" | "ecliptic-equator" | "moon-orbit-ecliptic" | "moon-orbit-equator" | "moon-axis" | "moon-axis-orbit" | "sun-declination" | "sun-height";
export interface AngleArc {
  id: AngleId;
  label: string;
  deg: number;
  /** The two directions the arc joins, unit vectors in G (apply directionInFrame to draw in a frame). The arc is the short way between them. */
  from: Vec3;
  to: Vec3;
  /** Where the arc is drawn: at the Earth's centre, the Sun, the Moon or the observer. */
  at: "earth" | "sun" | "moon" | "observer";
  /** Claim ids (relative-sources.ts) for the figure and for what it says. */
  claims: string[];
  /** One plain sentence: what the angle is. */
  says: string;
}

/** Every angle the demo can draw, at one instant (and one place for the observer's own). */
export function relativeAngles(epochMs: number, obs: LatLon): AngleArc[] {
  const g = sceneInG(epochMs, obs), s = sunFull(epochMs);
  const eps = g.eps, solstice: V = [0, 1, 0], equatorAtSolstice: V = [0, Math.cos(eps * DEG), -Math.sin(eps * DEG)];
  const sunDir = unit(g.sun);
  const equatorTowardSun = unit(sub(sunDir, mul(g.earthAxis, dot(sunDir, g.earthAxis))));
  const horizonTowardSun = unit(sub(sunDir, mul(g.up, dot(sunDir, g.up))));
  const arc = (id: AngleId, label: string, from: V, to: V, at: AngleArc["at"], claims: string[], says: string): AngleArc => ({ id, label, deg: angleBetweenDeg(from, to), from, to, at, claims, says });
  return [
    arc("earth-axial-tilt", "The Earth's tilt", g.eclipticNorth, g.earthAxis, "earth", ["rel.obliquity.iau", "rel.obliquity.nasa"], "The angle between the Earth's axis and the axis of its orbit: 23.44 degrees."),
    arc("ecliptic-equator", "The ecliptic against the sky's equator", solstice, equatorAtSolstice, "earth", ["rel.obliquity.iau"], "Seen from the stars, the Sun's path crosses the sky's equator at the same 23.44 degrees: it is the same angle as the Earth's tilt."),
    arc("moon-orbit-ecliptic", "The Moon's orbit to the ecliptic", g.eclipticNorth, g.moonOrbitNormal, "earth", ["rel.moon.incl", "rel.eclipse.tilt"], "The Moon's orbit is tilted 5.145 degrees to the Earth's. The two paths cross at two points, the nodes: that is why there is not an eclipse every month."),
    arc("moon-orbit-equator", "The Moon's orbit to the Earth's equator", g.earthAxis, g.moonOrbitNormal, "earth", ["rel.moon.equator", "rel.moon.node", "rel.moon.standstill"], "As the nodes go round once in 18.6 years this angle swings between 18.3 and 28.6 degrees."),
    arc("moon-axis", "The Moon's axis", g.eclipticNorth, g.moonAxis, "moon", ["rel.moon.axis"], "The Moon's own axis leans only 1.54 degrees from the axis of the ecliptic."),
    arc("moon-axis-orbit", "The Moon's axis to its orbit", g.moonOrbitNormal, g.moonAxis, "moon", ["rel.moon.axis.orbit", "rel.moon.axis"], "The Moon's axis leans 6.69 degrees from the axis of its own orbit."),
    arc("sun-declination", "The Sun's declination", equatorTowardSun, sunDir, "earth", ["rel.obliquity.iau"], `The Sun is ${Math.abs(s.decDeg).toFixed(2)} degrees ${s.decDeg >= 0 ? "north" : "south"} of the sky's equator today.`),
    arc("sun-height", "The Sun's height now", horizonTowardSun, sunDir, "observer", ["rel.noon"], "The Sun's angle above the horizon at this place and moment."),
  ];
}

/** The numbers beside the figure. */
export interface RelativeReadouts {
  obliquityDeg: number;
  declinationDeg: number;
  /** The Sun's height at the highest point of the local day, found by search (rel.noon), and the formula's answer for comparison. */
  noonAltitudeDeg: number;
  noonAltitudeFormulaDeg: number;
  /** The year's lowest and highest noon heights at this latitude (the solstices): the formula with the declination at plus and minus the obliquity. */
  noonAltitudeRangeDeg: { winter: number; summer: number };
  sunDistanceAu: number;
  /** Days since the year's perihelion (negative before it) and the year's two dates. */
  daysFromPerihelion: number;
  perihelionMs: number;
  aphelionMs: number;
  eccentricity: number;
  moonOrbitToEquatorDeg: number;
  moonNodeDeg: number;
  /** Where in the 18.6-year cycle, rising with time: 0 when the node is at the March equinox (the Moon's orbit at its steepest to the equator, a major standstill), 0.5 half a cycle on (the shallowest). */
  nodalPhase: number;
  sunNodeDistanceDeg: number;
  librationLonDeg: number;
  librationLatDeg: number;
}
export function relativeReadouts(epochMs: number, obs: LatLon): RelativeReadouts {
  const st = sunState(epochMs), mo = moonState(epochMs), year = new Date(epochMs).getUTCFullYear(), ap = apsides(year), n = noonSun(obs, epochMs), lib = earthInMoonSky(epochMs);
  const eps = st.obliquityDeg;
  const top = noonAltitudeFormulaDeg(obs.lat, eps), bottom = noonAltitudeFormulaDeg(obs.lat, -eps);
  return {
    obliquityDeg: st.obliquityDeg, declinationDeg: st.declinationDeg, noonAltitudeDeg: n.altDeg, noonAltitudeFormulaDeg: noonAltitudeFormulaDeg(obs.lat, st.declinationDeg),
    noonAltitudeRangeDeg: { winter: Math.min(top, bottom), summer: Math.max(top, bottom) },
    sunDistanceAu: st.distanceAu, daysFromPerihelion: (epochMs - ap.perihelionMs) / MS_PER_DAY, perihelionMs: ap.perihelionMs, aphelionMs: ap.aphelionMs, eccentricity: RELATIVE_CONSTANTS.earthEccentricity,
    moonOrbitToEquatorDeg: mo.orbitToEquatorDeg, moonNodeDeg: mo.nodeDeg, nodalPhase: norm360(-mo.nodeDeg) / 360,
    sunNodeDistanceDeg: sunNodeDistanceDeg(epochMs), librationLonDeg: lib.lonDeg, librationLatDeg: lib.latDeg,
  };
}
