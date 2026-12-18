import { describe, expect, it } from "vitest";
import { SCALE_LAYOUTS, frameFor, dropAtM, tourSteps } from "../src/core/scale";
import { EARTH_R_M, Mover, TOUR_STEPS, frameAt, layoutIdFor, placementFor, stageBox, travelSeconds, TOUR_HOLD_S, type LayoutId, type StageBox } from "../src/demos/scale/camera";
import { circleMode, curvePoints, dropM, scaleBarMetres } from "../src/demos/scale/draw";

const desktop = (): StageBox => stageBox({ w: 1440, h: 900, x0: 0, x1: 1440 - 340 - 32, reserveBottom: 132 });
const tablet = (): StageBox => stageBox({ w: 1024, h: 768, x0: 0, x1: 1024 - 320 - 32, reserveBottom: 132 });
const phone = (): StageBox => stageBox({ w: 375, h: 812, x0: 0, x1: 375, reserveBottom: 380 });
// a portrait tablet: the free region beside the panel is as narrow as a phone's, so it takes the phone layout
const portraitTablet = (): StageBox => stageBox({ w: 820, h: 1100, x0: 0, x1: 820 - 320 - 32, reserveBottom: 24 });
const boxes: [LayoutId, () => StageBox][] = [["desktop", desktop], ["tablet", tablet], ["phone", phone], ["phone", portraitTablet]];

describe("A sense of scale: the stage and the camera", () => {
  it("picks the layout from the free region's width and keeps the layout's own picture size where it fits", () => {
    expect(layoutIdFor(1068)).toBe("desktop");
    expect(layoutIdFor(672)).toBe("tablet");
    expect(layoutIdFor(468)).toBe("phone");
    expect(layoutIdFor(375)).toBe("phone");
    expect(portraitTablet().layout.id).toBe("phone");
    expect(tablet().layout.id).toBe("tablet");
    // a tall narrow stage puts the picture in the middle of the free height, not at the top
    expect(portraitTablet().areaTop).toBeGreaterThan(200);
    const b = desktop();
    expect(b.areaW).toBeCloseTo(SCALE_LAYOUTS.desktop.widthPx, 6);
    expect(b.areaH).toBeCloseTo(SCALE_LAYOUTS.desktop.heightPx, 6);
    expect(b.shrink).toBe(1);
  });

  it("every step's scale is the picture's width over the frame's width from core: a standing object is drawn about as high as the layout says", () => {
    const b = desktop();
    for (const step of TOUR_STEPS) {
      const f = frameFor(step, b.layout.aspect, b.layout.fill);
      const p = placementFor(step, b);
      expect(p.s, step.id).toBeCloseTo(b.areaW / f.widthM, 12);
      if ((step.kind === "height" || step.kind === "altitude" || step.kind === "depth") && f.setBy === "height") {
        expect(step.extentM * p.s, step.id).toBeCloseTo(b.layout.objectPx, 6);
      }
    }
  });

  it("the foot is on the screen at every p on a fine grid, in every layout, and the scale is continuous", () => {
    for (const [id, make] of boxes) {
      const b = make();
      let prev = frameAt(0, b).place.s;
      for (let i = 0; i <= (TOUR_STEPS.length - 1) * 100; i++) {
        const p = i / 100;
        const f = frameAt(p, b);
        expect(f.place.cx, `${id} p=${p}`).toBeGreaterThan(0);
        expect(f.place.cx, `${id} p=${p}`).toBeLessThan(b.w);
        expect(f.place.by, `${id} p=${p}`).toBeGreaterThan(0);
        expect(f.place.by, `${id} p=${p}`).toBeLessThan(b.h);
        // a log zoom changes by a bounded ratio per hundredth of a step (the largest jump is Concorde to the 41 km jump... under a factor of 1.2 per hundredth)
        const ratio = f.place.s / prev;
        expect(ratio, `${id} p=${p}`).toBeGreaterThan(0.8);
        expect(ratio, `${id} p=${p}`).toBeLessThan(1.25);
        prev = f.place.s;
      }
    }
  });

  it("Previous and Next from any step and back return exactly the same frame", () => {
    const b = desktop();
    for (let i = 0; i < TOUR_STEPS.length - 1; i++) {
      const a = frameAt(i, b);
      const there = frameAt(i + 1, b);
      const back = frameAt(i, b);
      expect(back).toEqual(a);
      expect(there.a).toBe(i + 1);
      expect(there.t).toBe(0);
    }
  });

  it("the zoom is a log zoom: half way is the geometric mean of the two scales", () => {
    const b = desktop();
    const sa = frameAt(7, b).place.s;
    const sb = frameAt(8, b).place.s;
    expect(frameAt(7.5, b).place.s).toBeCloseTo(Math.sqrt(sa * sb), 12);
  });

  it("a move takes between 0.8 and 2.8 seconds, longer for a bigger zoom, and none for no move", () => {
    const b = desktop();
    expect(travelSeconds(3, 3, b)).toBe(0);
    for (let i = 0; i < TOUR_STEPS.length - 1; i++) {
      const t = travelSeconds(i, i + 1, b);
      expect(t).toBeGreaterThanOrEqual(0.8);
      expect(t).toBeLessThanOrEqual(2.8);
    }
    expect(travelSeconds(0, 16, b)).toBe(2.8);
  });

  it("the Earth and the Moon sit below the level line: the line touches the disc at its top", () => {
    const b = desktop();
    const earthMoon = TOUR_STEPS.find((s) => s.id === "earth-moon")!;
    const p = placementFor(earthMoon, b);
    // the disc's top is the foot; its bottom is 2 R below, and it fits on the screen
    expect(p.by + 2 * EARTH_R_M * p.s).toBeLessThanOrEqual(b.h);
    expect(p.moonDx).toBeGreaterThan(EARTH_R_M * p.s);
  });
});

