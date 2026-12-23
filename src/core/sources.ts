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
import { SCALE_CLAIMS, SCALE_SOURCES } from "./scale-sources";
import { FLYOFF_CLAIMS, FLYOFF_SOURCES, foEntryId } from "./flyoff-sources";
import { CYCLONE_CLAIMS, CYCLONE_SOURCES, cycEntryId } from "./cyclone-sources";
import { ANALEMMA_CLAIMS, ANALEMMA_SOURCES, anEntryId } from "./analemma-sources";
import { RELATIVE_CLAIMS, RELATIVE_SOURCES, relEntryId } from "./relative-sources";
import { FLAT_MODEL_CLAIMS, FLAT_MODEL_SOURCES } from "./flat-model-sources";
import { KM_PER_MILE } from "./units";

export const SOURCES_REVIEWED = "2026-12-23";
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

const R = "2026-12-21"; // the date the main register's pages were read; SOURCES_REVIEWED is the page's "last reviewed" date, moved on when the whole register is checked again (scripts/check-sources.ts)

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
  { id: "tfes-ea", side: "flat", kind: "web-page", title: "Electromagnetic Acceleration", author: "The Flat Earth Wiki (Flat Earth Society)", year: "page revision 19281", url: "https://wiki.tfes.org/Electromagnetic_Acceleration", retrieved: R, read: "page" },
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
  { id: "flightradar24", side: "data", kind: "web-page", title: "Flightradar24 flight pages (aircraft type code per scheduled flight)", author: "Flightradar24", year: "2026", url: "https://www.flightradar24.com/data/flights/", retrieved: R, read: "page", note: "Used only for the aircraft type of QF27 (B789) and JL15 (A35K), where Airportia's page left the aircraft blank; each route record in routes.json links the exact flight page and the date." },
  { id: "airportia", side: "data", kind: "web-page", title: "Airportia flight pages (scheduled and typical duration)", author: "Airportia", year: "2026", url: "https://www.airportia.com/flights/", retrieved: R, read: "page", note: "A third-party aggregator whose figures change day to day; each route record in routes.json links the exact flight page and the date." },
  { id: "airmiles", side: "data", kind: "web-page", title: "Air Miles Calculator: distance between airports", author: "airmilescalculator.com", year: "2026", url: "https://www.airmilescalculator.com/distance/syd-to-scl/", retrieved: R, read: "page", note: "Nine published distances and airport coordinates used to check our distance maths." },
  ...HORIZON_SOURCES,
  ...SCALE_SOURCES,
  ...FLYOFF_SOURCES,
  ...ANALEMMA_SOURCES,
  ...RELATIVE_SOURCES,
  ...FLAT_MODEL_SOURCES,
  ...CYCLONE_SOURCES,
]);

/* ------------------------------------------------------------------ claims */

export type Demo = "trails" | "sunset" | "moon" | "flights" | "horizon" | "scale" | "cyclones" | "relative" | "flyoff" | "all";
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
  { id: "flat.moon.nearside", side: "flat", demos: ["moon"], text: "The wiki says that, because light bends upwards, observers everywhere see the nearside of the Moon, the face that points straight down. It gives no rule for turning the Moon toward one place.", sourceIds: ["tfes-ea"], quote: "we see the face of the moon that is facing straight down", locator: "wiki.tfes.org/Electromagnetic_Acceleration, 'Nearside Always Seen'" },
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
  ...SCALE_CLAIMS,
  ...FLYOFF_CLAIMS,
  ...ANALEMMA_CLAIMS,
  ...RELATIVE_CLAIMS,
  ...FLAT_MODEL_CLAIMS,
  ...CYCLONE_CLAIMS,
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

/* ------------------------------------------------------------------ the register the Methods & sources page reads (round 3, Vikram's contract) */
// One SourceEntry per id used in a MethodsBlock (src/demos/<id>/methods.ts). Most are views of the SOURCES above (same URL and read date, so nothing is typed twice); the
// rest are new pages read on the date shown. Every quote is under 25 words and is checked against its live page by scripts/check-sources.ts, except the ids in
// SOURCE_ENTRY_NOT_SCRIPTABLE (a PDF, a page that refuses scripts, or text inside a script), which were read by hand.
import type { SourceEntry, SourceId } from "../contracts/app";

const needSource = (id: string): Source => {
  const s = SOURCES.find((x) => x.id === id);
  if (!s) throw new Error(`sources.ts: no source ${id}`);
  return s;
};
const claimQuote = (claimId: string): string => {
  const q = CLAIMS.find((c) => c.id === claimId)?.quote;
  if (!q) throw new Error(`sources.ts: claim ${claimId} has no quote`);
  return q;
};
type EntrySide = SourceEntry["side"];
/** An entry that points at a source already in SOURCES. */
function view(id: SourceId, sourceId: string, side: EntrySide, usedFor: string, more: { locator?: string; quote?: string; publisher?: string } = {}): SourceEntry {
  const s = needSource(sourceId);
  return { id, side, title: s.title, author: s.author, year: s.year, url: s.url, retrieved: s.retrieved, licence: s.licence, usedFor, ...more };
}

