import { describe, expect, it } from "vitest";
import { LUNAR_ECLIPSES, contactMs, eclipseById, greatestMs, type ContactName } from "./eclipses";
import { contacts, contactsAtEnlargements, contactsFor, ENLARGEMENT_RANGE, KM_PER_AU, MOON_RADIUS_KM, shadowAt, shadowOnMoon, umbralCoverage } from "./eclipse";
import { sunEquatorial } from "./astro";
import { computeCatalogued, shadowGeometry } from "./lunar-eclipse";
import { moonSightAxes, moonView } from "./moon";

const NAMES: ContactName[] = ["P1", "U1", "U2", "U3", "U4", "P4"];
const e2025 = eclipseById("2025-09-07")!;
const PLACES = { herveyBay: { lat: -25.29, lon: 152.84 }, london: { lat: 51.50722, lon: -0.1275 }, quito: { lat: -0.22, lon: -78.5125 }, calgary: { lat: 51.0475, lon: -114.0625 } };
const V = (a: readonly number[]): number => Math.hypot(a[0]!, a[1]!, a[2]!);

describe("K6a: contacts from the cone model agree with NASA's printed times to a minute at NASA's own 1% enlargement", () => {
  for (const e of LUNAR_ECLIPSES) {
    it(`${e.id} (${e.type}): greatest eclipse and every contact within 60 s, no contact invented`, () => {
      const c = contactsFor(e);
      expect(Math.abs(c.greatestMs - greatestMs(e)) / 1000, "greatest").toBeLessThan(60);
      for (const n of NAMES) {
        const nasa = contactMs(e, n);
        const mine = c.contactsMs[n];
        if (nasa === null) expect(mine, `${n} does not exist`).toBeUndefined();
        else {
          expect(mine, `${n} exists`).toBeDefined();
          expect(Math.abs(mine! - nasa) / 1000, n).toBeLessThan(60);
        }
      }
      expect(Math.abs(c.umbralMagnitude - e.umbralMagnitude)).toBeLessThan(0.003);
      expect(Math.abs(c.penumbralMagnitude - e.penumbralMagnitude)).toBeLessThan(0.004);
    });
  }
  it("is within 20 s of the angular form of the same rule in lunar-eclipse.ts (two separate implementations of NASA's Danjon rule)", () => {
    for (const e of LUNAR_ECLIPSES) {
      const a = contactsFor(e);
      const b = computeCatalogued(e);
      for (const n of NAMES) if (a.contactsMs[n] !== undefined) expect(Math.abs(a.contactsMs[n]! - b.contactsMs[n]!) / 1000, `${e.id} ${n}`).toBeLessThan(20);
    }
  });
  it("the enlargement moves the contacts by about a minute per percent: 2025-09-07 at 0%, 1%, 2%", () => {
    const rows = contactsAtEnlargements(e2025);
    const at = (i: number, n: ContactName): number => rows[i]!.contacts.contactsMs[n]!;
    expect(rows.map((r) => r.enlargement)).toEqual([0, 0.01, 0.02]);
    // a bigger shadow means the Moon enters it earlier and leaves later
    for (const n of ["P1", "U1", "U2"] as const) expect(at(0, n)).toBeGreaterThan(at(1, n));
    for (const n of ["U3", "U4", "P4"] as const) expect(at(0, n)).toBeLessThan(at(1, n));
    const spanMin = (at(2, "U1") - at(0, "U1")) / 60_000;
    expect(Math.abs(spanMin)).toBeGreaterThan(1);
    expect(Math.abs(spanMin)).toBeLessThan(6);
    expect(ENLARGEMENT_RANGE).toMatchObject({ min: 0, max: 0.02, default: 0.01 });
  });
  it("a partial eclipse is found to have no total phase", () => {
    expect(contactsFor(eclipseById("2026-08-28")!).contactsMs.U2).toBeUndefined();
  });
  it("starting an hour from greatest eclipse finds the same eclipse", () => {
    const c = contactsFor(e2025);
    const d = (e2025.deltaTSeconds);
    expect(shadowAt(c.greatestMs, { deltaTSeconds: d }).stage).toBe("total");
    expect(Math.abs(contacts(c.greatestMs + 3_600_000, { deltaTSeconds: d }).greatestMs - c.greatestMs)).toBeLessThan(2000);
  });
});

