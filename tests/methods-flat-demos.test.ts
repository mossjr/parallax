// Flat models round 2: the flat-map rows in the star trails, sunrise and sunset, Moon face and lunar eclipse Methods blocks are the support table's, so the page cannot disagree with the demo.
import { describe, expect, it } from "vitest";
import { methods as eclipse } from "../src/demos/lunar-eclipse/methods";
import { methods as moon } from "../src/demos/moon-face/methods";
import { methods as stars } from "../src/demos/star-trails/methods";
import { methods as sun } from "../src/demos/sunrise-sunset/methods";
import { FLAT_MAP_NAMES, flatMapLimits, flatMapRelatedClaims, flatMapStatedClaims, fmSourceId, type FlatMapDemoId } from "../src/core/flat-map-demo-methods";
import { FLAT_MODULE_BODIES, flatSupport } from "../src/core/flat-model-support";
import { SOURCE_ENTRIES } from "../src/core/sources";
import type { FlatModelId } from "../src/contracts/core";
import type { MethodsBlock } from "../src/contracts/app";

const DEMOS: [FlatMapDemoId, MethodsBlock][] = [["star-trails", stars], ["sunrise-sunset", sun], ["moon-face", moon], ["lunar-eclipse", eclipse]];
const OTHERS: FlatModelId[] = ["bipolar", "periodic", "plane"];

describe("each flat demo's Methods block says, for every other map and body, what the app shows", () => {
  for (const [demo, block] of DEMOS) {
    it(`${demo}: one sentence per what-if or doesn't-say cell, one claim per stated cell, none for the monopole or the map itself`, () => {
      const bodies = FLAT_MODULE_BODIES[demo].filter((b) => b !== "map");
      let nWhatIf = 0, nNone = 0, nStated = 0;
      for (const id of OTHERS) for (const b of bodies) {
        const st = flatSupport(id, b).status;
        if (st === "what-if") nWhatIf++; else if (st === "not-stated") nNone++; else nStated++;
      }
      const lim = flatMapLimits(demo);
      expect(lim, demo).toHaveLength(nWhatIf + nNone);
      expect(lim.filter((l) => l.includes('marks it "What if"') || l.includes('marked "What if"') || l.includes('"What if"'))).toHaveLength(nWhatIf);
      expect(lim.filter((l) => l.includes("This model doesn't say"))).toHaveLength(nNone);
      const stated = flatMapStatedClaims(demo);
      expect(stated, demo).toHaveLength(nStated);
      for (const l of lim) expect(l).not.toMatch(/Monopole/); // the monopole's rows are the demo's own claims
      for (const l of lim) expect(OTHERS.some((id) => l.startsWith(FLAT_MAP_NAMES[id])), l).toBe(true);
      // and they are really in the block the page prints
      for (const l of lim) expect(block.limits, l).toContain(l);
      for (const c of stated) expect(block.flat.map((f) => f.text), c.text).toContain(c.text);
    });
    it(`${demo}: every source a flat-map claim names is on the page's source list`, () => {
      for (const c of flatMapStatedClaims(demo)) {
        expect(c.sources.length).toBeGreaterThan(0);
        for (const s of c.sources) expect(SOURCE_ENTRIES[s], s).toBeDefined();
      }
    });
  }
  it("each what-if cell that borrows a statement cites it, the page says the placing is ours, and every source is listed", () => {
    for (const [demo, block] of DEMOS) {
      const bodies = FLAT_MODULE_BODIES[demo].filter((b) => b !== "map");
      let n = 0;
      for (const id of OTHERS) for (const b of bodies) { const s = flatSupport(id, b); if (s.status === "what-if" && s.claims?.length) n++; }
      const rel = flatMapRelatedClaims(demo);
      expect(rel, demo).toHaveLength(n);
      for (const c of rel) {
        expect(c.text).toMatch(/is ours, not the source's\.$/);
        expect(block.flat.map((f) => f.text)).toContain(c.text);
        for (const s of c.sources) expect(SOURCE_ENTRIES[s], s).toBeDefined();
      }
    }
    const r = flatMapRelatedClaims("sunrise-sunset").map((c) => c.text).join("\n");
    expect(r).toMatch(/Wrap-around rectangle \("Pac-Man"\), the Sun, the nearest statement: .*celestial bodies pass from one side of the planet to the other at the horizon/);
    expect(r).toMatch(/Infinite plane, the Sun, the nearest statement: .*infinite plane/);
    expect(r).not.toMatch(/Bi-polar/); // bi-polar's Sun is 'doesn't say': nothing is borrowed
  });
  it("the cells match what the research found: bi-polar's stars are stated (the two centres), its Sun, Moon and eclipse are 'doesn't say', the other maps' Sun, Moon and stars are what-ifs", () => {
    const l = (d: FlatMapDemoId) => flatMapLimits(d).join("\n");
    expect(flatMapStatedClaims("star-trails").map((c) => c.text).join("\n")).toMatch(/Bi-polar, the stars: .*Sigma Octantis.*Not stated, and ours: the stars' height/);
    expect(flatMapStatedClaims("sunrise-sunset")).toEqual([]);
    expect(l("sunrise-sunset")).toMatch(/Bi-polar, the Sun: .*This model doesn't say/);
    expect(l("sunrise-sunset")).toMatch(/Wrap-around rectangle \("Pac-Man"\), the Sun: no source states it/);
    expect(l("sunrise-sunset")).toMatch(/Infinite plane, the lit area: .*This model doesn't say/);
    expect(l("lunar-eclipse")).toMatch(/Bi-polar, the Moon: .*This model doesn't say/);
    expect(l("lunar-eclipse")).toMatch(/Infinite plane, the eclipse shadow: .*This model doesn't say/);
    expect(l("moon-face")).toMatch(/Wrap-around rectangle \("Pac-Man"\), the Moon's face: .*This model doesn't say/);
  });
  it("fmSourceId is the id sources.ts gives the claim's entry", () => {
    expect(fmSourceId("flat.bipolar.centres.stars")).toBe("fm-flat-bipolar-centres-stars");
    expect(SOURCE_ENTRIES[fmSourceId("flat.bipolar.centres.stars")]).toBeDefined();
  });
});
