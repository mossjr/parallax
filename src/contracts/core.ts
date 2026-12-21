/**
 * CONTRACT: what the pure sky core (src/core, Karan) exposes to the rest of the app.
 *
 * Rules for src/core (enforced by ESLint no-restricted-imports/no-restricted-globals on src/core/**):
 *  - pure TypeScript, no DOM, no three.js, no fetch except inside createPlaceSearch (injected)
 *  - angles in DEGREES at every public boundary, lengths in km unless a name says "Units"
 *  - "scene units": 1 unit = one Earth radius (6371.0088 km). The globe has radius 1, the flat disc has radius PI.
 *  - longitude is east-positive, -180..180. Azimuth is measured from north through east, 0..360.
 *  - time is epoch milliseconds (UTC), never Date objects, so values are plain numbers.
 *
 * src/core/index.ts must re-export every name below, and src/core/api.check.ts proves it
 * compiles against SkyCoreApi (see ARCHITECTURE.md, section 3).
 */

export type Vec3 = readonly [x: number, y: number, z: number];
export type ModelKind = 'globe' | 'flat';

export interface LatLon {
  lat: number;
  lon: number;
}

/** A named observation point. Comes from geocoding, a click on the model, or a preset. */
export interface Place extends LatLon {
  name: string;
  region?: string;
  country?: string;
  elevationM?: number;
  /** IANA time zone, e.g. "Australia/Brisbane". Used only for display of local times. */
  timezone?: string;
  /** Open-Meteo id, if it came from search. */
  id?: number;
}

/** Local frame at a point on the surface of either model, in scene units. Right-handed: east x north = up. */
export interface SurfaceFrame {
  origin: Vec3;
  east: Vec3;
  north: Vec3;
  up: Vec3;
}

/** All of these are shown in the UI as "Model parameters". None is a hidden constant. */
export interface FlatParams {
  /** Height of the sun above the disc. Default 5000 km. */
  sunHeightKm: number;
  /** Physical diameter of the sun. Default 52 km. */
  sunDiameterKm: number;
  /** Radius, on the disc, of the lit circle around the point under the sun. Default 14153 km = sqrt(2) * (PI/2) * R, the radius that gives the equator a 12-hour day at the equinox. A stated assumption, adjustable. */
  lightRadiusKm: number;
  /** Height of the star dome above the north-pole centre. Default 5000 km. */
  starApexHeightKm: number;
  /** 'dome': height falls to 0 at the rim. 'plane': every star at the apex height. Default 'dome'. */
  starSurface: 'dome' | 'plane';
  /** Demo 3 (the Moon's face). Optional so existing callers keep compiling; resolve with MoonCoreApi.resolveMoonParams. */
  moonHeightKm?: number;
  moonDiameterKm?: number;
  moonFace?: MoonFaceRule;
  /**
   * The disc scale (ARCHITECTURE 6.10): the latitude at which the disc's east-west distances equal the globe's; k = sin(c0) / c0, c0 = 90 deg - this.
   * 90 (the North Pole, k = 1) is the default and the same as leaving it out. Optional so existing callers compile and keep today's numbers exactly.
   * Range -75 to 90. Resolve with disc-scale.flatK(params).
   */
  matchLatDeg?: number;
  /** The scale actually drawn this frame while the engine eases the disc to a new one (the sky and the ground move together). Wins over matchLatDeg. Callers other than the engine leave it out. */
  discK?: number;
  /**
   * Which flat map the flat side uses (ARCHITECTURE 6.11, D60). Optional: undefined is the monopole disc, today's map. Resolve with flat-models.flatModelOf(params).
   */
  model?: FlatModelId;
}

/** The flat maps (6.11): "monopole" (azimuthal equidistant, the default), "bipolar" (two centres), "periodic" (east-west wraparound rectangle), "plane" (no rim). */
export type FlatModelId = "monopole" | "bipolar" | "periodic" | "plane";

export interface AltAz {
  /** Degrees above the horizon (negative = below). */
  altDeg: number;
  /** Degrees from north through east, 0..360. */
  azDeg: number;
}

export interface FlatView extends AltAz {
  /** Straight-line distance from the observer, km. */
  distanceKm: number;
}

