// Demo 7: the Mariana Trench section (pure: numbers only, no drawing).
// What is cited, and what is ours:
//  - the depth of Challenger Deep, 10,935 m below sea level, is the step's own cited figure (NOAA, "How deep is the ocean?"); it is passed in, not repeated here;
//  - the two wall slopes are NOAA's own worked figures for a bathymetric profile across the Marianas Trench region at about 17 degrees N (NOAA Fisheries, Marianas Trench Marine
//    National Monument, "Tectonic Evolution" lesson plan, answer key): west side rises 4.5 km (from -8.4 km to -3.9 km) over 55 km, east side 3.2 km (from -8.4 km to -5.2 km) over 175 km;
//  - the section is OURS: straight walls with those two slopes, meeting at a point at the cited depth, running out to the two levels that profile reaches. It is a schematic, not a
//    survey of Challenger Deep (that profile is at 17 degrees N, where the trench is 8.4 km deep; Challenger Deep is near 11.4 degrees N).
// The vertical is drawn to scale; the horizontal is compressed by TRENCH_COMPRESSION, and the picture says so. Without compression the walls (slopes of about 8% and 2%) would look nearly flat.

export const TRENCH_COMPRESSION = 10;
/** The two slopes as the source writes them (it rounds 4.5/55 and 3.2/175 to these). */
export const TRENCH_SLOPES_TEXT = "8.1% west, 1.8% east";

/** One side of the section: how steeply the floor rises from the axis (rise over run, no unit), and the depth below sea level where it stops rising, metres. */
export interface TrenchSide {
  slope: number;
  levelDepthM: number;
}
export const TRENCH_WEST: TrenchSide = { slope: 4500 / 55_000, levelDepthM: 3900 };
export const TRENCH_EAST: TrenchSide = { slope: 3200 / 175_000, levelDepthM: 5200 };

export const TRENCH_SECTION_SOURCE = {
  title: "Marianas Trench Marine National Monument: Tectonic Evolution (lesson plan and answer key)",
  publisher: "NOAA Fisheries",
  url: "https://media.fisheries.noaa.gov/dam-migration/mtmnm-tectonic-evolution-lesson-plan.pdf",
  quote: "The west side of the Trench has a steeper slope (8.1% vs 1.8%), though both side have very gentle slopes.",
  read: "2026-12-18",
} as const;

/** Depth of the floor below sea level, metres, at `dxM` metres east (positive) or west (negative) of the axis, for an axis depth. */
export function seafloorDepthM(dxM: number, axisDepthM: number): number {
  const side = dxM < 0 ? TRENCH_WEST : TRENCH_EAST;
  return Math.max(axisDepthM - side.slope * Math.abs(dxM), Math.min(side.levelDepthM, axisDepthM));
}

/** The floor as screen points across [0, w]: the axis at x = cx; `s` is px per metre vertically, the horizontal is `s / TRENCH_COMPRESSION`. y is below the sea-level line at `by`. */
export function seafloorPoints(cx: number, by: number, s: number, w: number, axisDepthM: number, step = 6): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  const hs = s / TRENCH_COMPRESSION;
  const add = (x: number): void => {
    pts.push({ x, y: by + seafloorDepthM((x - cx) / hs, axisDepthM) * s });
  };
  const kinks = [-(axisDepthM - TRENCH_WEST.levelDepthM) / TRENCH_WEST.slope, 0, (axisDepthM - TRENCH_EAST.levelDepthM) / TRENCH_EAST.slope].map((m) => cx + m * hs);
  const xs = new Set<number>([0, w, ...kinks.filter((x) => x > 0 && x < w)]);
  for (let x = 0; x <= w; x += step) xs.add(x);
  for (const x of [...xs].sort((a, b) => a - b)) add(x);
  return pts;
}
