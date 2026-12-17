// Scans for the best selenelion place and moment in each catalogued eclipse and prints them (and a TS array to paste into src/core/selenelion-presets.ts).
//   npx vite-node scripts/make-selenelion.ts
// Coarse pass: a 2-degree grid, every 2 minutes from U1 to U4, keeping points whose Sun is within about a degree of the horizon. Then a local refinement around the best coarse
// point (0.1 degree, 10 seconds). "Best" = the largest margin = the smaller of the two apparent upper-limb altitudes.
import { LUNAR_ECLIPSES, contactMs } from "../src/core/eclipses.ts";
import { horizontalFrom, sunFull } from "../src/core/astro.ts";
import { selenelionAt } from "../src/core/selenelion.ts";
import { shadowAt } from "../src/core/eclipse.ts";

interface Best { lat: number; lon: number; t: number; margin: number; magnitude: number }
const MIN_MARGIN_FOR_DEEPEST = 0.05; // degrees: both limbs at least 3 arc-minutes up, so the result is not a knife edge

function scan(u1: number, u4: number): { best: Best | null; deepest: Best | null } {
  let best: Best | null = null;
  let deepest: Best | null = null;
  for (let t = u1; t <= u4; t += 120_000) {
    const s = sunFull(t);
    for (let lat = -88; lat <= 88; lat += 2) {
      for (let lon = -180; lon < 180; lon += 2) {
        const sunAlt = horizontalFrom(s.raDeg, s.decDeg, { lat, lon }, s.gastDeg).altDeg;
        if (sunAlt < -1.3 || sunAlt > 1.6) continue;
        const n = selenelionAt({ lat, lon }, t);
        if (!n.selenelion) continue;
        const magnitude = shadowAt(t).umbralMagnitude;
        const cand = { lat, lon, t, margin: n.marginDeg, magnitude };
        if (!best || n.marginDeg > best.margin) best = cand;
        if (n.marginDeg >= MIN_MARGIN_FOR_DEEPEST && (!deepest || magnitude > deepest.magnitude)) deepest = cand;
      }
    }
  }
  return { best, deepest };
}

function refine(b: Best, u1: number, u4: number, goal: "margin" | "magnitude" = "margin"): Best {
  let best = b;
  const better = (n: { marginDeg: number }, m: number): boolean => (goal === "margin" ? n.marginDeg > best.margin : n.marginDeg >= MIN_MARGIN_FOR_DEEPEST && m > best.magnitude);
  for (let dlat = -2; dlat <= 2.001; dlat += 0.1) {
    for (let dlon = -2; dlon <= 2.001; dlon += 0.1) {
      for (let dt = -120_000; dt <= 120_000; dt += 10_000) {
        const t = b.t + dt;
        if (t < u1 || t > u4) continue;
        const lat = Math.max(-89, Math.min(89, b.lat + dlat));
        const lon = b.lon + dlon;
        const n = selenelionAt({ lat, lon }, t);
        if (!n.selenelion) continue;
        const magnitude = shadowAt(t).umbralMagnitude;
        if (better(n, magnitude)) best = { lat, lon, t, margin: n.marginDeg, magnitude };
      }
    }
  }
  return best;
}

const lines: string[] = [];
const emit = (e: (typeof LUNAR_ECLIPSES)[number], kind: "margin" | "deepest", b: Best): void => {
  const lat = Math.round(b.lat * 10) / 10;
  const lon = Math.round(b.lon * 10) / 10;
  const t = Math.round(b.t / 1000) * 1000;
  const n = selenelionAt({ lat, lon }, t);
  const near = (["U1", "U2", "U3", "U4"] as const).filter((k) => contactMs(e, k) !== null).map((k) => ({ k, d: contactMs(e, k)! - t })).sort((x, y) => Math.abs(x.d) - Math.abs(y.d))[0]!;
  const rel = near.d === 0 ? "at" : `${Math.abs(near.d / 60000).toFixed(1)} min ${near.d > 0 ? "before" : "after"}`;
  const note = kind === "margin" ? `Both limbs highest above the horizon (${rel} ${near.k})` : `Deepest eclipse with both limbs at least 3 arc-minutes up (${rel} ${near.k})`;
  lines.push(`  { eclipseId: "${e.id}", kind: "${kind}", lat: ${lat}, lon: ${lon}, utc: "${new Date(t).toISOString().replace(".000Z", "Z")}", note: "${note}", marginDeg: ${n.marginDeg.toFixed(3)}, umbralMagnitude: ${shadowAt(t).umbralMagnitude.toFixed(3)} },`);
  if (!n.selenelion) console.log(`  !! ${e.id} ${kind}: rounding broke the condition`);
};
for (const e of LUNAR_ECLIPSES) {
  const u1 = contactMs(e, "U1")!;
  const u4 = contactMs(e, "U4")!;
  const { best: c, deepest: d } = scan(u1, u4);
  if (!c) {
    console.log(`${e.id}: no place with both limbs up during the umbral phase (2-degree grid, 2-minute steps)`);
    continue;
  }
  emit(e, "margin", refine(c, u1, u4, "margin"));
  if (d) emit(e, "deepest", refine(d, u1, u4, "magnitude"));
}
console.log(lines.join("\n"));
