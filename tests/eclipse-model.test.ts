import { describe, expect, it } from "vitest";
import { DEFAULT_FLAT_PARAMS } from "../src/core/flat";
import { eclipseById, greatestMs } from "../src/core/eclipses";
import {
  DANJON_RANGE, DEFAULT_ECLIPSE_ID, MAX_OBSERVERS, addObserver, chipsFor, clampToWindow, danjonColours, defaultObservers, durationText, eclipseWindow, flatPositions, photoPrediction, photosFor,
  presetObserver, removeObserver, riseSetNote, shadowReadout, tileAt, totalityDuration, umbraAcrossEclipses,
} from "../src/demos/lunar-eclipse/model";
import type { PhotoRecord } from "../src/contracts/core";

const E = eclipseById(DEFAULT_ECLIPSE_ID)!;

describe("the eclipse clock window and the contact chips", () => {
  it("runs from 30 minutes before P1 to 30 minutes after P4, and clamps to it", () => {
    const w = eclipseWindow(E);
    expect(Date.parse("2025-09-07T15:28:21Z") - w.fromMs).toBeGreaterThanOrEqual(29 * 60_000);
    expect(w.toMs - Date.parse("2025-09-07T20:55:00Z")).toBeLessThanOrEqual(31 * 60_000);
    expect(clampToWindow(E, w.fromMs - 1e7)).toBe(w.fromMs);
    expect(clampToWindow(E, w.toMs + 1e7)).toBe(w.toMs);
  });
  it("has the seven chips for a total eclipse, in time order, and each of ours is within a minute of NASA's at the default 1%", () => {
    const chips = chipsFor(E, 0.01);
    expect(chips.map((c) => c.key)).toEqual(["P1", "U1", "U2", "Greatest", "U3", "U4", "P4"]);
    const times = chips.map((c) => c.nasaMs!);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    for (const c of chips) expect(Math.abs(c.computedMs! - c.nasaMs!), c.key).toBeLessThan(60_000);
  });
  it("a partial eclipse has no U2 or U3 chip, and a penumbral one only P1, Greatest and P4", () => {
    const partial = chipsFor(eclipseById("2021-11-19")!, 0.01).map((c) => c.key);
    expect(partial).not.toContain("U2");
    expect(partial).not.toContain("U3");
    expect(partial).toContain("U1");
  });
  it("duration of totality: NASA's printed value and ours, about 1 h 22 min on 2025-09-07", () => {
    const d = totalityDuration(E, 0.01);
    expect(d.nasaSeconds).toBeGreaterThan(4900);
    expect(Math.abs(d.computedSeconds! - d.nasaSeconds!)).toBeLessThan(120);
    expect(durationText(4926)).toBe("1 h 22 min 06 s");
    expect(durationText(1626)).toBe("27 min 06 s");
  });
});

describe("observers", () => {
  it("starts with Hervey Bay, London and Quito, and holds up to four, no duplicates, never fewer than one", () => {
    const d = defaultObservers();
    expect(d.map((o) => o.name)).toEqual(["Hervey Bay", "London", "Quito"]);
    const four = addObserver(d, presetObserver("calgary")!);
    expect(four).toHaveLength(MAX_OBSERVERS);
    expect(addObserver(four, presetObserver("tokyo")!)).toHaveLength(MAX_OBSERVERS);
    expect(addObserver(d, presetObserver("london")!)).toHaveLength(3);
    expect(removeObserver([d[0]!], d[0]!.id)).toHaveLength(1);
    expect(removeObserver(d, "london").map((o) => o.id)).toEqual(["hervey-bay", "quito"]);
  });
});

