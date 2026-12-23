// The Methods page section "The flat maps" (ARCHITECTURE 6.11): what each of the four maps is, what its sources state, what we assume, what they don't say, the module x map matrix, the two
// disagreements, and the two maps that are only described (Ferguson 1893 and the "no map" stance). Pure data; methods-render.ts prints it. Every statement of a source names a claim
// (core/flat-model-sources.ts), which the page links to; the matrix statuses come from the same table the app uses (core/flat-model-support.ts), and a test keeps the two in step.
// Wording is neutral: it says what a source states and where it is silent, never whether a map is right.
import type { FlatModelId } from "../contracts/core";
import type { FlatBody } from "../core/flat-model-support";

export const FLAT_MAPS_ID = "flat-maps";
export const FLAT_MAPS_TITLE = "The flat maps";
export const FLAT_MAPS_INTRO =
  "The flat side of every demo can be drawn on one of four maps, chosen in the Flat map setting. No source gives a complete rule for each map, so for every map and every body (Sun, Moon, stars, distances) the app does one of three things: it uses what a source states, it shows our own construction with a \"What if\" label, or it says \"This model doesn't say\" and shows no number. The globe model never reads this setting.";

/** `claim` is a claim id in core/flat-model-sources.ts; its source entry is fm-<claim id with dots as dashes>. */
export const fmRef = (claimId: string): string => `fm-${claimId.replace(/\./g, "-")}`;

export interface FlatMapBlock {
  id: FlatModelId;
  title: string;
  /** One or two plain sentences: what the map is. */
  summary: string;
  /** What a source states: one sentence each, with the claim it rests on. */
  states: readonly { text: string; claim: string }[];
  /** What we assume to draw it, one sentence each (the "What if"). */
  assumes: readonly string[];
  /** What the sources do not say. */
  silent: readonly string[];
}

