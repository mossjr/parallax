import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import type { DemoContext, FrameInfo } from "../src/contracts/app";
import { DEFAULT_FLAT_PARAMS } from "../src/core/flat";
import { createAnalemma } from "../src/demos/sunrise-sunset/analemma";
import { methods } from "../src/demos/sunrise-sunset/methods";
import { SOURCE_ENTRIES } from "../src/core/sources";
import { ANALEMMA_CLAIMS } from "../src/core/analemma-sources";

function setup() {
  const layers = { overlay: new THREE.Group(), skyGlobe: new THREE.Group(), skyFlat: new THREE.Group(), earth: new THREE.Group() };
  const disposers: (() => void)[] = [];
  const panel = { update: vi.fn() };
  const labels = { set: vi.fn(), remove: vi.fn() };
  const ctx = {
    stage: { layers, surfaceFrame: undefined, discScale: 1 },
    scope: { add: (layer: THREE.Object3D, obj: THREE.Object3D) => layer.add(obj), onDispose: (fn: () => void) => disposers.push(fn) },
    labels,
    panel,
    audio: { sfx: vi.fn() },
  } as unknown as DemoContext;
  const layer = createAnalemma(ctx);
  const toggle = () => layer.section().controls[0] as unknown as { type: string; value: boolean; onChange(v: boolean): void };
  const frame = (over: Partial<{ mode: FrameInfo["mode"]; morph: number; model: string; epochMs: number; tz: string; lat: number; lon: number; name: string }> = {}): FrameInfo =>
    ({
      dt: 0.016,
      simDt: 0,
      epochMs: over.epochMs ?? Date.UTC(2026, 11, 21, 4, 30),
      morph: over.morph ?? 0,
      mode: over.mode ?? "observer",
      state: { place: { name: over.name ?? "Hervey Bay", lat: over.lat ?? -25.3, lon: over.lon ?? 152.85, timezone: over.tz ?? "Australia/Brisbane" }, flat: { ...DEFAULT_FLAT_PARAMS, model: over.model ?? "monopole" } },
    }) as unknown as FrameInfo;
  return { layer, layers, panel, labels, toggle, frame, disposers };
}

