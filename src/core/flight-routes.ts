// The curated route library for Demo 4 ("Flight paths"). Every figure was READ from the page named in `sources` on `retrieved`; none is from memory.
// A route is skipped if it cannot be cited. Airports are IATA codes that resolve against public/data/airports.json (OurAirports).
//
// What the times are (be exact; the page does not say more):
//   scheduledMin: the timetable's departure-to-arrival time ("The timetable allows ..." / "Scheduled Duration" on Airportia's flight page),
//                 which is gate-to-gate block time as published, not time in the air.
//   typicalMin:   "the median flight time of the last N flights that landed" (Airportia). Airportia does not define 'flight time' further; its flight
//                 pages list actual departure and arrival times, so this is typical ACTUAL departure-to-arrival time, not wheels-up to wheels-down.
//   No source read here separates airborne time from block time, so there is no `airborneMin`. Add one only with a source that does.
// Airportia and Air Miles Calculator are third-party aggregators. Times move from day to day (LA810's typical time read 12 h 5 min and 12 h 10 min within
// one afternoon), so each figure is a snapshot with its date.
import type { Airport } from "./airports";

export type RouteGroup = "southern" | "northern" | "crossing";

export interface Citation {
  name: string;
  url: string;
  /** What this page was used for. */
  supports: string;
  retrieved: string;
}

export interface FlightRoute {
  id: string;
  /** IATA flight number as listed on the source page, no spaces. */
  flightNumber: string;
  airline: string;
  from: string;
  to: string;
  /** southern: both airports in the southern hemisphere; northern: both north; crossing: one each side of the equator. */
  group: RouteGroup;
  /** Nonstop. Every route here is. (LATAM's LA800 from Sydney is NOT: it stops in Auckland. Only the Auckland to Santiago leg is listed.) */
  nonstop: true;
  scheduledMin: number;
  typicalMin: number;
  /** Great-circle distance published by the aggregator, km (haversine, sphere), and the ellipsoidal figure from the second source. */
  published: { haversineKm: number; ellipsoidKm: number };
  sources: Citation[];
  /** One neutral line for the card where something needs saying. */
  note?: string;
}

const RETRIEVED = "2026-12-17";
const airportia = (path: string, supports: string): Citation => ({ name: "Airportia", url: `https://www.airportia.com/${path}`, supports, retrieved: RETRIEVED });
const amc = (pair: string): Citation => ({ name: "Air Miles Calculator", url: `https://www.airmilescalculator.com/distance/${pair}/`, supports: "great-circle distance (haversine and Vincenty) and airport coordinates", retrieved: RETRIEVED });

