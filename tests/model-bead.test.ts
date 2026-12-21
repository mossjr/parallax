import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { beadLabel, choiceNow, nextChoice } from "../src/ui/modelButton";

describe("what the model bead shows and asks for", () => {
  it("is the model, or Side by side only where the open demo can compare and has it on", () => {
    expect(choiceNow({ model: "globe", compare: false }, false)).toBe("globe");
    expect(choiceNow({ model: "flat", compare: false }, true)).toBe("flat");
    expect(choiceNow({ model: "flat", compare: true }, true)).toBe("both");
    // a stale compare flag outside a demo that compares does not show a split bead
    expect(choiceNow({ model: "globe", compare: true }, false)).toBe("globe");
  });
  it("cycles Globe, Flat, then (where there is a Side by side) Side by side, then round again", () => {
    expect(nextChoice("globe", false)).toBe("flat");
    expect(nextChoice("flat", false)).toBe("globe");
    expect(nextChoice("globe", true)).toBe("flat");
    expect(nextChoice("flat", true)).toBe("both");
    expect(nextChoice("both", true)).toBe("globe");
  });
  it("the label names the current model and the action", () => {
    expect(beadLabel("globe", false)).toBe("Globe model. Switch to the flat model.");
    expect(beadLabel("flat", false)).toBe("Flat model. Switch to the globe model.");
    expect(beadLabel("flat", true)).toBe("Flat model. Switch to both models, side by side.");
    expect(beadLabel("both", true)).toBe("Side by side. Switch to the globe model.");
  });
});

describe("the wiring", () => {
  const bead = readFileSync("src/ui/modelButton.ts", "utf8");
  const main = readFileSync("src/main.ts", "utf8");
  const shell = readFileSync("src/app/shell.ts", "utf8");
  const css = readFileSync("src/styles/app.css", "utf8");
  const icons = readFileSync("src/ui/icons.ts", "utf8");
  it("is mounted once on the page body for every screen, and reads and writes the shared state", () => {
    expect(main).toMatch(/mountModelButton\(document\.body,/);
    expect(bead).toMatch(/d\.state\.subscribe\(paint\)/);
    expect(shell).toMatch(/if \(next === "both"\) st\.set\(\{ compare: true \}\);\s+else st\.set\(\{ model: next, compare: false \}\);/);
  });
  it("G toggles it, not while typing and not with a modifier, and it declares the shortcut", () => {
    expect(bead).toMatch(/e\.key !== "g" && e\.key !== "G"/);
    expect(bead).toMatch(/isTyping\(e\.target\)/);
    expect(bead).toMatch(/"aria-keyshortcuts": "G"/);
  });
  it("the shell tells it when the demo changes, and only a demo with compareModels offers Side by side", () => {
    expect(shell).toMatch(/get compareAvailable\(\): boolean \{\s+return this\.screen === "demo" && !!this\.demo\?\.entry\?\.meta\.compareModels;/);
    expect(main).toMatch(/shell\.onScreenChange = \(\) => \{\s*modelBead\.refresh\(\)/);
  });
  it("sits one slot right of the mute bead (inside the .player wrapper), same glass and size, and moves with it on a phone", () => {
    expect(css).toMatch(/\.model-bead \{ position: fixed; left: calc\(var\(--panel-margin\) \+ var\(--bead\) \+ 12px\); bottom: var\(--panel-margin\);/);
    expect(css).toMatch(/body:has\(\.demo-screen\) \.player, body:has\(\.demo-screen\) \.model-bead \{ bottom: auto; top: var\(--panel-margin\); \}/);
  });
  it("the Flights player bead is the fourth slot (full screen is the third)", () => {
    expect(readFileSync("src/demos/flights/flights.css", "utf8")).toMatch(/\.fl-bead \{ position: absolute; left: calc\(var\(--panel-margin\) \+ \(var\(--bead\) \+ 12px\) \* 3\);/);
  });
  it("the flat icon is our own disc (a rim, a ring, meridians), not an emblem, and a split icon exists", () => {
    expect(icons).toMatch(/our own north-pole-centred azimuthal disc/);
    expect(icons).toMatch(/\n  split: \[/);
  });
});
