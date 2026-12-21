// Regenerates tests/fixtures/air-spin-table.json: the four presets' spin on the globe, the stationary disc and the spinning disc (src/core/air-presets.ts).
import { writeFileSync } from "node:fs";
import { AIR_SIM, presetSpinTable } from "../src/core/air-presets.ts";

const rows = presetSpinTable();
const round = (x: number): number => Number(x.toPrecision(6));
const out = {
  note: "Frozen output of presetSpinTable(): sim units (Omega = 1, a day is 2 pi), seed at the first tropical-storm position of each track, a sim day and a half, mid-life of the seed. meanL is the mean angular momentum round the seed in R^2 per second, positive counter-clockwise seen from above. Regenerate with: npx vite-node scripts/build-air-spin-table.ts",
  sim: AIR_SIM,
  rows: rows.map((r) => ({ ...r, globe: { ...r.globe, meanL: round(r.globe.meanL) }, discStationary: { ...r.discStationary, meanL: round(r.discStationary.meanL) }, discSpinning: { ...r.discSpinning, meanL: round(r.discSpinning.meanL) } })),
};
writeFileSync(new URL("../tests/fixtures/air-spin-table.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify(out.rows.map((r) => [r.id, r.observed, r.globe.sense, r.globe.meanL, r.discStationary.sense, r.discStationary.meanL, r.discSpinning.sense, r.discSpinning.meanL])));