export const FLIGHT_ROUTES: readonly FlightRoute[] = Object.freeze([
  {
    id: "la810-syd-scl",
    flightNumber: "LA810",
    airline: "LATAM Airlines",
    from: "SYD",
    to: "SCL",
    group: "southern",
    nonstop: true,
    scheduledMin: 12 * 60 + 50,
    typicalMin: 12 * 60 + 10,
    published: { haversineKm: 11340.4, ellipsoidKm: 11362.6 },
    sources: [airportia("flights/la810/sydney/santiago/", "scheduled 12 h 50 min, typical 12 h 10 min"), airportia("route/sydney-santiago-flights-syd-scl/", "route distance 11,340 km, typical 12 h 10 min over the last 10 flights"), amc("syd-to-scl")],
  },
  {
    id: "qf27-syd-scl",
    flightNumber: "QF27",
    airline: "Qantas",
    from: "SYD",
    to: "SCL",
    group: "southern",
    nonstop: true,
    scheduledMin: 12 * 60 + 30,
    typicalMin: 12 * 60,
    published: { haversineKm: 11340.4, ellipsoidKm: 11362.6 },
    sources: [airportia("flights/qf27/sydney/santiago/", "scheduled 12 h 30 min, typical 12 h"), airportia("route/sydney-santiago-flights-syd-scl/", "route distance 11,340 km"), amc("syd-to-scl")],
  },
  {
    id: "la804-mel-scl",
    flightNumber: "LA804",
    airline: "LATAM Airlines",
    from: "MEL",
    to: "SCL",
    group: "southern",
    nonstop: true,
    scheduledMin: 12 * 60 + 55,
    typicalMin: 12 * 60 + 15,
    published: { haversineKm: 11295.4, ellipsoidKm: 11318.5 },
    sources: [airportia("flights/la804/melbourne/santiago/", "scheduled 12 h 55 min, typical 12 h 15 min"), airportia("route/melbourne-santiago-flights-mel-scl/", "route distance 11,295 km"), amc("mel-to-scl")],
  },
  {
    id: "la800-akl-scl",
    flightNumber: "LA800",
    airline: "LATAM Airlines",
    from: "AKL",
    to: "SCL",
    group: "southern",
    nonstop: true,
    scheduledMin: 11 * 60 + 5,
    typicalMin: 10 * 60 + 30,
    published: { haversineKm: 9653.0, ellipsoidKm: 9673.7 },
    sources: [airportia("flights/la800/auckland/santiago/", "scheduled 11 h 5 min, flight usually takes about 10 h 30 min"), airportia("route/auckland-santiago-flights-akl-scl/", "route distance 9,653 km, typical 10 h 30 min"), amc("akl-to-scl")],
    note: "LA800 is Sydney to Auckland to Santiago. Only the nonstop Auckland to Santiago leg is used here.",
  },
  {
    id: "qf63-syd-jnb",
    flightNumber: "QF63",
    airline: "Qantas",
    from: "SYD",
    to: "JNB",
    group: "southern",
    nonstop: true,
    scheduledMin: 14 * 60 + 30,
    typicalMin: 13 * 60 + 30,
    published: { haversineKm: 11023.8, ellipsoidKm: 11043.7 },
    sources: [airportia("flights/qf63/sydney/johannesburg/", "scheduled 14 h 30 min, typical 13 h 30 min"), airportia("route/sydney-johannesburg-flights-syd-jnb/", "route distance 11,023 km"), amc("syd-to-jnb")],
  },
  {
    id: "sa281-per-jnb",
    flightNumber: "SA281",
    airline: "South African Airways",
    from: "PER",
    to: "JNB",
    group: "southern",
    nonstop: true,
    scheduledMin: 11 * 60 + 15,
    typicalMin: 10 * 60 + 40,
    published: { haversineKm: 8309.6, ellipsoidKm: 8325.0 },
    sources: [airportia("flights/sa281/perth/johannesburg/", "scheduled 11 h 15 min, typical 10 h 40 min"), airportia("route/perth-johannesburg-flights-per-jnb/", "route distance 8,309 km, typical 10 h 40 min over the last 13 flights"), amc("per-to-jnb")],
  },
  {
    id: "jj8059-jnb-gru",
    flightNumber: "JJ8059",
    airline: "LATAM Airlines Brasil",
    from: "JNB",
    to: "GRU",
    group: "southern",
    nonstop: true,
    scheduledMin: 9 * 60 + 50,
    typicalMin: 9 * 60 + 25,
    published: { haversineKm: 7439.2, ellipsoidKm: 7451.8 },
    sources: [airportia("flights/jj8059/johannesburg/sao-paulo/", "scheduled 9 h 50 min, typical 9 h 25 min"), airportia("route/johannesburg-sao-paulo-flights-jnb-gru/", "route distance 7,439 km"), amc("jnb-to-gru")],
  },
  {
    id: "qf11-syd-lax",
    flightNumber: "QF11",
    airline: "Qantas",
    from: "SYD",
    to: "LAX",
    group: "crossing",
    nonstop: true,
    scheduledMin: 13 * 60 + 45,
    typicalMin: 12 * 60 + 50,
    published: { haversineKm: 12061.1, ellipsoidKm: 12050.7 },
    sources: [airportia("flights/qf11/sydney/los-angeles/", "scheduled 13 h 45 min, typical 12 h 50 min"), airportia("route/sydney-los-angeles-flights-syd-lax/", "route distance 12,061 km"), amc("syd-to-lax")],
    note: "Crosses the equator.",
  },
  {
    id: "ba175-lhr-jfk",
    flightNumber: "BA175",
    airline: "British Airways",
    from: "LHR",
    to: "JFK",
    group: "northern",
    nonstop: true,
    scheduledMin: 8 * 60,
    typicalMin: 7 * 60 + 25,
    published: { haversineKm: 5539.7, ellipsoidKm: 5554.5 },
    sources: [airportia("flights/ba175/london/new-york/", "scheduled 8 h (the page gives no separate typical-duration line; its text says the flight usually takes about 7 h 25 min)"), airportia("route/london-new-york-flights-lhr-jfk/", "route distance 5,539 km"), amc("lhr-to-jfk")],
  },
  {
    id: "jl15-lax-hnd",
    flightNumber: "JL15",
    airline: "Japan Airlines",
    from: "LAX",
    to: "HND",
    group: "northern",
    nonstop: true,
    scheduledMin: 12 * 60 + 5,
    typicalMin: 11 * 60 + 30,
    published: { haversineKm: 8812.4, ellipsoidKm: 8831.4 },
    sources: [airportia("flights/jl15/los-angeles/tokyo/", "scheduled 12 h 5 min, typical 11 h 30 min"), airportia("route/los-angeles-tokyo-flights-lax-hnd/", "route distance 8,812 km"), amc("lax-to-hnd")],
  },
]);

export const ROUTE_GROUP_LABELS: Readonly<Record<RouteGroup, string>> = { southern: "Southern hemisphere", northern: "Northern hemisphere", crossing: "Crossing the equator" };

export const routesInGroup = (g: RouteGroup): FlightRoute[] => FLIGHT_ROUTES.filter((r) => r.group === g);
export const routeById = (id: string): FlightRoute | undefined => FLIGHT_ROUTES.find((r) => r.id === id);

/** Resolves a route's two airports against the loaded list. Returns null if either code is missing. */
export function resolveRoute(route: FlightRoute, byIata: ReadonlyMap<string, Airport>): { from: Airport; to: Airport } | null {
  const from = byIata.get(route.from);
  const to = byIata.get(route.to);
  return from && to ? { from, to } : null;
}

/** Credits for the Credits view: every third-party source behind the library, once each. */
export const FLIGHT_CREDITS = Object.freeze([
  { name: "OurAirports", url: "https://ourairports.com/data/", licence: "Public Domain, no guarantee of accuracy or fitness for use", use: "airport names and coordinates" },
  { name: "Airportia", url: "https://www.airportia.com/", licence: "third-party page; figures quoted as read, with the date", use: "scheduled and typical flight times per flight number" },
  { name: "Air Miles Calculator", url: "https://www.airmilescalculator.com/", licence: "third-party page; figures quoted as read, with the date", use: "published great-circle distances (haversine and Vincenty) used to check our maths" },
]);
