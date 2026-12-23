// Demo 10 module checks that need no browser: the arc component's number is the angle as drawn (labels equal the core's degrees to 0.01), the presets are data that resolves, the flat poses are rigid, and the module's source keeps
// to the page's rules (no innerHTML, no judging words, the flat bodies go through the gate).
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { angles } from "../src/core/relative";
import { arcDegrees, arcPoints, slerpDir } from "../src/demos/relative/arcs";
import { ARC_ROWS } from "../src/demos/relative/arcs-list";
import { PRESETS } from "../src/demos/relative/presets";
import { flatPose, type FlatGeometry } from "../src/demos/relative/flat";

const PLACE = { lat: -25.29, lon: 152.85 };
const INSTANTS = [Date.UTC(2000, 0, 1, 12), Date.UTC(2026, 11, 23, 3, 30), Date.UTC(2027, 1, 12, 15), Date.UTC(2034, 4, 9, 1)];

describe("the arc's number is the angle as drawn (RL-5: labels equal the core's degrees to 0.01)", () => {
  it("acos(a . b) of every arc's two directions equals the core's degrees, at several instants", () => {
    for (const t of INSTANTS) for (const a of angles(t, PLACE)) expect(arcDegrees(a.a, a.b), `${a.id} ${t}`).toBeCloseTo(a.degrees, 2);
  });
  it("the arc's own points run from a to b at the radius and stay on the great circle between them", () => {
    const a: [number, number, number] = [1, 0, 0], b: [number, number, number] = [Math.cos(0.4), Math.sin(0.4), 0];
    const pts = arcPoints([5, 5, 5], a, b, 2, 16);
    expect(pts[0]![0]).toBeCloseTo(5 + 2, 9);
    for (const p of pts) expect(Math.hypot(p[0] - 5, p[1] - 5, p[2] - 5)).toBeCloseTo(2, 9);
    expect(pts[16]![0]).toBeCloseTo(5 + 2 * Math.cos(0.4), 9);
    expect(pts[16]![1]).toBeCloseTo(5 + 2 * Math.sin(0.4), 9);
  });
  it("every panel row that draws a core arc names an arc the core returns (and the noon row only with a place)", () => {
    const ids = new Set(angles(INSTANTS[1]!, PLACE).map((x) => x.id));
    for (const row of ARC_ROWS) if (row.core) expect(ids.has(row.core), row.id).toBe(true);
    expect(angles(INSTANTS[1]!).some((x) => x.id === "noon-sun-height")).toBe(false);
  });
});

describe("an arc too small to read is drawn wider, never invented (RL-1)", () => {
  it("slerpDir at t = 10 is ten times the angle from a, on the same great circle", () => {
    const a: [number, number, number] = [1, 0, 0], th = (1.54 * Math.PI) / 180, bb: [number, number, number] = [Math.cos(th), Math.sin(th), 0];
    const w = slerpDir(a, bb, 10);
    expect(arcDegrees(a, w)).toBeCloseTo(15.4, 6);
    expect(w[2]).toBeCloseTo(0, 12);
    expect(arcDegrees(a, slerpDir(a, bb, 1))).toBeCloseTo(1.54, 9);
  });
});

