import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { PhotoRecord } from "../src/contracts/core";
import { DISTANCE_RANGE_KM, EYE_HEIGHT_RANGE_M, K_PRESETS, hiddenHeightM, horizonDipDeg, horizonDistanceKm, horizonView } from "../src/core/horizon";
import { HORIZON_OBJECTS, objectById } from "../src/core/horizon-objects";
import { formatDistance } from "../src/core/units";
import { demos } from "../src/demos/registry";
import { meta } from "../src/demos/over-the-horizon/meta";
import {
  DEFAULT_CONTROLS, DEFAULT_LENS_DEG, SKYLINE_REFERENCE_ID, formatAngle, formatLength, fromLog, horizonPhotos, kOf, paramsOf, photoPrediction, pixelsTall, readoutRows, sailStep,
  shipMinutesPerSecond, targetOf, toLog, viewOf, zoomToSee, type HorizonControls,
} from "../src/demos/over-the-horizon/model";

const C = (patch: Partial<HorizonControls> = {}): HorizonControls => ({ ...DEFAULT_CONTROLS, ...patch });
const row = (rows: ReturnType<typeof readoutRows>, key: string) => rows.find((r) => r.key === key)!;

describe("Over the horizon: the module is registered and declared as the design says", () => {
  it("is live, has no place on Earth, offers Side by side, and is listed after Flight paths", () => {
    expect(meta).toMatchObject({ id: "over-the-horizon", order: 5, status: "ready", usesLocation: false, compareModels: true, photoDemo: null });
    const ids = demos.map((d) => d.meta.id);
    expect(ids.indexOf("over-the-horizon")).toBeLessThan(ids.indexOf("lunar-eclipse"));
    expect(ids.indexOf("flights")).toBeLessThan(ids.indexOf("over-the-horizon"));
  });
});

describe("the controls are the cited defaults, and map to core/horizon.ts inputs", () => {
  it("opens at eye 2 m, distance 20 km, Standard k = 1/7, a container ship (61.7 m), 400 mm", () => {
    expect(DEFAULT_CONTROLS).toMatchObject({ eyeHeightM: 2, distanceKm: 20, objectId: "container", kChoice: "standard", waveHeightM: 0 });
    expect(kOf(DEFAULT_CONTROLS)).toBeCloseTo(1 / 7, 12);
    expect(DEFAULT_LENS_DEG).toBeCloseTo(5.153, 2);
    const p = paramsOf(DEFAULT_CONTROLS);
    expect(p).toMatchObject({ eyeHeightM: 2, distanceKm: 20, targetHeightM: 61.7, radiusKm: 6371.0088 });
  });
  it("each preset gives its own k; custom uses the typed number, clamped", () => {
    for (const p of K_PRESETS) expect(kOf(C({ kChoice: p.id }))).toBe(p.k);
    expect(kOf(C({ kChoice: "custom", customK: 0.2 }))).toBe(0.2);
    expect(kOf(C({ kChoice: "custom", customK: 9 }))).toBeLessThanOrEqual(0.5);
  });
  it("each object sets the target height from its cited figure", () => {
    for (const o of HORIZON_OBJECTS) expect(paramsOf(C({ objectId: o.id })).targetHeightM).toBe(o.heightM);
    expect(targetOf(C({ objectId: "nonsense" })).id).toBe("container");
  });
  it("out-of-range inputs are clamped to the ranges the Methods page prints", () => {
    const p = paramsOf(C({ eyeHeightM: 1e6, distanceKm: -3 }));
    expect(p.eyeHeightM).toBe(EYE_HEIGHT_RANGE_M.max);
    expect(p.distanceKm).toBe(DISTANCE_RANGE_KM.min);
  });
  it("log sliders land exactly on the defaults and on the marks", () => {
    expect(fromLog(toLog(2), [0.5, 2, 10])).toBe(2);
    expect(fromLog(toLog(20) + 0.004, [10, 20, 100])).toBe(20);
    expect(fromLog(toLog(37.4), [10, 20, 100])).toBeCloseTo(37.4, 1);
  });
});

