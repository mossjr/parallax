import { describe, expect, it } from "vitest";
import {
  EYE_FACTS, FISHEYE_FULL_DEG, FULL_FRAME_WIDTH_MM, LENS_DEFAULT_DEG, LENS_MARKS, LENS_MAX_DEG, LENS_MIN_DEG, LENS_NOTES, RECTILINEAR_MAX_DEG, angleFromRadius, angularSizePx, centrePxPerDeg, clampHFov,
  describeLens, fisheyeBlend, focalMmFromHFov, hFovFromFocalMm, markByKey, radiusFromAngle, vFovFromHFov,
} from "./lens";

describe("marks: hFov = 2 atan(36 / 2f), computed", () => {
  it("200, 85, 50, 26 and 14 mm give 10.29, 23.91, 39.60, 69.39 and 104.25 degrees, the fisheye 180 (to 0.01)", () => {
    const want = { telephoto: 10.29, portrait: 23.91, eye: 39.6, phone: 69.39, wide: 104.25, fisheye: 180 } as const;
    expect(LENS_MARKS.map((m) => m.key)).toEqual(["telephoto", "portrait", "eye", "phone", "wide", "fisheye"]);
    for (const m of LENS_MARKS) expect(Math.abs(m.hFovDeg - want[m.key]), m.key).toBeLessThan(0.01);
    expect(LENS_MARKS.map((m) => m.focalMm)).toEqual([200, 85, 50, 26, 14, null]);
    for (let i = 1; i < LENS_MARKS.length; i++) expect(LENS_MARKS[i]!.hFovDeg).toBeGreaterThan(LENS_MARKS[i - 1]!.hFovDeg);
  });
  it("constants: 36 mm, range 10 to 180, default the 50 mm mark, rectilinear limit the 14 mm mark, fisheye fully on at 130", () => {
    expect(FULL_FRAME_WIDTH_MM).toBe(36);
    expect([LENS_MIN_DEG, LENS_MAX_DEG]).toEqual([10, 180]);
    expect(LENS_DEFAULT_DEG).toBe(markByKey("eye").hFovDeg);
    expect(LENS_DEFAULT_DEG).toBeCloseTo(39.6, 2);
    expect(RECTILINEAR_MAX_DEG).toBe(markByKey("wide").hFovDeg);
    expect(RECTILINEAR_MAX_DEG).toBeCloseTo(104.25, 2);
    expect(FISHEYE_FULL_DEG).toBe(130);
  });
  it("focal length and field of view invert each other; 28 mm is 65.47 degrees and 62 degrees is about 30 mm (not 28)", () => {
    for (const f of [10, 14, 24, 28, 35, 50, 85, 135, 200, 400]) expect(focalMmFromHFov(hFovFromFocalMm(f))).toBeCloseTo(f, 9);
    expect(hFovFromFocalMm(28)).toBeCloseTo(65.47, 2);
    expect(focalMmFromHFov(65.47)).toBeCloseTo(28.0, 1);
    expect(focalMmFromHFov(62)).toBeCloseTo(29.96, 1);
    expect(hFovFromFocalMm(18)).toBeCloseTo(90, 9);
  });
  it("clamps to the range and replaces junk by the default", () => {
    expect(clampHFov(2)).toBe(10);
    expect(clampHFov(400)).toBe(180);
    expect(clampHFov(Number.NaN)).toBe(LENS_DEFAULT_DEG);
    expect(clampHFov(62)).toBe(62);
  });
});

describe("fisheyeBlend: smoothstep(104.25, 130, h)", () => {
  it("is 0 up to the 14 mm mark, 1 from 130, 0.5 in the middle, and smooth and monotonic between", () => {
    expect(fisheyeBlend(10)).toBe(0);
    expect(fisheyeBlend(39.6)).toBe(0);
    expect(fisheyeBlend(RECTILINEAR_MAX_DEG)).toBe(0);
    expect(fisheyeBlend(130)).toBe(1);
    expect(fisheyeBlend(180)).toBe(1);
    expect(fisheyeBlend((RECTILINEAR_MAX_DEG + 130) / 2)).toBeCloseTo(0.5, 12);
    let prev = 0;
    for (let h = RECTILINEAR_MAX_DEG; h <= 130; h += 0.25) {
      const w = fisheyeBlend(h);
      expect(w).toBeGreaterThanOrEqual(prev);
      expect(w - prev).toBeLessThan(0.1);
      prev = w;
    }
  });
});

