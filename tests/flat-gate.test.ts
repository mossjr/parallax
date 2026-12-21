// @vitest-environment jsdom
// Round 2 (ARCHITECTURE 6.11.9, D71): a screen shows a flat value only where the matrix allows it, and says "This model doesn't say" where it does not.
// This file pins the gate (flatGate.ts), the cards it draws, and holds every demo that asks the core for a flat Sun, Moon, star or axis to go through it.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createStore } from "../src/app/store";
import { bodiesOf, flatNote, flatNoteControl, gateOf, moonLockRule, moonParamsRule, stageNotice, sunParamsRule, whatIfLabel } from "../src/app/flatGate";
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

  const rowsOf = (h: HTMLElement): { chip: string; text: string }[] => [...h.querySelectorAll(".fm-state-row")].map((r) => ({ chip: r.querySelector(".fm-chip")!.textContent!, text: r.textContent! }));

  it("nothing on the monopole; on bi-polar Sunrise one block with a 'Doesn't say' row per body (the Sun, the lit area), no numbers and no What-if row", () => {
    const a = mount("monopole", "sunrise-sunset");
    expect(a.host.querySelector(".fm-state")).toBeNull();
    a.m.dispose();
    const b = mount("bipolar", "sunrise-sunset");
    expect(b.host.querySelectorAll(".fm-state").length).toBe(1);
    const rows = rowsOf(b.host);
    expect(rows.map((r) => r.chip)).toEqual(["Doesn\u2019t say", "Doesn\u2019t say"]);
    expect(rows[0]!.text).toContain("The Sun:");
    expect(rows[1]!.text).toContain("Where the light reaches:");
    expect(b.host.querySelector(".fm-chip.is-whatif")).toBeNull();
    b.m.dispose();
  });

  it("the rectangle: a What-if row that says whose construction it is, never the model's claim, and a 'Doesn't say' row for the lit area; it follows the shared setting", async () => {
    const x = mount("periodic", "sunrise-sunset");
    const rows = rowsOf(x.host);
    expect(rows[0]!.chip).toBe("What if");
    expect(rows[0]!.text).toContain("Our construction, not the model\u2019s claim");
    expect(rows.some((r) => r.chip === "Doesn\u2019t say")).toBe(true);
    x.state.set({ flat: { ...x.state.get().flat, model: undefined } });
    await new Promise((r) => setTimeout(r, 0));
    expect(x.host.querySelector(".fm-state")).toBeNull();
    x.state.set({ flat: { ...x.state.get().flat, model: "bipolar" } });
    await new Promise((r) => setTimeout(r, 0));
    expect(x.host.querySelector(".fm-chip.is-whatif")).toBeNull();
    expect(x.host.querySelector(".fm-chip.is-none")).not.toBeNull();
    x.m.dispose();
  });

  it("bi-polar stars: the stated centres, then ours for the height (Stated + Ours rows)", () => {
    const b = mount("bipolar", "star-trails");
    expect(rowsOf(b.host).map((r) => r.chip)).toEqual(["Stated", "Ours"]);
    b.m.dispose();
  });

  it("the stage's one notice names what is not drawn, in Aditya's words, and is null on the monopole", () => {
    expect(stageNotice("monopole", bodiesOf("sunrise-sunset"))).toBeNull();
    expect(stageNotice("bipolar", bodiesOf("sunrise-sunset"))).toBe("The Sun and where its light reaches: this model doesn\u2019t say, so neither is drawn.");
    expect(stageNotice("periodic", bodiesOf("sunrise-sunset"))).toBe("Where the light reaches: this model doesn\u2019t say, so no lit area or terminator is drawn.");
    expect(stageNotice("bipolar", bodiesOf("lunar-eclipse"))).toBe("The Sun, the Moon and the Earth\u2019s shadow: this model doesn\u2019t say, so none is drawn.");
    expect(stageNotice("plane", bodiesOf("lunar-eclipse"))).toBe("The Earth\u2019s shadow on the Moon: this model doesn\u2019t say, so none is drawn.");
    expect(stageNotice("bipolar", bodiesOf("star-trails"))).toBeNull();
  });

  it("no card says a map is right or wrong", () => {
    const all = MODELS.flatMap((m) => (Object.keys(FLAT_MODULE_BODIES) as (keyof typeof FLAT_MODULE_BODIES)[]).map((mod) => mount(m, mod).host.textContent ?? "")).join(" ").toLowerCase();
    for (const bad of ["impossible", "wrong", "hoax", "debunk", "proves", "lie"]) expect(all).not.toMatch(new RegExp(`\\b${bad}\\b`));
  });
});

describe("parameters a map does not use become one line (no disabled sliders), and the settings are kept", () => {
  it("the Sun's sliders: all unused on bi-polar; only the light radius on the plane and the rectangle; none on the monopole", () => {
    expect(sunParamsRule("monopole")).toEqual({ hide: [], line: null });
    const b = sunParamsRule("bipolar");
    expect(b.hide).toEqual(expect.arrayContaining(["p-sun-h", "p-sun-d", "p-light-r"]));
    expect(b.line).toMatch(/^Not used by the Bi-polar map: no source gives the Sun\u2019s hour-by-hour path or a lit area/);
    for (const m of ["periodic", "plane"] as const) expect(sunParamsRule(m).hide).toEqual(["p-light-r"]);
  });
  it("the Moon's sliders and the lock: nothing to set on bi-polar; no face rule or lock off the monopole", () => {
    expect(moonParamsRule("monopole").line).toBeNull();
    expect(moonParamsRule("bipolar").hide).toEqual(expect.arrayContaining(["p-moon-h", "p-moon-d"]));
    expect(moonParamsRule("periodic").hide).toEqual(["p-moon-face"]);
    expect(moonLockRule("monopole").line).toBeNull();
    for (const m of ["bipolar", "periodic", "plane"] as const) {
      expect(moonLockRule(m).hide).toEqual(expect.arrayContaining(["face-lock", "lock-place"]));
      expect(moonLockRule(m).line).toContain("Wilson mode still works.");
    }
  });
});

describe("the stage and the panel carry the state", () => {
  it("a label is dashed only while the flat map shows and the body is a what-if on it", () => {
    const at = (morph: number, model: string) => ({ morph, state: { flat: { model } } });
    expect(whatIfLabel("sun")(at(1, "periodic"))).toBe(true);
    expect(whatIfLabel("sun")(at(1, "plane"))).toBe(true);
    expect(whatIfLabel("sun")(at(0, "periodic"))).toBe(false);
    expect(whatIfLabel("sun")(at(1, "monopole"))).toBe(false);
    expect(whatIfLabel("sun")(at(1, "bipolar"))).toBe(false);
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