const entries: SourceEntry[] = [
  /* ---- globe ---- */
  view("meeus-aa", "meeus", "globe", "Sidereal time (chapter 12), precession (21), the Sun (25), rising and setting (15), the equation of time (28), the Moon's position (47), the Moon's axis and position angle (53), atmospheric refraction (16, the formula in astro.refractionDeg) and eclipses (54).", { locator: "chapters 12, 15, 16, 21, 25, 28, 47, 53 and 54", publisher: "Willmann-Bell" }),
  view("bsc5", "yale-bsc", "globe", "The star catalogue: the Bright Star Catalogue lists 9,110 stars; the app uses the 5,080 to visual magnitude 6.0. We used the Harvard-Smithsonian TDC copy of the same file because the CDS original was unreachable on the day. Freely distributed; credit Hoffleit and Warren (1991).", { locator: "catalogue V/50", quote: claimQuote("globe.stars") }),
  { id: "globe-sidereal-day", side: "globe", title: "Glossary (Astronomical Applications Department)", publisher: "U.S. Naval Observatory", author: "U.S. Naval Observatory", year: "n.d.", url: "https://aa.usno.navy.mil/faq/asa_glossary", retrieved: R, locator: "entry \"sidereal day\"", quote: "The mean sidereal day is approximately 23 hours, 56 minutes, 4 seconds.", licence: "U.S. government work", usedFor: "The Earth turns once relative to the stars in a sidereal day, about 23 h 56 min; our exact value is 86,164.0905 s." },
  { id: "globe-stars-distant", side: "globe", title: "Rare Stellar Alignment Offers Opportunity to Hunt for Planets", publisher: "NASA Science", author: "NASA (Hubble Space Telescope)", year: "n.d.", url: "https://science.nasa.gov/missions/hubble/rare-stellar-alignment-offers-opportunity-to-hunt-for-planets/", retrieved: R, locator: "first paragraph", quote: "At a distance of 4.2 light-years from Earth, Proxima Centauri", usedFor: "The nearest star is about 4.2 light-years away, so stellar directions are effectively fixed for an observer anywhere on Earth." },
  { id: "globe-pole-altitude", side: "globe", title: "Astronomy 2e, section 2.1: The Sky Above", publisher: "OpenStax, Rice University", author: "Andrew Fraknoi, David Morrison and Sidney Wolff", year: "2022", url: "https://openstax.org/books/astronomy-2e/pages/2-1-the-sky-above", retrieved: R, locator: "Celestial Poles and Celestial Equator", licence: "CC BY 4.0 (OpenStax)", quote: "It appears above the northern horizon at an angular height, or altitude, equal to the observer’s latitude.", usedFor: "The altitude of the north celestial pole above the horizon equals the observer's latitude. This replaces the Michigan State University course notes we first cited, which have since been taken down." },
  view("noaa-solar-calc", "noaa-solar", "globe", "The sunrise and sunset method: the Sun's centre 0.833 degrees below the horizon (the Sun's radius plus standard refraction).", { locator: "Atmospheric Refraction Effects", quote: claimQuote("globe.sunrise") }),
  view("nasa-sun-fact", "nasa-sun", "globe", "The Sun's apparent diameter, 1,919 arcseconds (0.533 degrees) at 1 AU.", { locator: "observational parameters", quote: claimQuote("globe.sun.angular") }),
  view("nasa-moon-fact", "nasa-moon", "globe", "The Moon's radius (1,737.4 km), its distance range and its apparent size.", { locator: "bulk and orbital parameters", quote: claimQuote("globe.moon.radius") }),
  { id: "iau-wgccre", side: "globe", title: "IAU Working Group on Cartographic Coordinates and Rotational Elements (WGCCRE): reports", publisher: "U.S. Geological Survey, Astrogeology Science Center", author: "B. A. Archinal and the IAU WGCCRE (report: Celest. Mech. Dyn. Astron. 130, 22, 2018)", year: "2018 (2015 report)", url: "https://www.usgs.gov/centers/astrogeology-science-center/science/iau-wgccre", retrieved: R, locator: "Report 13, the 2015 report", quote: "Report of the IAU Working Group on Cartographic Coordinates and Rotational Elements: 2015", usedFor: "The standard definition of the Moon's pole and prime meridian. The 1.5424 degree tilt of its equator to the ecliptic is Meeus, chapter 53 (I = 1 deg 32 min 32.7 s); the Wikipedia 'Moon' infobox gives the same figure." },
  { id: "nasa-svs-4720", side: "globe", title: "CGI Moon Kit (visualization 4720)", publisher: "NASA Scientific Visualization Studio", author: "Ernie Wright (visualizer), Noah Petro (scientist)", year: "2019, updated 2026", url: "https://science.nasa.gov/svs/cgi-moon-kit/", retrieved: R, locator: "Datasets; Credits", licence: "NASA content; the SVS help page says its content is in the public domain unless otherwise noted (https://science.nasa.gov/svs/). We credit: NASA's Scientific Visualization Studio.", usedFor: "The Moon texture, built from Lunar Reconnaissance Orbiter data." },
  view("jpl-horizons", "jpl-horizons", "tool", "Design-time check of our Moon positions against 130 rows of JPL's ephemeris (DE441). Not used by the app at run time."),
  { id: "iugg-mean-radius", side: "globe", title: "Geodetic Reference System 1980 (derived quantities)", publisher: "Wikipedia, citing H. Moritz, Bulletin G\u00e9od\u00e9sique 54 (1980), 395-405", author: "Wikipedia contributors", year: "n.d.", url: "https://en.wikipedia.org/wiki/Geodetic_Reference_System_1980", retrieved: R, locator: "Derived quantities: R1 = (2a + b)/3", quote: "6 371 008.7714 m", licence: "CC BY-SA 4.0", usedFor: "The IUGG mean radius R1 = 6,371.0088 km, the Earth's radius in the app. NASA's volumetric mean, 6,371.000 km, differs by 9 m." },
  view("wgs84", "epsg-wgs84", "globe", "The WGS 84 ellipsoid, for the note that distances on it differ from spherical ones by up to about 0.3%. (NGA's own standard, NGA.STND.0036, would not open for us; EPSG lists the same defining values and names it.)", { locator: "ellipsoid parameters" }),
  view("ourairports", "ourairports", "tool", "The airport list for Flight paths (names, codes, coordinates).", { locator: "airports.csv" }),
  view("airportia", "airportia", "observation", "Scheduled and typical flight times for each route, with the page and the date each was read.", { locator: "each route record names its flight page" }),
  view("flightradar24", "flightradar24", "observation", "The aircraft type of QF27 (B789) and JL15 (A35K), where Airportia left the aircraft blank.", { locator: "each route record names its flight page" }),
  view("airmilescalculator", "airmiles", "tool", "An independent published check of our great-circle and ellipsoidal distances (nine airport pairs).", { locator: "distance pages" }),
  { id: "cruise-references", side: "observation", title: "A350 Family Facts and Figures (and four other manufacturer and standards pages listed in CRUISE_REFERENCES)", publisher: "Airbus", author: "Airbus", year: "January 2026", url: "https://mediaassets.airbus.com/pm_38_779_779058-n6v35af71o.pdf", retrieved: R, locator: "cruise Mach 0.85 (A350-900 and A350-1000)", usedFor: "The default cruise speed: Mach 0.85 at the speed of sound at 11 km (295.07 m/s) is 903 km/h, rounded to 900. Also read: Boeing's 787 page (Mach 0.85), Boeing's 737 brochure (Mach 0.79), De Havilland's Dash 8-400 sheet (667 km/h) and the ISA table (Springer); each is listed in the project's source code.ts." },
  { id: "cruise-787", side: "observation", title: "Select Products in Boeing History (787 table) and 787 Airplane Characteristics for Airport Planning", publisher: "Boeing", author: "Boeing", year: "n.d.", url: "https://www.boeing.com/content/dam/boeing/v2/company/history/pdf/Boeing_Products.pdf", retrieved: R, locator: "787 table (model 787-8): Cruising speed Mach 0.85; and the 787-10 payload/range chart 'MACH 0.85 CRUISE' in the airport-planning document", licence: "Manufacturer or reference page, read on the page, not copied", usedFor: "The Boeing 787-9's typical cruise Mach 0.85, taken from the 787-8 and 787-10 figures either side of it (no 787-9 page we could read states it on its own)." },
  { id: "cruise-a380", side: "observation", title: "Airbus A380 Facts and Figures, December 2021", publisher: "Airbus", author: "Airbus", year: "2021", url: "https://www.airbus.com/sites/default/files/2021-12/EN-Airbus-A380-Facts-and-Figures-December-2021_0.pdf", retrieved: R, locator: "Technical data", licence: "Manufacturer or reference page, read on the page, not copied", quote: "It offers a cruise Mach number of M 0.85", usedFor: "The A380-800's typical cruise Mach number, 0.85." },
  { id: "cruise-b777", side: "observation", title: "Boeing: 777 Design Highlights", publisher: "Boeing", author: "Boeing", year: "n.d.", url: "https://www.boeing.com/commercial/777/design-highlights", retrieved: R, locator: "Technology; the specification tables give Cruise Speed Mach 0.84", licence: "Manufacturer or reference page, read on the page, not copied", quote: "Flying at Mach 0.84", usedFor: "The 777's typical cruise Mach number, 0.84 (used for the 777-200)." },
  { id: "cruise-a330", side: "observation", title: "Airbus A330 Family Facts and Figures, November 2025", publisher: "Airbus", author: "Airbus", year: "2025", url: "https://www.airbus.com/sites/default/files/2025-11/Airbus-A330-Family-Facts-and-Figures-%20November-2025.pdf", retrieved: R, locator: "Technical data table, 'Cruise Mach 0.82' (the table's engine is the Trent 7000, so it describes the A330neo)", licence: "Manufacturer or reference page, read on the page, not copied", usedFor: "The A330-200's typical cruise Mach number, 0.82, with the caveat that the table is the neo's." },
  { id: "cruise-a332-skybrary", side: "observation", title: "SKYbrary: A332 Airbus A-330-200", publisher: "SKYbrary Aviation Safety", author: "SKYbrary", year: "n.d.", url: "https://skybrary.aero/aircraft/a332", retrieved: R, locator: "Indicative Performance Data: Cruise, TAS 470 kts, MACH 0.81", licence: "Manufacturer or reference page, read on the page, not copied", usedFor: "A second reading of the A330-200's cruise Mach, 0.81 against Airbus's 0.82; listed as a disagreement, with Airbus's figure used." },
  { id: "cruise-a343-skybrary", side: "observation", title: "SKYbrary: A343 Airbus A-340-300", publisher: "SKYbrary Aviation Safety", author: "SKYbrary", year: "n.d.", url: "https://skybrary.aero/aircraft/a343", retrieved: R, locator: "Indicative Performance Data: Cruise, TAS 490 kts, MACH 0.82", licence: "Manufacturer or reference page, read on the page, not copied", usedFor: "The A340-300's typical cruise Mach number, 0.82. No Airbus page we could read gives it; SKYbrary labels its table 'indicative'." },
  { id: "air-almanac-2026", side: "globe", title: "The Air Almanac 2026: Polaris (Pole Star) table", publisher: "HM Nautical Almanac Office / US Naval Observatory (as hosted by navlist.net)", author: "Nautical almanac offices", year: "2026", url: "https://navlist.net/imgx/aira26_898.pdf", retrieved: R, locator: "page A157, Polaris table", quote: "Dec N 89 deg 22'.6", usedFor: "Polaris is about 0.62 degrees from the celestial pole in 2026 (declination +89 deg 22.6 arcmin); our star positions reproduce it." },

  /* ---- flat ---- */
  { id: "fes-wiki-earth-shape", side: "flat", title: "Frequently Asked Questions", publisher: "The Flat Earth Wiki (Flat Earth Society)", author: "The Flat Earth Society", year: "n.d.", url: "https://wiki.tfes.org/Flat_Earth_-_Frequently_Asked_Questions", retrieved: R, locator: "Geography and Related Phenomena", quote: "the Earth is in the form of a disk with the North Pole in the center", usedFor: "The flat model as the Society states it: a disc with the North Pole at the centre and Antarctica as a wall around the known continents (an ice wall)." },
  { id: "gleason-1892", side: "flat", title: "Time-Chart (US patent 497,917)", publisher: "U.S. Patent Office", author: "Alexander Gleason", year: "filed 15 August 1892, granted 23 May 1893", url: "https://patents.google.com/patent/US497917A/en", retrieved: R, locator: "description, second paragraph from the drawings", quote: "circular lines from the center or north pole to ninety degrees south representing the latitudes of the earth", licence: "Public domain", usedFor: "Gleason's flat circular map of the world with the North Pole at the centre. The patent does not state the spacing of the latitude circles. The Internet Archive's record of the map lists its projection as azimuthal equidistant (J. S. Christopher's); that places each point at its true distance from the pole, which is our Flight paths scale k = 1. That is a secondary description, not Gleason's own words." },
  { id: "gleason-1892-projection", side: "flat", title: "1889 Alexander Gleason Reproduction The New Map of the World (Library of Congress copy)", publisher: "Internet Archive", author: "Alexander Gleason (map); Internet Archive (record)", year: "1889 reproduction, used in the 1892 Time-Chart", url: "https://archive.org/details/1889-alexander-gleason-loc-gov", retrieved: R, locator: "record, Topics", quote: "azimuthal equidistant projection", usedFor: "The Internet Archive record lists the map's projection as azimuthal equidistant (J. S. Christopher's). That projection places each point at its true distance from the pole, which is our Flight paths scale k = 1. A secondary description, not Gleason's own words." },
  view("fes-wiki-sun", "tfes-sun", "flat", "The Sun as the Flat Earth Society's wiki states it: a body 32 miles across, 'several thousand miles' up (no number given on this page).", { locator: "opening sentence", quote: claimQuote("flat.sun.diameter") }),
  { id: "fes-wiki-sun-distance", side: "flat", title: "Distance to the Sun", publisher: "The Flat Earth Wiki (Flat Earth Society)", author: "The Flat Earth Society", year: "page revision 19521", url: "https://wiki.tfes.org/Distance_to_the_Sun", retrieved: R, locator: "opening paragraph", quote: claimQuote("flat.height.straight"), usedFor: "The one place the wiki gives a number for the Sun's height: about 3,000 miles under a straight-line model (the figure we use for the Sun and the Moon), about 6,000 under Electromagnetic Acceleration." },
  { id: "fes-wiki-daynight", side: "flat", title: "Frequently Asked Questions", publisher: "The Flat Earth Wiki (Flat Earth Society)", author: "The Flat Earth Society", year: "n.d.", url: "https://wiki.tfes.org/Flat_Earth_-_Frequently_Asked_Questions", retrieved: R, locator: "How do you explain day/night cycles and seasons?", quote: "The light of the sun is confined to a limited area upon the Earth.", usedFor: "Day and night on the flat model: the Sun circles the North Pole and its light reaches only a limited area. The wiki's Sun page, section 'Spotlight effect', compares this to a lighthouse." },
  view("fes-wiki-sun-bending", "tfes-distance", "flat", "The Electromagnetic Acceleration variant: the Sun about 6,000 miles up, if light bends upwards.", { locator: "opening paragraph", quote: claimQuote("flat.height.ea") }),
  view("rowbotham-1881", "rowbotham-1881", "flat", "Rowbotham's third edition puts the Sun at 700 statute miles over the place where it is vertical. (The widely repeated '3,000 miles' is in neither the 1865 nor the 1881 edition.)", { locator: "Chapter V, p. 104", quote: claimQuote("flat.height.rowbotham1881") }),
  view("fes-wiki-nearside", "tfes-ea", "flat", "What the wiki says about the face of the Moon: that observers everywhere see the nearside, the face pointing straight down, because light bends upwards. No size or rule for turning the Moon toward one place is given.", { locator: "Nearside Always Seen", quote: claimQuote("flat.moon.nearside") }),
  view("fes-wiki-moon", "tfes-moon", "flat", "The Moon as the wiki states it: 32 miles across, 'several thousand miles' up. It gives no height in miles on this page; we use the Sun's 3,000 miles and say so.", { locator: "opening sentence", quote: claimQuote("flat.moon.diameter") }),
  { id: "shenton-moon", side: "flat", title: "Samuel Shenton", publisher: "Wikipedia (secondary source)", author: "Wikipedia contributors", year: "n.d.", url: "https://en.wikipedia.org/wiki/Samuel_Shenton", retrieved: R, locator: "Life", quote: "the Moon also 32 miles in diameter but only 2,550 miles (4,100 km) above the earth", licence: "CC BY-SA 4.0", usedFor: "Samuel Shenton, founder of the Flat Earth Society (1956), put the Moon 2,550 miles up. A secondary source: we did not find Shenton's own text." },
  { id: "fes-wiki-stars", side: "flat", title: "Star Rotation", publisher: "The Flat Earth Wiki (Flat Earth Society)", author: "The Flat Earth Society", year: "n.d.", url: "https://wiki.tfes.org/Star_Rotation", retrieved: R, locator: "opening paragraph", quote: "The sun, moon, and stars are all rotating around a central point over the North Pole.", usedFor: "The stars turn about the point above the North Pole. The page gives no height or layout for individual stars." },
  { id: "fes-wiki-horizon", side: "flat", title: "Sinking Ship Effect Caused by Limits to Optical Resolution", publisher: "The Flat Earth Wiki (Flat Earth Society)", author: "The Flat Earth Society (quoting Rowbotham)", year: "n.d.", url: "https://wiki.tfes.org/Sinking_Ship_Effect_Caused_By_Limits_to_Optical_Resolution", retrieved: R, locator: "opening section", quote: "The Vanishing Point is created when the perspective lines are angled less than one minute of a degree.", usedFor: "What the flat model says the horizon is: a vanishing point at a finite distance, where a receding object subtends less than one arcminute. The wiki's Optics page also offers a second explanation (Electromagnetic Acceleration bending light upward); this demo uses the perspective one." },

  /* ---- Over the horizon ---- */
  view("refraction-coefficient", "bislin-refraction", "globe", "What the refraction coefficient k means, the 0.13 'surveyors' standard' and the 7/6 R standard, k = 0.14 (1/7 = 0.143). Also Bislin's 0.170 at sea level (bislin-curve-calculator).", { locator: "definition and 'Standard Refraction'", quote: claimQuote("horizon.k.gauss") }),
  view("radio-4-3-earth", "itu-p310", "globe", "For the standard radio atmosphere the effective Earth radius is 4/3 of the real one; with R' = R / (1 - k) that is k = 0.25, our 'Strong' preset. (The conversion is our arithmetic.)", { locator: "term C15, Note 2", quote: claimQuote("horizon.k.strong"), publisher: "International Telecommunication Union" }),
  view("eye-resolution", "webvision-acuity", "observation", "The eye's limit, one arcminute for 6/6 (20/20) vision: below it a target is 'too small to see' in the readout.", { locator: "Figure 5 and text", quote: claimQuote("horizon.eye") }),
  view("metabunk-curve-calculator", "metabunk-curve", "tool", "An independent calculator our results are tested against (28 printed cases)."),
  view("bislin-curve-calculator", "bislin-acc", "tool", "A second independent calculator, source of the exact equations and the sea-level k = 0.170.", { quote: claimQuote("horizon.k.sealevel") }),
  view("hirt-2010-refraction", "hirt2010", "observation", "Measured refraction coefficients near the ground range from -4 to +16, and the 0.13 figure is attributed to Gauss.", { quote: claimQuote("horizon.k.range") }),
  view("nikon-p1000", "nikon-p1000", "observation", "The 3,000 mm 'superzoom camera' mark.", { quote: claimQuote("horizon.lens.superzoom") }),
  view("obj-person", "cdc-fastats", "observation", "Person: 1.75 m (68.9 in, mean height of US men 20 and over).", { quote: claimQuote("obj.person") }),
  view("obj-pole", "wiki-ranging-rod", "observation", "Survey pole: 3 m, bands of 0.5 m.", { quote: claimQuote("obj.pole") }),
  view("obj-buoy", "ndbc-heights", "observation", "Weather buoy: sensors at a nominal 5 m.", { quote: claimQuote("obj.buoy") }),
  view("obj-sailboat", "yacht-oceanis", "observation", "Sailboat: mast top 18.33 m above the waterline.", { quote: claimQuote("obj.sailboat") }),
  view("obj-lighthouse", "nps-hatteras", "observation", "Lighthouse: light 192.2 ft (58.58 m) above mean sea level.", { quote: claimQuote("obj.lighthouse") }),
  view("obj-container", "flanders-triple-e", "observation", "Container ship: 61.7 m above the waterline (antennas collapsed).", { locator: "Section 2.4, Air draft", quote: claimQuote("obj.container") }),
  view("obj-cruise", "wiki-oasis", "observation", "Cruise ship: 72 m air draft.", { quote: claimQuote("obj.cruise") }),
  view("obj-turbine", "wef-haliade", "observation", "Wind turbine: 260 m to the blade tip.", { quote: claimQuote("obj.turbine") }),
  view("obj-cntower", "cntower", "observation", "CN Tower: 553.33 m.", { quote: claimQuote("obj.cntower") }),
  view("obj-willis", "ctbuh-willis", "observation", "Willis Tower: 442.1 m to the architectural top.", { quote: claimQuote("obj.willis") }),
  view("scale-car", "toyota-ie-corolla", "observation", "A car: 1.435 m (Toyota Corolla saloon).", { quote: claimQuote("scale.car") }),
  view("scale-bus", "tfl-nrm-spec", "observation", "A double-decker bus: 4.42 m (New Routemaster, unladen).", { quote: claimQuote("scale.bus") }),
  view("scale-tree", "nps-redw-faq", "observation", "The tallest known tree: 379 ft, 115.52 m.", { quote: claimQuote("scale.tree") }),
  view("scale-statue", "nps-statue-statistics", "observation", "The Statue of Liberty: 92.99 m from the ground to the tip of the torch.", { quote: claimQuote("scale.statue") }),
  view("scale-eiffel", "eiffel-height", "observation", "The Eiffel Tower: 330 m.", { quote: claimQuote("scale.eiffel") }),
  view("scale-burj", "ctbuh-burj", "observation", "Burj Khalifa: 828 m architectural height.", { quote: claimQuote("scale.burj") }),
  view("scale-everest", "ap-everest", "observation", "Mount Everest: 8,848.86 m above sea level.", { quote: claimQuote("scale.everest") }),
  view("scale-airliner", "nasa-ntrs-altitude", "observation", "An airliner at typical cruise: 35,000 ft, 10,668 m.", { quote: claimQuote("scale.airliner") }),
  view("scale-trench", "noaa-ocean-depth", "observation", "The Mariana Trench (Challenger Deep): 10,935 m below sea level.", { quote: claimQuote("scale.trench") }),
  view("scale-concorde", "nasm-concorde", "observation", "Concorde cruise: 55,000 to 60,000 ft; the step uses 60,000 ft, 18,288 m.", { quote: claimQuote("scale.concorde") }),
  view("scale-jump-eustace", "guinness-eustace", "observation", "The highest freefall jump: 41,422 m (Alan Eustace, 2014).", { quote: claimQuote("scale.jump.eustace") }),
  view("scale-jump-baumgartner", "fai-baumgartner", "observation", "Baumgartner's exit altitude: 38,969.4 m (FAI).", { quote: claimQuote("scale.jump.baumgartner") }),
  view("scale-karman", "fai-karman", "observation", "The Karman line: 100 km, the FAI's convention; 80 km is argued for on the same page.", { quote: claimQuote("scale.karman") }),
  view("scale-iss", "nasa-iss-orbit", "observation", "The International Space Station: about 250 miles, 402.3 km.", { quote: claimQuote("scale.iss") }),
  view("scale-us", "usgs-extreme-distances", "observation", "The widest line across the 48 states: 2,892 statute miles, 4,654.2 km, computed to mean sea level.", { quote: claimQuote("scale.us") }),

  /* ---- The lunar eclipse (Demo 6): globe side and the catalogue ---- */
  // NASA's eclipse pages say: "Permission is freely granted to reproduce this data when accompanied by an acknowledgment: 'Eclipse Predictions by Fred Espenak, NASA's GSFC'". Every NASA entry carries it.
  { id: "nasa-le-decade", side: "observation", title: "Lunar Eclipses: 2021 - 2030", publisher: "NASA Eclipse Data, Goddard Space Flight Center", author: "Fred Espenak (1953-2025)", year: "n.d.", url: "https://eclipse.gsfc.nasa.gov/LEdecade/LEdecade2021.html", retrieved: R, locator: "the summary table", licence: "Reproduction allowed with the acknowledgment 'Eclipse Predictions by Fred Espenak, NASA's GSFC'", quote: "gives the fraction of the Moon's diameter immersed in Earth's umbral shadow at the instant of greatest eclipse", usedFor: "A second, text copy of the eclipse list: date, type, Saros series, umbral magnitude and time of greatest eclipse for each eclipse in the catalogue, used to check the figures we read from the charts." },
  { id: "nasa-le-key", side: "observation", title: "Key to Lunar Eclipse Maps", publisher: "NASA Eclipse Data, Goddard Space Flight Center", author: "Fred Espenak (1953-2025)", year: "1999", url: "https://eclipse.gsfc.nasa.gov/LEplot/LEplotkey.html", retrieved: R, locator: "the contacts P1 to P4", licence: "Reproduction allowed with the acknowledgment 'Eclipse Predictions by Fred Espenak, NASA's GSFC'", quote: "Instant of first exterior tangency of Moon with Penumbra.", usedFor: "What the contacts P1, U1, U2, U3, U4 and P4 are. Each eclipse's own chart (linked from the catalogue record) prints the times." },
  { id: "usno-rst-defs", side: "globe", title: "Definitions of Rise, Set and Twilight Times (technical definitions and computational details)", publisher: "U.S. Naval Observatory, Astronomical Applications Department", author: "U.S. Naval Observatory", year: "n.d.", url: "https://aa.usno.navy.mil/faq/RST_defs", retrieved: R, locator: "Sunrise and sunset; Moonrise and moonset", licence: "US Government work; read on the page, not copied", quote: "average amount of atmospheric refraction at the horizon (34 arcminutes)", usedFor: "Refraction at the horizon, 34 arcminutes (0.5667 degrees), and the Moon's rise/set rule, which subtracts the Moon's horizontal parallax: the two figures behind the selenelion explanation." },
  { id: "nasa-le-local", side: "observation", title: "Local Circumstances for Lunar Eclipses: 2026-50 (spreadsheet)", publisher: "NASA Eclipse Data, Goddard Space Flight Center", author: "Fred Espenak", year: "2004", url: "https://eclipse.gsfc.nasa.gov/LEvis/LEviscat/LE2026-50.xls", retrieved: R, locator: "the 2026 Mar 03 row", licence: "Reproduction allowed with the acknowledgment 'Eclipse Predictions by Fred Espenak, NASA's GSFC'", usedFor: "The umbral magnitude 1.156 for 3 March 2026, listed as a disagreement with the catalogue's 1.1507." },
  { id: "nasa-le-shadow", side: "globe", title: "Enlargement of Earth's Shadows", publisher: "NASA Eclipse Data, Goddard Space Flight Center", author: "Fred Espenak and Jean Meeus", year: "2009", url: "https://eclipse.gsfc.nasa.gov/LEcat5/shadow.html", retrieved: R, locator: "Danjon's method, equations 1-5 and 1-6", licence: "Reproduction allowed with the acknowledgment 'Eclipse Predictions by Fred Espenak, NASA's GSFC'", quote: "Danjon estimates the thickness of the occulting layer to be 75 km", usedFor: "The radii of the penumbra and the umbra at the Moon: 1.01 times the Moon's parallax, plus or minus the Sun's semi-diameter, plus the Sun's parallax (Danjon's rule, as NASA applies it)." },
  { id: "nasa-le-catalog", side: "globe", title: "Five Millennium Catalog of Lunar Eclipses: Predictions", publisher: "NASA Eclipse Data, Goddard Space Flight Center", author: "Fred Espenak and Jean Meeus", year: "2009", url: "https://eclipse.gsfc.nasa.gov/LEcat5/LEcatalog.html", retrieved: R, locator: "section Predictions", licence: "Reproduction allowed with the acknowledgment 'Eclipse Predictions by Fred Espenak, NASA's GSFC'", quote: "Earth's penumbral and umbral shadow sizes have been calculated using Danjon's enlargement method.", usedFor: "That the published times and magnitudes use Danjon's shadow sizes; the Sun's position is from VSOP87 and the Moon's from ELP-2000/82, which we replace with Meeus's shorter series (our contact times differ by up to a minute)." },
  { id: "nasa-le-appearance", side: "observation", title: "Visual Appearance of Lunar Eclipses", publisher: "NASA Eclipse Data, Goddard Space Flight Center", author: "Fred Espenak (1953-2025)", year: "2009", url: "https://eclipse.gsfc.nasa.gov/LEcat5/appearance.html", retrieved: R, locator: "Danjon Scale of Lunar Eclipse Brightness", licence: "Reproduction allowed with the acknowledgment 'Eclipse Predictions by Fred Espenak, NASA's GSFC'", quote: "Danjon proposed a useful five-point scale for evaluating the visual appearance and brightness of the Moon during total lunar eclipses", usedFor: "The five-step Danjon scale (L = 0 to 4) used to label how dark and red totality looks. How bright it will be at a given eclipse cannot be predicted from the geometry." },
  { id: "umbra-moon-diameters", side: "observation", title: "Moon Morsels", publisher: "sunandmoon.com", author: "unnamed", year: "n.d.", url: "https://www.sunandmoon.com/moon-morsels-2", retrieved: R, locator: "How long can a total lunar eclipse last?", quote: "At the Moon's distance Earth's umbra is about 2.7 Moon diameters across.", usedFor: "The 'about 2.7 Moon diameters' figure. We also compute it from NASA's own radii (umbra radius over the Moon's semi-diameter: 2.73 at the 2025 September eclipse)." },

  /* ---- The lunar eclipse: what the flat model's own sources say ---- */
  { id: "fes-wiki-lunar-eclipse", side: "flat", title: "The Lunar Eclipse", publisher: "The Flat Earth Wiki (Flat Earth Society)", author: "The Flat Earth Society", year: "page revision 18637", url: "https://wiki.tfes.org/The_Lunar_Eclipse", retrieved: R, locator: "section Shadow Object", quote: "this body occasionally intersects light between the Sun and Moon and causes the Lunar Eclipse", usedFor: "That the wiki lists two proposed mechanisms (Electromagnetic Acceleration and a Shadow Object, also called the Antimoon) and does not choose between them." },
  { id: "fes-wiki-shadow-object", side: "flat", title: "Lunar Eclipse due to Shadow Object", publisher: "The Flat Earth Wiki (Flat Earth Society)", author: "The Flat Earth Society", year: "n.d.", url: "https://wiki.tfes.org/Lunar_Eclipse_due_to_Shadow_Object", retrieved: R, locator: "opening paragraphs", quote: "A Lunar Eclipse occurs about twice a year when a satellite of the sun passes between the sun and moon.", usedFor: "The Shadow Object proposal: a satellite of the Sun, with an orbit tilted to the Sun's, that passes between the Sun and the Moon. The page gives no size, distance or orbit radius for it." },
  { id: "fes-wiki-shadow-object-unseen", side: "flat", title: "Lunar Eclipse due to Shadow Object", publisher: "The Flat Earth Wiki (Flat Earth Society)", author: "The Flat Earth Society", year: "n.d.", url: "https://wiki.tfes.org/Lunar_Eclipse_due_to_Shadow_Object", retrieved: R, locator: "section on where the object is", quote: "The shadow object is never seen in the sky because it orbits the sun on the day side of the earth", usedFor: "Why the Shadow Object is not seen: it is said to be on the daylight side, where bodies are washed out by the Sun's light." },
  { id: "fes-wiki-shadow-object-red", side: "flat", title: "Lunar Eclipse due to Shadow Object", publisher: "The Flat Earth Wiki (Flat Earth Society)", author: "The Flat Earth Society", year: "n.d.", url: "https://wiki.tfes.org/Lunar_Eclipse_due_to_Shadow_Object", retrieved: R, locator: "section Why the Lunar Eclipse is Red", quote: "The red tint occurs because the Shadow Object is not sufficiently dense.", usedFor: "The reddish colour of totality under the Shadow Object proposal." },
  { id: "fes-wiki-lunar-eclipse-ea", side: "flat", title: "Lunar Eclipse due to Electromagnetic Acceleration", publisher: "The Flat Earth Wiki (Flat Earth Society)", author: "The Flat Earth Society", year: "page revision 19452", url: "https://wiki.tfes.org/Lunar_Eclipse_due_to_Electromagnetic_Acceleration", retrieved: R, locator: "opening paragraph", quote: "the path of the Full Moon wanders too far from the Sun, temporarily exiting the sunlight boundary", usedFor: "The Electromagnetic Acceleration proposal: the Moon leaves the region lit by the Sun's upward-curving rays. The page gives no distances or sizes for that region." },
  { id: "fes-wiki-lunar-eclipse-ea-shadow", side: "flat", title: "Lunar Eclipse due to Electromagnetic Acceleration", publisher: "The Flat Earth Wiki (Flat Earth Society)", author: "The Flat Earth Society", year: "page revision 19452", url: "https://wiki.tfes.org/Lunar_Eclipse_due_to_Electromagnetic_Acceleration", retrieved: R, locator: "section Curved Shadow", quote: "a straight or slightly concave shadow can display as convexly curved upon the Moon", usedFor: "How the wiki accounts for the curved edge of the shadow on the Moon under this proposal: the Moon's own curvature." },
  { id: "fes-wiki-eclipse-prediction", side: "flat", title: "The Lunar Eclipse", publisher: "The Flat Earth Wiki (Flat Earth Society)", author: "The Flat Earth Society", year: "page revision 18637", url: "https://wiki.tfes.org/The_Lunar_Eclipse", retrieved: R, locator: "section Prediction", quote: "Astronomers use cycles to predict the recurrence of the eclipses.", usedFor: "How the wiki says eclipses are predicted: by cycles of past eclipses, not by a geometric model." },
  { id: "rowbotham-1881-eclipses", side: "flat", title: "Zetetic Astronomy: Earth Not a Globe, third edition, Chapter XI, Cause of Solar and Lunar Eclipses", author: "Samuel Birley Rowbotham (\"Parallax\")", year: "1881", url: "https://sacred-texts.com/earth/za/za29.htm", retrieved: R, locator: "Chapter XI, p. 148", quote: "a lunar eclipse arises from a similar cause--a body semi-transparent and well-defined passing before the moon", usedFor: "Rowbotham's account: a lunar eclipse is caused by a semi-transparent, well-defined body passing before the Moon, as the Moon passes before the Sun in a solar eclipse." },
  { id: "rowbotham-1881-eclipses-distance", side: "flat", title: "Zetetic Astronomy: Earth Not a Globe, third edition, Chapter XI, Cause of Solar and Lunar Eclipses", author: "Samuel Birley Rowbotham (\"Parallax\")", year: "1881", url: "https://sacred-texts.com/earth/za/za29.htm", retrieved: R, locator: "Chapter XI, p. 149", quote: "eclipses the moon exists at no great distance above the earth's surface", usedFor: "The only statement of where that body is: 'no great distance above the earth's surface'. The chapter gives no size, height or orbit for it." },
  // The flat-model selector (ARCHITECTURE 6.11): one entry per claim, named fm-<claim id>, so the Methods blocks can cite each statement.
  ...FLAT_MODEL_CLAIMS.map((c) => view(`fm-${c.id.replace(/\./g, "-")}`, c.sourceIds[0]!, "flat", c.text, { quote: c.quote, locator: c.locator })),
  // Demo 9 (docs/FLYOFF-DATA.md): one entry per claim, named fo-<claim id>.
  ...FLYOFF_CLAIMS.map((c) => view(foEntryId(c.id), c.sourceIds[0]!, c.side === "flat" ? "flat" : "observation", c.text, { quote: c.quote, locator: c.locator })),
  // Demo 8, Spinning air: one entry per claim (cyc-<claim id>) so the Methods page can cite each statement; the two track files are cited as themselves.
  ...CYCLONE_CLAIMS.map((c) => view(cycEntryId(c.id), c.sourceIds[0]!, c.side === "flat" ? "flat" : "observation", c.text, { quote: c.quote, locator: c.locator })),
  view("cy-hurdat2", "cy-hurdat2", "observation", "Katrina's track: 34 six-hourly and landfall records of the NHC best track (HURDAT2), with 1-minute sustained wind (kt) and central pressure (mb)."),
  view("cy-ibtracs", "cy-ibtracs", "observation", "The tracks of Haiyan (storm 2013306N07162), Yasi (2011028S13180) and the March 2004 South Atlantic cyclone (2004086S29318): positions every 6 hours, JTWC or ATCF 1-minute wind and the regional agency's 10-minute wind."),
  // The analemma (docs/ANALEMMA-DATA.md): one entry per claim, named an-<claim id>.
  ...ANALEMMA_CLAIMS.map((c) => view(anEntryId(c.id), c.sourceIds[0]!, c.side === "data" ? "observation" : "globe", c.text, { quote: c.quote, locator: c.locator })),
  // Demo 10, Relative to... (docs/RELATIVE-DATA.md): one entry per claim, named rel-<claim id>.
  ...RELATIVE_CLAIMS.map((c) => view(relEntryId(c.id), c.sourceIds[0]!, c.side === "flat" ? "flat" : "globe", c.text, { quote: c.quote, locator: c.locator })),
];

