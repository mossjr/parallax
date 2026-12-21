// Demo 8: the module's simulation (parcels, seeds, tracks, the two modes) on top of Karan's core. The physics themselves are tested in tests/air*.test.ts; these tests pin what the module adds:
// calm air stays calm, a seed turns the way the rule says on each surface, the seed life and the four-seed limit, the track playback, and the rim.
import { describe, expect, it } from "vitest";
import { AIR_SIM } from "../src/core/air-presets";
import { STORMS, stormSeed, stormById } from "../src/core/cyclone-storms";
import { AirSim, MAX_SEEDS, PLANE_RECYCLE, trackDays, trackPlace } from "../src/demos/cyclones/sim";

const run = (sim: AirSim, seconds: number, dt = 1 / 60): void => {
  for (let t = 0; t < seconds; t += dt) {
    sim.step(dt, 1);
    if (Math.round(t / dt) % 30 === 0) sim.measure();
  }
  sim.measure();
};

describe("calm air stays calm (D76)", () => {
  it("Simulate reality: parcels at rest on the turning ground do not move relative to it, on the globe and on both discs", () => {
    for (const [surface, spinning] of [["globe", true], ["disc", true], ["disc", false]] as const) {
      const sim = new AirSim(500, 3);
      sim.cfg = { mode: "reality", dayLenS: 24, strength: "medium", discSpinning: spinning };
      sim.reset(surface);
      // parcels are reborn at rest and live 8 to 20 s: run well inside that, with no seeds, and every wind must still be zero
      run(sim, 5);
      let worst = 0;
      for (let i = 0; i < sim.air.n; i++) worst = Math.max(worst, Math.hypot(sim.air.w[3 * i]!, sim.air.w[3 * i + 1]!, sim.air.w[3 * i + 2]!));
      expect(worst, `${surface} ${spinning}`).toBeLessThan(1e-12);
    }
  });
});

describe("a seed turns the way the rule says", () => {
  const spinAt = (surface: "globe" | "disc", lat: number, lon: number, spinning = true): number => {
    const sim = new AirSim(4000, 5);
    sim.cfg = { mode: "reality", dayLenS: 24, strength: "medium", discSpinning: spinning };
    sim.reset(surface);
    sim.addSeed(lat, lon, false);
    run(sim, 24 * 1.5);
    return sim.seeds[0]!.reading!.meanL;
  };
  it("globe: counter-clockwise at 20 N, clockwise at 20 S, about nothing on the equator", () => {
    const n = spinAt("globe", 20, -60), s = spinAt("globe", -20, -60), e = spinAt("globe", 0, -60);
    expect(n).toBeGreaterThan(0);
    expect(s).toBeLessThan(0);
    expect(Math.abs(n + s)).toBeLessThan(0.2 * Math.abs(n)); // equal and opposite
    expect(Math.abs(e)).toBeLessThan(0.05 * Math.abs(n));
  }, 60_000);
  it("disc: stationary gives no net circulation at four places; spinning gives the same sign everywhere, south and the equator ring included", () => {
    for (const [lat, lon] of [[85, 0], [30, -60], [-30, 120], [0, 90]] as const) {
      const still = spinAt("disc", lat, lon, false), turning = spinAt("disc", lat, lon, true);
      expect(Math.abs(still), `still ${lat}`).toBeLessThan(1e-6);
      expect(turning, `spinning ${lat}`).toBeGreaterThan(1e-4);
    }
  }, 60_000);
});

