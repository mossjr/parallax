// Sources and citations for the "Methods & sources" page (round 3). One registry, so every figure on that page, in the app's defaults and in the tests points at a source
// that was opened and read, with the date. Nothing here is from memory: if a figure could not be traced to a page it is not in this file.
//   - SOURCES: what each source is, where it is, when it was read, and how (whole page, or the search excerpt of a document that would not open).
//   - CLAIMS: the specific figures and statements we use, each with the source ids, a SHORT exact quote (under 25 words) and a locator, so the page can show them next to the numbers.
//   - FLAT_HEIGHT_FIGURES: where the flat-model sources disagree, every published value, the one we chose and why.
// The flat-model figures are read from flat-figures.ts, which also sets the app's defaults, so the page cannot drift from the app (sources.test.ts checks it).
import {
  FES_DIAMETER_MILES, FES_HEIGHT_EA_MILES, FES_HEIGHT_STRAIGHT_LINE_MILES, FLAT_BODY_DIAMETER_KM, FLAT_BODY_HEIGHT_KM, ROWBOTHAM_1865_SUN_UNDER_MILES, ROWBOTHAM_1881_ALL_LUMINARIES_MILES,
  ROWBOTHAM_1881_SUN_HEIGHT_MILES,
} from "./flat-figures";
import { HORIZON_CLAIMS, HORIZON_SOURCES } from "./horizon-sources";
import { KM_PER_MILE } from "./units";

export const SOURCES_REVIEWED = "2026-12-17";
export const ERROR_CONTACT = "info@seriousgoosemedia.com";

export type SourceSide = "globe" | "flat" | "data";
export interface Source {
  id: string;
  side: SourceSide;
  title: string;
  author: string;
  /** Year (or edition) of the work itself. */
  year: string;
  url: string;
  /** The date the page was opened and read (YYYY-MM-DD). */
  retrieved: string;
  /** "page": the page itself was read. "excerpt": the document would not open for us, so only a search-index excerpt of it was read (said on the page). */
  read: "page" | "excerpt";
  /** What it is: the page can group and label by this. */
  kind: "fact-sheet" | "standard" | "book" | "web-page" | "dataset" | "map" | "patent" | "software" | "encyclopedia";
  licence?: string;
  note?: string;
}

const R = SOURCES_REVIEWED;

