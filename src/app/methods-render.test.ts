import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { MethodsBlock } from "../contracts/app";
import { SOURCE_ENTRIES } from "../core/sources";
import { methods as flights } from "../demos/flights/methods";
import { methods as moon } from "../demos/moon-face/methods";
import { methods as horizon } from "../demos/over-the-horizon/methods";
import { methods as eclipse } from "../demos/lunar-eclipse/methods";
import { methods as scale } from "../demos/scale/methods";
import { methods as cyclones } from "../demos/cyclones/methods";
import { methods as flyoff } from "../demos/flyoff/methods";
import { methods as relative } from "../demos/relative/methods";
import { methods as stars } from "../demos/star-trails/methods";
import { methods as sun } from "../demos/sunrise-sunset/methods";
import { METHODS_DEMOS, esc, fmtNum, longDate, renderMethodsPage, sourceLabels } from "./methods-render";
import { APPROACH, METHODS_FEEDBACK_EMAIL, METHODS_LAST_REVIEWED } from "./methods-approach";

const BLOCKS: MethodsBlock[] = [stars, sun, moon, flights, horizon, eclipse, scale, cyclones, flyoff, relative];
const photosFile = JSON.parse(readFileSync(new URL("../../public/photos/photos.json", import.meta.url), "utf8")) as unknown;
const PHOTOS = (Array.isArray(photosFile) ? photosFile : (photosFile as { photos: unknown[] }).photos) as never[];
const html = renderMethodsPage({ blocks: BLOCKS, sources: SOURCE_ENTRIES, photos: PHOTOS });

describe("the Methods & sources page", () => {
  it("public/methods.html is exactly what the data produces (run: npx vite-node scripts/build-methods.ts)", () => {
    expect(readFileSync(new URL("../../public/methods.html", import.meta.url), "utf8")).toBe(html);
  });
  it("has a section for each demo, in the order of METHODS_DEMOS, and every table-of-contents link has a target", () => {
    expect(BLOCKS.map((b) => b.demoId)).toEqual(METHODS_DEMOS.map((d) => d.id));
    const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
    for (const m of html.matchAll(/<a href="#([^"]+)"/g)) expect(ids.has(m[1]!), `no target for #${m[1]}`).toBe(true);
    for (const h of ["Our approach", "Sources", "Found an error?"]) expect(html).toContain(`>${h}<`);
  });
  it("shows the approach, the feedback address and the last-reviewed date", () => {
    for (const a of APPROACH) expect(html).toContain(esc(a.heading));
    expect(html).toContain(`mailto:${METHODS_FEEDBACK_EMAIL}`);
    expect(html).toContain(`Last reviewed ${longDate(METHODS_LAST_REVIEWED)}`);
  });
  it("every source a claim cites resolves (no unresolved marker) and is listed once with a link back", () => {
    expect(html).not.toContain('class="tbd"');
    const labels = sourceLabels(SOURCE_ENTRIES);
    const cited = new Set<string>();
    for (const b of BLOCKS) for (const c of [...b.globe, ...b.flat]) for (const s of c.sources) cited.add(s);
    for (const b of BLOCKS) for (const p of b.params) for (const s of p.sources ?? []) cited.add(s);
    for (const id of cited) {
      expect(SOURCE_ENTRIES[id], id).toBeDefined();
      expect([...html.matchAll(new RegExp(` id="src-${id}"`, "g"))].length, `${id} listed once`).toBe(1);
      expect(labels.get(id)).toBeTruthy();
    }
  });
  it("every claim cites at least one source", () => {
    for (const b of BLOCKS) for (const c of [...b.globe, ...b.flat]) expect(c.sources.length, `${b.demoId}: ${c.text.slice(0, 50)}`).toBeGreaterThan(0);
  });
  it("every link is https, mailto, an in-page anchor or a path on this site; nothing else", () => {
    for (const m of html.matchAll(/href="([^"]*)"/g)) expect(m[1], m[1]).toMatch(/^(https:\/\/|mailto:|#|\/)/);
    expect(html).not.toMatch(/javascript:|<script|<[^>]*\son[a-z]+=/i);
  });
  it("every numeric default on the page is the number the app constant gives, written the same way", () => {
    for (const b of BLOCKS)
      for (const p of b.params) {
        if (typeof p.default !== "number") continue;
        const shown = fmtNum(p.default);
        expect(html, `${b.demoId} ${p.label}`).toContain(shown);
        if (p.min !== undefined && p.max !== undefined) expect(html).toContain(`${fmtNum(p.min)} to ${fmtNum(p.max)}`);
      }
  });
  it("flat-model defaults on the page are the FES figures: 51.499008 km and 4,828.032 km", () => {
    expect(html).toContain("51.499008");
    expect(html).toContain("4,828.032");
  });
  it("lists the credited photographs of Over the horizon with author and licence", () => {
    const sec = html.slice(html.indexOf('id="over-the-horizon"'), html.indexOf('id="sources"'));
    expect(sec).toContain("md-photos");
    expect(sec).toMatch(/Photo: Randen Pederson/);
    expect(sec).toMatch(/CC BY-SA 4\.0/);
  });
  it("quotes are short (under 25 words) and every flat-side source has a quote or a locator", () => {
    for (const e of Object.values(SOURCE_ENTRIES)) {
      if (e.quote) expect(e.quote.split(/\s+/).length, e.id).toBeLessThanOrEqual(25);
      if (e.side === "flat") expect(Boolean(e.quote || e.locator), e.id).toBe(true);
    }
  });
  it("escapes what the data says (a claim with markup is shown as text) and drops a non-https link", () => {
    const evil: MethodsBlock = { ...stars, summary: "<img src=x onerror=alert(1)>", globe: [{ text: "<script>alert(1)</script>", sources: ["bsc5"] }] };
    const src = { ...SOURCE_ENTRIES, bsc5: { ...SOURCE_ENTRIES["bsc5"]!, url: "javascript:alert(1)" } };
    const out = renderMethodsPage({ blocks: [evil], sources: src, photos: [] });
    expect(out).not.toContain("<script>alert");
    expect(out).not.toContain("<img src=x");
    expect(out).toContain("&lt;script&gt;");
    expect(out).not.toContain("javascript:");
  });
  it("esc handles the five characters", () => {
    expect(esc(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
  });
  it("describes flight times as typical scheduled times with a source and a date (Arjun)", () => {
    const sec = html.slice(html.indexOf('id="flight-paths"'), html.indexOf('id="over-the-horizon"'));
    expect(sec).toContain("Typical scheduled time of each route");
    expect(sec).toContain("the date we checked it");
  });
});
