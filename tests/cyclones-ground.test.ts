// Demo 8: the ground's own turning (ARCHITECTURE 6.12.3 to 6.12.5): the grabbed point follows the finger exactly, about any axis; the steady Earth turn is eastward; coasting decays at the bearing friction.
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GroundSpin, SNOW_BEARING_FRICTION, SNOW_MAX_OMEGA, turnAboutCentre, turnBetween } from "../src/demos/cyclones/ground";

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).normalize();
const near = (a: THREE.Vector3, b: THREE.Vector3, tol = 1e-9): boolean => a.distanceTo(b) < tol;

describe("turnBetween and turnAboutCentre", () => {
  it("takes a to b, for random pairs and the two degenerate ones", () => {
    let seed = 7;
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let i = 0; i < 200; i++) {
      const a = V(rnd(), rnd(), rnd()), b = V(rnd(), rnd(), rnd());
      expect(near(a.clone().applyQuaternion(turnBetween(a, b)), b)).toBe(true);
    }
    const a = V(1, 2, 3);
    expect(near(a.clone().applyQuaternion(turnBetween(a, a.clone())), a)).toBe(true);
    expect(near(a.clone().applyQuaternion(turnBetween(a, a.clone().negate())), a.clone().negate())).toBe(true);
  });
  it("on the disc, a turn that sends +Z to +X is positive (eastward, counter-clockwise from above)", () => {
    const q = turnAboutCentre(0, 1, 1, 0);
    expect(q.clone().normalize().y).toBeGreaterThan(0);
    expect(near(new THREE.Vector3(0, 0, 1).applyQuaternion(q), new THREE.Vector3(1, 0, 0))).toBe(true);
    // the centre has no direction: no turn
    expect(turnAboutCentre(0, 0, 1, 1).w).toBe(1);
  });
});

describe("the steady Earth turn (Simulate reality)", () => {
  it("is eastward: longitude 0 goes to longitude +theta, and the inertial axis is +Y", () => {
    const g = new GroundSpin();
    const w = 2 * Math.PI / 24;
    for (let i = 0; i < 600; i++) g.stepSteady(1 / 60, w); // 10 s
    const th = w * 10;
    const p = new THREE.Vector3(0, 0, 1).applyQuaternion(g.Q); // a point on the equator at longitude 0, where it is in space now
    expect(near(p, new THREE.Vector3(Math.sin(th), 0, Math.cos(th)), 1e-9)).toBe(true);
    const gr = g.inGroundAxes();
    expect(gr.omega[0]).toBeCloseTo(0, 12);
    expect(gr.omega[1]).toBeCloseTo(w, 12);
    expect(gr.alpha).toEqual([0, 0, 0]);
  });
});

describe("Snow globe: the globe follows the finger", () => {
  it("the grabbed point ends up exactly where the pointer's point was, in space, about any axis", () => {
    let seed = 11;
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    const g = new GroundSpin();
    g.Q.setFromAxisAngle(V(rnd(), rnd(), rnd()), 1.3); // some starting orientation
    for (let i = 0; i < 100; i++) {
      const gPrev = V(rnd(), rnd(), rnd()), gNow = V(rnd(), rnd(), rnd());
      const inertialOfNow = gNow.clone().applyQuaternion(g.Q);
      g.grab();
      g.follow(turnBetween(gPrev, gNow));
      expect(near(gPrev.clone().applyQuaternion(g.Q), inertialOfNow, 1e-9)).toBe(true);
    }
  });
  it("a finger turning the grabbed point at 1.5 rad/s about an inertial axis gives that spin, once the 80 ms low-pass has settled", () => {
    const g = new GroundSpin();
    const axis = V(0.3, 0.8, -0.5);
    const rate = 1.5, dt = 1 / 60;
    const grabbed = axis.clone().cross(V(0, 0, 1)).normalize(); // 90 degrees from the axis, so the finger's great-circle arc is a turn about the axis itself
    g.grab();
    for (let i = 0; i < 60; i++) {
      const before = grabbed.clone().applyQuaternion(g.Q);
      const target = before.clone().applyAxisAngle(axis, rate * dt);
      // the pointer's point in the ground's axes now: the grabbed point is at `before` in space; the finger is at `target`
      const inv = g.Q.clone().invert();
      g.follow(turnBetween(before.clone().applyQuaternion(inv), target.clone().applyQuaternion(inv)));
      g.stepSnow(dt);
    }
    expect(g.omega.length()).toBeGreaterThan(1.45);
    expect(g.omega.length()).toBeLessThan(1.55);
    const dir = g.omega.clone().normalize();
    expect(dir.dot(axis)).toBeGreaterThan(0.99);
  });
  it("let go, it coasts: the spin decays at the bearing friction and the orientation keeps turning; Stop zeroes it; the cap holds", () => {
    const g = new GroundSpin();
    g.push(V(0, 1, 0).multiplyScalar(2));
    const w0 = g.omega.length();
    for (let i = 0; i < 60; i++) g.stepSnow(1 / 60);
    expect(g.omega.length()).toBeCloseTo(w0 * Math.exp(-SNOW_BEARING_FRICTION), 3);
    expect(Math.abs(new THREE.Euler().setFromQuaternion(g.Q).y)).toBeGreaterThan(0.5);
    // alpha is the change of omega: negative along the spin while it slows
    expect(g.alpha.y).toBeLessThan(0);
    g.stop();
    expect(g.omega.length()).toBe(0);
    g.push(V(1, 1, 1).multiplyScalar(100));
    expect(g.omega.length()).toBeCloseTo(SNOW_MAX_OMEGA, 9);
  });
  it("a held globe that is not moved stops: the measured spin falls to zero", () => {
    const g = new GroundSpin();
    g.push(V(0, 1, 0).multiplyScalar(3));
    g.grab();
    for (let i = 0; i < 60; i++) g.stepSnow(1 / 60);
    expect(g.omega.length()).toBeLessThan(1e-3);
  });
  it("the spin handed to the air is in the ground's own axes: a turn of the ground about its own +X, seen from the ground, stays along +X", () => {
    const g = new GroundSpin();
    g.Q.setFromAxisAngle(V(0, 0, 1), 1.0);
    g.omega.set(1, 0, 0).applyQuaternion(g.Q); // the inertial vector of a spin about the ground's own +X
    const gr = g.inGroundAxes();
    expect(gr.omega[0]).toBeCloseTo(1, 12);
    expect(gr.omega[1]).toBeCloseTo(0, 12);
    expect(gr.omega[2]).toBeCloseTo(0, 12);
  });
});
