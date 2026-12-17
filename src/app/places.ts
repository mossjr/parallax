// The quick-pick places every demo shares (and the Moon demo's city pickers will use). One list, from core/places.ts, where each
// entry carries the page its coordinates were read from. This file only turns them into the shapes the app uses.
import type { Place } from "../contracts/core";
import { DEFAULT_PLACE_ID, QUICK_PLACES, QUICK_PLACE_GROUP_LABELS, findQuickPlace, type QuickPlace, type QuickPlaceGroup } from "../core/places";

export { QUICK_PLACE_GROUP_LABELS };
export type { QuickPlace, QuickPlaceGroup };

/** "Calgary, Alberta, Canada" is the name Calgary with the region "Alberta, Canada"; "South Pole (Amundsen–Scott Station)" the name South Pole with "Amundsen–Scott Station". */
export function toPlace(q: QuickPlace): Place {
  const comma = q.label.indexOf(",");
  const paren = q.label.indexOf("(");
  const cut = [comma, paren].filter((i) => i > 0).sort((a, b) => a - b)[0];
  if (cut === undefined) return { name: q.label, lat: q.lat, lon: q.lon, timezone: q.timezone };
  const region = q.label.slice(cut + (q.label[cut] === "," ? 1 : 0)).trim().replace(/^\((.*)\)$/, "$1");
  return { name: q.label.slice(0, cut).trim(), region, lat: q.lat, lon: q.lon, timezone: q.timezone };
}

/** The place the app starts at. */
export const HERVEY_BAY: Place = toPlace(findQuickPlace(DEFAULT_PLACE_ID)!);

export interface PlaceGroup {
  id: QuickPlaceGroup;
  label: string;
  places: { quick: QuickPlace; place: Place }[];
}

/** In Kyle's order: Poles & equator, Cities, Observatories. */
export function quickPlaceGroups(): PlaceGroup[] {
  const order: QuickPlaceGroup[] = ["poles-equator", "cities", "observatories"];
  return order.map((id) => ({
    id,
    label: QUICK_PLACE_GROUP_LABELS[id],
    places: QUICK_PLACES.filter((q) => q.group === id).map((quick) => ({ quick, place: toPlace(quick) })),
  }));
}

/** The quick place at (about) these coordinates, if the current place is one of them. */
export function quickPlaceAt(lat: number, lon: number): QuickPlace | undefined {
  return QUICK_PLACES.find((q) => Math.abs(q.lat - lat) < 1e-6 && Math.abs(q.lon - lon) < 1e-6);
}
