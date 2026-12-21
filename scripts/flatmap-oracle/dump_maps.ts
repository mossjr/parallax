// QA dump (run from a checkout of the app): the flat-model core at several match latitudes, for maps.py check. Not part of the app.
import { flatMapDistanceKm, flatMapPath, flatMapTrace } from "../../src/core/flat-model-paths";
import { flatScale } from "../../src/core/flat-models";
const out: unknown[] = [];
let id = 0;
const AP: Record<string, [number, number]> = {
  SYD: [-33.9458, 151.1769], SCL: [-33.393, -70.7856], LHR: [51.47, -0.4543], JFK: [40.6413, -73.7781], SIN: [1.3644, 103.9915], AKL: [-37.0081, 174.7917],
  HNL: [21.3187, -157.9224], NRT: [35.7647, 140.3864], LAX: [33.9425, -118.4081], HND: [35.5494, 139.7798], JNB: [-26.1337, 28.2423], GRU: [-23.4356, -46.4731],
  DXB: [25.2532, 55.3657], ADD: [8.9779, 38.7993], MEL: [-37.6733, 144.8433], DFW: [32.8998, -97.0403], ANC: [61.1743, -149.9962], PER: [-31.9403, 115.9669],
  EZE: [-34.8222, -58.5358], CPT: [-33.9715, 18.6021], REK: [63.985, -22.6056], FCO: [41.8003, 12.2389], DEL: [28.5562, 77.1], SFO: [37.6213, -122.379],
  A1: [0, 179], A2: [0, -179], B1: [10, 100], B2: [-20, -120], N: [90, 10], S: [-90, 10], E1: [0, 0], E2: [0, 180], F1: [45, 170], F2: [45, -170],
};
const keys = Object.keys(AP);
const MODELS = ["monopole", "plane", "bipolar", "periodic"] as const;
const MLS: Record<string, number[]> = { monopole: [90, 45, 0, -45, -75], plane: [90, 45, 0, -45, -75], bipolar: [90, 45, 0, -45, -75], periodic: [75, 60, 45, 0, -45, -75] };
for (const m of MODELS) for (const ml of MLS[m]!) {
  const s = flatScale({ model: m, matchLatDeg: ml } as never);
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
    const a = AP[keys[i]!]!, b = AP[keys[j]!]!;
    const A = { lat: a[0], lon: a[1] }, B = { lat: b[0], lon: b[1] };
    const km = flatMapDistanceKm(m, A, B, s);
    const p = flatMapPath(m, A, B, s);
    out.push({ kind: "dist", id: id++, model: m, ml, a, b, km, wraps: p ? p.wraps : 0, segs: p ? p.segments.length : 0, pathKm: p ? p.km : null, s });
  }
}
console.log(JSON.stringify(out));
