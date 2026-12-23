// Demo 10's Methods block (src/demos/relative/methods.ts): not on the page yet (the demo is not built), so the checks the page's own tests make are made here.
import { describe, expect, it } from "vitest";
import { methods } from "../src/demos/relative/methods";
import { RELATIVE_CLAIMS } from "../src/core/relative-sources";
import { RELATIVE_CONSTANTS } from "../src/core/relative";
import { SOURCE_ENTRIES } from "../src/core/sources";

describe("the Demo 10 Methods block", () => {
  const cited = (): string[] => [
    ...[...methods.globe, ...methods.flat].flatMap((c) => c.sources),
    ...methods.params.flatMap((p) => p.sources ?? []),
    ...(methods.cameras.sources ?? []),
    ...(methods.disagreements ?? []).flatMap((d) => d.values.map((v) => v.source)),
  ];
  it("every claim cites something, and every source it cites resolves", () => {
    for (const c of [...methods.globe, ...methods.flat]) expect(c.sources.length, c.text.slice(0, 40)).toBeGreaterThan(0);
    for (const id of cited()) expect(SOURCE_ENTRIES[id], id).toBeDefined();
  });
  it("every claim of the demo is cited somewhere in the block, so none of the checked quotes is orphaned", () => {
    const used = new Set(cited());
    for (const c of RELATIVE_CLAIMS) expect(used.has(`rel-${c.id.replace(/\./g, "-").replace(/^rel-/, "")}`), c.id).toBe(true);
  });
  it("the demo's constants are read from the code", () => {
    expect(methods.params.find((p) => p.label.startsWith("Tilt of the Moon's orbit"))!.default).toBe(RELATIVE_CONSTANTS.moonInclinationDeg);
    expect(methods.params.find((p) => p.label.startsWith("Tilt of the Moon's axis"))!.default).toBe(RELATIVE_CONSTANTS.moonAxisToEclipticDeg);
    expect(methods.params.find((p) => p.label.startsWith("Earth's orbital"))!.default).toBe(RELATIVE_CONSTANTS.earthEccentricity);
  });
  it("says what the flat sources do and do not say, and names the disagreements it lists", () => {
    const flat = methods.flat.map((c) => c.text).join(" ");
    expect(flat).toMatch(/This model doesn't say/);
    expect(flat).toMatch(/Tropic of Cancer/);
    expect(flat).toMatch(/347\.81/);
    expect(methods.disagreements!.map((d) => d.what)).toEqual(["How long the Moon's nodes take to go round", "The tilt of the Earth's axis", "The tilt of the Moon's axis to its orbit"]);
  });
  it("uses no judging or mocking words and no 'proves'", () => {
    expect(JSON.stringify(methods)).not.toMatch(/\b(impossible|fake|hoax|debunk\w*|conspirac\w*|absurd|ridiculous|myth|wrong|proves?|disprove\w*)\b/i);
  });
  it("every formula and param has its plain words, and a basis the page knows", () => {
    for (const f of methods.maths.formulas) expect(f.label.length + f.text.length).toBeGreaterThan(10);
    for (const p of methods.params) expect(["stated-by-model", "commonly-cited", "ours", "measured"]).toContain(p.basis);
    for (const p of methods.params.filter((x) => x.basis === "ours")) expect(p.why.length).toBeGreaterThan(30);
  });
  it("every sentence in quotation marks that is attributed in the text is a quote the sources file holds, or the app's own label", () => {
    const quotes = RELATIVE_CLAIMS.map((c) => (c.quote ?? "").toLowerCase());
    const text = [...methods.globe, ...methods.flat].map((c) => c.text).join(" ");
    const marked = [...text.matchAll(/"([^"]+)"/g)].map((m) => (m[1] ?? "").toLowerCase()).filter((q) => q !== "what if" && q !== "doesn't say" && q !== "this model doesn't say");
    for (const q of marked) expect(quotes.some((x) => x.includes(q)), q).toBe(true);
  });
});
