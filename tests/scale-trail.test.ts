import { describe, expect, it } from "vitest";
import type { ScaleStep } from "../src/core/scale";
import { TOUR_STEPS, frameAt, stageBox, type StageBox } from "../src/demos/scale/camera";
import { dropM, markerNote } from "../src/demos/scale/draw";
import { MARKER_PX, silhouetteForStep } from "../src/demos/scale/silhouettes";
import { SHORT_NAME, TRAIL_EDGE_PX, TRAIL_GAP_PX, TRAIL_LABELLED, labelAlphas, leavesTrail, previousOf, trailFor, trailOnFrame } from "../src/demos/scale/trail";
import { TRENCH_COMPRESSION, TRENCH_PROFILE, TRENCH_SPAN_M, TRENCH_XY, trenchCutPoints, trenchDepthAt, trenchWallSlopesDeg } from "../src/demos/scale/trench";

const desktop = (): StageBox => stageBox({ w: 1440, h: 900, x0: 0, x1: 1440 - 340 - 32, reserveBottom: 132 });
const phone = (): StageBox => stageBox({ w: 375, h: 812, x0: 0, x1: 375, reserveBottom: 380 });
const boxes: [string, () => StageBox, boolean][] = [["desktop", desktop, false], ["phone", phone, true]];

const frontHalf = (st: ScaleStep, s: number): number => {
  const sil = silhouetteForStep(st.id);
  if (!sil) return 0;
  if (st.kind === "height") return sil.halfWidthM * (st.extentM / sil.artHeightM) * s;
  if (st.kind === "altitude") return (MARKER_PX[st.id] ?? 80) * 0.62;
  return 0;
};
const ownHalf = (st: ScaleStep, s: number): number => {
  const sil = silhouetteForStep(st.id);
  return st.kind === "height" && sil ? sil.halfWidthM * (st.extentM / sil.artHeightM) * s : 0;
};
const labelW = (st: ScaleStep): number => (SHORT_NAME[st.id] ?? st.label).length * 7 + 8;
const trailAt = (p: number, box: StageBox, compact = false) => {
  const f = frameAt(p, box);
  return { f, tr: trailFor({ steps: TOUR_STEPS, a: f.a, b: f.b, t: f.t, s: f.place.s, cx: f.place.cx, areaX0: box.areaX0, compact, frontHalf, ownHalf, labelW }) };
};