describe("angleFromRadius / radiusFromAngle", () => {
  const hs = [10, 10.29, 23.91, 39.6, 62, 69.39, 90, 104.25, 110, 117, 125, 130, 150, 180];
  it("angleFromRadius(1, h) = h / 2 for every h, so the horizontal FOV label is true", () => {
    for (const h of hs) expect(angleFromRadius(1, h), String(h)).toBeCloseTo(h / 2, 9);
    for (const h of hs) expect(angleFromRadius(-1, h), String(h)).toBeCloseTo(-h / 2, 9);
    for (const h of hs) expect(angleFromRadius(0, h)).toBe(0);
  });
  it("matches the formulas at the two ends: tan(theta) = r tan(h/2) when rectilinear, theta = r h/2 when equidistant", () => {
    const r = 0.37;
    expect(Math.tan((angleFromRadius(r, 60) * Math.PI) / 180)).toBeCloseTo(r * Math.tan((60 / 2) * (Math.PI / 180)), 12);
    expect(angleFromRadius(r, 150)).toBeCloseTo(r * 75, 12);
    expect(angleFromRadius(1.5, 180)).toBeCloseTo(135, 9);
  });
  it("is odd and strictly increasing in r at every h, through the blend band", () => {
    for (const h of hs) {
      let prev = -Infinity;
      for (let r = -1.5; r <= 1.5; r += 0.05) {
        const a = angleFromRadius(r, h);
        expect(a, `h=${h} r=${r}`).toBeGreaterThan(prev);
        prev = a;
        expect(angleFromRadius(-r, h)).toBeCloseTo(-a, 9);
      }
    }
  });
  it("radiusFromAngle inverts it to 1e-6 (and better), inside and beyond the edge, in both signs", () => {
    for (const h of hs) {
      for (let r = -1.4; r <= 1.4; r += 0.07) {
        const th = angleFromRadius(r, h);
        if (Math.abs(th) >= 89.9 && h <= RECTILINEAR_MAX_DEG) continue;
        expect(Math.abs(radiusFromAngle(th, h) - r), `h=${h} r=${r}`).toBeLessThan(1e-6);
      }
      expect(radiusFromAngle(h / 2, h)).toBeCloseTo(1, 9);
    }
    expect(radiusFromAngle(0, 60)).toBe(0);
  });
  it("a purely rectilinear lens cannot place 90 degrees or more off-axis (infinite), a fisheye can; junk is handled", () => {
    expect(radiusFromAngle(90, 60)).toBe(Infinity);
    expect(radiusFromAngle(-120, 100)).toBe(-Infinity);
    expect(radiusFromAngle(120, 150)).toBeCloseTo(120 / 75, 9);
    expect(radiusFromAngle(Number.NaN, 60)).toBeNaN();
    expect(radiusFromAngle(Infinity, 60)).toBe(Infinity);
  });
});

describe("centrePxPerDeg (1440 px wide)", () => {
  it("equals Vikram's values: 143.63, 34.90, 18.15, 9.77, 8.00 at 10, 39.6, 69.4, 104.25 and 180 degrees (to 0.01)", () => {
    const want: [number, number][] = [[10, 143.63], [39.6, 34.9], [69.4, 18.15], [104.25, 9.77], [180, 8.0]];
    for (const [h, px] of want) expect(Math.abs(centrePxPerDeg(h, 1440) - px), String(h)).toBeLessThan(0.01);
  });
  it("is the numerical slope of the projection at the centre, in every regime", () => {
    for (const h of [10, 39.6, 69.4, 104.25, 115, 125, 130, 180]) {
      const eps = 1e-4;
      const degPerHalfWidth = angleFromRadius(eps, h) / eps;
      expect(centrePxPerDeg(h, 1440), String(h)).toBeCloseTo(720 / degPerHalfWidth, 6);
    }
  });
  it("scales with the canvas width, and the 110 degree figures Vikram quoted for a hard switch (8.8 rectilinear, 13.1 equidistant) are the end members", () => {
    expect(centrePxPerDeg(60, 2880)).toBeCloseTo(2 * centrePxPerDeg(60, 1440), 9);
    const rect = (720 / Math.tan((110 / 2) * (Math.PI / 180))) * (Math.PI / 180);
    const fish = 720 / (110 / 2);
    expect(rect).toBeCloseTo(8.8, 1);
    expect(fish).toBeCloseTo(13.1, 1);
  });
  it("the Sun and Moon are angles: about 76, 18.5, 9.6, 5.2 and 4.2 px across at 10, 39.6, 69.4, 104.25 and 180 degrees, each 0.53 degrees times the centre scale", () => {
    const want: [number, number][] = [[10, 76], [39.6, 18.5], [69.4, 9.6], [104.25, 5.2], [180, 4.2]];
    for (const [h, px] of want) expect(angularSizePx(0.53, h, 1440), String(h)).toBeCloseTo(px, 0);
    expect(angularSizePx(0.53, 39.6, 1440)).toBeCloseTo(0.53 * centrePxPerDeg(39.6, 1440), 12);
  });
  it("the centre scale has no jump across the blend; it bumps by roughly 20 per cent somewhere in 104 to 130 degrees, as the design note says", () => {
    let prev = centrePxPerDeg(RECTILINEAR_MAX_DEG, 1440);
    let lo = prev;
    let hi = prev;
    for (let h = RECTILINEAR_MAX_DEG; h <= 130; h += 0.05) {
      const px = centrePxPerDeg(h, 1440);
      expect(Math.abs(px / prev - 1), `h=${h}`).toBeLessThan(0.01);
      prev = px;
      lo = Math.min(lo, px);
      hi = Math.max(hi, px);
    }
    expect(hi / lo - 1).toBeGreaterThan(0.1);
    expect(hi / lo - 1).toBeLessThan(0.3);
  });
});

