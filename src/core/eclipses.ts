// Demo 6, "The lunar eclipse": the catalogue subset. Every figure below is copied from the NASA eclipse page for that eclipse (F. Espenak, NASA's GSFC, eclipse.gsfc.nasa.gov),
// the "plotUrl" chart, which prints the times, magnitudes, radii, the Sun's and the Moon's position at greatest eclipse and the contacts. The chart is a drawing, not text, so each was read
// from the rendered page on 2026-12-17 and then checked three ways (src/core/eclipses.test.ts): (1) the printed durations must equal the differences between the printed contacts;
// (2) TD minus UT must equal the printed delta T; (3) the printed shadow radii must equal NASA's rule applied to the printed Sun and Moon sizes; and (4) the date, type, Saros series,
// umbral magnitude and time of greatest eclipse must agree with NASA's decade table, https://eclipse.gsfc.nasa.gov/LEdecade/LEdecade2021.html (a second, text page).
// Times are UT (UTC). Contacts: P1 penumbral begins, U1 partial begins, U2 total begins, U3 total ends, U4 partial ends, P4 penumbral ends. A partial eclipse has no U2 or U3; none are made up.
// Penumbral eclipses are left out of this first set (no umbra, no photographs worth the card); the Methods page says the set is a selection, not the catalogue.

export type EclipseType = "total" | "partial" | "penumbral";
export type ContactName = "P1" | "U1" | "U2" | "U3" | "U4" | "P4";

export interface BodyAtGreatest {
  /** Geocentric apparent coordinates at greatest eclipse, as NASA prints them (degrees). */
  raDeg: number;
  decDeg: number;
  semiDiameterArcsec: number;
  /** Horizontal parallax, arcseconds. */
  parallaxArcsec: number;
}

export interface LunarEclipse {
  /** The date of greatest eclipse in UT, "2025-09-07"; unique and permanent. */
  id: string;
  type: EclipseType;
  saros: number;
  sarosMember: string;
  greatestUtc: string;
  /** Terrestrial Dynamical Time of greatest eclipse as printed, "18:12:57.9". */
  greatestTd: string;
  deltaTSeconds: number;
  penumbralMagnitude: number;
  umbralMagnitude: number;
  gamma: number;
  /** Radii of the penumbra and the umbra at the Moon's distance at greatest eclipse, degrees (Danjon's rule as NASA applies it, see lunar-eclipse.ts). */
  penumbraRadiusDeg: number;
  umbraRadiusDeg: number;
  /** Distance of the Moon's centre from the shadow axis at greatest eclipse, degrees. */
  axisDistanceDeg: number;
  sun: BodyAtGreatest;
  moon: BodyAtGreatest;
  /** Printed durations in seconds; total is null when the eclipse is not total, and partial and total are null for a penumbral one. */
  durationsSeconds: { penumbral: number; umbral: number | null; total: number | null };
  /** UTC instants as printed. Absent contacts do not exist for this eclipse. */
  contactsUtc: Partial<Record<ContactName, string>>;
  /** NASA's chart for this eclipse (PDF). */
  plotUrl: string;
}

export const ECLIPSE_SOURCE = Object.freeze({
  catalogue: "https://eclipse.gsfc.nasa.gov/LEcat5/LE2001-2100.html",
  decadeTable: "https://eclipse.gsfc.nasa.gov/LEdecade/LEdecade2021.html",
  /** NASA's required acknowledgment: "Permission is freely granted to reproduce this data when accompanied by an acknowledgment: 'Eclipse Predictions by Fred Espenak, NASA's GSFC'". */
  credit: "Eclipse Predictions by Fred Espenak, NASA's GSFC",
  /** The catalogue the figures come from. */
  catalogueTitle: "Five Millennium Catalog of Lunar Eclipses: -1999 to +3000, F. Espenak and J. Meeus, NASA TP-2009-214173",
  readOn: "2026-12-17",
});

