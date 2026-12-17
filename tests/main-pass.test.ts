import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Demo 5 (ARCHITECTURE 6.6.4): the stage can skip its own pass and only draw insets. The Stage needs WebGL, so this reads the source, like the other engine wiring tests.
const stage = readFileSync("src/engine/stage.ts", "utf8");
const shell = readFileSync("src/app/shell.ts", "utf8");

describe("StageApi.setMainPassEnabled", () => {
  it("is implemented, on by default, and asks for a repaint", () => {
    expect(stage).toMatch(/private mainPass = true;/);
    expect(stage).toMatch(/setMainPassEnabled\(on: boolean\): void \{\s*this\.mainPass = on;\s*this\.requestRender\(\);/);
  });
  it("with the pass off, clears to the page colour, skips the Earth and sky and fisheye, and still draws the insets", () => {
    const m = /if \(!this\.mainPass\) \{([\s\S]*?)\} else if \(this\.fisheyeActive\)/.exec(stage);
    expect(m).not.toBeNull();
    expect(m![1]).toMatch(/this\.renderer\.clear\(\)/);
    expect(m![1]).not.toMatch(/renderer\.render\(/);
    expect(stage).toMatch(/this\.renderInsets\(\);/);
    expect(stage.indexOf("this.renderInsets();")).toBeGreaterThan(stage.indexOf("this.renderer.clear();"));
  });
  it("hides every place label while it is off", () => {
    expect(stage).toMatch(/\(p\) => !this\.mainPass \|\| this\.behindEarth\(p\)/);
  });
  it("turns on local clipping so a material's clip planes work (the hidden part of the target)", () => {
    expect(stage).toMatch(/renderer\.localClippingEnabled = true/);
  });
  it("the shell puts it back whenever a demo is left, so a demo that forgets cannot leave the Earth blank", () => {
    expect(shell).toMatch(/stage\.setMainPassEnabled\(true\)/);
  });
});
