// QA oracle driver for Demo 8: runs src/core/air.ts (stepAir, seedLife, stormSpinReading) on scenarios written by air_ref.py and prints the results as JSON.
// No logic of the oracle lives here; air_ref.py integrates the same scenarios on its own and compares.
// usage (from the repo root, this file copied into scripts/cyclone-oracle/): npx tsx scripts/cyclone-oracle/dump_air.ts in.json > out.json
import { readFileSync } from "node:fs";
import { createAir, stepAir, seedLife, stormSpinReading, inertialCirclePeriodS, coriolisFAt, discCentrifugal, SEED_LIFE } from "../../src/core/air";

const sc = JSON.parse(readFileSync(process.argv[2]!, "utf8"));
const out: Record<string, unknown> = {};

// seedLife on a grid
out.life = (sc.lifeGrid as [number, number][]).map(([age, fr]) => seedLife(age, fr));
out.lifeConst = SEED_LIFE;
// f and the period helpers
out.coriolis = (sc.coriolisCases as { omega: number[]; p: number[] }[]).map((c) => coriolisFAt(c.omega as never, c.p as never));
out.discCen = (sc.discCen as [number, number][]).map(([om, km]) => discCentrifugal(om, km));
out.periodS = (sc.periodCases as [number, number][]).map(([om, lat]) => inertialCirclePeriodS(om, lat));

out.runs = (sc.runs as any[]).map((r) => {
  const n = r.p.length / 3;
  const s = createAir(n);
  s.p.set(r.p);
  s.w.set(r.w);
  const omega = r.omega as [number, number, number];
  const seeds = (r.seeds ?? []).map((sd: any) => ({ c: sd.c, r0: sd.r0, depth: 0 }));
  const ctx: any = { omega, gamma: r.gamma, balanced: r.balanced, surface: r.surface ?? "globe", seeds };
  if (r.alpha) ctx.alpha = r.alpha;
  const rec: { t: number; p: number[]; w: number[] }[] = [];
  const spin: { t: number; meanL: number; count: number }[] = [];
  const dayS = (2 * Math.PI) / Math.abs(omega[1] || 1);
  for (let k = 0; k <= r.steps; k++) {
    const t = k * r.dt;
    if (k % r.recordEvery === 0) {
      rec.push({ t, p: Array.from(s.p), w: Array.from(s.w) });
      if (r.seeds && r.seeds.length) { const q = stormSpinReading(s, { c: r.seeds[0].c, r0: r.seeds[0].r0 }, 0, r.surface ?? "globe"); spin.push({ t, meanL: q.meanL, count: q.count }); }
    }
    if (k === r.steps) break;
    for (let j = 0; j < seeds.length; j++) {
      const sd = r.seeds[j];
      seeds[j].depth = sd.D * seedLife((t + 0.5 * r.dt) / dayS, sd.fRatio);
    }
    stepAir(s, r.dt, ctx);
  }
  return { name: r.name, rec, spin };
});
process.stdout.write(JSON.stringify(out));