describe("the guided presets are data that resolves (D106)", () => {
  const ctx = { epochMs: INSTANTS[1]!, lat: PLACE.lat, lon: PLACE.lon };
  it("there are four, with the titles Kyle approved, three steps each", () => {
    expect(PRESETS.map((p) => p.title)).toEqual(["Why seasons", "Why not an eclipse every month", "Why we always see one face of the Moon", "Why the noon Sun is higher in summer"]);
    for (const p of PRESETS) expect(p.steps).toHaveLength(3);
  });
  it("every step's caption is a plain sentence and every arc and time it names resolves", () => {
    const known = new Set(ARC_ROWS.map((r) => r.id));
    for (const p of PRESETS) for (const s of p.steps) {
      const c = typeof s.caption === "function" ? s.caption(ctx) : s.caption;
      expect(c.length, p.id).toBeGreaterThan(30);
      for (const id of s.arcs ?? []) expect(known.has(id), id).toBe(true);
      if (s.time) expect(Number.isFinite(s.time(ctx))).toBe(true);
    }
  });
  it("the seasons preset's two solstice steps are the right instants (the December and the June solstice of the year)", () => {
    const [a, b] = [PRESETS[0]!.steps[0]!.time!(ctx), PRESETS[0]!.steps[1]!.time!(ctx)];
    expect(new Date(a).getUTCMonth()).toBe(11);
    expect(new Date(b).getUTCMonth()).toBe(5);
  });
  it("the noon preset shows the summer solstice first (December in the south, June in the north)", () => {
    expect(new Date(PRESETS[3]!.steps[0]!.time!({ ...ctx, lat: -25 })).getUTCMonth()).toBe(11);
    expect(new Date(PRESETS[3]!.steps[0]!.time!({ ...ctx, lat: 51 })).getUTCMonth()).toBe(5);
  });
  it("the eclipse preset's second step moves to a new Moon and reports how far it is from the Sun's path", () => {
    const s = PRESETS[1]!.steps[1]!;
    expect(typeof s.caption).toBe("function");
    const t = s.time!(ctx);
    expect(t).toBeGreaterThan(ctx.epochMs);
    expect((s.caption as (c: typeof ctx) => string)({ ...ctx, epochMs: t })).toMatch(/degrees (north|south) of the Sun's path/);
  });
});

describe("the flat poses are rigid", () => {
  const g: FlatGeometry = { sun: [1.2, 0.76, 0.5], moon: [0, 0.8, 0], pin: [0.3, 0, -1.1], sunCircuitKm: 1, tropicsKm: { north: 1, south: 1 }, moonCircuitKm: 1, groundDistanceKm: 1, east: [1, 0, 0], north: [0, 0, -1], up: [0, 1, 0] };
  it("each frame's rows are orthonormal and right-handed, and the Sun's frame puts the Sun's ground point on the origin", () => {
    for (const f of ["disc", "sun", "you"] as const) {
      const p = flatPose(f, g), dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
      expect(dot(p.right, p.right)).toBeCloseTo(1, 12); expect(dot(p.up, p.up)).toBeCloseTo(1, 12); expect(dot(p.toward, p.toward)).toBeCloseTo(1, 12);
      expect(dot(p.right, p.up)).toBeCloseTo(0, 12); expect(dot(p.right, p.toward)).toBeCloseTo(0, 12);
      const c = [p.right[1] * p.up[2] - p.right[2] * p.up[1], p.right[2] * p.up[0] - p.right[0] * p.up[2], p.right[0] * p.up[1] - p.right[1] * p.up[0]];
      for (let i = 0; i < 3; i++) expect(c[i]).toBeCloseTo(p.toward[i]!, 12);
    }
    const s = flatPose("sun", g);
    expect(s.origin).toEqual([1.2, 0, 0.5]);
    // the disc's centre is then on the -Z side: the Sun's ground point is on the +Z axis from the centre
    const d = [0 - s.origin[0], 0 - s.origin[1], 0 - s.origin[2]];
    const z = s.toward[0] * d[0]! + s.toward[1] * d[1]! + s.toward[2] * d[2]!;
    expect(z).toBeLessThan(0);
  });
});

describe("the module's source", () => {
  const dir = new URL("../src/demos/relative/", import.meta.url);
  const ts = (readdirSync(dir, { recursive: true } as never) as unknown as string[]).filter((f) => /\.ts$/.test(f));
  it("never writes HTML (the page's CSP rule)", () => {
    for (const f of ts) expect(readFileSync(new URL(f, dir), "utf8"), f).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML/);
  });
  it("uses no judging words: nothing 'impossible', 'fake', 'hoax', 'proves' and no 'the real one'", () => {
    for (const f of ts.filter((x) => x !== "methods.ts")) expect(readFileSync(new URL(f, dir), "utf8"), f).not.toMatch(/\b(impossible|fake|hoax|debunk\w*|conspirac\w*|absurd|ridiculous|myth|disprove\w*|proves?)\b/i);
  });
  it("the flat view asks the gate before it draws a Sun or a Moon", () => {
    const src = readFileSync(new URL("flat.ts", dir), "utf8");
    expect(src).toMatch(/gateOf\(p\.model, "sun"\)/);
    expect(src).toMatch(/gateOf\(p\.model, "moon"\)/);
  });
  it("the flat take line is keyed on the map's gate (RL-7), and the flat readouts are painted after the layout (RL-5)", () => {
    const src = readFileSync(new URL("index.ts", dir), "utf8");
    const take = src.slice(src.indexOf("const flatTake"), src.indexOf("// ----", src.indexOf("const flatTake")));
    expect(take).toMatch(/gateOf\(id, "sun"\)/);
    expect(take).toMatch(/doesn\\u2019t say/);
    expect(src).toMatch(/layoutFlat\(\); paintFlatReadouts\(\);/);
  });
});