export interface FlatSunView extends FlatView {
  /** 2 * atan(radius / distance). Shrinks with distance in this model. */
  angularDiameterDeg: number;
  /** Distance along the disc from the observer to the point under the sun, km. */
  groundDistanceKm: number;
  /** Observer is inside the lit circle (lightRadiusKm). */
  inLight: boolean;
}

export interface SunEvents {
  /** Epoch ms, or null when the sun does not cross the horizon that day. */
  sunrise: number | null;
  sunset: number | null;
  solarNoon: number;
  state: 'normal' | 'midnight-sun' | 'polar-night';
}

/** Stars, sorted brightest first so that "the first N" is always "everything brighter than m". */
export interface StarCatalogue {
  count: number;
  /** J2000 right ascension and declination, degrees. */
  ra: Float32Array;
  dec: Float32Array;
  /** Apparent visual magnitude. Ascending. */
  mag: Float32Array;
  /** B-V colour index (NaN when unknown). */
  bv: Float32Array;
  /** Labelled stars. `index` points into the arrays above. */
  named: NamedStar[];
}

export interface NamedStar {
  index: number;
  /** Stable key: 'polaris', 'sigma-octantis', 'acrux', 'mimosa', 'gacrux', 'imai', 'alpha-centauri', 'beta-centauri', ... */
  key: string;
  name: string;
  /** Short role shown in the UI, e.g. "North Star", "South Star (faint)", "Southern Cross", "Pointer". */
  role: string;
}

/** What a "View from here" photo says about itself (see PhotoRecord.scale). */
/** ARCHITECTURE 6.12.6. The storm, where it is, which way the cloud bands turn (the observed sense: counter-clockwise in the north, clockwise in the south), and how the picture was taken. */
export interface CyclonePhotoInfo {
  /** A StormId from src/core/cyclone-storms.ts. */
  stormId: string;
  hemisphere: 'north' | 'south';
  /** The sense the cloud bands turn, seen from above. Must agree with the storm's recorded spin (scripts/check-credits.ts). */
  spin: 'counter-clockwise' | 'clockwise';
  /** What took it, as the file page states it (\"Aqua MODIS\", \"astronaut photograph from the ISS\"). */
  instrument?: string;
  /** When it was taken (ISO date, UTC), as the file page states it. */
  taken?: string;
}

export interface ScalePhotoInfo {
  /** A step id from src/core/scale.ts. */
  stepId: string;
  /** The height or altitude the photo was taken from, metres, as the file page or photographer states it. */
  viewFromM?: number;
  /** For a step below the level line: the depth the photo was taken at, metres, as the file page states it (an estimate, if the page says so). */
  depthM?: number;
  /** The same, in the source's own words and units (for example "about 1.6 m", "55,000 feet"), so the caption can quote it. */
  viewFromStated?: string;
  /** The lens focal length (35 mm equivalent where the source says so) or the angle of view, only if the source states one. */
  lensFocalMm?: number;
  fovDeg?: number;
  /** What the picture looks at, from the file page, in a few words ("towards the horizon over the sea", "the Earth's limb"). */
  looking?: string;
  /** The photo's title for the gallery (our wording, plain). */
  title?: string;
  /** One line saying what the photo shows and what the source states about it. */
  description?: string;
  /** Alt text: what is visible, for a screen reader. Nothing is predicted. */
  alt?: string;
  /** When and where it was taken, as the file page or NASA's caption gives it (text, not a parsed time). */
  taken?: string;
  /** A small copy for the corner gallery (720 px wide, in /photos/); the full file is for the enlarged view. */
  thumbFile?: string;
  thumbWidth?: number;
  thumbHeight?: number;
}

