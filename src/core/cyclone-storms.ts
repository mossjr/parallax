// The four storm presets of Demo 8, "Spinning air" (ARCHITECTURE 6.12): real tracks from the agencies' best-track archives, read on 2026-12-21. Nothing here is estimated or typed from memory:
// every point is a line of the cited file (HURDAT2 for Katrina, IBTrACS v04r01 for the others), at 6-hour steps. The spin direction is NOT stored: the demo takes it from the latitude through
// cyclone.ts cycloneSpin (a rule NOAA and the Bureau of Meteorology state), and docs/CYCLONE-DATA.md lists what each file says. Pure data; no three, no DOM.
//
// Point columns: [time UTC, latitude (deg, south negative), longitude (deg east, west negative), sustained wind kt (1-minute, the NHC/JTWC convention), central pressure mb or null,
//                 wind kt as the regional warning centre averages it (10-minute for JMA/BoM/Nadi; null where not given)].
import { cycloneSpin, type SpinSense } from "./cyclone";

export type StormPointRow = readonly [string, number, number, number, number | null, number | null];
export interface StormPoint { t: string; lat: number; lon: number; windKt: number; pressureMb: number | null; windKtRegional: number | null }
export type StormId = "katrina" | "haiyan" | "yasi" | "catarina";

const KATRINA: readonly StormPointRow[] = [
  ["2005-08-23T18:00Z", 23.1, -75.1, 30, 1008, null],
  ["2005-08-24T00:00Z", 23.4, -75.7, 30, 1007, null],
  ["2005-08-24T06:00Z", 23.8, -76.2, 30, 1007, null],
  ["2005-08-24T12:00Z", 24.5, -76.5, 35, 1006, null],
  ["2005-08-24T18:00Z", 25.4, -76.9, 40, 1003, null],
  ["2005-08-25T00:00Z", 26.0, -77.7, 45, 1000, null],
  ["2005-08-25T06:00Z", 26.1, -78.4, 50, 997, null],
  ["2005-08-25T12:00Z", 26.2, -79.0, 55, 994, null],
  ["2005-08-25T18:00Z", 26.2, -79.6, 60, 988, null],
  ["2005-08-25T22:30Z", 26.0, -80.1, 70, 984, null],
  ["2005-08-26T00:00Z", 25.9, -80.3, 70, 983, null],
  ["2005-08-26T06:00Z", 25.4, -81.3, 65, 987, null],
  ["2005-08-26T12:00Z", 25.1, -82.0, 75, 979, null],
  ["2005-08-26T18:00Z", 24.9, -82.6, 85, 968, null],
  ["2005-08-27T00:00Z", 24.6, -83.3, 90, 959, null],
  ["2005-08-27T06:00Z", 24.4, -84.0, 95, 950, null],
  ["2005-08-27T12:00Z", 24.4, -84.7, 100, 942, null],
  ["2005-08-27T18:00Z", 24.5, -85.3, 100, 948, null],
  ["2005-08-28T00:00Z", 24.8, -85.9, 100, 941, null],
  ["2005-08-28T06:00Z", 25.2, -86.7, 125, 930, null],
  ["2005-08-28T12:00Z", 25.7, -87.7, 145, 909, null],
  ["2005-08-28T18:00Z", 26.3, -88.6, 150, 902, null],
  ["2005-08-29T00:00Z", 27.2, -89.2, 140, 905, null],
  ["2005-08-29T06:00Z", 28.2, -89.6, 125, 913, null],
  ["2005-08-29T11:10Z", 29.3, -89.6, 110, 920, null],
  ["2005-08-29T12:00Z", 29.5, -89.6, 110, 923, null],
  ["2005-08-29T14:45Z", 30.2, -89.6, 105, 928, null],
  ["2005-08-29T18:00Z", 31.1, -89.6, 80, 948, null],
  ["2005-08-30T00:00Z", 32.6, -89.1, 50, 961, null],
  ["2005-08-30T06:00Z", 34.1, -88.6, 40, 978, null],
  ["2005-08-30T12:00Z", 35.6, -88.0, 30, 985, null],
  ["2005-08-30T18:00Z", 37.0, -87.0, 30, 990, null],
  ["2005-08-31T00:00Z", 38.6, -85.3, 30, 994, null],
  ["2005-08-31T06:00Z", 40.1, -82.9, 25, 996, null],
];
const HAIYAN: readonly StormPointRow[] = [
  ["2013-11-02T06:00Z", 6.6, 161.6, 15, 1010, null],
  ["2013-11-02T12:00Z", 6.2, 160.3, 15, 1010, null],
  ["2013-11-02T18:00Z", 6.1, 158.8, 15, 1010, null],
  ["2013-11-03T00:00Z", 6.2, 157.2, 20, 1007, null],
  ["2013-11-03T06:00Z", 6.1, 156.2, 25, 1004, null],
  ["2013-11-03T12:00Z", 6.3, 154.9, 30, 1000, null],
  ["2013-11-03T18:00Z", 6.2, 153.2, 30, 1000, null],
  ["2013-11-04T00:00Z", 6.1, 152.0, 35, 996, 35],
  ["2013-11-04T06:00Z", 6.2, 150.3, 40, 993, 35],
  ["2013-11-04T12:00Z", 6.3, 148.8, 45, 989, 40],
  ["2013-11-04T18:00Z", 6.5, 147.2, 55, 982, 45],
  ["2013-11-05T00:00Z", 6.5, 145.9, 70, 970, 55],
  ["2013-11-05T06:00Z", 6.5, 144.5, 75, 967, 60],
  ["2013-11-05T12:00Z", 6.9, 142.9, 90, 956, 65],
  ["2013-11-05T18:00Z", 7.1, 141.3, 110, 941, 75],
  ["2013-11-06T00:00Z", 7.3, 139.7, 130, 926, 85],
  ["2013-11-06T06:00Z", 7.6, 138.0, 135, 922, 95],
  ["2013-11-06T12:00Z", 7.9, 136.2, 150, 911, 105],
  ["2013-11-06T18:00Z", 8.2, 134.4, 155, 907, 115],
  ["2013-11-07T00:00Z", 8.7, 132.8, 155, 907, 115],
  ["2013-11-07T06:00Z", 9.3, 131.1, 160, 903, 115],
  ["2013-11-07T12:00Z", 10.2, 129.1, 170, 895, 125],
  ["2013-11-07T18:00Z", 10.6, 126.9, 170, 895, 125],
  ["2013-11-08T00:00Z", 11.0, 124.8, 165, 899, 110],
  ["2013-11-08T06:00Z", 11.4, 122.6, 145, 914, 90],
  ["2013-11-08T12:00Z", 11.9, 120.5, 130, 926, 90],
  ["2013-11-08T18:00Z", 12.3, 118.0, 120, 933, 90],
  ["2013-11-09T00:00Z", 12.5, 116.5, 115, 937, 90],
  ["2013-11-09T06:00Z", 13.5, 114.7, 105, 944, 90],
  ["2013-11-09T12:00Z", 14.5, 113.1, 100, 948, 85],
  ["2013-11-09T18:00Z", 15.4, 111.5, 95, 952, 80],
  ["2013-11-10T00:00Z", 16.5, 110.2, 90, 956, 75],
  ["2013-11-10T06:00Z", 17.9, 109.1, 80, 963, 70],
  ["2013-11-10T12:00Z", 19.3, 108.0, 80, 963, 65],
  ["2013-11-10T18:00Z", 20.4, 107.4, 70, 970, 60],
  ["2013-11-11T00:00Z", 21.6, 107.3, 60, 978, 40],
];
const YASI: readonly StormPointRow[] = [
  ["2011-01-29T00:00Z", -14.3, 173.7, 20, 1007, 25],
  ["2011-01-29T06:00Z", -14.3, 172.9, 25, 1004, 25],
  ["2011-01-29T12:00Z", -13.8, 171.6, 30, 1000, 25],
  ["2011-01-29T18:00Z", -13.4, 171.1, 30, 1000, 30],
  ["2011-01-30T00:00Z", -13.2, 170.2, 40, 993, 30],
  ["2011-01-30T06:00Z", -13.3, 169.1, 45, 989, 35],
  ["2011-01-30T12:00Z", -13.5, 167.6, 50, 985, 45],
  ["2011-01-30T18:00Z", -13.6, 166.0, 60, 978, 45],
  ["2011-01-31T00:00Z", -13.7, 164.3, 65, 974, 55],
  ["2011-01-31T06:00Z", -13.6, 162.4, 75, 967, 65],
  ["2011-01-31T12:00Z", -13.5, 160.7, 90, 956, 80],
  ["2011-01-31T18:00Z", -13.7, 158.6, 90, 956, 75],
  ["2011-02-01T00:00Z", -14.1, 156.7, 95, 952, 80],
  ["2011-02-01T06:00Z", -14.4, 155.0, 100, 948, 90],
  ["2011-02-01T12:00Z", -15.0, 153.3, 120, 933, 105],
  ["2011-02-01T18:00Z", -15.8, 151.7, 125, 929, 105],
  ["2011-02-02T00:00Z", -16.5, 149.8, 130, 926, 105],
  ["2011-02-02T06:00Z", -17.1, 148.1, 135, 922, 110],
  ["2011-02-02T12:00Z", -17.5, 146.9, 135, 922, 110],
  ["2011-02-02T18:00Z", -18.4, 145.1, 110, 941, 85],
  ["2011-02-03T00:00Z", -19.3, 143.2, 80, 963, 50],
  ["2011-02-03T06:00Z", -19.9, 141.6, 50, 985, 35],
  ["2011-02-03T12:00Z", -20.4, 140.4, 40, 993, 30],
  ["2011-02-03T18:00Z", -21.0, 139.4, 30, 1000, null],
  ["2011-02-04T00:00Z", -21.6, 138.5, 30, 1000, null],
  ["2011-02-04T06:00Z", -22.4, 137.8, 25, 1004, null],
  ["2011-02-04T12:00Z", -23.2, 137.0, 25, 1004, null],
  ["2011-02-04T18:00Z", -24.2, 136.4, 25, 1004, null],
  ["2011-02-05T00:00Z", -24.9, 135.4, 25, 1004, null],
  ["2011-02-05T06:00Z", -25.3, 135.1, 25, 1004, null],
  ["2011-02-05T12:00Z", -25.3, 134.5, 25, 1004, null],
  ["2011-02-05T18:00Z", -25.1, 133.8, 25, 1004, null],
  ["2011-02-06T00:00Z", -25.0, 132.8, 25, 1004, null],
  ["2011-02-06T06:00Z", -24.8, 131.6, 25, 1004, null],
  ["2011-02-06T12:00Z", -24.7, 130.9, 25, 1004, null],
];
const CATARINA: readonly StormPointRow[] = [
  ["2004-03-25T18:00Z", -28.6, -41.8, 45, 1000, 45],
  ["2004-03-26T00:00Z", -28.7, -42.5, 45, 1000, 45],
  ["2004-03-26T06:00Z", -28.7, -43.0, 55, 994, 55],
  ["2004-03-26T12:00Z", -28.8, -43.7, 65, 987, 65],
  ["2004-03-26T18:00Z", -28.9, -44.3, 70, 984, 70],
  ["2004-03-27T00:00Z", -29.1, -44.9, 70, 984, 70],
  ["2004-03-27T06:00Z", -29.3, -45.6, 75, 981, 75],
  ["2004-03-27T12:00Z", -29.5, -46.4, 75, 981, 75],
  ["2004-03-27T18:00Z", -29.6, -47.4, 75, 981, 75],
  ["2004-03-28T00:00Z", -29.3, -48.4, 75, 981, 75],
  ["2004-03-28T06:00Z", -29.0, -49.6, 75, 981, 75],
  ["2004-03-28T12:00Z", -28.5, -50.1, 50, 997, 50],
];

