import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_HORIZON_PARAMS, DISTANCE_RANGE_KM, EXAGGERATION_PRESETS, EYE_HEIGHT_RANGE_M, K_RANGE, curvatureDropM, degreesToPixels, effectiveRadiusKm, elevationToScreenY, exaggerationLabel,
  flatElevationDeg, flatSideProfile, flatVanishDistanceKm, globeElevationDeg, globeResolveDistanceKm, globeVanishDistanceKm, hiddenHeightM, horizonDipDeg, horizonDistanceKm, horizonSightDistanceKm,
  hiddenHeightFromSightDistanceM, horizonParams, horizonView, sailAwayDistanceKm, sailAwaySeries, sideProfile, sightLineHeightM,
} from "./horizon";

/* ------------------------------------------------------------------ Metabunk's calculator, as printed (src/core/fixtures/horizon-metabunk.json, made by scripts/make-horizon-reference.ts) */

interface Printed {
  hiddenArc?: string; dist: string; usedRadius: string; refRadius: string; refHorizon: string; refHidden: string; refDip: string; horizon: string; hidden: string; dip: string; dipA: string; targetDipA: string; hiddenA: string;
}
interface Case { distance: number; height: number; units: string; printed: Printed; hiddenArc?: string }
const fixture = JSON.parse(readFileSync(new URL("./fixtures/horizon-metabunk.json", import.meta.url), "utf8")) as { cases: Case[] };

const MILE_M = 1609.344;
const FOOT_M = 0.3048;
const unitM: Record<string, number> = { km: 1000, meters: 1, miles: MILE_M, feet: FOOT_M };

/** "3.24 miles (17107 feet)" -> { m: 5214.4, tol: half of the last printed digit in metres }; null for "None ...". */
function metres(s: string): { m: number; tol: number } | null {
  const m = /^([\d.]+)\s+(km|meters|miles|feet)\b/.exec(s.trim());
  if (!m) return null;
  const decimals = (m[1]!.split(".")[1] ?? "").length;
  const unit = unitM[m[2]!]!;
  return { m: Number(m[1]) * unit, tol: 0.5 * 10 ** -decimals * unit * 1.0001 };
}
/** The first number of "0.040 Degrees, (0.0007 Radians)": degrees and half its last digit. */
function degrees(s: string): { v: number; tol: number } {
  const m = /^([\d.]+)/.exec(s.trim())!;
  return { v: Number(m[1]), tol: 0.5 * 10 ** -(m[1]!.split(".")[1] ?? "").length * 1.0001 };
}
const number = (s: string): number => Number(/[\d.]+/.exec(s)![0]);

