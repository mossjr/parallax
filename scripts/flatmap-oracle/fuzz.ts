// QA fuzz (run from a checkout): the drawn polyline of a periodic path must be as long as the stated distance; a trace piece must never be longer than half the map width.
import { flatMapPath, flatMapDistanceKm, flatMapTrace } from "../../src/core/flat-model-paths";
const R = 6371.0088, D = Math.PI / 180;
let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const lenOf = (p: { segments: { x: number; z: number }[][] }) => p.segments.reduce((t, seg) => t + seg.slice(1).reduce((u, q, i) => u + Math.hypot(q.x - seg[i]!.x, q.z - seg[i]!.z), 0), 0) * R;
const edge = [-180, -179.999999, 0, 179.999999, 180, 90, -90, 179, -179];
const lonOf = () => (rnd() < 0.3 ? edge[Math.floor(rnd() * edge.length)]! : -180 + rnd() * 360);
const latOf = () => (rnd() < 0.1 ? [90, -90, 0][Math.floor(rnd() * 3)]! : -90 + rnd() * 180);
for (const ml of [0, 45, -45, 60]) {
  const s = Math.cos(ml * D); let bad = 0, n = 0, worst = 0, ex: unknown = null, badseg = 0;
  for (let i = 0; i < 20000; i++) {
    const A = { lat: latOf(), lon: lonOf() }, B = { lat: latOf(), lon: lonOf() };
    const km = flatMapDistanceKm("periodic", A, B, s)!; const p = flatMapPath("periodic", A, B, s)!; n++;
    const err = Math.abs(lenOf(p) - km); if (err > 1e-3) { bad++; worst = Math.max(worst, err); if (!ex) ex = { A, B, km, polyline: lenOf(p), wraps: p.wraps }; }
    if (p.segments.length !== 1 + p.wraps) badseg++;
  }
  let badTrace = 0, tn = 0; const W = 2 * Math.PI * s;
  for (let i = 0; i < 2000; i++) {
    const a = { lat: latOf(), lon: lonOf() }, b = { lat: latOf(), lon: lonOf() }; const la = a.lat * D, lo = a.lon * D, lb = b.lat * D, lp = b.lon * D;
    const A3 = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)], B3 = [Math.cos(lb) * Math.cos(lp), Math.cos(lb) * Math.sin(lp), Math.sin(lb)];
    const w = Math.acos(Math.max(-1, Math.min(1, A3[0]! * B3[0]! + A3[1]! * B3[1]! + A3[2]! * B3[2]!))); if (w < 1e-6 || Math.abs(w - Math.PI) < 1e-3) continue;
    const pts = []; for (let j = 0; j <= 128; j++) { const t = j / 128, f = Math.sin((1 - t) * w) / Math.sin(w), g = Math.sin(t * w) / Math.sin(w); const v = [0, 1, 2].map((k) => f * A3[k]! + g * B3[k]!); pts.push({ lat: Math.asin(v[2]!) / D, lon: Math.atan2(v[1]!, v[0]!) / D }); }
    const tr = flatMapTrace("periodic", pts, s); tn++; let jump = false;
    for (const seg of tr.segments) for (let k = 1; k < seg.length; k++) if (Math.abs(seg[k]!.x - seg[k - 1]!.x) > W / 2 + 1e-9) jump = true;
    if (jump) badTrace++;
  }
  console.log("ml", ml, "pairs", n, "drawn length != stated:", bad, "worst km", worst.toFixed(1), "segments!=1+wraps:", badseg, JSON.stringify(ex), "| traces", tn, "with a piece over half the width:", badTrace);
}