describe("the readout card is core/horizon.ts, formatted (golden values from design 6.6.1)", () => {
  // eye 1.7 m, k = 0, a 61.7 m container ship at 20 km: hidden 18.4817 m (design table)
  const c = C({ eyeHeightM: 1.7, distanceKm: 20, objectId: "container", kChoice: "none" });
  const rows = readoutRows(c, "km");
  it("horizon distance and dip are the globe model's", () => {
    expect(row(rows, "horizon").globe.value).toBe(formatDistance(horizonDistanceKm(paramsOf(c)), "km", 2));
    expect(row(rows, "horizon").globe.value).toBe("4.65 km");
    expect(row(rows, "dip").globe.value).toBe(formatAngle(horizonDipDeg(paramsOf(c))));
    expect(row(rows, "dip").globe.value).toBe("2.51\u2032");
  });
  it("hidden height at 20 km reproduces the 18.4817 m golden value", () => {
    expect(hiddenHeightM(paramsOf(c))).toBeCloseTo(18.4817, 3);
    expect(row(rows, "hidden").globe.value).toBe("18.48 m");
    expect(row(rows, "visible").globe.value).toBe(formatLength(61.7 - hiddenHeightM(paramsOf(c))));
  });
  it("the flat column never shows a hidden height other than 0, and says there is no horizon", () => {
    for (const obj of HORIZON_OBJECTS) for (const d of [0.1, 5, 50, 200]) {
      const r = readoutRows(C({ objectId: obj.id, distanceKm: d }), "mi");
      expect(row(r, "hidden").flat.value).toBe("0: no geometric hiding");
      expect(row(r, "horizon").flat.value).toBe("none");
      expect(row(r, "visible").flat.value).toBe(formatLength(obj.heightM));
    }
  });
  it("distances follow the Units setting", () => {
    expect(row(readoutRows(c, "mi"), "horizon").globe.value).toBe("2.89 mi");
  });
  it("flags what the eye cannot resolve: a person at 100 km on the flat model", () => {
    const r = readoutRows(C({ objectId: "person", distanceKm: 100, eyeHeightM: 2 }), "km");
    expect(row(r, "angular").flat.note).toBe("below what the eye can resolve");
    expect(row(r, "angular").globe.note).toBe("nothing of it is above the horizon");
  });
  it("the pixel count beside the hidden height is the core's degreesToPixels", () => {
    const tower = C({ eyeHeightM: 2, distanceKm: 30, objectId: "turbine", kChoice: "none", lensHFovDeg: 5.153 });
    const px = pixelsTall(hiddenHeightM(paramsOf(tower)), 30, 5.153, 720);
    expect(px).toBeGreaterThan(1);
    expect(row(readoutRows(tower, "km", 720), "hidden").globe.note).toContain("pixels");
  });
  it("a hidden part under a micron reads as less than a micron", () => {
    expect(formatLength(1e-8)).toBe("less than a micron");
    expect(formatLength(0.0000004)).toBe("less than a micron");
    expect(formatLength(0.0000123)).toBe("12.3 \u00b5m");
    expect(formatLength(2.2428)).toBe("2.24 m");
    expect(formatLength(2995.99)).toBe("3 km");
  });
  it("every row's globe numbers come from one HorizonView (the picture's input)", () => {
    const v = viewOf(c);
    expect(v.globe.hiddenM).toBeCloseTo(18.4817, 3);
    expect(horizonView(paramsOf(c)).globe.hiddenM).toBe(v.globe.hiddenM);
  });
});

describe("sail away", () => {
  it("moves the target outward at km per second, and stops at 200 km", () => {
    let s = { playing: true, distanceKm: 20, speed: 2 };
    s = sailStep(s, 0.5).sail;
    expect(s.distanceKm).toBeCloseTo(21, 12);
    const end = sailStep({ playing: true, distanceKm: 199.5, speed: 10 }, 1);
    expect(end.arrived).toBe(true);
    expect(end.sail).toMatchObject({ distanceKm: 200, playing: false });
    expect(sailStep({ playing: false, distanceKm: 20, speed: 5 }, 1).sail.distanceKm).toBe(20);
  });
  it("one kilometre per second is three minutes of a 20 km/h ship per second", () => {
    expect(shipMinutesPerSecond(1)).toBeCloseTo(3, 12);
  });
});

describe("Zoom to see it", () => {
  it("says so when nothing is hidden", () => {
    const z = zoomToSee(C({ eyeHeightM: 1000, distanceKm: 1, objectId: "person" }));
    expect("none" in z).toBe(true);
  });
  it("picks the widest lens that shows the hidden part at 5% of the frame, and no lens when none does", () => {
    const z = zoomToSee(C({ distanceKm: 30, objectId: "turbine", kChoice: "none" }));
    expect("none" in z).toBe(false);
    const nothing = zoomToSee(C({ eyeHeightM: 1.7, distanceKm: 10, objectId: "container", kChoice: "none", waveHeightM: 0 }));
    // 2.24 m hidden out of 61.7: at 10 km it is 0.0128 degrees, under 5% of every frame even at 3000 mm
    expect("none" in nothing).toBe(true);
  });
});

describe("photographs: a prediction only where the file page states a distance", () => {
  const all = JSON.parse(readFileSync("public/photos/photos.json", "utf8")) as { photos?: PhotoRecord[] } | PhotoRecord[];
  const photos = horizonPhotos(Array.isArray(all) ? all : all.photos ?? []);
  it("there are eleven horizon photos; four have a stated distance (both Chicago photos, Toronto from Port Dalhousie, Scroby Sands), seven have none", () => {
    expect(photos).toHaveLength(11);
    expect(photos.filter((p) => photoPrediction(p, DEFAULT_CONTROLS)).map((p) => p.id).sort()).toEqual(["horizon-chicago-beverly-shores", "horizon-chicago-dune-acres", "horizon-toronto-port-dalhousie", "horizon-turbines-scroby"]);
    expect(photoPrediction(photos.find((p) => p.id === "horizon-toronto-niagara")!, DEFAULT_CONTROLS)).toBeNull();
  });
  it("Chicago from Dune Acres: 40.2336 km, the Willis Tower from its base, eye height from the controls and said so", () => {
    const p = photos.find((x) => x.id === "horizon-chicago-dune-acres")!;
    const pr = photoPrediction(p, C({ eyeHeightM: 1.7, kChoice: "none" }))!;
    expect(pr.assumed.join(" ")).toMatch(/eye height not stated/);
    expect(pr.assumed.join(" ")).toMatch(/target height not stated/);
    const ref = objectById(SKYLINE_REFERENCE_ID)!;
    const v = horizonView({ eyeHeightM: 1.7, distanceKm: 40.2336, targetHeightM: ref.heightM, k: 0 });
    expect(pr.globe.hiddenM).toBeCloseTo(v.globe.hiddenM, 9);
    expect(pr.flat.hiddenM).toBe(0);
    expect(pr.globe.visibleM + pr.globe.hiddenM).toBeCloseTo(ref.heightM, 9);
  });
  it("never invents a stated eye height: when the photo has none the prediction says it is the user's setting", () => {
    for (const p of photos) expect(p.horizon?.eyeHeightM).toBeUndefined();
  });
});
