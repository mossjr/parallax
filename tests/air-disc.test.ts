// Demo 8 on the disc (ARCHITECTURE 6.12.7): the same integrator on the plane. The same oracle as the globe's where it applies, plus the things only the disc has:
// f = 2 Omega everywhere (one sign on the whole disc), no Coriolis at all when it is not turning, the Euler term growing with the radius, the rim, and the centrifugal figures the panel prints.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createAir, discCentrifugal, parcelsPastRim, placeParcelDisc, seedDepthForWind, seedLife, stepAir, stormSpinReading, type AirState, type StormSeed } from "../src/core/air";
import { AIR_SIM, presetSpinTable, ringsAround, runSeed } from "../src/core/air-presets";
import { OMEGA_RAD_S, type V3 } from "../src/core/cyclone";
import { EARTH_RADIUS_KM } from "../src/core/geo";

vi.setConfig({ testTimeout: 60000 }); // the seed runs are real simulations: a few seconds each, more on a busy machine
const OM = 1;
const UP: V3 = [0, OM, 0];
const at = (s: AirState, i: number): { p: V3; w: V3 } => ({ p: [s.p[3 * i]!, s.p[3 * i + 1]!, s.p[3 * i + 2]!], w: [s.w[3 * i]!, s.w[3 * i + 1]!, s.w[3 * i + 2]!] });
const wrap = (d: number): number => ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
/** The heading seen from above: 0 along +x (east), counter-clockwise positive, with north at -z. */
const heading = (w: V3): number => Math.atan2(-w[2], w[0]);

describe("the disc's inertial circle: f = 2 Omega, the same sign and size at every radius", () => {
  for (const [x, z] of [[0, 0], [0.5, 0.3], [2, -1], [3, 0.5], [-2.5, -2.5]] as const) {
    it(`from (${x}, ${z}) a push of 0.01 turns clockwise from above (a right turn, as in the north), a full circle in pi / Omega to 1e-3, the circle's diameter 2 U / f`, () => {
      const s = createAir(1);
      placeParcelDisc(s, 0, x, z);
      const U = 0.01;
      s.w[0] = U; // east
      const T = Math.PI / OM, n = 4000, dt = T / n;
      let total = 0, prev = heading(at(s, 0).w), far = 0;
      for (let i = 0; i < n; i++) {
        stepAir(s, dt, { omega: UP, gamma: 0, surface: "disc" });
        const h = heading(at(s, 0).w);
        total += wrap(h - prev); prev = h;
        far = Math.max(far, Math.hypot(at(s, 0).p[0] - x, at(s, 0).p[2] - z));
      }
      expect(total / (2 * Math.PI)).toBeCloseTo(-1, 3);
      expect(far / (2 * U / (2 * OM))).toBeCloseTo(1, 3);
      expect(at(s, 0).p[1]).toBe(0);
    });
  }
  it("a disc turned the other way (Omega < 0) turns the push the other way, by the same amount", () => {
    const run = (om: number): number => {
      const s = createAir(1); placeParcelDisc(s, 0, 1, 1); s.w[0] = 0.01;
      let total = 0, prev = heading(at(s, 0).w);
      for (let i = 0; i < 1000; i++) { stepAir(s, 0.01, { omega: [0, om, 0], gamma: 0, surface: "disc" }); const h = heading(at(s, 0).w); total += wrap(h - prev); prev = h; }
      return total;
    };
    expect(run(1) / run(-1)).toBeCloseTo(-1, 12);
  });
});