export const FLAT_MAP_BLOCKS: readonly FlatMapBlock[] = Object.freeze([
  {
    id: "monopole", title: "Monopole disc",
    summary: "A disc with the North Pole at the centre and the south as a rim. This is the map every demo drew before the setting existed, and it is the default.",
    states: [
      { text: "The Earth is a disc with the North Pole at the centre and Antarctica as a wall round the known continents.", claim: "flat.mono.map" },
      { text: "The North Pole is the centre of the Earth and the South Pole is a circumference round it.", claim: "flat.mono.pole" },
      { text: "The Sun and the Moon are both about 3,000 miles above the surface, and the Sun goes once round the hub of the Earth each day.", claim: "flat.mono.sun.height" },
      { text: "The stars are about 3,100 miles above the Earth and revolve once per sidereal day.", claim: "flat.mono.stars.height" },
    ],
    assumes: [
      "The disc's scale. No source gives one, so it is the Match latitude setting (\"Disc scale (assumed)\").",
      "How far the Sun's light reaches (a lit circle of 14,153 km at k = 1, which is 9,010 km at the default Equator scale) and where the Sun is through the year. Both are labelled where they appear.",
    ],
    silent: ["The scale of the map.", "The Moon's face.", "How an eclipse happens."],
  },
  {
    id: "bipolar", title: "Bi-polar",
    summary: "Two poles, a north and a south, each with its own centre of celestial rotation. Drawn here as two discs side by side.",
    states: [
      { text: "The model has two poles and an Antarctic continent that exists in standard contexts; an ice wall still exists but is not Antarctica.", claim: "flat.bipolar.poles" },
      { text: "The model has two areas of celestial rotation over the Earth.", claim: "flat.bipolar.centres.wiki" },
      { text: "A 1918 text has stars of north declination turning round Polaris and stars of south declination round a southern centre near Sigma Octantis.", claim: "flat.bipolar.centres.stars" },
      { text: "The same text has the Sun going round the north centre for six months and the south centre for six months.", claim: "flat.bipolar.sun.circuits" },
      { text: "At the equinox the Sun's area of light makes a figure eight round the two poles.", claim: "flat.bipolar.equinox" },
    ],
    assumes: [
      "The layout: two discs side by side, one about each pole, touching at the equator. The wiki says the continental layout is unknown and its pictures are placeholders, so this is a stand-in.",
      "The stars' height (the same dome as the other maps).",
    ],
    silent: [
      "Where the Sun and the Moon are hour by hour. The app shows \"This model doesn't say\" for them.",
      "What a straight line from one disc to the other would be. The app shows \"This model doesn't say\" for it.",
      "How an eclipse happens.",
    ],
  },
  {
    id: "periodic", title: "\"Pac-Man\" rectangle",
    summary: "A rectangle whose east and west edges join, so travelling east keeps going. The idea is Darren Nesbit's, as reported; the rectangle is our reading of it.",
    states: [
      { text: "As reported, Darren Nesbit proposed that space-time wraps round, so that travelling off one side brings you back on the other.", claim: "flat.pacman.wrap" },
      { text: "As reported, in his theory celestial bodies pass from one side of the planet to the other at the horizon.", claim: "flat.pacman.teleport" },
      { text: "As reported, his own shape for the Earth is a diamond on pillars with the North and South poles in opposite corners.", claim: "flat.pacman.diamond" },
    ],
    assumes: [
      "A rectangle that wraps east to west, with the North and South Poles as its top and bottom edges. No source draws a rectangle; his shape is a diamond.",
      "The Sun, the Moon and the stars each above the point under them on the globe, drawn on the rectangle.",
    ],
    silent: ["What the top and bottom do.", "A scale for the map.", "Any rule for the Sun, the Moon or the stars.", "How an eclipse happens."],
  },
  {
    id: "plane", title: "Infinite plane",
    summary: "The monopole's known region with no rim, as a plane that goes on.",
    states: [{ text: "Some flat-Earth thought has the Earth on an infinite plane with the Sun moving overhead.", claim: "flat.plane.sentence" }],
    assumes: ["The map of the known region: the monopole's, with the rim removed and a faded, unmapped continuation.", "The Sun, the Moon and the stars each above the point under them on the globe."],
    silent: ["Whether an ice wall exists.", "What lies beyond the known region.", "Any rule for the Sun, the Moon or the stars beyond \"moving overhead\".", "How an eclipse happens."],
  },
]);

export const FLAT_MAPS_ORIGIN = {
  text: "The \"Pac-Man effect\" is Darren Nesbit's, from a talk at the first UK Flat Earth Convention in Birmingham, the weekend before 30 April 2018. The accounts we found are news reports (The Age, The Guardian); none is a transcript of the talk, so the page says \"as reported\".",
  claims: ["flat.pacman.wrap", "flat.pacman.diamond"],
} as const;

export type MatrixStatus = "stated" | "what-if" | "not-stated" | "shown";
export interface MatrixCell { status: MatrixStatus; note?: string }
export interface MatrixRow {
  label: string;
  /** The support-table body this row reads (the cell statuses must equal flat-model-support's); null for the title screen, which only shows the map. */
  body: FlatBody | null;
  cells: Readonly<Record<FlatModelId, MatrixCell>>;
}
const S = (note?: string): MatrixCell => ({ status: "stated", ...(note ? { note } : {}) });
const W = (note?: string): MatrixCell => ({ status: "what-if", ...(note ? { note } : {}) });
const N = (note?: string): MatrixCell => ({ status: "not-stated", ...(note ? { note } : {}) });

