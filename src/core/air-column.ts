// Demo 9, "Why don't we fly off?": the air toy (ARCHITECTURE 6.13.5, D93). N parcels of one gas at one temperature move straight up and down in a planet's 1/r^2 pull. There are no collisions (an isothermal ideal gas
// needs none). The floor is a thermal wall: a parcel that reaches the surface is sent back up with a speed drawn from the flux-weighted Maxwell distribution at the temperature, v = sqrt(-2 k T / m ln u), which makes
// the barometric distribution exactly where gravity is uniform (nothing is tuned). A parcel launched at or above the escape speed is gone. The chance that a launch does that is exp(-lambda), lambda = G M m / (R k T).
// Pure (no DOM, no three.js), seeded, and nothing is allocated per step. Units: SI. Heights are metres above the surface.
import { AVOGADRO_PER_MOL, BOLTZMANN_J_PER_K } from "./flyoff-constants";

/** Mean molar mass of dry air, g per mol (US Standard Atmosphere 1976). */
export const AIR_MOLAR_MASS = 28.9644;

export interface ColumnParams {
  /** G M, m^3 per s^2. */
  gm: number;
  /** The planet's radius, m. */
  radiusM: number;
  temperatureK: number;
  molarMassGPerMol: number;
}

export type FloorKind = "thermal" | "elastic";

/** mulberry32: a small seeded generator, one float in [0, 1) per call. */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FROZEN_BEYOND_R = 200; // radii: a gone parcel stops being integrated out here

export class AirColumn {
  readonly n: number;
  /** Distance from the centre, m. */
  readonly r: Float64Array;
  /** Radial speed, m/s (up positive). */
  readonly v: Float64Array;
  /** 0 bound, 1 unbound and still in flight, 2 unbound and out of range (frozen). */
  readonly gone: Uint8Array;
  /** Each parcel's fixed place across the picture, 0 to 1 (drawing only). */
  readonly x: Float32Array;
  floor: FloorKind = "thermal";
  /** Launches from the floor and how many of them were at or above the escape speed (counts the leak). */
  launches = 0;
  escapes = 0;
  /** The toy's clock, s. */
  clockS = 0;

  private p: ColumnParams = { gm: 3.986004418e14, radiusM: 6378137, temperatureK: 288.15, molarMassGPerMol: AIR_MOLAR_MASS };
  private m = 0; // kg per molecule
  private kT_m = 0; // k T / m, m^2 per s^2
  private vEsc = 0;
  private readonly rng: () => number;

  constructor(n: number, seed = 1) {
    this.n = n;
    this.r = new Float64Array(n);
    this.v = new Float64Array(n);
    this.gone = new Uint8Array(n);
    this.x = new Float32Array(n);
    this.rng = makeRng(seed);
    for (let i = 0; i < n; i++) this.x[i] = this.rng();
    this.setParams(this.p);
    this.seedParcels();
  }

  get params(): ColumnParams {
    return this.p;
  }
  /** Change the planet or the gas. The parcels keep their places and speeds (the caller settles or re-seeds). */
  setParams(p: ColumnParams): void {
    this.p = { ...p };
    this.m = p.molarMassGPerMol / 1000 / AVOGADRO_PER_MOL;
    this.kT_m = (BOLTZMANN_J_PER_K * p.temperatureK) / this.m;
    this.vEsc = Math.sqrt((2 * p.gm) / p.radiusM);
  }

  /** Gravity at the surface, m/s^2. */
  get surfaceGravity(): number {
    return this.p.gm / (this.p.radiusM * this.p.radiusM);
  }
  /** The scale height of the isothermal gas in the surface gravity, m: k T / (m g). */
  get scaleHeightM(): number {
    return this.kT_m / this.surfaceGravity;
  }
  /** The speed of the typical parcel (sqrt(kT/m), the rms of one component), m/s. */
  get thermalSpeed(): number {
    return Math.sqrt(this.kT_m);
  }
  get escapeSpeedMs(): number {
    return this.vEsc;
  }
  /** lambda = G M m / (R k T): the chance that a launch escapes is exp(-lambda). */
  get lambda(): number {
    return (this.p.gm * this.m) / (this.p.radiusM * BOLTZMANN_J_PER_K * this.p.temperatureK);
  }

  /** The speed of one thermal launch: sqrt(-2 k T / m ln u), u in (0, 1]. */
  private launchSpeed(): number {
    const u = 1 - this.rng(); // (0, 1]
    return Math.sqrt(-2 * this.kT_m * Math.log(u));
  }

  /** Put the parcels where an isothermal column in uniform gravity would have them (exponential heights, Gaussian speeds). Then call `settle`. */
  seedParcels(): void {
    const H = this.scaleHeightM, R = this.p.radiusM, s = Math.sqrt(this.kT_m);
    for (let i = 0; i < this.n; i++) {
      const u = 1 - this.rng();
      this.r[i] = R - H * Math.log(u);
      // a Box-Muller normal with the thermal sigma
      const a = Math.sqrt(-2 * Math.log(1 - this.rng())), b = 2 * Math.PI * this.rng();
      this.v[i] = s * a * Math.cos(b);
      this.gone[i] = 0;
    }
    this.launches = 0;
    this.escapes = 0;
    this.clockS = 0;
  }

