// Demo 5, "Over the horizon": the core calculator. A controlled scene with no place on Earth in it: an observer with their eyes at a chosen height above calm water,
// a target standing on the water at a chosen distance. What does each model say the observer sees? Pure maths, no I/O; metres and kilometres in, degrees out.
//
// GLOBE (a sphere of radius R, refraction through the effective radius):
//   R' = R / (1 - k)                                       k = refraction coefficient (0 = none). The ray is bent, the planet is not; the trick is to keep the ray straight and
//                                                          enlarge the planet to R' (Bislin, "Rainy Lake Experiment: Refraction Measurements"; the same 7/6 R approximation Metabunk uses).
//   horizon, central angle:    theta_h = acos(R' / (R' + h)) = atan2(sqrt(h (2R' + h)), R')      (the form on the right does not lose digits when h/R' is 1e-7)
//   horizon distance (arc):    d_h = R' theta_h               eye-level dip below level = theta_h
//   hidden height at distance d (arc), d > d_h:   hidden = R' / cos(d/R' - theta_h) - R'          (Mick West's formula on Metabunk; tested against the calculator itself)
//   the lowest visible point of the target lies exactly on the horizon sight line, so its elevation is -theta_h (invariant, tested).
//   elevation of a point z metres up, at arc distance d:   atan2((R'+z) cos(phi) - (R'+h), (R'+z) sin(phi)),  phi = d / R'      (angles at the eye)
// FLAT (a plane): nothing is hidden by geometry, the horizon is at eye level (dip 0), elevation of a point is atan2(z - h, d). Refraction is not applied: the flat model states no figure for it
//   (the effective-radius trick needs a curved surface), so k does nothing here and the panel says so.
// WAVES (design 6.6.1): wave height w raises the effective waterline of the globe model by w / 2 (the far troughs hide part of the base): the eye is h - w/2 above that surface and the target stands
//   in it up to w/2. Beyond the horizon this hides w/2 more of the target; it never reveals anything. The flat model is unchanged: it never shows a hidden height other than 0. A simplification.
// The eye's limit: about one minute of arc (Webvision, "Visual Acuity": for 6/6 vision "the minimum angle of resolution (MAR) is one minute of arc"). Below that, "too small to see".
//
// Why double precision: R' is about 7,000 km and the quantities of interest are millimetres to metres. Everything below works in metres, in a frame centred on the eye, and every
// subtraction of nearly equal numbers has been rewritten (sin^2 forms, atan2) so the answers keep about 1e-9 m of accuracy at 200 km. A GPU would use float32 (about 0.5 m at this size), so the
// renderer must take positions and angles from here, not from its own sphere.
import { EARTH_RADIUS_KM, clamp } from "./geo";
import { HORIZON_RANGES } from "./ranges";

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

/** The IUGG mean radius, 6,371.0088 km, the Earth radius the whole app uses (source id iugg-mean-radius). Adjustable in the panel. Metabunk and Bislin default to 6,371 km, 9 m less. */
export const HORIZON_EARTH_RADIUS_KM = EARTH_RADIUS_KM;
/** In metres, as design 6.6.1 writes it. */
export const EARTH_RADIUS_M = EARTH_RADIUS_KM * 1000;
/** Slider limits (core/ranges.ts has them for the Methods page; design 6.6.7): eye height 0.5 m to 1,000 m and distance 0.1 to 200 km (both log), waves 0 to 2 m, Earth radius 1,000 to 20,000 km. */
export const RADIUS_RANGE_KM = Object.freeze({ min: HORIZON_RANGES.radiusKm.min, max: HORIZON_RANGES.radiusKm.max });
export const EYE_HEIGHT_RANGE_M = Object.freeze({ min: HORIZON_RANGES.eyeHeightM.min, max: HORIZON_RANGES.eyeHeightM.max, default: 2 });
export const DISTANCE_RANGE_KM = Object.freeze({ min: HORIZON_RANGES.distanceKm.min, max: HORIZON_RANGES.distanceKm.max, default: 20 });
export const WAVE_RANGE_M = Object.freeze({ min: HORIZON_RANGES.waveHeightM.min, max: HORIZON_RANGES.waveHeightM.max, default: 0 });
/** The custom k field: 0 to 0.5 (the maths accepts K_RANGE below, for tests and for negative k). */
export const K_SLIDER_RANGE = Object.freeze({ min: HORIZON_RANGES.k.min, max: HORIZON_RANGES.k.max });
/** k below -1 and at or above 1 are outside what a slider should offer (k = 1 means the ray follows the planet: infinite R'). */
export const K_RANGE = Object.freeze({ min: -1, max: 0.95 });
export const EYE_RESOLUTION_ARCMIN = 1;

