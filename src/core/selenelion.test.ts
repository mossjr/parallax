import { describe, expect, it } from "vitest";
import { LUNAR_ECLIPSES, contactMs, eclipseById } from "./eclipses";
import { refractionDeg } from "./astro";
import { shadowAt } from "./eclipse";
import { selenelionAt } from "./selenelion";
import { SELENELION_PRESETS, selenelionFor } from "./selenelion-presets";

describe("selenelionAt: every number behind the explanation", () => {
  const p = selenelionFor("2025-09-07", "margin")!;
  const n = selenelionAt({ lat: p.lat, lon: p.lon }, Date.parse(p.utc));
  it("the Cape preset for 2025-09-07 is near 37 S 18 E at U1, as Vikram's independent scan found (38 S 18 E, +0.74 deg)", () => {
    expect(p.lat).toBeGreaterThan(-39);
    expect(p.lat).toBeLessThan(-36);
    expect(p.lon).toBeGreaterThan(17);
    expect(p.lon).toBeLessThan(20);
    expect(Math.abs(Date.parse(p.utc) - contactMs(eclipseById("2025-09-07")!, "U1")!)).toBeLessThan(120_000);
    expect(n.marginDeg).toBeGreaterThan(0.7);
    expect(n.marginDeg).toBeLessThan(0.8);
  });
  it("apparent limb = geometric centre + refraction + semi-diameter, for both bodies", () => {
    for (const b of [n.sun, n.moon]) {
      expect(b.apparentLimbAltDeg).toBeCloseTo(b.trueCentreAltDeg + refractionDeg(b.trueCentreAltDeg) + b.semiDiameterArcmin / 60, 9);
      expect(b.trueLimbAltDeg).toBeCloseTo(b.trueCentreAltDeg + b.semiDiameterArcmin / 60, 9);
      expect(b.refractionArcmin).toBeCloseTo(refractionDeg(b.trueCentreAltDeg) * 60, 9);
    }
  });
  it("both bodies are low (within about a degree and a half of the horizon), with the semi-diameters the sky has (16' Sun, 15 to 17' Moon) and a refraction of about half a degree", () => {
    for (const b of [n.sun, n.moon]) {
      expect(Math.abs(b.trueCentreAltDeg)).toBeLessThan(1.5);
      expect(b.refractionArcmin).toBeGreaterThan(20);
      expect(b.refractionArcmin).toBeLessThan(40);
    }
    expect(n.sun.semiDiameterArcmin).toBeGreaterThan(15.5);
    expect(n.sun.semiDiameterArcmin).toBeLessThan(16.5);
    expect(n.moon.semiDiameterArcmin).toBeGreaterThan(14.5);
    expect(n.moon.semiDiameterArcmin).toBeLessThan(17);
  });
  it("the Moon's parallax at the horizon is about 57 arc-minutes (geocentric altitude above topocentric)", () => {
    expect(n.moonParallaxArcmin).toBeGreaterThan(50);
    expect(n.moonParallaxArcmin).toBeLessThan(62);
  });
  it("margin is the smaller apparent limb altitude and the verdict follows it", () => {
    expect(n.marginDeg).toBeCloseTo(Math.min(n.sun.apparentLimbAltDeg, n.moon.apparentLimbAltDeg), 12);
    expect(n.bothUp).toBe(n.marginDeg >= 0);
    expect(n.selenelion).toBe(n.bothUp && n.inUmbra);
  });
  it("refraction lifts each limb by about half a degree at the horizon (a limb's apparent minus geometric altitude)", () => {
    for (const b of [n.sun, n.moon]) {
      expect(b.apparentLimbAltDeg - b.trueLimbAltDeg).toBeGreaterThan(0.35);
      expect(b.apparentLimbAltDeg - b.trueLimbAltDeg).toBeLessThan(0.65);
    }
  });
  it("a place in full daylight is not one: the Sun is up and the Moon is far below", () => {
    const d = selenelionAt({ lat: 0, lon: 0 }, Date.parse("2025-09-07T12:00:00Z"));
    expect(d.sun.apparentLimbAltDeg).toBeGreaterThan(30);
    expect(d.bothUp).toBe(false);
    expect(d.selenelion).toBe(false);
  });
});

describe("the stored presets are what the code says they are", () => {
  it("there are two per eclipse, for every eclipse in the catalogue, each inside the umbral phase", () => {
    expect(SELENELION_PRESETS).toHaveLength(LUNAR_ECLIPSES.length * 2);
    for (const e of LUNAR_ECLIPSES) {
      for (const kind of ["margin", "deepest"] as const) {
        const p = selenelionFor(e.id, kind);
        expect(p, `${e.id} ${kind}`).toBeDefined();
        const t = Date.parse(p!.utc);
        expect(t).toBeGreaterThanOrEqual(contactMs(e, "U1")! - 1000);
        expect(t).toBeLessThanOrEqual(contactMs(e, "U4")! + 1000);
      }
    }
  });
  for (const p of SELENELION_PRESETS) {
    it(`${p.eclipseId} ${p.kind}: recomputed, both upper limbs are up during the umbral phase, margin as stored`, () => {
      const t = Date.parse(p.utc);
      const n = selenelionAt({ lat: p.lat, lon: p.lon }, t);
      expect(n.selenelion).toBe(true);
      expect(Math.abs(n.marginDeg - p.marginDeg)).toBeLessThan(0.0006);
      expect(Math.abs(shadowAt(t).umbralMagnitude - p.umbralMagnitude)).toBeLessThan(0.0006);
      expect(p.lat).toBeGreaterThanOrEqual(-90);
      expect(p.lat).toBeLessThanOrEqual(90);
      if (p.kind === "deepest") {
        expect(n.marginDeg).toBeGreaterThanOrEqual(0.05 - 1e-9);
        // here it is refraction that makes it a selenelion: with the geometric (unrefracted) limbs, at least one is below the horizon
        expect(Math.min(n.sun.trueLimbAltDeg, n.moon.trueLimbAltDeg)).toBeLessThan(0);
      }
    });
  }
  it("the margin preset's margin is at least the deepest preset's, and the deepest is at least as deep", () => {
    for (const e of LUNAR_ECLIPSES) {
      const m = selenelionFor(e.id, "margin")!;
      const d = selenelionFor(e.id, "deepest")!;
      expect(m.marginDeg).toBeGreaterThanOrEqual(d.marginDeg);
      expect(d.umbralMagnitude).toBeGreaterThanOrEqual(m.umbralMagnitude);
    }
  });
});
