// Methods & sources text for Demo 10, "Relative to...". First draft by Karan from the sources and the code; Vikram owns the wording (ARCHITECTURE 6.14). Numbers come from the constants the app uses (src/core/relative.ts).
// NOT yet listed on the Methods page: the demo is not built, and the page links to the demo. When it is, register this block in scripts/build-methods.ts and in METHODS_DEMOS (src/app/methods-render.ts) after "Spinning air", add it to src/app/methods-render.test.ts, and rebuild public/methods.html;
// tests/relative-methods.test.ts makes the checks the page's own tests would make.
import type { MethodsBlock } from "../../contracts/app";
import { NODAL_PERIOD_YEARS, RELATIVE_CONSTANTS, TRUE_SCALE } from "../../core/relative";
import { relEntryId } from "../../core/relative-sources";

const r = relEntryId;
const f1 = (x: number): string => x.toFixed(1);
const group = (x: number): string => Math.round(x).toLocaleString("en-US");

export const methods: MethodsBlock = {
  demoId: "relative",
  summary:
    "This demo puts the Sun, the Earth, the Moon and the stars in one scene and lets you choose what holds still: the Sun, the stars, the Earth, you, or the Moon. Each angle between them is drawn as a labelled arc, and every figure is cited. On the flat model the Sun and Moon circle above the disc; the sources give fewer angles, and where they give none the demo says \"This model doesn't say\".",
  globe: [
    {
      text: "The Sun, the Earth and the Moon are positioned once, from the series used in the other demos (Meeus, chapters 25 for the Sun and 47 for the Moon). A frame is only a point of view: the same positions are turned, and shifted to a new centre. Every angle between two directions is the same number in every frame, and a test checks it in all five.",
      sources: [r("rel.method"), r("rel.check")],
    },
    {
      text: "The Earth's axis is tilted 23.44 degrees to the axis of its orbit (the IAU 2006 value at the year 2000 is 84381.406 arcseconds, 23.4393 degrees, and it falls by about 0.013 degrees a century). Seen from the stars the Sun's path, the ecliptic, crosses the sky's equator at the same 23.44 degrees: it is one angle seen two ways.",
      sources: [r("rel.obliquity.iau"), r("rel.obliquity.nasa")],
    },
    {
      text: "The axis keeps pointing the same way among the stars as the Earth goes round the Sun: the direction drifts by the precession, 5,028.8 arcseconds a century, once round in about 25,770 years, so over a year it has hardly moved. In the Sun's frame each hemisphere therefore leans toward the Sun for half the year and away for the other half: the lean is the Sun's declination.",
      sources: [r("rel.precession"), r("rel.obliquity.iau")],
    },
    {
      text: "The Earth's orbit is nearly a circle: its eccentricity is 0.0167, so the Sun's distance runs from about 0.983 to 1.017 astronomical units. Perihelion, the nearest point, is in early January (3 January 2026 at 17:15 UT, 3 January 2027 at 02:33 UT), when it is winter in the north. The seasons follow the lean, not the distance.",
      sources: [r("rel.earth.ecc"), r("rel.perihelion.2026"), r("rel.perihelion.2027")],
    },
    {
      text: "The Sun's height at local noon is 90 degrees minus the difference between the latitude and the Sun's declination, so it is highest at the summer solstice and lowest at the winter one. The demo finds the highest Sun of the day by search on the same Sun the sky uses, and checks it against this formula.",
      sources: [r("rel.noon")],
    },
    {
      text: "The Moon's orbit is tilted 5.145 degrees to the ecliptic, so it crosses the ecliptic at two points, the nodes. NASA gives this tilt as the reason there is not an eclipse every month: an eclipse needs the Sun within about 17 degrees of a node at new or full moon (15.39 to 18.59 degrees at new moon), and that happens in two seasons of about 34.5 days a year. Eclipses come anywhere from four to seven times a year.",
      sources: [r("rel.moon.incl"), r("rel.eclipse.tilt"), r("rel.eclipse.limit"), r("rel.eclipse.season"), r("rel.eclipse.count")],
    },
    {
      text: "The nodes turn backwards round the ecliptic once in 18.6 years. As they turn, the tilt of the Moon's orbit to the Earth's equator swings between 18.28 and 28.58 degrees (the obliquity minus and plus the 5.145 degrees), and the Moon's highest declination in a month with it: about 28.6 degrees in 2025 and 18.4 degrees in 2034.",
      sources: [r("rel.moon.node"), r("rel.moon.node.wp"), r("rel.moon.equator"), r("rel.moon.standstill")],
    },
    {
      text: "The Moon's own axis is tilted only 1.5424 degrees to the ecliptic's axis (6.687 degrees to its orbit's axis; NASA gives 6.68). The Moon is tidally locked: it turns once on its axis in 27.3217 days, the time it takes to go once round the Earth, so it keeps nearly the same face toward the Earth and the Earth hangs almost still in the Moon's sky. The Moon turns at a steady rate but goes round its orbit at a changing speed and on a tilted axis, so the Earth wobbles in the Moon's sky by about 8 degrees in longitude and 7 in latitude (libration).",
      sources: [r("rel.moon.axis"), r("rel.moon.axis.orbit"), r("rel.moon.locked"), r("rel.moon.rotation"), r("rel.moon.period")],
    },
    {
      text: `In True scale the sizes and distances are the real ones: the Sun is ${f1(TRUE_SCALE.sunWidthInEarths)} Earths wide and ${group(TRUE_SCALE.sunDistanceInEarthRadii)} Earth radii away (1 astronomical unit, defined as exactly 149,597,870,700 m), and the Moon is ${f1(TRUE_SCALE.moonDistanceInEarthRadii)} Earth radii away and 0.27 Earths wide. Everything is then tiny. Schematic, the default, draws the bodies and distances larger so the angles can be seen, and says so.`,
      sources: [r("rel.sun.ratio"), r("rel.au")],
    },
  ],
  flat: [
    {
      text: "On the flat model the Flat Earth Society's FAQ says the Sun moves in circles around the North Pole, and the wiki puts the Sun and the Moon about 3,000 miles up and gives the Sun one turn about the hub a day. The FAQ says that when the Sun is further from the North Pole it is winter in the northern hemiplane and summer in the south, and the wiki's Equinox page describes the Sun moving north and south between the Tropic of Cancer and the Tropic of Capricorn. The demo draws the Sun's circuit growing and shrinking between those two latitude circles of the map over the year, and reads out its height and radius.",
      sources: [r("rel.flat.sun.circles"), r("rel.flat.sun.season"), r("rel.flat.sun.tropics"), "fm-flat-mono-sun-height", "fm-flat-mono-sun-rotation"],
    },
    {
      text: "The FAQ gives the Moon's cycle as about 347.81 degrees a day. No flat source gives a tilt for the Moon's path to the Sun's, the Moon's axis, or nodes, so the demo says \"This model doesn't say\" for each. The wiki's page on prediction quotes Gutzwiller's account of the traditional lunar model (an orbit inclined about 5 degrees to the ecliptic) as the way astronomers predict, and presents it as that, not as part of a flat-Earth model.",
      sources: [r("rel.flat.moon.rate"), r("rel.flat.moon.gutzwiller")],
    },
    {
      text: "The wiki's Solar Eclipse page says an eclipse happens when the Moon is close to the ecliptic and that eclipses are predicted from cycles; its Lunar Eclipse page lists two proposed mechanisms, and gives no geometry for why eclipses are not monthly. The demo shows these statements as they stand and says \"This model doesn't say\" for the reason eclipses are rare.",
      sources: [r("rel.flat.eclipse.ecliptic"), r("rel.flat.eclipse.predict"), r("rel.flat.eclipse.lunar")],
    },
    {
      text: "The frames on the flat model are the disc, the Sun and You. They are the same geometry as the other demos' flat sky, with the Sun and Moon placed by the flat map's own rule and the disc scale; the Bi-polar map and the Wrap-around rectangle follow the same \"What if\" and \"doesn't say\" labels as everywhere else.",
      sources: [r("rel.flat.sun.circles")],
    },
  ],
  params: [
    { label: "Scale", default: "Schematic", basis: "ours", why: "Schematic draws the Sun, Moon and the distances between them far larger than true, so the tilts can be seen at all. True scale uses the real sizes and distances; a note on the screen says what is exaggerated." },
    { label: "Earth's tilt (obliquity)", unit: "degrees", default: RELATIVE_CONSTANTS.obliquityNasaDeg, basis: "measured", why: "NASA's figure; the demo uses the IAU 2006 value for the date (23.4376 degrees in December 2026), which differs by under 0.01 degrees.", sources: [r("rel.obliquity.nasa"), r("rel.obliquity.iau")] },
    { label: "Tilt of the Moon's orbit to the ecliptic", unit: "degrees", default: RELATIVE_CONSTANTS.moonInclinationDeg, basis: "measured", why: "The mean value. The real tilt wobbles by about 0.15 degrees from month to month, which the arc does not show; the Moon's position itself is the full series.", sources: [r("rel.moon.incl")] },
    { label: "Tilt of the Moon's axis to the ecliptic", unit: "degrees", default: RELATIVE_CONSTANTS.moonAxisToEclipticDeg, basis: "measured", why: "Fixed; the axis is drawn on the side of the node's longitude plus 90 degrees, so it turns with the nodes.", sources: [r("rel.moon.axis")] },
    { label: "Earth's orbital eccentricity", default: RELATIVE_CONSTANTS.earthEccentricity, basis: "measured", why: "Read-out only. The Sun's distance on each day comes from the series, not from this number.", sources: [r("rel.earth.ecc")] },
    { label: "Turn of the Moon's nodes", unit: "years", default: Number(NODAL_PERIOD_YEARS.toFixed(2)), basis: "measured", why: "18.61 years against the equinox (Meeus); NASA gives 6,793.48 days (18.60 years) against the stars. The two differ by the precession of the equinox, which is the same thing counted from a moving point.", sources: [r("rel.moon.node"), r("rel.moon.node.wp")] },
    { label: "Eclipse limit: the Sun's distance from a node", unit: "degrees", default: RELATIVE_CONSTANTS.solarEclipseLimitDeg.typical, min: RELATIVE_CONSTANTS.solarEclipseLimitDeg.certain, max: RELATIVE_CONSTANTS.solarEclipseLimitDeg.possible, basis: "commonly-cited", why: "NASA's 'about 17 degrees', which really runs from 15.39 degrees (an eclipse is certain) to 18.59 (possible). The demo marks the two zones.", sources: [r("rel.eclipse.limit")] },
    { label: "How the Moon turns in its own frame", default: "Steadily, once per orbit, about the Moon's axis", basis: "ours", why: "The Moon is drawn turning at its mean rate, so the Earth's direction wobbles by the libration. It leaves out the small physical libration; the wobble agrees with JPL Horizons to 0.25 degrees in longitude and 0.06 in latitude.", sources: [r("rel.check")] },
    { label: "Earth as a sphere for the observer", unit: "km", default: TRUE_SCALE.earthRadiusKm, basis: "measured", why: "The observer stands on a sphere of the mean radius; the real Earth is slightly flattened, which moves the direction of up by at most 0.19 degrees (geodetic against geocentric latitude)." },
    { label: "Time spans", default: "A day, a year (365.242 days), 18.6 years", basis: "ours", why: "The scrubber's three ranges: a day shows the daily turn, a year the seasons and the Sun's path, 18.6 years one turn of the Moon's nodes.", sources: [r("rel.year.tropical")] },
    { label: "Flat model: the Sun's circuit", default: "On the latitude circles of the chosen map, between the two tropics", basis: "ours", why: "The wiki names the tropics as the limits of the Sun's movement; the radius of each day's circuit is read off the map's own latitude circles, so it follows the Match latitude setting.", sources: [r("rel.flat.sun.tropics")] },
  ],
  maths: {
    plain:
      "Each body has a position in one set of axes, the ecliptic of the date (the plane of the Earth's orbit). A frame is a choice of centre and axes: the Sun's frame centres on the Sun, the star frame on the Earth with the same axes, the Earth frame on the Earth with axes fixed to the ground, the You frame on the observer with east, north and up, and the Moon frame on the Moon with axes fixed to it. Changing frame turns and shifts the positions but never changes an angle between two directions.",
    formulas: [
      { label: "Obliquity (IAU 2006)", text: "ε = 84381.406″ − 46.836769″ T − 0.0001831″ T² + 0.0020034″ T³ − …", where: "T is Julian centuries from J2000; formula 5.12 in USNO Circular 179" },
      { label: "Sun's declination from the ecliptic longitude", text: "sin δ = sin ε · sin λ", where: "λ is the Sun's ecliptic longitude; it runs from +ε at the June solstice to −ε at the December one" },
      { label: "Noon height of the Sun", text: "h = 90° − |φ − δ|", where: "φ is the latitude and δ the declination; from sin h = sin φ sin δ + cos φ cos δ cos H with the hour angle H = 0 (Meeus, formula 13.6)" },
      { label: "Moon's orbit against the equator", text: "cos θ = cos I cos ε − sin I sin ε cos Ω", where: "I = 5.145° is the orbit's tilt, ε the obliquity, Ω the longitude of the ascending node; θ is largest (ε + I) when Ω = 0 and smallest (ε − I) when Ω = 180°" },
      { label: "Moon's axis", text: "tilt to the ecliptic's axis i = 1.5424°, toward longitude Ω + 90°", where: "the axis, the orbit's axis and the ecliptic's axis lie in one plane (a Cassini state), so the axis is 5.145° + 1.5424° = 6.687° from the orbit's axis" },
      { label: "Eclipse test", text: "a new or full moon is an eclipse if the Sun is within the limit of a node", where: "the Moon's ecliptic latitude at that moment is about I sin(distance from the node), 1.4° at 15.39° and 1.6° at 18.59°; across 2021 to 2030 every new and full moon the test flags as 'none' has a latitude over 1.4° and every 'certain' one under 1.6°" },
    ],
  },
  cameras: {
    text: "This demo shows geometry, not photographs. The figures it states are measured by space agencies and observatories (NASA, the IAU, the U.S. Naval Observatory, JPL Horizons); on the flat model the wiki's own words are quoted.",
    photoDemo: null,
    sources: [r("rel.check"), r("rel.eclipse.count")],
  },
  limits: [
    "Schematic is not to scale: the Sun, Moon and the distances are drawn larger than true so the angles can be seen. True scale is to scale and shows how small the angles' bodies are.",
    "The Moon's orbit is drawn with its mean tilt (5.145 degrees); the real tilt wobbles by about 0.15 degrees. The Moon's position is the full series (about 0.002 degrees from JPL Horizons).",
    "The Moon's axis is the Cassini pole, a fixed 1.5424 degrees from the ecliptic's axis, and its frame turns steadily, so the small physical libration is not drawn (the Earth's direction in the Moon's sky is within 0.25 degrees of JPL Horizons').",
    "The observer is on a sphere, and the directions are from the centre of the Earth for the Sun and from the observer for the You frame; the Moon's parallax, about one degree (the Earth's radius over the Moon's distance), shows only in the You frame.",
    "The Sun is a point on the ecliptic (its latitude under 0.001 degrees); no refraction is applied, so heights are the geometric ones.",
    "Perihelion and aphelion come from the minimum and maximum of the Sun's distance in the series and agree with the U.S. Naval Observatory's dates to within 1.3 days (2026 and 2027); the readout quotes the series' own dates and the Methods page quotes the Observatory's.",
    "On the flat model the Sun's and Moon's positions are the flat map's own, and the angles the sources do not give (the Moon's tilt, its axis, why eclipses are rare) are not drawn.",
  ],
  disagreements: [
    {
      what: "How long the Moon's nodes take to go round",
      values: [
        { value: "18.61 years, against the equinox", source: r("rel.moon.node.wp") },
        { value: "18.6 years (6,793.48 days), against the fixed stars", source: r("rel.moon.node") },
      ],
      chosen: "18.61 years for the scrubber's span; the figure is quoted as '18.6 years'",
      why: "They are the same motion counted from two reference points: the equinox itself moves, by the precession, 50 arcseconds a year. The difference is 5 days in 6,800.",
    },
    {
      what: "The tilt of the Earth's axis",
      values: [
        { value: "23.44 degrees (NASA's fact sheet)", source: r("rel.obliquity.nasa") },
        { value: "84381.406 arcseconds = 23.4393 degrees at J2000.0 (IAU 2006)", source: r("rel.obliquity.iau") },
      ],
      chosen: "the IAU 2006 value for the date",
      why: "NASA rounds it; the IAU value is the standard the other demos' Sun series is built on, and it changes by 0.013 degrees a century.",
    },
    {
      what: "The tilt of the Moon's axis to its orbit",
      values: [
        { value: "6.68 degrees (NASA)", source: r("rel.moon.axis.orbit") },
        { value: "6.687 degrees (Wikipedia, as 5.145 + 1.5424)", source: r("rel.moon.axis") },
      ],
      chosen: "6.687 degrees",
      why: "It is the sum of the two measured tilts the demo already uses; NASA's figure is the same number rounded.",
    },
  ],
};
