// Demo 8's integrator (src/core/air.ts) against ARCHITECTURE 6.12.8's acceptance tests, each by a route that does not use the integrator's own formulas where it can.
import { describe, expect, it } from "vitest";
import {
  SEED_LIFE, SPIN_AXIS, createAir, coriolisFAt, inertialCirclePeriodHours, inertialCirclePeriodS, placeParcel, ruleSpinAt, seedDepthForWind, seedLife, stepAir, stormSeedForceMagnitude, stormSpinReading, unitAt,
  velocityAfterSpinUp, type AirState, type StormSeed,
} from "../src/core/air";
import { OMEGA_RAD_S, cycloneSpin, gradientWindMs, inertialPeriodHours, type V3 } from "../src/core/cyclone";
import { DEG, globePoint } from "../src/core/geo";

const OM = 1; // sim units: Omega = 1 rad/s, a day is 2 pi s
const AXIS: V3 = [0, OM, 0];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
const get = (s: AirState, i: number): { p: V3; w: V3 } => ({ p: [s.p[3 * i]!, s.p[3 * i + 1]!, s.p[3 * i + 2]!], w: [s.w[3 * i]!, s.w[3 * i + 1]!, s.w[3 * i + 2]!] });
const setW = (s: AirState, i: number, w: V3): void => { s.w[3 * i] = w[0]; s.w[3 * i + 1] = w[1]; s.w[3 * i + 2] = w[2]; };
const eastNorth = (p: V3): { e: V3; n: V3 } => {
  // east = axis x p normalised (counter-clockwise about +Y seen from above, i.e. eastward); north = p x east
  const e0 = cross([0, 1, 0], p);
  const l = norm(e0);
  const e: V3 = l < 1e-12 ? [1, 0, 0] : [e0[0] / l, e0[1] / l, e0[2] / l];
  return { e, n: cross(p, e) };
};
const heading = (p: V3, w: V3): number => { const { e, n } = eastNorth(p); return Math.atan2(dot(w, n), dot(w, e)); };
const wrap = (d: number): number => ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;

describe("the axes and the two periods", () => {
  it("the stage's axes: latitude is the height on +Y, longitude 0 on +Z, east is a turn about +Y that sends +Z to +X; the parcels' f = 2 Omega . p is 2 Omega sin(latitude)", () => {
    const s = createAir(1);
    placeParcel(s, 0, 30, 20);
    expect(get(s, 0).p).toEqual(Array.from(globePoint(30, 20)));
    expect(unitAt(-45, 100)).toEqual(Array.from(globePoint(-45, 100)));
    for (const lat of [10, 30, 60, -30, 0]) expect(coriolisFAt(AXIS, unitAt(lat, 77))).toBeCloseTo(2 * OM * Math.sin(lat * DEG), 14);
    expect(coriolisFAt(AXIS, unitAt(0, 0))).toBeCloseTo(0, 15);
    expect(SPIN_AXIS).toEqual([0, 1, 0]);
  });
  it("the inertial period is pi / (Omega sin(latitude)) in sim time and about 12 h / sin(latitude) on the real clock: 24 h at 30 degrees, 17 h at 45, 14 h at 60, none at the equator", () => {
    expect(inertialCirclePeriodS(1, 30)).toBeCloseTo(2 * Math.PI, 12);
    expect(inertialCirclePeriodS(1, 0)).toBe(Infinity);
    expect(inertialCirclePeriodHours(30)).toBeCloseTo(23.93, 1);
    expect(inertialCirclePeriodHours(45)).toBeCloseTo(16.92, 1);
    expect(inertialCirclePeriodHours(60)).toBeCloseTo(13.82, 1);
    for (const lat of [10, 30, 60, -45]) expect(inertialCirclePeriodHours(lat)).toBeCloseTo(inertialPeriodHours(lat), 9); // the same number as cyclone.ts
    // on screen with a 24 s day: (dayLen / 2) / sin(latitude) = 24 s at 30 degrees (the same ratio as 24 h on the real clock), 12 s at the poles
    expect(inertialCirclePeriodS((2 * Math.PI) / 24, 30)).toBeCloseTo(24, 9);
    expect(inertialCirclePeriodS((2 * Math.PI) / 24, 90)).toBeCloseTo(12, 9);
    expect(OMEGA_RAD_S).toBeGreaterThan(0);
  });
});

