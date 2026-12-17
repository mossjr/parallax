import { describe, expect, it } from "vitest";
import { LOOK_ALT_MAX, LOOK_ALT_MIN, LookLock, RELEASE_DEG } from "../src/app/lookLock";
import type { LockTarget } from "../src/contracts/app";

const sun = (az: number, alt: number, ghost = true): LockTarget => ({ label: "Sun", azDeg: az, altDeg: alt, ghostGround: ghost });

describe("LookLock", () => {
  it("does nothing until the chip is clicked", () => {
    const l = new LookLock();
    expect(l.update(sun(90, 30), { azDeg: 0, altDeg: 20 }, true)).toBeNull();
    expect(l.available).toBe(true);
    expect(l.engaged).toBe(false);
  });

  it("locks on click and writes the body's direction at once", () => {
    const l = new LookLock();
    l.lock();
    expect(l.update(sun(90, 30), { azDeg: 0, altDeg: 20 }, true)).toEqual({ azDeg: 90, altDeg: 30 });
  });

  it("follows the body as time moves, and stops writing once the look matches", () => {
    const l = new LookLock();
    l.lock();
    let look = { azDeg: 0, altDeg: 0 };
    for (let i = 0; i < 100; i++) {
      const t = sun(90 + i * 0.5, 30 + i * 0.1);
      const w = l.update(t, look, true);
      if (w) look = w; // what the store does
      expect(look.azDeg).toBeCloseTo(t.azDeg, 6);
      expect(l.engaged).toBe(true);
    }
    expect(l.update(sun(139.5, 39.9), look, true)).toBeNull(); // same place, no write
  });

  it("releases when the viewer moves the look, and re-locks on the next click", () => {
    const l = new LookLock();
    l.lock();
    let look = { azDeg: 0, altDeg: 0 };
    look = l.update(sun(90, 30), look, true) ?? look;
    look = { azDeg: look.azDeg + RELEASE_DEG + 0.5, altDeg: look.altDeg }; // a drag
    expect(l.update(sun(91, 30), look, true)).toBeNull();
    expect(l.engaged).toBe(false);
    expect(l.releasedByViewer).toBe(true);
    expect(l.update(sun(92, 30), look, true)).toBeNull(); // stays released while time runs
    l.lock();
    expect(l.update(sun(93, 30), look, true)).toEqual({ azDeg: 93, altDeg: 30 });
    expect(l.engaged).toBe(true);
  });

  it("a small difference from rounding does not release it", () => {
    const l = new LookLock();
    l.lock();
    let look = { azDeg: 0, altDeg: 0 };
    look = l.update(sun(10.123456, 45.654321), look, true) ?? look;
    const nudged = { azDeg: look.azDeg + 0.001, altDeg: look.altDeg - 0.001 };
    l.update(sun(10.2, 45.7), nudged, true);
    expect(l.engaged).toBe(true);
  });

  it("handles the 0/360 seam in azimuth", () => {
    const l = new LookLock();
    l.lock();
    let look = { azDeg: 100, altDeg: 10 };
    look = l.update(sun(359.9, 10), look, true) ?? look;
    expect(look.azDeg).toBeCloseTo(359.9, 6);
    look = l.update(sun(0.1, 10), look, true) ?? look;
    expect(look.azDeg).toBeCloseTo(0.1, 6);
    expect(l.engaged).toBe(true); // 0.2 degrees across the seam is not a release
    expect(l.update(sun(-5, 10), look, true)).toEqual({ azDeg: 355, altDeg: 10 }); // normalised
  });

  it("keeps tracking below the horizon (clamped to the camera's range) and reports it", () => {
    const l = new LookLock();
    l.lock();
    const w = l.update(sun(300, -35), { azDeg: 0, altDeg: 0 }, true);
    expect(w).toEqual({ azDeg: 300, altDeg: LOOK_ALT_MIN });
    expect(l.belowHorizon).toBe(true);
    expect(l.engaged).toBe(true);
    const up = l.update(sun(10, 140), { azDeg: 300, altDeg: LOOK_ALT_MIN }, true);
    expect(up?.altDeg).toBe(LOOK_ALT_MAX);
  });

  it("ghosts the ground only while locked, below the horizon, smoothly", () => {
    const l = new LookLock();
    expect(l.groundGhost(sun(0, -10), true)).toBe(0); // not locked
    l.lock();
    expect(l.groundGhost(sun(0, 5), true)).toBe(0);
    expect(l.groundGhost(sun(0, 0.5), true)).toBe(0);
    const mid = l.groundGhost(sun(0, -0.5), true);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(l.groundGhost(sun(0, -1.5), true)).toBe(1);
    expect(l.groundGhost(sun(0, -40), true)).toBe(1);
    expect(l.groundGhost(sun(0, -40), false)).toBe(0); // outside view: no ghost
    expect(l.groundGhost(sun(0, -40, false), true)).toBe(0); // the demo did not ask for it
  });

  it("writes nothing and releases nothing outside Observer view, then re-locks cleanly on return", () => {
    const l = new LookLock();
    l.lock();
    let look = { azDeg: 0, altDeg: 0 };
    look = l.update(sun(90, 30), look, true) ?? look;
    expect(l.update(sun(95, 30), { azDeg: 200, altDeg: 5 }, false)).toBeNull(); // outside: look values are irrelevant
    expect(l.engaged).toBe(true);
    expect(l.update(sun(96, 30), { azDeg: 200, altDeg: 5 }, true)).toEqual({ azDeg: 96, altDeg: 30 }); // back inside: re-locks
  });

  it("no body, no chip", () => {
    const l = new LookLock();
    l.lock();
    expect(l.update(null, { azDeg: 0, altDeg: 0 }, true)).toBeNull();
    expect(l.available).toBe(false);
  });
});
