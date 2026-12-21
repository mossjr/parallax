// QA: no NaN/Infinity from any flat view with the observer AT a pole (the new Moon face presets), on every map and scale.
import { flatSunViewFor, flatStarView, flatAxes } from "../../src/core/flat";
import { flatMoonViewFor, moonGroundPoint, resolveMoonParams } from "../../src/core/moon";
const bad = (v: unknown): boolean => JSON.stringify(v, (_k, x) => (typeof x === "number" && !Number.isFinite(x) ? "BAD" : x)).includes("BAD");
const MODELS = ["monopole", "plane", "bipolar", "periodic"] as const;
let n = 0, nb = 0; const ex: string[] = [];
const note = (what: string, o: unknown) => { n++; if (bad(o)) { nb++; if (ex.length < 8) ex.push(what); } };
for (const m of MODELS) for (const ml of [90, 45, 0, -45, -75]) for (const lat of [90, -90, 89.9999, -89.9999]) for (const lon of [0, 90, -180, 180]) {
  const params = { sunHeightKm: 4828, sunDiameterKm: 51.5, lightRadiusKm: 14153, starApexHeightKm: 5000, starSurface: "dome", model: m === "monopole" ? undefined : m, matchLatDeg: ml } as never;
  const obs = { lat, lon };
  for (const e of [946728000000, 1797793525640, 1780000000000]) {
    const mg = moonGroundPoint(e);
    note(`moon ${m} ml${ml} ${lat},${lon}`, flatMoonViewFor(obs, mg, { lat: 10, lon: 20 }, params, null));
    note(`moon-locked ${m} ml${ml} ${lat},${lon}`, flatMoonViewFor(obs, mg, { lat: 10, lon: 20 }, params, { lat: 40, lon: 30 }));
    note(`sun ${m} ml${ml} ${lat},${lon}`, flatSunViewFor(obs, { lat: 10, lon: 20 }, params));
    note(`star ${m} ml${ml} ${lat},${lon}`, flatStarView(37.95, 89.26, obs, e, params));
    note(`star2 ${m} ml${ml} ${lat},${lon}`, flatStarView(317.2, -88.96, obs, e, params));
  }
  note(`axes ${m} ml${ml} ${lat},${lon}`, flatAxes(obs, params));
}
console.log("views checked", n, "with a non-finite number:", nb, ex);
