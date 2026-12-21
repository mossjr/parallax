// @vitest-environment jsdom
// Round 2 (ARCHITECTURE 6.11.9, D71): a screen shows a flat value only where the matrix allows it, and says "This model doesn't say" where it does not.
// This file pins the gate (flatGate.ts), the cards it draws, and holds every demo that asks the core for a flat Sun, Moon, star or axis to go through it.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createStore } from "../src/app/store";
import { SAYS_NOTHING, bodiesOf, flatNote, flatNoteControl, gateOf } from "../src/app/flatGate";
import type { SharedState } from "../src/contracts/app";
import { DEFAULT_FLAT_PARAMS } from "../src/core";
import { FLAT_MODULE_BODIES, flatSupport } from "../src/core/flat-model-support";

const MODELS = ["monopole", "bipolar", "periodic", "plane"] as const;

describe("the gate is the matrix", () => {
  it("shows exactly where a cell is stated or a what-if, for every model and every body", () => {
    for (const m of MODELS) {
      for (const bodies of Object.values(FLAT_MODULE_BODIES)) {
        for (const b of bodies) {
          const s = flatSupport(m, b);
          const g = gateOf(m, b);
          expect(g.shows, `${m} ${b}`).toBe(s.status !== "not-stated");
          expect(g.whatIf, `${m} ${b}`).toBe(s.status === "what-if");
        }
      }
    }
    // an unknown or unset model is the monopole
    expect(gateOf(undefined, "sun").model).toBe("monopole");
    expect(gateOf("nonsense", "sun").shows).toBe(true);
  });

  it("D71 in words: no Sun or Moon on the bi-polar map; no lit area, and no Moon face off the monopole; no eclipse shadow anywhere", () => {
    expect(gateOf("bipolar", "sun").shows).toBe(false);
    expect(gateOf("bipolar", "moon").shows).toBe(false);
    for (const m of ["bipolar", "periodic", "plane"] as const) {
      expect(gateOf(m, "lit-area").shows, m).toBe(false);
      expect(gateOf(m, "moon-face").shows, m).toBe(false);
    }
    for (const m of MODELS) expect(gateOf(m, "eclipse-shadow").shows, m).toBe(false);
    // the plane and the rectangle show the Sun, the Moon and the stars as what-ifs; the bi-polar map's stars are stated
    for (const m of ["periodic", "plane"] as const) for (const b of ["sun", "moon", "stars"] as const) expect(gateOf(m, b).whatIf, `${m} ${b}`).toBe(true);
    expect(gateOf("bipolar", "stars").shows).toBe(true);
    expect(gateOf("bipolar", "stars").whatIf).toBe(false);
  });
});

describe("what each screen says on each map", () => {
  it("the monopole: nothing added, today's panels already say what they assume", () => {
    for (const mod of Object.keys(FLAT_MODULE_BODIES) as (keyof typeof FLAT_MODULE_BODIES)[]) expect(flatNote("monopole", bodiesOf(mod))).toEqual({ whatIf: null, notStated: [] });
  });

  it("Star trails: bi-polar says nothing extra (the centres are stated); the rectangle and the plane are a what-if for the stars", () => {
    expect(flatNote("bipolar", bodiesOf("star-trails"))).toEqual({ whatIf: null, notStated: [] });
    for (const m of ["periodic", "plane"] as const) {
      const n = flatNote(m, bodiesOf("star-trails"));
      expect(n.whatIf?.bodies).toEqual(["stars"]);
      expect(n.notStated).toEqual([]);
    }
  });

  it("Sunrise and sunset: bi-polar has no Sun and no lit area; the rectangle and the plane a what-if Sun and no lit area", () => {
    const b = flatNote("bipolar", bodiesOf("sunrise-sunset"));
    expect(b.whatIf).toBeNull();
    expect(b.notStated.map((x) => x.body)).toEqual(["sun", "lit-area"]);
    for (const m of ["periodic", "plane"] as const) {
      const n = flatNote(m, bodiesOf("sunrise-sunset"));
      expect(n.whatIf?.bodies).toEqual(["sun"]);
      expect(n.notStated.map((x) => x.body)).toEqual(["lit-area"]);
    }
  });

  it("Moon face: bi-polar has no Moon and no face; the others a what-if Moon (and Sun) and no face", () => {
    expect(flatNote("bipolar", bodiesOf("moon-face")).notStated.map((x) => x.body)).toEqual(["moon", "moon-face", "sun"]);
    for (const m of ["periodic", "plane"] as const) {
      const n = flatNote(m, bodiesOf("moon-face"));
      expect(n.whatIf?.bodies).toEqual(["moon", "sun"]);
      expect(n.notStated.map((x) => x.body)).toEqual(["moon-face"]);
    }
  });

  it("Lunar eclipse: the eclipse shadow is never stated; bi-polar adds no Sun and no Moon", () => {
    expect(flatNote("bipolar", bodiesOf("lunar-eclipse")).notStated.map((x) => x.body)).toEqual(["sun", "moon", "eclipse-shadow"]);
    for (const m of ["periodic", "plane"] as const) expect(flatNote(m, bodiesOf("lunar-eclipse")).notStated.map((x) => x.body)).toEqual(["eclipse-shadow"]);
  });
});

