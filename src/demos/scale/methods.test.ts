import { describe, expect, it } from "vitest";
import { SCALE_STEPS } from "../../core/scale";
import { SOURCE_ENTRIES } from "../../core/sources";
import { methods } from "./methods";

describe("A sense of scale: Methods block", () => {
  it("every claim and parameter cites sources that exist, and the flat claim cites only a flat-side source", () => {
    for (const c of [...methods.globe, ...methods.flat]) {
      expect(c.sources.length, c.text.slice(0, 40)).toBeGreaterThan(0);
      for (const s of c.sources) expect(SOURCE_ENTRIES[s], s).toBeDefined();
    }
    for (const c of methods.flat) for (const s of c.sources) expect(SOURCE_ENTRIES[s]!.side, `${s} on the flat side`).toBe("flat");
    for (const p of methods.params) for (const s of p.sources ?? []) expect(SOURCE_ENTRIES[s], `${p.label}: ${s}`).toBeDefined();
    for (const d of methods.disagreements ?? []) for (const v of d.values) expect(SOURCE_ENTRIES[v.source], v.source).toBeDefined();
  });
  it("the step-sizes row cites a source entry for every step's size, the person included", () => {
    const row = methods.params.find((p) => p.label === "Step sizes")!;
    for (const id of ["obj-person", "scale-car", "scale-bus", "scale-statue", "scale-tree", "scale-eiffel", "scale-burj", "scale-everest", "scale-airliner", "scale-trench", "scale-concorde", "scale-jump-eustace", "scale-jump-baumgartner", "scale-karman", "scale-iss", "scale-us"]) {
      expect(row.sources, id).toContain(id);
    }
    for (const s of SCALE_STEPS.filter((x) => !x.id.startsWith("earth-moon"))) expect(String(row.default), s.id).toContain(s.label);
  });
  it("the flat side states only what its source states: a plane and perspective, no figure", () => {
    const text = methods.flat.map((c) => c.text).join(" ");
    expect(text).toMatch(/flat plane/);
    expect(text).not.toMatch(/\d[\d,]*\s*(km|miles?|m)\b/);
  });
  it("no commentary words anywhere", () => {
    expect(JSON.stringify(methods)).not.toMatch(/\b(impossible|fake|hoax|lying|liars?|debunk\w*|proves?|wrong|obviously)\b/i);
  });
  it("lists the disagreements it knows of with both values and the one chosen", () => {
    expect(methods.disagreements!.map((d) => d.chosen)).toEqual(["100 km", "10,935 m", "828 m"]);
  });
});
