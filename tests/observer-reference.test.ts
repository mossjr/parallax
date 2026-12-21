import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { FLAT_MODELS } from "../src/core/flat-models";
import { greatCircle } from "../src/core/geo";
import { morphFrame, type MorphFrame } from "../src/engine/morph";
import { ObserverReference, OBSERVER_REFERENCE_EASE_SECONDS } from "../src/engine/observer-reference";
import { readFileSync } from "node:fs";

const frameOf = (lat: number, lon: number, t: number): MorphFrame => morphFrame(lat, lon, t, undefined, 1);
const flatMapFrame = (id: "bipolar" | "periodic" | "plane", s: number) => (lat: number, lon: number): MorphFrame => {
  const f = FLAT_MODELS[id].frame(lat, lon, s);
  return { position: { x: f.origin[0], y: f.origin[1], z: f.origin[2] }, east: { x: f.east[0], y: f.east[1], z: f.east[2] }, north: { x: f.north[0], y: f.north[1], z: f.north[2] }, up: { x: f.up[0], y: f.up[1], z: f.up[2] } };
};

/** The camera the viewer has: an orbit position looking at the origin. */
function baseCamera(pos: [number, number, number]): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera(40, 16 / 10, 0.01, 500);
  c.position.set(...pos);
  c.lookAt(0, 0, 0);
  c.updateMatrixWorld();
  return c;
}
/** Apply the reference's move exactly as the stage does. */
function ride(c: THREE.PerspectiveCamera, r: { pos: THREE.Vector3; quat: THREE.Quaternion } | null): THREE.PerspectiveCamera {
  const o = c.clone();
  if (r) {
    o.position.applyQuaternion(r.quat).add(r.pos);
    o.quaternion.premultiply(r.quat);
  }
  o.updateMatrixWorld(true);
  return o;
}
const ndc = (c: THREE.PerspectiveCamera, p: THREE.Vector3): THREE.Vector3 => p.clone().project(c);
const px = (a: THREE.Vector3, b: THREE.Vector3, w = 1440, h = 900): number => Math.hypot(((a.x - b.x) * w) / 2, ((a.y - b.y) * h) / 2);

/** The pin's screen position and the screen direction of its up, through a camera. */
function pinOnScreen(c: THREE.PerspectiveCamera, f: MorphFrame) {
  const pin = new THREE.Vector3(f.position.x, f.position.y, f.position.z);
  const tip = pin.clone().add(new THREE.Vector3(f.up.x, f.up.y, f.up.z).multiplyScalar(0.2));
  const north = pin.clone().add(new THREE.Vector3(f.north.x, f.north.y, f.north.z).multiplyScalar(0.2));
  return { pin: ndc(c, pin), up: ndc(c, tip), north: ndc(c, north) };
}

/** A trip as the app runs it: 10 s at 60 frames a second (a drift moves a few hundred kilometres a frame at most). */
function trip(frameAt: (u: number) => MorphFrame, cam: [number, number, number], steps = 600, settle = 0, dt = 1 / 60) {
  const ref = new ObserverReference();
  const base = baseCamera(cam);
  ref.set(true);
  const f0 = frameAt(0);
  const r0 = ref.step(f0, dt, false);
  const at0 = pinOnScreen(ride(base, r0), f0);
  let worst = 0;
  let worstUp = 0;
  let moved = 0;
  let stepMax = 0;
  let prev = at0.pin;
  // a fixed point of the model (the middle of the scene): how far it moves on screen from one frame to the next, i.e. how smoothly the model turns underneath the observer
  const mp = new THREE.Vector3(0.3, 0.2, 0.1);
  let modelStep = 0;
  let prevModel = ndc(ride(base, r0), mp);
  for (let i = 1; i <= steps + settle; i++) {
    const f = frameAt(Math.min(1, i / steps));
    const c = ride(base, ref.step(f, dt, false));
    const now = pinOnScreen(c, f);
    if (i <= steps) {
      worst = Math.max(worst, px(now.pin, at0.pin));
      worstUp = Math.max(worstUp, px(now.up, at0.up), px(now.north, at0.north));
    }
    stepMax = Math.max(stepMax, px(now.pin, prev));
    prev = now.pin;
    const mNow = ndc(c, mp);
    modelStep = Math.max(modelStep, px(mNow, prevModel));
    prevModel = mNow;
    moved = Math.max(moved, Math.hypot(f.position.x - f0.position.x, f.position.y - f0.position.y, f.position.z - f0.position.z));
    if (i === steps + settle) {
      worst = Math.max(worst, 0 * px(now.pin, at0.pin));
      var end = { pin: px(now.pin, at0.pin), up: Math.max(px(now.up, at0.up), px(now.north, at0.north)) };
    }
  }
  return { worst, worstUp, moved, stepMax, modelStep, end: end! };
}

