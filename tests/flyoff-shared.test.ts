// Demo 9 shared components: the arrow rule, the frame transform, the formatting (oracle items 2 and 5 of 6.13.7).
import { describe, expect, it } from "vitest";
import { arrowLayout, factorText, magnifyFactor, snapFactorUp } from "../src/demos/flyoff/shared/arrows";
import { FRAME_EASE_S, FrameMix, drawnX, paneScales, squeezeBadge, throwFacts, throwSample } from "../src/demos/flyoff/shared/frame";
import { dayLengthText, lengthText, oneInText, percentText, sig, speedText } from "../src/demos/flyoff/shared/format";
import { EARTH, EARTH_OMEGA, spinPush, surfaceGravity, groundSpeedMs } from "../src/core/flyoff";

describe("the arrow rule (D90)", () => {
  it("lengths are in the ratio of the values to 1e-9 when nothing is clamped: gravity : push = 288.9 at the equator today", () => {
    const g = surfaceGravity(EARTH), push = spinPush(EARTH, EARTH_OMEGA, 0).outward;
    const pxPerUnit = 100 / g;
    const a = arrowLayout(g, pxPerUnit, { maxPx: 400 }), b = arrowLayout(push, pxPerUnit, { maxPx: 400 });
    expect(a.lenPx).toBeCloseTo(100, 9);
    expect(a.lenPx / b.lenPx).toBeCloseTo(g / push, 6);
    expect(a.lenPx / b.lenPx).toBeGreaterThan(288.5);
    expect(a.lenPx / b.lenPx).toBeLessThan(289.5);
    expect(a.clamped || b.clamped).toBe(false);
  });
  it("the push at today's spin is a hairline: tooSmall is set and the length is still the true one", () => {
    const g = surfaceGravity(EARTH), push = spinPush(EARTH, EARTH_OMEGA, 0).outward;
    const l = arrowLayout(push, 100 / g, { maxPx: 400 });
    expect(l.tooSmall).toBe(true);
    expect(l.lenPx).toBeCloseTo((100 * push) / g, 9);
  });
  it("a clamped arrow always sets `clamped` and is cut to maxPx, never silently", () => {
    const l = arrowLayout(50, 10, { maxPx: 120 });
    expect(l.clamped).toBe(true);
    expect(l.lenPx).toBe(120);
    expect(arrowLayout(5, 10, { maxPx: 120 }).clamped).toBe(false);
  });
  it("the magnified twin's factor is a snapped 1, 2 or 5 times a power of ten that brings it to 40 px or more", () => {
    for (const truePx of [0.62, 0.346, 0.05, 1.7, 7, 25, 39.9, 12.345]) {
      const f = magnifyFactor(truePx);
      expect(f).toBeGreaterThanOrEqual(1);
      expect(truePx * f).toBeGreaterThanOrEqual(40 * (1 - 1e-9));
      const lead = f / 10 ** Math.floor(Math.log10(f));
      expect([1, 2, 5]).toContain(Math.round(lead * 1e6) / 1e6);
      expect(truePx * f).toBeLessThan(120); // about 40 to 100 px
    }
    expect(magnifyFactor(0.346)).toBe(200); // the equator today: "magnified x200"
    expect(magnifyFactor(0.62)).toBe(100);
    expect(magnifyFactor(55)).toBe(1); // long enough: no twin
    expect(snapFactorUp(1)).toBe(1);
    expect(snapFactorUp(1.01)).toBe(2);
    expect(factorText(1000)).toBe("\u00d71,000");
  });
});

describe("the frame transform (D92)", () => {
  const earth = (lat: number, u = 10) => ({ u, g: surfaceGravity(EARTH), omega: EARTH_OMEGA, latDeg: lat, groundSpeedMs: groundSpeedMs(EARTH, EARTH_OMEGA, lat) });
  it("the ball thrown up at 10 m/s at the equator lands 1.0198 mm west of the hand, and the ball and the hand both move at omega R cos(lat) to 1e-9", () => {
    const i = earth(0), f = throwFacts(i);
    expect(f.flightS).toBeCloseTo(2 * 10 / surfaceGravity(EARTH), 9);
    const end = throwSample(i, f.flightS);
    expect((end.ballX - end.groundX) * 1000).toBeLessThan(-1.0);
    expect((end.ballX - end.groundX) * 1000).toBeGreaterThan(-1.04);
    // the hand moves at omega R cos(lat)
    const a = throwSample(i, 0.5), b = throwSample(i, 1.5);
    expect((b.groundX - a.groundX) / 1.0).toBeCloseTo(i.groundSpeedMs, 9);
    // the ball's mean horizontal speed over the same second is the same to within the drift (about a millimetre a second)
    expect(Math.abs((b.ballX - a.ballX) - i.groundSpeedMs)).toBeLessThan(2e-3);
  });
  it("Earth and Space differ only by the ground's motion (lambda 1 minus lambda 0 = the hand's position)", () => {
    const i = earth(30, 20), s = throwSample(i, 1.3);
    expect(drawnX(s.ballX, s.groundX, 0) - drawnX(s.ballX, s.groundX, 1)).toBeCloseTo(s.groundX, 9);
    expect(drawnX(s.groundX, s.groundX, 1)).toBe(0); // in the Earth view the hand does not move
  });
  it("the to-scale Space picture of a 2 s toss is about 949 m wide and 5 m tall", () => {
    const f = throwFacts(earth(0));
    expect(f.spaceWidthM).toBeGreaterThan(940);
    expect(f.spaceWidthM).toBeLessThan(960);
    expect(f.apexM).toBeGreaterThan(5.0);
    expect(f.apexM).toBeLessThan(5.2);
  });
  it("the mix eases over 0.5 s and is instant with reduced motion", () => {
    const m = new FrameMix();
    expect(m.lambda).toBe(1);
    m.set(0, false);
    expect(m.lambda).toBe(1);
    m.tick(FRAME_EASE_S / 2);
    expect(m.lambda).toBeGreaterThan(0.45);
    expect(m.lambda).toBeLessThan(0.55);
    m.tick(FRAME_EASE_S);
    expect(m.lambda).toBe(0);
    const r = new FrameMix();
    r.set(0, true);
    expect(r.lambda).toBe(0);
  });
  it("the scales: equal when the picture is as wide as it is tall, squeezed (and badged) when it is far wider", () => {
    const eq = paneScales(300, 150, 4, 5);
    expect(eq.squeeze).toBe(1);
    expect(squeezeBadge(eq.squeeze)).toBe(false);
    const sq = paneScales(300, 150, 949, 5);
    expect(sq.squeeze).toBeGreaterThan(80);
    expect(squeezeBadge(sq.squeeze)).toBe(true);
    expect(sq.across * 949).toBeLessThanOrEqual(300 + 1e-9);
  });
});

describe("the words and numbers", () => {
  it("the day, the 1-in-N share, the speed", () => {
    expect(dayLengthText(86164.0905)).toBe("23 h 56 min");
    expect(dayLengthText(5069.3)).toBe("84.5 min");
    expect(oneInText(0.003461)).toBe("1 in 290");
    expect(oneInText(0.005)).toBe("1 in 200");
    expect(oneInText(0)).toBe("none");
    expect(percentText(0.003461)).toBe("0.35%");
    expect(speedText(465.1)).toBe("465 m/s (1,674 km/h)");
    expect(lengthText(0.00102)).toBe("1.02 mm");
    expect(lengthText(949)).toBe("949 m");
    expect(sig(0.03392, 3)).toBe("0.0339");
  });
});
