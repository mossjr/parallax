// Adjustable ranges for the Model parameters sliders, in one place, so the Methods page and the sliders cannot disagree.
// The values are the ones the sliders already use (src/app/shared.ts, src/demos/moon-face/index.ts, src/demos/sunrise-sunset/index.ts).
// Rohan: switch those files to import from here (Siddharth's test compares the Methods page rows with the live controls).
// Pure data, no imports.

export interface ParamRange {
  min: number;
  max: number;
  step: number;
}

export const FLAT_PARAM_RANGES = Object.freeze({
  sunHeightKm: { min: 1000, max: 12000, step: 100 },
  sunDiameterKm: { min: 10, max: 600, step: 2 },
  lightRadiusKm: { min: 6000, max: 20000, step: 100 },
  starApexHeightKm: { min: 1000, max: 12000, step: 100 },
} as const satisfies Record<string, ParamRange>);

export const MOON_PARAM_RANGES = Object.freeze({
  moonHeightKm: { min: 1000, max: 12000, step: 100 },
  moonDiameterKm: { min: 10, max: 600, step: 2 },
} as const satisfies Record<string, ParamRange>);

/** "Magnify" sliders: they change only how big the object is DRAWN outside, never a number or a calculation. */
export const MAGNIFY_RANGES = Object.freeze({
  sun: { min: 1, max: 20, step: 1 },
  moon: { min: 1, max: 100, step: 1 },
} as const satisfies Record<string, ParamRange>);

/** Over the horizon (design 6.6.7). Eye height and distance sliders are logarithmic (the `scale` says so); the Methods page prints min and max. Earth radius is a Model-parameters slider. */
export interface LogRange {
  min: number;
  max: number;
  scale: "linear" | "log";
}
export const HORIZON_RANGES = Object.freeze({
  eyeHeightM: { min: 0.5, max: 1000, scale: "log" },
  distanceKm: { min: 0.1, max: 200, scale: "log" },
  waveHeightM: { min: 0, max: 2, scale: "linear" },
  radiusKm: { min: 1000, max: 20000, scale: "linear" },
  /** The custom refraction coefficient field. */
  k: { min: 0, max: 0.5, scale: "linear" },
} as const satisfies Record<string, LogRange>);