describe("test 1 and 2: f, and the inertial circle (a parcel pushed at about 1 m/s at 30 degrees)", () => {
  for (const lat of [30, -30, 60, 10, -10]) {
    it(`latitude ${lat}: the heading turns a full circle in pi / (Omega sin lat) to within 1 %, clockwise from above in the north and counter-clockwise in the south, radius about U / f`, () => {
      const s = createAir(1);
      placeParcel(s, 0, lat, 0);
      const U = 0.002; // 0.002 Omega R, about 1 m/s
      const { e } = eastNorth(get(s, 0).p);
      setW(s, 0, [U * e[0], U * e[1], U * e[2]]);
      const T = inertialCirclePeriodS(OM, lat);
      const n = 4000, dt = T / n;
      let total = 0, prev = heading(get(s, 0).p, get(s, 0).w);
      let maxDist = 0;
      const start = get(s, 0).p;
      for (let i = 0; i < n; i++) {
        stepAir(s, dt, { omega: AXIS, gamma: 0 });
        const { p, w } = get(s, 0);
        const h = heading(p, w);
        total += wrap(h - prev);
        prev = h;
        maxDist = Math.max(maxDist, Math.acos(Math.min(1, dot(p, start))));
      }
      // f varies across the circle (the beta effect): 1 % where the circle is small against the latitude's scale (30 and 60 degrees), a few percent at 10 degrees
      const tol = Math.abs(lat) >= 30 ? 0.01 : 0.05;
      expect(Math.abs(Math.abs(total) / (2 * Math.PI) - 1), `${lat}`).toBeLessThan(tol);
      expect(Math.sign(total)).toBe(lat > 0 ? -1 : 1);
      // the circle's diameter is 2 U / f in arc: the farthest the parcel gets from where it started
      const f = 2 * OM * Math.abs(Math.sin(lat * DEG));
      expect(Math.abs(maxDist / (2 * U / f) - 1), `${lat}`).toBeLessThan(Math.abs(lat) >= 30 ? 0.03 : 0.08);
    });
  }
  it("the period lengthens a little with speed because the circle is a finite part of the sphere (not an integrator error: it does not change with the step); at 0.02 Omega R it is a few percent", () => {
    const run = (U: number, steps: number): number => {
      const s = createAir(1);
      placeParcel(s, 0, 30, 0);
      const { e } = eastNorth(get(s, 0).p);
      setW(s, 0, [U * e[0], U * e[1], U * e[2]]);
      const T = inertialCirclePeriodS(OM, 30), dt = T / steps;
      let total = 0, prev = heading(get(s, 0).p, get(s, 0).w);
      for (let i = 0; i < steps; i++) { stepAir(s, dt, { omega: AXIS, gamma: 0 }); const h = heading(get(s, 0).p, get(s, 0).w); total += wrap(h - prev); prev = h; }
      return Math.abs(total) / (2 * Math.PI);
    };
    const coarse = run(0.02, 1000), fine = run(0.02, 8000);
    expect(Math.abs(coarse - fine)).toBeLessThan(1e-4); // step-independent
    expect(fine).toBeLessThan(0.99); // a full circle is not complete in T: the period is longer
    expect(fine).toBeGreaterThan(0.94);
  });
});