export const FLAT_MAPS_MATRIX: readonly MatrixRow[] = Object.freeze([
  { label: "Map and edges", body: "map", cells: { monopole: S("A disc with a wall round it; the scale is ours"), bipolar: W("Two discs; the wiki says the layout is unknown"), periodic: W("A wrap-around rectangle; the top and bottom are not stated"), plane: W("The known region with no rim") } },
  { label: "Flights: distances and traced figures", body: "distances", cells: { monopole: S("The straight line on the disc"), bipolar: W("A line within one disc; none between the two"), periodic: W("The shortest line, through the seam when shorter"), plane: W("The same lines as the monopole") } },
  { label: "Sun position", body: "sun", cells: { monopole: S("3,000 miles up, once round the hub each day"), bipolar: N("Six months round each centre, but no hour-by-hour rule"), periodic: W("Above the point under it on the globe"), plane: W("Above the point under it on the globe") } },
  { label: "Lit area (day and night)", body: "lit-area", cells: { monopole: W("Our assumption: 14,153 km x k, labelled"), bipolar: N("Only a figure eight at the equinox"), periodic: N(), plane: N() } },
  { label: "Moon: position and face", body: "moon", cells: { monopole: S("Position stated; the face is a what-if"), bipolar: N("Only that the same explanation applies"), periodic: W("Position by the same rule; the face is not stated"), plane: W("Position by the same rule; the face is not stated") } },
  { label: "Lunar eclipse: the shadow", body: "eclipse-shadow", cells: { monopole: N("Positions only; no shadow geometry is stated"), bipolar: N(), periodic: N("Positions only"), plane: N("Positions only") } },
  { label: "Star trails", body: "stars", cells: { monopole: S("3,100 miles up, once round the hub each sidereal day"), bipolar: S("The two centres are stated; the height is ours"), periodic: W("Above the point under each star on the globe"), plane: W("The monopole's sky unchanged") } },
  { label: "Cyclones: the cause of the spin (Demo 8)", body: "cyclone-cause", cells: { monopole: S("Stated in words by the wiki (Kelvin waves, an equatorial current); no calculation"), bipolar: N("No source gives a cause on this layout"), periodic: N("No source gives a cause on this layout"), plane: S("The same account; no calculation") } },
  { label: "Cyclones: air on a disc that is not turning", body: "air-stationary", cells: { monopole: S("The wiki says the Earth is not rotating; the air drawn is ours"), bipolar: N(), periodic: N(), plane: S("The same; the air drawn is ours") } },
  { label: "Cyclones: air on a disc that turns", body: "air-spinning", cells: { monopole: W("A disc turning about its centre; no source says it turns"), bipolar: N(), periodic: N(), plane: W("The same on the plane") } },
  { label: "Relative to\u2026: the Sun's path through the year", body: "sun-season", cells: { monopole: S("Circles round the North Pole, further out in the northern winter, between the two tropics; the size of each circuit is ours"), bipolar: N("Six months round each centre; no seasonal circuits"), periodic: W("Above the point under it on the globe"), plane: W("Above the point under it on the globe") } },
  { label: "Relative to\u2026: the tilt of the Moon's path", body: "moon-tilt", cells: { monopole: N("No tilt or nodes are stated"), bipolar: N(), periodic: N(), plane: N() } },
  { label: "Relative to\u2026: the Moon's axis", body: "moon-axis", cells: { monopole: N("No tilt of the Moon's axis is stated"), bipolar: N(), periodic: N(), plane: N() } },
  { label: "Relative to\u2026: why eclipses are rare", body: "eclipse-rarity", cells: { monopole: N("Only that the Moon is close to the ecliptic, and that eclipses are predicted from cycles"), bipolar: N(), periodic: N(), plane: N() } },
  { label: "Why things fall (Demo 9)", body: "fall-cause", cells: { monopole: S("An upward acceleration of the Earth, 9.8 m/s^2, in words; no calculation"), bipolar: S("The same account; it names no map"), periodic: S("The same account; it names no map"), plane: S("The same, and the Davis model's finite pull") } },
  { label: "Why the air stays (Demo 9)", body: "air-stays", cells: { monopole: S("Three ideas for containing it; none is chosen"), bipolar: S("The same ideas, for a finite earth"), periodic: S("The same ideas, for a finite earth"), plane: S("An infinite earth has nothing for the air to fall off") } },
  { label: "The push from a turning disc (Demo 9)", body: "spin-push", cells: { monopole: W("A disc turning about its centre; no source says it turns"), bipolar: N("No source gives a turn or a push on this layout"), periodic: N("No source gives a turn or a push on this layout"), plane: W("The same on the plane") } },
  { label: "Title screen", body: null, cells: { monopole: { status: "shown", note: "Shows the map" }, bipolar: { status: "shown", note: "Shown labelled \"What if\"" }, periodic: { status: "shown", note: "Shown labelled \"What if\"" }, plane: { status: "shown", note: "Shown labelled \"What if\"" } } },
]);
export const MATRIX_STATUS_LABEL: Readonly<Record<MatrixStatus, string>> = Object.freeze({ stated: "Stated", "what-if": "What if", "not-stated": "Doesn't say", shown: "Shown" });

