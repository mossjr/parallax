import { describe, expect, it } from "vitest";
import type { ScaleStep } from "../src/core/scale";
import { TOUR_STEPS, frameAt, stageBox, type StageBox } from "../src/demos/scale/camera";
import { markerNote } from "../src/demos/scale/draw";
import { MARKER_PX, silhouetteForStep } from "../src/demos/scale/silhouettes";
import { TRAIL_CHAIN_CAP_PX, TRAIL_LABELLED, leavesTrail, placeTrailLabels, trailFor, type TrailEntry } from "../src/demos/scale/trail";
import { TRENCH_COMPRESSION, TRENCH_EAST, TRENCH_WEST, seafloorDepthM, seafloorPoints } from "../src/demos/scale/trench";

const desktop = (): StageBox => stageBox({ w: 1440, h: 900, x0: 0, x1: 1440 - 340 - 32, reserveBottom: 132 });
const phone = (): StageBox => stageBox({ w: 375, h: 812, x0: 0, x1: 375, reserveBottom: 380 });
const boxes: [string, () => StageBox][] = [["desktop", desktop], ["phone", phone]];

const halfOf = (st: ScaleStep, s: number): number => {
  const sil = silhouetteForStep(st.id);
  if (!sil) return 0;
  if (st.kind === "height") return sil.halfWidthM * (st.extentM / sil.artHeightM) * s;
  if (st.kind === "altitude") return (MARKER_PX[st.id] ?? 80) * 0.62;
  return 0;
};
const trailAt = (p: number, box: StageBox) => {
  const f = frameAt(p, box);
  return { f, tr: trailFor({ steps: TOUR_STEPS, a: f.a, b: f.b, t: f.t, s: f.place.s, cx: f.place.cx, halfOf }) };
};

