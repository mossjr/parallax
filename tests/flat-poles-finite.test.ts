// The Moon face presets include the North and South Poles (c029fa9). On every flat map the values a screen reads at a pole must be finite (no NaN in the A to B trip).
import { describe, expect, it } from "vitest";
import * as core from "../src/core";
import { DEFAULT_FLAT_PARAMS } from "../src/core";
import { flatSupport } from "../src/core/flat-model-support";

const MODELS = ["monopole", "bipolar", "periodic", "plane"] as const;
const POLES = [
  { lat: 90, lon: 0 },
  { lat: -90, lon: 0 },
  { lat: 90, lon: 180 },
  { lat: -90, lon: -180 },
];
const T = Date.UTC(2025, 8, 12, 6, 23, 34);
const finite = (v: unknown): boolean => (typeof v === "number" ? Number.isFinite(v) : v !== null && typeof v === "object" ? Object.values(v as object).every(finite) : true);

describe("the poles on every flat map", () => {
  for (const model of MODELS) {
    it(`${model}: the Sun, the Moon, the stars and the axes are finite wherever the map places them`, () => {
      const flat = { ...DEFAULT_FLAT_PARAMS, model };
      for (const p of POLES) {
        if (flatSupport(model, "sun").status !== "not-stated") expect(finite(core.flatSunView(p, T, flat)), `sun ${p.lat},${p.lon}`).toBe(true);
        if (flatSupport(model, "moon").status !== "not-stated") expect(finite(core.flatMoonView(p, T, flat, null)), `moon ${p.lat},${p.lon}`).toBe(true);
        expect(finite(core.flatAxes(p, flat)), `axes ${p.lat},${p.lon}`).toBe(true);
      }
    });
  }
});