export interface HorizonParams {
  /** Height of the observer's eyes above the mean water level, metres. */
  eyeHeightM: number;
  /** Distance along the water from the observer to the target's foot, kilometres. */
  distanceKm: number;
  /** Height of the target above the water, metres. */
  targetHeightM: number;
  /** Refraction coefficient k. 0 is none. */
  k: number;
  /** Radius of the globe, km. */
  radiusKm: number;
  /** Wave height, metres (0 = calm); the effective waterline rises by half of it. */
  waveHeightM: number;
}

export const DEFAULT_HORIZON_PARAMS: Readonly<HorizonParams> = Object.freeze({
  eyeHeightM: EYE_HEIGHT_RANGE_M.default,
  distanceKm: DISTANCE_RANGE_KM.default,
  targetHeightM: 1.75,
  k: 1 / 7,
  radiusKm: HORIZON_EARTH_RADIUS_KM,
  waveHeightM: 0,
});

/** A complete parameter set from a partial one, clamped to what the maths can answer. */
export function horizonParams(p: Partial<HorizonParams> = {}): HorizonParams {
  const d = DEFAULT_HORIZON_PARAMS;
  const num = (v: number | undefined, dflt: number): number => (v !== undefined && Number.isFinite(v) ? v : dflt);
  return {
    eyeHeightM: Math.max(0, num(p.eyeHeightM, d.eyeHeightM)),
    distanceKm: Math.max(0, num(p.distanceKm, d.distanceKm)),
    targetHeightM: Math.max(0, num(p.targetHeightM, d.targetHeightM)),
    k: clamp(num(p.k, d.k), K_RANGE.min, K_RANGE.max),
    radiusKm: clamp(num(p.radiusKm, d.radiusKm), RADIUS_RANGE_KM.min, RADIUS_RANGE_KM.max),
    waveHeightM: Math.max(0, num(p.waveHeightM, d.waveHeightM)),
  };
}

/* ------------------------------------------------------------------ refraction presets (each tied to a claim in horizon-sources.ts) */

export interface KPreset {
  id: "none" | "survey" | "standard" | "sealevel" | "strong";
  label: string;
  k: number;
  /** The claim in horizon-sources.ts carrying the source and quote. "none" is geometry only. */
  claimId?: string;
}
/** Final design 6.6.7: None 0, Surveyors' 0.13, Standard 1/7 (7/6 Earth, the default), Sea level 0.17 (Bislin), Strong 0.25 (the radio 4/3 Earth, our illustration for optical use). */
export const K_PRESETS: readonly KPreset[] = Object.freeze([
  { id: "none", label: "None (k = 0)", k: 0 },
  { id: "survey", label: "Surveyors' standard (k = 0.13)", k: 0.13, claimId: "horizon.k.gauss" },
  { id: "standard", label: "Standard, 7/6 Earth (k = 0.143)", k: 1 / 7, claimId: "horizon.k.standard" },
  { id: "sealevel", label: "Sea-level standard (k = 0.17)", k: 0.17, claimId: "horizon.k.sealevel" },
  { id: "strong", label: "Strong, 4/3 Earth (k = 0.25)", k: 0.25, claimId: "horizon.k.strong" },
]);
export const REFRACTION_PRESETS = K_PRESETS;
export const DEFAULT_K_PRESET: KPreset["id"] = "standard";
/** Mirages and ducting (rays that follow the water for tens of kilometres, k near or above 1) are outside this model. The panel says so next to the control. */
export const REFRACTION_NOT_MODELLED = "Mirages and ducting (light following the water's surface) are not modelled: k is one steady number along the whole path.";

/* ------------------------------------------------------------------ the globe, in metres */

