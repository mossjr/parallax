// Demo 8's Methods block (src/demos/cyclones/methods.ts): not on the page yet (the demo is not built), so the checks the page's own tests make are made here.
import { describe, expect, it } from "vitest";
import { methods } from "../src/demos/cyclones/methods";
import { CYCLONE_CLAIMS } from "../src/core/cyclone-sources";
import { OMEGA_RAD_S } from "../src/core/cyclone";
import { SOURCE_ENTRIES } from "../src/core/sources";

describe("the Demo 8 Methods block", () => {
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
  it("every sentence in quotation marks that is attributed in the text is a quote the sources file holds (checked word for word)", () => {
    const quotes = CYCLONE_CLAIMS.map((c) => (c.quote ?? "").toLowerCase());
    const text = [...methods.globe, ...methods.flat].map((c) => c.text).join(" ");
    const marked = [...text.matchAll(/\\"([^"\\]+)\\"|"([^"]+)"/g)].map((m) => (m[1] ?? m[2] ?? "").toLowerCase()).filter((q) => q !== "what if"); // "What if" is the app's label, not a quotation
    expect(marked.length).toBeGreaterThan(4);
    for (const q of marked) expect(quotes.some((x) => x.includes(q)), q).toBe(true);
  });
  it("the demo's constants are read from the code and the flat side says the wiki gives no calculation", () => {
    expect(methods.params.find((p) => p.label.startsWith("Spin rate"))!.default).toBe(OMEGA_RAD_S);
    expect(methods.flat[0]!.text).toMatch(/no equation, speed or latitude rule/);
    expect(methods.flat[0]!.sources).toEqual(["cyc-flat-stationary", "cyc-flat-notrotating", "cyc-flat-directions", "cyc-flat-cause", "cyc-flat-counter", "cyc-flat-vortex"]);
    expect(methods.disagreements!.map((d) => d.what)).toEqual(["How far from the equator a storm can form", "What causes the spin of a cyclone"]);
  });
  it("uses no judging or mocking words and no 'proves'", () => {
    const all = JSON.stringify(methods);
    expect(all).not.toMatch(/\b(impossible|fake|hoax|debunk\w*|conspirac\w*|absurd|ridiculous|myth|wrong|proves?|disprove\w*)\b/i);
  });
  it("every formula and param has its plain words, and a basis the page knows", () => {
    for (const f of methods.maths.formulas) expect(f.label.length + f.text.length).toBeGreaterThan(10);
    for (const p of methods.params) expect(["stated-by-model", "commonly-cited", "ours", "measured"]).toContain(p.basis);
    for (const p of methods.params.filter((x) => x.basis === "ours")) expect(p.why.length).toBeGreaterThan(30);
  });
});