export const LUNAR_ECLIPSES: readonly LunarEclipse[] = Object.freeze([
  {
    id: "2021-05-26", type: "total", saros: 121, sarosMember: "56 of 84",
    greatestUtc: "2021-05-26T11:18:40Z", greatestTd: "11:19:52.7", deltaTSeconds: 72,
    penumbralMagnitude: 1.954, umbralMagnitude: 1.0095, gamma: 0.4774,
    penumbraRadiusDeg: 1.2981, umbraRadiusDeg: 0.7719, axisDistanceDeg: 0.488,
    sun: { raDeg: 63.515, decDeg: 21.20706, semiDiameterArcsec: 947.3, parallaxArcsec: 8.7 },
    moon: { raDeg: 243.6575, decDeg: -20.73747, semiDiameterArcsec: 1002.9, parallaxArcsec: 3680.5 },
    durationsSeconds: { penumbral: 18122, umbral: 11245, total: 870 },
    contactsUtc: { P1: "2021-05-26T08:47:39Z", U1: "2021-05-26T09:44:57Z", U2: "2021-05-26T11:11:25Z", U3: "2021-05-26T11:25:55Z", U4: "2021-05-26T12:52:22Z", P4: "2021-05-26T13:49:41Z" },
    plotUrl: "https://eclipse.gsfc.nasa.gov/LEplot/LEplot2001/LE2021May26T.pdf",
  },
  {
    id: "2021-11-19", type: "partial", saros: 126, sarosMember: "46 of 72",
    greatestUtc: "2021-11-19T09:02:53Z", greatestTd: "09:04:05.7", deltaTSeconds: 73,
    penumbralMagnitude: 2.072, umbralMagnitude: 0.9742, gamma: -0.4552,
    penumbraRadiusDeg: 1.1829, umbraRadiusDeg: 0.6434, axisDistanceDeg: 0.4104,
    sun: { raDeg: 234.96208, decDeg: -19.54253, semiDiameterArcsec: 971.0, parallaxArcsec: 8.9 },
    moon: { raDeg: 55.10333, decDeg: 19.15431, semiDiameterArcsec: 884.5, parallaxArcsec: 3246.1 },
    durationsSeconds: { penumbral: 21689, umbral: 12503, total: null },
    contactsUtc: { P1: "2021-11-19T06:02:09Z", U1: "2021-11-19T07:18:41Z", U4: "2021-11-19T10:47:04Z", P4: "2021-11-19T12:03:38Z" },
    plotUrl: "https://eclipse.gsfc.nasa.gov/LEplot/LEplot2001/LE2021Nov19P.pdf",
  },
  {
    id: "2022-05-16", type: "total", saros: 131, sarosMember: "34 of 72",
    greatestUtc: "2022-05-16T04:11:28Z", greatestTd: "04:12:41.6", deltaTSeconds: 73,
    penumbralMagnitude: 2.3726, umbralMagnitude: 1.4137, gamma: -0.2532,
    penumbraRadiusDeg: 1.2854, umbraRadiusDeg: 0.758, axisDistanceDeg: 0.2555,
    sun: { raDeg: 52.95625, decDeg: 19.08706, semiDiameterArcsec: 949.2, parallaxArcsec: 8.7 },
    moon: { raDeg: 232.86583, decDeg: -19.32789, semiDiameterArcsec: 989.9, parallaxArcsec: 3633.1 },
    durationsSeconds: { penumbral: 19120, umbral: 12434, total: 5093 },
    contactsUtc: { P1: "2022-05-16T01:32:07Z", U1: "2022-05-16T02:27:53Z", U2: "2022-05-16T03:29:03Z", U3: "2022-05-16T04:53:56Z", U4: "2022-05-16T05:55:07Z", P4: "2022-05-16T06:50:48Z" },
    plotUrl: "https://eclipse.gsfc.nasa.gov/LEplot/LEplot2001/LE2022May16T.pdf",
  },
  {
    id: "2022-11-08", type: "total", saros: 136, sarosMember: "20 of 72",
    greatestUtc: "2022-11-08T10:59:08Z", greatestTd: "11:00:22.0", deltaTSeconds: 73,
    penumbralMagnitude: 2.4143, umbralMagnitude: 1.3589, gamma: 0.257,
    penumbraRadiusDeg: 1.2164, umbraRadiusDeg: 0.6783, axisDistanceDeg: 0.2404,
    sun: { raDeg: 223.54667, decDeg: -16.62972, semiDiameterArcsec: 968.5, parallaxArcsec: 8.9 },
    moon: { raDeg: 43.45042, decDeg: 16.85186, semiDiameterArcsec: 917.7, parallaxArcsec: 3367.8 },
    durationsSeconds: { penumbral: 21231, umbral: 13190, total: 5098 },
    contactsUtc: { P1: "2022-11-08T08:02:17Z", U1: "2022-11-08T09:09:12Z", U2: "2022-11-08T10:16:39Z", U3: "2022-11-08T11:41:37Z", U4: "2022-11-08T12:49:03Z", P4: "2022-11-08T13:56:08Z" },
    plotUrl: "https://eclipse.gsfc.nasa.gov/LEplot/LEplot2001/LE2022Nov08T.pdf",
  },
  {
    id: "2025-03-14", type: "total", saros: 123, sarosMember: "53 of 73",
    greatestUtc: "2025-03-14T06:58:41Z", greatestTd: "06:59:56.2", deltaTSeconds: 75,
    penumbralMagnitude: 2.2595, umbralMagnitude: 1.1784, gamma: 0.3484,
    penumbraRadiusDeg: 1.1899, umbraRadiusDeg: 0.6537, axisDistanceDeg: 0.3171,
    sun: { raDeg: 354.44167, decDeg: -2.40467, semiDiameterArcsec: 965.2, parallaxArcsec: 8.8 },
    moon: { raDeg: 174.59583, decDeg: 2.68183, semiDiameterArcsec: 892.8, parallaxArcsec: 3276.8 },
    durationsSeconds: { penumbral: 21757, umbral: 13095, total: 3924 },
    contactsUtc: { P1: "2025-03-14T03:57:24Z", U1: "2025-03-14T05:09:33Z", U2: "2025-03-14T06:25:59Z", U3: "2025-03-14T07:31:23Z", U4: "2025-03-14T08:47:48Z", P4: "2025-03-14T10:00:01Z" },
    plotUrl: "https://eclipse.gsfc.nasa.gov/LEplot/LEplot2001/LE2025Mar14T.pdf",
  },
  {
    id: "2025-09-07", type: "total", saros: 128, sarosMember: "41 of 71",
    greatestUtc: "2025-09-07T18:11:43Z", greatestTd: "18:12:57.9", deltaTSeconds: 75,
    penumbralMagnitude: 2.344, umbralMagnitude: 1.3619, gamma: -0.2752,
    penumbraRadiusDeg: 1.2655, umbraRadiusDeg: 0.7364, axisDistanceDeg: 0.272,
    sun: { raDeg: 166.53792, decDeg: 5.76319, semiDiameterArcsec: 952.4, parallaxArcsec: 8.7 },
    moon: { raDeg: 346.66833, decDeg: -6.00247, semiDiameterArcsec: 969.8, parallaxArcsec: 3559.1 },
    durationsSeconds: { penumbral: 19600, umbral: 12564, total: 4926 },
    contactsUtc: { P1: "2025-09-07T15:28:21Z", U1: "2025-09-07T16:27:02Z", U2: "2025-09-07T17:30:41Z", U3: "2025-09-07T18:52:47Z", U4: "2025-09-07T19:56:26Z", P4: "2025-09-07T20:55:00Z" },
    plotUrl: "https://eclipse.gsfc.nasa.gov/LEplot/LEplot2001/LE2025Sep07T.pdf",
  },
  {
    id: "2026-03-03", type: "total", saros: 133, sarosMember: "27 of 71",
    greatestUtc: "2026-03-03T11:33:37Z", greatestTd: "11:34:52.1", deltaTSeconds: 75,
    penumbralMagnitude: 2.1838, umbralMagnitude: 1.1507, gamma: -0.3765,
    penumbraRadiusDeg: 1.2361, umbraRadiusDeg: 0.6983, axisDistanceDeg: 0.3596,
    sun: { raDeg: 344.23333, decDeg: -6.71842, semiDiameterArcsec: 968.0, parallaxArcsec: 8.9 },
    moon: { raDeg: 164.0625, decDeg: 6.40144, semiDiameterArcsec: 937.0, parallaxArcsec: 3438.7 },
    durationsSeconds: { penumbral: 20317, umbral: 12430, total: 3499 },
    contactsUtc: { P1: "2026-03-03T08:44:22Z", U1: "2026-03-03T09:50:00Z", U2: "2026-03-03T11:04:26Z", U3: "2026-03-03T12:02:45Z", U4: "2026-03-03T13:17:10Z", P4: "2026-03-03T14:22:59Z" },
    plotUrl: "https://eclipse.gsfc.nasa.gov/LEplot/LEplot2001/LE2026Mar03T.pdf",
  },
  {
    id: "2026-08-28", type: "partial", saros: 138, sarosMember: "30 of 83",
    greatestUtc: "2026-08-28T04:12:49Z", greatestTd: "04:14:04.4", deltaTSeconds: 75,
    penumbralMagnitude: 1.9645, umbralMagnitude: 0.9299, gamma: 0.4964,
    penumbraRadiusDeg: 1.2117, umbraRadiusDeg: 0.684, axisDistanceDeg: 0.4647,
    sun: { raDeg: 156.74125, decDeg: 9.71461, semiDiameterArcsec: 950.0, parallaxArcsec: 8.7 },
    moon: { raDeg: 336.52625, decDeg: -9.30097, semiDiameterArcsec: 918.2, parallaxArcsec: 3369.9 },
    durationsSeconds: { penumbral: 20266, umbral: 11887, total: null },
    contactsUtc: { P1: "2026-08-28T01:23:55Z", U1: "2026-08-28T02:33:48Z", U4: "2026-08-28T05:51:55Z", P4: "2026-08-28T07:01:41Z" },
    plotUrl: "https://eclipse.gsfc.nasa.gov/LEplot/LEplot2001/LE2026Aug28P.pdf",
  },
  {
    id: "2028-12-31", type: "total", saros: 125, sarosMember: "49 of 72",
    greatestUtc: "2028-12-31T16:51:58Z", greatestTd: "16:53:15.1", deltaTSeconds: 77,
    penumbralMagnitude: 2.2742, umbralMagnitude: 1.2463, gamma: 0.3258,
    penumbraRadiusDeg: 1.2511, umbraRadiusDeg: 0.7089, axisDistanceDeg: 0.3153,
    sun: { raDeg: 281.47375, decDeg: -23.01678, semiDiameterArcsec: 975.9, parallaxArcsec: 8.9 },
    moon: { raDeg: 101.535, decDeg: 23.32708, semiDiameterArcsec: 949.4, parallaxArcsec: 3484.3 },
    durationsSeconds: { penumbral: 20173, umbral: 12529, total: 4280 },
    contactsUtc: { P1: "2028-12-31T14:03:49Z", U1: "2028-12-31T15:07:35Z", U2: "2028-12-31T16:16:19Z", U3: "2028-12-31T17:27:40Z", U4: "2028-12-31T18:36:24Z", P4: "2028-12-31T19:40:02Z" },
    plotUrl: "https://eclipse.gsfc.nasa.gov/LEplot/LEplot2001/LE2028Dec31T.pdf",
  },
  {
    id: "2029-06-26", type: "total", saros: 130, sarosMember: "35 of 72",
    greatestUtc: "2029-06-26T03:22:05Z", greatestTd: "03:23:22.5", deltaTSeconds: 77,
    penumbralMagnitude: 2.8266, umbralMagnitude: 1.8436, gamma: 0.0124,
    penumbraRadiusDeg: 1.2535, umbraRadiusDeg: 0.729, axisDistanceDeg: 0.0121,
    sun: { raDeg: 95.26292, decDeg: 23.34728, semiDiameterArcsec: 944.1, parallaxArcsec: 8.7 },
    moon: { raDeg: 275.26083, decDeg: -23.33525, semiDiameterArcsec: 960.4, parallaxArcsec: 3524.6 },
    durationsSeconds: { penumbral: 20108, umbral: 13172, total: 6113 },
    contactsUtc: { P1: "2029-06-26T00:34:34Z", U1: "2029-06-26T01:32:18Z", U2: "2029-06-26T02:31:08Z", U3: "2029-06-26T04:13:01Z", U4: "2029-06-26T05:11:50Z", P4: "2029-06-26T06:09:42Z" },
    plotUrl: "https://eclipse.gsfc.nasa.gov/LEplot/LEplot2001/LE2029Jun26T.pdf",
  },
  {
    id: "2029-12-20", type: "total", saros: 135, sarosMember: "24 of 71",
    greatestUtc: "2029-12-20T22:41:54Z", greatestTd: "22:43:11.8", deltaTSeconds: 78,
    penumbralMagnitude: 2.2008, umbralMagnitude: 1.1174, gamma: -0.3811,
    penumbraRadiusDeg: 1.2006, umbraRadiusDeg: 0.6586, axisDistanceDeg: 0.3498,
    sun: { raDeg: 269.28167, decDeg: -23.43339, semiDiameterArcsec: 975.5, parallaxArcsec: 8.9 },
    moon: { raDeg: 89.24583, decDeg: 23.08519, semiDiameterArcsec: 900.4, parallaxArcsec: 3304.6 },
    durationsSeconds: { penumbral: 21478, umbral: 12797, total: 3220 },
    contactsUtc: { P1: "2029-12-20T19:42:53Z", U1: "2029-12-20T20:55:17Z", U2: "2029-12-20T22:15:05Z", U3: "2029-12-20T23:08:45Z", U4: "2029-12-21T00:28:34Z", P4: "2029-12-21T01:40:51Z" },
    plotUrl: "https://eclipse.gsfc.nasa.gov/LEplot/LEplot2001/LE2029Dec20T.pdf",
  },
]);

