import { describe, expect, it } from "vitest";
import { Drift, easeInOutCubic, easeInverse } from "../src/demos/moon-face/drift";

describe("drift easing", () => {
  it("starts at 0, ends at exactly 1 and is monotonic", () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    let prev = -1;
    for (let i = 0; i <= 1000; i++) {
      const v = easeInOutCubic(i / 1000);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });

  it("peak speed is three times the mean, which bounds the roll step per frame", () => {
    let peak = 0;
    for (let i = 0; i < 10000; i++) peak = Math.max(peak, (easeInOutCubic((i + 1) / 10000) - easeInOutCubic(i / 10000)) * 10000);
    expect(peak).toBeCloseTo(3, 1);
  });

  it("the inverse puts the scrubber and the clock in step", () => {
    for (const p of [0, 0.1, 0.25, 0.5, 0.8, 1]) expect(easeInOutCubic(easeInverse(p))).toBeCloseTo(p, 9);
  });
});

describe("Drift controller", () => {
  const run = (d: Drift, seconds: number, fps = 60): number[] => {
    const out: number[] = [];
    for (let i = 0; i < seconds * fps; i++) {
      d.advance(1 / fps);
      out.push(d.p);
    }
    return out;
  };

  it("idle, playing, paused, done and replay follow the one button", () => {
    const events: string[] = [];
    const d = new Drift(30, { onStart: () => events.push("start"), onEnd: () => events.push("end"), onPhase: (p) => events.push(p) });
    expect(d.buttonLabel).toBe("Keep your eye on the Moon");
    d.toggle();
    expect(d.phase).toBe("playing");
    expect(d.buttonLabel).toBe("Pause");
    run(d, 5);
    d.toggle();
    expect(d.phase).toBe("paused");
    expect(d.buttonLabel).toBe("Resume");
    const held = d.p;
    run(d, 3);
    expect(d.p).toBe(held); // paused: the observer stays where they are
    d.toggle();
    run(d, 40);
    expect(d.phase).toBe("done");
    expect(d.buttonLabel).toBe("Replay");
    d.toggle();
    expect(d.phase).toBe("playing");
    expect(d.p).toBe(0);
    expect(events.filter((e) => e === "start")).toHaveLength(2);
    expect(events.filter((e) => e === "end")).toHaveLength(1);
  });

  it("reaches B exactly at u = 1, never beyond, and p only goes up", () => {
    const d = new Drift(30);
    d.toggle();
    const ps = run(d, 31);
    expect(ps[ps.length - 1]).toBe(1);
    expect(Math.max(...ps)).toBe(1);
    for (let i = 1; i < ps.length; i++) expect(ps[i]!).toBeGreaterThanOrEqual(ps[i - 1]!);
  });

  it("takes about the stated number of seconds", () => {
    const d = new Drift(30);
    d.toggle();
    const ps = run(d, 29.9);
    expect(ps[ps.length - 1]!).toBeLessThan(1);
    run(d, 0.2);
    expect(d.p).toBe(1);
  });

  it("the largest step per frame at 30 s and 60 fps is small (no jump)", () => {
    const d = new Drift(30);
    d.toggle();
    const ps = [0, ...run(d, 30)];
    let worst = 0;
    for (let i = 1; i < ps.length; i++) worst = Math.max(worst, ps[i]! - ps[i - 1]!);
    expect(worst).toBeLessThan(0.0017); // 3 x 1/1800
  });

  it("the scrubber sets progress, pauses, and playing carries on from there", () => {
    const d = new Drift(30);
    d.toggle();
    run(d, 2);
    d.scrub(0.5);
    expect(d.phase).toBe("paused");
    expect(d.p).toBeCloseTo(0.5, 9);
    d.toggle();
    run(d, 1);
    expect(d.p).toBeGreaterThan(0.5);
    d.scrub(1);
    expect(d.phase).toBe("done");
    d.scrub(0.2);
    expect(d.phase).toBe("paused");
  });

  it("reset returns to the start and idle; the duration is clamped to 10 to 90 s", () => {
    const d = new Drift(5);
    expect(d.seconds).toBe(10);
    d.setSeconds(500);
    expect(d.seconds).toBe(90);
    d.toggle();
    run(d, 3);
    d.reset();
    expect(d.phase).toBe("idle");
    expect(d.p).toBe(0);
  });
});