describe("vFovFromHFov", () => {
  it("2 atan(tan(h/2) / aspect)", () => {
    expect(vFovFromHFov(90, 1)).toBeCloseTo(90, 9);
    expect(vFovFromHFov(90, 16 / 9)).toBeCloseTo(58.72, 2);
    expect(vFovFromHFov(39.6, 16 / 10)).toBeCloseTo(25.36, 2); // the design note says 25.6; the formula gives 25.36
    expect(vFovFromHFov(60, 0)).toBeCloseTo(60, 9);
  });
});

describe("the readout is computed", () => {
  it("62 degrees reads 'like a 30 mm lens', 28 mm's own value reads 28 mm, and the 14 mm mark reads 'like a 14 mm lens'", () => {
    expect(describeLens(62).text).toBe("62\u00b0 horizontal \u00b7 like a 30 mm lens");
    expect(describeLens(hFovFromFocalMm(28)).text).toBe("65\u00b0 horizontal \u00b7 like a 28 mm lens");
    expect(describeLens(LENS_DEFAULT_DEG).text).toBe("40\u00b0 horizontal \u00b7 like a 50 mm lens");
    expect(describeLens(RECTILINEAR_MAX_DEG).text).toBe("104\u00b0 horizontal \u00b7 like a 14 mm lens");
    expect(describeLens(RECTILINEAR_MAX_DEG).mark?.key).toBe("wide");
    expect(describeLens(LENS_DEFAULT_DEG).mark?.key).toBe("eye");
    expect(describeLens(50).mark).toBeNull();
  });
  it("says 'Fisheye projection' as soon as the blend starts, with no focal length", () => {
    expect(describeLens(104.3).projection).toBe("fisheye");
    expect(describeLens(104.3).focalMm).toBeNull();
    expect(describeLens(150).text).toBe("150\u00b0 horizontal \u00b7 Fisheye projection");
    expect(describeLens(180).mark?.key).toBe("fisheye");
  });
});

describe("human vision figures and the 50 mm note", () => {
  it("each number is the cited page's, or marked as our arithmetic", () => {
    expect(EYE_FACTS.monocularNasalDeg).toBe(60);
    expect(EYE_FACTS.monocularTemporalDeg).toBe(107);
    expect(EYE_FACTS.aboveHorizontalDeg).toBe(70);
    expect(EYE_FACTS.belowHorizontalDeg).toBe(80);
    expect(EYE_FACTS.bothEyesHorizontalDeg).toBe(214);
    expect(EYE_FACTS.binocularOverlapDeg).toBe(120);
  });
  it("the notes say roughly 200 degrees, and call 50 mm a convention, not a measurement", () => {
    expect(LENS_NOTES.peripheral).toMatch(/roughly 200/);
    expect(LENS_NOTES.fiftyMm).toMatch(/by convention/);
    expect(LENS_NOTES.fiftyMm).toMatch(/not a measured property of the eye/);
    for (const s of LENS_NOTES.sources) expect(s.url).toMatch(/^https:\/\/en\.wikipedia\.org\/wiki\//);
  });
});

describe("clampHFov with a lower limit (Over the horizon, 3000 mm)", () => {
  it("defaults to 10 degrees and takes an optional minimum", async () => {
    const { clampHFov, hFovFromFocalMm } = await import("./lens");
    expect(clampHFov(0.5)).toBe(10);
    expect(clampHFov(0.5, 0.6875)).toBe(0.6875);
    expect(clampHFov(hFovFromFocalMm(3000), 0.6875)).toBeCloseTo(0.6875, 4);
    expect(clampHFov(500, 0.6875)).toBe(180);
    expect(clampHFov(Number.NaN, 0.6875)).toBeCloseTo(39.6, 1);
  });
});
