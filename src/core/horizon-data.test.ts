import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HORIZON_OBJECTS, objectById, objectClaim } from "./horizon-objects";
import { HORIZON_CLAIMS, HORIZON_SOURCES } from "./horizon-sources";
import { K_PRESETS, DEFAULT_K_PRESET, horizonView } from "./horizon";
import { CLAIMS, SOURCES, claimsForDemo, sourceById } from "./sources";
import { EXTENDED_LENS_MARKS, TELE_MARKS, TELE_MIN_DEG, clampHFovExtended, hFovToTeleSlider, teleSliderToHFov, vFovFromHFovExtended } from "./lens-tele";
import { LENS_MARKS, hFovFromFocalMm } from "./lens";

const FT = 0.3048;

describe("Demo 5 objects", () => {
  it("every object has a claim with a value that equals its height, a source, a short quote and a date", () => {
    for (const o of HORIZON_OBJECTS) {
      const c = objectClaim(o);
      expect(c, o.id).toBeDefined();
      expect(c!.value, o.id).toBeCloseTo(o.heightM, 6);
      expect(c!.unit).toBe("m");
      expect(c!.quote!.split(/\s+/).length, `${o.id} quote length`).toBeLessThan(25);
      for (const sid of c!.sourceIds) {
        const s = sourceById(sid);
        expect(s, `${o.id} source ${sid}`).toBeDefined();
        expect(s!.url).toMatch(/^https:\/\//);
        expect(s!.retrieved).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });
  it("ids are unique, heights are positive and the list runs from small to tall", () => {
    expect(new Set(HORIZON_OBJECTS.map((o) => o.id)).size).toBe(HORIZON_OBJECTS.length);
    const h = HORIZON_OBJECTS.map((o) => o.heightM);
    expect([...h].sort((a, b) => a - b)).toEqual(h);
    expect(h[0]).toBeGreaterThan(1);
  });
  it("the figures that were converted from feet are right: lighthouse 192.2 ft, Willis 1,451 ft, CN Tower 1,815.5 ft", () => {
    expect(objectById("lighthouse")!.heightM).toBeCloseTo(192.2 * FT, 2);
    expect(objectById("willis")!.heightM).toBeCloseTo(1451 * FT, 0);
    expect(objectById("cntower")!.heightM).toBeCloseTo(1815.5 * FT, 0);
    expect(objectById("person")!.heightM).toBeCloseTo(68.9 * 0.0254, 2);
  });
  it("towers on land say they are measured from their base; the rest from the water or the feet", () => {
    expect(objectById("willis")!.measuredFrom).toBe("base");
    expect(objectById("cntower")!.measuredFrom).toBe("base");
    expect(objectById("container")!.measuredFrom).toBe("water");
    expect(objectById("person")!.measuredFrom).toBe("feet");
  });
  it("the pole has a band length that divides its height (so the stripes read cleanly)", () => {
    const p = objectById("pole")!;
    expect(p.bandM).toBe(0.5);
    expect(p.heightM / p.bandM!).toBe(6);
  });
  it("the asked-for objects are there: person, survey pole, buoy, sailboat, lighthouse, container ship, cruise ship, wind turbine, two towers (no oil platform: no cited height)", () => {
    expect(HORIZON_OBJECTS.map((o) => o.id).sort()).toEqual(["buoy", "cntower", "container", "cruise", "lighthouse", "person", "pole", "sailboat", "turbine", "willis"]);
  });
});

describe("Demo 5 sources and presets", () => {
  it("the registry contains the Demo 5 claims and sources, and claimsForDemo('horizon') returns them", () => {
    for (const c of HORIZON_CLAIMS) expect(CLAIMS).toContain(c);
    for (const s of HORIZON_SOURCES) expect(SOURCES).toContain(s);
    expect(claimsForDemo("horizon").length).toBeGreaterThanOrEqual(HORIZON_CLAIMS.length);
  });
  it("the refraction presets carry the cited values, and each points at an existing claim whose value matches", () => {
    for (const p of K_PRESETS) {
      if (!p.claimId) continue;
      const c = HORIZON_CLAIMS.find((x) => x.id === p.claimId);
      expect(c, p.id).toBeDefined();
      expect(c!.value, p.id).toBeCloseTo(p.k, 9);
    }
    expect(K_PRESETS.map((p) => p.k)).toEqual([0, 0.13, 1 / 7, 0.17, 0.25]);
    expect(K_PRESETS.find((p) => p.id === DEFAULT_K_PRESET)).toBeDefined();
  });
  it("every claim id and source id is unique across the whole registry", () => {
    expect(new Set(CLAIMS.map((c) => c.id)).size).toBe(CLAIMS.length);
    expect(new Set(SOURCES.map((s) => s.id)).size).toBe(SOURCES.length);
  });
  it("a sailboat mast 15 km away is partly hidden for a 2 m eye on the globe, and not at all on the flat plane", () => {
    const sail = horizonView({ eyeHeightM: 2, distanceKm: 15, targetHeightM: objectById("sailboat")!.heightM, k: 0 });
    expect(sail.globe.hiddenM).toBeGreaterThan(0);
    expect(sail.globe.visibleM).toBeGreaterThan(0);
    expect(sail.flat.hiddenM).toBe(0);
  });
});

describe("telephoto marks", () => {
  it("400, 1000 and 3000 mm are 5.1531, 2.0626 and 0.6875 degrees across (36 mm width)", () => {
    expect(TELE_MARKS.map((m) => m.hFovDeg)).toEqual([hFovFromFocalMm(400), hFovFromFocalMm(1000), hFovFromFocalMm(3000)]);
    expect(TELE_MARKS[0]!.hFovDeg).toBeCloseTo((2 * Math.atan(0.045) * 180) / Math.PI, 9);
    expect(TELE_MARKS[1]!.hFovDeg).toBeCloseTo((2 * Math.atan(0.018) * 180) / Math.PI, 9);
    expect(TELE_MARKS[2]!.hFovDeg).toBeCloseTo(0.6875, 4);
    expect(TELE_MIN_DEG).toBe(TELE_MARKS[2]!.hFovDeg);
  });
  it("the extended list runs narrowest to widest and keeps every contract mark untouched", () => {
    const h = EXTENDED_LENS_MARKS.map((m) => m.hFovDeg);
    expect([...h].sort((a, b) => a - b)).toEqual(h);
    expect(EXTENDED_LENS_MARKS).toHaveLength(LENS_MARKS.length + 3);
    expect(EXTENDED_LENS_MARKS.slice(3)).toEqual(LENS_MARKS);
  });
  it("clamps to 0.6875 and 180 degrees, falls back on NaN; the slider maps 0 to 3000 mm and 1 to 200 mm and back", () => {
    expect(clampHFovExtended(0.1)).toBe(TELE_MIN_DEG);
    expect(clampHFovExtended(400)).toBe(180);
    expect(clampHFovExtended(Number.NaN)).toBeCloseTo(39.6, 1);
    expect(teleSliderToHFov(0)).toBeCloseTo(TELE_MIN_DEG, 12);
    expect(teleSliderToHFov(1)).toBeCloseTo(hFovFromFocalMm(200), 12);
    for (const t of [0, 0.1, 0.5, 0.9, 1]) expect(hFovToTeleSlider(teleSliderToHFov(t))).toBeCloseTo(t, 9);
  });
  it("vertical field at 3000 mm on a 16:9 canvas is 0.387 degrees (not clamped to 10, as lens.ts would)", () => {
    expect(vFovFromHFovExtended(TELE_MIN_DEG, 16 / 9)).toBeCloseTo(0.3867, 3);
  });
  it("the superzoom mark has a cited source and the claim's value is 3000 mm", () => {
    const c = HORIZON_CLAIMS.find((x) => x.id === "horizon.lens.superzoom")!;
    expect(c.value).toBe(3000);
    expect(TELE_MARKS[2]!.focalMm).toBe(c.value);
  });
});

describe("Over the horizon photographs (public/photos/photos.json)", () => {
  const photos = (JSON.parse(readFileSync(new URL("../../public/photos/photos.json", import.meta.url), "utf8")) as { id: string; demo: string; kind: string; caption: string; horizon?: { distanceKm?: number; eyeHeightM?: number }; licence: string; sourceUrl: string }[]).filter((p) => p.demo === "over-the-horizon");
  it("there are 3 to 12, each with a horizon kind, a licence and a Commons file page", () => {
    expect(photos.length).toBeGreaterThanOrEqual(3);
    expect(photos.length).toBeLessThanOrEqual(12);
    for (const p of photos) {
      expect(["hull-down", "skyline-across-water", "sail-away-series", "object-at-distance"]).toContain(p.kind);
      expect(p.sourceUrl).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(p.licence).toMatch(/^(CC BY|CC0)/);
    }
  });
  it("a stated distance is the miles in the caption (25 and 35 miles), converted exactly; no eye height is guessed", () => {
    const d = (id: string): number | undefined => photos.find((p) => p.id === id)?.horizon?.distanceKm;
    expect(d("horizon-chicago-dune-acres")).toBeCloseTo(25 * 1.609344, 3);
    expect(d("horizon-chicago-beverly-shores")).toBeCloseTo(35 * 1.609344, 3);
    for (const p of photos) expect(p.horizon?.eyeHeightM).toBeUndefined();
  });
  it("what the globe model predicts at those distances for the Willis Tower, as the demo will show beside the photo", () => {
    const v = horizonView({ eyeHeightM: 2, distanceKm: 35 * 1.609344, targetHeightM: objectById("willis")!.heightM, k: 0.13 });
    expect(v.globe.hiddenM).toBeGreaterThan(100);
    expect(v.globe.visibleM).toBeGreaterThan(100);
  });
});