describe("against Metabunk's Earth Curve Calculator (Mick West): 28 printed cases, miles and kilometres, k from 0 to 0.1+", () => {
  for (const c of fixture.cases) {
    const p = c.printed;
    const km = c.units === "km/m";
    const radiusKm = km ? number(p.usedRadius) : (number(p.usedRadius) * MILE_M) / 1000;
    const refR = km ? number(p.refRadius) : (number(p.refRadius) * MILE_M) / 1000;
    const k = 1 - radiusKm / refR;
    const dKm = km ? c.distance : (c.distance * MILE_M) / 1000;
    const hM = km ? c.height : c.height * FOOT_M;
    const label = `${c.distance} ${km ? "km" : "mi"}, eye ${c.height} ${km ? "m" : "ft"}, k = ${k.toFixed(4)}`;

    it(`${label}: horizon, dip and hidden height agree with what the calculator prints`, () => {
      const geo = { eyeHeightM: hM, distanceKm: dKm, targetHeightM: 1e6, k: 0, radiusKm };
      const ref = { ...geo, k };
      // geometric (k = 0) horizon, dip, hidden
      const h0 = metres(p.horizon)!;
      // the calculator's "horizon" is the length of the tangent (sight line); ours along the water is R' atan(tangent / R'), a little shorter
      expect(Math.abs(horizonSightDistanceKm(geo) * 1000 - h0.m), "geometric horizon (sight line)").toBeLessThanOrEqual(h0.tol);
      expect(horizonDistanceKm(geo) * 1000).toBeCloseTo(radiusKm * 1000 * Math.atan(horizonSightDistanceKm(geo) / radiusKm), 6);
      const dip0 = degrees(p.dip);
      expect(Math.abs(horizonDipDeg(geo) - dip0.v), "geometric dip").toBeLessThanOrEqual(dip0.tol);
      // The calculator's printed "hidden" takes the distance along the line of sight (its default); ours is along the water. Both are checked, each against the matching figure.
      const hid0 = metres(p.hidden);
      if (hid0) expect(Math.abs(hiddenHeightFromSightDistanceM(dKm, geo) - hid0.m), "geometric hidden, line-of-sight distance").toBeLessThanOrEqual(hid0.tol);
      else expect(hiddenHeightFromSightDistanceM(dKm, geo), "horizon beyond the target").toBe(0);
      const arc0 = c.hiddenArc ? metres(c.hiddenArc) : null;
      if (arc0) expect(Math.abs(sightLineHeightM(geo) - arc0.m), "geometric hidden, arc distance (the calculator's Hidden2)").toBeLessThanOrEqual(arc0.tol);
      // refracted
      const rh = metres(p.refHorizon)!;
      expect(Math.abs(horizonSightDistanceKm(ref) * 1000 - rh.m), "refracted horizon (sight line)").toBeLessThanOrEqual(rh.tol);
      const rdip = degrees(p.refDip);
      expect(Math.abs(horizonDipDeg(ref) - rdip.v), "refracted dip").toBeLessThanOrEqual(rdip.tol);
      const rhid = metres(p.refHidden);
      if (rhid) expect(Math.abs(hiddenHeightFromSightDistanceM(dKm, ref) - rhid.m), "refracted hidden, line-of-sight distance").toBeLessThanOrEqual(rhid.tol + 2e-5 * rhid.m); // k is recovered from the printed radius, itself rounded to 10 m
      else expect(hiddenHeightFromSightDistanceM(dKm, ref), "refracted horizon beyond the target").toBe(0);
    });

    it(`${label}: the angles of the "Pure Angular Size" block (horizon dip, target foot, the hidden sliver)`, () => {
      const geo = { eyeHeightM: hM, distanceKm: dKm, targetHeightM: 1000, k: 0, radiusKm };
      const dipA = degrees(p.dipA);
      const footA = degrees(p.targetDipA);
      expect(Math.abs(horizonDipDeg(geo) - dipA.v)).toBeLessThanOrEqual(dipA.tol);
      // the printed angles have five decimals; ours agree to within 2e-6 degrees (0.007 arcsecond) besides, since the calculator uses the line-of-sight distance here
      expect(Math.abs(-globeElevationDeg(0, dKm, hM, 0, radiusKm) - footA.v), "target foot below eye level").toBeLessThanOrEqual(footA.tol + 2e-6);
      const hiddenA = degrees(p.hiddenA);
      const sliver = -globeElevationDeg(0, dKm, hM, 0, radiusKm) - horizonDipDeg(geo);
      // Metabunk prints the sliver as a positive size; when the target is in front of the horizon the foot is above the horizon line (negative here) and it prints the magnitude
      expect(Math.abs(Math.abs(sliver) - hiddenA.v)).toBeLessThanOrEqual(hiddenA.tol + 1e-5);
    });
  }
});

/* ------------------------------------------------------------------ Bislin's formulas, checked by hand (Advanced Earth Curvature Calculator, eq. 7-8 and the refraction coefficient definition) */

