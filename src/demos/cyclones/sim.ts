// Demo 8, "Spinning air": the simulation the module drives each frame (ARCHITECTURE 6.12.1 to 6.12.7). Pure: no DOM, no WebGL. The integrator, the seed's life, the strength and the presets are Karan's core
// (core/air.ts, cyclone-storms.ts); this file holds the parcels' lives, the seeds the person placed, the storm tracks being followed and the two modes' settings.
//
// Units are the core's: R = 1 (lengths in radians of arc on the globe; on the disc, the map at unit scale), time in real seconds, so Omega_sim = 2 pi / dayLen is the rate of the Earth's turn on
// the screen's clock (a day lasts dayLen seconds). The disc is always computed at unit scale (k = 1) and DRAWN at the disc scale on the screen, so the tuned physics does not change with the scale.
import {
  SEED_LIFE,
  createAir,
  parcelsPastRim,
  placeParcel,
  placeParcelDisc,
  seedDepthForWind,
  seedLife,
  stepAir,
  stormSpinReading,
  unitAt,
  type AirContext,
  type AirState,
  type SpinReading,
  type StormSeed,
} from "../../core/air";
import { AIR_SIM } from "../../core/air-presets";
import { canFormAt, cycloneSpin, type SpinSense, type V3 } from "../../core/cyclone";
import { stormSeed, type StormPreset } from "../../core/cyclone-storms";
import { flatParams } from "../../core/flat";
import { planePoint } from "../../core/flat-models";
import { DEG } from "../../core/geo";
import { GroundSpin } from "./ground";

export type SimSurface = "globe" | "disc";
export type SimMode = "snow" | "reality";

/** Friction on the air in Snow globe, per second (D77: a lag of about 1.1 s). */
export const SNOW_AIR_FRICTION = 0.9;
/** The most storm seeds at once (6.12.5). */
export const MAX_SEEDS = 4;
/** Under this size (R^2 per s) a measured spin is noise and reads "none": a thousandth of a Medium storm at 20 degrees. */
export const SPIN_NOISE = 1e-5;

/** Strength choices, as multiples of the tuned depth (Karan's table: the "Medium" one is the measured 0.12 Omega R at 20 degrees). */
export const STRENGTH = Object.freeze({ weak: 0.6, medium: 1, strong: 1.6 });
export type StrengthName = keyof typeof STRENGTH;
/** The disc's known region, unit scale: the monopole's rim is at pi, and the plane's parcels are recycled past this many times it (no rim is claimed there, D81). */
export const DISC_RIM = Math.PI;
export const PLANE_RECYCLE = 1.25 * Math.PI;
/** A parcel's life, real seconds. */
export const PARCEL_LIFE_S: readonly [number, number] = Object.freeze([8, 20]) as readonly [number, number];
/** The share of reborn parcels placed within 3 seed widths of a live seed, so storms stay dense (6.12.8). */
export const SEED_BIAS = 0.5;

export interface SimSeed {
  id: number;
  /** The place, as the person gave it. */
  latDeg: number;
  lonDeg: number;
  /** In the ground's frame: the unit vector (globe) or the plane point at unit scale (disc). */
  c: V3;
  /** Age in real seconds since the seed was dropped. */
  ageS: number;
  /** A preset: the low follows the recorded track while it plays. */
  preset: StormPreset | null;
  /** The StormSeed handed to the integrator (c and depth are rewritten each step). */
  body: StormSeed;
  /** The last measured spin round it. */
  reading: SpinReading | null;
}

