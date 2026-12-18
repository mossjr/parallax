// Demo 7, "A sense of scale": the steps, their cited sizes, the frame of each step, and the facts on its card. Core only.
// The oracle is written separately from scale.ts: the horizon quantities come from the triangle eye - Earth's centre - horizon point (R, R + h, tangent), not from horizon.ts.
import { describe, expect, it } from "vitest";
import {
  DEFAULT_ASPECT, FRAME_FILL, MOON_DIAMETER_M, SCALE_LAYOUTS, WIDE_OBJECT_MAX_FRACTION, layoutOf, REFRACTION_NOTE_MAX_HEIGHT_M, SCALE_STEPS, allScaleFacts, dropAtM, dropPixels, frameFor, interpolateFrameHeightM, lengthText, quantityText, scaleFacts,
  scaleStepById, spanScreenWidthM, tourSteps,
} from "./scale";
import { SCALE_CLAIMS, SCALE_SOURCES } from "./scale-sources";
import { CLAIMS, SOURCES, SOURCES_REVIEWED, sourceById } from "./sources";

const R = 6_371_008.8; // the IUGG mean radius, metres: the sphere every demo uses
const D = Math.PI / 180;
const FT = 0.3048;
const MILE = 1609.344;
const claimOf = (id: string) => CLAIMS.find((c) => c.id === id)!;
const step = (id: string) => scaleStepById(id)!;

