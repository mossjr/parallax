// The quick-pick locations shared by every demo (one list, not one per demo). Order and labels are Kyle's (via Arjun, round 2 item 12).
// Coordinates are NOT from memory: each entry names the page it was read from, with the date, and `scripts/fetch-place-coords.ts`
// reads them again from Wikipedia's coordinate data; `scripts/check-place-coords.ts` cross-checks the cities against GeoNames
// (through Open-Meteo geocoding) and asks Open-Meteo for each time zone. Where a source gives only arc-minutes, so does this file.
import type { Place } from "../contracts/core";

export type QuickPlaceGroup = "poles-equator" | "cities" | "observatories";

export interface QuickPlace {
  id: string;
  /** What the chip says. */
  label: string;
  group: QuickPlaceGroup;
  lat: number;
  lon: number;
  /** IANA zone used only to display local times (from Open-Meteo for these coordinates). */
  timezone: string;
  /** One neutral line shown with the chip or in the place card, where Kyle asked for one. */
  note?: string;
  /** Where the coordinates were read, and when. */
  source: { name: string; url: string; retrieved: string };
}

const wiki = (title: string, retrieved = "2026-12-17") => ({ name: `Wikipedia: ${title}`, url: `https://en.wikipedia.org/wiki/${encodeURI(title.replace(/ /g, "_"))}`, retrieved });

export const QUICK_PLACE_GROUP_LABELS: Readonly<Record<QuickPlaceGroup, string>> = {
  "poles-equator": "Poles & equator",
  cities: "Cities",
  observatories: "Observatories",
};

export const QUICK_PLACES: readonly QuickPlace[] = [
  // The geographic pole, not the magnetic one (the magnetic pole wanders, near 86 N, and has no effect on the stars).
  { id: "north-pole", label: "North Pole", group: "poles-equator", lat: 90, lon: 0, timezone: "Etc/GMT", note: "Polaris is almost overhead", source: wiki("North Pole") },
  { id: "alert", label: "Alert, Nunavut", group: "poles-equator", lat: 82.5, lon: -62.35, timezone: "America/Iqaluit", note: "The northernmost permanently inhabited place", source: wiki("Alert, Nunavut") },
  { id: "south-pole", label: "South Pole (Amundsen–Scott Station)", group: "poles-equator", lat: -90, lon: 0, timezone: "Antarctica/McMurdo", source: wiki("Amundsen–Scott South Pole Station") },
  { id: "quito", label: "Quito, Ecuador (equator)", group: "poles-equator", lat: -0.22, lon: -78.5125, timezone: "America/Guayaquil", note: "Both celestial poles lie close to the horizon", source: wiki("Quito") },
  { id: "calgary", label: "Calgary, Alberta, Canada", group: "cities", lat: 51.0475, lon: -114.0625, timezone: "America/Edmonton", source: wiki("Calgary") },
  // Same point as the app's default start place (Open-Meteo/GeoNames id 6354957, ARCHITECTURE 8). Wikipedia's article point is the wider bay area, -25.29, 152.84.
  { id: "hervey-bay", label: "Hervey Bay, Queensland, Australia", group: "cities", lat: -25.2876, lon: 152.7694, timezone: "Australia/Brisbane", source: { name: "GeoNames 6354957 via Open-Meteo geocoding", url: "https://www.geonames.org/6354957", retrieved: "2026-12-17" } },
  { id: "london", label: "London, UK", group: "cities", lat: 51.5072, lon: -0.1275, timezone: "Europe/London", source: wiki("London") },
  { id: "paranal", label: "Paranal Observatory, Atacama, Chile", group: "observatories", lat: -24.6272, lon: -70.4042, timezone: "America/Santiago", note: "Home of the Very Large Telescope", source: wiki("Paranal Observatory") },
  { id: "maunakea", label: "Mauna Kea Observatories, Hawaii", group: "observatories", lat: 19.8222, lon: -155.4749, timezone: "Pacific/Honolulu", source: wiki("Maunakea Observatories") },
  { id: "siding-spring", label: "Siding Spring Observatory, NSW, Australia", group: "observatories", lat: -31.2733, lon: 149.0644, timezone: "Australia/Sydney", source: wiki("Siding Spring Observatory") },
  { id: "roque", label: "Roque de los Muchachos, La Palma, Canary Islands", group: "observatories", lat: 28.7636, lon: -17.8947, timezone: "Atlantic/Canary", source: wiki("Roque de los Muchachos Observatory") },
];

/** Hervey Bay stays the start location (Arjun). */
export const DEFAULT_PLACE_ID = "hervey-bay";

export const findQuickPlace = (id: string): QuickPlace | undefined => QUICK_PLACES.find((p) => p.id === id);

/** The shape the shell's place state uses. */
export function quickPlaceToPlace(q: QuickPlace): Place {
  return { name: q.label, lat: q.lat, lon: q.lon, timezone: q.timezone };
}