describe("the stationary disc: no Coriolis, no preference", () => {
  it("with Omega = 0 a free parcel keeps its heading and speed exactly (a straight line), friction only slows it", () => {
    const s = createAir(1); placeParcelDisc(s, 0, 1, 1); s.w[0] = 0.01; s.w[2] = -0.02;
    const h0 = heading(at(s, 0).w);
    for (let i = 0; i < 2000; i++) stepAir(s, 0.01, { omega: [0, 0, 0], gamma: 0, surface: "disc" });
    expect(heading(at(s, 0).w)).toBeCloseTo(h0, 14);
    expect(at(s, 0).p[0]).toBeCloseTo(1 + 20 * 0.01, 12);
    expect(at(s, 0).p[2]).toBeCloseTo(1 + 20 * -0.02, 12);
    for (let i = 0; i < 1000; i++) stepAir(s, 0.01, { omega: [0, 0, 0], gamma: 0.5, surface: "disc" });
    expect(heading(at(s, 0).w)).toBeCloseTo(h0, 14);
    expect(Math.hypot(at(s, 0).w[0], at(s, 0).w[2])).toBeCloseTo(Math.hypot(0.01, 0.02) * Math.exp(-0.5 * 10), 10);
  });
  it("a seed makes no net spin at four places (centre, mid-radius, near the rim, the far side): |L| under 1e-15, against 3.7e-3 when the disc turns", () => {
    for (const [lat, lon] of [[89.9, 0], [45, 30], [5, 100], [-20, -170]] as const) {
      const a = runSeed("disc-stationary", lat, lon), b = runSeed("disc-spinning", lat, lon);
      expect(Math.abs(a.meanL), `${lat}`).toBeLessThan(1e-15);
      expect(b.meanL).toBeGreaterThan(3e-3);
    }
  });
  it("the air runs straight in toward the low and sloshes through it: the radial velocity is inward at first and the parcel crosses the centre", () => {
    const s = createAir(1); placeParcelDisc(s, 0, 0.2, 0);
    const seed: StormSeed = { c: [0, 0, 0], r0: 0.1, depth: 0.0278 };
    let crossed = false, inward = false;
    for (let i = 0; i < 4000; i++) {
      stepAir(s, 0.005, { omega: [0, 0, 0], gamma: 0.05, seeds: [seed], surface: "disc" });
      const { p, w } = at(s, 0);
      if (i < 20 && w[0] < 0) inward = true;
      if (p[0] < 0) crossed = true;
      expect(Math.abs(p[2])).toBeLessThan(1e-12); // no sideways push: nothing turns it
    }
    expect(inward).toBe(true);
    expect(crossed).toBe(true);
  });
});

describe("the spinning disc: every storm turns the same way, at every place", () => {
  const places: [number, number][] = [[89.9, 0], [60, -40], [30, 120], [8, -100], [-30, 20], [-60, 160]];
  const runs = places.map(([la, lo]) => runSeed("disc-spinning", la, lo));
  it("counter-clockwise for a counter-clockwise disc, at the centre, mid-radius, the rim region and the far side, to 1 % the same size (the rim never changes a storm)", () => {
    for (const r of runs) { expect(r.sense).toBe("counter-clockwise"); expect(Math.abs(r.meanL / runs[0]!.meanL - 1)).toBeLessThan(0.01); }
  });
  it("clockwise and the same size when the disc is turned the other way", () => {
    for (const [la, lo] of places.slice(0, 3)) {
      const a = runSeed("disc-spinning", la, lo), b = runSeed("disc-spinning", la, lo, { spinSign: -1 });
      expect(b.sense).toBe("clockwise");
      expect(b.meanL / a.meanL).toBeCloseTo(-1, 6);
    }
  });
});