describe("effective radius and the standard figures", () => {
  it("R' = R / (1 - k): k = 0 gives R, 1/7 gives 7/6 R (Metabunk's and Bislin's standard), 0.13 gives 7,323 km, 0.17 gives 7,676 km", () => {
    expect(effectiveRadiusKm(0, 6371)).toBe(6371);
    expect(effectiveRadiusKm(1 / 7, 6371)).toBeCloseTo((7 / 6) * 6371, 9);
    expect(effectiveRadiusKm(1 / 7, 6371)).toBeCloseTo(7432.83, 2); // the value Metabunk prints for its default
    expect(effectiveRadiusKm(0.13, 6371)).toBeCloseTo(7322.99, 2);
    expect(effectiveRadiusKm(0.17, 6371)).toBeCloseTo(7675.9, 1);
  });
  it("k is clamped to the slider range so the radius never blows up", () => {
    expect(effectiveRadiusKm(5, 6371)).toBeCloseTo(6371 / (1 - K_RANGE.max), 6);
    expect(Number.isFinite(effectiveRadiusKm(1, 6371))).toBe(true);
  });
});

describe("hand-checked figures", () => {
  const eye17 = { eyeHeightM: 1.7, k: 0, radiusKm: 6371, targetHeightM: 100 };
  it("eye 1.7 m, no refraction: horizon 4.65 km (sqrt(2 R h)), dip 0.0419 degrees", () => {
    expect(horizonDistanceKm(eye17)).toBeCloseTo(Math.sqrt(2 * 6371 * 0.0017), 3);
    expect(horizonDistanceKm(eye17)).toBeCloseTo(4.65, 2);
    expect(horizonDipDeg(eye17)).toBeCloseTo((Math.sqrt((2 * 1.7) / 6371000) * 180) / Math.PI, 4);
  });
  it("the drop is d^2 / 2R to a few parts in 1e4 over 20 km, 7.85 m at 10 km", () => {
    expect(curvatureDropM(10, 0, 6371)).toBeCloseTo(7.85, 2);
    expect(curvatureDropM(20, 0, 6371)).toBeCloseTo((20000 * 20000) / (2 * 6371000), 2);
    expect(curvatureDropM(10, 1 / 7, 6371)).toBeCloseTo(6.73, 2); // Metabunk prints 6.73 m for 10 km with its default (7/6 R)
  });
  it("the whole target is in view when it is in front of the horizon, and nothing is hidden", () => {
    const v = horizonView({ ...eye17, distanceKm: 3 });
    expect(v.globe.hiddenM).toBe(0);
    expect(v.globe.visibleM).toBe(100);
  });
  it("hidden height at 62 km for a 2 m eye, no refraction: 254.55 m by the line-of-sight distance (Metabunk's printed figure), 254.56 m by the arc distance we use", () => {
    expect(hiddenHeightFromSightDistanceM(62, { eyeHeightM: 2, k: 0, radiusKm: 6371 })).toBeCloseTo(254.55, 1);
    expect(sightLineHeightM({ eyeHeightM: 2, distanceKm: 62, k: 0, radiusKm: 6371, targetHeightM: 1000 })).toBeCloseTo(254.56, 2);
    expect(sightLineHeightM({ eyeHeightM: 2, distanceKm: 62, k: 1 / 7, radiusKm: 6371, targetHeightM: 1000 })).toBeCloseTo(215.1, 0);
  });
  it("hiddenHeightM is the sight-line height capped at the target's height", () => {
    const p = { eyeHeightM: 2, distanceKm: 62, k: 0, radiusKm: 6371 };
    expect(hiddenHeightM({ ...p, targetHeightM: 1000 })).toBeCloseTo(254.56, 2);
    expect(hiddenHeightM({ ...p, targetHeightM: 100 })).toBe(100);
  });
  it("more refraction shows more of the target, a larger planet shows more, a higher eye shows more", () => {
    const base = { eyeHeightM: 2, distanceKm: 50, targetHeightM: 500, radiusKm: 6371 };
    expect(hiddenHeightM({ ...base, k: 0 })).toBeGreaterThan(hiddenHeightM({ ...base, k: 0.143 }));
    expect(hiddenHeightM({ ...base, k: 0.143 })).toBeGreaterThan(hiddenHeightM({ ...base, k: 0.25 }));
    expect(hiddenHeightM({ ...base, k: 0 })).toBeGreaterThan(hiddenHeightM({ ...base, k: 0, radiusKm: 12000 }));
    expect(hiddenHeightM({ ...base, k: 0 })).toBeGreaterThan(hiddenHeightM({ ...base, k: 0, eyeHeightM: 20 }));
  });
});

