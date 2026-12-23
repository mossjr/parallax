// Demo 10, the pure frame code (src/demos/relative/frames.ts): a frame is a rigid pose, so every angle is the same in all five frames and both scales; the ease reproduces its two ends exactly (ARCHITECTURE 6.14.3, oracle 1, 6 and 7).
import { describe, expect, it } from "vitest";
import { RELATIVE_FRAMES, angleBetweenDeg, bodiesAt, frameBasis, sceneInEcl, type RelativeFrame } from "../src/core/relative";
import { angleAtDeg, applyPose, applyPoseDir, blendPose, framePose, orbitRing, poseMatrix, poseQuat, quatOfRows, rowsOfQuat, scaleMap, scenePositions, slerp, type ScaleId } from "../src/demos/relative/frames";

const PLACE = { lat: -25.29, lon: 152.85 }; // Hervey Bay
const INSTANTS = [Date.UTC(2000, 0, 1, 12), Date.UTC(2026, 11, 23, 3, 30), Date.UTC(2027, 1, 12, 15), Date.UTC(2032, 5, 21, 8), Date.UTC(2034, 4, 9, 1), Date.UTC(2040, 8, 1, 20)];
const FRAMES = RELATIVE_FRAMES.map((f) => f.id);

describe("a pose is a rigid motion", () => {
  it("its rows are orthonormal and right-handed (right x up = toward) in every frame", () => {
    for (const t of INSTANTS) {
      const g = sceneInEcl(t, PLACE), pos = scenePositions(g, scaleMap("schematic"));
      for (const f of FRAMES) {
        const p = framePose(f, g, pos);
        const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
        expect(dot(p.right, p.right)).toBeCloseTo(1, 12);
        expect(dot(p.up, p.up)).toBeCloseTo(1, 12);
        expect(dot(p.right, p.up)).toBeCloseTo(0, 12);
        const c = [p.right[1] * p.up[2] - p.right[2] * p.up[1], p.right[2] * p.up[0] - p.right[0] * p.up[2], p.right[0] * p.up[1] - p.right[1] * p.up[0]];
        expect(c[0]).toBeCloseTo(p.toward[0], 12); expect(c[1]).toBeCloseTo(p.toward[1], 12); expect(c[2]).toBeCloseTo(p.toward[2], 12);
      }
    }
  });
  it("the focus body is at the origin of its frame", () => {
    for (const t of INSTANTS) for (const sc of ["schematic", "true"] as ScaleId[]) {
      const g = sceneInEcl(t, PLACE), pos = scenePositions(g, scaleMap(sc));
      const focus: Record<RelativeFrame, readonly [number, number, number]> = { sun: pos.sun, stars: pos.earth, earth: pos.earth, you: pos.observer, moon: pos.moon };
      for (const f of FRAMES) {
        const v = applyPose(framePose(f, g, pos), focus[f]);
        expect(Math.hypot(...v)).toBeLessThan(1e-9);
      }
    }
  });
  it("the matrix draws a point where applyPose says (column-major, p -> R (p - origin))", () => {
    const g = sceneInEcl(INSTANTS[1]!, PLACE), pos = scenePositions(g, scaleMap("schematic")), p = framePose("earth", g, pos);
    const m = poseMatrix(p), q: [number, number, number] = [3, -2, 5];
    const out = [m[0]! * q[0] + m[4]! * q[1] + m[8]! * q[2] + m[12]!, m[1]! * q[0] + m[5]! * q[1] + m[9]! * q[2] + m[13]!, m[2]! * q[0] + m[6]! * q[1] + m[10]! * q[2] + m[14]!];
    const want = applyPose(p, q);
    for (let i = 0; i < 3; i++) expect(out[i]).toBeCloseTo(want[i]!, 9);
  });
});

describe("the frames agree: every angle is the same number in every frame (oracle 1)", () => {
  it("the angle between the Earth's axis and the ecliptic axis, and the Moon's pole, orbit normal and axis, to 1e-9 degrees, in all five frames", () => {
    for (const t of INSTANTS) {
      const g = sceneInEcl(t, PLACE), k = bodiesAt(t), pos = scenePositions(g, scaleMap("schematic"));
      const ecl = angleBetweenDeg([0, 0, 1], k.earthAxis), moonAxis = angleBetweenDeg([0, 0, 1], k.moonPole), orbitEq = angleBetweenDeg(k.earthAxis, k.moonOrbitNormal);
      for (const f of FRAMES) {
        const p = framePose(f, g, pos);
        expect(angleBetweenDeg(applyPoseDir(p, [0, 0, 1]), applyPoseDir(p, k.earthAxis))).toBeCloseTo(ecl, 9);
        expect(angleBetweenDeg(applyPoseDir(p, [0, 0, 1]), applyPoseDir(p, k.moonPole))).toBeCloseTo(moonAxis, 9);
        expect(angleBetweenDeg(applyPoseDir(p, k.earthAxis), applyPoseDir(p, k.moonOrbitNormal))).toBeCloseTo(orbitEq, 9);
      }
    }
  });
  it("an angle at one body between two others (the Sun-Earth-Moon angle) is the same in every frame, scene positions in the same scale", () => {
    for (const t of INSTANTS) {
      const g = sceneInEcl(t, PLACE), pos = scenePositions(g, scaleMap("schematic"));
      const want = angleAtDeg(pos.earth, pos.sun, pos.moon);
      for (const f of FRAMES) {
        const p = framePose(f, g, pos);
        expect(angleAtDeg(applyPose(p, pos.earth), applyPose(p, pos.sun), applyPose(p, pos.moon))).toBeCloseTo(want, 8);
      }
    }
  });
  it("the angles the arcs read (axes and plane normals) do not depend on the scale: the directions are the same in both", () => {
    for (const t of INSTANTS) {
      const g = sceneInEcl(t, PLACE);
      const a = scenePositions(g, scaleMap("schematic")), b = scenePositions(g, scaleMap("true"));
      // the Sun-Earth and the Earth-Moon DIRECTIONS (from scene positions) are identical in both scales
      const dirOf = (from: readonly number[], to: readonly number[]): number[] => { const d = [to[0]! - from[0]!, to[1]! - from[1]!, to[2]! - from[2]!], l = Math.hypot(d[0]!, d[1]!, d[2]!); return d.map((x) => x / l); };
      const d1 = dirOf(a.earth, a.moon), d2 = dirOf(b.earth, b.moon), e1 = dirOf(a.sun, a.earth), e2 = dirOf(b.sun, b.earth);
      for (let i = 0; i < 3; i++) { expect(d1[i]).toBeCloseTo(d2[i]!, 9); expect(e1[i]).toBeCloseTo(e2[i]!, 9); }
    }
  });
  it("the true-scale mapping has the Moon 60.27 Earth radii away and the Sun 23,455 (the equatorial unit)", () => {
    const m = scaleMap("true");
    expect(m.moonDistance).toBeCloseTo(60.27, 2);
    expect(m.orbitRadius).toBeGreaterThan(23450);
    expect(m.orbitRadius).toBeLessThan(23460);
    expect(m.sunRadius).toBeCloseTo(109.08, 2);
    const s = scaleMap("schematic");
    expect([s.moonDistance, s.orbitRadius, s.sunRadius]).toEqual([6, 80, 9]);
    expect(s.moonRadius).toBeCloseTo(0.2724, 4);
  });
});

