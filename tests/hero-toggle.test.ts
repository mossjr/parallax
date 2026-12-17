import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The title screen's caption ("The globe model" / "The flat disc model") is a switch. The behaviour (10 rapid clicks, keyboard, Earth click,
// reduced motion) is checked in the browser; these keep the pieces from being edited away.
const shell = readFileSync("src/app/shell.ts", "utf8");
const css = readFileSync("src/styles/app.css", "utf8");

describe("title screen model switch", () => {
  it("the caption is a real button, with a label that names the current model and the action", () => {
    expect(shell).toMatch(/el\("button", \{ class: "hero-wrap hero-toggle chip", type: "button" \}, dot, caption, swap\)/);
    expect(shell).toMatch(/The flat disc model\. Switch to the globe model\./);
    expect(shell).toMatch(/The globe model\. Switch to the flat disc model\./);
  });
  it("it flips the existing model with the existing morph, with a tick, and restarts the auto-alternate wait", () => {
    expect(shell).toMatch(/this\.d\.audio\.sfx\("tick"\)/);
    expect(shell).toMatch(/startTimer\(\);\s+const flip/);
    expect(shell).toMatch(/this\.d\.state\.set\(\{ model: this\.d\.state\.get\(\)\.model === "globe" \? "flat" : "globe" \}\)/);
  });
  it("a click on the Earth itself does the same, on the title screen only", () => {
    expect(shell).toMatch(/if \(this\.screen === "title"\) \{\s+if \(this\.d\.stage\.hitsEarth\(x, y\)\) this\.heroToggle\?\.\(\);\s+return;/);
  });
  it("reduced motion cross-fades the canvas instead of morphing", () => {
    expect(shell).toMatch(/c\.style\.transition = "opacity 120ms linear"/);
  });
  it("it looks like a quiet control: pointer, hover state, and no transform in reduced motion", () => {
    expect(css).toMatch(/\.hero-toggle \{ pointer-events: auto; cursor: pointer;/);
    expect(css).toMatch(/\.hero-toggle:hover \{/);
    expect(css).toMatch(/\.reduced-motion \.hero-toggle \.hero-swap/);
  });
});
