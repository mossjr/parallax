import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { routeMeasures } from "../src/core/flight-traced";
import { measureTable, measureView, pctText, viewedModel } from "../src/demos/flights/measure";
import { airportsFromFile, type AirportFile } from "../src/core/airports";

const airports = airportsFromFile(JSON.parse(readFileSync("public/data/airports.json", "utf8")) as AirportFile);
const place = (iata: string): { lat: number; lon: number } => {
  const a = airports.find((x) => x.iata === iata);
  if (!a) throw new Error(iata);
  return { lat: a.lat, lon: a.lon };
};
const m = routeMeasures(place("SYD"), place("SCL"), 0);

describe("each path measured on each model (round 3)", () => {
  it("the Globe view says: Globe route (shortest on the globe), and the Flat route traced on the globe with its extra per cent", () => {
    const v = measureView(m, "globe");
    expect(v.own).toMatchObject({ path: "globe", label: "Globe route", km: m.globeOnGlobeKm, note: "shortest on the globe" });
    expect(v.traced).toMatchObject({ path: "flat", label: "Flat route, traced on the globe", km: m.flatOnGlobeKm });
    expect(v.traced.note).toBe(pctText(m.flatOnGlobeExtraPct));
    expect(v.traced.km).toBeGreaterThanOrEqual(v.own.km);
  });
  it("the Flat view says: Flat route (shortest on the disc), and the Globe route traced on the disc", () => {
    const v = measureView(m, "flat");
    expect(v.own).toMatchObject({ path: "flat", label: "Flat route", km: m.flatOnDiscKm, note: "shortest on the disc" });
    expect(v.traced).toMatchObject({ path: "globe", label: "Globe route, traced on the disc", km: m.globeOnDiscKm });
    expect(v.traced.km).toBeGreaterThanOrEqual(v.own.km);
  });
  it("the 2 x 2 has all four numbers, whichever model is looked at", () => {
    const t = measureTable(m);
    expect(t.rows.map((r) => r.label)).toEqual(["Globe route", "Flat route"]);
    expect(t.rows[0]!.onGlobe).toEqual({ km: m.globeOnGlobeKm, kind: "own" });
    expect(t.rows[0]!.onDisc).toEqual({ km: m.globeOnDiscKm, kind: "traced" });
    expect(t.rows[1]!.onGlobe).toEqual({ km: m.flatOnGlobeKm, kind: "traced" });
    expect(t.rows[1]!.onDisc).toEqual({ km: m.flatOnDiscKm, kind: "own" });
  });
  it("SYD to SCL at the equator ring: 11,340 / 16,347 km, traced 23,587 and 25,107 km (Karan's checked values)", () => {
    expect(Math.round(m.globeOnGlobeKm)).toBe(11340);
    expect(Math.round(m.flatOnDiscKm)).toBe(16347);
    expect(Math.abs(m.flatOnGlobeKm - 23587)).toBeLessThan(60);
    expect(Math.abs(m.globeOnDiscKm - 25107)).toBeLessThan(60);
  });
  it("follows the morph: the globe up to half way, the disc after", () => {
    expect(viewedModel(0)).toBe("globe");
    expect(viewedModel(0.49)).toBe("globe");
    expect(viewedModel(0.5)).toBe("flat");
    expect(viewedModel(1)).toBe("flat");
  });
  it("formats the extra per cent with a sign, and nothing for a zero-length route", () => {
    expect(pctText(108.04)).toBe("+108.0%");
    expect(pctText(-5.25)).toBe("\u22125.3%");
    expect(pctText(null)).toBe("");
  });
});

describe("the wiring (source checks)", () => {
  const index = readFileSync("src/demos/flights/index.ts", "utf8");
  const scene = readFileSync("src/demos/flights/scene.ts", "utf8");
  const ui = readFileSync("src/demos/flights/ui.ts", "utf8");
  it("only the chosen route is picked: the pick reads the scene's own route, not the faint list", () => {
    const pick = scene.slice(scene.indexOf("  pick(px"), scene.indexOf("  setRingVisible"));
    expect(pick).toMatch(/this\.route\.globePath, this\.route\.flatPath/);
    expect(pick).not.toMatch(/this\.bg/);
  });
  it("a click on the picture no longer chooses another route; changing route hands the hover to the new one", () => {
    expect(index).not.toMatch(/a click on a route chooses it/);
    expect(index).toMatch(/scene\.setRoute\(a, b, \{ globePath: mf\?\.globe\?\.points \?\? fr\.globePath, flatPath: mf \? \(mf\.flat\?\.points \?\? \[a, b\]\) : fr\.flatPath/);
  });
  it("the distance card repaints when the picture crosses half way to the other model", () => {
    expect(index).toMatch(/viewedModel\(stage\.morph\) !== measureShown/);
  });
  it("the all-routes table has the traced columns behind a toggle, and every string goes in through textContent", () => {
    expect(ui).toMatch(/Flat route on the globe/);
    expect(ui).toMatch(/Globe route on the disc/);
    expect(ui).not.toMatch(/innerHTML/);
  });
});