/** Effective radius R' = R / (1 - k), in km. */
export const effectiveRadiusKm = (k: number, radiusKm: number = HORIZON_EARTH_RADIUS_KM): number => radiusKm / (1 - clamp(k, K_RANGE.min, K_RANGE.max));
const rPrimeM = (k: number, radiusKm: number): number => effectiveRadiusKm(k, radiusKm) * 1000;

/** Central angle from the eye to the horizon, radians, on a sphere of radius rM (all metres). Equals the dip of the horizon below eye level. */
const horizonAngle = (hM: number, rM: number): number => Math.atan2(Math.sqrt(Math.max(0, hM) * (2 * rM + Math.max(0, hM))), rM);
/** R (1 / cos(a) - 1) without cancelling: 2 R sin^2(a / 2) / cos(a). Infinity at a >= 90 degrees. */
const secantExcess = (rM: number, a: number): number => (a >= Math.PI / 2 ? Infinity : (2 * rM * Math.sin(a / 2) ** 2) / Math.cos(a));

/** Eye height above the crest surface (the eye cannot be below it). */
const effectiveEyeM = (p: HorizonParams): number => Math.max(0, p.eyeHeightM - p.waveHeightM / 2);

/** Distance to the horizon along the water, km. Waves lower the effective eye height, so a bigger wave brings the horizon closer. */
export function horizonDistanceKm(p: Partial<HorizonParams>): number {
  const q = horizonParams(p);
  const r = rPrimeM(q.k, q.radiusKm);
  return (r * horizonAngle(effectiveEyeM(q), r)) / 1000;
}

/** Length of the sight line from the eye to the horizon, km: the tangent, sqrt(h (2R' + h)). Metabunk prints this as its "horizon"; the arc along the water (horizonDistanceKm) is R' atan(this / R'), slightly shorter (12 m at 1 km eye height). */
export function horizonSightDistanceKm(p: Partial<HorizonParams>): number {
  const q = horizonParams(p);
  const r = rPrimeM(q.k, q.radiusKm);
  const h = effectiveEyeM(q);
  return Math.sqrt(h * (2 * r + h)) / 1000;
}

/** How far the true horizon sits below eye level, degrees (the angle between level and the horizon line). 0 on the flat model. */
export function horizonDipDeg(p: Partial<HorizonParams>): number {
  const q = horizonParams(p);
  return horizonAngle(effectiveEyeM(q), rPrimeM(q.k, q.radiusKm)) * RAD;
}

/** Metres of the target's height that are below the horizon line at its distance (0 when it is in front of the horizon), capped at the target's height. Globe only. */
export function hiddenHeightM(p: Partial<HorizonParams>): number {
  const q = horizonParams(p);
  const r = rPrimeM(q.k, q.radiusKm);
  const th = horizonAngle(effectiveEyeM(q), r);
  const phi = (q.distanceKm * 1000) / r;
  const beyond = phi > th ? secantExcess(r, phi - th) : 0;
  return Math.min(q.targetHeightM, beyond + q.waveHeightM / 2);
}

/** The height of the straight sight line from the eye through the horizon, above the water, at the target's distance: the unbounded "hidden" figure Metabunk prints (no cap, no waves). */
export function sightLineHeightM(p: Partial<HorizonParams>): number {
  const q = horizonParams(p);
  const r = rPrimeM(q.k, q.radiusKm);
  const th = horizonAngle(q.eyeHeightM, r);
  const phi = (q.distanceKm * 1000) / r;
  return phi > th ? secantExcess(r, phi - th) : 0;
}

/**
 * Metabunk's calculator measures "distance" along the line of sight from the eye, grazing the horizon, to the target (its default, "Distance1"), and prints Hidden1 = sqrt((d - a)^2 + R'^2) - R',
 * with a = sqrt(h (2R' + h)) the length of the tangent to the horizon. This app measures along the water ("Distance2", the arc), which is what a map or a GPS gives. They agree below about 100 km
 * to a part in 10,000; this function exists so the arc version can be checked against the number the calculator prints.
 */
export function hiddenHeightFromSightDistanceM(sightDistanceKm: number, p: Partial<HorizonParams>): number {
  const q = horizonParams(p);
  const r = rPrimeM(q.k, q.radiusKm);
  const a = Math.sqrt(q.eyeHeightM * (2 * r + q.eyeHeightM));
  const x = sightDistanceKm * 1000 - a;
  return x <= 0 ? 0 : (x * x) / (Math.sqrt(x * x + r * r) + r);
}

