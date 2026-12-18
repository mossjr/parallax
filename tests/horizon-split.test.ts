import { describe, expect, it } from "vitest";
import { defaultStripH, fracFromPointer, freeHeight, loadSplit, minPartPx, minStripPx, parseSplit, saveSplit, shareFor, shareLimits, splitAfterKey, SPLIT_GAP_PX, SPLIT_KEY, viewHeightFor, type SplitStore } from "../src/demos/over-the-horizon/split";
import { rowOffsetPx, vFovDeg } from "../src/demos/over-the-horizon/frame";

const mem = (): SplitStore & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};

describe("over the horizon: draggable divider", () => {
  it("the default split is the layout the scene had before the divider moved", () => {
    for (const availH of [250, 320, 500, 700, 900]) {
      expect(viewHeightFor(availH, null)).toBe(Math.max(100, availH - defaultStripH(availH) - SPLIT_GAP_PX));
    }
  });

  it("a user split keeps both parts at the minimum or more, and the parts add to the free height", () => {
    for (const availH of [300, 500, 800, 1200]) {
      const total = freeHeight(availH);
      const min = minPartPx(availH);
      const minStrip = minStripPx(availH);
      for (const f of [0, 0.01, 0.2, 0.5, 0.8, 0.99, 1]) {
        const v = viewHeightFor(availH, f);
        expect(v).toBeGreaterThanOrEqual(min - 1e-9);
        expect(total - v).toBeGreaterThanOrEqual(minStrip - 1e-9);
      }
      // the default split is always inside the limits, so a key press never moves the wrong way
      const lim = shareLimits(availH);
      const def = shareFor(availH, null);
      expect(def).toBeGreaterThanOrEqual(lim.min - 1e-9);
      expect(def).toBeLessThanOrEqual(lim.max + 1e-9);
      expect(splitAfterKey(availH, null, "ArrowDown")!).toBeGreaterThanOrEqual(def - 1e-9);
      expect(splitAfterKey(availH, null, "ArrowUp")!).toBeLessThanOrEqual(def + 1e-9);
    }
  });

  it("each part keeps at least 120 px (or 20% of the height) on a normal stage", () => {
    expect(minPartPx(800)).toBeCloseTo(157.6, 1); // 20% of 788
    expect(minPartPx(500)).toBe(120);
    const lim = shareLimits(800);
    expect(lim.min).toBeCloseTo(0.2, 6);
    expect(lim.max).toBeCloseTo(0.8, 6);
  });

  it("arrow keys move by 5 percentage points, Home and End go to the limits, other keys are ignored", () => {
    const availH = 800;
    const start = shareFor(availH, 0.5);
    expect(splitAfterKey(availH, 0.5, "ArrowDown")).toBeCloseTo(start + 0.05, 9);
    expect(splitAfterKey(availH, 0.5, "ArrowUp")).toBeCloseTo(start - 0.05, 9);
    expect(splitAfterKey(availH, 0.5, "Home")).toBeCloseTo(0.2, 6);
    expect(splitAfterKey(availH, 0.5, "End")).toBeCloseTo(0.8, 6);
    expect(splitAfterKey(availH, 0.79, "ArrowDown")).toBeCloseTo(0.8, 6); // stops at the limit
    expect(splitAfterKey(availH, 0.21, "ArrowUp")).toBeCloseTo(0.2, 6);
    expect(splitAfterKey(availH, 0.5, "a")).toBeNull();
    expect(splitAfterKey(availH, 0.5, "Tab")).toBeNull();
  });

  it("from the default split the first key press steps from where the divider actually is", () => {
    const availH = 500; // default views share 0.73, limit 0.75
    const def = shareFor(availH, null);
    expect(splitAfterKey(availH, null, "ArrowUp")).toBeCloseTo(def - 0.05, 9);
    expect(splitAfterKey(availH, null, "ArrowDown")).toBeCloseTo(shareLimits(availH).max, 9);
  });

  it("the pointer puts the divider's centre under the finger, whatever the grab offset", () => {
    const availH = 700;
    const total = freeHeight(availH);
    const f = fracFromPointer(availH, 300 + SPLIT_GAP_PX / 2, 0);
    expect(viewHeightFor(availH, f)).toBeCloseTo(300, 6);
    const g = fracFromPointer(availH, 300 + SPLIT_GAP_PX / 2 + 7, 7); // grabbed 7 px below the centre
    expect(g * total).toBeCloseTo(300, 6);
  });

  it("is remembered per device and survives bad storage", () => {
    const s = mem();
    expect(loadSplit(s)).toBeNull();
    saveSplit(0.4321, s);
    expect(s.m.get(SPLIT_KEY)).toBe("0.4321");
    expect(loadSplit(s)).toBeCloseTo(0.4321, 6);
    saveSplit(null, s); // double-click reset forgets it
    expect(loadSplit(s)).toBeNull();
    for (const bad of ["", "abc", "NaN", "Infinity", "-1", "0", "1", "7", "0.01"]) expect(parseSplit(bad)).toBeNull();
    const blocked: SplitStore = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadSplit(blocked)).toBeNull();
    expect(() => saveSplit(0.5, blocked)).not.toThrow();
  });

  it("resizing the views does not move the horizon line's pixel row for a given lens: the row maths depends on the width only, so true scale stays true", () => {
    // The camera's vertical field comes from the new aspect; the row of an elevation is h/2 - rowOffset, and rowOffset uses the panel WIDTH.
    // Check against a pinhole projection for several view heights.
    const w = 640;
    const hFov = 39.6;
    const pitch = 1.5;
    const DEG = Math.PI / 180;
    for (const h of [140, 220, 360, 540]) {
      const vf = vFovDeg(hFov, w / h);
      for (const elev of [-2, -0.3, 0, 0.7, 4]) {
        const rows = (h / 2) * (Math.tan((elev - pitch) * DEG) / Math.tan((vf * DEG) / 2));
        expect(rows).toBeCloseTo(rowOffsetPx(elev, pitch, hFov, w), 6);
      }
    }
  });
});
