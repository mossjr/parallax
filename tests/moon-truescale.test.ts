import { describe, expect, it } from "vitest";
import { TS_BACK_S, TS_CANCEL_MAX_S, TS_FADE_S, TS_HOLD_S, TS_OUT_S, TrueScale, logLerp, trueScaleCamera } from "../src/demos/moon-face/truescale";

/** Runs the animation at a fixed step and records what the module would read each frame. */
function run(ts: TrueScale, dt: number, maxS = 20): { t: number; e: number; veil: number; readout: number; phase: string }[] {
  const out: { t: number; e: number; veil: number; readout: number; phase: string }[] = [];
  let t = 0;
  while (ts.running && t < maxS) {
    ts.advance(dt);
    t += dt;
    out.push({ t, e: ts.e, veil: ts.veil, readout: ts.readout, phase: ts.phase });
  }
  return out;
}

describe("Show true scale: the animation clock", () => {
  it("takes 7 s (inside the 6 to 8 s brief): out 2.6, hold 2.0, back 2.4", () => {
    expect(TrueScale.totalSeconds(false)).toBeCloseTo(7.0, 12);
    expect(TS_OUT_S + TS_HOLD_S + TS_BACK_S).toBeCloseTo(7.0, 12);
    const ts = new TrueScale();
    ts.start(false);
    const frames = run(ts, 1 / 60);
    const end = frames[frames.length - 1]!.t;
    expect(end).toBeGreaterThan(6.9);
    expect(end).toBeLessThan(7.1);
  });

  it("e rises monotonically to 1, holds at exactly 1 for 2 s, falls monotonically, and ends at exactly 0", () => {
    const ts = new TrueScale();
    ts.start(false);
    const frames = run(ts, 1 / 60);
    let peakAt = frames.findIndex((f) => f.e >= 1 - 1e-12);
    expect(peakAt).toBeGreaterThan(0);
    for (let i = 1; i <= peakAt; i++) expect(frames[i]!.e).toBeGreaterThanOrEqual(frames[i - 1]!.e - 1e-12);
    const hold = frames.filter((f) => f.phase === "hold");
    expect(hold.length).toBeGreaterThan(100);
    for (const f of hold) expect(f.e).toBe(1);
    expect(hold.length / 60).toBeGreaterThan(TS_HOLD_S - 0.05);
    let after = frames.findIndex((f) => f.phase === "back");
    for (let i = after + 1; i < frames.length; i++) expect(frames[i]!.e).toBeLessThanOrEqual(frames[i - 1]!.e + 1e-12);
    // the end state is the start state, exactly
    expect(ts.running).toBe(false);
    expect(ts.e).toBe(0);
    expect(ts.veil).toBe(0);
    expect(ts.readout).toBe(0);
    expect(ts.phase).toBe("idle");
  });

  it("is independent of the frame rate (a coarse step ends at the same place)", () => {
    for (const dt of [1 / 144, 1 / 30, 0.25, 1.3]) {
      const ts = new TrueScale();
      ts.start(false);
      run(ts, dt);
      expect(ts.e).toBe(0);
      expect(ts.running).toBe(false);
    }
  });

  it("the readout card shows in the hold and is gone before the start and after the end", () => {
    const ts = new TrueScale();
    ts.start(false);
    const frames = run(ts, 1 / 60);
    expect(frames[0]!.readout).toBe(0);
    expect(Math.max(...frames.map((f) => f.readout))).toBe(1);
    for (const f of frames.filter((x) => x.phase === "hold")) expect(f.readout).toBe(1);
  });

  it("a click or Esc during any phase eases back to exactly 0 within 0.5 s, never jumping", () => {
    for (const cutAt of [0.2, 1.0, 2.5, 3.0, 4.4, 4.7, 5.5, 6.9]) {
      const ts = new TrueScale();
      ts.start(false);
      let t = 0;
      const dt = 1 / 120;
      let prev = 0;
      while (t < cutAt) {
        ts.advance(dt);
        t += dt;
        prev = ts.e;
      }
      ts.cancel();
      expect(ts.wasCancelled).toBe(true);
      expect(ts.readout).toBe(0);
      let after = 0;
      let last = prev;
      let maxStep = 0;
      while (ts.running && after < 2) {
        ts.advance(dt);
        after += dt;
        maxStep = Math.max(maxStep, Math.abs(ts.e - last));
        last = ts.e;
        expect(ts.e).toBeLessThanOrEqual(prev + 1e-9);
      }
      expect(after).toBeLessThanOrEqual(TS_CANCEL_MAX_S + 2 * dt);
      expect(ts.e).toBe(0);
      expect(ts.running).toBe(false);
      expect(maxStep).toBeLessThan(0.1); // no jump: one 1/120 s step moves e by well under a tenth
    }
  });

  it("start is ignored while running, and cancel when idle does nothing", () => {
    const ts = new TrueScale();
    ts.cancel();
    expect(ts.running).toBe(false);
    ts.start(false);
    ts.advance(1.0);
    const e = ts.e;
    ts.start(false);
    expect(ts.e).toBe(e);
    expect(ts.phase).toBe("out");
  });

  it("reduced motion: no travel, a veil hides the swap (e only changes while the veil is fully up), about 3 s, and ends at exactly 0", () => {
    expect(TrueScale.totalSeconds(true)).toBeCloseTo(3.25, 12);
    const ts = new TrueScale();
    ts.start(true);
    const frames = run(ts, 1 / 120);
    let prevE = 0;
    for (const f of frames) {
      if (Math.abs(f.e - prevE) > 1e-9) expect(f.veil).toBeGreaterThan(0.95); // e jumps only under the cover (the frame after the swap has begun fading by one step)
      prevE = f.e;
    }
    expect(Math.max(...frames.map((f) => f.e))).toBe(1);
    const hold = frames.filter((f) => f.phase === "hold");
    expect(hold.length / 120).toBeGreaterThan(TS_HOLD_S - 0.05);
    for (const f of hold) {
      expect(f.e).toBe(1);
      expect(f.veil).toBe(0);
      expect(f.readout).toBe(1);
    }
    expect(frames[frames.length - 1]!.t).toBeLessThan(3.4);
    expect(ts.e).toBe(0);
    expect(ts.veil).toBe(0);
  });

  it("reduced motion cancel: fades out, swaps back under the cover and fades in, within 0.35 s, ending at exactly 0", () => {
    for (const cutAt of [0.1, 0.4, 1.5, 2.7]) {
      const ts = new TrueScale();
      ts.start(true);
      const dt = 1 / 120;
      let t = 0;
      while (t < cutAt) {
        ts.advance(dt);
        t += dt;
      }
      ts.cancel();
      let after = 0;
      let prevE = ts.e;
      while (ts.running && after < 2) {
        ts.advance(dt);
        after += dt;
        if (Math.abs(ts.e - prevE) > 1e-9) expect(ts.veil).toBeGreaterThan(0.95);
        prevE = ts.e;
      }
      expect(after).toBeLessThan(0.4);
      expect(ts.e).toBe(0);
      expect(ts.running).toBe(false);
    }
    expect(TS_FADE_S).toBe(0.25);
  });
});