/** Drop of the water below the eye's level plane, at distance: the "curvature drop" Metabunk prints, metres: R' (1 / cos(d/R') - 1). */
export function curvatureDropM(distanceKm: number, k: number, radiusKm: number = HORIZON_EARTH_RADIUS_KM): number {
  const r = rPrimeM(k, radiusKm);
  return secantExcess(r, (distanceKm * 1000) / r);
}

/** Elevation, in degrees above (+) or below (-) eye level, of a point zM metres above the water at distance dKm along it, on the globe. Angles at the eye. */
export function globeElevationDeg(zM: number, dKm: number, eyeM: number, k: number, radiusKm: number = HORIZON_EARTH_RADIUS_KM): number {
  const r = rPrimeM(k, radiusKm);
  const phi = (dKm * 1000) / r;
  // vertical: (r + z) cos(phi) - (r + h) = (z - h) - (r + z) 2 sin^2(phi / 2)
  const vertical = zM - eyeM - (r + zM) * 2 * Math.sin(phi / 2) ** 2;
  const horizontal = (r + zM) * Math.sin(phi);
  return Math.atan2(vertical, horizontal) * RAD;
}

/** Elevation of a point on the flat plane at distance dKm. */
export const flatElevationDeg = (zM: number, dKm: number, eyeM: number): number => Math.atan2(zM - eyeM, dKm * 1000) * RAD;

/* ------------------------------------------------------------------ what the observer sees, per model */

export interface ModelView {
  model: "globe" | "flat";
  /** Distance to the horizon along the water, km. null on the flat plane (it has none: the water runs to the vanishing line). */
  horizonDistanceKm: number | null;
  /** Degrees the horizon line sits below eye level. 0 on the flat plane. */
  horizonDipDeg: number;
  /** Metres of the target hidden below the horizon line (0 on the flat model by definition). */
  hiddenM: number;
  /** Metres of the target in view. */
  visibleM: number;
  /** Elevation (degrees from eye level) of the target's top, and of the lowest point in view (the foot if nothing is hidden, the horizon line if something is). null if nothing is in view. */
  topElevationDeg: number;
  bottomElevationDeg: number | null;
  /** Angle the visible part spans at the eye, degrees; 0 if all is hidden. */
  angularHeightDeg: number;
  /** The same in arcminutes, and whether it reaches the eye's one-arcminute limit. */
  angularHeightArcmin: number;
  resolvable: boolean;
  /** Angle the whole target would span if nothing were hidden (its true angular height from this distance), degrees. */
  fullAngularHeightDeg: number;
  /** hidden / target height, 0 to 1. */
  hiddenFraction: number;
  /** True when the target's top is below the horizon line (nothing of it in view). */
  fullyHidden: boolean;
  /** Straight-line distance eye to target's foot, km (for the panel). */
  sightDistanceKm: number;
}

function globeView(q: HorizonParams): ModelView {
  const r = rPrimeM(q.k, q.radiusKm);
  const th = horizonAngle(effectiveEyeM(q), r);
  const hidden = hiddenHeightM(q);
  const visible = Math.max(0, q.targetHeightM - hidden);
  const top = globeElevationDeg(q.targetHeightM, q.distanceKm, q.eyeHeightM, q.k, q.radiusKm);
  const foot = globeElevationDeg(0, q.distanceKm, q.eyeHeightM, q.k, q.radiusKm);
  const fullyHidden = visible <= 0;
  let bottom: number | null;
  if (fullyHidden) bottom = null;
  else if (hidden <= 0) bottom = foot;
  else bottom = globeElevationDeg(hidden, q.distanceKm, q.eyeHeightM, q.k, q.radiusKm);
  const angular = bottom === null ? 0 : Math.max(0, top - bottom);
  const phi = (q.distanceKm * 1000) / r;
  return {
    model: "globe",
    horizonDistanceKm: (r * th) / 1000,
    horizonDipDeg: th * RAD,
    hiddenM: hidden,
    visibleM: visible,
    topElevationDeg: top,
    bottomElevationDeg: bottom,
    angularHeightDeg: angular,
    angularHeightArcmin: angular * 60,
    resolvable: angular * 60 >= EYE_RESOLUTION_ARCMIN,
    fullAngularHeightDeg: Math.max(0, top - foot),
    hiddenFraction: q.targetHeightM > 0 ? Math.min(1, hidden / q.targetHeightM) : 0,
    fullyHidden,
    sightDistanceKm: Math.hypot(r * Math.sin(phi), q.eyeHeightM + 2 * r * Math.sin(phi / 2) ** 2) / 1000,
  };
}