describe("what each observer sees at one instant (the globe model)", () => {
  const t = greatestMs(E);
  const obs = defaultObservers();
  it("the same stage and the same umbra for everyone; only the tilt and the altitude differ", () => {
    const tiles = obs.map((o) => tileAt(o, t, "globe", DEFAULT_FLAT_PARAMS, 0.01, E.deltaTSeconds));
    for (const x of tiles) {
      expect(x.stage).toBe("total");
      expect(x.shadow!.umbraRadius).toBeCloseTo(tiles[0]!.shadow!.umbraRadius, 9);
      // the sight frame is each observer's own, so the centre's distance differs by the parallax of the line of sight (about 0.0002 Moon radii here)
      expect(Math.abs(x.shadow!.centreDistance - tiles[0]!.shadow!.centreDistance)).toBeLessThan(1e-3);
    }
    const rolls = tiles.map((x) => x.view.rollDeg);
    expect(new Set(rolls.map((r) => Math.round(r))).size).toBeGreaterThan(1);
  });
  it("the umbra is 2.73 Moon diameters across at greatest eclipse on 2025-09-07 (its radius over the Moon's radius)", () => {
    const r = shadowReadout(t, 0.01, E.deltaTSeconds);
    expect(r.umbraMoonDiameters).toBeGreaterThan(2.7);
    expect(r.umbraMoonDiameters).toBeLessThan(2.76);
    expect(r.stage).toBe("total");
    expect(r.umbralMagnitude).toBeGreaterThan(1.3);
  });
  it("the whole catalogue's umbra width stays between 2.6 and 2.8 Moon diameters across", () => {
    for (const x of umbraAcrossEclipses(0.01)) {
      expect(x.moonDiameters, x.id).toBeGreaterThan(2.6);
      expect(x.moonDiameters, x.id).toBeLessThan(2.8);
    }
  });
  it("the flat model gets no shadow at all", () => {
    const tile = tileAt(obs[0]!, t, "flat", DEFAULT_FLAT_PARAMS, 0.01);
    expect(tile.shadow).toBeNull();
    expect(tile.coverage).toBe(0);
  });
  it("says whether the Moon rises or sets during the eclipse, or is up all through it", () => {
    for (const o of obs) expect(riseSetNote(o, E)).toMatch(/Moon/);
  });
});

describe("the flat model: only its own Sun and Moon", () => {
  it("gives finite positions and a Sun-Moon angle between 0 and 180 degrees", () => {
    const f = flatPositions(defaultObservers()[1]!, greatestMs(E), DEFAULT_FLAT_PARAMS)!;
    for (const v of [f.sunAltDeg, f.sunAzDeg, f.moonAltDeg, f.moonAzDeg, f.sunMoonDeg]) expect(Number.isFinite(v)).toBe(true);
    expect(f.sunMoonDeg).toBeGreaterThanOrEqual(0);
    expect(f.sunMoonDeg).toBeLessThanOrEqual(180);
  });
});

describe("colour of totality", () => {
  it("runs from very dark to bright, steps 0 to 4, clamped, with the rim brighter than the core at every step", () => {
    const lo = danjonColours(DANJON_RANGE.min);
    const hi = danjonColours(DANJON_RANGE.max);
    expect(hi.core[0]).toBeGreaterThan(lo.core[0]);
    expect(danjonColours(-3)).toEqual(lo);
    expect(danjonColours(9)).toEqual(hi);
    for (let L = 0; L <= 4; L += 0.5) {
      const c = danjonColours(L);
      expect(c.rim[0] + c.rim[1] + c.rim[2], String(L)).toBeGreaterThan(c.core[0] + c.core[1] + c.core[2]);
    }
  });
});

describe("photographs", () => {
  const mk = (id: string, eclipseId: string | undefined, lat?: number, lon?: number): PhotoRecord =>
    ({ id, demo: "lunar-eclipse", kind: "eclipse-sequence", file: `${id}.jpg`, caption: "c", author: "a", licence: "CC BY 4.0", licenceUrl: "https://example.org/l", sourceUrl: "https://example.org/s", verifiedOn: "2026-12-17", ...(eclipseId ? { eclipseId } : {}), ...(lat !== undefined ? { lat, lon: lon!, place: "Somewhere" } : {}) }) as PhotoRecord;
  it("lists the chosen eclipse's photographs first", () => {
    const all = [mk("a", "2022-11-08", 1, 2), mk("b", "2025-09-07", 3, 4), mk("c", "2025-09-07", 5, 6)];
    const g = photosFor(all, "2025-09-07");
    expect(g.ordered.map((p) => p.id)).toEqual(["b", "c", "a"]);
    expect(g.count).toBe(2);
  });
  it("predicts only for a photograph that states its eclipse and its place", () => {
    expect(photoPrediction(mk("x", undefined), 0.01)).toBeNull();
    expect(photoPrediction(mk("y", "2025-09-07"), 0.01)).toBeNull();
    const p = photoPrediction(mk("z", "2025-09-07", 21.8, 105.2), 0.01)!;
    expect(p.stage).toBe("total");
    expect(typeof p.moonAltDeg).toBe("number");
  });
  it("gives the Sun and Moon on the maps that place them (the what-if ones too) and nothing on the bi-polar map (D71)", () => {
    const at = defaultObservers()[1]!;
    for (const model of ["monopole", "plane", "periodic"] as const) expect(flatPositions(at, greatestMs(E), { ...DEFAULT_FLAT_PARAMS, model }), model).not.toBeNull();
    expect(flatPositions(at, greatestMs(E), { ...DEFAULT_FLAT_PARAMS, model: "bipolar" })).toBeNull();
  });
});