describe("test 3: calm air stays calm, and without friction or forcing the speed is conserved", () => {
  it("w = 0 stays exactly 0 over 10,000 steps at any axis and spin, with no forcing; the position does not move by an ulp", () => {
    for (const om of [[0, 1, 0], [1, 0, 0], [0.3, -0.5, 0.8], [3, 2, -1]] as V3[]) {
      const s = createAir(5);
      [[10, 20], [-40, 100], [0, 0], [89, 5], [-60, -170]].forEach(([la, lo], i) => placeParcel(s, i, la!, lo!));
      const before = Array.from(s.p);
      for (let i = 0; i < 10000; i++) stepAir(s, 1 / 60, { omega: om, gamma: 0.9 });
      expect(Array.from(s.w).every((x) => x === 0)).toBe(true);
      expect(Array.from(s.p)).toEqual(before);
    }
  });
  it("with gamma = 0 and no forcing |w| is conserved to 1e-12 over 10,000 steps (a rotation, a great-circle advance), and the parcel stays on the sphere", () => {
    const s = createAir(3);
    placeParcel(s, 0, 40, 10); placeParcel(s, 1, -25, 200); placeParcel(s, 2, 70, -90);
    [0.05, 0.3, 0.9].forEach((v, i) => { const { p } = get(s, i); const { e } = eastNorth(p); setW(s, i, [v * e[0], v * e[1], v * e[2]]); });
    const speed0 = [0, 1, 2].map((i) => norm(get(s, i).w));
    for (let i = 0; i < 10000; i++) stepAir(s, 1 / 60, { omega: [0.2, 1, -0.4], gamma: 0 });
    [0, 1, 2].forEach((i) => {
      const { p, w } = get(s, i);
      expect(Math.abs(norm(w) - speed0[i]!) / speed0[i]!, `parcel ${i}`).toBeLessThan(1e-12);
      expect(Math.abs(norm(p) - 1)).toBeLessThan(1e-12);
      expect(Math.abs(dot(p, w))).toBeLessThan(1e-12); // still tangent
    });
  });
});

/** A ring of parcels (rings of increasing radius, evenly spaced, deterministic and symmetric) around a seed, at rest. */
function around(c: V3, r0: number): AirState {
  const rings = [0.4, 0.8, 1.2, 1.6, 2.0, 2.4, 2.8], per = 24;
  const s = createAir(rings.length * per);
  const { e, n } = eastNorth(c);
  let k = 0;
  for (const r of rings) for (let j = 0; j < per; j++) {
    const a = (2 * Math.PI * j) / per, d = r * r0;
    const t: V3 = [Math.cos(a) * e[0] + Math.sin(a) * n[0], Math.cos(a) * e[1] + Math.sin(a) * n[1], Math.cos(a) * e[2] + Math.sin(a) * n[2]];
    s.p[3 * k] = c[0] * Math.cos(d) + t[0] * Math.sin(d); s.p[3 * k + 1] = c[1] * Math.cos(d) + t[1] * Math.sin(d); s.p[3 * k + 2] = c[2] * Math.cos(d) + t[2] * Math.sin(d);
    k++;
  }
  return s;
}
/** Run a seed at latitude lat for `days` of the sim's day and return the measured spin. */
function spinAt(lat: number, days = 1.5, lon = 30): { meanL: number; count: number } {
  const r0 = 0.1;
  const c = unitAt(lat, lon);
  const D = seedDepthForWind(0.1 * OM, OM, 20, r0); // the toy strength: balanced wind 0.1 Omega R at 20 degrees
  const seed: StormSeed = { c, r0, depth: D };
  const s = around(c, r0);
  const dt = 0.02, steps = Math.round((days * 2 * Math.PI) / dt);
  for (let i = 0; i < steps; i++) stepAir(s, dt, { omega: AXIS, gamma: 0.25 * OM, seeds: [seed] });
  const r = stormSpinReading(s, { c, r0 });
  return { meanL: r.meanL, count: r.count };
}