describe("true-scale camera and interpolation", () => {
  it("fits the Earth and the Moon in frame: about 29 to 31 Earth radii for the enclosing sphere and 95 to 110 for the camera at 40 degrees (15% margin)", () => {
    const c = trueScaleCamera(60, 0.2727, 40, 1.6);
    expect(c.centreAlong).toBeCloseTo((60 + 0.2727 - 1) / 2, 9);
    expect(c.distance).toBeGreaterThan(95);
    expect(c.distance).toBeLessThan(110);
    // every point of both bodies is inside the view cone from that camera: the farthest point of the enclosing sphere subtends at most half the fov
    const R = (60 + 0.2727 + 1) / 2;
    expect(Math.asin(R / (c.distance / 1.15))).toBeCloseTo((20 * Math.PI) / 180, 9);
    // the smaller of the two fields governs: a tall phone is framed by its width
    const tall = trueScaleCamera(60, 0.2727, 40, 0.5);
    expect(tall.distance).toBeGreaterThan(c.distance);
  });

  it("the Moon at its real size and 28 to 30 Earth diameters is 7 px across when the Earth is 27 px across at 900 px and 40 degrees (the design's computed picture)", () => {
    const c = trueScaleCamera(56.0, 0.2727, 40, 1.6);
    const pxPerRad = 900 / ((40 * Math.PI) / 180);
    const moonPx = ((2 * 0.2727) / (c.distance / 1.15)) * pxPerRad;
    const earthPx = (2 / (c.distance / 1.15)) * pxPerRad;
    expect(earthPx).toBeGreaterThan(25);
    expect(earthPx).toBeLessThan(32);
    expect(moonPx).toBeGreaterThan(6);
    expect(moonPx).toBeLessThan(9);
  });

  it("log interpolation hits both ends exactly and the middle is the geometric mean", () => {
    expect(logLerp(3.5, 56, 0)).toBeCloseTo(3.5, 12);
    expect(logLerp(3.5, 56, 1)).toBeCloseTo(56, 12);
    expect(logLerp(4, 64, 0.5)).toBeCloseTo(16, 12);
  });
});
