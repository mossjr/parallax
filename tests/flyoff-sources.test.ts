// Demo 9's sources and claims: every quote short, every claim resolves, the constants in code are the ones the claims state, and the flat cells name claims that exist on the flat side.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FLAT_MODEL_IDS } from "../src/core/flat-models";
import { FLYOFF_FLAT_SUPPORT, FLYOFF_TOPICS, flyoffFlatCell } from "../src/core/flyoff-flat";
import { FLYOFF_CLAIMS, FLYOFF_SOURCES, foEntryId } from "../src/core/flyoff-sources";
import { AVOGADRO_PER_MOL, BOLTZMANN_J_PER_K, SIDEREAL_DAY_S } from "../src/core/flyoff-constants";
import { EARTH, EARTH_MEASURED_G, EARTH_MEAN_RADIUS_M, STANDARD_GRAVITY, averageAcceleration, discOutwardPush, EARTH_OMEGA, kmhToMs } from "../src/core/flyoff";
import { US76 } from "../src/core/flyoff-atmosphere";
import { escapeSpeedMs } from "../src/core/flyoff-atmosphere";
import { CLAIMS, SOURCE_ENTRIES, SOURCES } from "../src/core/sources";

const claim = (id: string) => FLYOFF_CLAIMS.find((c) => c.id === id)!;

describe("the Demo 9 register", () => {
  it("every claim has a locator, the flyoff demo, sources from this file or the main register, a quote under 25 words where it has one, and a Methods entry", () => {
    const ids = new Set([...FLYOFF_SOURCES.map((s) => s.id), ...SOURCES.map((s) => s.id)]);
    expect(new Set(FLYOFF_CLAIMS.map((c) => c.id)).size).toBe(FLYOFF_CLAIMS.length);
    for (const c of FLYOFF_CLAIMS) {
      expect(c.demos).toEqual(["flyoff"]);
      expect(c.locator, c.id).toBeTruthy();
      for (const s of c.sourceIds) expect(ids.has(s), `${c.id} ${s}`).toBe(true);
      if (c.quote) expect(c.quote.split(/\s+/).length, c.id).toBeLessThan(25);
      expect(SOURCE_ENTRIES[foEntryId(c.id)], c.id).toBeDefined();
      expect(CLAIMS.some((x) => x.id === c.id), c.id).toBe(true);
    }
    expect(FLYOFF_CLAIMS.every((c) => c.id.startsWith("flyoff."))).toBe(true);
  });
  it("the claims without a quote are the Standard Atmosphere's tables, said to be read by hand (the scan has no text layer)", () => {
    expect(FLYOFF_CLAIMS.filter((c) => !c.quote).map((c) => c.id).sort()).toEqual(["flyoff.us76.composition", "flyoff.us76.constants", "flyoff.us76.layers", "flyoff.us76.rows", "flyoff.us76.sealevel"]);
    for (const c of FLYOFF_CLAIMS.filter((c) => c.sourceIds[0] === "fo-us76")) expect(c.scriptCheck, c.id).toBe(false);
  });
  it("uses no judging or mocking words anywhere in the texts and notes", () => {
    const all = JSON.stringify([FLYOFF_CLAIMS.map((c) => c.text), FLYOFF_SOURCES.map((s) => [s.title, s.note])]);
    expect(all).not.toMatch(/\b(impossible|fake|hoax|debunk\w*|conspirac\w*|absurd|ridiculous|myth|wrong|proves?|discredited)\b/i);
  });
  it("the Boltzmann and Avogadro constants, the gravity numbers and the escape speed in code are the figures the claims state", () => {
    expect(claim("flyoff.k").value).toBe(BOLTZMANN_J_PER_K);
    expect(claim("flyoff.na").value).toBe(AVOGADRO_PER_MOL);
    expect(claim("flyoff.gm").value).toBe(EARTH.gm);
    expect(claim("flyoff.g.equator").value).toBe(EARTH_MEASURED_G.equator);
    expect(claim("flyoff.g.equator").text).toContain("9.832");
    expect(claim("flyoff.g.equator").text).toContain("9.820");
    expect(claim("flyoff.escape").value).toBe(escapeSpeedMs(EARTH.gm, EARTH_MEAN_RADIUS_M) > 0 ? 11186 : 0);
    expect(Math.round(escapeSpeedMs(EARTH.gm, EARTH_MEAN_RADIUS_M))).toBe(claim("flyoff.escape").value);
    expect(US76.seaLevelPressurePa).toBe(claim("flyoff.us76.constants").value);
    expect(claim("flyoff.us76.constants").text).toContain("9.80665");
    expect(claim("flyoff.us76.constants").text).toContain("288.15");
    expect(STANDARD_GRAVITY).toBe(US76.standardGravity);
    expect(SIDEREAL_DAY_S).toBe(CLAIMS.find((c) => c.id === "globe.sidereal")!.value);
    expect(EARTH.radiusM / 1000).toBe(CLAIMS.find((c) => c.id === "globe.earth.a")!.value);
    expect(Math.abs(EARTH_MEAN_RADIUS_M / 1000 - 6371.0)).toBeLessThan(1e-9); // NASA's volumetric mean radius, the figure its escape speed uses
  });
  it("the car's 0 to 100 km/h in 9.3 s is 2.99 m/s^2, as the claim says", () => {
    expect(claim("flyoff.car").value).toBe(9.3);
    expect(averageAcceleration(kmhToMs(100), claim("flyoff.car").value!)).toBeCloseTo(2.99, 2);
    expect(claim("flyoff.car").text).toContain("2.99");
  });
  it("the Standard's claims state the numbers the module holds (layer gradients, rows at 86, 90, 95 and 100 km)", () => {
    const layers = claim("flyoff.us76.layers").text;
    for (const n of ["-6.5", "+1.0", "+2.8", "-2.8", "-2.0", "84.852", "288.15"]) expect(layers, n).toContain(n);
    const rows = claim("flyoff.us76.rows").text;
    for (const n of ["0.37338", "0.18359", "0.075966", "0.032011", "5.604e-7"]) expect(rows, n).toContain(n);
  });
  it("the spinning disc's outward push at the rim of the unscaled disc is Demo 8's 0.106 m/s^2", () => {
    expect(discOutwardPush(EARTH_OMEGA, Math.PI * 6371008.8)).toBeCloseTo(0.1064, 3);
    expect(discOutwardPush(EARTH_OMEGA, 0)).toBe(0);
    expect(discOutwardPush(EARTH_OMEGA, 2e7) / discOutwardPush(EARTH_OMEGA, 1e7)).toBeCloseTo(2, 12);
  });
});