describe("the cards", () => {
  const mount = (model: string, mod: keyof typeof FLAT_MODULE_BODIES) => {
    const state = createStore({ flat: { ...DEFAULT_FLAT_PARAMS, ...(model === "monopole" ? {} : { model }) } } as unknown as SharedState);
    const c = flatNoteControl(state, mod) as { mount(h: HTMLElement): { dispose(): void } };
    const host = document.createElement("div");
    document.body.append(host);
    const m = c.mount(host);
    return { state, host, m };
  };

  it("nothing on the monopole; on bi-polar Sunrise the 'This model doesn't say' card with the reasons, no numbers and no What-if card", () => {
    const a = mount("monopole", "sunrise-sunset");
    expect(a.host.querySelector(".fm-pred")).toBeNull();
    a.m.dispose();
    const b = mount("bipolar", "sunrise-sunset");
    const none = b.host.querySelector(".fm-pred.is-none")!;
    expect(none.querySelector(".fm-none")!.textContent).toBe(`${SAYS_NOTHING}.`);
    expect(none.querySelector(".fm-chip")!.textContent).toBe("Doesn\u2019t say");
    expect(none.textContent).toContain("The Sun:");
    expect(none.textContent).toContain("The lit area:");
    expect(b.host.querySelector(".fm-pred.is-whatif")).toBeNull();
    expect(/\d/.test(none.querySelector(".fm-none")!.textContent!)).toBe(false);
    b.m.dispose();
  });

  it("the rectangle: a dashed What-if card that says whose construction it is, never the model's claim, and a 'doesn't say' card for the lit area; it follows the shared setting", async () => {
    const x = mount("periodic", "sunrise-sunset");
    const wi = x.host.querySelector(".fm-pred.is-whatif")!;
    expect(wi.querySelector(".fm-chip")!.textContent).toBe("What if");
    expect(wi.textContent).toContain("our construction, not the model\u2019s claim");
    expect(x.host.querySelector(".fm-pred.is-none")).not.toBeNull();
    // the setting changes: the cards follow
    x.state.set({ flat: { ...x.state.get().flat, model: undefined } });
    await new Promise((r) => setTimeout(r, 0));
    expect(x.host.querySelector(".fm-pred")).toBeNull();
    x.state.set({ flat: { ...x.state.get().flat, model: "bipolar" } });
    await new Promise((r) => setTimeout(r, 0));
    expect(x.host.querySelector(".fm-pred.is-whatif")).toBeNull();
    expect(x.host.querySelector(".fm-pred.is-none")).not.toBeNull();
    x.m.dispose();
  });

  it("no card says a map is right or wrong", () => {
    const all = MODELS.flatMap((m) => (Object.keys(FLAT_MODULE_BODIES) as (keyof typeof FLAT_MODULE_BODIES)[]).map((mod) => mount(m, mod).host.textContent ?? "")).join(" ").toLowerCase();
    for (const bad of ["impossible", "wrong", "hoax", "debunk", "proves", "lie"]) expect(all).not.toMatch(new RegExp(`\\b${bad}\\b`));
  });
});

describe("source scan: a demo that asks the core for a flat Sun, Moon, star or axis goes through the gate", () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? walk(p) : p.endsWith(".ts") && !p.endsWith(".test.ts") ? [p] : [];
    });
  const CALL = /\b(flatSunView|flatSunViewFor|flatSunPosition|flatMoonView|flatMoonViewFor|flatMoonPosition|flatMoonLockAxesAt|flatStarPosition|flatStarView|flatAxes|flatAxisView|flatLightDay|flatSunSizeRange)\s*\(/;
  const GATED = /\b(flatSupport|gateNow|gateOf|flatNoteCard|flatNoteControl)\b/;

  it("every file in src/demos with such a call also names the gate (flatSupport, or the flatGate helpers that wrap it)", () => {
    const callers = walk("src/demos").filter((f) => CALL.test(readFileSync(f, "utf8").replace(/\/\/.*$/gm, "")));
    expect(callers.length).toBeGreaterThan(3);
    for (const f of callers) expect(GATED.test(readFileSync(f, "utf8")), f).toBe(true);
  });

  it("every demo shows the flat-map selector so the map can be changed where it is seen, and each demo with a Sun, Moon or star puts the notes in its predictions", () => {
    for (const d of ["flights", "star-trails", "sunrise-sunset", "moon-face", "lunar-eclipse"]) expect(readFileSync(`src/demos/${d}/index.ts`, "utf8"), d).toMatch(/flatMapSelectorSection\(state\)/);
    expect(readFileSync("src/demos/star-trails/index.ts", "utf8")).toMatch(/flatNoteControl\(state, "star-trails"\)/);
    expect(readFileSync("src/demos/sunrise-sunset/index.ts", "utf8")).toMatch(/flatNoteControl\(state, "sunrise-sunset"\)/);
    expect(readFileSync("src/demos/moon-face/index.ts", "utf8")).toMatch(/flatNoteControl\(state, "moon-face"\)/);
    // the eclipse card draws them from the same gate
    expect(readFileSync("src/demos/lunar-eclipse/cards.ts", "utf8")).toMatch(/flatNoteCard\(flat\.model, \["sun", "moon", "eclipse-shadow"\]\)/);
  });
});