/* ------------------------------------------------------------------ invariants (internal consistency, independent of Metabunk) */

describe("invariants", () => {
  const cases = [
    { eyeHeightM: 2, distanceKm: 62, targetHeightM: 442.1, k: 1 / 7 },
    { eyeHeightM: 0.5, distanceKm: 8, targetHeightM: 1.75, k: 0 },
    { eyeHeightM: 1000, distanceKm: 200, targetHeightM: 260, k: 0.25 },
    { eyeHeightM: 30, distanceKm: 120, targetHeightM: 553.33, k: 0.13 },
    { eyeHeightM: 2, distanceKm: 0.1, targetHeightM: 3, k: 0 },
  ];
  it("the lowest visible point of a hidden target lies exactly on the horizon line (its elevation is minus the dip)", () => {
    for (const c of cases) {
      const v = horizonView(c);
      if (v.globe.hiddenM > 0 && !v.globe.fullyHidden) expect(v.globe.bottomElevationDeg, JSON.stringify(c)).toBeCloseTo(-v.globe.horizonDipDeg, 9);
    }
  });
  it("hidden + visible = target height; hidden never negative, never more than the target", () => {
    for (const c of cases) {
      const v = horizonView(c).globe;
      expect(v.hiddenM + v.visibleM).toBeCloseTo(c.targetHeightM, 9);
      expect(v.hiddenM).toBeGreaterThanOrEqual(0);
      expect(v.hiddenM).toBeLessThanOrEqual(c.targetHeightM);
    }
  });
  it("on the globe the top is higher in view than the bottom; angular height equals the difference", () => {
    const v = horizonView(cases[0]!).globe;
    expect(v.topElevationDeg).toBeGreaterThan(v.bottomElevationDeg!);
    expect(v.angularHeightDeg).toBeCloseTo(v.topElevationDeg - v.bottomElevationDeg!, 12);
  });
  it("zero target distance or tiny distance: the full height, no hidden, no NaN", () => {
    const v = horizonView({ eyeHeightM: 2, distanceKm: 0, targetHeightM: 10, k: 0.143 });
    for (const m of [v.globe, v.flat]) {
      expect(m.hiddenM).toBe(0);
      expect(Number.isFinite(m.angularHeightDeg)).toBe(true);
    }
  });
  it("flat: nothing hidden, horizon at eye level, elevations are plain atan", () => {
    const v = horizonView({ eyeHeightM: 2, distanceKm: 62, targetHeightM: 442.1, k: 0.25 }).flat;
    expect(v.hiddenM).toBe(0);
    expect(v.horizonDipDeg).toBe(0);
    expect(v.horizonDistanceKm).toBeNull();
    expect(v.topElevationDeg).toBeCloseTo((Math.atan2(440.1, 62000) * 180) / Math.PI, 12);
    expect(v.bottomElevationDeg).toBeCloseTo((Math.atan2(-2, 62000) * 180) / Math.PI, 12);
  });
  it("flat is unaffected by k, radius and waves (the flat model states none)", () => {
    const a = horizonView({ eyeHeightM: 5, distanceKm: 30, targetHeightM: 50, k: 0 }).flat;
    const b = horizonView({ eyeHeightM: 5, distanceKm: 30, targetHeightM: 50, k: 0.5, radiusKm: 9000, waveHeightM: 1 }).flat;
    expect(b).toEqual(a);
  });
  it("globe and flat agree at short range (under a kilometre, the difference is below a hundredth of a percent of the angle)", () => {
    const v = horizonView({ eyeHeightM: 2, distanceKm: 0.3, targetHeightM: 30, k: 0 });
    expect(v.globe.angularHeightDeg).toBeCloseTo(v.flat.angularHeightDeg, 4);
    expect(v.globe.angularHeightDeg / v.flat.angularHeightDeg).toBeCloseTo(1, 4);
  });
  it("precision at 200 km: the elevation of a point 1 mm up changes by the right (tiny) amount, not by float noise", () => {
    const a = globeElevationDeg(100, 200, 2, 0, 6371);
    const b = globeElevationDeg(100.001, 200, 2, 0, 6371);
    const expected = ((0.001 / 200000) * 180) / Math.PI; // d(elevation) = dz / distance
    expect(b - a).toBeGreaterThan(0);
    expect(Math.abs(b - a - expected) / expected).toBeLessThan(2e-3);
  });
  it("the elevation function matches an independent vector construction on the effective sphere", () => {
    for (const [z, d, h, k] of [[10, 40, 2, 0.143], [300, 150, 100, 0], [1.75, 12, 1.7, 0.25]] as const) {
      const R = (6371 / (1 - k)) * 1000;
      const phi = (d * 1000) / R;
      const eye = [0, R + h];
      const tgt = [(R + z) * Math.sin(phi), (R + z) * Math.cos(phi)];
      const expected = (Math.atan2(tgt[1]! - eye[1]!, tgt[0]! - eye[0]!) * 180) / Math.PI;
      expect(globeElevationDeg(z, d, h, k, 6371)).toBeCloseTo(expected, 7);
    }
  });
});