function flatView(q: HorizonParams): ModelView {
  const top = flatElevationDeg(q.targetHeightM, q.distanceKm, q.eyeHeightM);
  const foot = flatElevationDeg(0, q.distanceKm, q.eyeHeightM);
  const angular = Math.max(0, top - foot);
  return {
    model: "flat",
    horizonDistanceKm: null,
    horizonDipDeg: 0,
    hiddenM: 0,
    visibleM: q.targetHeightM,
    topElevationDeg: top,
    bottomElevationDeg: foot,
    angularHeightDeg: angular,
    angularHeightArcmin: angular * 60,
    resolvable: angular * 60 >= EYE_RESOLUTION_ARCMIN,
    fullAngularHeightDeg: angular,
    hiddenFraction: 0,
    fullyHidden: false,
    sightDistanceKm: Math.hypot(q.distanceKm * 1000, q.eyeHeightM) / 1000,
  };
}

export interface HorizonView {
  params: HorizonParams;
  globe: ModelView;
  flat: ModelView;
  /** The effective radius R' the globe maths used, km. */
  effectiveRadiusKm: number;
}

/** Everything the panel's readout card needs, for both models, from one set of controls. */
export function horizonView(p: Partial<HorizonParams> = {}): HorizonView {
  const q = horizonParams(p);
  return { params: q, globe: globeView(q), flat: flatView(q), effectiveRadiusKm: effectiveRadiusKm(q.k, q.radiusKm) };
}

/* ------------------------------------------------------------------ sail away and the vanishing distance */

/** Distance at which a target's top goes below the horizon line on the globe (nothing of it left in view), km. Waves taken into account. */
export function globeVanishDistanceKm(p: Partial<HorizonParams>): number {
  const q = horizonParams(p);
  const r = rPrimeM(q.k, q.radiusKm);
  const w = q.waveHeightM / 2;
  const eye = effectiveEyeM(q);
  // with waves the target's top above the crest surface is H - w; if H <= w it is never in view
  if (q.targetHeightM <= w) return 0;
  return (r * (horizonAngle(eye, r) + horizonAngle(q.targetHeightM - w, r))) / 1000;
}

