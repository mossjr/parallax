// Demo 10 on the flat maps (src/core/flat-model-support.ts, claims in relative-sources.ts): what the flat sources state about the Sun's and Moon's circuits and about eclipses, and where they say nothing.
import { describe, expect, it } from "vitest";
import { FLAT_MODEL_IDS } from "../src/core/flat-models";
import { FLAT_MODULE_BODIES, FLAT_SUPPORT, flatModuleSaysNothing, flatSupport, flatSupportForModule } from "../src/core/flat-model-support";
import { RELATIVE_CLAIMS, RELATIVE_SOURCES } from "../src/core/relative-sources";
import { CLAIMS, SOURCES } from "../src/core/sources";

describe("Relative to... on the flat maps", () => {
  it("the module reads the map, the Sun, the Moon and four new cells, in the demo's order", () => {
    expect(FLAT_MODULE_BODIES.relative).toEqual(["map", "sun", "moon", "sun-season", "moon-tilt", "moon-axis", "eclipse-rarity"]);
  });
  it("Monopole: the Sun's path through the year is stated (circles round the pole, further out in the northern winter, between the tropics) and the size of each circuit is said to be ours", () => {
    const s = flatSupport("monopole", "sun-season");
    expect(s.status).toBe("stated");
    if (s.status !== "stated") return;
    expect(s.claims).toEqual(["rel.flat.sun.circles", "rel.flat.sun.season", "rel.flat.sun.tropics"]);
    expect(s.notStated).toMatch(/size of each day's circuit/);
    for (const id of s.claims) { const c = CLAIMS.find((x) => x.id === id)!; expect(c.side, id).toBe("flat"); expect(c.quote, id).toBeTruthy(); }
  });
  it("Bi-polar says nothing of the Sun's seasonal circuits; the Wrap-around rectangle and the Infinite plane get the labelled sub-point construction", () => {
    expect(flatSupport("bipolar", "sun-season").status).toBe("not-stated");
    for (const m of ["periodic", "plane"] as const) { const s = flatSupport(m, "sun-season"); expect(s.status, m).toBe("what-if"); if (s.status === "what-if") expect(s.label).toMatch(/under it on the globe/); }
  });
  it("on every map: the tilt of the Moon's path, the Moon's axis and why eclipses are rare are 'This model doesn't say', with the reason", () => {
    for (const id of FLAT_MODEL_IDS) for (const body of ["moon-tilt", "moon-axis", "eclipse-rarity"] as const) {
      const s = flatSupport(id, body);
      expect(s.status, `${id} ${body}`).toBe("not-stated");
      if (s.status === "not-stated") expect(s.why.length, `${id} ${body}`).toBeGreaterThan(60);
    }
    const why = (b: "moon-tilt" | "moon-axis" | "eclipse-rarity"): string => { const s = flatSupport("monopole", b); return s.status === "not-stated" ? s.why : ""; };
    expect(why("moon-tilt")).toMatch(/traditional account/);
    expect(why("moon-axis")).toMatch(/Moon tilt illusion/);
    expect(why("eclipse-rarity")).toMatch(/close to the ecliptic/);
  });
  it("every map shows the 'doesn't say' line for this module (each has at least one cell the sources leave empty)", () => {
    for (const id of FLAT_MODEL_IDS) expect(flatModuleSaysNothing(id, "relative"), id).toBe(true);
    expect(flatSupportForModule("monopole", "relative").map((c) => c.body)).toEqual(FLAT_MODULE_BODIES.relative);
  });
  it("the cells use the same status words everywhere: stated, what-if or not-stated, and the table has every body for every map", () => {
    for (const id of FLAT_MODEL_IDS) for (const b of FLAT_MODULE_BODIES.relative) expect(["stated", "what-if", "not-stated"], `${id} ${b}`).toContain(FLAT_SUPPORT[id][b].status);
  });
  it("the flat claims are on the flat side, from the flat wiki, and each quote is a short exact one", () => {
    const flat = RELATIVE_CLAIMS.filter((c) => c.side === "flat");
    expect(flat.map((c) => c.id)).toEqual(["rel.flat.sun.circles", "rel.flat.sun.season", "rel.flat.sun.tropics", "rel.flat.moon.rate", "rel.flat.eclipse.ecliptic", "rel.flat.eclipse.predict", "rel.flat.eclipse.lunar", "rel.flat.moon.gutzwiller"]);
    for (const c of flat) {
      const src = SOURCES.find((s) => s.id === c.sourceIds[0])!;
      expect(src.side, c.id).toBe("flat");
      expect(src.url, c.id).toMatch(/^https:\/\/wiki\.tfes\.org\//);
      expect(c.quote!.split(/\s+/).length, c.id).toBeLessThan(25);
    }
    expect(RELATIVE_SOURCES.filter((s) => s.side === "flat").every((s) => s.url.startsWith("https://wiki.tfes.org/"))).toBe(true);
  });
  it("never presents our construction as the model's claim: no cell of this module is stated unless a flat claim backs it, and the prediction page's quotation is labelled as the traditional account, not a flat model", () => {
    const g = RELATIVE_CLAIMS.find((c) => c.id === "rel.flat.moon.gutzwiller")!;
    expect(g.text).toMatch(/not as a flat-Earth model/);
    for (const id of FLAT_MODEL_IDS) for (const b of FLAT_MODULE_BODIES.relative) { const s = FLAT_SUPPORT[id][b]; if (s.status === "stated") expect(s.claims.length, `${id} ${b}`).toBeGreaterThan(0); }
  });
});