export const SOURCE_ENTRIES: Readonly<Record<SourceId, SourceEntry>> = Object.freeze(Object.fromEntries(entries.map((e) => [e.id, e])));
if (Object.keys(SOURCE_ENTRIES).length !== entries.length) throw new Error("sources.ts: duplicate id in SOURCE_ENTRIES");

/** Entries whose quote a script cannot check (a PDF, a page that refuses scripts, text inside a script, or JavaScript-built): read by hand on the retrieval date. */
export const SOURCE_ENTRY_NOT_SCRIPTABLE: ReadonlySet<SourceId> = new Set([
  "bsc5", "rowbotham-1881", "rowbotham-1881-eclipses", "rowbotham-1881-eclipses-distance", "umbra-moon-diameters", "radio-4-3-earth", "air-almanac-2026", "hirt-2010-refraction", "obj-container", "obj-turbine", "gleason-1892-projection", "scale-bus", "scale-burj", "scale-everest", "scale-airliner", "scale-us",
  "cruise-787", "cruise-a380", "cruise-a330", "cruise-a332-skybrary", "cruise-a343-skybrary", "flightradar24", // PDFs, and pages that answer scripts with a challenge or a 403
  ...CYCLONE_CLAIMS.filter((c) => c.scriptCheck === false).map((c) => cycEntryId(c.id)), // the NOAA FAQ answers scripts with an error: read in a browser-based reader
  ...FLAT_MODEL_CLAIMS.filter((c) => c.scriptCheck === false).map((c) => `fm-${c.id.replace(/\./g, "-")}`), // the 1918 PDF and the news site that refuses scripts: read by hand
  ...FLYOFF_CLAIMS.filter((c) => c.scriptCheck === false).map((c) => foEntryId(c.id)), // the scanned Standard Atmosphere and a PDF product guide: read by hand
  ...ANALEMMA_CLAIMS.filter((c) => c.scriptCheck === false).map((c) => anEntryId(c.id)), // Meeus's book: read by hand
  ...RELATIVE_CLAIMS.filter((c) => c.scriptCheck === false).map((c) => relEntryId(c.id)), // Meeus's book and the USNO PDF: read by hand
]);