describe("waves", () => {
  it("raise the hidden part by half the wave height beyond the horizon and shorten the horizon; calm water changes nothing", () => {
    const base = { eyeHeightM: 3, distanceKm: 40, targetHeightM: 200, k: 1 / 7, radiusKm: 6371 };
    const calm = horizonView(base).globe;
    const rough = horizonView({ ...base, waveHeightM: 1 }).globe;
    expect(rough.hiddenM).toBeGreaterThan(calm.hiddenM);
    expect(rough.horizonDistanceKm!).toBeLessThan(calm.horizonDistanceKm!);
    expect(horizonView({ ...base, waveHeightM: 0 }).globe).toEqual(calm);
  });
  it("an eye below the raised waterline has its horizon at its feet", () => {
    // 3 m waves raise the waterline 1.5 m, above the 1 m eye, so the horizon is at its feet: the 7.85 m the water drops in 10 km, plus the 1.5 m, is hidden
    const v = horizonView({ eyeHeightM: 1, distanceKm: 10, targetHeightM: 20, k: 0, radiusKm: 6371, waveHeightM: 3 }).globe;
    expect(v.horizonDistanceKm).toBe(0);
    expect(v.hiddenM).toBeCloseTo(curvatureDropM(10, 0, 6371) + 1.5, 6);
  });
});

/* ------------------------------------------------------------------ resolving limit, vanishing, sail away */

