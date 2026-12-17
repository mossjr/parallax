import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// PX-13: html and body do not scroll, so on a phone the menu has to scroll itself, or the last demo is out of reach.
// (The real wheel, mouse and touch checks are in the browser notes; this keeps the CSS that makes them work from being edited away.)
const css = readFileSync("src/styles/app.css", "utf8");

describe("the menu scrolls on small screens", () => {
  it("the menu screen scrolls vertically and keeps its scroll to itself", () => {
    expect(css).toMatch(/\.menu-screen \{[^}]*overflow-y: auto;[^}]*overscroll-behavior: contain/);
  });
  it("the menu screen takes the pointer (the id rule on #ui > .screen would otherwise make its gaps pass swipes to the canvas)", () => {
    expect(css).toMatch(/#ui > \.menu-screen \{ pointer-events: auto; \}/);
  });
  it("on phones the scroll area ends above the mute bead, so no row slides under it", () => {
    const phone = /@media \(max-width: 640px\) \{[\s\S]*?\n\}/.exec(css)?.[0] ?? "";
    expect(phone).toMatch(/#ui > \.menu-screen \{ bottom: calc\(var\(--panel-margin\) \+ var\(--bead\)/);
  });
});