describe("A sense of scale: the earlier objects stay (Aditya's rules)", () => {
  it("rule 1: every earlier object is at the current scale: its height in pixels is its cited height times s, so the ratio of two is the ratio of the cited heights", () => {
    for (const [name, make, compact] of boxes) {
      const b = make();
      for (let i = 1; i < TOUR_STEPS.length; i++) {
        const { f, tr } = trailAt(i, b, compact);
        for (const e of tr.entries) expect(e.extentPx / e.step.extentM, `${name} step ${i} ${e.step.id}`).toBeCloseTo(f.place.s, 12);
        const person = tr.entries.find((e) => e.step.id === "person");
        const burj = tr.entries.find((e) => e.step.id === "burj");
        if (person && burj) expect(burj.extentPx / person.extentPx).toBeCloseTo(TOUR_STEPS.find((s) => s.id === "burj")!.extentM / TOUR_STEPS.find((s) => s.id === "person")!.extentM, 9);
      }
    }
  });

  it("rule 2: nearest first, right to left, exactly 12 px between neighbours, no overlap; the Karman line takes no slot", () => {
    for (const [name, make, compact] of boxes) {
      const b = make();
      for (let i = 1; i < TOUR_STEPS.length; i++) {
        const { f, tr } = trailAt(i, b, compact);
        const slots = tr.entries.filter((e) => e.x !== null);
        // the order is the tour's, nearest (the step just before) first
        const order = slots.map((e) => e.index);
        expect([...order].sort((p, q) => q - p), `${name} step ${i}`).toEqual(order);
        let edge = frontHalf(TOUR_STEPS[i]!, f.place.s);
        edge = f.place.cx - (trailOnFrame(TOUR_STEPS[i]!) ? edge : 0) - TRAIL_GAP_PX;
        for (const e of slots) {
          expect(e.x! + e.slotPx / 2, `${name} step ${i} ${e.step.id}`).toBeCloseTo(edge, 6);
          edge -= e.slotPx + TRAIL_GAP_PX;
        }
        expect(tr.entries.filter((e) => e.kind === "line").every((e) => e.x === null && e.slotPx === 0)).toBe(true);
      }
    }
  });

  it("rule 3: under 2 px tall a silhouette is a tick; at least 2 px is a silhouette", () => {
    // at the Burj (step 7) the person is a tick and the tree a silhouette; at every step a silhouette is a tick exactly when it is under 2 px
    const { tr } = trailAt(6, desktop());
    expect(tr.entries.find((e) => e.step.id === "person")!.tick).toBe(true);
    expect(tr.entries.find((e) => e.step.id === "eiffel")!.tick).toBe(false);
    for (let i = 1; i < TOUR_STEPS.length; i++) for (const e of trailAt(i, desktop()).tr.entries.filter((x) => x.kind === "up")) expect(e.tick, `${i} ${e.step.id}`).toBe(e.extentPx < 2);
  });

  it("rule 5: the last four earlier objects are labelled, the fifth is not; a zoom fades the fifth out as the next arrives", () => {
    const steps = TOUR_STEPS;
    const at = labelAlphas(steps, 9, 1);
    const ids = previousOf(steps, 9).map((j) => steps[j]!.id);
    expect(ids.slice(0, 4).map((id) => at.get(steps.findIndex((s) => s.id === id)))).toEqual([1, 1, 1, 1]);
    expect(at.get(steps.findIndex((s) => s.id === ids[4]))).toBe(0);
    // wherever four or more are placed, exactly four are labelled
    for (let i = 1; i < TOUR_STEPS.length; i++) {
      const { tr } = trailAt(i, desktop());
      const placed = tr.entries.filter((e) => e.kind !== "line").length;
      const named = tr.entries.filter((e) => e.kind !== "line" && e.labelAlpha > 0.01).length;
      expect(named, `step ${i}`).toBeLessThanOrEqual(Math.min(TRAIL_LABELLED, placed));
    }
    expect(trailAt(6, desktop()).tr.entries.filter((e) => e.labelAlpha > 0.01)).toHaveLength(TRAIL_LABELLED);
    // half way from step 8 to 9 the fifth label is half faded, and the leaving object's label is half in
    const mid = labelAlphas(steps, 9, 0.5);
    expect(mid.get(8)).toBeCloseTo(0.5, 9);
    expect(mid.get(previousOf(steps, 9)[4]!)).toBeCloseTo(0.5, 9);
  });

  it("rule 6: placement stops 40 px from the left edge, and what did not fit is counted (placed + not shown is every earlier object that has a slot)", () => {
    for (const [name, make, compact] of boxes) {
      const b = make();
      for (let i = 1; i < TOUR_STEPS.length; i++) {
        const { tr } = trailAt(i, b, compact);
        const withSlot = previousOf(TOUR_STEPS, i).filter((j) => !(TOUR_STEPS[j]!.kind === "altitude" && !(j in { 8: 1, 10: 1, 11: 1, 13: 1 }) && TOUR_STEPS[j]!.id === "karman"));
        const placed = tr.entries.filter((e) => e.x !== null).length;
        expect(placed + tr.dropped, `${name} step ${i}`).toBe(withSlot.length);
        for (const e of tr.entries.filter((x) => x.x !== null)) expect(e.x! + e.slotPx / 2, `${name} step ${i} ${e.step.id}`).toBeGreaterThanOrEqual(b.areaX0 + TRAIL_EDGE_PX);
      }
    }
  });

  it("rule 7: no trail on the trench cut, the United States, the Earth and Moon, or the Moon's distance; the frames either side of a whole step fade it", () => {
    const b = desktop();
    for (let i = 0; i < TOUR_STEPS.length; i++) {
      const st = TOUR_STEPS[i]!;
      expect(trailAt(i, b).tr.alpha, st.id).toBe(trailOnFrame(st) ? 1 : 0);
    }
    for (const id of ["trench", "us", "earth-moon", "earth-moon-distance"]) expect(trailOnFrame(TOUR_STEPS.find((s) => s.id === id)!), id).toBe(false);
    expect(trailAt(8.5, b).tr.alpha).toBeCloseTo(0.5, 9); // between the airliner and the trench
    expect(leavesTrail(TOUR_STEPS.find((s) => s.id === "trench")!)).toBe(true); // the trench is left behind as a bar once the tour is past it
  });

  it("rule 8: the leaving object slides from the centre (the slide runs to 62% of the move); positions are continuous and the arrival matches the next whole step", () => {
    for (const [name, make, compact] of boxes) {
      const b = make();
      for (let a = 0; a < TOUR_STEPS.length - 1; a++) {
        const start = trailAt(a, b, compact).f.place.cx;
        if (leavesTrail(TOUR_STEPS[a]!) && trailAt(a + 0.01, b, compact).tr.entries.some((e) => e.index === a && e.x !== null)) {
          expect(Math.abs(trailAt(a + 0.001, b, compact).tr.entries.find((e) => e.index === a)!.x! - start), `${name} ${a}`).toBeLessThan(6);
        }
        let prev = trailAt(a, b, compact).tr;
        for (let k = 1; k <= 100; k++) {
          const cur = trailAt(a + k / 100 - (k === 100 ? 1e-9 : 0), b, compact).tr;
          for (const e of cur.entries) {
            const was = prev.entries.find((x) => x.index === e.index);
            if (was && was.x !== null && e.x !== null) expect(Math.abs(e.x - was.x), `${name} ${a}+${k}/100 ${e.step.id}`).toBeLessThan(160);
          }
          prev = cur;
        }
        const before = trailAt(a + 1 - 1e-9, b, compact).tr;
        const after = trailAt(a + 1, b, compact).tr;
        for (const e of after.entries) {
          const was = before.entries.find((x) => x.index === e.index);
          if (was && was.x !== null && e.x !== null && Math.abs(was.slotPx - e.slotPx) < 1) expect(Math.abs(was.x - e.x), `${name} arrival ${a + 1} ${e.step.id}`).toBeLessThan(1);
        }
      }
    }
  });
});

