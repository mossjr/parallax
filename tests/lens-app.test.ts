import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { lensFromLink, parseSettings, DEFAULT_SETTINGS } from "../src/app/settings";
import { lensStateText } from "../src/app/shared";
import {
  LENS_DEFAULT_DEG,
  LENS_MARKS,
  RECTILINEAR_MAX_DEG,
  angleFromRadius,
  centrePxPerDeg,
  clampHFov,
  describeLens,
  fisheyeBlend,
  hFovFromFocalMm,
  radiusFromAngle,
  vFovFromHFov,
} from "../src/core/lens";
import { CameraController } from "../src/engine/camera";
import { FACE_PAD, directionAt, faceOf, faceQuaternion, neededFaces, screenOf, usesFisheye } from "../src/engine/fisheye";
import { trackMap } from "../src/ui/marks";

const DEG = Math.PI / 180;
const MARKS = LENS_MARKS.map((m) => ({ value: m.hFovDeg }));

describe("lens: the marks and the readout (computed, never typed in)", () => {
  it("marks are 2*atan(36/2f) for 200, 85, 50, 26 and 14 mm, and 180 for the fisheye", () => {
    const got = LENS_MARKS.map((m) => +m.hFovDeg.toFixed(2));
    expect(got).toEqual([10.29, 23.91, 39.6, 69.39, 104.25, 180]);
    expect(hFovFromFocalMm(50)).toBeCloseTo(2 * Math.atan(18 / 50) / DEG, 10);
  });
  it("default is the 50 mm mark and the saved value is validated", () => {
    expect(LENS_DEFAULT_DEG).toBeCloseTo(39.6, 1);
    expect(DEFAULT_SETTINGS.lensFovDeg).toBe(LENS_DEFAULT_DEG);
    expect(parseSettings(JSON.stringify({ lensFovDeg: 62 })).lensFovDeg).toBe(62);
    for (const bad of [5, 181, "62", null, NaN, -3]) expect(parseSettings(JSON.stringify({ lensFovDeg: bad })).lensFovDeg).toBe(LENS_DEFAULT_DEG);
  });
  it("a fov in the link is for that visit only, and bad ones are ignored", () => {
    expect(lensFromLink("?fov=62", "")).toBe(62);
    expect(lensFromLink("", "#/demo/star-trails?fov=104.25")).toBe(104.25);
    for (const bad of ["?fov=9", "?fov=181", "?fov=abc", "?fov=", "?fov=1e2", "?fov=-40", ""]) expect(lensFromLink(bad, "")).toBeNull();
  });
  it("readout says degrees horizontal and the lens, and names the fisheye", () => {
    expect(describeLens(39.6).text).toBe("40\u00b0 horizontal \u00b7 like a 50 mm lens");
    expect(describeLens(104.25).text).toContain("like a 14 mm lens");
    expect(describeLens(150).text).toBe("150\u00b0 horizontal \u00b7 Fisheye projection");
  });
  it("the wording under the slider: the fisheye is an Observer view thing", () => {
    expect(lensStateText(39.6, "observer")).toBe("");
    expect(lensStateText(104.25, "outside")).toBe("");
    expect(lensStateText(150, "observer")).toBe(""); // the readout already says "Fisheye projection"
    expect(lensStateText(150, "outside")).toBe("Fisheye is shown in Observer view");
  });
});

describe("slider track with marks", () => {
  const t = trackMap(MARKS, 10, 180, true);
  it("marks are equally spaced, values run piecewise-linearly between them", () => {
    MARKS.forEach((m, i) => expect(t.toPos(m.value)).toBeCloseTo(i / 5, 10));
    expect(t.toPos((MARKS[2]!.value + MARKS[3]!.value) / 2)).toBeCloseTo(0.5, 10);
  });
  it("position and value invert each other", () => {
    for (const v of [11, 23.91, 30, 39.6, 60, 90, 104.25, 140, 179.9]) expect(t.fromPos(t.toPos(v))).toBeCloseTo(v, 8);
    expect(t.fromPos(0)).toBeCloseTo(MARKS[0]!.value, 8);
    expect(t.fromPos(1)).toBe(180);
  });
  it("snaps to the nearest mark within 1.5 degrees or a few pixels, and otherwise leaves the value alone", () => {
    expect(t.snap(40.8, 1.5, 7, 280)).toBeCloseTo(39.6, 1);
    expect(t.snap(179.2, 1.5, 7, 280)).toBe(180);
    expect(t.snap(50, 1.5, 7, 280)).toBeNull();
    expect(t.snap(104.25 - 5, 1.5, 7, 280)).toBeNull(); // 5 degrees is more than 7 px on the wide cell
  });
});