describe("the eye's limit and the vanishing distances", () => {
  it("a 1.8 m person on the flat plane drops below one arcminute at about 6 km (1.8 m / tan(1 arcmin) = 6.19 km, less the eye-height term)", () => {
    const d = flatVanishDistanceKm({ eyeHeightM: 0.0001, targetHeightM: 1.8 });
    expect(d).toBeCloseTo(1.8 / Math.tan(Math.PI / 180 / 60) / 1000, 2);
    expect(flatVanishDistanceKm({ eyeHeightM: 2, targetHeightM: 1.8 })).toBeGreaterThan(5);
  });
  it("angular height at the flat vanishing distance is one arcminute; it is above the limit just inside and below it just outside", () => {
    const p = { eyeHeightM: 5, targetHeightM: 100 };
    const d = flatVanishDistanceKm(p);
    expect(horizonView({ ...p, distanceKm: d }).flat.angularHeightArcmin).toBeCloseTo(1, 6);
    expect(horizonView({ ...p, distanceKm: d * 0.99 }).flat.resolvable).toBe(true);
    expect(horizonView({ ...p, distanceKm: d * 1.01 }).flat.resolvable).toBe(false);
  });
  it("globe vanishing distance is the sum of the two horizon distances (eye and target top); the top sits on the horizon line there", () => {
    const p = { eyeHeightM: 2, targetHeightM: 100, k: 0, radiusKm: 6371 };
    const d = globeVanishDistanceKm(p);
    expect(d).toBeCloseTo(horizonDistanceKm(p) + horizonDistanceKm({ ...p, eyeHeightM: 100 }), 6);
    const at = horizonView({ ...p, distanceKm: d }).globe;
    expect(at.visibleM).toBeCloseTo(0, 6);
    expect(horizonView({ ...p, distanceKm: d * 0.999 }).globe.visibleM).toBeGreaterThan(0);
    expect(horizonView({ ...p, distanceKm: d * 1.001 }).globe.fullyHidden).toBe(true);
  });
  it("with refraction a target vanishes further out (7/6 R: both horizon distances grow by sqrt(7/6) = 8%, to five digits)", () => {
    const p = { eyeHeightM: 2, targetHeightM: 100, radiusKm: 6371 };
    expect(globeVanishDistanceKm({ ...p, k: 1 / 7 }) / globeVanishDistanceKm({ ...p, k: 0 })).toBeCloseTo(Math.sqrt(7 / 6), 5);
  });
  it("the globe's resolving distance is no later than its vanishing distance", () => {
    const p = { eyeHeightM: 2, targetHeightM: 60, k: 1 / 7 };
    const r = globeResolveDistanceKm(p);
    expect(r).toBeGreaterThan(0);
    expect(r).toBeLessThanOrEqual(globeVanishDistanceKm(p));
  });
  it("sail away: n + 1 points, from the start to the end, clamped to the slider; the target never reappears once fully hidden (globe)", () => {
    const s = sailAwaySeries({ eyeHeightM: 2, targetHeightM: 30, k: 0 }, 1, 80, 80);
    expect(s).toHaveLength(81);
    expect(s[0]!.distanceKm).toBe(1);
    expect(s[80]!.distanceKm).toBe(80);
    const firstHidden = s.findIndex((x) => x.globe.fullyHidden);
    expect(firstHidden).toBeGreaterThan(0);
    expect(s.slice(firstHidden).every((x) => x.globe.fullyHidden)).toBe(true);
    expect(s.every((x) => !x.flat.fullyHidden)).toBe(true);
    expect(sailAwayDistanceKm(10, 20, 100)).toBe(DISTANCE_RANGE_KM.max);
    expect(sailAwayDistanceKm(10, 20, 0.5)).toBe(20);
  });
});

/* ------------------------------------------------------------------ side profile */

