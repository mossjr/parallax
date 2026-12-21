// The Methods page's "The flat maps" section: its matrix says what the app's support table says, every statement of a source rests on a claim that exists, and the page carries the section, the
// disagreements, the Ferguson image with its credit, and the "no map" text.
import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DESCRIBED_ONLY, FLAT_MAPS_DISAGREEMENTS, FLAT_MAPS_MATRIX, FLAT_MAPS_ORIGIN, FLAT_MAP_BLOCKS, fmRef } from "../src/app/methods-flat-maps";
import { FLAT_SUPPORT } from "../src/core/flat-model-support";
import { FLAT_MODEL_IDS } from "../src/core/flat-models";
import { CLAIMS, SOURCE_ENTRIES } from "../src/core/sources";

const html = readFileSync(new URL("../public/methods.html", import.meta.url), "utf8");

describe("the matrix on the page is the table the app uses", () => {
  it("every row's cell has the status flat-model-support gives for that body and map (the title screen only shows the map)", () => {
    for (const row of FLAT_MAPS_MATRIX) {
      for (const id of FLAT_MODEL_IDS) {
        const c = row.cells[id];
        if (row.body === null) expect(c.status, row.label).toBe("shown");
        else expect(c.status, `${row.label} / ${id}`).toBe(FLAT_SUPPORT[id][row.body].status);
      }
    }
  });
  it("every body in the support table appears in a row, except the Moon's face (written into the Moon row)", () => {
    const rows = new Set(FLAT_MAPS_MATRIX.map((r) => r.body));
    for (const body of Object.keys(FLAT_SUPPORT.monopole)) if (body !== "moon-face") expect(rows.has(body as never), body).toBe(true);
  });
});

describe("what the page says rests on claims", () => {
  it("each map's 'states' sentences name a claim that exists, is flat-side, and has a source entry the page can link", () => {
    expect(FLAT_MAP_BLOCKS.map((b) => b.id)).toEqual([...FLAT_MODEL_IDS]);
    for (const b of FLAT_MAP_BLOCKS) {
      expect(b.states.length, b.id).toBeGreaterThan(0);
      expect(b.assumes.length, b.id).toBeGreaterThan(0);
      expect(b.silent.length, b.id).toBeGreaterThan(0);
      for (const s of b.states) {
        const c = CLAIMS.find((x) => x.id === s.claim);
        expect(c, `${b.id} ${s.claim}`).toBeDefined();
        expect(c!.side).toBe("flat");
        expect(SOURCE_ENTRIES[fmRef(s.claim)], `${b.id} ${s.claim}`).toBeDefined();
      }
    }
    for (const id of [...FLAT_MAPS_ORIGIN.claims, DESCRIBED_ONLY.ferguson.claim, ...DESCRIBED_ONLY.noMap.claims]) expect(SOURCE_ENTRIES[fmRef(id)], id).toBeDefined();
  });
  it("the disagreements name two sources each and the one we use", () => {
    expect(FLAT_MAPS_DISAGREEMENTS.map((d) => d.what)).toEqual(["How high the Sun is", "The shape of the \"Pac-Man\" Earth"]);
    for (const d of FLAT_MAPS_DISAGREEMENTS) {
      expect(d.values).toHaveLength(2);
      for (const v of d.values) expect(SOURCE_ENTRIES[v.source], v.source).toBeDefined();
      expect(d.chosen.length).toBeGreaterThan(5);
      expect(d.why.length).toBeGreaterThan(20);
    }
  });
  it("no judging words in the copy (the page's own words, not the sources' addresses)", () => {
    const text = JSON.stringify([FLAT_MAP_BLOCKS, FLAT_MAPS_MATRIX, FLAT_MAPS_DISAGREEMENTS, DESCRIBED_ONLY, FLAT_MAPS_ORIGIN]);
    expect(text).not.toMatch(/\b(impossible|fake|hoax|debunk\w*|conspirac\w*|absurd|ridiculous|obviously|wrong|proves?)\b/i);
  });
});

describe("the built page", () => {
  it("has the section, listed in the contents, with the four maps, the matrix chips in words, the disagreements, and the 'no map' text", () => {
    expect(html).toContain('<li><a href="#flat-maps">The flat maps</a></li>');
    expect(html).toContain('id="flat-maps"');
    for (const b of FLAT_MAP_BLOCKS) expect(html, b.id).toContain(`id="flat-map-${b.id}"`);
    for (const w of ["Stated", "What if", "Doesn&#39;t say"]) expect(html, w).toContain(`>${w}</span>`);
    expect(html).toContain("Where sources differ: How high the Sun is");
    expect(html).toContain("a proposed, but certainly not definitive, Flat Earth");
    expect(html).toContain("The &quot;no map&quot; stance");
  });
  it("the Ferguson map is a real image of 200 KB or less with alt text and its credit, licence line and link; the claims it uses are listed as sources", () => {
    const f = DESCRIBED_ONLY.ferguson.image;
    expect(statSync(new URL(`../public${f.src}`, import.meta.url)).size).toBeLessThanOrEqual(200 * 1024);
    expect(html).toContain(`src="${f.src}"`);
    expect(html).toContain("alt=\"A hand-coloured 1893 map");
    expect(html).toContain("https://www.loc.gov/item/2011594831/");
    expect(html).toContain("Library of Congress, Geography and Map Division");
    expect(f.alt.length).toBeGreaterThan(60);
    expect(html).toContain('id="src-fm-flat-ferguson-map"');
  });
});
