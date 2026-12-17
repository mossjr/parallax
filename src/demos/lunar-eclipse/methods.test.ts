import { describe, expect, it } from "vitest";
import { SOURCE_ENTRIES } from "../../core/sources";
import { methods } from "./methods";

describe("The lunar eclipse: Methods block", () => {
  it("every claim has sources that exist, and the flat claims cite only flat-side sources", () => {
    for (const c of [...methods.globe, ...methods.flat]) {
      expect(c.sources.length, c.text.slice(0, 40)).toBeGreaterThan(0);
      for (const s of c.sources) expect(SOURCE_ENTRIES[s], s).toBeDefined();
    }
    for (const c of methods.flat) for (const s of c.sources) expect(SOURCE_ENTRIES[s]!.side, `${s} on the flat side`).toBe("flat");
  });
  it("the flat side states what its sources state and says where they give nothing: no size, distance or orbit is invented", () => {
    const text = methods.flat.map((c) => c.text).join(" ");
    expect(text).toMatch(/gives no size, distance or orbit/);
    expect(text).toMatch(/gives no size, height or orbit/);
    expect(text).toMatch(/gives no distances or sizes/);
    expect(text).not.toMatch(/\d[\d,]*\s*(km|miles?)\b/); // no figure on the flat side: none is stated
  });
  it("no commentary: none of the loaded words the tone rules forbid appears on the flat side", () => {
    const text = methods.flat.map((c) => c.text).join(" ");
    expect(text).not.toMatch(/\b(but|however|actually|impossible|debunk|hoax|wrong|false|disproves?|proves?)\b/i);
  });
  it("the parameter defaults are the app's constants and the enlargement is NASA's 1% with a 0 to 2% range", () => {
    const e = methods.params.find((p) => p.key === "enlargement")!;
    expect(e).toMatchObject({ default: 0.01, min: 0, max: 0.02, basis: "measured" });
  });
  it("cites NASA's Danjon rule for the enlargement and lists the 1999 2% page as the disagreement", () => {
    expect(methods.params.find((p) => p.key === "enlargement")!.sources).toContain("nasa-le-shadow");
    expect(methods.disagreements![0]!.values.map((v) => v.source)).toEqual(["nasa-le-shadow", "nasa-le-key"]);
  });
});