describe("the balanced state, speed, the Euler term and the frame, on the disc", () => {
  it("calm air stays calm at any spin and any alpha, to the bit, and never leaves y = 0", () => {
    const s = createAir(4); [[0, 0], [1, 2], [-3, 1], [2.5, -2.5]].forEach(([x, z], i) => placeParcelDisc(s, i, x!, z!));
    const before = Array.from(s.p);
    for (let i = 0; i < 5000; i++) stepAir(s, 1 / 60, { omega: [0, 3, 0], gamma: 0.9, surface: "disc" });
    expect(Array.from(s.w).every((x) => x === 0)).toBe(true);
    expect(Array.from(s.p)).toEqual(before);
  });
  it("with gamma = 0 and no forcing the speed is conserved to 1e-12 over 10,000 steps", () => {
    const s = createAir(2); placeParcelDisc(s, 0, 1, 0); placeParcelDisc(s, 1, -2, 2); s.w[0] = 0.3; s.w[3] = -0.1; s.w[5] = 0.4;
    const sp = [0, 1].map((i) => Math.hypot(at(s, i).w[0], at(s, i).w[2]));
    for (let i = 0; i < 10000; i++) stepAir(s, 1 / 60, { omega: [0.5, 1, 0.2], gamma: 0, surface: "disc" }); // the other components are ignored
    [0, 1].forEach((i) => expect(Math.abs(Math.hypot(at(s, i).w[0], at(s, i).w[2]) / sp[i]! - 1)).toBeLessThan(1e-12));
  });
  it("the Euler term is -(alpha x p): the push on air at rest grows with the radius, is zero at the centre, and points against the disc's own motion", () => {
    const s = createAir(3); placeParcelDisc(s, 0, 0, 0); placeParcelDisc(s, 1, 1, 0); placeParcelDisc(s, 2, 2, 0);
    stepAir(s, 0.01, { omega: [0, 0, 0], alpha: [0, 2, 0], gamma: 0, surface: "disc" });
    expect(Math.hypot(at(s, 0).w[0], at(s, 0).w[2])).toBeLessThan(1e-15);
    // alpha x p at (1, 0, 0) is (0, 0, -2): the ground there moves toward -z, and the air is pushed +z, i.e. lags
    expect(at(s, 1).w[2]).toBeCloseTo(0.02, 7);
    expect(at(s, 2).w[2] / at(s, 1).w[2]).toBeCloseTo(2, 6);
  });
  it("frame consistency: with the balance off and no friction a free parcel's inertial path is a straight line at constant speed (the error falls as the step squared)", () => {
    const run = (dt: number): number => {
      const s = createAir(1); placeParcelDisc(s, 0, 1.5, -0.7); s.w[0] = 0.12; s.w[2] = 0.05;
      const p0 = at(s, 0).p, w0 = at(s, 0).w;
      const vI: V3 = [w0[0] + OM * p0[2], 0, w0[2] - OM * p0[0]]; // inertial velocity: w + Omega x p, Omega x p = (Omega z, 0, -Omega x)
      let worst = 0;
      for (let i = 1; i <= Math.round(5 / dt); i++) {
        stepAir(s, dt, { omega: UP, gamma: 0, balanced: false, surface: "disc" });
        const t = i * dt, th = OM * t, c = Math.cos(th), sn = Math.sin(th);
        const p = at(s, 0).p;
        const I: V3 = [p[0] * c + p[2] * sn, 0, -p[0] * sn + p[2] * c]; // a turn about +Y that sends +Z to +X
        worst = Math.max(worst, Math.hypot(I[0] - (p0[0] + vI[0] * t), I[2] - (p0[2] + vI[2] * t)));
      }
      return worst;
    };
    const a = run(1 / 30), b = run(1 / 120), c = run(1 / 480);
    expect(c).toBeLessThan(b); expect(b).toBeLessThan(a);
    expect(b / c).toBeGreaterThan(8);
    expect(c).toBeLessThan(2e-5);
  });
  it("the same run twice is bit-identical (the reference only turns the camera)", () => {
    const mk = (): AirState => { const s = createAir(30); for (let i = 0; i < 30; i++) { placeParcelDisc(s, i, Math.cos(i) * (1 + i / 15), Math.sin(i) * (1 + i / 15)); s.w[3 * i] = 0.01; } return s; };
    const a = mk(), b = mk(), seed: StormSeed = { c: [0.4, 0, 0.1], r0: 0.1, depth: 0.0278 };
    for (let i = 0; i < 400; i++) for (const s of [a, b]) stepAir(s, 1 / 60, { omega: UP, gamma: 0.25, seeds: [seed], surface: "disc" });
    expect(Array.from(a.p)).toEqual(Array.from(b.p));
    expect(Array.from(a.w)).toEqual(Array.from(b.w));
  });
});

