// Demo 6, selenelion presets: the best place and moment per catalogued eclipse, found by scripts/make-selenelion.ts (a 2-degree grid from 88 S to 88 N, 2-minute steps from U1 to U4,
// then a refinement to 0.1 degree and 10 seconds) with the rule in selenelion.ts. Two per eclipse:
//   "margin":  the place and moment where the smaller of the two apparent upper-limb altitudes is greatest. It always falls within a few minutes of U1 or U4, where the Moon has only
//              just entered or is leaving the umbra, because that is where the Moon is highest over the horizon the Sun sets or rises on.
//   "deepest": the largest umbral magnitude at which both upper limbs are still at least 3 arc-minutes (0.05 degree) up. It is always at high latitude, where in that season the Sun
//              skims the horizon for hours, so the Moon can be deep in the umbra. No such place is a town; coordinates are given, not a name.
// The values below are checked by selenelion.test.ts, which recomputes each with `selenelionAt` and fails if the condition no longer holds. Nothing here comes from another source:
// an independent check against JPL Horizons topocentric altitudes is Siddharth's (Q6). UT.
export interface StoredSelenelion {
  eclipseId: string;
  kind: "margin" | "deepest";
  lat: number;
  lon: number;
  utc: string;
  note: string;
  /** The smaller apparent upper-limb altitude when the preset was made, degrees. */
  marginDeg: number;
  /** The umbral magnitude at that moment (0 = the umbra just touching the Moon; the eclipse's own greatest magnitude is in eclipses.ts). */
  umbralMagnitude: number;
}