describe("the shadow at one instant (6.8.1)", () => {
  const at = shadowAt(greatestMs(e2025), { deltaTSeconds: e2025.deltaTSeconds });
  it("the axis is the Sun's antipode and the Moon is about 370,000 km behind the Earth", () => {
    const sun = sunEquatorial(greatestMs(e2025) + e2025.deltaTSeconds * 1000);
    const s = [Math.cos(sun.decDeg * Math.PI / 180) * Math.cos(sun.raDeg * Math.PI / 180), Math.cos(sun.decDeg * Math.PI / 180) * Math.sin(sun.raDeg * Math.PI / 180), Math.sin(sun.decDeg * Math.PI / 180)];
    expect(at.axis[0] + s[0]!).toBeCloseTo(0, 12);
    expect(at.axis[2] + s[2]!).toBeCloseTo(0, 12);
    expect(at.axialKm).toBeGreaterThan(355_000);
    expect(at.axialKm).toBeLessThan(407_000);
    expect(at.sunDistanceKm / KM_PER_AU).toBeGreaterThan(1.006); // 7 September: Earth is 1.0076 AU from the Sun, past the July aphelion (1.0167)
    expect(at.sunDistanceKm / KM_PER_AU).toBeLessThan(1.009);
  });
  it("the umbra is 2.73 Moon diameters across at 2025-09-07 (the cited 'about 2.7') and the penumbra is about twice as wide", () => {
    expect(at.umbraRadiusMoonRadii).toBeCloseTo(2.7348, 2);
    expect(at.umbraRadiusKm).toBeCloseTo(4751, -1);
    expect(at.penumbraRadiusKm / at.umbraRadiusKm).toBeGreaterThan(1.7);
    expect(at.penumbraRadiusKm / at.umbraRadiusKm).toBeLessThan(2.1);
  });
  it("the umbra is narrower where the Moon is farther: 2.62 at apogee to 2.75 at perigee, across the catalogue", () => {
    const ratios = LUNAR_ECLIPSES.map((e) => shadowAt(greatestMs(e), { deltaTSeconds: e.deltaTSeconds }).umbraRadiusMoonRadii);
    expect(Math.min(...ratios)).toBeGreaterThan(2.55);
    expect(Math.max(...ratios)).toBeLessThan(2.85);
    expect(Math.max(...ratios) - Math.min(...ratios)).toBeGreaterThan(0.05);
  });
  it("the stage runs penumbral, partial, total, partial, penumbral through the eclipse", () => {
    const g = (c: ContactName, min: number) => shadowAt(contactMs(e2025, c)! + min * 60_000, { deltaTSeconds: e2025.deltaTSeconds }).stage;
    expect(g("P1", -20)).toBe("none");
    expect(g("P1", 20)).toBe("penumbral");
    expect(g("U1", 20)).toBe("partial");
    expect(g("U2", 20)).toBe("total");
    expect(g("U3", 20)).toBe("partial");
    expect(g("U4", 20)).toBe("penumbral");
    expect(g("P4", 20)).toBe("none");
  });
  it("magnitude at greatest eclipse is NASA's to 0.003", () => {
    expect(Math.abs(at.umbralMagnitude - e2025.umbralMagnitude)).toBeLessThan(0.003);
    expect(Math.abs(at.penumbralMagnitude - e2025.penumbralMagnitude)).toBeLessThan(0.004);
  });
});