export interface PhotoRecord {
  id: string;
  /** Which demo shows it. */
  demo: 'star-trails' | 'sunrise-sunset' | 'moon-face' | 'over-the-horizon' | 'lunar-eclipse' | 'scale' | 'cyclones';
  kind: 'trails-north' | 'trails-south' | 'trails-equator' | 'sunset' | 'sunrise' | 'moon-north' | 'moon-south' | 'moon-equator' | 'hull-down' | 'skyline-across-water' | 'sail-away-series' | 'object-at-distance' | 'eclipse-sequence' | 'scale-view' | 'cyclone-satellite';
  /**
   * "A sense of scale" photos only: which step (src/core/scale.ts) the view belongs to, and what the file page or photographer states about it.
   * Every field but stepId is filled only where the source says it; the caption says so. No prediction is ever attached to a scale photo.
   */
  scale?: ScalePhotoInfo;
  /** Spinning-air (cyclones) photos only: which preset storm (src/core/cyclone-storms.ts) the picture shows and the sense its cloud bands turn, as the agency's record gives it. Never a model's prediction. */
  cyclone?: CyclonePhotoInfo;
  /** Lunar-eclipse photos only: the catalogue id (`LunarEclipse.id`, the UT date of greatest eclipse) of the eclipse the photograph shows. place, lat and lon say where the photographer stood. */
  eclipseId?: string;
  /**
   * Over-the-horizon photos only: the setup, where the file page or the photographer states it. The demo uses it to show what each model
   * predicts for that photo (hidden height, visible height) next to the photo. Omit a field rather than guess it.
   */
  /** Over-the-horizon photos only: which of the ten objects (src/core/horizon-objects.ts) the photo shows, so the card can list the selected object's photos first. Omit if it shows none of them. */
  objectId?: string;
  horizon?: { eyeHeightM?: number; distanceKm?: number; targetLabel?: string; targetHeightM?: number; lensFocalMm?: number };
  /** Moon photos only: when the photo was taken (ISO 8601, UTC), if the file page states it. With lat/lon this lets the demo show what each model predicts for that moment. */
  takenAtUtc?: string;
  /** Moon photos only: our estimate of the clockwise tilt of lunar north from the photo's up, degrees, +-10. Estimated by eye from the image and labelled as such in the UI. Omit if unsure. */
  moonRollDeg?: number;
  /** Path under /photos/, JPEG or WebP, 200 KB or less. */
  file: string;
  width: number;
  height: number;
  /** Plain description, neutral wording. */
  caption: string;
  /** Where it was taken. lat is what selects the photo. */
  place?: string;
  lat?: number;
  lon?: number;
  /** Direction the camera faced, degrees from north, if known. */
  facingAzDeg?: number;
  author: string;
  /** e.g. "CC BY-SA 4.0", "CC0", "Public domain (NASA)". Copied from the file page, not from memory. */
  licence: string;
  licenceUrl: string;
  /** The Commons / NASA / ESO file page. */
  sourceUrl: string;
  /** ISO date the file page was checked. */
  verifiedOn: string;
  /** Changes made by us (resized, cropped). Required by some licences. */
  modifications?: string;
}

export interface PlaceSearch {
  /**
   * Debounced (250 ms) and cached (LRU, 50 queries). A newer call supersedes an older one:
   * the older promise rejects with an AbortError. Queries under 2 characters resolve to [].
   */
  search(query: string): Promise<Place[]>;
  cancel(): void;
}

export interface SkyCoreApi extends MoonCoreApi {
  // ---- geometry shared by both models (geo.ts) ----
  /** Globe: unit sphere. y is north. lon 0 faces +z, lon 90E faces +x. */
  globePoint(latDeg: number, lonDeg: number): Vec3;
  /** Flat: azimuthal equidistant from the north pole, radius = PI at the south pole ring. y = 0. */
  discPoint(latDeg: number, lonDeg: number): Vec3;
  /** The morph: t = 0 globe, t = 1 disc. Meridian arc length is preserved for every t. */
  surfacePoint(latDeg: number, lonDeg: number, t: number): Vec3;
  /** Outward normal of the morphed surface. */
  surfaceNormal(latDeg: number, lonDeg: number, t: number): Vec3;
  /** Local east/north/up at that point for the morphed surface. */
  surfaceFrame(latDeg: number, lonDeg: number, t: number): SurfaceFrame;
  /** Bounding sphere of the whole morphed surface, for camera framing. */
  morphBounds(t: number): { center: Vec3; radius: number };
  /** Inverse of globePoint. Accepts any non-zero vector. */
  fromGlobePoint(p: Vec3): LatLon;
  /** Inverse of discPoint. null outside the disc (radius > PI). */
  fromDiscPoint(p: Vec3): LatLon | null;
  /** Point at fraction u along the great circle from a to b (used for the same fly-to route in both models). */
  greatCircle(a: LatLon, b: LatLon, u: number): LatLon;
  greatCircleKm(a: LatLon, b: LatLon): number;

