// Flight paths round 2 (ARCHITECTURE 6.4.10): the typical cruise speed for each route's aircraft type, and the two small pieces of route arithmetic the comparison needs.
// Pure data and maths (no DOM, no three.js), so every number can be tested on its own.
//
// Where each number comes from:
//   - The cruise MACH of each aircraft type is the manufacturer's (or, for the A340-300, SKYbrary's table, which says it is indicative); each has a URL, the date it was read and the words used.
//   - The km/h is our arithmetic: Mach x 295.07 m/s (the ISA speed of sound at 11 km) x 3.6. It is a true airspeed at about 11 km in standard air, not a ground speed.
//   - The aircraft type of each route is what a public flight-information page listed for that flight when we read it (routes.json, `aircraft`). Airlines swap types, so it is a
//     typical, not a promise. A route with no type that a source states uses the general figure (Mach 0.85) and says so.
import type { SourceRef } from "./flights-types";
import { CRUISE_REFERENCES, DEFAULT_CRUISE_KMH, ISA_SPEED_OF_SOUND_11KM_MS } from "./flights";

const R = "2026-12-17";

/** Mach number to km/h at 11 km in the ISA: our arithmetic. */
export const machToKmh = (mach: number): number => mach * ISA_SPEED_OF_SOUND_11KM_MS * 3.6;

export interface AircraftType {
  id: string;
  /** As the flight-information pages write it. */
  label: string;
  /** The typical cruise Mach number the source gives for this type. */
  mach: number;
  /** What the source says, in a few words (a quotation of 25 words or fewer). */
  said: string;
  sources: readonly SourceRef[];
  /** Where another source reads a different number, if one does (kept visible, not averaged). */
  alsoRead?: { mach: number; source: SourceRef };
}

export const AIRCRAFT_TYPES: readonly AircraftType[] = Object.freeze([
  {
    id: "b789",
    label: "Boeing 787-9",
    mach: 0.85,
    said: "Boeing's product table lists the 787-8 at 'Cruising speed Mach 0.85' and its 787-10 payload/range chart is drawn at 'MACH 0.85 CRUISE'; we use the same figure for the 787-9 between them.",
    sources: [
      { url: "https://www.boeing.com/content/dam/boeing/v2/company/history/pdf/Boeing_Products.pdf", retrieved: R, note: "Boeing, Select Products in Boeing History, 787 table (model 787-8): Cruising speed Mach 0.85" },
      { url: "https://www.boeing.com/content/dam/boeing/v2/airports/acaps/787_ACAP_Rev_Q.pdf", retrieved: R, note: "787 Airplane Characteristics for Airport Planning, Rev Q, section 3.2.3 (787-10): MACH 0.85 CRUISE" },
    ],
  },
  {
    id: "a388",
    label: "Airbus A380-800",
    mach: 0.85,
    said: "'It offers a cruise Mach number of M 0.85'",
    sources: [{ url: "https://www.airbus.com/sites/default/files/2021-12/EN-Airbus-A380-Facts-and-Figures-December-2021_0.pdf", retrieved: R, note: "Airbus A380 Facts and Figures, December 2021: It offers a cruise Mach number of M 0.85" }],
  },
  {
    id: "a35k",
    label: "Airbus A350-1000",
    mach: 0.85,
    said: "A350 Family Facts and Figures, technical table: 'Cruise Mach 0.85' for the A350-900 and A350-1000",
    sources: [{ url: "https://mediaassets.airbus.com/pm_38_779_779058-n6v35af71o.pdf", retrieved: R, note: "Airbus A350 Family Facts and Figures, January 2026: Cruise Mach 0.85 (A350-900 and A350-1000)" }],
  },
  {
    id: "b772",
    label: "Boeing 777-200",
    mach: 0.84,
    said: "'Flying at Mach 0.84' (Boeing's 777 page, for the 777 family)",
    sources: [{ url: "https://www.boeing.com/commercial/777/design-highlights", retrieved: R, note: "Boeing, 777 Design Highlights: Flying at Mach 0.84, virtually the same speed as the 787 and 747-8" }],
  },
  {
    id: "a332",
    label: "Airbus A330-200",
    mach: 0.82,
    said: "Airbus A330 Family Facts and Figures, technical table: 'Cruise Mach 0.82' (the table's engine is the Trent 7000, so strictly the A330neo's)",
    sources: [{ url: "https://www.airbus.com/sites/default/files/2025-11/Airbus-A330-Family-Facts-and-Figures-%20November-2025.pdf", retrieved: R, note: "Airbus A330 Family Facts and Figures, November 2025: Cruise Mach 0.82 (table with Trent 7000 engines, the A330neo)" }],
    alsoRead: { mach: 0.81, source: { url: "https://skybrary.aero/aircraft/a332", retrieved: R, note: "SKYbrary A332 indicative performance data: Cruise TAS 470 kts, MACH 0.81" } },
  },
  {
    id: "a343",
    label: "Airbus A340-300",
    mach: 0.82,
    said: "SKYbrary's indicative performance data for the A340-300: Cruise, MACH 0.82 (TAS 490 kts)",
    sources: [{ url: "https://skybrary.aero/aircraft/a343", retrieved: R, note: "SKYbrary A343 indicative performance data: Cruise MACH 0.82 (TAS 490 kts)" }],
  },
] satisfies readonly AircraftType[]);