export const SOURCES: readonly Source[] = Object.freeze([
  /* ---- globe model ---- */
  { id: "nasa-earth", side: "globe", kind: "fact-sheet", title: "Earth Fact Sheet", author: "NASA Goddard Space Flight Center, NSSDCA (D. R. Williams)", year: "updated 15 Nov 2024", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html", retrieved: R, read: "page" },
  { id: "nasa-sun", side: "globe", kind: "fact-sheet", title: "Sun Fact Sheet", author: "NASA Goddard Space Flight Center, NSSDCA (D. R. Williams)", year: "updated 9 May 2024", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html", retrieved: R, read: "page" },
  { id: "nasa-moon", side: "globe", kind: "fact-sheet", title: "Moon Fact Sheet", author: "NASA Goddard Space Flight Center, NSSDCA (D. R. Williams)", year: "updated 11 Jan 2024", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html", retrieved: R, read: "page" },
  {
    id: "nga-wgs84", side: "globe", kind: "standard", title: "Department of Defense World Geodetic System 1984: Its Definition and Relationships with Local Geodetic Systems (NGA.STND.0036_1.0.0_WGS84)", author: "National Geospatial-Intelligence Agency",
    year: "2014-07-08", url: "https://earth-info.nga.mil/php/download.php?file=coord-wgs84", retrieved: R, read: "excerpt", note: "The document timed out when opened directly; the defining values were read from the search-index excerpt of it. NGA's WGS 84 page (https://earth-info.nga.mil/index.php?action=wgs84&dir=wgs84) lists the same two values.",
  },
  { id: "epsg-wgs84", side: "globe", kind: "dataset", title: "World Geodetic System 1984 (G1762), EPSG:1156", author: "EPSG Geodetic Parameter Dataset (epsg.io)", year: "n.d.", url: "https://epsg.io/1156-datum", retrieved: R, read: "page", note: "Lists the WGS 84 ellipsoid (semi-major axis 6378137 m, inverse flattening 298.257223563) and names NGA STND 0036 as its source. Reachable when NGA's own site is not." },
  { id: "meeus", side: "globe", kind: "book", title: "Astronomical Algorithms, 2nd edition", author: "Jean Meeus", year: "1998 (Willmann-Bell, ISBN 0-943396-61-1)", url: "https://openlibrary.org/books/OL24327734M/Astronomical_Algorithms", retrieved: R, read: "page", note: "A printed book; the link is its catalogue record (ISBN and publisher checked there). Chapter numbers are cited in the code (21, 25, 47, 12)." },
  { id: "jpl-horizons", side: "globe", kind: "software", title: "Horizons API (JPL Solar System Dynamics)", author: "NASA Jet Propulsion Laboratory", year: "version 1.3, June 2025", url: "https://ssd-api.jpl.nasa.gov/doc/horizons.html", retrieved: R, read: "page", note: "Our Moon check data (117 observer rows and 13 geocentric rows, ephemeris DE441) was fetched from this API on 2026-12-17." },
  {
    id: "noaa-solar", side: "globe", kind: "web-page", title: "Solar Calculator: Solar Calculation Details", author: "NOAA Global Monitoring Laboratory", year: "n.d.", url: "https://gml.noaa.gov/grad/solcalc/calcdetails.html", retrieved: R, read: "page",
    note: "Its sunrise and sunset convention (0.833 degrees) is the one we use; its calculator is itself based on Meeus. We cite it for the convention. Our sunrise and sunset were checked against timeanddate.com, not against this calculator.",
  },
  { id: "noaa-solar-eqns", side: "globe", kind: "web-page", title: "General Solar Position Calculations", author: "NOAA Global Monitoring Laboratory", year: "n.d.", url: "https://gml.noaa.gov/grad/solcalc/solareqns.PDF", retrieved: R, read: "excerpt", note: "The PDF was read as a search-index excerpt: for sunrise and sunset the zenith is 90.833 degrees, 'the approximate correction for atmospheric refraction at sunrise and sunset, and the size of the solar disk'." },
  { id: "timeanddate", side: "globe", kind: "web-page", title: "Sunrise and sunset times in Hervey Bay", author: "timeanddate.com", year: "2026", url: "https://www.timeanddate.com/sun/australia/hervey-bay", retrieved: R, read: "page", note: "Our sunrise and sunset test compares 13 published times, December and June 2026." },
  { id: "pyephem", side: "globe", kind: "software", title: "PyEphem home page", author: "Brandon Rhodes", year: "n.d.", url: "https://rhodesmill.org/pyephem/", retrieved: R, read: "page", note: "An independent ephemeris we compared the Sun and star positions with (agreement about 0.01 degrees)." },
  {
    id: "yale-bsc", side: "globe", kind: "dataset", title: "The Bright Star Catalogue, 5th Revised Ed. (catalogue V/50)", author: "D. Hoffleit and W. H. Warren Jr", year: "1991",
    url: "https://vizier.idia.ac.za/vizier/cat.html?id=V%2f50", retrieved: R, read: "page", licence: "Freely distributed by the Astronomical Data Center and CDS; no explicit licence statement found, so none is claimed.",
    note: "Read on the VizieR mirror at idia.ac.za; the CDS original (cdsarc.cds.unistra.fr, V/50) was unreachable on the day. We built the star file from the Harvard-Smithsonian TDC copy of the same 9,110-record file. The printed book is Hoffleit and Jaschek, 1991 (ADS 1991bsc..book.....H, https://scixplorer.org/abs/1991bsc..book.....H/abstract).",
  },
  { id: "wiki-sidereal", side: "globe", kind: "encyclopedia", title: "Sidereal time", author: "Wikipedia", year: "n.d.", url: "https://en.wikipedia.org/wiki/Sidereal_time", retrieved: R, read: "page" },
  { id: "wiki-visual-field", side: "data", kind: "encyclopedia", title: "Visual field", author: "Wikipedia", year: "n.d.", url: "https://en.wikipedia.org/wiki/Visual_field", retrieved: R, read: "page", note: "Human field of view, for the lens slider's note." },
  { id: "wiki-normal-lens", side: "data", kind: "encyclopedia", title: "Normal lens", author: "Wikipedia", year: "n.d.", url: "https://en.wikipedia.org/wiki/Normal_lens", retrieved: R, read: "page", note: "50 mm as the photographic 'normal' lens is a convention, not a measured property of the eye." },
  { id: "wiki-aep", side: "data", kind: "encyclopedia", title: "Azimuthal equidistant projection", author: "Wikipedia", year: "n.d.", url: "https://en.wikipedia.org/wiki/Azimuthal_equidistant_projection", retrieved: R, read: "page", note: "The map maths both the flat disc and the Flight paths demo use." },
  /* ---- flat model ---- */
  { id: "tfes-sun", side: "flat", kind: "web-page", title: "Sun", author: "The Flat Earth Wiki (Flat Earth Society)", year: "page revision 18670", url: "https://wiki.tfes.org/Sun", retrieved: R, read: "page" },
  { id: "tfes-moon", side: "flat", kind: "web-page", title: "Moon", author: "The Flat Earth Wiki (Flat Earth Society)", year: "page revision 18695", url: "https://wiki.tfes.org/Moon", retrieved: R, read: "page" },
  { id: "tfes-distance", side: "flat", kind: "web-page", title: "Distance to the Sun", author: "The Flat Earth Wiki (Flat Earth Society)", year: "page revision 19521", url: "https://wiki.tfes.org/Distance_to_the_Sun", retrieved: R, read: "page" },
  {
    id: "rowbotham-1881", side: "flat", kind: "book", title: "Zetetic Astronomy: Earth Not a Globe, third edition", author: "Samuel Birley Rowbotham (\"Parallax\")", year: "1881", url: "https://sacred-texts.com/book/zetetic-astronomy-earth-not-a-globe",
    retrieved: R, read: "page", licence: "Public domain (published 1881)", note: "Read chapter by chapter on sacred-texts.com (chapters V, VI, IX and X). Page numbers are those printed in the book. The site's own blurb is not a source.",
  },
  { id: "rowbotham-1865", side: "flat", kind: "book", title: "Zetetic Astronomy: Earth Not a Globe, second edition", author: "Samuel Birley Rowbotham (\"Parallax\")", year: "1865", url: "https://www.gutenberg.org/files/69892/69892-h/69892-h.htm", retrieved: R, read: "page", licence: "Public domain (Project Gutenberg eBook 69892)" },
  { id: "gleason-map", side: "flat", kind: "map", title: "Gleason's new standard map of the world on the projection of J. S. Christopher ... \"as it is\"", author: "Alexander Gleason (Buffalo Electrotype and Engraving Co.)", year: "1892", url: "https://dp.la/item/f5d389da71b16d6bea6b21063ecb997b", retrieved: R, read: "page", licence: "Boston Public Library record: no known copyright restrictions", note: "The map's date is 1892 (this record). The patent on its time-chart device was granted on 23 May 1893." },
  { id: "gleason-patent", side: "flat", kind: "patent", title: "Time-Chart (US patent 497,917)", author: "Alexander Gleason", year: "filed 15 Aug 1892, granted 23 May 1893", url: "https://patents.google.com/patent/US497917A/en", retrieved: R, read: "page" },
  /* ---- data and method used by more than one demo ---- */
  { id: "nist-sp811", side: "data", kind: "standard", title: "NIST Guide to the SI, Appendix B.8: Factors for units listed alphabetically", author: "National Institute of Standards and Technology", year: "SP 811", url: "https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b8", retrieved: R, read: "page" },
  { id: "ourairports", side: "data", kind: "dataset", title: "OurAirports open data", author: "David Megginson", year: "n.d.", url: "https://ourairports.com/data/", retrieved: R, read: "page", licence: "Public Domain, with no guarantee of accuracy (as the site states)" },
  { id: "airportia", side: "data", kind: "web-page", title: "Airportia flight pages (scheduled and typical duration)", author: "Airportia", year: "2026", url: "https://www.airportia.com/flights/", retrieved: R, read: "page", note: "A third-party aggregator whose figures change day to day; each route record in routes.json links the exact flight page and the date." },
  { id: "airmiles", side: "data", kind: "web-page", title: "Air Miles Calculator: distance between airports", author: "airmilescalculator.com", year: "2026", url: "https://www.airmilescalculator.com/distance/syd-to-scl/", retrieved: R, read: "page", note: "Nine published distances and airport coordinates used to check our distance maths." },
  ...HORIZON_SOURCES,
]);

/* ------------------------------------------------------------------ claims */

export type Demo = "trails" | "sunset" | "moon" | "flights" | "horizon" | "all";
export interface Claim {
  id: string;
  side: SourceSide;
  demos: Demo[];
  /** What is being claimed, in neutral words. */
  text: string;
  value?: number;
  unit?: string;
  sourceIds: string[];
  /** A short exact quote (under 25 words) from the first source. */
  quote?: string;
  /** Chapter, page or section. */
  locator?: string;
  /** False when the page is built by JavaScript, so a script cannot read the quote (check-sources reports it as unchecked; the quote was read in a browser-based reader). */
  scriptCheck?: boolean;
  /** A more exact URL than the source's, for example the chapter. */
  url?: string;
}

const RB = "https://sacred-texts.com/book/zetetic-astronomy-earth-not-a-globe";

export const CLAIMS: readonly Claim[] = Object.freeze([
  /* ---- globe ---- */
  { id: "globe.earth.a", side: "globe", demos: ["all"], text: "The Earth's equatorial radius is 6,378.137 km (WGS 84 semi-major axis 6,378,137.0 m).", value: 6378.137, unit: "km", sourceIds: ["nasa-earth", "nga-wgs84", "epsg-wgs84"], quote: "Equatorial radius (km) 6378.137", locator: "NGA.STND.0036, table of defining parameters; NASA Earth Fact Sheet, bulk parameters" },
  { id: "globe.earth.invf", side: "globe", demos: ["all"], text: "WGS 84 flattening: 1/f = 298.257223563.", value: 298.257223563, sourceIds: ["nga-wgs84", "epsg-wgs84"], locator: "NGA.STND.0036, table of defining parameters; EPSG dataset 1156 (ellipsoid WGS 84)" },
  { id: "globe.earth.mean", side: "globe", demos: ["all"], text: "We use the mean radius (2a + b)/3 = 6,371.0088 km, from the WGS 84 axes (a 6,378.137 km, b 6,356.7523 km). NASA's volumetric mean radius is 6,371.000 km.", value: 6371.0088, unit: "km", sourceIds: ["nasa-earth", "nga-wgs84", "epsg-wgs84"], quote: "Volumetric mean radius (km) 6371.000", locator: "NASA Earth Fact Sheet, bulk parameters" },
  { id: "globe.earth.polar", side: "globe", demos: ["all"], text: "The Earth's polar radius is 6,356.752 km.", value: 6356.752, unit: "km", sourceIds: ["nasa-earth"], quote: "Polar radius (km) 6356.752", locator: "NASA Earth Fact Sheet, bulk parameters" },
  { id: "globe.sun.distance", side: "globe", demos: ["sunset", "trails"], text: "The Sun's mean distance from the Earth is 149.6 million km (minimum 147.1, maximum 152.1).", value: 149_600_000, unit: "km", sourceIds: ["nasa-sun"], quote: "Mean (106 km) 149.6", locator: "NASA Sun Fact Sheet, observational parameters" },
  { id: "globe.sun.radius", side: "globe", demos: ["sunset"], text: "The Sun's volumetric mean radius is 695,700 km.", value: 695_700, unit: "km", sourceIds: ["nasa-sun"], quote: "Volumetric mean radius (km) 695,700.", locator: "NASA Sun Fact Sheet, bulk parameters" },
  { id: "globe.sun.angular", side: "globe", demos: ["sunset"], text: "The Sun's apparent diameter is 1,919 arc-seconds (0.533 degrees) at 1 AU, from 1,887 to 1,952 arc-seconds over the year.", value: 1919, unit: "arcsec", sourceIds: ["nasa-sun"], quote: "At 1 A.U.(seconds of arc) 1919.", locator: "NASA Sun Fact Sheet, observational parameters" },
  { id: "globe.moon.distance", side: "globe", demos: ["moon"], text: "The Moon's mean distance (semimajor axis) is 384,400 km; it ranges 'roughly' from 357,000 to 407,000 km.", value: 384_400, unit: "km", sourceIds: ["nasa-moon"], quote: "roughly ranges from 357,000 km to 407,000 km", locator: "NASA Moon Fact Sheet, orbital parameters and notes" },
  { id: "globe.moon.radius", side: "globe", demos: ["moon"], text: "The Moon's volumetric mean radius is 1,737.4 km (diameter 3,474.8 km, about 0.2727 of the Earth's).", value: 1737.4, unit: "km", sourceIds: ["nasa-moon"], quote: "Volumetric mean radius (km) 1737.4", locator: "NASA Moon Fact Sheet, bulk parameters" },
  { id: "globe.sidereal", side: "globe", demos: ["trails"], text: "One sidereal day is 86,164.0905 s (23 h 56 min 4.0905 s); the stars turn 15.041 degrees per hour.", value: 86164.0905, unit: "s", sourceIds: ["wiki-sidereal"], locator: "Wikipedia, Sidereal time" },
  { id: "globe.sunpos", side: "globe", demos: ["sunset", "trails"], text: "The Sun's position uses Meeus's low-precision series (chapter 25), precession is the IAU 1976 angles (21.2) and Greenwich sidereal time the IAU 1982 polynomial (12.4). It agrees with PyEphem to about 0.01 degrees.", sourceIds: ["meeus", "pyephem"], locator: "Astronomical Algorithms, 2nd ed., chapters 12, 21, 25" },
  { id: "globe.moonpos", side: "globe", demos: ["moon"], text: "The Moon's position uses Meeus chapter 47 (Tables 47.A and 47.B). It matches JPL Horizons (DE441) within 0.003 degrees in altitude, 0.017 in azimuth and 0.011% in distance over 117 test rows.", sourceIds: ["meeus", "jpl-horizons"], locator: "Astronomical Algorithms, 2nd ed., chapter 47; test file moon-horizons.json" },
  { id: "globe.sunrise", side: "globe", demos: ["sunset"], text: "Sunrise and sunset are taken at the Sun's centre 0.833 degrees below the horizon (standard refraction plus the Sun's radius), as NOAA's calculator does.", value: 0.833, unit: "deg", sourceIds: ["noaa-solar", "noaa-solar-eqns"], quote: "we assume 0.833° of atmospheric refraction", locator: "NOAA GML Solar Calculation Details, Atmospheric Refraction Effects" },
  { id: "globe.sunrise.check", side: "globe", demos: ["sunset"], text: "Our sunrise and sunset times agree with timeanddate.com's published times within 2 minutes on 13 dates in December and June 2026.", sourceIds: ["timeanddate"], locator: "Hervey Bay, December 2026 table" },
  { id: "globe.stars", side: "globe", demos: ["trails"], text: "Star positions and brightness come from the Yale Bright Star Catalogue (9,110 stars to magnitude 6.5), J2000.", value: 9110, sourceIds: ["yale-bsc"], quote: "stars brighter than magnitude 6.5", locator: "VizieR V/50 description", scriptCheck: false },
  { id: "globe.map", side: "data", demos: ["flights"], text: "On an azimuthal equidistant map, distance from the centre is the great-circle distance from the centre point: rho = R (pi/2 - latitude) from the North Pole.", sourceIds: ["wiki-aep"], quote: "all points on the map are at proportionally correct distances from the center point", locator: "Wikipedia, Azimuthal equidistant projection, opening paragraph; Mathematical definition gives rho = R(pi/2 - phi) from the North Pole" },
  { id: "data.mile", side: "data", demos: ["flights", "all"], text: "One mile is exactly 1.609344 km.", value: KM_PER_MILE, unit: "km", sourceIds: ["nist-sp811"], quote: "mile (mi) kilometer (km) 1.609 344 E+00", locator: "NIST SP 811 Appendix B.8 (printed in boldface: exact)" },
  { id: "data.eye", side: "data", demos: ["all"], text: "A 50 mm lens on a 36 mm-wide sensor is the photographic 'normal' lens (39.6 degrees horizontal) by convention; it is not a measured property of the eye.", sourceIds: ["wiki-normal-lens", "wiki-visual-field"], locator: "Wikipedia, Normal lens; Visual field" },
  /* ---- flat model ---- */
  { id: "flat.sun.diameter", side: "flat", demos: ["sunset", "trails"], text: "The Flat Earth Wiki gives the Sun a diameter of 32 miles (51.5 km).", value: FES_DIAMETER_MILES, unit: "mi", sourceIds: ["tfes-sun"], quote: "It has a diameter of 32 miles", locator: "wiki.tfes.org/Sun, opening sentence" },
  { id: "flat.moon.diameter", side: "flat", demos: ["moon"], text: "The Flat Earth Wiki gives the Moon a diameter of 32 miles (51.5 km).", value: FES_DIAMETER_MILES, unit: "mi", sourceIds: ["tfes-moon"], quote: "It has a diameter of 32 miles", locator: "wiki.tfes.org/Moon, opening sentence" },
  { id: "flat.sun.height.text", side: "flat", demos: ["sunset"], text: "The wiki's Sun page gives the height as 'several thousand miles' with no number.", sourceIds: ["tfes-sun"], quote: "several thousand miles above the surface of the Earth", locator: "wiki.tfes.org/Sun, opening sentence" },
  { id: "flat.moon.height.text", side: "flat", demos: ["moon"], text: "The wiki's Moon page gives the height as 'several thousand miles' with no number.", sourceIds: ["tfes-moon"], quote: "several thousand miles above the surface of the earth", locator: "wiki.tfes.org/Moon, opening sentence" },
  { id: "flat.height.straight", side: "flat", demos: ["sunset", "moon"], text: "The wiki's Distance page: under a straight-line model the Sun is about 3,000 miles up (4,828 km). This is the height we use for the Sun and the Moon.", value: FES_HEIGHT_STRAIGHT_LINE_MILES, unit: "mi", sourceIds: ["tfes-distance"], quote: "Under a straight-line model, the Sun can be estimated to be about 3000 miles above the surface of the Earth", locator: "wiki.tfes.org/Distance_to_the_Sun, opening paragraph" },
  { id: "flat.height.ea", side: "flat", demos: ["sunset", "moon"], text: "The same page: under the Electromagnetic Acceleration model the Sun and celestial bodies are about 6,000 miles up (9,656 km).", value: FES_HEIGHT_EA_MILES, unit: "mi", sourceIds: ["tfes-distance"], quote: "the Sun and celestial bodies can be estimated to be about 6000 miles above the surface of the Earth", locator: "wiki.tfes.org/Distance_to_the_Sun, opening paragraph" },
  { id: "flat.height.rowbotham1881", side: "flat", demos: ["sunset", "moon"], text: "Rowbotham (1881), from a worked example, puts the Sun at 700 statute miles (1,127 km) and says refraction would make it less.", value: ROWBOTHAM_1881_SUN_HEIGHT_MILES, unit: "mi", sourceIds: ["rowbotham-1881"], quote: "the distance of the sun over that part of the earth to which it is vertical is only 700 statute miles", locator: "Chapter V, p. 104", url: `${RB}/chapter-v-the-true-distance-of-the-sun` },
  { id: "flat.height.rowbotham1881.all", side: "flat", demos: ["moon", "trails"], text: "Rowbotham (1881): the Moon is nearer than the Sun, and every visible luminary is within 1,000 statute miles (1,609 km).", value: ROWBOTHAM_1881_ALL_LUMINARIES_MILES, unit: "mi", sourceIds: ["rowbotham-1881"], quote: "all the visible luminaries in the firmament are contained within a vertical distance of 1000 statute miles", locator: "Chapter V, p. 104", url: `${RB}/chapter-v-the-true-distance-of-the-sun` },
  { id: "flat.height.rowbotham1865", side: "flat", demos: ["sunset", "moon"], text: "Rowbotham (1865), from two worked examples, puts the Sun at under 4,000 miles (6,437 km).", value: ROWBOTHAM_1865_SUN_UNDER_MILES, unit: "mi", sourceIds: ["rowbotham-1865"], quote: "the actual distance of the Sun from the Earth is less than 4,000 miles", locator: "Section 3, 'The true distance of the Sun and Stars'" },
  { id: "flat.sun.path", side: "flat", demos: ["sunset", "trails"], text: "Rowbotham: the Sun moves in a circle concentric with the northern centre of the flat Earth.", sourceIds: ["rowbotham-1881"], quote: "the sun's path is concentric with the centre of the earth's surface", locator: "Chapter VI, p. 105", url: `${RB}/chapter-vi-the-sun-s-motion-concentric-with-the-polar-centre` },
  { id: "flat.sunset.perspective", side: "flat", demos: ["sunset"], text: "Rowbotham: sunrise and sunset are an effect of perspective, the Sun staying at a constant height above the plane.", sourceIds: ["rowbotham-1881"], quote: "a simple and everywhere visible law of perspective", locator: "Chapter IX, p. 124", url: `${RB}/chapter-ix-cause-of-sunrise-and-sunset` },
  { id: "flat.sunsize.rowbotham", side: "flat", demos: ["sunset"], text: "Rowbotham: the Sun looks larger at sunrise and sunset because its light shines through a greater length of denser air.", sourceIds: ["rowbotham-1881"], quote: "the light must be dilated or magnified", locator: "Chapter X, p. 128", url: `${RB}/chapter-x-cause-of-sun-appearing-larger-when-rising-and-setting-than-at-noonday` },
  { id: "flat.map", side: "flat", demos: ["all"], text: "Gleason's 1892 map is a flat circular map of the world with the North Pole at the centre and the latitude circles running outward to 90 degrees south, as the patent describes.", sourceIds: ["gleason-patent", "gleason-map"], quote: "circular lines from the center or north pole to ninety degrees south representing the latitudes of the earth", locator: "US patent 497,917, description" },
  ...HORIZON_CLAIMS,
]);

/* ------------------------------------------------------------------ where the flat sources disagree */

export interface FlatHeightFigure {
  claimId: string;
  miles: number;
  km: number;
  /** Who says it. */
  who: string;
  chosen: boolean;
}

/** Every published height for the Sun and Moon, in miles and km, smallest first, with the one we chose. */
export const FLAT_HEIGHT_FIGURES: readonly FlatHeightFigure[] = Object.freeze(
  [
    { claimId: "flat.height.rowbotham1881", miles: ROWBOTHAM_1881_SUN_HEIGHT_MILES, who: "Rowbotham, 1881 (the Sun; the Moon nearer)" },
    { claimId: "flat.height.straight", miles: FES_HEIGHT_STRAIGHT_LINE_MILES, who: "Flat Earth Wiki, straight-line model" },
    { claimId: "flat.height.rowbotham1865", miles: ROWBOTHAM_1865_SUN_UNDER_MILES, who: "Rowbotham, 1865 (an upper bound: 'less than')" },
    { claimId: "flat.height.ea", miles: FES_HEIGHT_EA_MILES, who: "Flat Earth Wiki, Electromagnetic Acceleration model" },
  ].map((f) => ({ ...f, km: f.miles * KM_PER_MILE, chosen: f.claimId === "flat.height.straight" })),
);

export const FLAT_HEIGHT_CHOICE =
  "Published flat-model heights for the Sun and Moon run from 700 to 6,000 miles. We use 3,000 miles (4,828 km), the Flat Earth Wiki's straight-line figure, because this model draws straight sight lines and because it is the figure the wiki gives for the Sun and the other bodies together. The wiki's Sun and Moon pages say only 'several thousand miles'. You can set any height from 1,000 to 10,000 km.";

/** The defaults the app starts with, as the page should print them. */
export const DEFAULT_FLAT_FIGURES = Object.freeze({
  diameterMiles: FES_DIAMETER_MILES,
  heightMiles: FES_HEIGHT_STRAIGHT_LINE_MILES,
  diameterKm: FLAT_BODY_DIAMETER_KM,
  heightKm: FLAT_BODY_HEIGHT_KM,
});

/* ------------------------------------------------------------------ helpers for the page */

export const sourceById = (id: string): Source | undefined => SOURCES.find((s) => s.id === id);
export const claimsForDemo = (demo: Demo, side?: SourceSide): Claim[] => CLAIMS.filter((c) => (c.demos.includes(demo) || c.demos.includes("all")) && (side === undefined || c.side === side));
export const sourcesBySide = (side: SourceSide): Source[] => SOURCES.filter((s) => s.side === side);
