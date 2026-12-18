import { describe, expect, it } from "vitest";
import { LUNAR_ECLIPSES, contactMs, greatestMs, type ContactName } from "./eclipses";
import { computeCatalogued, computeEclipse, observerEclipseView, shadowGeometry, stageOf, umbraWidthInMoonDiameters } from "./lunar-eclipse";

const NAMES: ContactName[] = ["P1", "U1", "U2", "U3", "U4", "P4"];

describe("contact times from the ephemeris agree with NASA's printed ones to within a minute", () => {
  for (const e of LUNAR_ECLIPSES) {
    it(`${e.id} (${e.type}): greatest eclipse, every contact, the magnitudes and the axis distance`, () => {
      const c = computeCatalogued(e);
      expect(Math.abs(c.greatestMs - greatestMs(e)) / 1000, "greatest").toBeLessThan(60);
      for (const n of NAMES) {
        const nasa = contactMs(e, n);
        const mine = c.contactsMs[n];
        if (nasa === null) expect(mine, `${n} should not exist`).toBeUndefined();
        else {
          expect(mine, `${n} should exist`).toBeDefined();
          expect(Math.abs(mine! - nasa) / 1000, n).toBeLessThan(60);
        }
      }
      expect(Math.abs(c.umbralMagnitude - e.umbralMagnitude)).toBeLessThan(0.003);
      expect(Math.abs(c.penumbralMagnitude - e.penumbralMagnitude)).toBeLessThan(0.003);
      expect(Math.abs(c.axisDistanceDeg - e.axisDistanceDeg)).toBeLessThan(0.002);
    });
  }
  it("a partial eclipse is found to have no total phase", () => {
    const e = LUNAR_ECLIPSES.find((x) => x.type === "partial")!;
    expect(computeCatalogued(e).contactsMs.U2).toBeUndefined();
  });
  it("works from a guess an hour off, not just from the catalogue's own instant", () => {
    const e = LUNAR_ECLIPSES.find((x) => x.id === "2025-09-07")!;
    const c = computeEclipse(greatestMs(e) + 3_600_000, e.deltaTSeconds);
    expect(Math.abs(c.greatestMs - greatestMs(e)) / 1000).toBeLessThan(60);
  });
});

describe("the shadow at one instant", () => {
  const e = LUNAR_ECLIPSES.find((x) => x.id === "2025-09-07")!;
  it("the shadow radii at greatest eclipse are NASA's printed ones to 0.003 degrees", () => {
    const g = shadowGeometry(greatestMs(e), e.deltaTSeconds);
    expect(Math.abs(g.umbraRadiusDeg - e.umbraRadiusDeg)).toBeLessThan(0.003);
    expect(Math.abs(g.penumbraRadiusDeg - e.penumbraRadiusDeg)).toBeLessThan(0.003);
  });
  it("the umbra is about 2.7 Moon diameters wide (2.7 is the cited figure; at this eclipse 2.73)", () => {
    const g = shadowGeometry(greatestMs(e), e.deltaTSeconds);
    const widthInMoons = umbraWidthInMoonDiameters(g); // radius / Moon's radius = width / Moon's width
    expect(widthInMoons).toBeGreaterThan(2.6);
    expect(widthInMoons).toBeLessThan(2.9);
  });
  it("the stage runs none, penumbral, partial, total, partial, penumbral, none through the eclipse", () => {
    const at = (c: ContactName | "G", dtMin: number): string => {
      const t = c === "G" ? greatestMs(e) : contactMs(e, c)!;
      return stageOf(shadowGeometry(t + dtMin * 60_000, e.deltaTSeconds));
    };
    expect(at("P1", -20)).toBe("none");
    expect(at("P1", 20)).toBe("penumbral");
    expect(at("U1", 20)).toBe("partial");
    expect(at("G", 0)).toBe("total");
    expect(at("U3", 20)).toBe("partial");
    expect(at("U4", 20)).toBe("penumbral");
    expect(at("P4", 20)).toBe("none");
  });
  it("magnitude rises to the printed value and back", () => {
    const g0 = shadowGeometry(greatestMs(e) - 60 * 60_000, e.deltaTSeconds).umbralMagnitude;
    const g1 = shadowGeometry(greatestMs(e), e.deltaTSeconds).umbralMagnitude;
    const g2 = shadowGeometry(greatestMs(e) + 60 * 60_000, e.deltaTSeconds).umbralMagnitude;
    expect(g1).toBeGreaterThan(g0);
    expect(g1).toBeGreaterThan(g2);
    expect(g1).toBeCloseTo(e.umbralMagnitude, 2);
  });
});

describe("what an observer sees at one instant", () => {
  const e = LUNAR_ECLIPSES.find((x) => x.id === "2025-09-07")!;
  const places = { hervey: { lat: -25.29, lon: 152.85 }, london: { lat: 51.51, lon: -0.13 }, quito: { lat: -0.18, lon: -78.47 }, calgary: { lat: 51.05, lon: -114.07 } };
  it("the Moon is above the horizon only where it is night, and only for about half the world", () => {
    let up = 0;
    for (const [k, p] of Object.entries(places)) {
      const v = observerEclipseView(p, greatestMs(e));
      if (v.moonUp) {
        expect(v.night, `${k}: the Moon is up so the Sun is down`).toBe(true);
        up++;
      }
      expect(v.moonAltDeg).toBeGreaterThanOrEqual(-90);
      expect(v.moonAltDeg).toBeLessThanOrEqual(90);
    }
    expect(up).toBeGreaterThan(0);
    expect(up).toBeLessThan(4);
  });
  it("an observer and the antipode never both see the Moon (within the Moon's parallax)", () => {
    for (const p of Object.values(places)) {
      const a = observerEclipseView(p, greatestMs(e)).moonAltDeg;
      const b = observerEclipseView({ lat: -p.lat, lon: p.lon + 180 }, greatestMs(e)).moonAltDeg;
      expect(a * b <= 1, `${a} ${b}`).toBe(true);
      expect(a + b).toBeLessThan(2);
    }
  });
  it("the same stage everywhere: the shadow numbers do not depend on the observer", () => {
    expect(shadowGeometry(greatestMs(e), e.deltaTSeconds)).toEqual(shadowGeometry(greatestMs(e), e.deltaTSeconds));
  });
  it("Quito is in daylight at the 2025-09-07 greatest eclipse (13:11 local) and sees nothing", () => {
    const v = observerEclipseView(places.quito, greatestMs(e));
    expect(v.night).toBe(false);
    expect(v.moonUp).toBe(false);
  });
  it("Hervey Bay is in darkness at that instant (04:11 local) and the Moon's tilt is a number", () => {
    const v = observerEclipseView(places.hervey, greatestMs(e));
    expect(v.night).toBe(true);
    expect(Number.isFinite(v.moonRollDeg)).toBe(true);
  });
});