export interface SimConfig {
  mode: SimMode;
  /** One day lasts this many real seconds (12 to 60). */
  dayLenS: number;
  strength: StrengthName;
  /** The disc is turning (a what-if); false is the stationary disc. Ignored on the globe. */
  discSpinning: boolean;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAY_S_UNIT = (dayLenS: number): number => dayLenS;

/** Where a recorded storm is after `ageDays` of the screen's days: along its 6-hourly best track from the seed point (the first 34 kt), linear between points. Past the end it stays at the last. */
export function trackPlace(p: StormPreset, ageDays: number): { lat: number; lon: number; done: boolean } {
  const pts = p.track;
  const start = pts.indexOf(stormSeed(p));
  const t = Date.parse(pts[start]!.t) + ageDays * 86_400_000;
  for (let i = start; i < pts.length - 1; i++) {
    const a = pts[i]!, b = pts[i + 1]!;
    const ta = Date.parse(a.t), tb = Date.parse(b.t);
    if (t <= tb) {
      const u = tb === ta ? 0 : Math.max(0, (t - ta) / (tb - ta));
      // a track never crosses the antimeridian in the four presets, but take the short way round anyway
      const dl = ((b.lon - a.lon + 540) % 360) - 180;
      return { lat: a.lat + (b.lat - a.lat) * u, lon: a.lon + dl * u, done: false };
    }
  }
  const last = pts[pts.length - 1]!;
  return { lat: last.lat, lon: last.lon, done: true };
}
/** How many of the screen's days the track from the seed point lasts. */
export function trackDays(p: StormPreset): number {
  const pts = p.track;
  return (Date.parse(pts[pts.length - 1]!.t) - Date.parse(stormSeed(p).t)) / 86_400_000;
}

export class AirSim {
  readonly n: number;
  readonly air: AirState;
  readonly ground = new GroundSpin();
  surface: SimSurface = "globe";
  cfg: SimConfig = { mode: "snow", dayLenS: 24, strength: "medium", discSpinning: false };
  readonly seeds: SimSeed[] = [];
  /** Seconds each parcel has lived and how long it will; 0 life = free to be reborn now. */
  readonly age: Float32Array;
  readonly life: Float32Array;
  private rng: () => number;
  private nextId = 1;
  private readonly rim = new Uint32Array(4096);
  private readonly gspin = { omega: [0, 0, 0] as [number, number, number], alpha: [0, 0, 0] as [number, number, number] };
  private readonly ctxSeeds: StormSeed[] = [];
  private readonly omegaV: [number, number, number] = [0, 0, 0];
  private readonly alphaV: [number, number, number] = [0, 0, 0];
  private ctx: AirContext = { omega: this.omegaV, alpha: this.alphaV, gamma: 0, surface: "globe", seeds: this.ctxSeeds };
  /** Seconds the sim has run since it was started (the storm clock). */
  clockS = 0;
  /** The recycle radius on the disc, unit scale; 0 on the globe. */
  private recycle = 0;
  private spawnCb: ((i: number) => void) | null = null;

  constructor(n: number, seed = 1) {
    this.n = n;
    this.air = createAir(n);
    this.age = new Float32Array(n);
    this.life = new Float32Array(n);
    this.rng = mulberry32(seed);
  }

  /** Called with the index of every parcel that is reborn, after its new place is set (the drawing starts its trail afresh). */
  onSpawn(cb: ((i: number) => void) | null): void {
    this.spawnCb = cb;
  }

  /** Start over on a surface: every parcel at rest, spread through its life, no seeds, the ground at rest. `plane` has no rim. */
  reset(surface: SimSurface, opts: { plane?: boolean } = {}): void {
    this.surface = surface;
    this.recycle = surface === "disc" ? (opts.plane ? PLANE_RECYCLE : DISC_RIM) : 0;
    this.seeds.length = 0;
    this.ground.reset();
    this.clockS = 0;
    for (let i = 0; i < this.n; i++) {
      this.place(i, null);
      this.life[i] = PARCEL_LIFE_S[0] + this.rng() * (PARCEL_LIFE_S[1] - PARCEL_LIFE_S[0]);
      this.age[i] = this.rng() * this.life[i]!; // spread through their lives so they do not all fade together
      this.spawnCb?.(i);
    }
  }

  /** The place a seed given as (lat, lon) has in the ground's frame on this surface. */
  seedPoint(latDeg: number, lonDeg: number, plane: boolean): V3 {
    if (this.surface === "globe") return unitAt(latDeg, lonDeg);
    return planePoint({ ...flatParams(), model: plane ? "plane" : "monopole", discK: 1 }, latDeg, lonDeg) as unknown as V3;
  }

  /** Drop a seed (a place, or a preset on its track). Returns null when there are four already. */
  addSeed(latDeg: number, lonDeg: number, plane: boolean, preset: StormPreset | null = null): SimSeed | null {
    if (this.seeds.length >= MAX_SEEDS) return null;
    const s: SimSeed = { id: this.nextId++, latDeg, lonDeg, c: this.seedPoint(latDeg, lonDeg, plane), ageS: 0, preset, body: { c: [0, 0, 0], r0: AIR_SIM.r0, depth: 0 }, reading: null };
    this.seeds.push(s);
    return s;
  }
  removeSeed(id: number): void {
    const i = this.seeds.findIndex((s) => s.id === id);
    if (i >= 0) this.seeds.splice(i, 1);
  }
  clearSeeds(): void {
    this.seeds.length = 0;
  }

