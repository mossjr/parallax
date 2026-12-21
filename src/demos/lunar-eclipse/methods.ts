// Methods & sources text for Demo 6, The lunar eclipse. Owner of the wording: Vikram; first draft by Karan from the sources. Pure data (no DOM, no three.js).
// See star-trails/methods.ts for the rules on constants and source ids. Every claim has a source; the flat side states only what its own sources state and says where they give nothing.
import type { MethodsBlock } from "../../contracts/app";
import { ENLARGEMENT_RANGE, EARTH_RADIUS_KM, MOON_RADIUS_KM, SUN_RADIUS_KM } from "../../core/eclipse";
import { LUNAR_ECLIPSES } from "../../core/eclipses";
import { flatMapLimits, flatMapRelatedClaims, flatMapStatedClaims } from "../../core/flat-map-demo-methods";
import { DISC_SCALE_FORMULA, DISC_SCALE_LIMIT, DISC_SCALE_PARAM, FLAT_MAP_LIMIT, FLAT_MAP_PARAM } from "../../core/disc-scale-methods";

const FIRST = LUNAR_ECLIPSES[0]!.id;
const LAST = LUNAR_ECLIPSES[LUNAR_ECLIPSES.length - 1]!.id;

export const methods: MethodsBlock = {
  demoId: "lunar-eclipse",
  summary:
    "This demo takes a real lunar eclipse from NASA's catalogue and shows the same moment for several observers at once. The stage of the eclipse is the same for everyone who can see the Moon, while the Moon's height and tilt differ from place to place. It draws the globe model's Earth-shadow geometry; for the flat model it shows only what that model's own sources say.",
  globe: [
    {
      text: "In a lunar eclipse the Moon passes through the shadow of the Earth. The Earth casts two cones: an umbra, where the Sun is wholly hidden, and a wider penumbra, where it is partly hidden.",
      sources: ["nasa-le-catalog"],
    },
    {
      text: "The contacts are P1 and P4 (the Moon touches the penumbra on the way in and out), U1 and U4 (partial phase begins and ends) and U2 and U3 (total phase begins and ends). A partial eclipse has no U2 or U3.",
      sources: ["nasa-le-key"],
    },
    {
      text: "NASA's published times use Danjon's rule: the Earth's radius is enlarged by about 1% (a layer of air about 75 km thick) when working out the size of the umbra and the penumbra.",
      sources: ["nasa-le-shadow"],
    },
    {
      text: "At the Moon's distance the Earth's umbra is about 2.7 Moon diameters across. We compute it for each eclipse from the cone geometry; for the eclipse of 7 September 2025 it is 2.73.",
      sources: ["umbra-moon-diameters", "nasa-le-shadow"],
    },
    {
      text: "The Sun, the Moon and the Earth's shadow are placed with the same Moon and Sun positions as the other demos, so the Moon's altitude, its direction and the tilt of its face for each observer come from the same code as the Moon's-face demo.",
      sources: ["meeus-aa"],
    },
    {
      text: "The brightness and colour of the Moon in totality are measured on the five-step Danjon scale, from 0 (very dark) to 4 (very bright copper-red or orange). NASA lists the scale as a way for observers to describe an eclipse.",
      sources: ["nasa-le-appearance"],
    },
    {
      text: "A selenelion is an eclipsed Moon and the Sun both above the horizon at once. Atmospheric refraction lifts each by about 34 arc-minutes (0.57 degrees) at the horizon, and the Moon's parallax of about 57 arc-minutes lowers it. This is ordinary refraction of a ray from the sky, not the low-over-water coefficient k of the Over the horizon demo. We compute the places where both upper limbs are above the horizon during the umbral phase.",
      sources: ["meeus-aa", "usno-rst-defs", "nasa-moon-fact"],
    },
  ],
  flat: [
    {
      text: "The Flat Earth Wiki lists two proposed mechanisms for a lunar eclipse: Electromagnetic Acceleration, and an unseen Shadow Object (also called the Antimoon). It does not choose between them.",
      sources: ["fes-wiki-lunar-eclipse"],
    },
    {
      text: "Shadow Object: a lunar eclipse occurs when a satellite of the Sun, whose orbit is tilted to the Sun's, passes between the Sun and the Moon. The page gives no size, distance or orbit for it.",
      sources: ["fes-wiki-shadow-object"],
    },
    {
      text: "Shadow Object: it is never seen in the sky because it orbits on the day side of the Earth, where bodies are washed out by the Sun's light.",
      sources: ["fes-wiki-shadow-object-unseen"],
    },
    {
      text: "Shadow Object: the Moon looks red in totality because the Shadow Object is not sufficiently dense, so sunlight shines through it.",
      sources: ["fes-wiki-shadow-object-red"],
    },
    {
      text: "Electromagnetic Acceleration: the Moon leaves the region lit by the Sun's upward-curving rays when the path of the full Moon wanders too far from the Sun. The page gives no distances or sizes for that region.",
      sources: ["fes-wiki-lunar-eclipse-ea"],
    },
    {
      text: "Electromagnetic Acceleration: the curved edge of the shadow on the Moon is explained by the Moon's own curved surface, because a straight or slightly concave shadow can look convex when it falls on a sphere.",
      sources: ["fes-wiki-lunar-eclipse-ea-shadow"],
    },
    {
      text: "The wiki says eclipses are predicted from cycles of past eclipses, not from a geometric model.",
      sources: ["fes-wiki-eclipse-prediction"],
    },
    {
      text: "Rowbotham (1881) says a lunar eclipse is caused by a semi-transparent, well-defined body passing before the Moon, in the way the Moon passes before the Sun in a solar eclipse.",
      sources: ["rowbotham-1881-eclipses"],
    },
    {
      text: "Rowbotham says that body is at no great distance above the Earth's surface. The chapter gives no size, height or orbit for it.",
      sources: ["rowbotham-1881-eclipses-distance"],
    },
    ...flatMapStatedClaims("lunar-eclipse"),
    ...flatMapRelatedClaims("lunar-eclipse"),
  ],
  params: [
    {
      label: "Shadow enlargement for the Earth's air",
      key: "enlargement",
      unit: "fraction of the Earth's radius",
      default: ENLARGEMENT_RANGE.default,
      min: ENLARGEMENT_RANGE.min,
      max: ENLARGEMENT_RANGE.max,
      basis: "measured",
      why: "NASA's published times use Danjon's 1%. At 0% (the bare geometric shadow) or 2% (an older convention) the contact times move by about a minute either way, so published times differ slightly depending on the convention.",
      sources: ["nasa-le-shadow"],
    },
    {
      label: "Eclipses in the catalogue",
      default: `${LUNAR_ECLIPSES.length} eclipses, ${FIRST} to ${LAST}`,
      basis: "measured",
      why: "A selection of NASA's catalogue (total and partial, recent and upcoming), with the contact times, magnitudes and shadow sizes copied from NASA's chart for each. It is not the whole catalogue.",
      sources: ["nasa-le-decade", "nasa-le-key"],
    },
    {
      label: "Radius of the Sun",
      unit: "km",
      default: SUN_RADIUS_KM,
      basis: "measured",
      why: "The Sun's volumetric mean radius, from NASA's fact sheet. It sets the width of the penumbra and the narrowing of the umbra.",
      sources: ["nasa-sun-fact"],
    },
    {
      label: "Equatorial radius of the Earth",
      unit: "km",
      default: EARTH_RADIUS_KM,
      basis: "measured",
      why: "The WGS 84 equatorial radius; the shadow starts from the Earth's disc.",
      sources: ["wgs84"],
    },
    {
      label: "Radius of the Moon",
      unit: "km",
      default: MOON_RADIUS_KM,
      basis: "measured",
      why: "The Moon's mean radius, from NASA's fact sheet. The contacts are when the Moon's edge, not its centre, meets the shadow's edge.",
      sources: ["nasa-moon-fact"],
    },
    {
      label: "Colour and brightness of totality (Danjon value)",
      default: 2,
      min: 0,
      max: 4,
      basis: "ours",
      why: `How dark and red totality looks depends on the Earth's air at that eclipse and is not predicted by the geometry, so we draw an illustration of the Danjon scale at the value you choose (2, deep red, by default). It does not change any number.`,
      sources: ["nasa-le-appearance"],
    },
    {
      label: "Observers",
      default: "Hervey Bay, London, Quito, Calgary (up to four)",
      basis: "ours",
      why: "Places chosen to be spread around the world; their coordinates are from Wikipedia. Each shows the Moon as that place sees it at the same instant.",
    },
    {
      label: "Flat model: size and path of the eclipsing body",
      default: "Not stated",
      basis: "stated-by-model",
      why: "None of the flat model's sources we found gives a size, height or path for the body that eclipses the Moon, so we draw none and add no figure of our own.",
      sources: ["fes-wiki-shadow-object", "fes-wiki-lunar-eclipse-ea", "rowbotham-1881-eclipses-distance"],
    },
    FLAT_MAP_PARAM,
    DISC_SCALE_PARAM,
  ],
  maths: {
    plain:
      "We place the shadow axis on the line from the Sun through the Earth, find how far the Moon is from that axis and how far behind the Earth it is, and compare its distance from the axis with the sizes of the two cones at that distance. The contacts are the moments those two are equal. We then project the shadow onto the Moon's disc as each observer sees it.",
    formulas: [
      DISC_SCALE_FORMULA,
      { label: "Where the Moon is in the shadow", text: "a = M · s;  ρ = | M − a s |", where: "M is the vector from the Earth's centre to the Moon, s the unit vector from the Sun through the Earth; a is how far behind the Earth the Moon is and ρ how far from the axis" },
      { label: "Size of the two cones", text: "r_u = k Re − a tan α_u;  r_p = k Re + a tan α_p", where: "sin α_u = (Rs − Re) / D, sin α_p = (Rs + Re) / D; Re the Earth's radius, Rs the Sun's, D the Earth-Sun distance; k = 1 + enlargement, 1.01 by default (Danjon)" },
      { label: "The contacts", text: "P1, P4: ρ = r_p + Rm;  U1, U4: ρ = r_u + Rm;  U2, U3: ρ = r_u − Rm", where: "Rm is the Moon's radius. Greatest eclipse is where ρ is smallest" },
      { label: "Magnitude", text: "umbral magnitude = (r_u + Rm − ρ) / (2 Rm)", where: "1 or more: the Moon is wholly inside the umbra" },
      { label: "The shadow on the Moon", text: "centre = ( (a s − M) · right, (a s − M) · up ) / Rm", where: "right and up are the axes of the picture the observer sees, the same ones the Moon's-face demo uses; the umbra's radius on the disc is r_u / Rm, about 1.37 Moon radii" },
      { label: "Selenelion", text: "apparent top of a limb = altitude of the centre + refraction + semi-diameter", where: "both must be at or above 0 while the Moon is inside the umbra; the Moon's altitude includes its parallax" },
    ],
  },
  cameras: {
    text: "Composite and sequence photographs of lunar eclipses, each credited, with the eclipse, the place and what the file page says about the sequence. Where a photograph names an eclipse and a place, the demo shows the stage the geometry gives for that eclipse next to it. They are listed below.",
    photoDemo: "lunar-eclipse",
    sources: ["nasa-le-decade"],
  },
  limits: [
    FLAT_MAP_LIMIT,
    ...flatMapLimits("lunar-eclipse"),
    DISC_SCALE_LIMIT,
    "Our contact times, computed with our shorter ephemeris, differ from NASA's published ones by up to a minute. We show NASA's times as the published ones and ours beside them.",
    "The colour and brightness of totality are not predicted: the demo draws an illustration of the Danjon scale at a value you choose.",
    "Penumbral shading on the Moon is an approximation of the fraction of the Sun's disc still visible.",
    "The highlight of the Earth's night side where the Moon is above the horizon ignores the Moon's parallax and refraction.",
    "The Earth's shadow is treated as circular on the Moon's disc; its departure from a circle is about one part in ten thousand.",
    "The selenelion places are the best our model finds on a coarse grid with a sea-level horizon and standard air; they are not predictions for a real horizon or weather, and have not yet been checked against an independent ephemeris.",
    "The flat model is drawn only as far as its sources go: no shadow is drawn, because no source we found states one. We show where the flat model's own Sun and Moon are at the published times.",
  ],
  disagreements: [
    {
      what: "The enlargement of the Earth's shadow",
      values: [
        { value: "1% (Danjon), used for NASA's published times", source: "nasa-le-shadow" },
        { value: "2% (Chauvenet), the older convention, still described on NASA's 1999 chart-key page", source: "nasa-le-key" },
      ],
      chosen: "1%",
      why: "NASA's catalogue states Danjon's rule for the published contact times, and our times match its printed ones to a minute with it. The slider covers 0% to 2%.",
    },
    {
      what: "The umbral magnitude of the 3 March 2026 eclipse",
      values: [
        { value: "1.1507 (the Five Millennium Catalog and the 2026 chart; 1.151 on NASA's Lunar Eclipses 2021-2030 page)", source: "nasa-le-decade" },
        { value: "1.156 (NASA's 'Local Circumstances for Lunar Eclipses 2026-2050' spreadsheet, a file dated 2004)", source: "nasa-le-local" },
      ],
      chosen: "1.1507",
      why: "It is the figure NASA prints on the eclipse's own chart and in the catalogue, and it agrees with the decade page. We do not know why the spreadsheet differs: our model gives 1.1498 at 1% and 1.1682 at 2%, so a different enlargement does not account for 1.156.",
    },
  ],
};