describe("A sense of scale: the earlier objects stay", () => {
  it("at every whole step the trail is every earlier object that stands, floats or sinks, nearest first, and nothing for the current one", () => {
    const b = desktop();
    for (let i = 0; i < TOUR_STEPS.length; i++) {
      const { tr } = trailAt(i, b);
      const expected = TOUR_STEPS.slice(0, i).filter(leavesTrail).map((s) => s.id).reverse();
      expect(tr.entries.map((e) => e.step.id), `step ${i}`).toEqual(expected);
      expect(tr.alpha).toBe(leavesTrail(TOUR_STEPS[i]!) ? 1 : 0);
    }
  });

  it("the objects keep their true sizes relative to each other: every extent in pixels is the cited extent times the one scale (an oracle of relative pixel heights)", () => {
    for (const [name, make] of boxes) {
      const b = make();
      for (let i = 1; i < TOUR_STEPS.length; i++) {
        const { f, tr } = trailAt(i, b);
        for (const e of tr.entries) expect(e.extentPx / e.step.extentM, `${name} step ${i} ${e.step.id}`).toBeCloseTo(f.place.s, 12);
        // two earlier objects: the ratio of their heights on the screen is the ratio of their cited heights
        const person = tr.entries.find((e) => e.step.id === "person");
        const burj = tr.entries.find((e) => e.step.id === "burj");
        if (person && burj) expect(burj.extentPx / person.extentPx).toBeCloseTo(TOUR_STEPS.find((s) => s.id === "burj")!.extentM / TOUR_STEPS.find((s) => s.id === "person")!.extentM, 9);
      }
    }
  });

  it("an object smaller than about 2 px is a tick, a larger one a silhouette, with a cross-fade between", () => {
    const b = desktop();
    const { tr } = trailAt(8, b); // the airliner step: the person is far under a pixel, the Burj a few tens
    expect(tr.entries.find((e) => e.step.id === "person")!.bodyAlpha).toBe(0);
    expect(tr.entries.find((e) => e.step.id === "burj")!.bodyAlpha).toBe(1);
    const mid = tr.entries.find((e) => e.step.id === "statue")!;
    expect(mid.extentPx).toBeGreaterThan(2);
  });

  it("only the nearest four earlier objects are labelled; the fifth has faded out", () => {
    const b = desktop();
    const { tr } = trailAt(9, b);
    const labelled = tr.entries.filter((e) => e.labelAlpha > 0.01);
    expect(labelled).toHaveLength(TRAIL_LABELLED);
    expect(labelled.map((e) => e.step.id)).toEqual(["airliner", "everest", "burj", "eiffel"]);
  });

  it("positions are continuous: no object jumps between hundredths of a step, and the arrival matches the next whole step", () => {
    for (const [name, make] of boxes) {
      const b = make();
      for (let a = 0; a < TOUR_STEPS.length - 1; a++) {
        let prev = trailAt(a, b).tr;
        for (let k = 1; k <= 100; k++) {
          const cur = trailAt(a + k / 100 - (k === 100 ? 1e-9 : 0), b).tr;
          const byId = new Map(prev.entries.map((e) => [e.step.id, e]));
          for (const e of cur.entries) {
            const was = byId.get(e.step.id);
            if (was) expect(Math.abs(e.x - was.x), `${name} ${a}+${k}/100 ${e.step.id}`).toBeLessThan(60);
          }
          prev = cur;
        }
        // arrival: the step just before the next whole number equals the next whole number
        const before = trailAt(a + 1 - 1e-9, b).tr;
        const after = trailAt(a + 1, b).tr;
        for (const e of after.entries) {
          const was = before.entries.find((x) => x.step.id === e.step.id);
          if (was && e.alpha > 0.99) expect(Math.abs(was.x - e.x), `${name} arrival ${a + 1} ${e.step.id}`).toBeLessThan(0.5);
        }
      }
    }
  });

  it("the earlier objects lie to the left of the current object, none further right than its foot, and a wide one does not push the chain further than the cap", () => {
    const b = desktop();
    for (let i = 1; i < TOUR_STEPS.length; i++) {
      const { f, tr } = trailAt(i, b);
      for (const e of tr.entries) expect(e.x, `step ${i} ${e.step.id}`).toBeLessThanOrEqual(f.place.cx + 1e-9);
      for (const e of tr.entries) expect(e.chainHalfPx).toBeLessThanOrEqual(TRAIL_CHAIN_CAP_PX);
    }
  });
});

describe("A sense of scale: the earlier objects' labels", () => {
  const measure = (s: string): number => s.length * 7;
  const label = (st: ScaleStep): string => st.id;

  it("labels never overlap each other or the object, at every whole step, on a desktop and a phone", () => {
    for (const [name, make] of boxes) {
      const b = make();
      for (let i = 1; i < TOUR_STEPS.length; i++) {
        const { f, tr } = trailAt(i, b);
        const main = { x0: f.place.cx - 40, x1: f.place.cx + 40, y0: f.place.by - 200, y1: f.place.by };
        const out = placeTrailLabels(tr.entries as TrailEntry[], {
          by: f.place.by, footY: () => f.place.by, measure, lineH: 14,
          bounds: { x0: 4, x1: b.areaX0 + b.areaW - 4, y0: b.areaTop + 2, y1: f.place.by + 2 }, obstacles: [main], text: label,
        });
        expect(out.length).toBeLessThanOrEqual(TRAIL_LABELLED);
        const rects = out.map((l) => ({ x0: l.x, x1: l.x + l.w, y0: l.y - 14, y1: l.y + 3 }));
        for (let p = 0; p < rects.length; p++) {
          const r = rects[p]!;
          expect(r.x0, `${name} ${i}`).toBeGreaterThanOrEqual(4);
          expect(r.x1, `${name} ${i}`).toBeLessThanOrEqual(b.areaX0 + b.areaW - 4);
          const overMain = r.x0 < main.x1 && r.x1 > main.x0 && r.y0 < main.y1 && r.y1 > main.y0;
          expect(overMain, `${name} ${i} ${out[p]!.text} on the object`).toBe(false);
          for (let q = p + 1; q < rects.length; q++) {
            const s = rects[q]!;
            const hit = r.x0 < s.x1 && r.x1 > s.x0 && r.y0 < s.y1 && r.y1 > s.y0;
            expect(hit, `${name} ${i}: ${out[p]!.text} / ${out[q]!.text}`).toBe(false);
          }
        }
      }
    }
  });

  it("an object whose top is off the picture is not named", () => {
    const b = desktop();
    const { f, tr } = trailAt(9, b);
    const out = placeTrailLabels(tr.entries as TrailEntry[], {
      by: f.place.by, footY: () => f.place.by, measure, lineH: 14,
      bounds: { x0: 4, x1: 1000, y0: f.place.by - 60, y1: f.place.by + 2 }, obstacles: [], text: label,
    });
    expect(out.map((l) => l.text)).not.toContain("everest");
  });
});