  /** The time step the integrator wants: v_p dt <= 0.05 H, and not so small that a thermal launch crosses a layer in fewer than 20 steps. */
  get stableDt(): number {
    return (0.05 * this.scaleHeightM) / this.thermalSpeed;
  }
  /** The time a parcel at the thermal speed takes to fly one scale height, s. The toy's time-lapse is chosen from it. */
  get flightTimeS(): number {
    return this.scaleHeightM / this.thermalSpeed;
  }

  /** One velocity-Verlet step of dt seconds for every parcel. No allocation. */
  stepOnce(dt: number): void {
    const gm = this.p.gm, R = this.p.radiusM, r = this.r, v = this.v, gone = this.gone, n = this.n;
    const thermal = this.floor === "thermal", elastic = !thermal, far = FROZEN_BEYOND_R * R;
    for (let i = 0; i < n; i++) {
      if (gone[i] === 2) continue;
      let ri = r[i]!, vi = v[i]!;
      const e0 = elastic ? 0.5 * vi * vi - gm / ri : 0;
      vi -= 0.5 * dt * (gm / (ri * ri));
      ri += vi * dt;
      vi -= 0.5 * dt * (gm / (ri * ri));
      if (ri <= R) {
        if (thermal) {
          ri = R;
          vi = this.launchSpeed();
          this.launches++;
          if (vi >= this.vEsc) {
            gone[i] = 1;
            this.escapes++;
          } else gone[i] = 0;
        } else {
          // an elastic wall: back up at the surface with the speed the parcel's own energy gives there (so the energy is exactly the one it had, whatever the step)
          ri = R;
          vi = Math.sqrt(Math.max(0, 2 * (e0 + gm / R)));
        }
      }
      if (gone[i] === 1 && ri > far) gone[i] = 2;
      r[i] = ri;
      v[i] = vi;
    }
    this.clockS += dt;
  }

  /**
   * Advance the toy by `seconds` of its own time, in steps no longer than `stableDt`, at most `maxSteps` of them (the rest is dropped: a frame never does more than that). Returns the toy time advanced.
   */
  advance(seconds: number, maxSteps = 8): number {
    if (!(seconds > 0)) return 0;
    const dtMax = this.stableDt;
    const steps = Math.min(maxSteps, Math.max(1, Math.ceil(seconds / dtMax)));
    const dt = Math.min(dtMax, seconds / steps) ;
    for (let k = 0; k < steps; k++) this.stepOnce(dt);
    return dt * steps;
  }

  /** Run `flightTimes` flight times with the full step so the column has settled (a reduced-motion start, or after a slider jump). */
  settle(flightTimes = 12): void {
    const total = flightTimes * this.flightTimeS, dt = this.stableDt;
    const steps = Math.min(200_000, Math.ceil(total / dt));
    for (let k = 0; k < steps; k++) this.stepOnce(dt);
  }

  /** Height of parcel i above the surface, m. */
  heightM(i: number): number {
    return this.r[i]! - this.p.radiusM;
  }
  /** Mean height of the parcels still bound, m. */
  meanHeightM(): number {
    let s = 0, c = 0;
    for (let i = 0; i < this.n; i++) if (this.gone[i] === 0) { s += this.r[i]! - this.p.radiusM; c++; }
    return c ? s / c : 0;
  }
  /** The share of the parcels that have left (unbound and past the surface), 0 to 1. */
  goneFraction(): number {
    let c = 0;
    for (let i = 0; i < this.n; i++) if (this.gone[i] !== 0) c++;
    return c / this.n;
  }
  /** The share of all parcels above a height, 0 to 1 (gone ones count: they are above any picture). */
  fractionAbove(heightM: number): number {
    const lim = this.p.radiusM + heightM;
    let c = 0;
    for (let i = 0; i < this.n; i++) if (this.gone[i] !== 0 || this.r[i]! > lim) c++;
    return c / this.n;
  }
  /** Energy per unit mass of parcel i (kinetic plus potential, J per kg): the elastic-floor test watches it. */
  energyPerMass(i: number): number {
    const v = this.v[i]!;
    return 0.5 * v * v - this.p.gm / this.r[i]!;
  }
}

/** The "time-lapse" factor: toy seconds per screen second, so that a flight over one scale height takes `targetS` (1.5) on screen. Never below 1... except the toy itself may be slower than real time. */
export function timeLapseFactor(flightTimeS: number, targetS = 1.5): number {
  return flightTimeS / targetS;
}

/** The share of parcels (0 to 1) an isothermal column in uniform gravity has above a height: exp(-h / H). The comparison curve in the strip when the toy is moved from Earth's values. */
export const isothermalFractionAbove = (heightM: number, scaleHeightM: number): number => Math.exp(-heightM / scaleHeightM);
