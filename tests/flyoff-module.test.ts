// Demo 9 module checks that need no browser: the Spin picture's numbers (arrow rule at the planet's values), the neutral wording, and the CSP rule (no innerHTML).
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_PALETTE, SPIN_PLACES, drawFlatSlab, drawSpinGlobe, niceKeyValue } from "../src/demos/flyoff/cutaway";
import { EARTH, EARTH_OMEGA, criticalSpinMultiple, planetFrom, spinPush, surfaceGravity } from "../src/core/flyoff";

/** A canvas context that draws nothing: the picture's own return values are what is tested. */
const stub = (): CanvasRenderingContext2D => {
  const target: Record<string, unknown> = { createRadialGradient: () => ({ addColorStop: () => {} }) };
  return new Proxy(target, { get: (t, k) => (k in t ? t[k as string] : () => {}), set: () => true }) as unknown as CanvasRenderingContext2D;
};
const input = (mult: number, magnify = true, gravityPx = 100) => ({ planet: EARTH, omega: EARTH_OMEGA * mult, place: "eq" as const, magnify, gravityPx, dpr: 1, palette: DEFAULT_PALETTE, font: "sans-serif", reduced: true, clockS: 0 });
const area = { x: 0, y: 0, w: 800, h: 600 };

describe("the Spin picture's arrow rule at the planet's own values", () => {
  it("today: every arrow shares one scale, the push is a hairline, and the twin is magnified x200 at the equator", () => {
    const r = drawSpinGlobe(stub(), area, input(1));
    expect(r.pxPerUnit * surfaceGravity(EARTH)).toBeCloseTo(100, 9);
    expect(r.anyTooSmall).toBe(true);
    expect(r.twinFactor).toBe(200);
    const eq = r.places.find((p) => p.id === "eq")!, mid = r.places.find((p) => p.id === "mid")!, pole = r.places.find((p) => p.id === "pole")!;
    expect(eq.push.outward * r.pxPerUnit).toBeLessThan(1.5);
    expect(pole.push.outward).toBeLessThan(1e-12);
    // the lengths are in the value ratio: the push at the equator over the push at 45 degrees is 1 / cos 45
    expect(eq.push.outward / mid.push.outward).toBeCloseTo(1 / Math.cos(Math.PI / 4), 9);
  });
  it("with the magnifier off no twin is drawn (factor 1)", () => {
    expect(drawSpinGlobe(stub(), area, input(1, false)).twinFactor).toBe(1);
  });
  it("from about 10 times today the twin is no longer needed, and at the critical spin the push arrow is as long as gravity", () => {
    expect(drawSpinGlobe(stub(), area, input(12)).twinFactor).toBe(1);
    const crit = criticalSpinMultiple(EARTH);
    const r = drawSpinGlobe(stub(), area, input(crit));
    const eq = r.places.find((p) => p.id === "eq")!;
    expect(eq.push.outward * r.pxPerUnit).toBeCloseTo(100, 6);
    expect(crit).toBeGreaterThan(16.9);
    expect(crit).toBeLessThan(17.1);
  });
  it("on a phone gravity is drawn at 50 px and the push stays in the same ratio", () => {
    const r = drawSpinGlobe(stub(), area, input(1, true, 50));
    expect(r.pxPerUnit * surfaceGravity(EARTH)).toBeCloseTo(50, 9);
  });
  it("people lift off only inside the critical latitude band (at 20 times today: within 31.8 degrees), and the pole never", () => {
    const r = drawSpinGlobe(stub(), area, input(20));
    expect(r.places.find((p) => p.id === "eq")!.lifted).toBe(true);
    expect(r.places.find((p) => p.id === "mid")!.lifted).toBe(false); // 45 degrees is outside 31.8
    expect(r.places.find((p) => p.id === "pole")!.lifted).toBe(false);
    // at today's spin nothing lifts anywhere
    expect(drawSpinGlobe(stub(), area, input(1)).places.every((q) => !q.lifted)).toBe(true);
  });
  it("a bigger, heavier planet keeps the picture's scale: gravity stays at gravityPx", () => {
    const p = planetFrom(10, 1);
    const r = drawSpinGlobe(stub(), area, { ...input(1), planet: p });
    expect(r.pxPerUnit * surfaceGravity(p)).toBeCloseTo(100, 9);
  });
  it("the key's value is a round number", () => {
    expect(niceKeyValue(0.62)).toBe(0.5);
    expect(niceKeyValue(7)).toBe(5);
    expect(niceKeyValue(20)).toBe(20);
    expect(SPIN_PLACES.map((p) => p.latDeg)).toEqual([0, 45, 90]);
  });
});

