// QA dump (run from a checkout of the app): Flights' 2 x 2 per map, for maps.py measures. Not part of the app.
import { routeMeasuresAt } from "../../src/core/flat-model-flights";
import { flatScale } from "../../src/core/flat-models";
const AP: Record<string, [number, number]> = { SYD: [-33.9458, 151.1769], SCL: [-33.393, -70.7856], LHR: [51.47, -0.4543], JFK: [40.6413, -73.7781], SIN: [1.3644, 103.9915], AKL: [-37.0081, 174.7917], HNL: [21.3187, -157.9224], NRT: [35.7647, 140.3864], LAX: [33.9425, -118.4081], JNB: [-26.1337, 28.2423], GRU: [-23.4356, -46.4731], DXB: [25.2532, 55.3657], ADD: [8.9779, 38.7993], ANC: [61.1743, -149.9962], PER: [-31.9403, 115.9669], EZE: [-34.8222, -58.5358], CPT: [-33.9715, 18.6021], REK: [63.985, -22.6056], DEL: [28.5562, 77.1], SFO: [37.6213, -122.379], MEL: [-37.6733, 144.8433] };
const ROUTES = [["SYD","SCL"],["SYD","LAX"],["LHR","JFK"],["SIN","ADD"],["AKL","HNL"],["JNB","LHR"],["GRU","JFK"],["PER","CPT"],["EZE","SYD"],["ANC","REK"],["DXB","DEL"],["SFO","NRT"],["MEL","AKL"],["CPT","GRU"],["SYD","JNB"],["LHR","DEL"],["HNL","SYD"],["JFK","SFO"]];
const MLS: Record<string, number[]> = { monopole: [90, 0, -45], plane: [90, 0, -45], bipolar: [90, 0, -45], periodic: [60, 0, -45] };
const out: unknown[] = [];
for (const m of ["monopole", "plane", "bipolar", "periodic"] as const) for (const ml of MLS[m]!) for (const [x, y] of ROUTES) {
  const a = AP[x!]!, b = AP[y!]!; const s = flatScale({ model: m, matchLatDeg: ml } as never);
  const r = routeMeasuresAt(m, { lat: a[0], lon: a[1] }, { lat: b[0], lon: b[1] }, s);
  out.push({ kind: "m", model: m, ml, a, b, id: x + "-" + y, flatOnMapKm: r.flatOnMapKm, globeOnMapKm: r.globeOnMapKm, flatOnGlobeKm: r.flatOnGlobeKm, globeOnGlobeKm: r.globeOnGlobeKm, flatWraps: r.flatWraps, globeWraps: r.globeWraps, note: r.note ?? null });
}
console.log(JSON.stringify(out));
