// The support matrix (src/core/flat-model-support.ts, ARCHITECTURE 6.11.4, D63): what a module may show for each body of each map. Every "stated" cell names claims that exist, are on the flat side, have a
// source and a short quote, so a missing source can never silently become a prediction.
import { describe, expect, it } from "vitest";
import { FLAT_MODULE_BODIES, FLAT_SUPPORT, flatModuleSaysNothing, flatSupport, flatSupportForModule, type FlatBody } from "../src/core/flat-model-support";
import { FLAT_MODEL_IDS } from "../src/core/flat-models";
import { CLAIMS, SOURCES } from "../src/core/sources";
import type { FlatModelId } from "../src/contracts/core";

describe("the support matrix (D63)", () => {
  const BODIES = Object.keys(FLAT_SUPPORT.monopole) as FlatBody[];
  it("every model has every body", () => {
    for (const id of FLAT_MODEL_IDS) expect(Object.keys(FLAT_SUPPORT[id]).sort(), id).toEqual([...BODIES].sort());
    expect(BODIES.sort()).toEqual(["air-spinning", "air-stationary", "air-stays", "cyclone-cause", "distances", "eclipse-rarity", "eclipse-shadow", "fall-cause", "lit-area", "map", "moon", "moon-axis", "moon-face", "moon-tilt", "spin-push", "stars", "sun", "sun-season"]);
  });
  it("a 'stated' cell names at least one claim, and every claim named anywhere exists, is on the flat side, has a source and a quote", () => {
    for (const id of FLAT_MODEL_IDS) {
      for (const body of BODIES) {
        const c = FLAT_SUPPORT[id][body];
        const claims = c.status === "not-stated" ? [] : c.claims ?? [];
        if (c.status === "stated") expect(claims.length, `${id} ${body}`).toBeGreaterThan(0);
        if (c.status === "what-if") {
          expect(c.label.length, `${id} ${body}`).toBeGreaterThan(5);
          expect(c.rule.length).toBeGreaterThan(3);
        }
        if (c.status === "not-stated") expect(c.why.length, `${id} ${body}`).toBeGreaterThan(10);
        for (const cid of claims) {
          const claim = CLAIMS.find((x) => x.id === cid);
          expect(claim, `${id} ${body} ${cid}`).toBeDefined();
          expect(claim!.side).toBe("flat");
          expect(claim!.sourceIds.length).toBeGreaterThan(0);
          expect(claim!.quote!.split(/\s+/).length, cid).toBeLessThan(25);
          for (const sid of claim!.sourceIds) expect(SOURCES.find((s) => s.id === sid), `${cid} ${sid}`).toBeDefined();
        }
      }
    }
  });
  it("the matrix says what the research found: the monopole's Sun, Moon and stars are stated; bi-polar's stars are stated for the two centres but its Sun, Moon and lit area are not; the others are what-ifs", () => {
    const st = (id: FlatModelId, b: FlatBody): string => flatSupport(id, b).status;
    expect(["sun", "moon", "stars", "map", "distances"].map((b) => st("monopole", b as FlatBody))).toEqual(["stated", "stated", "stated", "stated", "stated"]);
    expect(["map", "distances", "stars"].map((b) => st("bipolar", b as FlatBody))).toEqual(["what-if", "what-if", "stated"]);
    expect(["sun", "moon", "moon-face", "lit-area", "eclipse-shadow"].map((b) => st("bipolar", b as FlatBody))).toEqual(["not-stated", "not-stated", "not-stated", "not-stated", "not-stated"]);
    expect(["map", "distances", "sun", "moon", "stars"].map((b) => st("periodic", b as FlatBody))).toEqual(["what-if", "what-if", "what-if", "what-if", "what-if"]);
    expect(["map", "distances", "sun", "moon", "stars"].map((b) => st("plane", b as FlatBody))).toEqual(["what-if", "what-if", "what-if", "what-if", "what-if"]);
    for (const id of FLAT_MODEL_IDS) expect(st(id, "eclipse-shadow")).toBe("not-stated");
    const bi = flatSupport("bipolar", "stars");
    expect(bi.status === "stated" && bi.claims).toEqual(["flat.bipolar.centres.stars", "flat.bipolar.centres.wiki"]);
    expect(bi.status === "stated" && bi.notStated).toMatch(/height/);
  });
  it("modules: each reads its own bodies; the panel says 'This model doesn't say' only where a body other than the map is not stated; unknown models are the monopole", () => {
    expect(FLAT_MODULE_BODIES.flights).toEqual(["map", "distances"]);
    expect(flatSupportForModule("periodic", "flights").map((c) => c.body)).toEqual(["map", "distances"]);
    expect(flatModuleSaysNothing("monopole", "flights")).toBe(false);
    expect(flatModuleSaysNothing("bipolar", "flights")).toBe(false); // distances within a disc are a what-if; the cross-equator line is null per route
    expect(flatModuleSaysNothing("bipolar", "sunrise-sunset")).toBe(true);
    expect(flatModuleSaysNothing("bipolar", "star-trails")).toBe(false);
    expect(flatModuleSaysNothing("periodic", "moon-face")).toBe(true);
    expect(flatSupport("nonsense", "sun").status).toBe("stated");
  });
});

describe("Demo 8's cells (ARCHITECTURE 6.12.7)", () => {
  const cause = ["cyclone.flat.directions", "cyclone.flat.cause", "cyclone.flat.counter", "cyclone.flat.vortex"];
  it("the module reads the map and the three air cells", () => {
    expect(FLAT_MODULE_BODIES.cyclones).toEqual(["map", "cyclone-cause", "air-stationary", "air-spinning"]);
  });
  it("monopole and plane: the cause and the stationary Earth are stated by the wiki (claims named, no calculation, the air ours); the spinning disc is a what-if", () => {
    for (const id of ["monopole", "plane"] as const) {
      const c = FLAT_SUPPORT[id]["cyclone-cause"], a = FLAT_SUPPORT[id]["air-stationary"], s = FLAT_SUPPORT[id]["air-spinning"];
      expect([c.status, a.status, s.status], id).toEqual(["stated", "stated", "what-if"]);
      if (c.status === "stated") { expect(c.claims).toEqual(cause); expect(c.notStated).toMatch(/no equation/); }
      if (a.status === "stated") { expect(a.claims).toEqual(expect.arrayContaining(["cyclone.flat.stationary", "cyclone.flat.notrotating"])); expect(a.notStated).toMatch(/air drawn is ours/); }
      if (s.status === "what-if") expect(s.label).toMatch(/turning about its centre/);
    }
  });
  it("bi-polar and Pac-Man: all three are 'doesn't say' (no source gives a rotation centre or a flow)", () => {
    for (const id of ["bipolar", "periodic"] as const) for (const b of ["cyclone-cause", "air-stationary", "air-spinning"] as const) expect(FLAT_SUPPORT[id][b].status, `${id} ${b}`).toBe("not-stated");
  });
});