describe("test 4: the inflow turns to the right in the north and to the left in the south; the sense is the sign of f; nothing at the equator", () => {
  const north = spinAt(20), south = spinAt(-20), at1 = spinAt(1), at0 = spinAt(0), at5 = spinAt(5), at45 = spinAt(45);
  it("a seed at 20 N spins counter-clockwise (positive), at 20 S clockwise and equal in size to 5 %", () => {
    expect(north.meanL).toBeGreaterThan(1e-3);
    expect(south.meanL).toBeLessThan(-1e-3);
    expect(Math.abs(south.meanL / north.meanL + 1)).toBeLessThan(0.05);
    expect(north.count).toBeGreaterThan(20);
  });
  it("at 1 degree the spin is below 15 % of the 20-degree value and at 0 degrees below 5 %; it grows with latitude", () => {
    expect(Math.abs(at1.meanL)).toBeLessThan(0.15 * north.meanL);
    expect(Math.abs(at0.meanL)).toBeLessThan(0.05 * north.meanL);
    expect(Math.abs(at5.meanL)).toBeGreaterThan(Math.abs(at1.meanL));
    expect(Math.abs(at5.meanL)).toBeLessThan(north.meanL);
    expect(at45.meanL).toBeGreaterThan(0);
  });
  it("the measured sense agrees with the observed rule (cycloneSpin) at the four preset latitudes: Katrina 26 N, Haiyan 10 N, Yasi 17 S, Catarina 28.5 S", () => {
    for (const lat of [26, 10, -17, -28.5]) {
      const m = spinAt(lat, 1.5, 50);
      expect(Math.sign(m.meanL), `lat ${lat}`).toBe(cycloneSpin(lat) === "counter-clockwise" ? 1 : -1);
      expect(ruleSpinAt(lat)).toBe(lat > 0 ? "counter-clockwise" : "clockwise");
    }
  });
  it("the spin measured with the same seed and the other hemisphere's mirror is the same size: mirror about the equator flips only the sign", () => {
    for (const lat of [8, 20, 35]) {
      const a = spinAt(lat, 1, 70), b = spinAt(-lat, 1, 70);
      expect(a.meanL).toBeGreaterThan(0);
      expect(Math.abs(b.meanL / a.meanL + 1), `lat ${lat}`).toBeLessThan(0.05);
    }
  });
});

