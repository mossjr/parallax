import { meta as eclipseMeta } from "../src/demos/lunar-eclipse/meta";
import { meta as scaleMeta } from "../src/demos/scale/meta";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { demos } from "../src/demos/registry";

// The menu: the page never scrolls, only the list of demos does (PX-13 was the list being out of reach on a phone), and demos that are
// not built yet show as "Coming soon" cards that cannot be opened. The real wheel, mouse and touch checks are in the browser notes; these keep
// the CSS and the registry that make them work from being edited away.
const css = readFileSync("src/styles/app.css", "utf8");
const shell = readFileSync("src/app/shell.ts", "utf8");

describe("the menu scrolls inside its list, not as a page", () => {
  it("the menu screen itself never scrolls, and takes the pointer", () => {
    expect(css).toMatch(/\.menu-screen \{[^}]*overflow: hidden/);
    expect(css).toMatch(/#ui > \.menu-screen \{ pointer-events: auto; \}/);
  });
  it("the list area scrolls, keeps its scroll to itself, takes the height that is left, and fades at an edge when there is more", () => {
    expect(css).toMatch(/\.demo-scroll \{[^}]*overflow-y: auto;[^}]*overscroll-behavior: contain/);
    expect(css).toMatch(/\.menu-screen > \.demo-scroll \{ flex: 1 1 auto; min-height: 0; \}/);
    expect(css).toMatch(/\.demo-scroll\.can-up \{ --fade-t: 28px; \}/);
    expect(css).toMatch(/\.demo-scroll\.can-down \{ --fade-b: 28px; \}/);
  });
  it("on phones the whole menu ends above the mute bead, so nothing slides under it", () => {
    const at = css.indexOf("the menu scrolls above the mute bead");
    expect(at).toBeGreaterThan(0);
    const rule = css.slice(at, css.indexOf("\n", css.indexOf("#ui > .menu-screen", at)));
    expect(rule).toMatch(/bottom: calc\(var\(--panel-margin\) \+ var\(--bead\)/);
    expect(css.lastIndexOf("@media (max-width: 640px) {", at)).toBeGreaterThan(css.lastIndexOf("\n}", at));
  });
  it("the shell puts the list in that scroll area, between the fixed heading and the fixed footer", () => {
    expect(shell).toMatch(/const scroller = el\("div", \{ class: "demo-scroll"/);
    expect(shell).toMatch(/scroller,\s+el\("p", \{ class: "menu-foot"/);
  });
});

describe("coming-soon demos", () => {
  const sorted = [...demos].sort((a, b) => a.meta.order - b.meta.order);
  it("lists the demos in order, all of them live now that Flight paths is built", () => {
    expect(sorted.map((d) => `${d.meta.id}:${d.meta.status}`)).toEqual(["star-trails:ready", "sunrise-sunset:ready", "moon-face:ready", "flights:ready", "over-the-horizon:ready", `lunar-eclipse:${eclipseMeta.status}`, `scale:${scaleMeta.status}`, "cyclones:ready", "flyoff:ready", "relative:ready"]);
  });
  it("Flight paths has a title, a one-line description and no photo set, and the shell still only opens demos that are ready", () => {
    const f = demos.find((d) => d.meta.id === "flights")!;
    expect(f.meta.title).toBe("Flight paths");
    expect(f.meta.blurb.length).toBeGreaterThan(20);
    expect(f.meta.blurb).not.toMatch(/\n/);
    expect(f.meta.photoDemo).toBeNull();
    expect(shell).toMatch(/const isOpenable = \(id: string\): boolean => demoById\(id\)\?\.meta\.status === "ready"/);
    expect(shell).toMatch(/class: "demo-row is-soon", role: "listitem", "aria-disabled": "true"/);
  });
  it("neutral wording on the card (no 'impossible', no verdicts)", () => {
    const f = demos.find((d) => d.meta.id === "flights")!;
    expect(f.meta.blurb).not.toMatch(/impossible|fake|hoax|proves?|debunk/i);
  });
  it("every demo that is ready has a real module to load", () => {
    for (const d of demos.filter((x) => x.meta.status === "ready")) expect(d.load.toString()).not.toMatch(/not built yet/);
  });
});
