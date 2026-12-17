import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { bodyBasis, createMoonBall } from "../src/demos/moon-face/body";

const DEG = Math.PI / 180;

describe("bodyBasis: lunar north and the face, in any frame", () => {
  it("north up and the face toward the viewer is the identity", () => {
    const q = bodyBasis([0, 1, 0], [0, 0, 1]);
    expect(q.angleTo(new THREE.Quaternion())).toBeLessThan(1e-9);
  });

  it("local +y lands on north (made perpendicular to the face) and local +z on the face", () => {
    for (const roll of [-170, -95.6, -43.4, 1.8, 85.7, 134.5, 163.3]) {
      const n: [number, number, number] = [Math.sin(roll * DEG), Math.cos(roll * DEG), 0];
      const q = bodyBasis(n, [0, 0, 1]);
      const y = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      const z = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      expect(y.x).toBeCloseTo(n[0], 9);
      expect(y.y).toBeCloseTo(n[1], 9);
      expect(z.z).toBeCloseTo(1, 9);
    }
  });

  it("a face turned away from the viewer keeps north perpendicular to it", () => {
    const face: [number, number, number] = [Math.sin(60 * DEG), 0, Math.cos(60 * DEG)];
    const q = bodyBasis([0.2, 1, 0.3], face);
    const y = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const z = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    expect(y.dot(z)).toBeCloseTo(0, 9);
    expect(z.x).toBeCloseTo(face[0], 9);
    expect(z.z).toBeCloseTo(face[2], 9);
  });

  it("is right-handed (x = y cross z), so the picture is not mirrored", () => {
    const q = bodyBasis([0.3, 0.9, 0.1], [0.1, 0.2, 0.97]);
    const x = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const y = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const z = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    expect(new THREE.Vector3().crossVectors(y, z).distanceTo(x)).toBeLessThan(1e-9);
  });

  it("parallel north and face still give a valid orientation", () => {
    const q = bodyBasis([0, 0, 1], [0, 0, 1]);
    expect(Number.isFinite(q.x + q.y + q.z + q.w)).toBe(true);
    expect(q.length()).toBeCloseTo(1, 9);
  });
});

describe("Moon ball texture orientation (the maths half of the Crisium and Tycho test)", () => {
  // The NASA map is centred on 0 degrees longitude with east to the right. Find where the ball puts longitude 0 and longitude +90 east.
  const ball = createMoonBall(null);
  const geo = ball.mesh.geometry as THREE.SphereGeometry;
  const uv = geo.getAttribute("uv");
  const pos = geo.getAttribute("position");
  const at = (u: number, v: number): THREE.Vector3 => {
    let best = 0;
    let bd = 1e9;
    for (let i = 0; i < uv.count; i++) {
      const d = Math.hypot(uv.getX(i) - u, uv.getY(i) - v);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return new THREE.Vector3(pos.getX(best), pos.getY(best), pos.getZ(best)).applyQuaternion(ball.mesh.quaternion);
  };

  it("the middle of the map (longitude 0, latitude 0) faces the viewer at +z", () => {
    const p = at(0.5, 0.5);
    expect(p.z).toBeGreaterThan(0.99);
  });

  it("east (longitude +90, u = 0.75) is on the viewer's right and west on the left", () => {
    expect(at(0.75, 0.5).x).toBeGreaterThan(0.99);
    expect(at(0.25, 0.5).x).toBeLessThan(-0.99);
  });

  it("the top of the map is lunar north (+y)", () => {
    expect(at(0.5, 1.0).y).toBeGreaterThan(0.99);
  });
});