describe("the steps and their cited sizes", () => {
  it("the 16 steps of the brief (the Statue of Liberty before the tree, so each step is taller than the last), plus the optional distance frame", () => {
    expect(SCALE_STEPS.map((s) => s.id)).toEqual([
      "person", "car", "bus", "statue", "tree", "eiffel", "burj", "everest", "airliner", "trench", "concorde", "jump", "karman", "iss", "us", "earth-moon", "earth-moon-distance",
    ]);
    expect(tourSteps()).toHaveLength(16);
    expect(tourSteps(true)).toHaveLength(17);
    expect(SCALE_STEPS.filter((s) => s.optional).map((s) => s.id)).toEqual(["earth-moon-distance"]);
    expect(new Set(SCALE_STEPS.map((s) => s.id)).size).toBe(SCALE_STEPS.length);
  });

  it("every step's size is its first claim's value, in metres, and every claim has a source, a short quote, a locator and a date", () => {
    for (const s of SCALE_STEPS) {
      expect(s.claimIds.length, s.id).toBeGreaterThan(0);
      for (const id of s.claimIds) {
        const c = claimOf(id);
        expect(c, `${s.id} ${id}`).toBeDefined();
        expect(c.sourceIds.length, id).toBeGreaterThan(0);
        for (const sid of c.sourceIds) {
          const src = sourceById(sid);
          expect(src, `${id} ${sid}`).toBeDefined();
          expect(src!.url, sid).toMatch(/^https:\/\//);
          expect(src!.retrieved, sid).toMatch(/^\d{4}-\d{2}-\d{2}$/);
          expect(src!.retrieved <= SOURCES_REVIEWED, sid).toBe(true);
        }
      }
    }
    for (const c of SCALE_CLAIMS) {
      expect(c.quote, c.id).toBeTruthy();
      expect(c.quote!.split(/\s+/).length, `${c.id} quote length`).toBeLessThan(25);
      expect(c.locator, c.id).toBeTruthy();
      expect(c.demos, c.id).toEqual(["scale"]);
      if (c.value !== undefined) expect(c.value, c.id).toBeGreaterThan(0); // a citation or a licence claim has no number
    }
    for (const s of SCALE_SOURCES) expect(SOURCES.find((x) => x.id === s.id), s.id).toBeDefined();
  });

  it("each size is the figure on its page, converted with the exact definitions where the page uses feet or miles", () => {
    expect(step("person").extentM).toBeCloseTo(68.9 * 0.0254, 2); // 1.75 m, as in Over the horizon
    expect(step("car").extentM).toBe(1.435);
    expect(step("bus").extentM).toBe(4.42);
    expect(step("tree").extentM).toBeCloseTo(379 * FT, 9);
    expect(step("statue").extentM).toBe(92.99);
    expect(step("eiffel").extentM).toBe(330);
    expect(step("burj").extentM).toBe(828);
    expect(step("everest").extentM).toBe(8848.86);
    expect(step("airliner").extentM).toBeCloseTo(35_000 * FT, 9);
    expect(step("airliner").extentM).toBeCloseTo(10_668, 6);
    expect(step("trench").extentM).toBe(10_935);
    expect(step("concorde").extentM).toBeCloseTo(60_000 * FT, 9);
    expect(step("concorde").extentM).toBeCloseTo(18_288, 6);
    expect(step("jump").extentM).toBe(41_422);
    expect(claimOf("scale.jump.baumgartner").value).toBe(38_969.4);
    expect(step("karman").extentM).toBe(100_000);
    expect(step("iss").extentM).toBeCloseTo(250 * MILE, 6);
    expect(step("us").extentM).toBeCloseTo(2892 * MILE, 3);
    expect(step("us").extentM / 1000).toBeCloseTo(4654.2, 1);
  });

  it("the Earth-Moon steps use the registered Earth and Moon figures: radii 6,371.0088 and 1,737.4 km, distance 384,400 km", () => {
    expect(claimOf("globe.earth.mean").value).toBeCloseTo(6371.0088, 6);
    expect(step("earth-moon").extentM).toBeCloseTo(2 * 6_371_008.8 + 2 * 1_737_400, 3);
    expect(step("earth-moon-distance").extentM).toBeCloseTo(384_400_000 + 6_371_008.8 + 1_737_400, 3);
  });

  it("from the car on, every step zooms out (the car, 1.435 m, is a little lower than the person, 1.75 m, so the first move is a slight zoom in)", () => {
    const steps = tourSteps(true);
    const h = steps.map((s) => frameFor(s).heightM);
    expect(h[1]!).toBeLessThan(h[0]!);
    for (let i = 2; i < h.length; i++) expect(h[i]!, steps[i]!.id).toBeGreaterThan(h[i - 1]!);
  });
});

describe("the frame", () => {
  it("stand-in frame (16:9, fill 0.5): a standing object fills half the height unless a cited width widens the frame; a span or the two bodies take 0.86 of the width; width = aspect x height", () => {
    for (const s of SCALE_STEPS) {
      const f = frameFor(s);
      expect(f.fill).toBe(FRAME_FILL);
      expect(f.aspect).toBe(DEFAULT_ASPECT);
      expect(f.widthM / f.heightM, s.id).toBeCloseTo(DEFAULT_ASPECT, 12);
      expect(f.halfWidthM).toBeCloseTo(f.widthM / 2, 12);
      if (s.kind === "span") expect(spanScreenWidthM(s.extentM) / f.widthM).toBeCloseTo(WIDE_OBJECT_MAX_FRACTION, 12);
      else if (s.kind === "bodies") expect(s.extentM / f.widthM).toBeCloseTo(WIDE_OBJECT_MAX_FRACTION, 12);
      else if (f.setBy === "height") expect(s.extentM / f.heightM, s.id).toBeCloseTo(FRAME_FILL, 12);
      else expect(s.widthM! / f.widthM, s.id).toBeCloseTo(WIDE_OBJECT_MAX_FRACTION, 12);
    }
  });
  it("another stage shape or fill changes the frame as asked, and bad input falls back", () => {
    const e = step("everest");
    expect(frameFor(e, 1).widthM).toBeCloseTo(frameFor(e, 1).heightM, 12);
    expect(frameFor(e, 0.5625).widthM / frameFor(e, 0.5625).heightM).toBeCloseTo(0.5625, 12);
    expect(frameFor(e, 16 / 9, 0.25).heightM).toBeCloseTo(e.extentM / 0.25, 9);
    expect(frameFor(e, Number.NaN, -1).heightM).toBeCloseTo(e.extentM / FRAME_FILL, 9);
  });
  it("a span's screen width is the chord's projection: 2 R sin(W / 2R), a little under the arc", () => {
    const us = step("us").extentM;
    expect(spanScreenWidthM(us)).toBeCloseTo(2 * R * Math.sin(us / (2 * R)), 0);
    expect(spanScreenWidthM(us)).toBeLessThan(us);
    expect(spanScreenWidthM(1000)).toBeCloseTo(1000, 3);
  });
  it("log zoom: the ends are the two frames and the middle is the geometric mean, so the zoom is even", () => {
    const a = frameFor(step("person"));
    const b = frameFor(step("car"));
    expect(interpolateFrameHeightM(a, b, 0)).toBeCloseTo(a.heightM, 12);
    expect(interpolateFrameHeightM(a, b, 1)).toBeCloseTo(b.heightM, 12);
    expect(interpolateFrameHeightM(a, b, 0.5)).toBeCloseTo(Math.sqrt(a.heightM * b.heightM), 12);
    expect(interpolateFrameHeightM(a, b, -3)).toBeCloseTo(a.heightM, 12);
    expect(interpolateFrameHeightM(a, b, 9)).toBeCloseTo(b.heightM, 12);
    const first = frameFor(step("person"));
    const last = frameFor(step("earth-moon"));
    let prev = 0;
    for (let i = 0; i <= 100; i++) {
      const v = interpolateFrameHeightM(first, last, i / 100);
      expect(v).toBeGreaterThan(prev);
      prev = v;
    }
  });
});

describe("the picture's size is the layout's (ARCHITECTURE 6.9.2, D52)", () => {
  const LAYOUTS = ["desktop", "tablet", "phone"] as const;
  it("the three layouts: desktop 1064 x 632 with a 400 px object, tablet 820 x 514 with 360 px, phone 390 x 394 with 210 px", () => {
    expect(SCALE_LAYOUTS.desktop).toMatchObject({ widthPx: 1064, heightPx: 632, objectPx: 400 });
    expect(SCALE_LAYOUTS.tablet).toMatchObject({ widthPx: 820, heightPx: 514, objectPx: 360 });
    expect(SCALE_LAYOUTS.phone).toMatchObject({ widthPx: 390, heightPx: 394, objectPx: 210 });
    expect(layoutOf("desktop").aspect).toBeCloseTo(1.684, 3);
    expect(layoutOf("desktop").fill).toBeCloseTo(0.633, 3);
    expect(layoutOf("tablet").aspect).toBeCloseTo(1.595, 3);
    expect(layoutOf("tablet").fill).toBeCloseTo(0.7, 3);
    expect(layoutOf("phone").aspect).toBeCloseTo(0.99, 3);
    expect(layoutOf("phone").fill).toBeCloseTo(0.533, 3);
  });
  it("scaleFacts takes a layout (or aspect and fill, which override it); the frame is the layout's drawing area", () => {
    for (const id of LAYOUTS) {
      const L = SCALE_LAYOUTS[id];
      const f = scaleFacts("everest", { layout: id });
      expect(f.frame.aspect).toBeCloseTo(L.aspect, 12);
      expect(f.frame.fill).toBeCloseTo(L.fill, 12);
      expect(f.frame.heightM).toBeCloseTo(8848.86 / L.fill, 6);
      expect(f.frame.widthM / f.frame.heightM).toBeCloseTo(L.aspect, 12);
      // at the layout's pixel size the object is objectPx high
      expect((f.sizeM / f.frame.heightM) * L.heightPx).toBeCloseTo(L.objectPx, 6);
    }
    expect(scaleFacts("everest", { layout: "phone", fill: 0.5 }).frame.fill).toBe(0.5);
    expect(scaleFacts("everest").frame.fill).toBe(FRAME_FILL); // the documented stand-in
  });
  it("Vikram's checks on the desktop layout: the ISS at 402.3 km falls about 22.5 km at the frame's edge (Aditya's 420 km: 24.5 km), Everest about 11 m, half a pixel", () => {
    const iss = scaleFacts("iss", { layout: "desktop" });
    expect(iss.dropAtEdgeM! / 1000).toBeCloseTo(22.5, 1);
    const L = SCALE_LAYOUTS.desktop;
    const at420 = frameFor({ ...step("iss"), extentM: 420_000 }, L.aspect, L.fill);
    expect(dropAtM(at420.halfWidthM)! / 1000).toBeCloseTo(24.5, 1);
    const ev = scaleFacts("everest", { layout: "desktop" });
    expect(ev.dropAtEdgeM!).toBeCloseTo(10.9, 1);
    expect(dropPixels(ev.dropAtEdgeM!, ev.frame, L.heightPx)).toBeCloseTo(0.5, 1);
  });
  it("a cited width may widen the frame: the car's length (4.63 m) and the bus's (11.232 m); the car widens it on every layout, the bus where the height rule is narrower than its length / 0.86", () => {
    expect(step("car").widthM).toBe(4.63);
    expect(step("bus").widthM).toBe(11.232);
    for (const id of LAYOUTS) {
      const L = SCALE_LAYOUTS[id];
      for (const sid of ["car", "bus"]) {
        const s = step(sid);
        const f = scaleFacts(sid, { layout: id }).frame;
        const byHeight = (s.extentM / L.fill) * L.aspect;
        if (s.widthM! / byHeight > WIDE_OBJECT_MAX_FRACTION) {
          expect(f.setBy, `${sid} ${id}`).toBe("width");
          expect(s.widthM! / f.widthM, `${sid} ${id}`).toBeCloseTo(WIDE_OBJECT_MAX_FRACTION, 12);
        } else {
          expect(f.setBy, `${sid} ${id}`).toBe("height");
          expect(f.widthM, `${sid} ${id}`).toBeCloseTo(byHeight, 9);
        }
        expect(s.widthM! / f.widthM, `${sid} ${id}`).toBeLessThanOrEqual(WIDE_OBJECT_MAX_FRACTION + 1e-12);
      }
    }
    expect(scaleFacts("car", { layout: "desktop" }).frame.setBy).toBe("width");
    expect(scaleFacts("car", { layout: "desktop" }).frame.widthM).toBeCloseTo(4.63 / 0.86, 9);
    expect(scaleFacts("bus", { layout: "desktop" }).frame.setBy).toBe("width");
    expect(scaleFacts("bus", { layout: "desktop" }).frame.widthM).toBeCloseTo(11.232 / 0.86, 9);
  });
  it("a width that is only the art's does not change the frame: no other standing step carries a width, so Everest, the tree and the towers are set by height alone", () => {
    const withWidth = SCALE_STEPS.filter((s) => s.widthM !== undefined).map((s) => s.id);
    expect(withWidth).toEqual(["car", "bus"]);
    for (const id of ["person", "statue", "tree", "eiffel", "burj", "everest", "airliner", "trench", "concorde", "jump", "karman", "iss"]) {
      for (const lay of LAYOUTS) {
        const f = scaleFacts(id, { layout: lay }).frame;
        expect(f.setBy, `${id} ${lay}`).toBe("height");
        expect(f.heightM, `${id} ${lay}`).toBeCloseTo(step(id).extentM / SCALE_LAYOUTS[lay].fill, 6);
      }
    }
  });
  it("the widths that widen the frame are cited claims with a source and a quote", () => {
    for (const s of SCALE_STEPS.filter((x) => x.widthM !== undefined)) {
      const c = claimOf(s.widthClaimId!);
      expect(c.value).toBe(s.widthM);
      expect(c.sourceIds.length).toBeGreaterThan(0);
      expect(c.quote!.split(/\s+/).length).toBeLessThan(25);
    }
  });
  it("the United States' arc and the Earth-Moon pair take 0.86 of the width on every layout; the Moon's diameter is 3,474.8 km, shown as 3,475 km", () => {
    for (const lay of LAYOUTS) {
      expect(spanScreenWidthM(step("us").extentM) / scaleFacts("us", { layout: lay }).frame.widthM).toBeCloseTo(0.86, 12);
      expect(step("earth-moon").extentM / scaleFacts("earth-moon", { layout: lay }).frame.widthM).toBeCloseTo(0.86, 12);
    }
    expect(scaleFacts("earth-moon", { layout: "desktop" }).frame.widthM / 1000).toBeCloseTo(18_857, -1);
    expect(MOON_DIAMETER_M).toBeCloseTo(3_474_800, 6);
    expect(lengthText(MOON_DIAMETER_M)).toBe("3,475 km");
  });
  it("from the car on, every step zooms out on every layout (the first move, person to car, depends on the layout)", () => {
    for (const lay of LAYOUTS) {
      const steps = tourSteps(true);
      const h = steps.map((s) => scaleFacts(s.id, { layout: lay }).frame.heightM);
      for (let i = 2; i < h.length; i++) expect(h[i]!, `${steps[i]!.id} ${lay}`).toBeGreaterThan(h[i - 1]!);
    }
  });
  it("the card says what it refers to: 'in this picture, W wide', in the layout's own frame", () => {
    expect(scaleFacts("iss", { layout: "desktop" }).pictureWidth.text).toBe("in this picture, 1,070 km wide");
    expect(scaleFacts("person", { layout: "desktop" }).pictureWidth.text).toBe("in this picture, 4.655 m wide");
    expect(scaleFacts("iss", { layout: "phone" }).pictureWidth.text).not.toBe(scaleFacts("iss", { layout: "desktop" }).pictureWidth.text);
    expect(scaleFacts("us", { layout: "desktop" }).pictureWidth.quantities.w!.value).toBeCloseTo(scaleFacts("us", { layout: "desktop" }).frame.widthM, 6);
    for (const f of allScaleFacts({ layout: "tablet" })) expect(f.pictureWidth.text, f.step.id).toMatch(/^in this picture, .+ wide$/);
  });
});

describe("the drop of the curve", () => {
  it("is R - sqrt(R^2 - x^2): exact at 1,000 km and 3,000 km, x^2 / 2R for small x (no cancellation at a person's scale)", () => {
    expect(dropAtM(1_000_000)! / (R - Math.sqrt(R * R - 1e12))).toBeCloseTo(1, 9);
    expect(dropAtM(3_000_000)! / (R - Math.sqrt(R * R - 9e12))).toBeCloseTo(1, 9);
    for (const x of [1, 3.11, 100, 5_000]) expect(dropAtM(x)! / ((x * x) / (2 * R))).toBeCloseTo(1, 6);
    expect(dropAtM(0)).toBe(0);
    expect(dropAtM(-1000)).toBe(dropAtM(1000));
  });
  it("is null once the half-width reaches the radius, where the curve turns past vertical (the Earth and Moon frames)", () => {
    expect(dropAtM(R)).toBeNull();
    expect(dropAtM(R * 1.2)).toBeNull();
    expect(scaleFacts("earth-moon").dropAtEdgeM).toBeNull();
    expect(scaleFacts("earth-moon").curveTurnsPast).toBe(true);
    expect(scaleFacts("us").curveTurnsPast).toBe(false);
  });
  it("is invisible at a person's scale and obvious at an orbit's: well under a thousandth of a pixel at 1,080 px, then tens of pixels", () => {
    const px = (id: string) => dropPixels(scaleFacts(id).dropAtEdgeM!, scaleFacts(id).frame, 1080);
    expect(px("person")).toBeLessThan(1e-3);
    expect(px("burj")).toBeLessThan(0.2);
    expect(px("everest")).toBeLessThan(2);
    expect(px("karman")).toBeGreaterThan(10);
    expect(px("iss")).toBeGreaterThan(50);
    expect(scaleFacts("person").dropFractionOfFrame!).toBeLessThan(1e-6);
    expect(scaleFacts("iss").dropFractionOfFrame!).toBeGreaterThan(0.04);
    const standing = tourSteps().filter((s) => ["height", "altitude", "depth"].includes(s.kind)).slice(1); // from the car on
    const fr = standing.map((s) => scaleFacts(s.id).dropFractionOfFrame!);
    for (let i = 1; i < fr.length; i++) expect(fr[i]!, standing[i]!.id).toBeGreaterThan(fr[i - 1]!);
  });
  it("the frame's edge drop matches an independent angle calculation", () => {
    for (const s of SCALE_STEPS) {
      const f = scaleFacts(s.id);
      if (f.dropAtEdgeM === null) continue;
      const theta = Math.asin(f.frame.halfWidthM / R);
      expect(f.dropAtEdgeM / (R * (1 - Math.cos(theta))), s.id).toBeCloseTo(1, f.frame.halfWidthM < 1000 ? 0 : 6);
    }
  });
});

describe("horizon distance, dip and the facts: an independent oracle", () => {
  it("for every step that stands or hangs: central angle acos(R / (R + h)), arc R x angle, sight line sqrt(2 R h + h^2), dip = that angle", () => {
    for (const s of SCALE_STEPS.filter((x) => x.kind === "height" || x.kind === "altitude")) {
      const h = s.extentM;
      const alpha = Math.acos(R / (R + h));
      const f = scaleFacts(s.id);
      expect(f.horizonArcM! / (R * alpha), s.id).toBeCloseTo(1, 9);
      expect(f.horizonSightM! / Math.sqrt(2 * R * h + h * h), s.id).toBeCloseTo(1, 12);
      expect(f.dipDeg! / (alpha / D), s.id).toBeCloseTo(1, 9);
      expect(f.horizonSightM!).toBeGreaterThan(f.horizonArcM!);
    }
  });
  it("Arjun's examples: Everest's summit sees the horizon about 336 km away; a cruising airliner about 370 km away with a dip near 3.3 degrees", () => {
    expect(scaleFacts("everest").horizonArcM! / 1000).toBeCloseTo(336, 0);
    expect(scaleFacts("everest").horizonSightM! / 1000).toBeCloseTo(336, 0);
    expect(scaleFacts("airliner").horizonSightM! / 1000).toBeGreaterThan(367);
    expect(scaleFacts("airliner").horizonSightM! / 1000).toBeLessThan(371);
    expect(scaleFacts("airliner").dipDeg!).toBeCloseTo(3.3, 1);
    expect(scaleFacts("person").horizonArcM! / 1000).toBeCloseTo(4.72, 2);
  });
  it("at small heights the arc is 3.57 km x sqrt(h in metres) (no refraction), the figure the other demo quotes", () => {
    expect(scaleFacts("person").horizonArcM! / 1000).toBeCloseTo(3.57 * Math.sqrt(1.75), 1);
    expect(scaleFacts("tree").horizonArcM! / 1000).toBeCloseTo(3.57 * Math.sqrt(115.52), 0);
  });
  it("a trench, a span and the two bodies have no horizon fields (nothing stands above the surface)", () => {
    for (const id of ["trench", "us", "earth-moon", "earth-moon-distance"]) {
      const f = scaleFacts(id);
      expect([f.horizonArcM, f.horizonSightM, f.dipDeg], id).toEqual([null, null, null]);
    }
  });
  it("the sentences: trench minus Everest 2,086.14 m; Eustace above Baumgartner 2,452.6 m; a person pair is hidden beyond twice the person's horizon", () => {
    expect(scaleFacts("trench").fact.quantities.a).toEqual({ kind: "m", value: 10_935 - 8848.86 });
    expect(scaleFacts("trench").fact.text).toContain("2.09 km deeper");
    expect(scaleFacts("jump").fact.quantities.b).toEqual({ kind: "m", value: 41_422 - 38_969.4 });
    expect(scaleFacts("jump").fact.text).toMatch(/Baumgartner.*38\.97 km.*Eustace.*2\.45 km higher/);
    expect(scaleFacts("person").fact.quantities.a!.value).toBeCloseTo(2 * R * Math.acos(R / (R + 1.75)), 3);
    expect(scaleFacts("person").fact.text).toContain("9.44 km");
    expect(scaleFacts("everest").fact.text).toBe("From the summit the horizon is 336 km away along the surface.");
    expect(scaleFacts("karman").fact.text).toContain("100 km");
    expect(scaleFacts("karman").fact.text).toContain("80 km");
  });
  it("the contiguous-United-States sentence: 41.9 degrees of arc; the chord is shorter by 2R sin(theta/2) and passes R (1 - cos(theta/2)) below the middle", () => {
    const w = step("us").extentM;
    const theta = w / R;
    const f = scaleFacts("us").fact.quantities;
    expect(f.a!.value).toBeCloseTo(theta / D, 6);
    expect(f.a!.value).toBeCloseTo(41.9, 1);
    expect(f.c!.value).toBeCloseTo(w - 2 * R * Math.sin(theta / 2), 3);
    expect(f.d!.value).toBeCloseTo(R * (1 - Math.cos(theta / 2)), 3);
    expect(f.d!.value / 1000).toBeCloseTo(420, -1);
  });
  it("the Earth and the Moon: diameters 3.667 to 1; a 2 m eye sees 5.05 km on the Earth and 2.64 km on the Moon (smooth spheres)", () => {
    const q = scaleFacts("earth-moon").fact.quantities;
    expect(q.a!.value).toBeCloseTo(6371.0088 / 1737.4, 9);
    expect(q.b!.value).toBeCloseTo(R * Math.acos(R / (R + 2)), 6);
    expect(q.c!.value).toBeCloseTo(1_737_400 * Math.acos(1_737_400 / (1_737_400 + 2)), 6);
    expect(q.b!.value / 1000).toBeCloseTo(5.05, 2);
    expect(q.c!.value / 1000).toBeCloseTo(2.64, 2);
    expect(scaleFacts("earth-moon-distance").fact.quantities.a!.value).toBe(384_400_000);
    expect(scaleFacts("earth-moon-distance").fact.quantities.b!.value).toBeCloseTo(384_400 / (2 * 6371.0088), 6);
  });
  it("every fact is a finished sentence from numbers: no placeholder left, no NaN, and every claim it rests on exists", () => {
    for (const f of allScaleFacts()) {
      expect(f.fact.text, f.step.id).not.toMatch(/[{}]|NaN|undefined|Infinity/);
      expect(f.fact.text.length).toBeGreaterThan(20);
      for (const k of Object.keys(f.fact.quantities)) expect(f.fact.template, `${f.step.id} {${k}}`).toContain(`{${k}}`);
      expect(f.fact.claimIds.length, f.step.id).toBeGreaterThan(0);
      for (const id of f.fact.claimIds) expect(claimOf(id), `${f.step.id} ${id}`).toBeDefined();
    }
  });
});

describe("the optional refraction note", () => {
  it("is offered only up to the 1,000 m the Over the horizon calculator covers, and is the standard k = 1/7 unless told: the horizon is about 8% farther", () => {
    expect(REFRACTION_NOTE_MAX_HEIGHT_M).toBe(1000);
    for (const s of SCALE_STEPS) {
      const f = scaleFacts(s.id);
      const should = (s.kind === "height" || s.kind === "altitude") && s.extentM <= 1000;
      expect(f.refraction !== null, s.id).toBe(should);
    }
    const r = scaleFacts("person").refraction!;
    expect(r.k).toBeCloseTo(1 / 7, 12);
    expect(r.horizonExtraPct).toBeCloseTo((1 / Math.sqrt(1 - 1 / 7) - 1) * 100, 1);
    expect(scaleFacts("burj", { k: 0.25 }).refraction!.horizonExtraPct).toBeCloseTo((1 / Math.sqrt(0.75) - 1) * 100, 1);
  });
  it("never changes the main figures, which stay geometric (k = 0)", () => {
    const a = scaleFacts("everest", { k: 0 });
    const b = scaleFacts("everest", { k: 0.25 });
    expect(b.horizonArcM).toBe(a.horizonArcM);
    expect(b.dipDeg).toBe(a.dipDeg);
    expect(b.dropAtEdgeM).toBe(a.dropAtEdgeM);
  });
});

describe("words and numbers", () => {
  it("lengths pick a sensible unit", () => {
    expect(lengthText(7.6e-7)).toBe("0.76 \u00b5m");
    expect(lengthText(0.0033)).toBe("3.3 mm");
    expect(lengthText(1.75)).toBe("1.75 m");
    expect(lengthText(115.5192)).toBe("115.5 m");
    expect(lengthText(8848.86)).toBe("8.85 km");
    expect(lengthText(38_969.4)).toBe("38.97 km");
    expect(lengthText(336_000)).toBe("336 km");
    expect(lengthText(1_121_000)).toBe("1,121 km");
    expect(lengthText(0)).toBe("0 m");
  });
  it("angles, ratios and percentages", () => {
    expect(quantityText({ kind: "deg", value: 3.3149 })).toBe("3.31\u00b0");
    expect(quantityText({ kind: "deg", value: 19.85 })).toBe("19.9\u00b0");
    expect(quantityText({ kind: "x", value: 2.5338 })).toBe("2.53");
    expect(quantityText({ kind: "x", value: 3.55 })).toBe("3.55");
    expect(quantityText({ kind: "pct", value: 8.0 })).toBe("8%");
  });
  it("neutral wording: no commentary words in any label, measure or sentence", () => {
    const text = JSON.stringify([SCALE_STEPS.map((s) => [s.label, s.measuredAs]), allScaleFacts().map((f) => f.fact.text), SCALE_CLAIMS.map((c) => c.text)]);
    expect(text).not.toMatch(/\b(impossible|fake|hoax|lie|lying|liars?|debunk\w*|proves?|obviously|flat earth)\b/i);
  });
  it("an unknown step id is an error, not a silent default", () => {
    expect(() => scaleFacts("nope")).toThrow(/no step/);
  });
});