describe("Moon face Reference: Observer keeps the pin and its up still on screen (pixels at 1440 x 900)", () => {
  const LON: [number, number] = [-0.13, 51.5]; // London
  const SYD: [number, number] = [151.2, -33.9];
  const CAMS: [number, number, number][] = [[1.2, 2.5, 7], [-6, 1, -3], [0.3, 9, 0.5]];
  const path = (u: number) => greatCircle({ lat: LON[1], lon: LON[0] }, { lat: SYD[1], lon: SYD[0] }, u);

  for (const t of [0, 0.37, 1]) {
    for (const cam of CAMS) {
      it(`monopole at morph ${t}, camera ${cam.join(",")}: London to Sydney, the pin, up and north hold to a hundredth of a pixel while the observer travels thousands of kilometres`, () => {
        const r = trip((u) => { const p = path(u); return frameOf(p.lat, p.lon, t); }, cam);
        expect(r.moved).toBeGreaterThan(1); // the observer really moved (scene units; the Earth's radius is 1)
        expect(r.stepMax).toBeLessThan(0.01); // and the pin moved on the screen by less than a hundredth of a pixel from one frame to the next: a drift is followed exactly, not eased
        expect(r.worst).toBeLessThan(0.01);
        expect(r.worstUp).toBeLessThan(0.01);
      });
    }
  }
  for (const id of ["plane", "periodic"] as const) {
    it(`${id} map (its own frame): the pin and up hold through a trip`, () => {
      const s = FLAT_MODELS[id].scaleOf(0);
      const fr = flatMapFrame(id, s);
      // London to Sydney on the rectangle crosses the seam going west: a jump in the map; take a route that stays on the map for the hold test
      const a = { lat: 51.5, lon: -0.1 };
      const b = { lat: -33.9, lon: 120 };
      const r = trip((u) => fr(a.lat + (b.lat - a.lat) * u, a.lon + (b.lon - a.lon) * u), [0.5, 6, 3]);
      expect(r.worst).toBeLessThan(0.01);
      expect(r.worstUp).toBeLessThan(0.01);
    });
  }
  it("bi-polar: the observer crossing the equator jumps to the other disc; the model turns underneath smoothly (no pop), and the pin is back on its spot once it has settled", () => {
    const fr = flatMapFrame("bipolar", FLAT_MODELS.bipolar.scaleOf(0));
    const r = trip((u) => { const p = path(u); return fr(p.lat, p.lon); }, [0.5, 6, 3], 600, 60);
    expect(r.modelStep).toBeLessThan(150); // the model never moves more than this between two frames (px at 1440 x 900): eased, no snap
    expect(r.end.pin).toBeLessThan(0.01);
    expect(r.end.up).toBeLessThan(0.01);
  });
  it("the rectangle's seam: a trip across it (170 E to 170 W) eases through the jump and settles on the spot", () => {
    const fr = flatMapFrame("periodic", 1);
    const r = trip((u) => fr(10, 170 + 20 * u > 180 ? 170 + 20 * u - 360 : 170 + 20 * u), [0, 7, 2], 200, 60);
    expect(r.end.pin).toBeLessThan(0.01);
    expect(r.modelStep).toBeLessThan(150);
  });
  it("a place picked from a preset (one big jump) eases over 0.6 s: no snap on the first frame, and on the spot at the end; reduced motion goes straight there", () => {
    const base = baseCamera([1.2, 2.5, 7]);
    for (const reduced of [false, true]) {
      const ref = new ObserverReference();
      ref.set(true);
      const fA = frameOf(51.5, -0.1, 0.5);
      const fB = frameOf(-33.9, 151.2, 0.5);
      const at0 = pinOnScreen(ride(base, ref.step(fA, 1 / 60, reduced)), fA);
      const first = pinOnScreen(ride(base, ref.step(fB, 1 / 60, reduced)), fB);
      if (reduced) expect(px(first.pin, at0.pin)).toBeLessThan(0.01);
      else expect(px(first.pin, ndc(ride(base, null), new THREE.Vector3(fB.position.x, fB.position.y, fB.position.z)))).toBeLessThan(500); // first frame: the camera is the pre-jump one, the new place is just wherever it is
      let last = first;
      for (let i = 0; i < 60; i++) last = pinOnScreen(ride(base, ref.step(fB, 1 / 60, reduced)), fB);
      expect(px(last.pin, at0.pin)).toBeLessThan(0.01);
      expect(px(last.up, at0.up)).toBeLessThan(0.01);
    }
  });
  it("at the start the camera is exactly the viewer's own (anchor: no jump when the reference is switched on)", () => {
    const ref = new ObserverReference();
    ref.set(true);
    const m = ref.step(frameOf(40, 20, 0), 1 / 60, false)!;
    expect(m.pos.length()).toBeLessThan(1e-12);
    expect(Math.abs(m.quat.w)).toBeCloseTo(1, 12);
  });
  it("the observer's frame is a rigid motion: lengths and angles in the scene are untouched", () => {
    const ref = new ObserverReference();
    ref.set(true);
    ref.step(frameOf(40, 20, 0.6), 1 / 60, false);
    const m = ref.step(frameOf(-10, 130, 0.6), 1 / 60, false)!;
    expect(m.quat.length()).toBeCloseTo(1, 12);
  });
});