describe("side profile", () => {
  const p = { eyeHeightM: 2, distanceKm: 62, targetHeightM: 442.1, k: 0, radiusKm: 6371 };
  it("the hidden segment runs from the foot to where the sight line crosses the target, at any exaggeration", () => {
    for (const ex of [1, 10, 1000]) {
      const prof = sideProfile(p, 64, ex);
      const end = prof.sightLine[prof.sightLine.length - 1]!;
      expect(prof.hidden).not.toBeNull();
      expect(prof.hidden![1].yM).toBeCloseTo(end.yM, 6);
      // the target stands along the radius, tilted by phi = d / R from the vertical, so its vertical extent is hidden cos(phi)
      expect(prof.hidden![1].yM - prof.hidden![0].yM).toBeCloseTo(hiddenHeightM(p) * Math.cos(62000 / 6371000) * ex, 6);
      expect(prof.exaggeration).toBe(ex);
    }
  });
  it("the eye is the origin; the surface starts 'eye height' below it, and the horizon is where the sight line touches the surface", () => {
    const prof = sideProfile({ ...p, distanceKm: 30 }, 3000, 1);
    expect(prof.eye).toEqual({ xKm: 0, yM: 0 });
    expect(prof.surface[0]!.yM).toBeCloseTo(-2, 9);
    const dh = prof.horizonDistanceKm!;
    // closest approach of sight line and surface is at the horizon, within one sample
    let best = 0;
    let gap = Infinity;
    prof.surface.forEach((s, i) => { const g = prof.sightLine[i]!.yM - s.yM; if (g < gap) { gap = g; best = i; } });
    expect(Math.abs(prof.surface[best]!.xKm - dh)).toBeLessThan(0.02);
    expect(gap).toBeLessThan(1e-3);
  });
  it("nothing hidden gives hidden = null; the flat profile never has a hidden part and its surface is level", () => {
    expect(sideProfile({ ...p, distanceKm: 2 }).hidden).toBeNull();
    const f = flatSideProfile(p, 16, 10);
    expect(f.hidden).toBeNull();
    expect(new Set(f.surface.map((s) => s.yM)).size).toBe(1);
    expect(f.surface[0]!.yM).toBe(-20);
    expect(f.targetTop.yM).toBeCloseTo((442.1 - 2) * 10, 9);
  });
  it("true-scale drop of the water over 20 km is 31 m against 20 km across (the reason a toggle exists)", () => {
    const prof = sideProfile({ eyeHeightM: 0.5, distanceKm: 20, targetHeightM: 10, k: 0 }, 64, 1);
    expect(prof.surface[prof.surface.length - 1]!.yM + 0.5).toBeCloseTo(-31.4, 1);
  });
  it("preset labels", () => {
    expect(EXAGGERATION_PRESETS[0]).toBe(1);
    expect(exaggerationLabel(1)).toBe("True scale");
    expect(exaggerationLabel(1000)).toBe("Exaggerated \u00d71,000 vertically");
  });
});

describe("inputs and pixels", () => {
  it("horizonParams fills defaults, clamps k and radius, rejects NaN", () => {
    const q = horizonParams({ k: 7, radiusKm: -1, eyeHeightM: Number.NaN, distanceKm: -4 });
    expect(q.k).toBe(K_RANGE.max);
    expect(q.radiusKm).toBeGreaterThan(0);
    expect(q.eyeHeightM).toBe(EYE_HEIGHT_RANGE_M.default);
    expect(q.distanceKm).toBe(0);
    expect(horizonParams()).toEqual(DEFAULT_HORIZON_PARAMS);
  });
  it("degreesToPixels: a 1 degree object on a 1,920 px canvas at 50 mm (39.6 deg) and at 3000 mm (0.687 deg)", () => {
    const fov = (mm: number): number => (2 * Math.atan(18 / mm) * 180) / Math.PI;
    expect(degreesToPixels(1, fov(50), 1920)).toBeCloseTo(1920 / 2 * Math.tan(Math.PI / 180) / Math.tan(((39.6 / 2) * Math.PI) / 180), 0);
    expect(degreesToPixels(0.5, fov(3000), 1920)).toBeCloseTo(0.5 * 1920 / fov(3000), 0);
    expect(degreesToPixels(fov(3000) / 2, fov(3000), 1920)).toBeCloseTo(960, 9);
  });
  it("elevationToScreenY is zero at the camera pitch and odd about it", () => {
    expect(elevationToScreenY(3, 3, 10, 1000)).toBe(0);
    expect(elevationToScreenY(3.2, 3, 10, 1000)).toBeCloseTo(-elevationToScreenY(2.8, 3, 10, 1000), 9);
  });
  it("flatElevationDeg is plain atan", () => {
    expect(flatElevationDeg(10, 1, 2)).toBeCloseTo((Math.atan2(8, 1000) * 180) / Math.PI, 12);
  });
});