describe("the lens is one mapping: directions, pixels and faces", () => {
  it("a direction and its screen point invert each other at every lens, in both projections", () => {
    const out = { x: 0, y: 0 };
    for (const h of [10.29, 39.6, 69.39, 104.25, 115, 130, 180]) {
      for (const [px, py] of [[0.3, 0.2], [-0.7, 0.1], [0.05, -0.45], [0.9, 0.3]] as const) {
        const aspect = 1.6;
        const d = directionAt(px, py / aspect, h);
        expect(d).not.toBeNull();
        expect(screenOf(d!.x, d!.y, d!.z, h, aspect, out)).toBe(true);
        expect(out.x).toBeCloseTo(px, 8);
        expect(out.y).toBeCloseTo(py, 8);
      }
    }
  });
  it("the angle at the picture's edge is half the lens, in both projections", () => {
    for (const h of [20, 69.39, 104.25, 130, 180]) expect(angleFromRadius(1, h)).toBeCloseTo(h / 2, 9);
    for (const h of [20, 104.25, 150]) expect(radiusFromAngle(h / 2, h)).toBeCloseTo(1, 8);
  });
  it("at the centre, pixels per degree are the lens's own (the compass tape scale)", () => {
    const out = { x: 0, y: 0 };
    for (const h of [10.29, 39.6, 104.25, 135, 180]) {
      const eps = 0.05;
      screenOf(Math.sin(eps * DEG), 0, -Math.cos(eps * DEG), h, 1.6, out);
      const px = (out.x * 1440) / 2; // x is a fraction of the half width
      expect(px / eps).toBeCloseTo(centrePxPerDeg(h, 1440), 1);
    }
    expect(centrePxPerDeg(180, 1440)).toBeCloseTo(8, 6);
  });
  it("east of centre lands on the right and above the horizon lands above, at 39.6 and at 180", () => {
    const out = { x: 0, y: 0 };
    for (const h of [39.6, 180]) {
      // look space: x right, y up, -z ahead. A star 20 degrees to the right and 10 degrees up.
      const az = 20 * DEG;
      const el = 10 * DEG;
      screenOf(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el), h, 1.6, out);
      expect(out.x).toBeGreaterThan(0);
      expect(out.y).toBeGreaterThan(0);
    }
  });
  it("the face table matches a real 90 degree camera on every face (handedness)", () => {
    const cam = new THREE.PerspectiveCamera(90, 1, 0.1, 100);
    const f = { face: 0 as 0 | 1 | 2 | 3 | 4 | 5, s: 0, t: 0 };
    const v = new THREE.Vector3();
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) {
      v.set(rnd(), rnd(), rnd()).normalize();
      faceOf(v.x, v.y, v.z, f);
      seen.add(f.face);
      cam.quaternion.copy(faceQuaternion(f.face));
      cam.updateMatrixWorld(true);
      const p = v.clone().multiplyScalar(5).project(cam);
      expect(p.x).toBeCloseTo(f.s, 6);
      expect(p.y).toBeCloseTo(f.t, 6);
      expect(p.z).toBeLessThan(1);
    }
    expect(seen.size).toBe(6);
  });
  it("only the faces the picture needs are drawn: three up to 120 degrees on a wide screen, never the back one there", () => {
    expect(usesFisheye(104.25)).toBe(false);
    expect(usesFisheye(104.3)).toBe(true);
    const faces = (h: number) => neededFaces(h, 1.6).filter(Boolean).length;
    expect(faces(110)).toBe(3);
    expect(faces(120)).toBe(3);
    expect(faces(180)).toBeLessThanOrEqual(5);
    expect(neededFaces(180, 1.6)[5]).toBe(false);
    expect(FACE_PAD).toBeGreaterThan(0);
  });
  it("no jump as the blend starts: the centre scale is continuous across 104.25 degrees", () => {
    expect(fisheyeBlend(104.25)).toBe(0);
    expect(centrePxPerDeg(104.26, 1440)).toBeCloseTo(centrePxPerDeg(104.25, 1440), 1);
  });
});

describe("the camera follows the lens", () => {
  const mk = (aspect: number) => {
    const c = new CameraController();
    c.camera.aspect = aspect;
    c.viewWidth = 1440;
    c.mode = "outside";
    return c;
  };
  it("the model keeps its size on screen when the lens changes (the camera moves instead)", () => {
    const c = mk(1.6);
    c.look.fov = 39.6;
    c.update(0.016, 0, { az: 0, alt: 0, fov: 39.6 });
    c.jumpTo({ lat: 0, lon: 0 }, 4);
    const size = (cam: CameraController) => cam.D * Math.tan((cam.outsideVFov() * DEG) / 2);
    const before = size(c);
    for (const h of [10.29, 69.39, 104.25, 180]) {
      c.update(0.016, 0, { az: 0, alt: 0, fov: h });
      c.look.fov = h;
      c.update(0.016, 0, { az: 0, alt: 0, fov: h });
      expect(size(c)).toBeCloseTo(before, 4);
    }
  });
  it("outside never asks flat perspective for more than 104.25 degrees", () => {
    const c = mk(1.6);
    c.look.fov = 180;
    expect(c.outsideVFov()).toBeCloseTo(vFovFromHFov(RECTILINEAR_MAX_DEG, 1.6), 8);
  });
  it("a tall picture frames the model by its width, not its height", () => {
    const wide = mk(1.6);
    const tall = mk(0.46);
    for (const c of [wide, tall]) c.look.fov = 39.6;
    // the same horizontal lens: a wide picture is the short one, so it needs the longer distance to fit the model's height
    expect(tall.farDistance(0)).toBeLessThan(wide.farDistance(0));
    expect(tall.farDistance(0)).toBeCloseTo((1 / Math.tan((39.6 * DEG) / 2)) * 1.12, 1);
  });
  it("dragging in the ground view moves the sky as far as the cursor moves, on every lens", () => {
    const c = mk(1.6);
    c.mode = "observer";
    for (const h of [10.29, 39.6, 104.25, 180]) {
      const r = c.drag(100, 0, { az: 180, alt: 20, fov: h })!;
      const degMoved = 180 - r.az;
      expect(degMoved * centrePxPerDeg(h, 1440)).toBeCloseTo(100, 6);
    }
  });
  it("the wheel multiplies the lens by a fixed ratio and stays inside 10 to 180", () => {
    const c = mk(1.6);
    c.mode = "observer";
    const a = c.wheel(100, { fov: 39.6 })!;
    const b = c.wheel(100, { fov: 100 })!;
    expect(a / 39.6).toBeCloseTo(b / 100, 8);
    expect(c.wheel(100000, { fov: 170 })).toBe(180);
    expect(c.wheel(-100000, { fov: 12 })).toBe(10);
    expect(clampHFov(NaN)).toBe(LENS_DEFAULT_DEG);
  });
});
