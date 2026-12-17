// Choosing which real photographs to show beside a demo. The manifest itself (public/photos/photos.json) is data; this is the ranking.
import type { LatLon, PhotoRecord } from "../contracts/core";
import { norm180 } from "./geo";

/** Within this many degrees of the equator a place counts as "equatorial": every hemisphere matches. */
export const EQUATORIAL_BAND_DEG = 10;

const hemisphere = (lat: number): "N" | "S" | "E" => (Math.abs(lat) <= EQUATORIAL_BAND_DEG ? "E" : lat > 0 ? "N" : "S");

/**
 * Manifest entries for a demo, best match first. Ranking, in order:
 *  1. photos taken in the same hemisphere as the observer (an equatorial photo matches an equatorial observer, and is next-best for anyone
 *     within 20 degrees of the equator);
 *  2. closest latitude, in 5 degree steps (so facing can decide between photos at about the same latitude);
 *  3. closest facing direction, when the caller supplies one;
 *  4. closest latitude exactly, then id (stable).
 * Photos with no latitude go last. A different demo's photos are never returned.
 */
export function selectPhotos(photos: readonly PhotoRecord[], demo: PhotoRecord["demo"], obs: LatLon, facingAzDeg?: number): PhotoRecord[] {
  const mine = hemisphere(obs.lat);
  const scored = photos
    .filter((p) => p.demo === demo)
    .map((p) => {
      const lat = p.lat;
      let tier = 3;
      let dLat = 999;
      if (lat !== undefined) {
        // a photo filed as equatorial belongs to the equatorial group whatever its exact latitude (the Paranal ones are at 24.6 S)
        const theirs = p.kind === "trails-equator" || p.kind === "moon-equator" ? "E" : hemisphere(lat);
        tier = theirs === mine ? 0 : theirs === "E" || mine === "E" ? 1 : 2;
        dLat = Math.abs(lat - obs.lat);
      }
      const dFacing = facingAzDeg !== undefined && p.facingAzDeg !== undefined ? Math.abs(norm180(p.facingAzDeg - facingAzDeg)) : 180;
      return { p, tier, bucket: Math.round(dLat / 5), dFacing, dLat };
    });
  scored.sort((a, b) => a.tier - b.tier || a.bucket - b.bucket || a.dFacing - b.dFacing || a.dLat - b.dLat || a.p.id.localeCompare(b.p.id));
  return scored.map((s) => s.p);
}
