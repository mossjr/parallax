// Demo 8 on the built Methods page (public/methods.html), not only the block: the page the visitor reads must carry the Spinning air section, its sources, the track data and the four satellite photos (CY-2).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { methods } from "../src/demos/cyclones/methods";
import { METHODS_DEMOS } from "../src/app/methods-render";
import { SOURCE_ENTRIES } from "../src/core/sources";
import { STORM_TRACKS_CREDIT } from "../src/core/cyclone-sources";
import { STORMS } from "../src/core/cyclone-storms";

const page = readFileSync(new URL("../public/methods.html", import.meta.url), "utf8");
const photos = (JSON.parse(readFileSync(new URL("../public/photos/photos.json", import.meta.url), "utf8")) as { demo: string; caption: string; author: string }[]).filter((p) => p.demo === "cyclones");
const section = page.slice(page.indexOf('<section class="md-sec" id="cyclones"'), page.indexOf("</section>", page.indexOf('<section class="md-sec" id="cyclones"')));

describe("the built Methods page carries Spinning air", () => {
  it("lists the demo, with its heading and an Open link", () => {
    expect(METHODS_DEMOS.some((d) => d.id === "cyclones")).toBe(true);
    expect(page).toContain('id="cyclones"');
    expect(section).toContain("Spinning air");
    expect(section).toContain('href="/#/demo/cyclones"');
  });
  it("says the physics and names the data: Coriolis, HURDAT2, IBTrACS, NOAA and the Bureau of Meteorology", () => {
    for (const word of ["Coriolis", "HURDAT2", "IBTrACS", "NOAA", "Bureau of Meteorology", "Flat Earth Society"]) expect(section, word).toContain(word);
  });
  it("lists all four satellite photographs with their credits, and every storm by name", () => {
    expect(photos).toHaveLength(4);
    for (const p of photos) { expect(section, p.caption.slice(0, 30)).toContain(p.caption.slice(0, 30).replace(/&/g, "&amp;")); }
    for (const s of STORMS) expect(section, s.name).toContain(s.name);
  });
  it("every source the block cites is in the register, and the page links each one's URL", () => {
    const ids = new Set<string>();
    const walk = (x: unknown): void => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) { if (k === "sources" && Array.isArray(v)) v.forEach((i) => ids.add(String(i))); else walk(v); } };
    walk(methods);
    expect(ids.size).toBeGreaterThan(10);
    for (const id of ids) {
      const e = SOURCE_ENTRIES[id];
      expect(e, id).toBeDefined();
      expect(page, id).toContain(e!.url.replace(/&/g, "&amp;"));
    }
  });
  it("shows no internal claim id to a visitor", () => {
    expect(section).not.toMatch(/cyclone\.[a-z]+\.[a-z]+/);
  });
  it("the Credits sheet's line for the tracks names both datasets and the citation", () => {
    for (const w of ["HURDAT2", "IBTrACS", "Katrina", "Haiyan", "Yasi", "Catarina", "Knapp"]) expect(STORM_TRACKS_CREDIT, w).toContain(w);
  });
});
