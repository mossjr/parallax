// QA dump (run from a checkout of the app): Round 2 flat views per map, for sky.py check. Not part of the app.
import { flatSunViewFor, flatStarView, flatAxes } from "../../src/core/flat";
import { flatMoonViewFor, moonGroundPoint, resolveMoonParams } from "../../src/core/moon";
const D = Math.PI / 180, norm180 = (x: number) => ((((x + 180) % 360) + 360) % 360) - 180;
// my own GMST (IAU 1982), not the app's
const gmst = (ms: number) => { const d = ms / 86400000 + 2440587.5 - 2451545.0; const T = d / 36525; return ((280.46061837 + 360.98564736629 * d + 0.000387933 * T * T) % 360 + 360) % 360; };
const J2000 = 946728000000; // precession is the identity here
const OBS: [number, number][] = [[-25.3, 152.8], [51.5, -0.1], [10, -120], [-60, 30], [35, 179], [-20, -179], [66, 20], [1, 90]];
const STARS: [number, number][] = [[37.95, 89.26], [16.5, -52.7], [101.3, -16.7], [213.9, 19.2], [279.2, 38.8], [297.7, 8.9], [24.4, -57.2], [186.6, -63.1], [114.8, 5.2], [88.8, 7.4], [2.1, 29.1], [310.4, 45.3], [220, -88], [10, 0]];
const SUN: [number, number][] = [[0, 0], [23.4, 120], [-23.4, -60], [10, 179], [-5, -179], [15, 40]];
// within ten days of J2000 so the app's precession is below 0.0005 degrees and my identity is fair
const EP = [J2000, J2000 + 86400000 * 2.3, J2000 + 86400000 * 5.1 + 3600000 * 7, J2000 + 86400000 * 9.7 + 3600000 * 19];
const MODELS = ["monopole", "plane", "bipolar", "periodic"] as const;
const MLS: Record<string, number[]> = { monopole: [90, 45, 0, -45, -75], plane: [90, 45, 0, -45, -75], bipolar: [90, 45, 0, -45, -75], periodic: [75, 60, 0, -45, -75] };
const out: unknown[] = [];
for (const m of MODELS) for (const ml of MLS[m]!) {
  const params = { sunHeightKm: 5000, sunDiameterKm: 51.5, lightRadiusKm: 14153, starApexHeightKm: 5000, starSurface: "dome", model: m === "monopole" ? undefined : m, matchLatDeg: ml } as never;
  const mp = resolveMoonParams(params as never);
  for (const o of OBS) {
    const obs = { lat: o[0], lon: o[1] };
    for (const g of SUN) { const v = flatSunViewFor(obs, { lat: g[0], lon: g[1] }, params); out.push({ kind: "look", body: "sun", model: m, ml, obs: o, ground: g, height: 5000, alt: v.altDeg, az: v.azDeg }); }
    for (const e of EP) {
      for (const s of STARS) {
        const v = flatStarView(s[0], s[1], obs, e, params); const g = [s[1], norm180(s[0] - gmst(e))];
        out.push({ kind: "look", body: "star", model: m, ml, obs: o, ground: g, dec: s[1], apex: 5000, alt: v.altDeg, az: v.azDeg });
      }
      const mg = moonGroundPoint(e); const mv = flatMoonViewFor(obs, mg, { lat: 0, lon: 0 }, params, null);
      out.push({ kind: "look", body: "moon", model: m, ml, obs: o, ground: [mg.lat, mg.lon], height: mp.moonHeightKm, alt: mv.altDeg, az: mv.azDeg });
    }
    const ax = flatAxes(obs, params);
    out.push({ kind: "axes", model: m, ml, obs: o, axes: ax.map((a) => ({ pole: a.pole, alt: a.view.altDeg, az: a.view.azDeg })) });
  }
}
console.log(JSON.stringify(out));
