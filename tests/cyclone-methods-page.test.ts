// Demo 8 on the built Methods page (public/methods.html) and the Credits sheet: the block is on the page the visitor reads, not only in the data (CY-2).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TRACK_CREDITS } from "../src/app/credits";

const html = readFileSync(new URL("../public/methods.html", import.meta.url), "utf8");
const demoSource = readFileSync(new URL("../src/demos/cyclones/index.ts", import.meta.url), "utf8");

describe("Spinning air on the built Methods page", () => {
  it("has its section, linked from the table of contents", () => {
    expect(html).toContain("Spinning air");
    expect(html).toContain('id="cyclones"');
    expect(html).toContain('href="#cyclones"');
  });
  it("says what the demo's physics and data are", () => {
    for (const word of ["Coriolis", "HURDAT", "IBTrACS", "sidereal"]) expect(html, word).toContain(word);
  });
  it("lists every claim the block cites, once, so a visitor can find the quote", () => {
    for (const id of ["rotation-noaa", "rotation-bom", "equator-noaa", "equator-bom", "coriolis-noaa", "flat-stationary"]) expect([...html.matchAll(new RegExp(` id="src-cyc-${id}"`, "g"))].length, id).toBe(1);
  });
  it("lists the two track files as data sources", () => {
    expect([...html.matchAll(/ id="src-cy-hurdat2"/g)].length).toBe(1);
    expect([...html.matchAll(/ id="src-cy-ibtracs"/g)].length).toBe(1);
  });
});

describe("what the demo's panel points at", () => {
  it("never shows a bare claim id (cyclone.rotation.noaa) that a visitor cannot look up", () => {
    expect(demoSource).not.toMatch(/claims? cyclone\./);
  });
  it("the observed-rule line links to an anchor that exists on the Methods page", () => {
    const m = demoSource.match(/href: "\/methods\.html#([^"]+)"/);
    expect(m).not.toBeNull();
    expect(html).toContain(` id="${m![1]}"`);
  });
});

describe("the Credits sheet credits the track data", () => {
  it("names HURDAT2 and IBTrACS and the agencies", () => {
    const all = TRACK_CREDITS.join(" ");
    expect(all).toMatch(/HURDAT2/);
    expect(all).toMatch(/IBTrACS/);
    expect(all).toMatch(/National Hurricane Center/);
    expect(all).toMatch(/National Centers for Environmental Information/);
  });
});