describe("the ease (oracle 7)", () => {
  it("s = 0 and s = 1 reproduce the two poses exactly; in between the pose stays a rotation and the origin moves in a line", () => {
    const g = sceneInEcl(INSTANTS[3]!, PLACE), pos = scenePositions(g, scaleMap("schematic"));
    const a = framePose("sun", g, pos), b = framePose("moon", g, pos);
    expect(blendPose(a, b, 0)).toBe(a);
    expect(blendPose(a, b, 1)).toBe(b);
    const mid = blendPose(a, b, 0.5);
    expect(Math.hypot(...mid.right)).toBeCloseTo(1, 9);
    expect(Math.hypot(...mid.up)).toBeCloseTo(1, 9);
    expect(mid.right[0] * mid.up[0] + mid.right[1] * mid.up[1] + mid.right[2] * mid.up[2]).toBeCloseTo(0, 9);
    for (let i = 0; i < 3; i++) expect(mid.origin[i]).toBeCloseTo((a.origin[i]! + b.origin[i]!) / 2, 9);
    let last = -1;
    for (let k = 0; k <= 10; k++) { const p = blendPose(a, b, k / 10), d = Math.hypot(p.origin[0] - a.origin[0], p.origin[1] - a.origin[1], p.origin[2] - a.origin[2]); expect(d).toBeGreaterThanOrEqual(last - 1e-9); last = d; }
  });
  it("quaternion round trip: rows -> quaternion -> rows is the identity, and slerp ends are the ends", () => {
    const g = sceneInEcl(INSTANTS[1]!, PLACE), pos = scenePositions(g, scaleMap("schematic"));
    for (const f of FRAMES) {
      const p = framePose(f, g, pos), r = rowsOfQuat(poseQuat(p));
      for (let i = 0; i < 3; i++) { expect(r.right[i]).toBeCloseTo(p.right[i]!, 9); expect(r.up[i]).toBeCloseTo(p.up[i]!, 9); expect(r.toward[i]).toBeCloseTo(p.toward[i]!, 9); }
    }
    const q1 = quatOfRows([1, 0, 0], [0, 1, 0], [0, 0, 1]), q2 = quatOfRows([0, 1, 0], [-1, 0, 0], [0, 0, 1]);
    expect(slerp(q1, q2, 0)).toEqual(q1);
    const e = slerp(q1, q2, 1);
    for (let i = 0; i < 4; i++) expect(Math.abs(e[i]!)).toBeCloseTo(Math.abs(q2[i]!), 9);
  });
  it("the frame basis the core gives is what the pose uses (right = x, up = z, toward = -y)", () => {
    const g = sceneInEcl(INSTANTS[2]!, PLACE), pos = scenePositions(g, scaleMap("schematic")), b = frameBasis("you", g), p = framePose("you", g, pos);
    expect(p.right).toEqual(b.x);
    expect(p.up).toEqual(b.z);
    expect(p.toward).toEqual([-b.y[0], -b.y[1], -b.y[2]]);
  });
});

describe("the orbit ring", () => {
  it("is the true ellipse about the Sun, and the x10 stretch moves the distance from the mean by ten times", () => {
    const pts: [number, number, number][] = [[149_597_870.7 * 0.9833, 0, 0], [-149_597_870.7 * 1.0167, 0, 0]];
    const m = scaleMap("schematic");
    const plain = orbitRing(pts, m), ex = orbitRing(pts, m, 10);
    expect(Math.hypot(...plain[0]!)).toBeCloseTo(80 * 0.9833, 6);
    expect(Math.hypot(...ex[0]!)).toBeCloseTo(80 + 10 * (80 * 0.9833 - 80), 6);
    expect(Math.hypot(...ex[1]!)).toBeCloseTo(80 + 10 * (80 * 1.0167 - 80), 6);
  });
});
