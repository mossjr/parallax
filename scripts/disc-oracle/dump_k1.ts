// QA dump (run from a checkout of the app): the live flat model at k = 1, for oracle calibration. Not part of the app.
import { flatSunViewFor, flatParams } from "../../src/core/flat";
const out: unknown[] = [];
const lats = [-75, -45, -27, -5, 12, 30, 51.5, 80];
const lons = [-170, -90, -30, 0, 45, 153];
let id = 0;
for (const h of [52, 4828, 5000]) for (const oLat of lats) for (const oLon of lons) for (const gLat of [-60, -10, 23.4, 67]) for (const gLon of [-120, 10, 100]) {
  const v = flatSunViewFor({ lat: oLat, lon: oLon }, { lat: gLat, lon: gLon }, flatParams({ sunHeightKm: h }));
  out.push({ kind: "sun", id: id++, k: 1, obs: [oLat, oLon], ground: [gLat, gLon], heightKm: h, altDeg: v.altDeg, azDeg: v.azDeg, groundKm: v.groundDistanceKm });
}
console.log(JSON.stringify(out));