describe("the flat pictures", () => {
  it("stationary: no push arrows (no twin), spinning: the push grows with the radius", () => {
    const g = stub();
    const stationary = drawFlatSlab(g, area, { mode: "stationary", gravityPx: 100, palette: DEFAULT_PALETTE, font: "sans-serif", stated: true, dpr: 1, magnify: true, place: "eq" });
    expect(stationary.twinFactor).toBe(1);
    expect(stationary.people).toHaveLength(4);
    const rim = 20_015_000;
    const w = EARTH_OMEGA;
    const ring = [0, 0.25, 0.5, 1].map((f) => w * w * rim * f);
    expect(ring[3]! / ring[1]!).toBeCloseTo(4, 9);
    expect(ring[3]!).toBeGreaterThan(0.1);
    expect(ring[3]!).toBeLessThan(0.11); // 0.106 m/s^2 at the 20,015 km rim
    const spinning = drawFlatSlab(g, area, { mode: "spinning", ringPush: ring, gravityPx: 100, palette: DEFAULT_PALETTE, font: "sans-serif", stated: false, dpr: 1, magnify: true, place: "eq" });
    expect(spinning.twinFactor).toBeGreaterThan(1);
  });
  it("spinPush at the Earth's equator is 0.0339 and the planet's own pull is 9.798", () => {
    expect(spinPush(EARTH, EARTH_OMEGA, 0).outward).toBeCloseTo(0.03392, 4);
    expect(surfaceGravity(EARTH)).toBeCloseTo(9.7983, 3);
  });
});

describe("the Spin take's place phrase (FO-C)", () => {
  it("has no stray 'the' before a latitude", () => {
    const src = readFileSync(new URL("../src/demos/flyoff/index.ts", import.meta.url), "utf8");
    expect(src).toContain('`At ${name}`');
    expect(src).not.toMatch(/At the \$\{where/);
  });
});

describe("the module's source", () => {
  const dir = new URL("../src/demos/flyoff/", import.meta.url);
  const files = readdirSync(dir, { recursive: true } as never) as unknown as string[];
  const ts = files.filter((f) => /\.ts$/.test(f));
  it("never writes HTML: no innerHTML, outerHTML or insertAdjacentHTML (the page's CSP rule)", () => {
    for (const f of ts) expect(readFileSync(new URL(f, dir), "utf8"), f).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML/);
  });
  it("uses no judging words: nothing 'impossible', 'fake', 'hoax' and no 'proves'", () => {
    for (const f of ts) expect(readFileSync(new URL(f, dir), "utf8"), f).not.toMatch(/\b(impossible|fake|hoax|debunk\w*|conspirac\w*|absurd|ridiculous|myth|disprove\w*)\b/i);
  });
  it("the panel's headings avoid the words 'fly off' (the title is Kyle's; the panel says what the numbers give)", () => {
    const idx = readFileSync(new URL("index.ts", dir), "utf8");
    const headings = [...idx.matchAll(/title: "([^"]+)"/g)].map((m) => m[1]);
    expect(headings.some((h) => /fly off/i.test(h!))).toBe(false);
  });
});
