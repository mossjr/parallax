// Demo 8: the four presets run headless on the globe and on the disc, and the comparison table the panel prints (ARCHITECTURE 6.12.7, D87).
// Sim units: Omega = 1 rad/s (a sim day is 2 pi s), R = 1. The numbers are frozen in tests/fixtures/air-spin-table.json (scripts/build-air-spin-table.ts regenerates it; a test fails if the sim changes it).
import { SEED_LIFE, createAir, seedDepthForWind, seedLife, stepAir, stormSpinReading, unitAt, type AirState, type StormSeed } from "./air";
import { type SpinSense, type V3 } from "./cyclone";
import { STORMS, stormSeed, stormSpin, type StormPreset } from "./cyclone-storms";
import { DEG } from "./geo";
import { flatParams } from "./flat";
import { planePoint } from "./flat-models";

export const AIR_SIM = Object.freeze({
  /** Sim time: one second is one radian of the ground's turn, so a sim day is 2 pi. */
  omega: 1 as number,
  /** The seed's width, R units (about 640 km). */
  r0: 0.1 as number,
  /** The balanced wind the seed is sized for, Omega R, at SIZED_LAT_DEG. */
  windOmegaR: 0.1 as number,
  sizedLatDeg: 20 as number,
  /** Friction in units of Omega. */
  gammaOmega: 0.25 as number,
  /** Parcels round the seed: rings of 64 from 0.2 to 6.2 r0 in steps of 0.2 (31 rings, 1,984 parcels). */
  rings: 31 as number,
  perRing: 64 as number,
  /** Days run (the seed holds from 0.5 to 2.5), step. */
  days: 1.5 as number,
  dt: 0.02 as number,
});

export type TableSurface = "globe" | "disc-stationary" | "disc-spinning";
export interface SeedRun {
  /** Mean angular momentum round the seed at the end, R^2 per second, positive counter-clockwise seen from above the surface. */
  meanL: number;
  sense: SpinSense;
  count: number;
}

/** Parcels in rings round a centre: on the globe, round the unit vector c; on the disc, round the plane point c. Deterministic and symmetric. */
export function ringsAround(c: V3, surface: "globe" | "disc", rings = AIR_SIM.rings, perRing = AIR_SIM.perRing, r0 = AIR_SIM.r0): AirState {
  const s = createAir(rings * perRing);
  let e: V3, n: V3;
  if (surface === "disc") { e = [1, 0, 0]; n = [0, 0, -1]; } // east is +x, north is -z (the map's north is away from the viewer)
  else {
    const e0: V3 = [c[2], 0, -c[0]];
    const el = Math.hypot(e0[0], e0[1], e0[2]);
    e = el < 1e-12 ? [1, 0, 0] : [e0[0] / el, e0[1] / el, e0[2] / el];
    n = [c[1] * e[2] - c[2] * e[1], c[2] * e[0] - c[0] * e[2], c[0] * e[1] - c[1] * e[0]];
  }
  let k = 0;
  for (let i = 1; i <= rings; i++) for (let j = 0; j < perRing; j++) {
    const a = (2 * Math.PI * j) / perRing, d = 0.2 * i * r0;
    const t: V3 = [Math.cos(a) * e[0] + Math.sin(a) * n[0], Math.cos(a) * e[1] + Math.sin(a) * n[1], Math.cos(a) * e[2] + Math.sin(a) * n[2]];
    if (surface === "disc") { s.p[3 * k] = c[0] + t[0] * d; s.p[3 * k + 1] = 0; s.p[3 * k + 2] = c[2] + t[2] * d; }
    else { const cd = Math.cos(d), sd = Math.sin(d); s.p[3 * k] = c[0] * cd + t[0] * sd; s.p[3 * k + 1] = c[1] * cd + t[1] * sd; s.p[3 * k + 2] = c[2] * cd + t[2] * sd; }
    k++;
  }
  return s;
}

/** The spin round a seed after `days` sim days of one seed life, on a surface. latDeg only sets the globe's f and the seed's fill rule; lonDeg places it. */
export function runSeed(surface: TableSurface, latDeg: number, lonDeg: number, opts: { days?: number; dt?: number; spinSign?: 1 | -1 } = {}): SeedRun {
  const { omega, r0, windOmegaR, sizedLatDeg, gammaOmega } = AIR_SIM;
  const days = opts.days ?? AIR_SIM.days, dt = opts.dt ?? AIR_SIM.dt;
  const disc = surface !== "globe";
  const c: V3 = disc ? planePoint(flatParams(), latDeg, lonDeg) : unitAt(latDeg, lonDeg);
  const s = ringsAround(c, disc ? "disc" : "globe");
  const spin = surface === "disc-stationary" ? 0 : (opts.spinSign ?? 1) * omega;
  // f on the disc is 2 Omega everywhere, so the fill rule's f-ratio is 1 there (the rule is the globe's equator rule: ARCHITECTURE 6.12.1, D79)
  const fRatio = disc ? 1 : Math.abs(Math.sin(latDeg * DEG));
  const D = seedDepthForWind(windOmegaR * omega, omega, sizedLatDeg, r0);
  const steps = Math.round((days * 2 * Math.PI) / dt);
  const seed: StormSeed = { c, r0, depth: 0 };
  for (let i = 0; i < steps; i++) {
    seed.depth = D * seedLife((i * dt) / (2 * Math.PI), fRatio);
    stepAir(s, dt, { omega: [0, spin, 0], gamma: gammaOmega * omega, seeds: [seed], surface: disc ? "disc" : "globe" });
  }
  const r = stormSpinReading(s, { c, r0 }, 1e-4, disc ? "disc" : "globe");
  return { meanL: r.meanL, sense: r.sense, count: r.count };
}

export interface SpinTableRow {
  id: StormPreset["id"];
  name: string;
  lat: number;
  lon: number;
  /** The recorded spin: the real storm's sense, by its hemisphere. */
  observed: SpinSense;
  globe: SeedRun;
  discStationary: SeedRun;
  discSpinning: SeedRun;
}
/** The four presets' spin on the globe, on the stationary disc and on the spinning disc, at the seed's first tropical-storm position. */
export function presetSpinTable(): SpinTableRow[] {
  return STORMS.map((st) => {
    const p = stormSeed(st);
    return {
      id: st.id, name: st.name, lat: p.lat, lon: p.lon, observed: stormSpin(st),
      globe: runSeed("globe", p.lat, p.lon),
      discStationary: runSeed("disc-stationary", p.lat, p.lon),
      discSpinning: runSeed("disc-spinning", p.lat, p.lon),
    };
  });
}
export { SEED_LIFE };