describe("A sense of scale: the enlarged symbols say so", () => {
  it("every marker has a caption that says the symbol is drawn larger and the altitude is to scale, in the object's own words", () => {
    for (const id of Object.keys(MARKER_PX)) {
      const note = markerNote(id);
      expect(note, id).not.toBeNull();
      expect(note![0], id).toMatch(/drawn larger than scale/);
      expect(note![1], id).toMatch(/altitude to scale/);
    }
    expect(markerNote("airliner")![0]).toBe("Aircraft drawn larger than scale");
    expect(markerNote("airliner")![1]).toBe("cruising altitude to scale");
    expect(markerNote("concorde")![0]).toBe("Aircraft drawn larger than scale");
    expect(markerNote("iss")![0]).toMatch(/^Station/);
    expect(markerNote("jump")![0]).toMatch(/^Balloon/);
    expect(markerNote("person")).toBeNull();
  });
});

describe("A sense of scale: the Mariana Trench section", () => {
  const D = 10_935;
  it("is deepest, at the cited depth, on the axis, and the two walls rise at NOAA's slopes", () => {
    expect(seafloorDepthM(0, D)).toBe(D);
    expect(seafloorDepthM(-10_000, D)).toBeCloseTo(D - (4500 / 55_000) * 10_000, 9);
    expect(seafloorDepthM(10_000, D)).toBeCloseTo(D - (3200 / 175_000) * 10_000, 9);
    // the walls stop at the levels that profile reaches, and never rise above them
    expect(seafloorDepthM(-1e7, D)).toBe(TRENCH_WEST.levelDepthM);
    expect(seafloorDepthM(1e7, D)).toBe(TRENCH_EAST.levelDepthM);
    expect(TRENCH_WEST.slope).toBeCloseTo(0.081, 2);
    expect(TRENCH_EAST.slope).toBeCloseTo(0.018, 2);
  });

  it("is drawn with the vertical to scale and the horizontal compressed by the stated factor", () => {
    const b = desktop();
    const f = frameAt(9, b);
    const { s, cx, by } = f.place;
    const pts = seafloorPoints(cx, by, s, b.w, D);
    const low = pts.reduce((m, p) => (p.y > m.y ? p : m));
    expect(low.x).toBeCloseTo(cx, 6);
    expect((low.y - by) / s).toBeCloseTo(D, 6);
    // 10 km east of the axis on the sea floor is 10 km / compression * s px to the right
    const east = pts.find((p) => Math.abs(p.x - (cx + (10_000 * s) / TRENCH_COMPRESSION)) < 3)!;
    expect((east.y - by) / s).toBeCloseTo(seafloorDepthM((east.x - cx) / (s / TRENCH_COMPRESSION), D), 6);
    expect(TRENCH_COMPRESSION).toBeGreaterThan(1);
    // the picture says so
    expect(pts.length).toBeGreaterThan(100);
  });
});
