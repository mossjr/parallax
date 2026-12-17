import { describe, expect, it } from "vitest";
import { pickDisc, pickSphere, pickSurface } from "../src/engine/picking";
import { morphPosition } from "../src/engine/morph";

const close = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);
const norm = (v: { x: number; y: number; z: number }) => {
  const l = Math.hypot(v.x, v.y, v.z);
  return { x: v.x / l, y: v.y / l, z: v.z / l };
};

describe("picking", () => {
  it("a ray from the camera through a known globe point returns that place", () => {
    for (const [lat, lon] of [[-25.29, 152.77], [51.5, -0.12], [0, 90], [70, -150]] as const) {
      const p = morphPosition(lat, lon, 0);
      const cam = { x: p.x * 3, y: p.y * 3 + 0.3, z: p.z * 3 };
      const got = pickSphere(cam, norm({ x: p.x - cam.x, y: p.y - cam.y, z: p.z - cam.z }));
      expect(got).not.toBeNull();
      close(got!.lat, lat, 1e-5);
      close(got!.lon, lon, 1e-5);
    }
  });
  it("a ray from the camera through a known disc point returns that place", () => {
    for (const [lat, lon] of [[-25.29, 152.77], [51.5, -0.12], [0, 90], [-80, -150], [89, 10]] as const) {
      const p = morphPosition(lat, lon, 1);
      const cam = { x: 2, y: 5, z: 4 };
      const got = pickDisc(cam, norm({ x: p.x - cam.x, y: p.y - cam.y, z: p.z - cam.z }));
      expect(got).not.toBeNull();
      close(got!.lat, lat, 1e-4);
      close(got!.lon, lon, 1e-4);
    }
  });
  it("misses return null: past the limb, past the rim, looking away", () => {
    expect(pickSphere({ x: 0, y: 0, z: 5 }, { x: 0, y: 1, z: 0 })).toBeNull();
    expect(pickDisc({ x: 0, y: 5, z: 0 }, { x: 1, y: -0.2, z: 0 })).toBeNull(); // hits the plane beyond radius PI
    expect(pickDisc({ x: 0, y: 5, z: 0 }, { x: 0, y: 1, z: 0 })).toBeNull(); // pointing up
  });
  it("is disabled while morphing", () => {
    expect(pickSurface({ x: 0, y: 0, z: 5 }, { x: 0, y: 0, z: -1 }, 0.5)).toBeNull();
    expect(pickSurface({ x: 0, y: 0, z: 5 }, { x: 0, y: 0, z: -1 }, 0)).not.toBeNull();
    expect(pickSurface({ x: 0, y: 5, z: 0 }, { x: 0, y: -1, z: 0 }, 1)).not.toBeNull();
  });
});