  /** The depth of a seed's bowl at full life: sized once for a balanced wind of 0.1 Omega R at 20 degrees (Karan, D78), whatever the day length. */
  depthFor(): number {
    const om = (2 * Math.PI) / this.cfg.dayLenS;
    return seedDepthForWind(AIR_SIM.windOmegaR * om, om, AIR_SIM.sizedLatDeg, AIR_SIM.r0) * STRENGTH[this.cfg.strength];
  }

  /** A seed's life 0 to 1 now (D78, D79): ramp, hold, fill. A preset holds until its track ends. The fill rule is the globe's only (6.12.7). */
  lifeOf(s: SimSeed): number {
    const days = s.ageS / DAY_S_UNIT(this.cfg.dayLenS);
    const fRatio = this.surface === "globe" ? Math.abs(Math.sin(s.latDeg * DEG)) : 1;
    let eff = days;
    if (s.preset) {
      const extra = Math.max(0, trackDays(s.preset) - SEED_LIFE.holdDays);
      if (days > SEED_LIFE.rampDays + SEED_LIFE.holdDays) eff = Math.max(SEED_LIFE.rampDays + SEED_LIFE.holdDays, days - extra);
    }
    return seedLife(eff, fRatio);
  }

  /** The state of a seed in words: Forming, Holding, Filling, Gone. */
  phaseOf(s: SimSeed): "forming" | "holding" | "filling" | "gone" {
    const days = s.ageS / this.cfg.dayLenS;
    const extra = s.preset ? Math.max(0, trackDays(s.preset) - SEED_LIFE.holdDays) : 0;
    if (days < SEED_LIFE.rampDays) return "forming";
    if (days <= SEED_LIFE.rampDays + SEED_LIFE.holdDays + extra) return "holding";
    return this.lifeOf(s) > 0 ? "filling" : "gone";
  }
  daysOf(s: SimSeed): number {
    return s.ageS / this.cfg.dayLenS;
  }

  private place(i: number, near: SimSeed | null): void {
    const r = this.rng;
    if (this.surface === "globe") {
      let lat: number, lon: number;
      if (near) {
        // within 3 seed widths: a point at a random bearing and distance from the seed, by the great circle
        const d = 3 * AIR_SIM.r0 * Math.sqrt(r()), b = r() * 2 * Math.PI;
        const la = near.latDeg * DEG, lo = near.lonDeg * DEG;
        const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
        const lo2 = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
        lat = la2 / DEG;
        lon = lo2 / DEG;
      } else {
        lat = Math.asin(2 * r() - 1) / DEG;
        lon = r() * 360 - 180;
      }
      placeParcel(this.air, i, lat, lon);
    } else {
      let x: number, z: number;
      if (near) {
        const d = 3 * AIR_SIM.r0 * Math.sqrt(r()), b = r() * 2 * Math.PI;
        x = near.c[0] + d * Math.cos(b);
        z = near.c[2] + d * Math.sin(b);
      } else {
        const rr = DISC_RIM * Math.sqrt(r()), a = r() * 2 * Math.PI;
        x = rr * Math.cos(a);
        z = rr * Math.sin(a);
      }
      placeParcelDisc(this.air, i, x, z);
    }
    this.age[i] = 0;
    this.life[i] = PARCEL_LIFE_S[0] + r() * (PARCEL_LIFE_S[1] - PARCEL_LIFE_S[0]);
  }

  private respawn(i: number): void {
    const live = this.seeds.filter((s) => this.lifeOf(s) > 0.05);
    const near = live.length > 0 && this.rng() < SEED_BIAS ? live[Math.floor(this.rng() * live.length)]! : null;
    this.place(i, near);
    this.spawnCb?.(i);
  }

  /** The parcel's fade: in over its first second, out over its last. */
  fadeOf(i: number): number {
    const a = this.age[i]!, l = this.life[i]!;
    return Math.min(1, a / 1, (l - a) / 1);
  }

  /** The ground's spin as the air feels it now (rad/s, in the ground's own axes), for the readouts. */
  omegaNow(): [number, number, number] {
    return this.omegaV;
  }