describe("K6a: the shadow on the Moon's disc for one observer", () => {
  const t = greatestMs(e2025);
  it("(independent) the centre's distance from the Moon's centre equals the Moon's offset from the axis, to 0.01 Moon radii, for every observer", () => {
    const g = shadowGeometry(t); // angle between the Moon and the anti-Sun by a dot product, from lunar-eclipse.ts
    const moonDistanceKm = g.moonDistanceKm;
    const offsetRm = (moonDistanceKm * Math.sin((g.separationDeg * Math.PI) / 180)) / MOON_RADIUS_KM;
    for (const [k, p] of Object.entries(PLACES)) {
      const s = shadowOnMoon(p, t);
      expect(Math.abs(s.centreDistance - offsetRm), k).toBeLessThan(0.01);
    }
  });
  it("the frame is moonView's own: the Sun direction projected through it equals moonView.sun", () => {
    for (const p of Object.values(PLACES)) {
      const f = moonSightAxes(p, t);
      const sun = sunEquatorial(t);
      const ra = (sun.raDeg * Math.PI) / 180;
      const dec = (sun.decDeg * Math.PI) / 180;
      const sunPos = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)].map((x) => x * sun.distanceAu * KM_PER_AU);
      const d = [sunPos[0]! - f.moonKm[0], sunPos[1]! - f.moonKm[1], sunPos[2]! - f.moonKm[2]];
      const l = V(d);
      const u = d.map((x) => x / l);
      const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
      const mv = moonView(p, t);
      expect(dot(u, f.right)).toBeCloseTo(mv.sun[0], 9);
      expect(dot(u, f.up)).toBeCloseTo(mv.sun[1], 9);
      expect(dot(u, f.toward)).toBeCloseTo(mv.sun[2], 9);
    }
  });
  it("radii in Moon radii are the core's, the stage is the same for everyone, and the centre is rotated by the observer's frame", () => {
    const at = shadowAt(t);
    const rows = Object.values(PLACES).map((p) => shadowOnMoon(p, t));
    for (const r of rows) {
      expect(r.umbraRadius).toBe(at.umbraRadiusMoonRadii);
      expect(r.penumbraRadius).toBe(at.penumbraRadiusMoonRadii);
      expect(r.stage).toBe(at.stage);
    }
    const angles = rows.map((r) => Math.atan2(r.centre.x, r.centre.y));
    expect(new Set(angles.map((a) => a.toFixed(3))).size).toBeGreaterThan(1); // different tilt in London and in Hervey Bay
  });
  it("at greatest eclipse of a total eclipse the Moon is inside the umbra; the coverage runs 0, partial, 1", () => {
    const s = shadowOnMoon(PLACES.london, t);
    expect(s.centreDistance + 1).toBeLessThan(s.umbraRadius);
    expect(umbralCoverage(s.centreDistance, s.umbraRadius)).toBe(1);
    const before = shadowOnMoon(PLACES.london, contactMs(e2025, "U1")! + 20 * 60_000);
    const cov = umbralCoverage(before.centreDistance, before.umbraRadius);
    expect(cov).toBeGreaterThan(0);
    expect(cov).toBeLessThan(0.5);
    const far = shadowOnMoon(PLACES.london, contactMs(e2025, "P1")! - 30 * 60_000);
    expect(umbralCoverage(far.centreDistance, far.umbraRadius)).toBe(0);
  });
  it("umbralCoverage matches closed forms: tangent, concentric, and the half-covered case", () => {
    expect(umbralCoverage(3, 2)).toBe(0);
    expect(umbralCoverage(0, 2.7)).toBe(1);
    expect(umbralCoverage(0, 0.5)).toBeCloseTo(0.25, 12); // a smaller circle wholly inside: area ratio r squared
    // two unit circles with centres 1 apart overlap by (2 pi / 3 - sqrt(3) / 2) of a unit disc area pi
    expect(umbralCoverage(1, 1)).toBeCloseTo((2 * Math.PI / 3 - Math.sqrt(3) / 2) / Math.PI, 12);
  });
  it("a partly covered Moon's shadow edge is an arc of a circle about 2.7 Moon diameters across", () => {
    const s = shadowOnMoon(PLACES.london, contactMs(e2025, "U1")! + 20 * 60_000);
    expect(s.umbraRadius).toBeCloseTo(2.73, 1);
  });
});
