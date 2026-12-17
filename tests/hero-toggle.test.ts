import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The title screen's own caption switch is gone: the model bead (src/ui/modelButton.ts, tests/model-bead.test.ts) replaced it. What stays on the title screen is the
// Earth click, and the same flip with its morph timing, auto-alternate wait and reduced-motion cross-fade, which the bead uses there too.
const shell = readFileSync("src/app/shell.ts", "utf8");
const css = readFileSync("src/styles/app.css", "utf8");

describe("title screen model switch", () => {
  it("the caption button is gone, and nothing is left of its styling", () => {
    expect(shell).not.toMatch(/hero-toggle|hero-caption|The flat disc model\./);
    expect(css).not.toMatch(/\.hero-toggle|\.hero-caption|\.hero-swap/);
  });
  it("the footer keeps its three columns with a spacer where the caption was", () => {
    expect(shell).toMatch(/title-foot-spacer/);
  });
  it("it flips the existing model with the existing morph, with a tick, and restarts the auto-alternate wait", () => {
    expect(shell).toMatch(/this\.d\.audio\.sfx\("tick"\)/);
    expect(shell).toMatch(/startTimer\(\);\s+const flip/);
    expect(shell).toMatch(/this\.d\.state\.set\(\{ model: this\.d\.state\.get\(\)\.model === "globe" \? "flat" : "globe" \}\)/);
  });
  it("a click on the Earth itself still does the same, on the title screen only", () => {
    expect(shell).toMatch(/if \(this\.screen === "title"\) \{\s+if \(this\.d\.stage\.hitsEarth\(x, y\)\) this\.heroToggle\?\.\(\);\s+return;/);
  });
  it("reduced motion cross-fades the canvas instead of morphing", () => {
    expect(shell).toMatch(/c\.style\.transition = "opacity 120ms linear"/);
  });
  it("the bead on the title screen goes through that same flip", () => {
    expect(shell).toMatch(/if \(this\.screen === "title"\) \{\s+if \(next !== "both" && next !== st\.get\(\)\.model\) this\.heroToggle\?\.\(\);/);
  });
});