  /**
   * One frame. `dt` real seconds (0 while paused), `substeps` of the integrator. In Snow globe the ground is the person's; in Simulate reality it turns at 2 pi / dayLen about +Y (the disc: counter-clockwise
   * only when spinning). Seeds age and move along their tracks, the parcels age, the ones that have lived their life or left the disc are reborn.
   */
  step(dt: number, substeps: number): void {
    const cfg = this.cfg, disc = this.surface === "disc";
    const omegaSim = (2 * Math.PI) / cfg.dayLenS;
    if (dt <= 0) return;
    this.clockS += dt;
    if (cfg.mode === "snow") {
      this.ground.stepSnow(dt);
      this.ground.inGroundAxes(this.gspin);
      this.omegaV[0] = this.gspin.omega[0]; this.omegaV[1] = this.gspin.omega[1]; this.omegaV[2] = this.gspin.omega[2];
      this.alphaV[0] = this.gspin.alpha[0]; this.alphaV[1] = this.gspin.alpha[1]; this.alphaV[2] = this.gspin.alpha[2];
      this.ctx.gamma = SNOW_AIR_FRICTION;
      this.ctxSeeds.length = 0;
    } else {
      const spin = disc && !cfg.discSpinning ? 0 : omegaSim;
      this.ground.stepSteady(dt, spin);
      this.omegaV[0] = 0; this.omegaV[1] = spin; this.omegaV[2] = 0;
      this.alphaV[0] = 0; this.alphaV[1] = 0; this.alphaV[2] = 0;
      this.ctx.gamma = AIR_SIM.gammaOmega * omegaSim;
      // the seeds
      const D = this.depthFor();
      this.ctxSeeds.length = 0;
      for (const s of this.seeds) {
        s.ageS += dt;
        if (s.preset) {
          const t = trackPlace(s.preset, s.ageS / cfg.dayLenS);
          s.latDeg = t.lat;
          s.lonDeg = t.lon;
          const c = this.seedPoint(t.lat, t.lon, this.planeFlag);
          s.c = c;
        }
        s.body.c = s.c;
        s.body.depth = D * this.lifeOf(s);
        this.ctxSeeds.push(s.body);
      }
    }
    this.ctx.surface = disc ? "disc" : "globe";
    const h = dt / substeps;
    for (let k = 0; k < substeps; k++) stepAir(this.air, h, this.ctx);
    // lives and the rim
    for (let i = 0; i < this.n; i++) {
      const a = this.age[i]! + dt;
      this.age[i] = a;
      if (a >= this.life[i]!) this.respawn(i);
    }
    if (this.recycle > 0) {
      const m = parcelsPastRim(this.air, this.recycle, this.rim);
      for (let j = 0; j < m; j++) this.respawn(this.rim[j]!);
    }
  }

  /** True while the disc being drawn is the infinite plane (no rim). */
  planeFlag = false;

  /** The spin measured round each seed, now (a pass over the parcels; the module does it a few times a second). */
  measure(): void {
    for (const s of this.seeds) s.reading = stormSpinReading(this.air, { c: s.c, r0: AIR_SIM.r0 }, SPIN_NOISE, this.surface);
  }

  /**
   * THE word for a seed's spin: the label, the rings, the Simulated spin readout and the Storm life readout all come from here (Vikram, CY-1). On the globe it is "none" when the storm cannot form at this
   * latitude (core `canFormAt`, 5 degrees) and otherwise the sign of the measured spin, "none" only under the reading's own noise threshold (`SPIN_NOISE`). On the disc there is no latitude gate:
   * Stationary measures about 0 and reads "none", Spinning has f = 2 Omega everywhere.
   * Why no "a quarter of the 20-degree value" dead band: the measured spin is not linear in the day length or the strength choice (a Medium seed at 20 degrees gives 2.3e-3 at 12 s a day, 1.0e-3 at 24 s,
   * 3.0e-4 at 48 s and 2.1e-4 at 60 s; Weak and Strong give 0.74 and 1.24 of Medium at 24 s), so one reference value would call a weak, slow storm "no turning" at 8 degrees. The sim has no noise
   * (a seed at rest stays at rest), so the gate plus the noise floor decides every case the check list names (tests/cyclones-band-word.test.ts).
   */
  senseOf(s: SimSeed): SpinSense {
    if (!s.reading) return "none";
    if (this.surface === "globe" && !canFormAt(s.latDeg)) return "none";
    return s.reading.sense;
  }
  /** The stage of a seed's life as the panel words it: on the globe a seed with no turning is in its Filling stage whenever it is past forming (the low fills within a fraction of a day there, D79). */
  stageOf(s: SimSeed): "forming" | "holding" | "filling" | "gone" {
    const ph = this.phaseOf(s);
    return this.surface === "globe" && this.senseOf(s) === "none" && ph === "holding" ? "filling" : ph;
  }

  /** Is the person's seed inside the band near the equator where nothing turns (the observed rule, and the globe's fill rule)? Only the globe has it. */
  inBand(s: SimSeed): boolean {
    return this.surface === "globe" && !canFormAt(s.latDeg);
  }
}

/** f at a latitude in the real Earth's units, per second (the readout's number), and the same sign rule: positive north. */
export const ruleSense = (latDeg: number): SpinSense => cycloneSpin(latDeg);