  // ---- time and sky, globe model (astro.ts) ----
  /** Greenwich mean sidereal time, degrees 0..360. */
  gmstDeg(epochMs: number): number;
  /** Precess a J2000 position to the date. Needed so Polaris sits where it really is. */
  precessFromJ2000(raDeg: number, decDeg: number, epochMs: number): { raDeg: number; decDeg: number };
  /** 3x3 row-major rotation in SCENE axes: apply to d(ra, dec) = (cos dec sin ra, sin dec, cos dec cos ra) to get the direction of date. The star shaders take this as a uniform so precession costs nothing per star. (core also exports precessionMatrixEquatorial.) */
  precessionMatrix(epochMs: number): readonly number[];
  /** Globe-model horizon coordinates of a fixed star (J2000 input, precession applied inside). */
  starAltAz(raDeg: number, decDeg: number, obs: LatLon, epochMs: number): AltAz;
  sunEquatorial(epochMs: number): { raDeg: number; decDeg: number; distanceAu: number };
  /** The point on Earth where the sun is overhead. Same point is used under the sun in the flat model. */
  subsolarPoint(epochMs: number): LatLon;
  sunAltAz(obs: LatLon, epochMs: number): AltAz;
  /** Sunrise/sunset for the local solar day containing epochMs (standard altitude -0.833 degrees). */
  sunEvents(obs: LatLon, epochMs: number): SunEvents;

  // ---- flat model (flat.ts) ----
  readonly DEFAULT_FLAT_PARAMS: Readonly<FlatParams>;
  /** 3D position of the sun in scene units: point under it is discPoint(subsolarPoint), height sunHeightKm. */
  flatSunPosition(epochMs: number, params: FlatParams): Vec3;
  flatSunView(obs: LatLon, epochMs: number, params: FlatParams): FlatSunView;
  /** Star position: above the disc point where the star is overhead (discPoint(dec, ra - GMST)), at the dome height there. */
  flatStarPosition(raDeg: number, decDeg: number, epochMs: number, params: FlatParams): Vec3;
  flatStarView(raDeg: number, decDeg: number, obs: LatLon, epochMs: number, params: FlatParams): FlatView;
  /** Where the vertical rotation axis (the point above the north-pole centre, at apex height) appears from here. */
  flatAxisView(obs: LatLon, params: FlatParams): FlatView;
  /** Every point the stars turn round, as seen from here: one (monopole, plane), two (bi-polar, north first), none (rectangle). 6.11.9. */
  flatAxes(obs: LatLon, params: FlatParams): { pole: "north" | "south"; view: FlatView }[];
  /** Dome height in scene units at disc radius rho (scene units). */
  flatDomeHeight(rho: number, params: FlatParams): number;

  // ---- stars (stars.ts) ----
  loadStars(signal?: AbortSignal): Promise<StarCatalogue>;
  /** Slider 0..1 -> magnitude limit (0 = about 2.0, 1 = 6.0). Monotonic. */
  magnitudeLimitFor(complexity: number): number;
  /** How many leading stars are at or brighter than magLimit. */
  countBrighterThan(cat: StarCatalogue, magLimit: number): number;

  // ---- places (geocode.ts) ----
  createPlaceSearch(opts?: { fetch?: typeof fetch; debounceMs?: number; cacheSize?: number }): PlaceSearch;

  // ---- photos (photos.ts) ----
  /** Manifest entries for a demo, best match first (closest latitude, same hemisphere, facing). */
  selectPhotos(photos: readonly PhotoRecord[], demo: PhotoRecord['demo'], obs: LatLon, facingAzDeg?: number): PhotoRecord[];
}

/* ------------------------------------------------------------------ the Moon (demo 3, "The Moon's face") */

