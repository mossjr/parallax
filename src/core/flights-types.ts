// Demo 4 (Flight paths) types. These lived at the end of src/contracts/core.ts until main dropped that block (Vikram, ARCHITECTURE 6.4: core-only, no contract block);
// they now live beside the code that implements them, and src/core/api.check.ts still checks core against FlightsCoreApi.
import type { LatLon, Vec3 } from "../contracts/core";

/** One airport from the OurAirports subset (public domain): type large_airport or medium_airport, scheduled_service = yes, with an IATA code. */
export interface Airport {
  iata: string;
  name: string;
  city: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
  lat: number;
  lon: number;
}

/** Where a published figure came from. Every time in the routes file has one; a route without one is not shipped. */
export interface SourceRef {
  url: string;
  /** YYYY-MM-DD the page was read. */
  retrieved: string;
  /** What the page says, in a few words, e.g. "QF27 SYD-SCL scheduled block, 2026 timetable". */
  note?: string;
}

/**
 * One curated, directional route (public/data/routes.json). The reverse direction is a separate record because scheduled times differ
 * by direction (winds, schedules). No figure from memory: skip the record if it cannot be cited.
 */
export interface RouteRecord {
  id: string;
  group: 'southern' | 'northern';
  /** IATA codes into the airports file. */
  from: string;
  to: string;
  /** Operating flight the figures were read for. */
  flightNumber: string;
  airline: string;
  /** Scheduled gate-to-gate time, minutes (includes taxi and any scheduled allowance). */
  blockMin: number;
  blockSource: SourceRef;
  /** Typical wheels-up to wheels-down time, minutes, where a source gives one. */
  airborneMin?: number;
  airborneSource?: SourceRef;
  /** Season or schedule period the times belong to, shown on the card. */
  period?: string;
}

/** Which time the "speed needed" lines use. */
export type RouteTimeBasis = 'airborne' | 'block';

/** A route on both models. All distances in km on the stated geometry; see 6.4.2. */
export interface FlightRoute {
  from: LatLon;
  to: LatLon;
  /** Matching latitude used (degrees, +N), and the scale k it gives. */
  matchLatDeg: number;
  k: number;
  /** Globe great circle, as lat/lon samples at equal distance steps, first = from, last = to. */
  globePath: LatLon[];
  /** The straight chord on the disc, mapped back to lat/lon (disc radius / k), equal distance steps on the disc. */
  flatPath: LatLon[];
  globeKm: number;
  /** Straight line on the disc at scale k. */
  flatKm: number;
  /** The globe's great-circle route drawn on the disc, measured along the drawn curve at scale k. */
  mappedKm: number;
  /** Cumulative distance along the mapped route at each globePath sample, km (samples are equal on the globe, not on the disc). */
  mappedCumKm: number[];
}

export interface FlightsCoreApi {
  readonly EQUATOR_MATCH_LAT_DEG: 0;
  /** Domain of the maths: +90 (pole, k = 1) down to -75 (ARCHITECTURE D24: the slider is 85 N to 75 S, clampMatchLat in flights-ui.ts). */
  readonly MATCH_LAT_MAX_DEG: 90;
  readonly MATCH_LAT_MIN_DEG: -75;
  readonly DEFAULT_CRUISE_KMH: number;
  /** k = sin(c0) / c0 with c0 = (90 - matchLatDeg) in radians. 1 at the pole, 2/PI at the equator, about 0.191 at 60S. */
  matchScale(matchLatDeg: number): number;
  /** Inverse of matchScale on the allowed range. null if k is outside [matchScale(MATCH_LAT_MIN_DEG), 1]. */
  matchLatForScale(k: number): number | null;
  /** Disc radius in km: k * PI * R. */
  discRadiusKm(k: number): number;
  /** Circumference of the matching circle, km: 2 * PI * R * cos(matchLat). Equal on both models. */
  ringCircumferenceKm(matchLatDeg: number): number;
  /** Like surfacePoint but with the disc scaled by k: x and z are multiplied by (1 - t) + t * k. The vertex shader uses the same formula. */
  surfacePointK(latDeg: number, lonDeg: number, t: number, k: number): Vec3;
  /** Inverse of the disc position at scale k. null outside the disc. */
  fromDiscPointK(p: Vec3, k: number): LatLon | null;
  /** Straight-line distance between two places on the disc, km, at scale k. */
  flatDistanceKm(a: LatLon, b: LatLon, k: number): number;
  /** Everything the demo draws and the card reads. n = samples per path (default 256). */
  flightRoute(a: LatLon, b: LatLon, matchLatDeg: number, n?: number): FlightRoute;
  /** The scale at which the straight disc distance equals the great-circle distance for this pair, and the matching latitude it corresponds to (null if kStar > 1 or below the slider cap). */
  breakEvenMatchLat(a: LatLon, b: LatLon): { kStar: number; matchLatDeg: number | null };
  /** Position after travelling distanceKm along a path of equal-step samples (clamped to the ends). */
  positionAlong(path: readonly LatLon[], totalKm: number, distanceKm: number): LatLon;
  /** Same for the mapped route, whose samples are not equally spaced on the disc: uses mappedCumKm. */
  positionAlongCumulative(path: readonly LatLon[], cumKm: readonly number[], distanceKm: number): LatLon;
  hoursAtSpeed(distanceKm: number, speedKmh: number): number;
  speedNeededKmh(distanceKm: number, hours: number): number;
  /** Airports subset and routes, loaded lazily (dynamic import / fetch of /data/airports.json and /data/routes.json). */
  loadAirports(): Promise<readonly Airport[]>;
  loadRoutes(): Promise<readonly RouteRecord[]>;
  searchAirports(airports: readonly Airport[], query: string, limit?: number): Airport[];
}