describe("MR-1: a fast trip on a slow frame is travel, not a jump", () => {
  const path = (u: number) => greatCircle({ lat: 38, lon: -122 }, { lat: 5, lon: 100 }, u);
  for (const [fps, steps] of [[60, 600], [15, 150], [8, 80], [4, 40]] as const) {
    it(`a 10 s trip across the globe sampled at ${fps} frames a second holds the pin and its up exactly`, () => {
      const r = trip((u) => { const q = path(u); return frameOf(q.lat, q.lon, 0); }, [1.2, 2.5, 7], steps, 0, 1 / fps);
      expect(r.worst).toBeLessThan(0.01);
      expect(r.worstUp).toBeLessThan(0.01);
    });
  }
  it("a real jump (a preset) on a normal frame is still eased, not followed", () => {
    const ref = new ObserverReference();
    ref.set(true);
    ref.step(frameOf(10, 0, 1), 1 / 60, false);
    const c = ref.step(frameOf(-30, 150, 1), 1 / 60, false)!;
    expect(c.quat.angleTo(new THREE.Quaternion())).toBeLessThan(0.05); // first frame after the jump: still the pre-jump transform
  });
});

describe("Moon face Reference: Earth is unchanged, release eases, and the inside view drops it", () => {
  it("never switched on: no move at all, whatever the frame (the Earth reference is today's behaviour)", () => {
    const ref = new ObserverReference();
    for (let i = 0; i < 5; i++) expect(ref.step(frameOf(10 * i, 20 * i, 0), 1 / 60, false)).toBeNull();
    expect(ref.active).toBe(false);
  });
  it("switching to Earth eases the move out over half a second, then nothing; reduced motion is instant", () => {
    const ref = new ObserverReference();
    ref.set(true);
    ref.step(frameOf(40, 20, 1), 1 / 60, false);
    for (let i = 0; i < 60; i++) ref.step(frameOf(-30, 150, 1), 1 / 60, false); // the jump to another place eases in over 0.6 s
    const away = ref.step(frameOf(-30, 150, 1), 1 / 60, false)!;
    const full = away.pos.length();
    expect(full).toBeGreaterThan(0.1);
    ref.set(false);
    const first = ref.step(frameOf(-30, 150, 1), 0.1, false)!;
    expect(first.pos.length()).toBeLessThan(full);
    expect(first.pos.length()).toBeGreaterThan(0);
    let frames = 0;
    let m = first as unknown;
    while (m !== null && frames < 100) {
      m = ref.step(frameOf(-30, 150, 1), 0.1, false);
      frames++;
    }
    expect(frames * 0.1).toBeLessThanOrEqual(OBSERVER_REFERENCE_EASE_SECONDS + 0.2);
    expect(ref.active).toBe(false);
    const quick = new ObserverReference();
    quick.set(true);
    quick.step(frameOf(40, 20, 1), 1 / 60, true);
    quick.step(frameOf(-30, 150, 1), 1 / 60, true);
    quick.set(false);
    expect(quick.step(frameOf(-30, 150, 1), 1 / 60, true)).toBeNull();
  });
  it("in the observer's own view there is no move, and the next outside view re-anchors (it starts as the Earth view does)", () => {
    const ref = new ObserverReference();
    ref.set(true);
    ref.step(frameOf(40, 20, 0), 1 / 60, false);
    expect(ref.step(null, 1 / 60, false)).toBeNull();
    const back = ref.step(frameOf(-30, 150, 0), 1 / 60, false)!;
    expect(back.pos.length()).toBeLessThan(1e-12);
  });
});

describe("Moon face Reference: wiring (source check)", () => {
  const read = (p: string): string => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  it("the demo offers Earth | Observer, is disabled in the observer view, and goes back to Earth on dispose", () => {
    const s = read("src/demos/moon-face/index.ts");
    expect(s).toContain('id: "reference"');
    expect(s).toContain('{ value: "observer", label: "Observer" }');
    expect(s).toContain('panel.update("reference", { disabled: f.mode === "observer" })');
    expect(s).toContain('scope.onDispose(() => stage.setReferenceFrame?.("earth"))');
  });
  it("the stage applies the ride after the camera and the sky turn, in the outside view only", () => {
    const s = read("src/engine/stage.ts");
    expect(s).toContain('this.obsRef.step(mode === "outside" ?');
    expect(s.indexOf("this.obsRef.step(")).toBeGreaterThan(s.indexOf("c.quaternion.premultiply(this.skyRefQ)"));
  });
});
