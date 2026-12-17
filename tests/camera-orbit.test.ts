import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { CameraController, orbitQuat, quatFromYawPitch } from "../src/engine/camera";

const DEG = Math.PI / 180;
const AY = new THREE.Vector3(0, 1, 0);
const AZ = new THREE.Vector3(0, 0, 1);

/** Where the camera sits and which way is screen-up, in the pin's frame (x east, y up, z north). */
function pose(q: THREE.Quaternion): { dir: THREE.Vector3; up: THREE.Vector3 } {
  return { dir: AZ.clone().applyQuaternion(q), up: AY.clone().applyQuaternion(q) };
}

describe("quatFromYawPitch", () => {
  it("matches the old yaw/pitch meaning: yaw 180 is south of the pin, pitch 0 is straight above", () => {
    const above = pose(quatFromYawPitch(180, 0));
    expect(above.dir.y).toBeCloseTo(1, 6);
    const south = pose(quatFromYawPitch(180, Math.PI / 2));
    expect(south.dir.z).toBeCloseTo(-1, 6); // south of the pin
    expect(south.up.y).toBeCloseTo(1, 6); // level: the pin's up is screen up
    const east = pose(quatFromYawPitch(90, Math.PI / 2));
    expect(east.dir.x).toBeCloseTo(1, 6);
  });

  it("looking straight down from yaw 180 has north at the top of the screen", () => {
    const p = pose(quatFromYawPitch(180, 0.0001));
    expect(p.up.z).toBeGreaterThan(0.99);
  });
});

describe("orbitQuat: a trackball with no limits", () => {
  it("never flips: a long sweep over and past the pole moves the camera by small, even steps", () => {
    const q = quatFromYawPitch(180, 0.3);
    let prev = pose(q);
    let worst = 0;
    for (let i = 0; i < 900; i++) {
      orbitQuat(q, 0, -0.01, 0); // 9 radians of tilt: through the pole, over the top, round the back, and on
      const cur = pose(q);
      worst = Math.max(worst, Math.acos(Math.min(1, cur.dir.dot(prev.dir))), Math.acos(Math.min(1, cur.up.dot(prev.up))));
      prev = cur;
    }
    expect(worst).toBeLessThan(0.0101);
  });

  it("can reach every direction, including straight above, straight below and upside down", () => {
    const q = quatFromYawPitch(180, 0.3);
    orbitQuat(q, 0, Math.PI, 0);
    expect(pose(q).up.y).toBeLessThan(0); // upside down is allowed
    const seen = new Set<string>();
    for (let a = 0; a < 360; a += 15) {
      for (let b = 0; b < 360; b += 15) {
        const t = quatFromYawPitch(180, 0.3);
        orbitQuat(t, a * DEG, b * DEG, 0);
        const d = pose(t).dir;
        seen.add(`${Math.round(d.x * 2)},${Math.round(d.y * 2)},${Math.round(d.z * 2)}`);
      }
    }
    expect(seen.size).toBeGreaterThan(20);
  });

  it("keeps a unit quaternion after thousands of turns", () => {
    const q = quatFromYawPitch(180, 0.3);
    for (let i = 0; i < 5000; i++) orbitQuat(q, 0.013, -0.007, 0.002);
    expect(q.length()).toBeCloseTo(1, 9);
  });

  it("rolling turns the picture about the line of sight and leaves the camera where it is", () => {
    const q = quatFromYawPitch(180, 0.6);
    const before = pose(q);
    orbitQuat(q, 0, 0, 0.8);
    const after = pose(q);
    expect(after.dir.distanceTo(before.dir)).toBeLessThan(1e-9);
    expect(after.up.angleTo(before.up)).toBeCloseTo(0.8, 6);
  });
});

describe("CameraController.resetOutside", () => {
  it("eases back to the default framing from any angle, with the whole model in frame", () => {
    const cam = new CameraController();
    cam.mode = "outside";
    cam.jumpTo({ lat: 51, lon: -114 }, 0.4, 1.2);
    orbitQuat(cam.q, 2.4, 1.1, 0.7);
    cam.drag(120, -90, { az: 0, alt: 0, fov: 70 }); // some more dragging, then reset
    cam.resetOutside();
    for (let i = 0; i < 240; i++) cam.update(1 / 60, 0, { az: 0, alt: 28, fov: 75 });
    const want = quatFromYawPitch(180, cam.overviewPitch(0));
    expect(Math.abs(cam.q.dot(want))).toBeGreaterThan(0.9999);
    expect(cam.D).toBeCloseTo(cam.farDistance(0) * 0.9, 1);
  });

  it("reduced motion jumps straight there", () => {
    const cam = new CameraController();
    cam.motion = "reduced";
    cam.mode = "outside";
    orbitQuat(cam.q, 1.5, 2, 1);
    cam.resetOutside();
    cam.update(1 / 60, 0, { az: 0, alt: 28, fov: 75 });
    expect(Math.abs(cam.q.dot(quatFromYawPitch(180, cam.overviewPitch(0))))).toBeGreaterThan(0.99999);
  });

  it("zooms out further than the old limit", () => {
    const cam = new CameraController();
    cam.mode = "outside";
    cam.jumpTo({ lat: 0, lon: 0 }, 3, 0.3);
    cam.wheel(100000, { fov: 70 });
    for (let i = 0; i < 300; i++) cam.update(1 / 60, 0, { az: 0, alt: 28, fov: 75 });
    expect(cam.D).toBeGreaterThan(cam.farDistance(0) * 2);
  });
});