export const SELENELION_PRESETS: readonly StoredSelenelion[] = Object.freeze([
  { eclipseId: "2021-05-26", kind: "margin", lat: 42, lon: 142.9, utc: "2021-05-26T09:47:07Z", note: "Both limbs highest above the horizon (2.2 min after U1)", marginDeg: 0.760, umbralMagnitude: 0.030 },
  { eclipseId: "2021-05-26", kind: "deepest", lat: -68, lon: 32, utc: "2021-05-26T11:18:57Z", note: "Deepest eclipse with both limbs at least 3 arc-minutes up (7.0 min before U3)", marginDeg: 0.111, umbralMagnitude: 1.010 },
  { eclipseId: "2021-11-19", kind: "margin", lat: -54.8, lon: -173.2, utc: "2021-11-19T07:19:11Z", note: "Both limbs highest above the horizon (0.5 min after U1)", marginDeg: 0.726, umbralMagnitude: 0.001 },
  { eclipseId: "2021-11-19", kind: "deepest", lat: -70.3, lon: -152.1, utc: "2021-11-19T09:03:21Z", note: "Deepest eclipse with both limbs at least 3 arc-minutes up (103.7 min before U4)", marginDeg: 0.054, umbralMagnitude: 0.975 },
  { eclipseId: "2022-05-16", kind: "margin", lat: -39.3, lon: 17.1, utc: "2022-05-16T05:53:53Z", note: "Both limbs highest above the horizon (1.2 min before U4)", marginDeg: 0.753, umbralMagnitude: 0.019 },
  { eclipseId: "2022-05-16", kind: "deepest", lat: -70.3, lon: 93.3, utc: "2022-05-16T04:11:23Z", note: "Deepest eclipse with both limbs at least 3 arc-minutes up (42.3 min after U2)", marginDeg: 0.051, umbralMagnitude: 1.415 },
  { eclipseId: "2022-11-08", kind: "margin", lat: 46.1, lon: -87.8, utc: "2022-11-08T12:47:12Z", note: "Both limbs highest above the horizon (1.9 min before U4)", marginDeg: 0.728, umbralMagnitude: 0.032 },
  { eclipseId: "2022-11-08", kind: "deepest", lat: -72.6, lon: -156, utc: "2022-11-08T10:59:22Z", note: "Deepest eclipse with both limbs at least 3 arc-minutes up (42.3 min before U3)", marginDeg: 0.062, umbralMagnitude: 1.359 },
  { eclipseId: "2025-03-14", kind: "margin", lat: -18, lon: -40.4, utc: "2025-03-14T08:47:33Z", note: "Both limbs highest above the horizon (0.3 min before U4)", marginDeg: 0.728, umbralMagnitude: 0.014 },
  { eclipseId: "2025-03-14", kind: "deepest", lat: -86.1, lon: -147.1, utc: "2025-03-14T06:59:23Z", note: "Deepest eclipse with both limbs at least 3 arc-minutes up (32.0 min before U3)", marginDeg: 0.050, umbralMagnitude: 1.179 },
  { eclipseId: "2025-09-07", kind: "margin", lat: -37.1, lon: 18.3, utc: "2025-09-07T16:27:02Z", note: "Both limbs highest above the horizon (at U1)", marginDeg: 0.752, umbralMagnitude: 0.005 },
  { eclipseId: "2025-09-07", kind: "deepest", lat: -84.1, lon: -126.8, utc: "2025-09-07T18:11:32Z", note: "Deepest eclipse with both limbs at least 3 arc-minutes up (40.9 min after U2)", marginDeg: 0.052, umbralMagnitude: 1.362 },
  { eclipseId: "2026-03-03", kind: "margin", lat: -62, lon: -119.1, utc: "2026-03-03T13:17:10Z", note: "Both limbs highest above the horizon (at U4)", marginDeg: 0.737, umbralMagnitude: 0.012 },
  { eclipseId: "2026-03-03", kind: "deepest", lat: -83.1, lon: -152, utc: "2026-03-03T11:34:20Z", note: "Deepest eclipse with both limbs at least 3 arc-minutes up (28.4 min before U3)", marginDeg: 0.060, umbralMagnitude: 1.150 },
  { eclipseId: "2026-08-28", kind: "margin", lat: 43.6, lon: -7, utc: "2026-08-28T05:51:48Z", note: "Both limbs highest above the horizon (0.1 min before U4)", marginDeg: 0.735, umbralMagnitude: 0.003 },
  { eclipseId: "2026-08-28", kind: "deepest", lat: -80.2, lon: 91.9, utc: "2026-08-28T04:12:58Z", note: "Deepest eclipse with both limbs at least 3 arc-minutes up (99.0 min before U4)", marginDeg: 0.052, umbralMagnitude: 0.930 },
  { eclipseId: "2028-12-31", kind: "margin", lat: 19.5, lon: 35.2, utc: "2028-12-31T15:07:55Z", note: "Both limbs highest above the horizon (0.3 min after U1)", marginDeg: 0.744, umbralMagnitude: 0.010 },
  { eclipseId: "2028-12-31", kind: "deepest", lat: -66.2, lon: 97.8, utc: "2028-12-31T16:51:45Z", note: "Deepest eclipse with both limbs at least 3 arc-minutes up (35.4 min after U2)", marginDeg: 0.055, umbralMagnitude: 1.246 },
  { eclipseId: "2029-06-26", kind: "margin", lat: 1.6, lon: -112, utc: "2029-06-26T01:33:38Z", note: "Both limbs highest above the horizon (1.3 min after U1)", marginDeg: 0.746, umbralMagnitude: 0.006 },
  { eclipseId: "2029-06-26", kind: "deepest", lat: -66.4, lon: 111.5, utc: "2029-06-26T03:23:08Z", note: "Deepest eclipse with both limbs at least 3 arc-minutes up (49.9 min before U3)", marginDeg: 0.051, umbralMagnitude: 1.842 },
  { eclipseId: "2029-12-20", kind: "margin", lat: -25.6, lon: 70.7, utc: "2029-12-21T00:27:07Z", note: "Both limbs highest above the horizon (1.4 min before U4)", marginDeg: 0.736, umbralMagnitude: 0.023 },
  { eclipseId: "2029-12-20", kind: "deepest", lat: -66.2, lon: 5.2, utc: "2029-12-20T22:41:57Z", note: "Deepest eclipse with both limbs at least 3 arc-minutes up (26.8 min before U3)", marginDeg: 0.053, umbralMagnitude: 1.117 },
]);

export const selenelionFor = (eclipseId: string, kind: StoredSelenelion["kind"] = "margin"): StoredSelenelion | undefined => SELENELION_PRESETS.find((p) => p.eclipseId === eclipseId && p.kind === kind);