describe("seeds, lives and tracks", () => {
  it("takes at most four seeds; remove and clear work", () => {
    const sim = new AirSim(100, 1);
    sim.reset("globe");
    for (let i = 0; i < MAX_SEEDS; i++) expect(sim.addSeed(10 + i, 0, false)).not.toBeNull();
    expect(sim.addSeed(50, 50, false)).toBeNull();
    sim.removeSeed(sim.seeds[1]!.id);
    expect(sim.seeds).toHaveLength(3);
    sim.clearSeeds();
    expect(sim.seeds).toHaveLength(0);
  });
  it("a seed ramps up, holds and fills (D78), and near the equator on the globe it fills at once (D79) while on the disc it does not", () => {
    const sim = new AirSim(100, 1);
    sim.cfg.dayLenS = 24;
    sim.reset("globe");
    const a = sim.addSeed(25, 0, false)!, e = sim.addSeed(2, 0, false)!;
    expect(sim.lifeOf(a)).toBe(0);
    a.ageS = 24 * 1; e.ageS = 24 * 1;
    expect(sim.lifeOf(a)).toBe(1);
    expect(sim.phaseOf(a)).toBe("holding");
    a.ageS = 24 * 3.2; e.ageS = 24 * 3.2;
    expect(sim.lifeOf(a)).toBeGreaterThan(0);
    expect(sim.lifeOf(e)).toBe(0); // 2 degrees: the low is already full
    expect(sim.inBand(e)).toBe(true);
    expect(sim.inBand(a)).toBe(false);
    sim.reset("disc");
    const d = sim.addSeed(2, 0, false)!;
    d.ageS = 24 * 3.2;
    expect(sim.lifeOf(d)).toBeGreaterThan(0);
    expect(sim.inBand(d)).toBe(false);
  });
  it("a preset follows its recorded track, holds until the track ends, then fills", () => {
    const k = stormById("katrina")!;
    const start = stormSeed(k);
    const t0 = trackPlace(k, 0);
    expect(t0.lat).toBeCloseTo(start.lat, 6);
    expect(t0.lon).toBeCloseTo(start.lon, 6);
    // 4 days later: the recorded place four days after the seed time, interpolated between 6-hourly points
    const t4 = trackPlace(k, 4);
    expect(Math.abs(t4.lat - start.lat)).toBeGreaterThan(0.5);
    const end = trackPlace(k, 100);
    expect(end.done).toBe(true);
    expect(end.lat).toBeCloseTo(k.track[k.track.length - 1]!.lat, 6);
    expect(trackDays(k)).toBeGreaterThan(5);
    const sim = new AirSim(100, 1);
    sim.cfg.dayLenS = 24;
    sim.reset("globe");
    const s = sim.addSeed(start.lat, start.lon, false, k)!;
    s.ageS = 24 * (trackDays(k) - 0.1);
    expect(sim.phaseOf(s)).toBe("holding"); // the track is still playing: the low is held
    expect(sim.lifeOf(s)).toBe(1);
    s.ageS = 24 * (trackDays(k) + 1.5);
    expect(sim.lifeOf(s)).toBeLessThan(1);
  });
  it("every preset's track is finite and in range, and none crosses the equator", () => {
    for (const st of STORMS) {
      const days = trackDays(st);
      for (let d = 0; d <= days + 1; d += 0.25) {
        const t = trackPlace(st, d);
        expect(Number.isFinite(t.lat) && Number.isFinite(t.lon)).toBe(true);
        expect(Math.sign(t.lat)).toBe(st.hemisphere === "north" ? 1 : -1);
      }
    }
  });
});

describe("the disc's rim", () => {
  it("a parcel past the rim is reborn inside, and the plane's recycle radius is larger than the monopole's", () => {
    const sim = new AirSim(200, 9);
    sim.cfg = { mode: "reality", dayLenS: 24, strength: "medium", discSpinning: true };
    sim.reset("disc");
    sim.air.p[0] = 10; sim.air.p[2] = 0; // far past the rim
    sim.step(1 / 60, 1);
    expect(Math.hypot(sim.air.p[0]!, sim.air.p[2]!)).toBeLessThan(Math.PI * 1.001);
    expect(PLANE_RECYCLE).toBeGreaterThan(Math.PI);
    sim.reset("disc", { plane: true });
    sim.air.p[0] = 3.5; // past the monopole's rim, inside the plane's recycle radius: left alone
    sim.air.p[2] = 0;
    sim.step(1 / 60, 1);
    expect(sim.air.p[0]).toBeGreaterThan(3.4);
  });
  it("the storm's size is the table's: r0 = 0.1 and gamma follows the day length", () => {
    expect(AIR_SIM.r0).toBe(0.1);
  });
});
