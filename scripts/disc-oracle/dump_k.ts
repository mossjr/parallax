// QA dump (run from a checkout of the app): the flat model at several match latitudes, for disc.py check. Not part of the app.
import { flatSunViewFor, flatStarView, flatStarPosition, flatParams, flatLightDay } from "../../src/core/flat";
import { flatMoonViewFor } from "../../src/core/moon";
import { flatDistanceKm, matchScale } from "../../src/core/flights";
const out: unknown[] = [];
let id = 0;
const MLs = [90, 45, 20, 0, -45, -75];
const places = [[-27, 153], [51.5, -0.1], [-33.9, 18.4], [0, 100], [35, 139], [-75, 0], [89, 20]];
const grounds = [[23.4, 40], [-23.4, -100], [0, 0], [10, 170], [-60, 30]];
const R = 6371.0088;
for (const ml of MLs) {
  const k = matchScale(ml);
  const p = flatParams({ matchLatDeg: ml });
  for (const [oLat, oLon] of places) for (const [gLat, gLon] of grounds) {
    const v = flatSunViewFor({ lat: oLat!, lon: oLon! }, { lat: gLat!, lon: gLon! }, p);
    out.push({ kind: "sun", id: id++, k, obs: [oLat, oLon], ground: [gLat, gLon], heightKm: p.sunHeightKm, altDeg: v.altDeg, azDeg: v.azDeg, groundKm: v.groundDistanceKm, inLight: v.inLight, ml });
    const mv = flatMoonViewFor({ lat: oLat!, lon: oLon! }, { lat: gLat!, lon: gLon! }, { lat: 0, lon: 0 }, p) as unknown as { altDeg: number; azDeg: number; distanceKm: number };
    out.push({ kind: "moon", id: id++, k, obs: [oLat, oLon], ground: [gLat, gLon], heightKm: 0, moonHeightFromParams: true, altDeg: mv.altDeg, azDeg: mv.azDeg, distKm: mv.distanceKm, ml });
  }
  // stars: the ground point comes from the k = 1 position (precession and sidereal time do not depend on k); the k dependence is checked by disc.py
  for (const [ra, dec] of [[101.29, -16.72], [88.79, 7.41], [37.95, 89.26], [186.65, -63.1], [213.9, 19.18]]) for (const t of [1.7e12, 1.76e12]) for (const [oLat, oLon] of places) {
    const p1 = flatStarPosition(ra!, dec!, t, flatParams({}));
    const rho1 = Math.hypot(p1[0], p1[2]);
    const gLat = 90 - (rho1 * 180) / Math.PI, gLon = (Math.atan2(p1[0], p1[2]) * 180) / Math.PI;
    const v = flatStarView(ra!, dec!, { lat: oLat!, lon: oLon! }, t, p);
    out.push({ kind: "star", id: id++, k, obs: [oLat, oLon], ground: [gLat, gLon], apexKm: p.starApexHeightKm, altDeg: v.altDeg, azDeg: v.azDeg, groundKm: NaN, ml });
  }
  for (const [a, b] of [[[-33.9, 151.2], [-33.4, -70.8]], [[51.5, -0.1], [40.6, -73.8]], [[-33.9, 151.2], [51.5, -0.1]], [[1.3, 103.8], [9.0, 38.7]]]) {
    out.push({ kind: "dist", id: id++, k, a, b, km: flatDistanceKm({ lat: a![0]!, lon: a![1]! } as never, { lat: b![0]!, lon: b![1]! } as never, k), ml });
  }
}
console.log(JSON.stringify(out, (_, v) => (typeof v === "number" && !Number.isFinite(v) ? null : v)));