describe("the rim and the centrifugal figures", () => {
  it("parcelsPastRim lists the parcels beyond the radius (nothing is walled: the module recycles them) and stops at the buffer's size", () => {
    const s = createAir(5); [[0, 0], [1, 0], [2.9, 0], [3.1, 0], [-2, -3]].forEach(([x, z], i) => placeParcelDisc(s, i, x!, z!));
    const out = new Uint32Array(8);
    expect(parcelsPastRim(s, 3, out)).toBe(2);
    expect([out[0], out[1]]).toEqual([3, 4]);
    expect(parcelsPastRim(s, 3, new Uint32Array(1))).toBe(1);
  });
  it("the centrifugal acceleration, rim speed and share of g match the figures in 6.12.7 (and the globe's equator for comparison)", () => {
    const R = EARTH_RADIUS_KM;
    const full = discCentrifugal(OMEGA_RAD_S, Math.PI * R); // the unscaled disc, radius 20,015 km
    expect([full.accelMs2.toFixed(3), full.speedMs.toFixed(1), (100 * full.shareOfG).toFixed(2)]).toEqual(["0.106", "1459.5", "1.09"]); // 1,459.5 with the app's radius and sidereal rate; 6.12.7 says 1,459
    const eq = discCentrifugal(OMEGA_RAD_S, 2 * R); // the Equator scale, 12,742 km
    expect([eq.accelMs2.toFixed(3), Math.round(eq.speedMs), (100 * eq.shareOfG).toFixed(2)]).toEqual(["0.068", 929, "0.69"]);
    const globe = discCentrifugal(OMEGA_RAD_S, R); // the globe's equator
    expect([globe.accelMs2.toFixed(3), Math.round(globe.speedMs), (100 * globe.shareOfG).toFixed(2)]).toEqual(["0.034", 465, "0.35"]);
    expect(Math.abs(Math.PI * R - 20015)).toBeLessThan(0.2);
  });
});