const pts = (rows: readonly StormPointRow[]): readonly StormPoint[] =>
  Object.freeze(rows.map((r) => Object.freeze({ t: r[0], lat: r[1], lon: r[2], windKt: r[3], pressureMb: r[4], windKtRegional: r[5] })));

export interface StormPreset {
  id: StormId;
  name: string;
  /** Other names the agencies or the press use. */
  alsoCalled?: string;
  basin: string;
  /** "north" or "south": the hemisphere of the whole track (no preset crosses the equator). */
  hemisphere: "north" | "south";
  where: string;
  /** The file the track is read from: a source id in core/cyclone-sources.ts. */
  trackSource: string;
  /** What that file calls the wind figures, and the agency, in a few words. */
  windNote: string;
  /** The claims (cyclone-sources.ts) that carry this storm's stated facts: peak, landfall. */
  claims: readonly string[];
  track: readonly StormPoint[];
  /** A note shown with the preset where the record has a caveat (an unnamed storm; the two ways wind is averaged). */
  note?: string;
}

export const STORMS: readonly StormPreset[] = Object.freeze([
  { id: "katrina", name: "Hurricane Katrina", basin: "North Atlantic", hemisphere: "north", where: "Bahamas, Florida, Gulf of Mexico, Louisiana and Mississippi", trackSource: "cy-hurdat2", windNote: "NHC best track (HURDAT2), 1-minute sustained wind", claims: ["cyclone.katrina.peak", "cyclone.katrina.landfall"], track: pts(KATRINA) },
  { id: "haiyan", name: "Typhoon Haiyan", alsoCalled: "Yolanda (Philippines)", basin: "Western North Pacific", hemisphere: "north", where: "Caroline Islands, Philippines and South China Sea", trackSource: "cy-ibtracs", windNote: "JTWC 1-minute sustained wind; the Japan Meteorological Agency's 10-minute figure alongside", claims: ["cyclone.haiyan.landfall", "cyclone.haiyan.jtwc"], track: pts(HAIYAN), note: "The two agencies average the wind over different times (1 minute and 10 minutes), so their figures differ; the demo shows the 1-minute figure." },
  { id: "yasi", name: "Severe Tropical Cyclone Yasi", basin: "South Pacific, Coral Sea", hemisphere: "south", where: "Vanuatu, Coral Sea and Queensland", trackSource: "cy-ibtracs", windNote: "JTWC 1-minute sustained wind; the Bureau of Meteorology's and Fiji's 10-minute figure alongside", claims: ["cyclone.yasi.landfall"], track: pts(YASI), note: "The two agencies average the wind over different times (1 minute and 10 minutes), so their figures differ; the demo shows the 1-minute figure." },
  { id: "catarina", name: "Hurricane Catarina", alsoCalled: "unnamed in the record; \"Catarina\" is the Brazilian state it struck", basin: "South Atlantic", hemisphere: "south", where: "off southern Brazil", trackSource: "cy-ibtracs", windNote: "ATCF best track, 1-minute sustained wind", claims: ["cyclone.catarina.rare", "cyclone.catarina.unnamed", "cyclone.catarina.clockwise"], track: pts(CATARINA), note: "No agency has an official warning system for storms in the South Atlantic, which is why the record gives this storm no name." },
] as const);

export const stormById = (id: unknown): StormPreset | undefined => STORMS.find((s) => s.id === id);

/** The first point where the 1-minute wind reaches 34 kt (a tropical storm), where the demo drops the "storm seed" for "Simulate reality". */
export const stormSeed = (s: StormPreset): StormPoint => s.track.find((p) => p.windKt >= 34) ?? s.track[0]!;
/** The point of greatest 1-minute wind (the first, if two are equal). */
export function stormPeak(s: StormPreset): StormPoint {
  let best = s.track[0]!;
  for (const p of s.track) if (p.windKt > best.windKt) best = p;
  return best;
}
/** The spin the rule gives at the seed (counter-clockwise north, clockwise south). */
export const stormSpin = (s: StormPreset): SpinSense => cycloneSpin(stormSeed(s).lat);