/** Distance at which the target's angular height falls to the eye's limit (1 arcminute) on the flat plane, km: solved by bisection (it falls steadily with distance). Infinity if it never does within 1e6 km. */
export function flatVanishDistanceKm(p: Partial<HorizonParams>, limitArcmin: number = EYE_RESOLUTION_ARCMIN): number {
  const q = horizonParams(p);
  const ang = (dKm: number): number => (flatElevationDeg(q.targetHeightM, dKm, q.eyeHeightM) - flatElevationDeg(0, dKm, q.eyeHeightM)) * 60;
  if (q.targetHeightM <= 0) return 0;
  if (ang(1e-6) < limitArcmin) return 0;
  let lo = 1e-6;
  let hi = 1;
  while (ang(hi) > limitArcmin) {
    lo = hi;
    hi *= 2;
    if (hi > 1e6) return Infinity;
  }
  for (let i = 0; i < 200 && hi - lo > 1e-12 * hi; i++) {
    const mid = (lo + hi) / 2;
    if (ang(mid) > limitArcmin) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Same on the globe: the distance at which the visible part's angular height falls to the limit (never past the vanishing distance), km. */
export function globeResolveDistanceKm(p: Partial<HorizonParams>, limitArcmin: number = EYE_RESOLUTION_ARCMIN): number {
  const q = horizonParams(p);
  const vanish = globeVanishDistanceKm(q);
  const ang = (dKm: number): number => globeView({ ...q, distanceKm: dKm }).angularHeightArcmin;
  if (ang(1e-6) < limitArcmin) return 0;
  // The visible angular height is not monotone near the horizon (it first shrinks, then the top reaches the horizon line), so scan, then bisect the last crossing.
  const N = 4000;
  let last: number | null = null;
  for (let i = 1; i <= N; i++) {
    const d = (vanish * i) / N;
    if (ang(d) >= limitArcmin) last = d;
  }
  if (last === null) return 0;
  let lo = last;
  let hi = Math.min(vanish, last + vanish / N);
  for (let i = 0; i < 100 && hi - lo > 1e-12 * hi; i++) {
    const mid = (lo + hi) / 2;
    if (ang(mid) >= limitArcmin) lo = mid;
    else hi = mid;
  }
  return lo;
}

export interface SailPoint {
  distanceKm: number;
  globe: ModelView;
  flat: ModelView;
}

/** The target at n + 1 distances from `fromKm` to `toKm`, evenly spaced (for the sail-away plot and a test of the animation's end states). */
export function sailAwaySeries(p: Partial<HorizonParams>, fromKm: number, toKm: number, n = 100): SailPoint[] {
  const out: SailPoint[] = [];
  for (let i = 0; i <= n; i++) {
    const d = fromKm + ((toKm - fromKm) * i) / n;
    const v = horizonView({ ...p, distanceKm: d });
    out.push({ distanceKm: v.params.distanceKm, globe: v.globe, flat: v.flat });
  }
  return out;
}

/** "Sail away": where the target is after `tHours` at speedKmh, starting at startKm (clamped to the distance slider). */
export const sailAwayDistanceKm = (startKm: number, speedKmh: number, tHours: number): number => clamp(startKm + speedKmh * tHours, DISTANCE_RANGE_KM.min, DISTANCE_RANGE_KM.max);

/* ------------------------------------------------------------------ the side profile (view b) */

export interface ProfilePoint {
  /** Distance along the water, km. */
  xKm: number;
  /** Height relative to the eye: negative is below. Metres, times the vertical exaggeration. */
  yM: number;
}
export interface Profile {
  model: "globe" | "flat";
  /** Vertical exaggeration applied to every yM below (1 = true scale). Horizontal distances are never scaled. */
  exaggeration: number;
  eye: ProfilePoint;
  /** The water surface, from the observer to the target (n + 1 points). On the globe this is the surface of the EFFECTIVE sphere R'; with k = 0 that is the true Earth. */
  surface: ProfilePoint[];
  /** The sight line from the eye grazing the horizon and carrying on to the target's distance (globe); the line to the target's top (flat). Straight, in the effective-radius picture. */
  sightLine: ProfilePoint[];
  /** The target: foot and top (true heights; the target is drawn as a vertical line). */
  targetFoot: ProfilePoint;
  targetTop: ProfilePoint;
  /** The hidden part of the target, from the foot up to where the sight line crosses it: foot -> foot + hidden. null on the flat model or when nothing is hidden. */
  hidden: [ProfilePoint, ProfilePoint] | null;
  horizonDistanceKm: number | null;
}

/**
 * The profile for the strip under the observer's view. The frame is centred on the eye, x along the local level, y up. `exaggeration` scales y only, and the caller must label it
 * ("true scale" for 1, "exaggerated xN" otherwise): at true scale the sphere's drop over 20 km is 31 m against 20,000 m across, a line a fraction of a pixel thick.
 */
export function sideProfile(p: Partial<HorizonParams>, n = 64, exaggeration = 1): Profile {
  const q = horizonParams(p);
  const ex = Math.max(1e-9, exaggeration);
  const D = q.distanceKm;
  const r = rPrimeM(q.k, q.radiusKm);
  const pt = (xM: number, yM: number): ProfilePoint => ({ xKm: xM / 1000, yM: yM * ex });
  const phiEnd = (D * 1000) / r;
  const hiddenM = hiddenHeightM(q);
  const slope = -Math.tan(horizonAngle(effectiveEyeM(q), r));
  // A true side view on the (effective) sphere: x is horizontal along the eye's level plane, y up. The water at arc phi sits at
  //   x = r sin(phi),  y = -h - r (1 - cos(phi))      (written as 2 r sin^2(phi/2) so the 7e6 m radius does not swamp the metres)
  // and the target stands along the radius there, so its points are ((r + z) sin(phi), (r + z) cos(phi) - (r + h)).
  const surface: ProfilePoint[] = [];
  for (let i = 0; i <= n; i++) {
    const phi = (phiEnd * i) / n;
    surface.push(pt(r * Math.sin(phi), -q.eyeHeightM - 2 * r * Math.sin(phi / 2) ** 2));
  }
  const onRadius = (z: number): ProfilePoint => pt((r + z) * Math.sin(phiEnd), z - q.eyeHeightM - (r + z) * 2 * Math.sin(phiEnd / 2) ** 2);
  const xEnd = (r + hiddenM) * Math.sin(phiEnd);
  const sightLine: ProfilePoint[] = [];
  for (let i = 0; i <= n; i++) sightLine.push(pt((xEnd * i) / n, ((xEnd * i) / n) * slope));
  return {
    model: "globe",
    exaggeration: ex,
    eye: pt(0, 0),
    surface,
    sightLine,
    targetFoot: onRadius(0),
    targetTop: onRadius(q.targetHeightM),
    hidden: hiddenM > 0 ? [onRadius(0), onRadius(hiddenM)] : null,
    horizonDistanceKm: (r * horizonAngle(effectiveEyeM(q), r)) / 1000,
  };
}

/** The flat model's profile: level water at -h, the sight line straight to the target's top. */
export function flatSideProfile(p: Partial<HorizonParams>, n = 64, exaggeration = 1): Profile {
  const q = horizonParams(p);
  const ex = Math.max(1e-9, exaggeration);
  const D = q.distanceKm;
  const pt = (xKm: number, yM: number): ProfilePoint => ({ xKm, yM: yM * ex });
  const surface: ProfilePoint[] = [];
  for (let i = 0; i <= n; i++) surface.push(pt((D * i) / n, -q.eyeHeightM));
  const topM = q.targetHeightM - q.eyeHeightM;
  const sightLine: ProfilePoint[] = [];
  for (let i = 0; i <= n; i++) sightLine.push(pt((D * i) / n, (topM * i) / n));
  return {
    model: "flat",
    exaggeration: ex,
    eye: pt(0, 0),
    surface,
    sightLine,
    targetFoot: pt(D, -q.eyeHeightM),
    targetTop: pt(D, topM),
    hidden: null,
    horizonDistanceKm: null,
  };
}

/** Vertical exaggeration presets for the diagram's toggle ("true scale" first). */
export const EXAGGERATION_PRESETS: readonly number[] = Object.freeze([1, 10, 100, 1000]);
export const exaggerationLabel = (n: number): string => (n === 1 ? "True scale" : `Exaggerated \u00d7${n.toLocaleString("en-US")} vertically`);

/* ------------------------------------------------------------------ pixels, for the observer's view at true scale */

/** How tall an angle is on screen: pixels for `deg` degrees at the centre of a rectilinear view hFovDeg wide on a canvas widthPx wide (any hFov, telephoto included). */
export const degreesToPixels = (deg: number, hFovDeg: number, widthPx: number): number => (widthPx / 2) * (Math.tan(deg * DEG) / Math.tan((hFovDeg * DEG) / 2));
/** Pixel offset from the screen centre of an elevation, for a camera pitched at pitchDeg (positive up), straight ahead in azimuth: +y is up. */
export const elevationToScreenY = (elevDeg: number, pitchDeg: number, hFovDeg: number, widthPx: number): number => (widthPx / 2) * (Math.tan((elevDeg - pitchDeg) * DEG) / Math.tan((hFovDeg * DEG) / 2));

/* ------------------------------------------------------------------ the names design 6.6 / task K5a uses (metres in, metres out; globe model unless the name says flat) */

/** R' = R / (1 - k), metres. */
export const effectiveRadius = (k: number, radiusM: number = EARTH_RADIUS_M): number => radiusM / (1 - clamp(k, K_RANGE.min, K_RANGE.max));
/** d_h = sqrt(2 R' h + h^2): the length of the sight line from the eye to the horizon, metres (design 6.6.1; about 3.57 sqrt(h) km at k = 0). */
export const horizonDistance = (hM: number, k = 0, radiusM: number = EARTH_RADIUS_M): number => {
  const r = effectiveRadius(k, radiusM);
  return Math.sqrt(Math.max(0, hM) * (2 * r + Math.max(0, hM)));
};
/** alpha = acos(R' / (R' + h)), radians. */
export const horizonDip = (hM: number, k = 0, radiusM: number = EARTH_RADIUS_M): number => horizonAngle(hM, effectiveRadius(k, radiusM));
/** The part of a target at arc distance dM hidden below the horizon line, metres, uncapped; 0 inside the horizon. */
export const hiddenHeight = (hM: number, dM: number, k = 0, radiusM: number = EARTH_RADIUS_M): number => {
  const r = effectiveRadius(k, radiusM);
  const x = dM / r - horizonAngle(hM, r);
  return x > 0 ? secantExcess(r, x) : 0;
};
export const visibleHeight = (targetM: number, hM: number, dM: number, k = 0, radiusM: number = EARTH_RADIUS_M): number => Math.max(0, targetM - hiddenHeight(hM, dM, k, radiusM));
/** Distance (arc, metres) beyond which none of a target of height targetM is left in view: R' (alpha(h) + alpha(H)). Design 6.6.1 writes d_h(h) + d_h(H); the two agree to a few parts in 1e5. */
export const entirelyHiddenDistance = (hM: number, targetM: number, k = 0, radiusM: number = EARTH_RADIUS_M): number => {
  const r = effectiveRadius(k, radiusM);
  return r * (horizonAngle(hM, r) + horizonAngle(targetM, r));
};
/** Elevation angles (degrees from eye level) of the target's top and base for each model. */
export function elevationAngles(hM: number, dM: number, targetM: number, k = 0, radiusM: number = EARTH_RADIUS_M): { globe: { top: number; base: number }; flat: { top: number; base: number } } {
  const km = dM / 1000;
  const rKm = radiusM / 1000;
  return {
    globe: { top: globeElevationDeg(targetM, km, hM, k, rKm), base: globeElevationDeg(0, km, hM, k, rKm) },
    flat: { top: flatElevationDeg(targetM, km, hM), base: flatElevationDeg(0, km, hM) },
  };
}
/** Angular height of what is visible, degrees: top minus the higher of the base and the horizon line (globe); top minus base (flat). */
export function angularHeight(model: "globe" | "flat", hM: number, dM: number, targetM: number, k = 0, radiusM: number = EARTH_RADIUS_M): number {
  const e = elevationAngles(hM, dM, targetM, k, radiusM)[model];
  if (model === "flat") return Math.max(0, e.top - e.base);
  const dip = -horizonDip(hM, k, radiusM) * RAD;
  return Math.max(0, e.top - Math.max(e.base, dip));
}
/** Angular width of an object w metres wide at distance d, degrees: 2 atan(w / 2d). */
export const angularWidth = (widthM: number, dM: number): number => (dM > 0 ? 2 * Math.atan(widthM / (2 * dM)) * RAD : 180);
/** Design 6.6.1's "below what the eye can resolve" and "below one pixel at this lens". */
export function resolutionFlags(angularHeightDeg: number, hFovDeg: number, panelWidthPx: number): { belowEye: boolean; belowOnePixel: boolean; pixelArcmin: number } {
  const pixelArcmin = (hFovDeg * 60) / panelWidthPx;
  return { belowEye: angularHeightDeg * 60 < EYE_RESOLUTION_ARCMIN, belowOnePixel: angularHeightDeg * 60 < pixelArcmin, pixelArcmin };
}
/**
 * The eye frame (design 6.6.3): origin at the eye, +y up, +z toward the target, +x right. Returns where the target's foot is, which way its "up" leans (away from the observer by beta = d / R'),
 * and the centre of the water, all in doubles and relative to the eye. Positions go to the GPU only after this subtraction, as float32.
 */
export function eyeFrameBase(hM: number, dM: number, k = 0, radiusM: number = EARTH_RADIUS_M): { foot: [number, number, number]; up: [number, number, number]; waterCentre: [number, number, number]; betaRad: number } {
  const r = effectiveRadius(k, radiusM);
  const beta = dM / r;
  return {
    foot: [0, -hM - 2 * r * Math.sin(beta / 2) ** 2, r * Math.sin(beta)],
    up: [0, Math.cos(beta), Math.sin(beta)],
    waterCentre: [0, -(r + hM), 0],
    betaRad: beta,
  };
}