/**
 * How the flat model's Moon is oriented. A stated assumption, shown in Model parameters, never a hidden constant.
 *  - 'down':   the face points straight down at the disc; the face's top (lunar north) points toward the disc centre. Default.
 *  - 'inward': the face points horizontally at the disc centre (as if locked to its circuit); lunar north is vertical.
 */
export type MoonFaceRule = 'down' | 'inward';

export interface MoonParams {
  /** Height of the flat-model Moon above the point under it. Default 5000 km (mirrors the sun's stated height). */
  moonHeightKm: number;
  /** Physical diameter of the flat-model Moon. Default 52 km (mirrors the sun's stated size). */
  moonDiameterKm: number;
  moonFace: MoonFaceRule;
}

/**
 * The Moon as one observer sees it, in the observer's SIGHT FRAME: x = right, y = up (zenith, projected on the
 * image plane), z = toward the observer (back along the line of sight). Right-handed. All Vec3 here are unit vectors in it.
 */
export interface MoonView extends AltAz {
  distanceKm: number;
  /** 2 * atan(radius / distance). Real Moon about 0.52 deg; the flat model gets whatever its stated geometry gives. */
  angularDiameterDeg: number;
  /** Lunar north (the Moon's spin axis, north end). */
  north: Vec3;
  /** Axis through the middle of the face the Moon shows. Globe model: (0, 0, 1) by definition (libration ignored). */
  face: Vec3;
  /** From the Moon toward the sun. Lights the Moon in the inset. Flat model: toward the flat-model sun. */
  sun: Vec3;
  /** Clockwise angle of lunar north from "up" in the image, atan2(north.x, north.y), -180..180. 0 = north up, 180 = upside down. */
  rollDeg: number;
  /** Angle between the face axis and the line of sight, 0..180. 0 = face-on, 90 = edge-on, over 90 = the face is turned away. */
  faceOffsetDeg: number;
  /** (1 + cos(angle between sun and the observer, as seen from the Moon)) / 2. */
  illuminatedFraction: number;
}

/** Implemented in src/core/moon.ts (Karan, K3). When it lands, SkyCoreApi becomes `extends MoonCoreApi` and api.check.ts checks both. */
export interface MoonCoreApi {
  readonly DEFAULT_MOON_PARAMS: Readonly<MoonParams>;
  /** Fills missing Moon fields (from a FlatParams in the store) with the defaults. */
  resolveMoonParams(p: Partial<MoonParams>): MoonParams;

  /** Apparent position of date (Meeus ch. 47 or better). distanceKm is Earth centre to Moon centre. */
  moonEquatorial(epochMs: number): { raDeg: number; decDeg: number; distanceKm: number };
  /** Lunar north pole, equatorial of date. Cassini-state model: ecliptic pole tilted 1.5424 deg toward ecliptic longitude (node + 90 deg). */
  moonPoleEquatorial(epochMs: number): { raDeg: number; decDeg: number };
  /** Same two directions in scene axes (Earth-fixed: direction d(ra - GMST, dec)). Unit vectors. Used to place and orient the Moon in the outside view. */
  moonSceneDirection(epochMs: number): Vec3;
  moonScenePole(epochMs: number): Vec3;

  /** Globe model. Topocentric altitude (parallax applied); roll computed with the geocentric direction (error under 1 deg). */
  moonView(obs: LatLon, epochMs: number): MoonView;
  /** Flat model: ground point = (dec, ra - GMST) through discPoint, plus moonHeightKm up. */
  flatMoonPosition(epochMs: number, params: FlatParams): Vec3;
  /** `lock`: the what-if "face locked to a place" (see core/moon.ts lockedBodyAxes). Omitted or null: the flat model's own face rule. */
  flatMoonView(obs: LatLon, epochMs: number, params: FlatParams, lock?: LatLon | null): MoonView;
  /** Same with explicit ground points under the Moon and the sun (golden tests, previews). */
  flatMoonViewFor(obs: LatLon, moonGround: LatLon, sunGround: LatLon, params: FlatParams, lock?: LatLon | null): MoonView;