describe("analemma layer", () => {
  it("is a section with a toggle that is off by default, and draws nothing while off", () => {
    const { layer, layers, toggle, frame } = setup();
    expect(layer.section().id).toBe("analemma");
    expect(toggle().type).toBe("toggle");
    expect(toggle().value).toBe(false);
    expect(layer.isOn()).toBe(false);
    layer.update(frame());
    expect(layers.skyGlobe.children).toHaveLength(0);
    expect(layers.overlay.children.every((c) => !c.visible)).toBe(true);
  });

  it("on: the observer's figure sits in the sky layer of the model on screen, 92 samples plus 4 key dates plus today's ring and dot", () => {
    const { layer, layers, toggle, frame } = setup();
    toggle().onChange(true);
    layer.update(frame());
    expect(layers.skyGlobe.children).toHaveLength(1);
    const group = layers.skyGlobe.children[0] as THREE.Group;
    expect(group.visible).toBe(true);
    const points = group.children.find((c) => c instanceof THREE.Points) as THREE.Points;
    expect(points.geometry.drawRange.count).toBe(92 + 4 + 2);
    // the model switch moves it to the flat sky layer
    layer.update(frame({ morph: 1 }));
    expect(layers.skyFlat.children).toHaveLength(1);
  });

  it("the outside view draws the ground figure instead, and nothing is drawn in the observer view's overlay", () => {
    const { layer, layers, toggle, frame } = setup();
    toggle().onChange(true);
    layer.update(frame({ mode: "outside" }));
    const out = layers.overlay.children[0] as THREE.Group;
    expect(out.visible).toBe(true);
    const points = out.children.find((c) => c instanceof THREE.Points) as THREE.Points;
    expect(points.geometry.drawRange.count).toBe(92 + 4 + 2);
    layer.update(frame({ mode: "observer" }));
    expect(out.visible).toBe(false);
  });

  it("a map that places no Sun (bi-polar) draws no figure and the height readout says so", () => {
    const { layer, layers, panel, toggle, frame } = setup();
    toggle().onChange(true);
    layer.update(frame({ morph: 1, model: "bipolar" }));
    expect(layers.skyFlat.children.length === 0 || !(layers.skyFlat.children[0] as THREE.Group).visible).toBe(true);
    layer.updateText(frame({ morph: 1, model: "bipolar" }));
    const calls = panel.update.mock.calls.filter((c) => c[0] === "an-range");
    expect(String(calls.at(-1)![1].value)).toContain("doesn\u2019t say");
  });

  it("the readouts give the clock time in standard time, the equation of time in words and the declination", () => {
    const { layer, panel, toggle, frame } = setup();
    toggle().onChange(true);
    layer.update(frame());
    layer.updateText(frame());
    const last = (id: string): string => String(panel.update.mock.calls.filter((c) => c[0] === id).at(-1)![1].value);
    expect(last("an-clock")).toBe("14:30 standard time (UTC+10)");
    expect(last("an-eot")).toMatch(/^Sun \d+ min (ahead of|behind) the clock$/);
    expect(last("an-dec")).toBe("\u221223.4\u00b0");
    expect(last("an-range")).toMatch(/^\d+° to \d+° \(\d+° tall\)$/);
  });

  it("does not move when daylight saving starts: Sydney in January and July show the same standard-time clock", () => {
    const { layer, panel, toggle, frame } = setup();
    toggle().onChange(true);
    for (const ms of [Date.UTC(2026, 0, 15, 3, 0), Date.UTC(2026, 6, 15, 4, 0)]) {
      layer.update(frame({ epochMs: ms, tz: "Australia/Sydney" }));
      layer.updateText(frame({ epochMs: ms, tz: "Australia/Sydney" }));
    }
    const clocks = panel.update.mock.calls.filter((c) => c[0] === "an-clock").map((c) => String(c[1].value));
    expect(clocks[0]).toContain("13:00 standard time (UTC+10)"); // 03:00 UTC in January: Sydney's wall clock says 14:00 (daylight saving), the figure's clock says 13:00
    expect(clocks.at(-1)).toContain("14:00 standard time (UTC+10)");
  });

  it("AN-3: the height readout follows a place change at once, also while the camera is still flying (the observer's figure is not being drawn)", () => {
    const { layer, panel, toggle, frame } = setup();
    toggle().onChange(true);
    const range = (): string => String(panel.update.mock.calls.filter((c) => c[0] === "an-range").at(-1)![1].value);
    layer.updateText(frame({ mode: "observer" }));
    const hervey = range();
    layer.updateText(frame({ mode: "transition", lat: 51.5, lon: -0.12, tz: "Europe/London", name: "London", epochMs: Date.UTC(2026, 11, 21, 14, 30) }));
    expect(range()).not.toBe(hervey);
    expect(range()).toMatch(/^\d+° to \d+° \(\d+° tall\)$/);
  });

  it("AN-1: signs are real minus signs (U+2212), never a hyphen, and a zero is never signed", () => {
    const { layer, panel, toggle, frame } = setup();
    toggle().onChange(true);
    // London at 21:00 in December: the Sun is below the horizon all year at this clock time on most days, so the range has a minus
    layer.updateText(frame({ lat: 51.5, lon: -0.12, tz: "Europe/London", name: "London", epochMs: Date.UTC(2026, 11, 21, 21, 0) }));
    const range = String(panel.update.mock.calls.filter((c) => c[0] === "an-range").at(-1)![1].value);
    expect(range).toContain("\u2212");
    expect(range).not.toMatch(/-\d/);
    const dec = String(panel.update.mock.calls.filter((c) => c[0] === "an-dec").at(-1)![1].value);
    expect(dec).toBe("\u221223.4\u00b0");
    layer.updateText(frame({ lat: 40.7, lon: -74, tz: "America/New_York", name: "New York" }));
    const clock = String(panel.update.mock.calls.filter((c) => c[0] === "an-clock").at(-1)![1].value);
    expect(clock).toContain("UTC\u22125");
    // the equinox: the declination is a hair from zero and reads "0.0", not "-0.0"
    layer.updateText(frame({ epochMs: Date.UTC(2026, 2, 20, 14, 46) }));
    const eq = String(panel.update.mock.calls.filter((c) => c[0] === "an-dec").at(-1)![1].value);
    expect(eq).not.toMatch(/-0\.0|\u22120\.0/);
  });

  it("AN-2: Methods and the sources cite Meeus chapter 28 (the equation of time), not chapter 27 (equinoxes and solstices)", () => {
    const m = JSON.stringify(methods);
    expect(m).toContain("chapter 28");
    expect(m).toContain("ch. 28, formula 28.1");
    expect(m).not.toMatch(/chapters 25 and 27|ch\. 27|27\.1/);
    expect(SOURCE_ENTRIES["meeus-aa"]!.locator).toContain("28");
    expect(JSON.stringify(ANALEMMA_CLAIMS)).not.toMatch(/chapters 25 and 27|27\.1/);
  });
});