describe("the same seed on both surfaces (D83: one core)", () => {
  it("at the globe's pole region the disc's centre and the globe agree on the sense, and the sizes are of one order (the disc's f is the polar f, 2 Omega)", () => {
    const g = runSeed("globe", 89.5, 0), d = runSeed("disc-spinning", 89.5, 0);
    expect(g.sense).toBe(d.sense);
    expect(Math.abs(d.meanL / g.meanL - 1)).toBeLessThan(0.1);
  });
  it("the tangential wind the default seed reaches at 20 degrees on the globe peaks at about 0.12 Omega R (the target was 0.1); at 10 degrees it is lower, as f is", () => {
    const peak = (lat: number): number => {
      const { r0, gammaOmega, omega } = AIR_SIM;
      const c: V3 = [Math.cos(lat * Math.PI / 180) * Math.sin(0.5), Math.sin(lat * Math.PI / 180), Math.cos(lat * Math.PI / 180) * Math.cos(0.5)];
      const s = ringsAround(c, "globe", 35, 36, r0 * 0.5 * 1.0);
      const D = seedDepthForWind(0.1 * omega, omega, 20, r0);
      const seed: StormSeed = { c, r0, depth: 0 };
      let best = 0;
      for (let i = 0; i < Math.round(2.5 * 2 * Math.PI / 0.02); i++) {
        seed.depth = D * seedLife((i * 0.02) / (2 * Math.PI), Math.abs(Math.sin(lat * Math.PI / 180)));
        stepAir(s, 0.02, { omega: [0, omega, 0], gamma: gammaOmega, seeds: [seed] });
        if (i % 25) continue;
        const bins = new Float64Array(40), cnt = new Float64Array(40);
        for (let q = 0; q < s.n; q++) {
          const p = at(s, q).p, w = at(s, q).w;
          const d = Math.acos(Math.min(1, c[0] * p[0] + c[1] * p[1] + c[2] * p[2])), b = Math.floor(d / (0.25 * r0));
          if (b >= 40) continue;
          bins[b]! += (c[0] * (p[1] * w[2] - p[2] * w[1]) + c[1] * (p[2] * w[0] - p[0] * w[2]) + c[2] * (p[0] * w[1] - p[1] * w[0])) / Math.max(Math.sin(d), 1e-9); cnt[b]!++;
        }
        for (let b = 1; b < 40; b++) if (cnt[b]! >= 12) best = Math.max(best, Math.abs(bins[b]! / cnt[b]!));
      }
      return best;
    };
    const p20 = peak(20), p10 = peak(10);
    expect(p20).toBeGreaterThan(0.09);
    expect(p20).toBeLessThan(0.16);
    expect(p10).toBeLessThan(p20);
    expect(p10).toBeGreaterThan(0.05);
  });
  it("the disc's stormSpinReading and the globe's use one sign convention: a ring turning counter-clockwise by hand reads positive on both", () => {
    const g = createAir(8), d = createAir(8);
    const cG: V3 = [0, 1, 0]; // the pole, looking down on it: counter-clockwise is a turn about +Y, which sends +Z to +X
    for (let i = 0; i < 8; i++) {
      const a = (2 * Math.PI * i) / 8, r = 0.1;
      // globe: positions on the sphere near the pole, velocity east (+Y rotation)
      g.p.set([Math.sin(r) * Math.sin(a), Math.cos(r), Math.sin(r) * Math.cos(a)], 3 * i);
      const px = g.p[3 * i]!, pz = g.p[3 * i + 2]!; g.w.set([pz * 0.05, 0, -px * 0.05], 3 * i);
      d.p.set([0.1 * Math.sin(a), 0, 0.1 * Math.cos(a)], 3 * i);
      d.w.set([d.p[3 * i + 2]! * 0.5, 0, -d.p[3 * i]! * 0.5], 3 * i);
    }
    expect(stormSpinReading(g, { c: cG, r0: 0.1 }).sense).toBe("counter-clockwise");
    expect(stormSpinReading(d, { c: [0, 0, 0], r0: 0.1 }, 1e-4, "disc").sense).toBe("counter-clockwise");
  });
});

describe("the frozen spin table (D87)", () => {
  const fx = JSON.parse(readFileSync(new URL("./fixtures/air-spin-table.json", import.meta.url), "utf8")) as { sim: typeof AIR_SIM; rows: ReturnType<typeof presetSpinTable> };
  it("the fixture is what the sim gives now (regenerate with: npx vite-node scripts/build-air-spin-table.ts)", () => {
    expect(fx.sim).toEqual(AIR_SIM);
    const now = presetSpinTable();
    expect(now.map((r) => r.id)).toEqual(fx.rows.map((r) => r.id));
    now.forEach((r, i) => {
      const f = fx.rows[i]!;
      for (const k of ["globe", "discStationary", "discSpinning"] as const) {
        expect(r[k].sense, `${r.id} ${k}`).toBe(f[k].sense);
        expect(r[k].meanL, `${r.id} ${k}`).toBeCloseTo(f[k].meanL, 8);
      }
    });
  });
  it("what the table says: the globe agrees with the recorded spin for all four; the stationary disc has none; the spinning disc turns every storm counter-clockwise", () => {
    expect(fx.rows.map((r) => [r.id, r.observed, r.globe.sense, r.discStationary.sense, r.discSpinning.sense])).toEqual([
      ["katrina", "counter-clockwise", "counter-clockwise", "none", "counter-clockwise"],
      ["haiyan", "counter-clockwise", "counter-clockwise", "none", "counter-clockwise"],
      ["yasi", "clockwise", "clockwise", "none", "counter-clockwise"],
      ["catarina", "clockwise", "clockwise", "none", "counter-clockwise"],
    ]);
    const sizes = fx.rows.map((r) => r.discSpinning.meanL);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThan(1e-4); // the same at every place
    for (const r of fx.rows) expect(Math.abs(r.discStationary.meanL)).toBeLessThan(1e-12);
  });
});