describe("what the flat sources state (the flat cells)", () => {
  it("every topic has a cell on every map; a stated cell names claims that exist and are on the flat side; a doesn't-say cell gives its reason", () => {
    for (const m of FLAT_MODEL_IDS) for (const t of FLYOFF_TOPICS) {
      const c = flyoffFlatCell(m, t);
      if (c.status === "stated") {
        expect(c.claims.length, `${m} ${t}`).toBeGreaterThan(0);
        for (const id of c.claims) { const k = FLYOFF_CLAIMS.find((x) => x.id === id); expect(k, `${m} ${t} ${id}`).toBeDefined(); expect(k!.side).toBe("flat"); }
      } else expect(c.why.length, `${m} ${t}`).toBeGreaterThan(20);
    }
    expect(Object.keys(FLYOFF_FLAT_SUPPORT)).toEqual(["monopole", "plane", "bipolar", "periodic"]);
  });
  it("monopole and plane state five of the six topics (the air moving with the Earth is not stated); bi-polar and Pac-Man state none", () => {
    for (const m of ["monopole", "plane"] as const) expect(FLYOFF_TOPICS.filter((t) => flyoffFlatCell(m, t).status === "stated")).toEqual(["falls", "spin", "weight", "air-stays", "air-thins"]);
    for (const m of ["bipolar", "periodic"] as const) expect(FLYOFF_TOPICS.filter((t) => flyoffFlatCell(m, t).status === "stated")).toEqual([]);
    expect(flyoffFlatCell("monopole", "air-moves").status).toBe("doesnt-say");
  });
  it("the plane's air is the infinite-earth sentence, the monopole's are the three containment ideas; the plane adds the Davis model to the account of falling", () => {
    expect(flyoffFlatCell("plane", "air-stays")).toMatchObject({ status: "stated", claims: ["flyoff.flat.infinite"] });
    expect(flyoffFlatCell("monopole", "air-stays")).toMatchObject({ claims: ["flyoff.flat.contain", "flyoff.flat.contain.def", "flyoff.flat.contain.lip"] });
    const claimsOf = (m: "plane" | "monopole"): readonly string[] => { const c = flyoffFlatCell(m, "falls"); return c.status === "stated" ? c.claims : []; };
    expect(claimsOf("plane")).toContain("flyoff.flat.davis");
    expect(claimsOf("monopole")).not.toContain("flyoff.flat.davis");
  });
  it("a source file scan: this file names no claim the register lacks", () => {
    const src = readFileSync(new URL("../src/core/flyoff-flat.ts", import.meta.url), "utf8");
    const ids = [...src.matchAll(/"(flyoff\.flat\.[a-z.]+)"/g)].map((m) => m[1]!);
    expect(ids.length).toBeGreaterThan(8);
    for (const id of ids) expect(FLYOFF_CLAIMS.some((c) => c.id === id), id).toBe(true);
  });
});