describe("test 4b: the seed's life and strength", () => {
  it("the bowl's inward pull is largest at d = r0, zero at the centre and fading outside; D gives a balanced wind of 0.1 Omega R at 20 degrees by the gradient-wind relation", () => {
    const r0 = 0.1, D = 1;
    const at = (d: number): number => stormSeedForceMagnitude(d, r0, D);
    expect(at(0)).toBe(0);
    expect(at(r0)).toBeGreaterThan(at(0.5 * r0));
    expect(at(r0)).toBeGreaterThan(at(2 * r0));
    expect(at(r0)).toBeCloseTo(D * Math.exp(-0.5) / r0, 12);
    const depth = seedDepthForWind(0.1 * OM, OM, 20, r0);
    const Gpeak = stormSeedForceMagnitude(r0, r0, depth); // rad / s^2 with R = 1
    // gradient wind with f in rad/s and the radius in metres, scaled: V is the same number in R-units
    const Rm = 6371008.8, Vms = gradientWindMs(Gpeak * Rm, r0 * Rm / 1000, 20)!;
    // gradientWindMs uses the real Omega; the sim's Omega is 1, so compare through the balance itself
    expect(0.1 * 0.1 / r0 + 2 * OM * Math.sin(20 * DEG) * 0.1).toBeCloseTo(Gpeak, 12);
    expect(Vms).toBeGreaterThan(0);
  });
  it("a seed ramps up over half a day, holds, and fills over a day; it fills much faster where f is small (the equator rule), and never goes negative or above 1", () => {
    const L = (age: number, lat: number): number => seedLife(age, Math.abs(Math.sin(lat * DEG)));
    expect([L(0, 20), L(-1, 20)]).toEqual([0, 0]);
    expect(L(0.25, 20)).toBeGreaterThan(0.3);
    expect(L(0.25, 20)).toBeLessThan(0.7);
    expect(L(SEED_LIFE.rampDays, 20)).toBe(1);
    expect(L(SEED_LIFE.rampDays + SEED_LIFE.holdDays, 20)).toBe(1);
    expect(L(SEED_LIFE.rampDays + SEED_LIFE.holdDays + 0.5, 20)).toBeCloseTo(0.5, 1); // 20 degrees: |f| above the critical value, so the full day to fill
    expect(L(SEED_LIFE.rampDays + SEED_LIFE.holdDays + 1, 20)).toBe(0);
    // 20 degrees is past f_c (10 degrees): full fill time; 5 degrees is half; 0 degrees is at once
    expect(L(SEED_LIFE.rampDays + SEED_LIFE.holdDays + 0.51, 5)).toBe(0); // 5 degrees: f is half the critical value, so half a day to fill
    expect(L(SEED_LIFE.rampDays + SEED_LIFE.holdDays + 0.01, 0)).toBe(0);
    expect(L(SEED_LIFE.rampDays + SEED_LIFE.holdDays + 0.1, 5)).toBeLessThan(L(SEED_LIFE.rampDays + SEED_LIFE.holdDays + 0.1, 20));
    for (let a = 0; a < 5; a += 0.05) for (const lat of [0, 3, 10, 40]) { const v = L(a, lat); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
  });
});

describe("test 5: frame consistency (Space and Earth are one physics)", () => {
  it("with the balance force off and no friction or forcing, a free parcel's inertial path is a great circle at constant speed (second-order scheme: the error falls with the step)", () => {
    const run = (dt: number, T: number) => {
      const s = createAir(1);
      placeParcel(s, 0, 35, 0);
      const { e, n } = eastNorth(get(s, 0).p);
      setW(s, 0, [0.15 * e[0] + 0.1 * n[0], 0.15 * e[1] + 0.1 * n[1], 0.15 * e[2] + 0.1 * n[2]]);
      // inertial velocity at t = 0: the relative velocity plus the ground's own motion Omega x p
      const p0 = get(s, 0).p, w0 = get(s, 0).w;
      const g0 = cross(AXIS, p0);
      const vI: V3 = [w0[0] + g0[0], w0[1] + g0[1], w0[2] + g0[2]];
      const sp = norm(vI);
      const eh: V3 = [vI[0] / sp, vI[1] / sp, vI[2] / sp];
      let worst = 0;
      const steps = Math.round(T / dt);
      for (let i = 1; i <= steps; i++) {
        stepAir(s, dt, { omega: AXIS, gamma: 0, balanced: false });
        const t = i * dt;
        const { p } = get(s, 0);
        // the inertial position is the ground position turned by Omega t about +Y (east): R_y(theta) sends +Z toward +X
        const th = OM * t, c = Math.cos(th), sn = Math.sin(th);
        const I: V3 = [p[0] * c + p[2] * sn, p[1], -p[0] * sn + p[2] * c];
        const a = sp * t; // arc length travelled on the great circle through p0 with direction eh
        const want: V3 = [p0[0] * Math.cos(a) + eh[0] * Math.sin(a), p0[1] * Math.cos(a) + eh[1] * Math.sin(a), p0[2] * Math.cos(a) + eh[2] * Math.sin(a)];
        worst = Math.max(worst, norm([I[0] - want[0], I[1] - want[1], I[2] - want[2]]));
      }
      return worst;
    };
    const coarse = run(1 / 30, 5), fine = run(1 / 120, 5), finer = run(1 / 480, 5);
    expect(finer).toBeLessThan(fine);
    expect(fine).toBeLessThan(coarse);
    expect(fine / finer).toBeGreaterThan(8); // second order: 4x the steps gives about 16x less error
    expect(finer).toBeLessThan(2e-6);
  });
  it("the physics state does not know which view is on: the same run twice is bit-identical (the reference only turns the camera)", () => {
    const make = () => { const s = createAir(20); for (let i = 0; i < 20; i++) { placeParcel(s, i, -80 + 8 * i, 18 * i); setW(s, i, [0.001 * i, 0, 0]); const { p } = get(s, i); const { e } = eastNorth(p); setW(s, i, [0.01 * e[0], 0.01 * e[1], 0.01 * e[2]]); } return s; };
    const a = make(), b = make();
    const seed: StormSeed = { c: unitAt(20, 40), r0: 0.1, depth: 0.02 };
    for (let i = 0; i < 500; i++) { stepAir(a, 1 / 60, { omega: AXIS, gamma: 0.25, seeds: [seed] }); stepAir(b, 1 / 60, { omega: AXIS, gamma: 0.25, seeds: [seed] }); }
    expect(Array.from(a.p)).toEqual(Array.from(b.p));
    expect(Array.from(a.w)).toEqual(Array.from(b.w));
  });
});

describe("test 6: spin-up (the Euler term and the lag)", () => {
  it("right after a sudden spin the air has the relative velocity -(Omega x p), tangent; at the spin's equator its size is |Omega|; the spin's poles see none", () => {
    const om: V3 = [2, 0, 0];
    const eq = velocityAfterSpinUp(unitAt(0, 0), om); // p = +Z, on the spin's equator (perpendicular to +X)
    expect(norm(eq as V3)).toBeCloseTo(2, 12);
    const pole = velocityAfterSpinUp([1, 0, 0], om);
    expect(norm(pole as V3)).toBeCloseTo(0, 12);
    for (const [la, lo] of [[10, 20], [-40, 100], [70, -60]]) {
      const p = unitAt(la!, lo!), v = velocityAfterSpinUp(p, om);
      expect(dot(v as V3, p)).toBeCloseTo(0, 12);
      const full = cross(om, p);
      expect(norm(v as V3)).toBeLessThanOrEqual(norm(full) + 1e-12);
    }
  });
  it("then friction takes it away as exp(-gamma t) to 1 % for a parcel at the spin's equator, where f = 0 and it just slides along the equator", () => {
    const om: V3 = [2, 0, 0], gamma = 0.9;
    const s = createAir(1);
    placeParcel(s, 0, 0, 0); // +Z: on the equator of the spin about +X
    const v0 = velocityAfterSpinUp(get(s, 0).p, om);
    setW(s, 0, v0 as V3);
    for (const t of [0.3, 1, 2.5]) {
      const s2 = createAir(1);
      placeParcel(s2, 0, 0, 0);
      setW(s2, 0, v0 as V3);
      const dt = 1 / 120;
      for (let i = 0; i < Math.round(t / dt); i++) stepAir(s2, dt, { omega: om, gamma });
      expect(norm(get(s2, 0).w) / (2 * Math.exp(-gamma * t)), `t=${t}`).toBeGreaterThan(0.99);
      expect(norm(get(s2, 0).w) / (2 * Math.exp(-gamma * t))).toBeLessThan(1.01);
      expect(Math.abs(coriolisFAt(om, get(s2, 0).p))).toBeLessThan(1e-9); // it stayed on the spin's equator
    }
  });
  it("a spin that is still being applied (alpha) drags the air backward against the ground: the first push is -(alpha x p), tangent, and a parcel at the spin's pole stays at rest", () => {
    const s = createAir(2);
    placeParcel(s, 0, 0, 0); // +Z, on the equator of a spin about +X
    s.p[3] = 1; s.p[4] = 0; s.p[5] = 0; // parcel 1 at the spin's pole (+X)
    stepAir(s, 0.01, { omega: [0, 0, 0], alpha: [2, 0, 0], gamma: 0 });
    const w0 = get(s, 0).w;
    // alpha x p = (2,0,0) x (0,0,1) = (0,-2,0): the ground at +Z moves toward -y, and the air is pushed the other way, -(alpha x p) = +y (it lags)
    expect(w0[1]).toBeCloseTo(0.02, 7);
    expect(Math.abs(w0[0]) + Math.abs(w0[2])).toBeLessThan(1e-5); // only the great-circle advance of the first half step turns a little of it
    expect(norm(get(s, 1).w)).toBeLessThan(1e-12);
  });
});

describe("test 7: the step is fast enough (printed for the record)", () => {
  it("12,000 parcels, two substeps of 1/120 s with four storm seeds: median ms per frame", () => {
    const n = 12000, s = createAir(n);
    for (let i = 0; i < n; i++) { placeParcel(s, i, -85 + 170 * ((i * 0.618033988749895) % 1), (i * 137.508) % 360 - 180); const { p } = get(s, i); const { e } = eastNorth(p); setW(s, i, [0.01 * e[0], 0.01 * e[1], 0.01 * e[2]]); }
    const seeds: StormSeed[] = [[26, -89], [10, 130], [-17, 150], [-28, -46]].map(([la, lo]) => ({ c: unitAt(la!, lo!), r0: 0.1, depth: 0.02 }));
    const times: number[] = [];
    for (let f = 0; f < 40; f++) {
      const t0 = performance.now();
      stepAir(s, 1 / 120, { omega: AXIS, gamma: 0.25, seeds }); stepAir(s, 1 / 120, { omega: AXIS, gamma: 0.25, seeds });
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    const median = times[Math.floor(times.length / 2)]!;
    // eslint-disable-next-line no-console
    process.stderr.write(`air bench: 12,000 parcels, 2 substeps, 4 seeds: median ${median.toFixed(2)} ms per frame (target 3 ms on the dev laptop)\n`);
    expect(median).toBeLessThan(150); // a generous bound so a busy machine running the whole suite in parallel does not fail (alone it is about 4 ms); the target is in the printed line
  });
});