describe("A sense of scale: the enlarged symbols say so", () => {
  it("every marker has a caption that says the symbol is drawn larger and the altitude is to scale, in the object's own words (Aditya's wording)", () => {
    for (const id of Object.keys(MARKER_PX)) {
      const note = markerNote(id);
      expect(note, id).not.toBeNull();
      expect(note![0], id).toMatch(/drawn larger than scale/);
      expect(note![1], id).toMatch(/altitude to scale/);
    }
    expect(markerNote("airliner")).toEqual(["Aircraft drawn larger than scale", "cruising altitude to scale"]);
    expect(markerNote("concorde")).toEqual(["Aircraft drawn larger than scale", "cruising altitude to scale"]);
    expect(markerNote("jump")).toEqual(["Balloon and capsule drawn larger than scale", "altitude to scale"]);
    expect(markerNote("iss")).toEqual(["Station drawn larger than scale", "altitude to scale"]);
    expect(markerNote("person")).toBeNull();
  });
});

describe("A sense of scale: the Mariana Trench cut (GEBCO_2020 profile)", () => {
  it("is the 112-point profile along 142.592 E, unedited: its lowest sample is 10,927 m at the Deep, 8 m above the cited 10,935 m", () => {
    expect(TRENCH_PROFILE).toHaveLength(112);
    expect(TRENCH_PROFILE[0]).toEqual([10.2, -4615]);
    expect(TRENCH_PROFILE[TRENCH_PROFILE.length - 1]).toEqual([12.5, -3906]);
    const low = TRENCH_XY.reduce((m, p) => (p.d > m.d ? p : m));
    expect(low.d).toBe(10_927);
    expect(Math.abs(low.x)).toBeLessThan(1);
    expect(10_935 - low.d).toBe(8);
  });

  it("is south on the left: x grows with latitude, 111.195 km a degree, and the span is the whole profile", () => {
    expect(TRENCH_XY[0]!.x).toBeLessThan(0);
    expect(TRENCH_XY[TRENCH_XY.length - 1]!.x).toBeGreaterThan(0);
    expect(TRENCH_XY[10]!.x - TRENCH_XY[9]!.x).toBeCloseTo(0.05 * 111_195, -1);
    expect(TRENCH_SPAN_M[1] - TRENCH_SPAN_M[0]).toBeCloseTo(2.3 * 111_195, -1);
    expect(trenchDepthAt(TRENCH_SPAN_M[0] - 1)).toBeNull();
  });

  it("the wall slopes are computed from the profile: about 5.8 degrees south and 8.4 north over 44.5 km (Aditya's figures)", () => {
    const [south, north] = trenchWallSlopesDeg();
    expect(south).toBeCloseTo(5.8, 1);
    expect(north).toBeCloseTo(8.4, 1);
  });

  it("is drawn with depth to scale and the ground distance compressed by 8: px x = (lat - 11.37) x 111,195 x s / 8, y = surface(x) + depth x s", () => {
    const b = desktop();
    const f = frameAt(9, b);
    const { s, cx, by } = f.place;
    const pts = trenchCutPoints(cx, by, s, b.w, dropM);
    expect(TRENCH_COMPRESSION).toBe(8);
    for (const [i, p] of TRENCH_XY.entries()) {
      const q = pts.find((z) => Math.abs(z.x - (cx + (p.x * s) / 8)) < 1e-6 && Math.abs(z.d - p.d) < 1e-9)!;
      expect(q, `point ${i}`).toBeDefined();
      expect(q.y).toBeCloseTo(by + (dropM(p.x) + p.d) * s, 6);
    }
    // the profile's own lat-to-px mapping, for the Deep's neighbour
    const lat = TRENCH_PROFILE[60]![0];
    const px = cx + ((lat - 11.37) * 111_195 * s) / 8;
    expect(pts.some((z) => Math.abs(z.x - px) < 0.01)).toBe(true);
    // the sea surface falls at each edge of the profile because the curve is taken over the compressed distance: about 1 km on each side
    expect(dropM(TRENCH_SPAN_M[0])).toBeGreaterThan(900);
    expect(dropM(TRENCH_SPAN_M[0])).toBeLessThan(1400);
    // the floor covers the whole width of the picture (it runs level past the ends of the profile where the profile is shorter)
    expect(pts[0]!.x).toBeLessThanOrEqual(0);
    expect(pts[pts.length - 1]!.x).toBeGreaterThanOrEqual(b.w);
  });
});