export const eclipseById = (id: string): LunarEclipse | undefined => LUNAR_ECLIPSES.find((e) => e.id === id);
/** The instant of a contact in epoch milliseconds, or null when this eclipse has none (a partial eclipse has no U2 or U3). */
export const contactMs = (e: LunarEclipse, c: ContactName): number | null => {
  const s = e.contactsUtc[c];
  return s ? Date.parse(s) : null;
};
export const greatestMs = (e: LunarEclipse): number => Date.parse(e.greatestUtc);

/**
 * Observer presets for the "who can see it" row (ARCHITECTURE 6.8.4). Coordinates are the ones Wikipedia prints for each city (read 2026-12-17: en.wikipedia.org, the coordinates
 * of the city's article); the time zones are IANA names, for the local clock. Hervey Bay, London and Quito are the default three.
 */
export interface ObserverPreset {
  id: string;
  name: string;
  lat: number;
  lon: number;
  timezone: string;
  region: string;
}
export const OBSERVER_PRESETS: readonly ObserverPreset[] = Object.freeze([
  { id: "hervey-bay", name: "Hervey Bay", lat: -25.29, lon: 152.84, timezone: "Australia/Brisbane", region: "Queensland, Australia" },
  { id: "london", name: "London", lat: 51.50722, lon: -0.1275, timezone: "Europe/London", region: "United Kingdom" },
  { id: "quito", name: "Quito", lat: -0.22, lon: -78.5125, timezone: "America/Guayaquil", region: "Ecuador" },
  { id: "calgary", name: "Calgary", lat: 51.0475, lon: -114.0625, timezone: "America/Edmonton", region: "Alberta, Canada" },
  { id: "perth", name: "Perth", lat: -32, lon: 115.9, timezone: "Australia/Perth", region: "Western Australia" },
  { id: "tokyo", name: "Tokyo", lat: 35.68972, lon: 139.69222, timezone: "Asia/Tokyo", region: "Japan" },
]);
export const DEFAULT_OBSERVERS: readonly string[] = Object.freeze(["hervey-bay", "london", "quito"]);