describe("A sense of scale: the moving number p", () => {
  const box = desktop();
  const mk = (reduced = false): Mover => new Mover(TOUR_STEPS.length, (a, b) => travelSeconds(a, b, box), () => reduced);

  it("Next animates p to the next whole number with an ease and then reports the arrival once", () => {
    const m = mk();
    const arrived: number[] = [];
    m.onArrive = (i) => arrived.push(i);
    m.moveTo(m.nextWhole(1));
    expect(m.moving).toBe(true);
    let last = 0;
    for (let k = 0; k < 400 && m.moving; k++) {
      m.tick(1 / 60);
      expect(m.p).toBeGreaterThanOrEqual(last - 1e-12);
      last = m.p;
    }
    expect(m.p).toBe(1);
    expect(arrived).toEqual([1]);
  });

  it("a slider drag sets p directly and cancels a move; Previous goes to the whole number below, Next to the one above", () => {
    const m = mk();
    m.moveTo(5);
    m.tick(0.1);
    m.set(7.4);
    expect(m.moving).toBe(false);
    expect(m.p).toBe(7.4);
    expect(m.nextWhole(1)).toBe(8);
    expect(m.nextWhole(-1)).toBe(7);
    m.set(0);
    expect(m.nextWhole(-1)).toBe(0);
    m.set(16);
    expect(m.nextWhole(1)).toBe(16);
  });

  it("with reduced motion there is no travel: p jumps to the whole step", () => {
    const m = mk(true);
    const arrived: number[] = [];
    m.onArrive = (i) => arrived.push(i);
    m.moveTo(9);
    expect(m.p).toBe(9);
    expect(m.moving).toBe(false);
    expect(arrived).toEqual([9]);
  });

  it("with reduced motion the tour still holds about 6 s on every step, then cuts, and ends on the last (SC-2)", () => {
    const m = mk(true);
    const seen: Array<[number, number]> = [];
    m.onArrive = (i) => seen.push([i, Math.round(clock)]);
    let clock = 0;
    m.play();
    for (; clock < 200 && m.playing; clock += 0.1) m.tick(0.1);
    expect(m.p).toBe(16);
    expect(m.playing).toBe(false);
    expect(seen.map((x) => x[0])).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
    for (let i = 1; i < seen.length; i++) expect(seen[i]![1] - seen[i - 1]![1]).toBeGreaterThanOrEqual(6);
  });

  it("the tour holds on a step, moves to the next, stops at the last, and any manual move stops it", () => {
    const m = mk();
    m.play();
    expect(m.playing).toBe(true);
    for (let t = 0; t < TOUR_HOLD_S - 0.1; t += 0.1) m.tick(0.1);
    expect(m.p).toBe(0);
    for (let t = 0; t < 4; t += 0.1) m.tick(0.1);
    expect(m.p).toBe(1);
    m.moveTo(3); // a manual move
    expect(m.playing).toBe(false);
    const end = mk();
    end.set(15);
    end.play();
    for (let t = 0; t < 30; t += 0.1) end.tick(0.1);
    expect(end.p).toBe(16);
    expect(end.playing).toBe(false);
    // from the end, Play starts again at the first step
    end.play();
    expect(end.p).toBe(0);
  });
});

