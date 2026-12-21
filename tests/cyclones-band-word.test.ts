// CY-1: ONE function decides the word for a seed's spin (AirSim.senseOf), and the label, rings and readouts use it. Checked on the real sim, both sides of the equator, at the latitudes Vikram named.
import { describe, expect, it } from "vitest";
import { AirSim } from "../src/demos/cyclones/sim";
import type { SpinSense } from "../src/core/cyclone";

type Strength = "weak" | "medium" | "strong";
function seedAt(lat: number, opts: { dayLenS?: number; strength?: Strength; surface?: "globe" | "disc"; spinning?: boolean; days?: number } = {}): { sim: AirSim; sense: SpinSense; meanL: number } {
  const sim = new AirSim(4000, 5);
  const dayLenS = opts.dayLenS ?? 24;
  sim.cfg = { mode: "reality", dayLenS, strength: opts.strength ?? "medium", discSpinning: opts.spinning ?? true };
  sim.reset(opts.surface ?? "globe");
  sim.addSeed(lat, -60, false);
  const end = dayLenS * (opts.days ?? 1.5);
  for (let t = 0; t < end; t += 1 / 60) {
    sim.step(1 / 60, 1);
    if (Math.round(t * 60) % 30 === 0) sim.measure();
  }
  sim.measure();
  const s = sim.seeds[0]!;
  return { sim, sense: sim.senseOf(s), meanL: s.reading!.meanL };
}

describe("the word for a seed's spin, on the real sim", () => {
  it("is 'none' at 1, 3 and 4.9 degrees and the right sense at 5.1 and 20, on both sides of the equator", () => {
    const want = (lat: number): SpinSense => (Math.abs(lat) < 5 ? "none" : lat > 0 ? "counter-clockwise" : "clockwise");
    for (const lat of [1, 3, 4.9, 5.1, 20, -1, -3, -4.9, -5.1, -20]) expect(seedAt(lat).sense, `${lat} N`).toBe(want(lat));
  }, 240_000);
  it("a weak storm on a slow day (and a strong one) still reads its sense at 8 degrees: no one reference value is assumed", () => {
    expect(seedAt(8, { dayLenS: 48, strength: "weak" }).sense).toBe("counter-clockwise");
    expect(seedAt(-8, { dayLenS: 48, strength: "strong" }).sense).toBe("clockwise");
  }, 120_000);
  it("the stage reads Filling (not Holding) while a globe seed has no turning, and Holding where it turns", () => {
    const near = seedAt(3), far = seedAt(20, { days: 1.2 });
    expect(near.sim.stageOf(near.sim.seeds[0]!)).toBe("filling");
    expect(far.sim.stageOf(far.sim.seeds[0]!)).toBe("holding");
  }, 120_000);
  it("the disc: Stationary reads none, Spinning reads one sign everywhere (no latitude gate)", () => {
    expect(seedAt(30, { surface: "disc", spinning: false }).sense).toBe("none");
    for (const lat of [3, 30, -30]) expect(seedAt(lat, { surface: "disc", spinning: true }).sense, `${lat}`).toBe("counter-clockwise");
  }, 120_000);
});