export const FLAT_MAPS_DISAGREEMENTS = Object.freeze([
  {
    what: "How high the Sun is",
    values: [
      { value: "about 3,000 miles (the wiki's Monopole page)", source: fmRef("flat.mono.sun.height") },
      { value: "\"certainly not more than, about 2,700 miles\" (the 1918 bi-polar text, the author's own estimate)", source: fmRef("flat.bipolar.sun.height") },
    ],
    chosen: "about 3,000 miles on every map",
    why: "It is the figure the Society's own page states, and the other is one author's estimate. The 1918 figure is listed here and not used.",
  },
  {
    what: "The shape of the \"Pac-Man\" Earth",
    values: [
      { value: "A diamond on pillars with the poles in opposite corners (Nesbit's own shape, as reported)", source: fmRef("flat.pacman.diamond") },
      { value: "A rectangle with wrap-around east and west edges (the map this app draws)", source: fmRef("flat.pacman.wrap") },
    ],
    chosen: "a rectangle, labelled \"What if\"",
    why: "The reports give the wrap and the diamond but no way to draw the diamond with distances. The rectangle is the nearest map that wraps; nobody states it.",
  },
]);

export const DESCRIBED_ONLY = Object.freeze({
  ferguson: {
    id: "ferguson-1893",
    title: "Ferguson, 1893: \"Square and Stationary\"",
    text: "Orlando Ferguson's 1893 \"Map of the Square and Stationary Earth\" (Hot Springs, South Dakota) is a hand-coloured map of a disc centred on the North Pole, drawn in perspective on a square slab with an angel at each corner and the Sun and Moon above it. Its printed text is Scripture and an offer of a book. It gives no Sun, Moon or star heights on its face, so it is shown here as a historical map only and is not one of the selectable maps.",
    claim: "flat.ferguson.map",
    image: {
      src: "/methods/ferguson-1893.jpg",
      width: 1100,
      height: 759,
      alt: "A hand-coloured 1893 map titled Map of the Square and Stationary Earth: a world disc centred on the North Pole, drawn in perspective on a square slab, with an angel at each corner, a portrait of the author at the left and two small bodies above the centre. Scripture quotations run along the bottom.",
      credit: "Orlando Ferguson, 1893. Library of Congress, Geography and Map Division (LCCN 2011594831).",
      creditUrl: "https://www.loc.gov/item/2011594831/",
      licence: "The Library says its map-division collections are free to use and reuse unless a Rights Advisory is shown; none is shown for this map.",
      modifications: "Resized from the Library's preview and recompressed as JPEG; file metadata removed. No other changes.",
    },
  },
  noMap: {
    id: "no-map",
    title: "The \"no map\" stance",
    text: "The Flat Earth Society's own pages do not fix one map. Its FAQ calls its picture \"a proposed, but certainly not definitive, Flat Earth\", and its bi-polar page says the continental layout \"is unknown and has yet to be fully researched\". Its flights page says flight data is difficult to use to settle a layout. This app therefore offers four maps and labels what each source does and does not state. Nothing is drawn for the stance itself.",
    claims: ["flat.nomap.faq", "flat.bipolar.layout.unknown", "flat.nomap.flights"],
  },
});
