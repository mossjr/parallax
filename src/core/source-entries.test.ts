import { describe, expect, it } from "vitest";
import type { MethodsBlock, SourceEntry } from "../contracts/app";
import { methods as moonFace } from "../demos/moon-face/methods";
import { methods as starTrails } from "../demos/star-trails/methods";
import { methods as sunriseSunset } from "../demos/sunrise-sunset/methods";
import { APPROACH } from "../app/methods-approach";
import { SOURCE_ENTRIES, SOURCE_ENTRY_NOT_SCRIPTABLE } from "./sources";

const BLOCKS: MethodsBlock[] = [starTrails, sunriseSunset, moonFace];

/** Every SourceId a block uses, with where. */
function idsUsed(b: MethodsBlock): { id: string; where: string }[] {
  const out: { id: string; where: string }[] = [];
  const add = (ids: readonly string[] | undefined, where: string): void => ids?.forEach((id) => out.push({ id, where: `${b.demoId} ${where}` }));
  b.globe.forEach((c, i) => add(c.sources, `globe[${i}]`));
  b.flat.forEach((c, i) => add(c.sources, `flat[${i}]`));
  b.params.forEach((p) => add(p.sources, `param ${p.label}`));
  add(b.cameras.sources, "cameras");
  b.disagreements?.forEach((d) => d.values.forEach((v) => add([v.source], `disagreement ${d.what}`)));
  return out;
}

describe("the source register (SOURCE_ENTRIES) against the Methods blocks", () => {
  const all = BLOCKS.flatMap(idsUsed);
  it("every source id used in a Methods block resolves", () => {
    expect(all.length).toBeGreaterThan(15);
    for (const { id, where } of all) expect(SOURCE_ENTRIES[id], `${id} (${where})`).toBeDefined();
  });
  it("every claim names at least one source, and every disagreement value has one", () => {
    for (const b of BLOCKS) {
      for (const c of [...b.globe, ...b.flat]) expect(c.sources.length, `${b.demoId}: ${c.text.slice(0, 50)}`).toBeGreaterThanOrEqual(1);
      for (const d of b.disagreements ?? []) for (const v of d.values) expect(v.source, d.what).toBeTruthy();
    }
  });
  it("the approach text cites no ids that are missing", () => {
    for (const a of APPROACH) for (const id of (a as { sources?: string[] }).sources ?? []) expect(SOURCE_ENTRIES[id], id).toBeDefined();
  });
});

describe("every entry in the register is well formed", () => {
  const list: SourceEntry[] = Object.values(SOURCE_ENTRIES);
  it("id matches its key; https URL; ISO date, not in the future; non-empty title and usedFor", () => {
    expect(list.length).toBeGreaterThan(40);
    for (const e of list) {
      expect(SOURCE_ENTRIES[e.id]).toBe(e);
      expect(e.url, e.id).toMatch(/^https:\/\//);
      expect(e.retrieved, e.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(new Date(e.retrieved).getTime(), e.id).toBeLessThanOrEqual(Date.now());
      expect(e.title.length, e.id).toBeGreaterThan(2);
      expect(e.usedFor.length, e.id).toBeGreaterThan(10);
      expect(["globe", "flat", "observation", "tool"]).toContain(e.side);
    }
  });
  it("quotes are short (under 25 words) and the flat-model entries all carry one", () => {
    for (const e of list) if (e.quote) expect(e.quote.trim().split(/\s+/).length, e.id).toBeLessThan(25);
    for (const e of list.filter((x) => x.side === "flat")) expect(e.quote, e.id).toBeTruthy();
  });
  it("the ids a script cannot check all exist", () => {
    for (const id of SOURCE_ENTRY_NOT_SCRIPTABLE) expect(SOURCE_ENTRIES[id], id).toBeDefined();
  });
  it("the Flat Earth Society's 3,000-mile figure is attributed to the page that states it (the Distance page), not to the Sun page", () => {
    expect(SOURCE_ENTRIES["fes-wiki-sun-distance"]!.quote).toContain("3000 miles");
    expect(SOURCE_ENTRIES["fes-wiki-sun"]!.quote).not.toContain("3000");
    expect(SOURCE_ENTRIES["fes-wiki-sun-bending"]!.quote).toContain("6000 miles");
  });
});