describe("A sense of scale: the drawing's maths", () => {
  it("the drop is the stable form, and agrees with the exact value where the exact form still has its digits", () => {
    for (const x of [1e3, 1e4, 1e5, 1e6, 3e6]) {
      const exact = EARTH_R_M - Math.sqrt(EARTH_R_M * EARTH_R_M - x * x);
      expect(Math.abs(dropM(x) - exact) / exact).toBeLessThan(1e-6);
      expect(dropM(x)).toBeCloseTo(dropAtM(x)!, 9);
    }
    // at 2.6 m the naive form would lose every digit: the stable form gives x^2 / 2R
    expect(dropM(2.6)).toBeCloseTo((2.6 * 2.6) / (2 * EARTH_R_M), 15);
  });

  it("the curve in pixels: invisible for a person, about a pixel at Concorde, about 22 px for the ISS (the desktop picture)", () => {
    const b = desktop();
    const edgePx = (id: string): number => {
      const p = frameAt(TOUR_STEPS.findIndex((s) => s.id === id), b).place;
      const pts = curvePoints(p, b.w);
      // the drop at the picture's edge, half the drawing area from the foot
      const half = b.areaW / 2;
      const at = pts.reduce((best, q) => (Math.abs(q.x - (p.cx + half)) < Math.abs(best.x - (p.cx + half)) ? q : best));
      return at.y - p.by;
    };
    expect(edgePx("person")).toBeLessThan(0.001);
    expect(edgePx("everest")).toBeLessThan(1);
    expect(edgePx("concorde")).toBeGreaterThan(0.5);
    expect(edgePx("concorde")).toBeLessThan(2);
    expect(edgePx("iss")).toBeGreaterThan(18);
    expect(edgePx("iss")).toBeLessThan(26);
  });

  it("the curve is symmetric about the foot and starts at the foot", () => {
    const b = desktop();
    const p = frameAt(13, b).place;
    const pts = curvePoints({ ...p, cx: 500 }, 1000);
    const mid = pts[Math.floor(pts.length / 2)]!;
    expect(Math.abs(mid.x - 500)).toBeLessThan(3);
    expect(Math.abs(mid.y - p.by)).toBeLessThan(0.5);
    expect(pts[0]!.y).toBeCloseTo(pts[pts.length - 1]!.y, 6);
  });

  it("the circle takes over only when the frame is wider than the sphere allows a shallow arc", () => {
    const b = desktop();
    const mode = (id: string): boolean => circleMode(frameAt(TOUR_STEPS.findIndex((s) => s.id === id), b).place, b.w);
    expect(mode("iss")).toBe(false);
    expect(mode("us")).toBe(false);
    expect(mode("earth-moon")).toBe(true);
  });

  it("the scale bar is a round length 90 to 250 px wide, at every step", () => {
    for (const [, make] of boxes) {
      const b = make();
      for (let i = 0; i < TOUR_STEPS.length; i++) {
        const s = frameAt(i, b).place.s;
        const m = scaleBarMetres(s);
        expect(m * s).toBeGreaterThanOrEqual(89);
        expect(m * s).toBeLessThanOrEqual(251);
        const lead = m / 10 ** Math.floor(Math.log10(m));
        expect([1, 2, 5]).toContain(Math.round(lead));
      }
    }
  });

  it("the tour is the core's steps in order, with the optional distance step in it", () => {
    expect(TOUR_STEPS.map((s) => s.id)).toEqual(tourSteps(true).map((s) => s.id));
    expect(TOUR_STEPS).toHaveLength(17);
  });
});