  /**
   * How much of the segment a -> b is hidden by the Earth, 0..1, blended by morph:
   * globe = crosses the unit sphere; disc = crosses y = 0 inside radius PI. Used to fade the Earth. Pure.
   */
  earthOcclusion(a: Vec3, b: Vec3, morph: number, discK?: number, model?: FlatModelId): number;

  /**
   * First hour boundary at or after fromMs, within spanDays, at which the globe-model Moon is above minAltDeg (default 5)
   * at every point of the great circle a -> b. null if none. Hourly steps; must run in under 50 ms for 30 days.
   */
  findMoonUpTime(a: LatLon, b: LatLon, fromMs: number, spanDays: number, minAltDeg?: number): number | null;
}

/* ------------------------------------------------------------------ the lens (round 2, item 14) */

/** A labelled snap mark on the lens slider. Horizontal FOV, full-frame equivalent: 2 * atan(36 / (2 f)). */
export interface LensMark {
  key: 'telephoto' | 'portrait' | 'eye' | 'phone' | 'wide' | 'fisheye';
  label: string;
  /** Full-frame equivalent focal length, mm. null for the fisheye end. */
  focalMm: number | null;
  hFovDeg: number;
}

/**
 * Implemented in src/core/lens.ts (Karan, L1). Pure. The shader, the HUD, the labels, picking and the tests all use these
 * formulas, so a pixel maps to one angle everywhere. When it lands SkyCoreApi extends LensApi.
 *
 * Projection: r is the distance from the screen centre as a fraction of the HALF WIDTH (r = 1 at the left and right edges).
 *   rectilinear (normal perspective): tan(theta) = r * tan(h / 2)
 *   equidistant fisheye:              theta = r * (h / 2)
 *   theta(r) = (1 - w) * atan(r * tan(h / 2)) + w * r * (h / 2),  w = fisheyeBlend(h)
 * Both reach theta = h / 2 at r = 1, so the horizontal FOV label is true for every w.
 */
export interface LensApi {
  readonly FULL_FRAME_WIDTH_MM: 36;
  readonly LENS_MIN_DEG: 10;
  readonly LENS_MAX_DEG: 180;
  /** The 50 mm mark, 39.6 deg. */
  readonly LENS_DEFAULT_DEG: number;
  /** The 14 mm mark, 104.25 deg: the widest purely rectilinear value, and where the blend to fisheye starts. */
  readonly RECTILINEAR_MAX_DEG: number;
  /** Fully equidistant from here (130 deg). */
  readonly FISHEYE_FULL_DEG: number;
  readonly LENS_MARKS: readonly LensMark[];
  hFovFromFocalMm(mm: number): number;
  /** 18 / tan(h / 2) mm. Meaningful for rectilinear values only; the UI shows "Fisheye projection" above RECTILINEAR_MAX_DEG. */
  focalMmFromHFov(hDeg: number): number;
  /** three.js wants the vertical FOV: 2 * atan(tan(h / 2) / aspect). Only for the purely rectilinear range. */
  vFovFromHFov(hDeg: number, aspect: number): number;
  clampHFov(hDeg: number): number;
  /** 0 up to RECTILINEAR_MAX_DEG, 1 from FISHEYE_FULL_DEG, smoothstep between. */
  fisheyeBlend(hDeg: number): number;
  /** Angle from the optical axis (degrees) at radius r (0..1 of half width; may exceed 1 for the corners). */
  angleFromRadius(r: number, hDeg: number): number;
  /** Inverse of angleFromRadius (monotonic, bisection). Used by labels, HUD and picking in fisheye. */
  radiusFromAngle(thetaDeg: number, hDeg: number): number;
  /** Screen pixels per degree at the centre of the image, for a canvas widthPx wide. Sets the compass tape scale. */
  centrePxPerDeg(hDeg: number, widthPx: number): number;
}

/* ------------------------------------------------------------------ Demo 4: Flight paths (ARCHITECTURE 6.4) */

/*
 * Demo 4 (Flight paths) has no contract block here. Its maths, airport list and cited routes are core-only extras, like the other extras in
 * ARCHITECTURE 3: src/core/flights.ts, airports.ts and flight-routes.ts (Karan), imported by the demo module as `import * as core from '../../core'`.
 * The one cross-boundary hook is StageApi.setDiscScale in app.ts.
 */
