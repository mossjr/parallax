// Dumps the app's per-step figures for scripts/scale-oracle/oracle.py check. Run from the repo root: copy this file there as qa_scale.ts, then  OUTDIR=some/dir npx vite-node qa_scale.ts  (it imports ./src/core/scale).
import { writeFileSync } from "node:fs";
import { SCALE_STEPS, scaleFacts } from "./src/core/scale";
for (const k of [0, 0.13]) {
  const out = SCALE_STEPS.map((s) => {
    const f = scaleFacts(s.id, { k });
    return { id: s.id, label: s.label, kind: s.kind, heightM: s.extentM, extentM: s.extentM, fill: f.frame.fill, aspect: f.frame.aspect, frameWidthM: f.frame.widthM,
      horizonKm: f.horizonSightM === null ? null : f.horizonSightM / 1000, horizonArcKm: f.horizonArcM === null ? null : f.horizonArcM / 1000, dipDeg: f.dipDeg, dropM: f.dropAtEdgeM,
      refraction: f.refraction, fact: f.fact.text };
  });
  writeFileSync(`${process.env.OUTDIR}/scale-k${k}.json`, JSON.stringify(out));
  console.log("k", k, out.length, "steps");
}