export const aircraftTypeById = (id: string | undefined): AircraftType | undefined => (id === undefined ? undefined : AIRCRAFT_TYPES.find((t) => t.id === id));

/** What a route record says about its aircraft (routes.json `aircraft`). */
export interface RouteAircraft {
  typeId: string;
  /** The page that listed it, the date, and the exact words. */
  source: SourceRef;
}

/** The same shape as the comparison's CruiseRef (demos/flights/compare.ts), plus what kind of figure it is. */
export interface CruiseSpec {
  kmh: number;
  minKmh: number;
  maxKmh: number;
  label: string;
  basis: string;
  sources: readonly SourceRef[];
  /** true when no source states this route's aircraft type and the general figure is used. */
  general: boolean;
  typeId?: string;
  mach?: number;
}

/** The general figure: Mach 0.85 (a modern widebody), rounded to the 900 km/h the cruise slider starts at, in a band from the narrowbody's Mach 0.79 to the widebody's Mach 0.85. */
export const GENERAL_CRUISE_SPEC: Readonly<CruiseSpec> = Object.freeze({
  kmh: DEFAULT_CRUISE_KMH,
  minKmh: CRUISE_REFERENCES.narrowbodyKmh,
  maxKmh: CRUISE_REFERENCES.widebodyKmh,
  label: "General figure",
  basis: "No source we could read states this route's aircraft type, so the general figure is used: Mach 0.85 at 11 km is 902.9 km/h (our arithmetic on the ISA speed of sound), rounded to 900.",
  sources: CRUISE_REFERENCES.sources,
  general: true,
});

/** The typical cruise speed for a route record: its aircraft type's, or the general figure. */
export function routeCruise(record: { aircraft?: RouteAircraft } | undefined): CruiseSpec {
  const t = aircraftTypeById(record?.aircraft?.typeId);
  if (!t || !record?.aircraft) return GENERAL_CRUISE_SPEC;
  const kmh = machToKmh(t.mach);
  return {
    kmh,
    minKmh: kmh,
    maxKmh: kmh,
    label: `${t.label}, Mach ${t.mach}`,
    basis: `Mach ${t.mach} (${t.said}) at 11 km is ${kmh.toFixed(1)} km/h (our arithmetic on the ISA speed of sound). The aircraft type is what a flight-information page listed for this flight when we read it.`,
    sources: [record.aircraft.source, ...t.sources],
    general: false,
    typeId: t.id,
    mach: t.mach,
  };
}

/** The shaded band on the chart: the lowest and the highest cruise speed among these routes' types (6.4.10). */
export function cruiseBand(records: readonly ({ aircraft?: RouteAircraft } | undefined)[]): { minKmh: number; maxKmh: number } {
  const v = records.map((r) => routeCruise(r).kmh);
  if (v.length === 0) return { minKmh: GENERAL_CRUISE_SPEC.minKmh, maxKmh: GENERAL_CRUISE_SPEC.maxKmh };
  return { minKmh: Math.min(...v), maxKmh: Math.max(...v) };
}
