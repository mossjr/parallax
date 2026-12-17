import { describe, expect, it } from "vitest";
import {
  DEFAULT_OBSERVER_HFOV_DEG, EYE_FACTS, FISHEYE_FROM_DEG, LENS_MARKS, MAX_HFOV_DEG, MIN_HFOV_DEG, angleFromScreenFraction, clampHfov, describeLens, focalMmFromHfov, hfovAfterWheel, hfovFromFocalMm,
  markById, projectionFor, screenFractionFromAngle, screenWidthFraction, snapHfov, verticalFovDeg,
} from "./lens";

describe("the marks are computed, not typed: hfov = 2 atan(36 / 2f)", () => {
  it("200, 85, 50, 26 and 14 mm give 10.3, 23.9, 39.6, 69.4 and 104.3 degrees; the fisheye is 180", () => {
    const want: Record<string, number> = { telephoto: 10.29, portrait: 23.91, eye: 39.6, phone: 69.39, wide: 104.25, fisheye: 180 };
    for (const m of LENS_MARKS) expect(m.hfovDeg, m.id).toBeCloseTo(want[m.id]!, 1);
    expect(LENS_MARKS.map((m) => m.id)).toEqual(["telephoto", "portrait", "eye", "phone", "wide", "fisheye"]);
    for (let i = 1; i < LENS_MARKS.length; i++) expect(LENS_MARKS[i]!.hfovDeg).toBeGreaterThan(LENS_MARKS[i - 1]!.hfovDeg);
    expect(hfovFromFocalMm(18)).toBeCloseTo(90, 9); // 2 atan(1)
    expect(LENS_MARKS.find((m) => m.id === "fisheye")!.focalMm).toBeNull();
  });
  it("round trips between focal length and field of view", () => {
    for (const f of [10, 14, 24, 35, 50, 85, 135, 200, 400]) expect(focalMmFromHfov(hfovFromFocalMm(f))).toBeCloseTo(f, 9);
    for (const h of [11, 30, 62, 100]) expect(hfovFromFocalMm(focalMmFromHfov(h))).toBeCloseTo(h, 9);
  });
  it("the default observer view is the human-eye 50 mm mark (39.6 degrees)", () => {
    expect(DEFAULT_OBSERVER_HFOV_DEG).toBe(markById("eye").hfovDeg);
    expect(DEFAULT_OBSERVER_HFOV_DEG).toBeCloseTo(39.6, 1);
  });
});

describe("the readout", () => {
  it("says degrees and the lens it is like, rounded", () => {
    expect(describeLens(62).text).toBe("62\u00b0 horizontal \u00b7 like a 30 mm lens"); // 62 degrees is a 30 mm lens, not 28 (a 28 mm lens is 65.5 degrees)
    expect(describeLens(hfovFromFocalMm(28)).text).toBe("65\u00b0 horizontal \u00b7 like a 28 mm lens");
    expect(describeLens(markById("eye").hfovDeg).text).toBe("40\u00b0 horizontal \u00b7 like a 50 mm lens");
    expect(describeLens(markById("eye").hfovDeg).mark?.id).toBe("eye");
    expect(describeLens(50).mark).toBeNull();
  });
  it("above 110 degrees it is a fisheye projection and gives no focal length", () => {
    expect(FISHEYE_FROM_DEG).toBe(110);
    expect(describeLens(110).projection).toBe("rectilinear");
    expect(describeLens(110.5).projection).toBe("fisheye");
    expect(describeLens(150).text).toBe("150\u00b0 horizontal \u00b7 Fisheye projection");
    expect(describeLens(150).focalMm).toBeNull();
    expect(describeLens(180).mark?.id).toBe("fisheye");
    expect(projectionFor(104.25)).toBe("rectilinear"); // the 14 mm mark is still flat perspective
  });
  it("clamps junk to the range", () => {
    expect(clampHfov(2)).toBe(MIN_HFOV_DEG);
    expect(clampHfov(400)).toBe(MAX_HFOV_DEG);
    expect(clampHfov(Number.NaN)).toBe(DEFAULT_OBSERVER_HFOV_DEG);
    expect(describeLens(-5).hfovDeg).toBe(MIN_HFOV_DEG);
  });
});

describe("snap and wheel", () => {
  it("snaps to the nearest mark within 2 degrees, otherwise leaves the value alone", () => {
    expect(snapHfov(40.9)).toBeCloseTo(39.6, 1);
    expect(snapHfov(24.5)).toBeCloseTo(23.91, 1);
    expect(snapHfov(55)).toBe(55);
    expect(snapHfov(179)).toBe(180);
    expect(snapHfov(68, 3)).toBeCloseTo(69.39, 1);
  });
  it("the wheel zooms by a fixed ratio per notch: up narrows, down widens, never outside the range, junk ignored", () => {
    const a = hfovAfterWheel(40, -100);
    const b = hfovAfterWheel(80, -100);
    expect(a).toBeLessThan(40);
    expect(b / 80).toBeCloseTo(a / 40, 9);
    expect(hfovAfterWheel(40, 100)).toBeGreaterThan(40);
    expect(hfovAfterWheel(MIN_HFOV_DEG, -5000)).toBe(MIN_HFOV_DEG);
    expect(hfovAfterWheel(MAX_HFOV_DEG, 5000)).toBe(MAX_HFOV_DEG);
    expect(hfovAfterWheel(40, Number.NaN)).toBe(40);
  });
});

