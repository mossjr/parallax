// Runs Metabunk's Earth Curve Calculator (https://www.metabunk.org/curve/, by Mick West) in a headless DOM and records what it prints, for a set of inputs.
// We store only its printed outputs (src/core/fixtures/horizon-metabunk.json) as an independent check of src/core/horizon.ts; none of its code is kept in this repository.
//   npx vite-node scripts/make-horizon-reference.ts      (needs the network; run once, commit the JSON)
import { writeFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const PAGE = "https://www.metabunk.org/curve/";
const JQUERY = "https://metabunk.org/js/jquery/jquery-3.3.1.min.js";
const UA = { "user-agent": "Mozilla/5.0 (compatible; parallax-reference/1.0)" };

// [distance, height, units]: units "i" imperial (miles, feet) or "m" metric (km, metres). Planet radius left at the calculator's default for that unit.
const CASES: [number, number, "i" | "m", number?][] = [
  [4, 6, "i"], // the calculator's own opening example
  [10, 6, "m"], [20, 2, "m"], [30, 1.7, "m"], [50, 2, "m"], [50, 10, "m"], [100, 2, "m"], [100, 100, "m"], [100, 1000, "m"], [200, 100, "m"], [200, 1000, "m"],
  [5, 1.7, "m"], [15, 0.5, "m"], [40, 8, "m"], [60, 30, "m"], [90, 5, "m"], [150, 300, "m"], [25, 3, "m"],
  [10, 5, "i"], [30, 100, "i"], [60, 20, "i"],
  // other refraction coefficients, set through the calculator's temperature-gradient input (advanced mode); the printed effective radius tells us the k it used
  [20, 2, "m", -0.0343], [20, 2, "m", 0], [50, 10, "m", 0.02], [100, 100, "m", 0.05], [30, 100, "i", 0.03], [100, 2, "m", 0.1], [200, 1000, "m", 0.01],
];

const html = await (await fetch(PAGE, { headers: UA })).text();
const jq = await (await fetch(JQUERY, { headers: UA, redirect: "follow" })).text();
const patched = html.replace(/<script src=['"]\/\/metabunk\.org\/js\/jquery[^>]*><\/script>/, () => `<script>${jq.replace(/<\/script/g, "<\\/script")}</script>`);

const out: unknown[] = [];
for (const [d, h, u, g] of CASES) {
  const url = `${PAGE}?d=${d}&h=${h}&r=${u === "i" ? 3959 : 6371}&u=${u}${g === undefined ? "" : `&a=a&g=${g}`}`;
  const dom = new JSDOM(patched, { url, runScripts: "dangerously", pretendToBeVisual: true });
  await new Promise((r) => setTimeout(r, 50));
  const t = (id: string): string => (dom.window.document.getElementById(id)?.textContent ?? "").replace(/\s+/g, " ").trim();
  out.push({
    distance: d, height: h, units: u === "i" ? "miles/feet" : "km/m", url,
    printed: { dist: t("dist"), viewerHeight: t("viewerHeight"), usedRadius: t("usedRadius"), refRadius: t("refRadius"), refHorizon: t("refHorizon"), refDrop: t("refDrop"), refHidden: t("refHidden"), refDip: t("refDip"), horizon: t("horizon"), drop: t("drop"), hidden: t("hidden"), dip: t("dip"), dipA: t("dipA"), targetDipA: t("targetDipA"), hiddenA: t("hiddenA") },
  });
  // The calculator's own working shows the three meanings of "distance" (line of sight, arc, chord). Its printed "Geometric Hidden" is the line-of-sight one (Hidden1); the arc one (Hidden2) is what this app uses.
  const working = t("working");
  const grab = (n: number): string | null => new RegExp(`Hidden${n} = [^=]*= ([\\d.]+ (?:km|meters|miles|feet))`).exec(working)?.[1] ?? null;
  Object.assign(out[out.length - 1] as object, { hiddenArc: grab(2), hiddenChord: grab(3) });
  dom.window.close();
}
console.log(JSON.stringify(out.slice(0, 3), null, 1));
writeFileSync(new URL("../src/core/fixtures/horizon-metabunk.json", import.meta.url), JSON.stringify({ source: PAGE, fetchedOn: new Date().toISOString().slice(0, 10), cases: out }, null, 1));
