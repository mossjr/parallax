import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createStore } from "../src/app/store";
import { updateSettings, resetSettings } from "../src/app/settings";
import { distanceUnit, fmtKm, fmtKmValue, kmSlider, kmToControl } from "../src/app/units";
import { flatParametersSection } from "../src/app/shared";
import { FLAT_PARAM_RANGES } from "../src/core/ranges";
import { KM_PER_MILE } from "../src/core/units";
import type { Control, SharedState } from "../src/contracts/app";
import * as core from "../src/core";

// Units (round 3): every readout of a distance reads settings().units at the moment it is written. The state stays in km.
const slider = (c: Control): Extract<Control, { type: "slider" }> => c as Extract<Control, { type: "slider" }>;

describe("the Units setting reaches the readouts", () => {
  it("kilometres by default, miles when chosen, and the unit word follows", () => {
    resetSettings();
    expect(fmtKm(11340)).toBe("11,340 km");
    expect(distanceUnit()).toBe("km");
    updateSettings({ units: "mi" });
    expect(fmtKm(11340)).toBe("7,046 mi");
    expect(fmtKmValue(4828.032)).toBe("3,000");
    expect(distanceUnit()).toBe("mi");
    expect(kmToControl(KM_PER_MILE * 32)).toBeCloseTo(32, 9);
    resetSettings();
  });

  it("a km slider shown in miles keeps km in the state, never offers a value outside the km limits, and lands on the exact default", () => {
    const lim = { ...FLAT_PARAM_RANGES.sunHeightKm, default: core.DEFAULT_FLAT_PARAMS.sunHeightKm };
    let stored = lim.default;
    const s = kmSlider(lim, stored, (km) => (stored = km), "mi");
    expect(s.value).toBeCloseTo(3000, 6);
    expect(s.min * KM_PER_MILE).toBeGreaterThanOrEqual(lim.min - 1e-6);
    expect(s.max * KM_PER_MILE).toBeLessThanOrEqual(lim.max + 1e-6);
    expect(s.format(3000)).toBe("3,000 mi");
    s.onChange(3000); // the thumb sits on the default notch
    expect(stored).toBe(lim.default);
    s.onChange(1000);
    expect(stored).toBeCloseTo(1000 * KM_PER_MILE, 6);
    const k = kmSlider(lim, lim.default, () => undefined, "km");
    expect(k.format(k.value)).toBe("4,828 km");
  });

  it("the flat-model parameters section: miles in the hint and on every distance slider, km otherwise", () => {
    const mk = () => createStore({ flat: { ...core.DEFAULT_FLAT_PARAMS } } as unknown as SharedState);
    updateSettings({ units: "mi" });
    const mi = flatParametersSection(mk(), core, ["sunHeightKm", "sunDiameterKm", "lightRadiusKm", "starApexHeightKm"]);
    const sl = mi.controls.filter((c) => c.type === "slider").map(slider);
    expect(sl).toHaveLength(4);
    for (const c of sl) {
      expect(c.format?.(c.value)).toMatch(/ mi$/);
      expect(c.hint).toMatch(/ mi\.$/);
      expect(c.hint).not.toMatch(/\bkm\b/);
    }
    const sun = sl.find((c) => c.id === "p-sun-h")!;
    expect(sun.format?.(sun.value)).toBe("3,000 mi");
    const dia = sl.find((c) => c.id === "p-sun-d")!;
    expect(dia.format?.(dia.value)).toBe("32 mi");
    resetSettings();
    const km = flatParametersSection(mk(), core, ["sunHeightKm", "sunDiameterKm"]);
    expect(km.controls.filter((c) => c.type === "slider").map(slider).every((c) => / km$/.test(c.format?.(c.value) ?? ""))).toBe(true);
  });

  it("PX-17: at the cited defaults the readout and the hint agree (4,828 km, 51.5 km, 14,153 km), also after the browser snaps the thumb to its step grid", () => {
    resetSettings();
    const store = createStore({ flat: { ...core.DEFAULT_FLAT_PARAMS } } as unknown as SharedState);
    const sec = flatParametersSection(store, core, ["sunHeightKm", "sunDiameterKm", "lightRadiusKm"]);
    const sl = sec.controls.filter((c) => c.type === "slider").map(slider);
    const snap = (c: ReturnType<typeof slider>, v: number): number => Math.min(c.max, Math.max(c.min, c.min + Math.round((v - c.min) / c.step) * c.step));
    const want: Record<string, string> = { "p-sun-h": "4,828 km", "p-sun-d": "51.5 km", "p-light-r": "14,153 km" };
    for (const c of sl) {
      expect(c.hint).toContain(`Default ${want[c.id]}.`);
      expect(c.format?.(c.value)).toBe(want[c.id]);
      const thumb = snap(c, c.value); // what an <input type="range"> actually holds
      expect(c.format?.(thumb)).toBe(want[c.id]);
      c.onChange(thumb); // dragging to the notch stores the exact default, not the grid value
      const key = c.id === "p-sun-h" ? "sunHeightKm" : c.id === "p-sun-d" ? "sunDiameterKm" : "lightRadiusKm";
      expect(store.get().flat[key]).toBe(core.DEFAULT_FLAT_PARAMS[key]);
    }
    const one = sl.find((c) => c.id === "p-sun-d")!;
    expect(one.format?.(54)).toBe("54 km"); // one step away reads as itself
  });

  it("moving a slider in miles writes km to the shared state", () => {
    updateSettings({ units: "mi" });
    const store = createStore({ flat: { ...core.DEFAULT_FLAT_PARAMS } } as unknown as SharedState);
    const sec = flatParametersSection(store, core, ["sunHeightKm"]);
    const sun = slider(sec.controls.find((c) => c.id === "p-sun-h")!);
    sun.onChange(2000);
    expect(store.get().flat.sunHeightKm).toBeCloseTo(2000 * KM_PER_MILE, 6);
    resetSettings();
  });
});

describe("no readout writes a distance in km by hand", () => {
  // Guard for the next demo too (Flights, Over the horizon): a number followed by "km" in text the person reads must come through app/units or core/units.
  const files: string[] = [];
  const walk = (d: string): void => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.ts$/.test(f) && !/\.test\.ts$/.test(f) && f !== "methods.ts") files.push(p);
    }
  };
  walk("src/app");
  walk("src/demos");
  const hand = /(\$\{[^}]*\}|\d)\s?km\b(?!\/h)/;
  it("src/app and src/demos have no hand-written km in a template string", () => {
    const offenders: string[] = [];
    for (const f of files) {
      readFileSync(f, "utf8").split("\n").forEach((line, i) => {
        const t = line.trim();
        if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*")) return;
        if (/`[^`]*(\$\{[^}]*\}|\d)\s?km\b/.test(line) && hand.test(line)) offenders.push(`${f}:${i + 1}: ${t.slice(0, 120)}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
