// Live smoke test for place search (NOT part of CI): asks the real Open-Meteo API for "Hervey Bay" through createPlaceSearch.
//   node --dns-result-order=ipv4first scripts/geocode-smoke.ts
// (On some networks Node's fetch times out over IPv6 while curl and browsers work; the flag makes Node try IPv4 first.)
import { createPlaceSearch } from "../src/core/geocode.ts";

const search = createPlaceSearch({ debounceMs: 0 });
const places = await search.search("Hervey Bay");
const first = places[0];
if (!first) throw new Error("no results");
console.log(`${places.length} results; first: ${first.name}, ${first.region ?? "-"}, ${first.country ?? "-"} at ${first.lat.toFixed(2)}, ${first.lon.toFixed(2)} (${first.timezone ?? "no timezone"})`);
if (Math.abs(first.lat - -25.29) > 0.1 || Math.abs(first.lon - 152.77) > 0.2) throw new Error("Hervey Bay is not where we expect");
console.log("ok");
