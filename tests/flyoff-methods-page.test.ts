// Demo 9 on the built Methods page (public/methods.html), not only the block: the page the visitor reads must carry the "Why don't we fly off?" section, its sources and its quotes (FO-1). Also the small readout fixes DF-1 and DF-2.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { methods } from "../src/demos/flyoff/methods";
import { METHODS_DEMOS } from "../src/app/methods-render";
import { SOURCE_ENTRIES } from "../src/core/sources";
import { FLYOFF_CLAIMS, FLYOFF_SOURCES, foEntryId } from "../src/core/flyoff-sources";
import { accelText, lengthText, oneInText, percentText } from "../src/demos/flyoff/shared/format";

const page = readFileSync(new URL("../public/methods.html", import.meta.url), "utf8");
const start = page.indexOf('<section class="md-sec" id="flyoff"');
const section = page.slice(start, page.indexOf("</section>", start));

describe("the built Methods page carries Why don't we fly off?", () => {
  it("lists the demo, with its heading and an Open link", () => {
    expect(METHODS_DEMOS.some((d) => d.id === "flyoff")).toBe(true);
    expect(start).toBeGreaterThan(0);
    expect(section).toContain("Why don&#39;t we fly off?");
    expect(section).toContain('href="/#/demo/flyoff"');
  });
  it("names the physics, the data and both sides", () => {
    for (const word of ["Standard Atmosphere", "Boltzmann", "Avogadro", "Flat Earth Society", "Universal Acceleration", "Atmolayer", "critical day", "WGS 84"]) expect(page, word).toContain(word);
  });
  it("states the assumptions: the friction coefficient 0.6, the toy air, and the halving heights 5.5 then 4.8, 4.4, 4.4 km", () => {
    expect(section).toContain("0.6");
    expect(section).toContain("toy air");
    expect(section).toMatch(/5\.5 km, then 4\.8, 4\.4 and 4\.4 km/);
  });
  it("every claim the demo has (and every source) is cited on the page, with its URL", () => {
    const cited = new Set<string>();
    const walk = (x: unknown): void => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) { if ((k === "sources" || k === "source") && (Array.isArray(v) ? v : [v]).every((i) => typeof i === "string")) (Array.isArray(v) ? v : [v]).forEach((i) => cited.add(i as string)); else walk(v); } };
    walk(methods);
    for (const c of FLYOFF_CLAIMS) expect(cited.has(foEntryId(c.id)), c.id).toBe(true);
    for (const id of cited) expect(SOURCE_ENTRIES[id], id).toBeDefined();
    for (const s of FLYOFF_SOURCES) expect(page, s.id).toContain(s.url.replace(/&/g, "&amp;"));
  });
  it("shows no internal claim id to a visitor", () => {
    expect(section).not.toMatch(/flyoff\.[a-z]+\.[a-z]+/);
  });
});

describe("readout words at the edges (DF-1, DF-2)", () => {
  it("a big share is a percent, not '1 in 1.1': 88% reads 88%", () => {
    expect(oneInText(0.88)).toBe("88%");
    expect(oneInText(0.5)).toBe("50%");
    expect(oneInText(1)).toBe("all of it");
    expect(oneInText(0.875)).toBe("88%");
    expect(oneInText(0.997)).toBe("99.7%"); // never "all of it" or "100%" below all of it
    expect(oneInText(0.99996)).toBe("99.99%");
    expect(percentText(0.99996)).toBe("99.99%");
    expect(oneInText(0.00346)).toBe("1 in 290");
  });
  it("float noise at the pole is none, not '1 in 7.7e34' or '6.2e-17 mm'", () => {
    expect(oneInText(1.3e-35)).toBe("none");
    expect(lengthText(6.2e-20)).toBe("0 m");
    expect(accelText(1e-18)).toBe("0");
    expect(percentText(1.2e-33)).toBe("0%");
    expect(lengthText(1.02e-3)).toBe("1.02 mm");
  });
});
