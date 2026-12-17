import { describe, expect, it } from "vitest";
import { createStore } from "../src/app/store";
import { DEFAULT_SETTINGS, parseSettings } from "../src/app/settings";
import { flatParametersSection } from "../src/app/shared";
import type { SharedState } from "../src/contracts/app";
import * as core from "../src/core";

describe("settings: label switches and map style", () => {
  it("default to labels on and line art", () => {
    const s = parseSettings(null);
    expect(s.mapStyle).toBe("lines");
    expect(s.labels).toEqual({ moon: true, cities: true, place: true, terminator: true, sun: true, polaris: true, sigma: true, cross: true });
    expect(s).toEqual(DEFAULT_SETTINGS);
  });
  it("read back what was saved", () => {
    const s = parseSettings(JSON.stringify({ mapStyle: "satellite", labels: { sun: false, polaris: true, sigma: false, cross: true } }));
    expect(s.mapStyle).toBe("satellite");
    expect(s.labels).toEqual({ moon: true, cities: true, place: true, terminator: true, sun: false, polaris: true, sigma: false, cross: true });
  });
  it("ignore junk field by field", () => {
    const s = parseSettings(JSON.stringify({ mapStyle: "hologram", labels: { sun: "yes", polaris: 0, extra: true } }));
    expect(s.mapStyle).toBe("lines");
    expect(s.labels).toEqual({ moon: true, cities: true, place: true, terminator: true, sun: true, polaris: true, sigma: true, cross: true });
    expect(parseSettings(JSON.stringify({ labels: "all" })).labels.sun).toBe(true);
  });
});

describe("each demo shows only the flat-model parameters that matter to it", () => {
  const mk = () => createStore({ flat: { ...core.DEFAULT_FLAT_PARAMS } } as unknown as SharedState);
  const ids = (keys: Parameters<typeof flatParametersSection>[2]) => flatParametersSection(mk(), core, keys).controls.map((c) => c.id);

  it("star trails: the star dome only, no sun parameters", () => {
    const got = ids(["starApexHeightKm", "starSurface"]);
    expect(got).toContain("p-star-h");
    expect(got).toContain("p-dome");
    expect(got).not.toContain("p-sun-h");
    expect(got).not.toContain("p-sun-d");
    expect(got).not.toContain("p-light-r");
  });
  it("sunrise and sunset: sun height, diameter and light radius, no star parameters", () => {
    const got = ids(["sunHeightKm", "sunDiameterKm", "lightRadiusKm"]);
    expect(got).toEqual(expect.arrayContaining(["p-sun-h", "p-sun-d", "p-light-r"]));
    expect(got).not.toContain("p-star-h");
    expect(got).not.toContain("p-dome");
  });
  it("reset puts back only the parameters on show", () => {
    const store = mk();
    store.set({ flat: { ...store.get().flat, sunHeightKm: 9000, starApexHeightKm: 7000 } });
    const sec = flatParametersSection(store, core, ["sunHeightKm"]);
    const reset = sec.controls.find((c) => c.id === "p-reset");
    expect(reset?.type).toBe("button");
    if (reset?.type === "button") reset.onClick();
    expect(store.get().flat.sunHeightKm).toBe(core.DEFAULT_FLAT_PARAMS.sunHeightKm);
    expect(store.get().flat.starApexHeightKm).toBe(7000);
  });
});

describe("the flat sun's apparent size (2 * atan(d / 2r))", () => {
  it("is 0.611 degrees straight overhead at the defaults and smaller farther away", () => {
    const p = core.DEFAULT_FLAT_PARAMS;
    const overhead = 2 * Math.atan(p.sunDiameterKm / 2 / p.sunHeightKm) * (180 / Math.PI);
    expect(overhead).toBeCloseTo(0.611, 3);
    const far = 2 * Math.atan(p.sunDiameterKm / 2 / Math.hypot(p.sunHeightKm, 12000)) * (180 / Math.PI);
    expect(far).toBeLessThan(overhead / 2);
  });
  it("the core reports a range over a lit day, and the observed value is the NASA mean", () => {
    const hb = { lat: -25.2882, lon: 152.8531 };
    const day0 = Date.UTC(2026, 11, 16, 14, 0);
    const r = core.flatSunSizeRange(hb, day0, core.DEFAULT_FLAT_PARAMS);
    expect(r).not.toBeNull();
    expect(r!.maxDeg).toBeGreaterThan(r!.minDeg);
    expect(core.OBSERVED_SUN_DIAMETER.meanDeg).toBeCloseTo(0.533, 3);
  });
});