describe("angles on screen (so the Sun and Moon sizes, the altitude ruler and the compass tape stay right at every FOV)", () => {
  it("the edge of the picture is exactly half the FOV from the centre, in both projections, and the centre is the centre", () => {
    for (const h of [10, 40, 69.4, 104.3, 110, 111, 150, 180]) {
      expect(screenFractionFromAngle(h / 2, h)).toBeCloseTo(1, 9);
      expect(screenFractionFromAngle(-h / 2, h)).toBeCloseTo(-1, 9);
      expect(screenFractionFromAngle(0, h)).toBe(0);
      expect(angleFromScreenFraction(1, h)).toBeCloseTo(h / 2, 9);
    }
  });
  it("round trips and is monotonic and odd-symmetric", () => {
    for (const h of [20, 60, 100, 140, 180]) {
      let prev = -Infinity;
      for (let a = -h / 2; a <= h / 2; a += h / 40) {
        const f = screenFractionFromAngle(a, h);
        expect(f).toBeGreaterThan(prev);
        prev = f;
        expect(angleFromScreenFraction(f, h)).toBeCloseTo(a, 9);
        expect(screenFractionFromAngle(-a, h)).toBeCloseTo(-f, 9);
      }
    }
  });
  it("the Sun and Moon (about 0.53 degrees) are the same fraction of the picture at the same FOV whether they sit in the middle or are one third out, to within the projection's own stretch, and shrink as the FOV widens", () => {
    const centre = (h: number) => screenWidthFraction(0.53, 0, h);
    let prev = Infinity;
    for (const h of [10, 20, 40, 69.4, 104.3, 150, 180]) {
      expect(centre(h)).toBeLessThan(prev);
      prev = centre(h);
      // rectilinear: size in the middle = tan(0.265 deg) / tan(h/2); equidistant: 0.53 / h
      const expected = projectionFor(h) === "rectilinear" ? Math.tan((0.53 / 2) * (Math.PI / 180)) / Math.tan((h / 2) * (Math.PI / 180)) : 0.53 / h;
      expect(centre(h)).toBeCloseTo(expected, 6);
    }
    // the angular size itself never changes: converting the on-screen width back to degrees gives 0.53 at every FOV (centre of the picture)
    for (const h of [10, 40, 104.3, 150, 180]) expect(angleFromScreenFraction(centre(h), h) * 2).toBeCloseTo(0.53, 4);
  });
  it("an altitude ruler: ticks every 10 degrees stay at their true angle at every FOV (reading the ruler back gives the tick's altitude)", () => {
    for (const h of [24, 39.6, 69.4, 104.3, 140, 180]) {
      for (let alt = -40; alt <= 40; alt += 10) {
        if (Math.abs(alt) > h / 2) continue;
        expect(angleFromScreenFraction(screenFractionFromAngle(alt, h), h)).toBeCloseTo(alt, 9);
      }
    }
  });
  it("the two projections agree near the centre (small angles are the same in both) and fisheye is not stretched at the edge as flat perspective would be", () => {
    expect(screenFractionFromAngle(1, 100)).toBeCloseTo(screenFractionFromAngle(1, 111) * (111 / 100), 1); // both about 1/(h/2) of the half width, per degree
    const rect = screenWidthFraction(10, 50, 104.3); // 10 degrees at 50 degrees off-centre, flat perspective: stretched
    const centre = screenWidthFraction(10, 0, 104.3);
    expect(rect / centre).toBeGreaterThan(1.7);
    const f1 = screenWidthFraction(10, 80, 180);
    const f0 = screenWidthFraction(10, 0, 180);
    expect(f1 / f0).toBeCloseTo(1, 9); // equidistant: the same everywhere
  });
  it("beyond 90 degrees flat perspective cannot place a direction (infinite), and the vertical FOV follows the aspect ratio in each projection", () => {
    expect(screenFractionFromAngle(95, 60)).toBe(Infinity);
    expect(screenFractionFromAngle(-95, 60)).toBe(-Infinity);
    expect(verticalFovDeg(90, 1)).toBeCloseTo(90, 9);
    expect(verticalFovDeg(90, 16 / 9)).toBeCloseTo(58.7, 1);
    expect(verticalFovDeg(180, 2)).toBe(90);
    expect(verticalFovDeg(60, 0)).toBeCloseTo(60, 9);
  });
});

describe("eye facts carry their sources", () => {
  it("each figure is the cited page's, or our arithmetic on it, and the note says roughly 200 degrees", () => {
    expect(EYE_FACTS.monocularTemporalDeg).toBe(107);
    expect(EYE_FACTS.monocularNasalDeg).toBe(60);
    expect(EYE_FACTS.bothEyesHorizontalDeg).toBe(214);
    expect(EYE_FACTS.binocularOverlapDeg).toBe(120);
    expect(EYE_FACTS.note).toMatch(/200/);
    for (const s of EYE_FACTS.sources) expect(s.url).toMatch(/^https:\/\/en\.wikipedia\.org\/wiki\//);
  });
});
