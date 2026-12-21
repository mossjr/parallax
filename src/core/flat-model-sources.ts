// The flat-model selector's sources and claims (ARCHITECTURE 6.11; research in docs/FLAT-MODELS-RESEARCH.md). Every quote is under 25 words and was found in the page text by a script on 2026-12-21.
// Only types are imported from sources.ts (erased at build time), so there is no import cycle. The claims are what the Methods page prints and what flatSupport() cites: a "stated" cell in
// the support matrix has to name a claim here (flat-models.test.ts fails otherwise). Pages a script cannot read (a news site that refuses scripts) carry scriptCheck: false and were read by hand.
import type { Claim, Source } from "./sources";

const R = "2026-12-21";
const wiki = (id: string, title: string, rev: string, url: string, note?: string): Source => ({
  id, side: "flat", kind: "web-page", title, author: "The Flat Earth Wiki (Flat Earth Society)", year: rev, url, retrieved: R, read: "page", ...(note ? { note } : {}),
});

export const FLAT_MODEL_SOURCES: readonly Source[] = Object.freeze([
  wiki("fm-tfes-earth", "Earth", "page revision 18608", "https://wiki.tfes.org/Earth", "Three sentences on the Monopole model."),
  wiki("fm-tfes-faq", "Flat Earth: Frequently Asked Questions", "n.d.", "https://wiki.tfes.org/Flat_Earth_-_Frequently_Asked_Questions", "Says its picture is \"proposed, but certainly not definitive\", and names the infinite plane as one of the other theories."),
  wiki("fm-tfes-stars", "Stars", "page revision 18656", "https://wiki.tfes.org/Stars"),
  wiki("fm-tfes-bipolar", "Bi-Polar Model", "page revision 18701", "https://wiki.tfes.org/Bi-Polar_Model", "The page says the continental layout is unknown; its pictures are placeholders."),
  wiki("fm-tfes-southrot", "Southern Celestial Rotation", "page revision 18680", "https://wiki.tfes.org/Southern_Celestial_Rotation"),
  wiki("fm-tfes-flights", "Issues in Flight Analysis", "n.d.", "https://wiki.tfes.org/Issues_in_Flight_Analysis"),
  {
    id: "fm-zetetes-1918", side: "flat", kind: "book", title: "The Sea-Earth Globe and its Monstrous Hypothetical Motions (Part II of \"Is the Earth a Whirling Globe?\"), section \"Two Poles\", Fig. 25",
    author: "Albert Smith (\"Zetetes\")", year: "1918", url: "https://library.tfes.org/library/Sea-Earth%20Globe.pdf", retrieved: R, read: "page", licence: "Published 1918; hosted by the Flat Earth Society library",
    note: "A PDF, so the link check cannot read the quotes; read by hand. The primary bi-polar text.",
  },
  {
    id: "fm-nesbit-age", side: "flat", kind: "web-page", title: "Report on the first UK Flat Earth Convention, Birmingham", author: "Wil Crisp, The Age / Sydney Morning Herald", year: "30 April 2018",
    url: "https://www.smh.com.au/world/europe/flat-earth-conspiracy-theorists-convinced-the-idea-of-a-round-world-is-fake-news-20180430-p4zcgu.html", retrieved: R, read: "page",
    note: "A news report of the convention, the first account of Darren Nesbit's \"Pac-Man effect\"; the article's headline is not reproduced. The quotes are the reporter's, not a transcript of the talk.",
  },
  {
    id: "fm-nesbit-guardian", side: "flat", kind: "web-page", title: "Notes from a Flat Earth conference", author: "Michael Marshall, The Guardian", year: "2 May 2018",
    url: "https://www.theguardian.com/science/blog/2018/may/02/the-universe-is-an-egg-and-the-moon-isnt-real-notes-from-a-flat-earth-conference", retrieved: R, read: "page", note: "A second report of the same talk; the article's headline is not reproduced.",
  },
  {
    id: "fm-ferguson-1893", side: "flat", kind: "map", title: "Map of the square and stationary earth: four hundred passages in the Bible that condemn the Globe Theory, or the Flying Earth, and none sustain it", author: "Orlando Ferguson",
    year: "1893", url: "https://www.loc.gov/item/2011594831/", retrieved: R, read: "page", licence: "Library of Congress: free to use and reuse unless a Rights Advisory is present (none shown)", note: "Library of Congress, Geography and Map Division, call number G3201.A67 1893 .F4.",
  },
]);

export const FLAT_MODEL_CLAIMS: readonly Claim[] = Object.freeze([
  /* ---- Monopole ---- */
  { id: "flat.mono.map", side: "flat", demos: ["all"], text: "The Monopole model: a disc with the North Pole at the centre and Antarctica as a wall round the known continents.", sourceIds: ["fm-tfes-faq"], quote: "a disk with the North Pole in the center and Antarctica as a wall surrounding the known continents", locator: "What does the Earth look like?" },
  { id: "flat.mono.pole", side: "flat", demos: ["all"], text: "In the Monopole model the North Pole is the centre of the Earth and the South Pole is a circumference round it.", sourceIds: ["fm-tfes-earth"], quote: "the North Pole is the center of the earth, and South Pole is a circumference around it", locator: "Earth" },
  { id: "flat.mono.sun.height", side: "flat", demos: ["all"], text: "The Sun and the Moon are both about 3,000 miles above the surface.", value: 3000, unit: "mi", sourceIds: ["fm-tfes-earth"], quote: "The sun and the moon are both located circa 3,000 miles above earth's surface", locator: "Earth" },
  { id: "flat.mono.sun.rotation", side: "flat", demos: ["all"], text: "The Sun goes once round the hub of the Earth each day.", sourceIds: ["fm-tfes-earth"], quote: "The sun rotates once around the hub of the earth per day, creating day and night", locator: "Earth" },
  { id: "flat.mono.stars.height", side: "flat", demos: ["all"], text: "The stars are about 3,100 miles above the Earth.", value: 3100, unit: "mi", sourceIds: ["fm-tfes-earth"], quote: "The stars are small astronomical bodies located circa 3,100 miles above earth", locator: "Earth" },
  { id: "flat.mono.stars.rate", side: "flat", demos: ["all"], text: "The stars revolve above the Earth once per sidereal day.", sourceIds: ["fm-tfes-stars"], quote: "The stars revolve above the Earth at the rate of the Sidereal Day", locator: "Stars" },
  { id: "flat.nomap.faq", side: "flat", demos: ["all"], text: "The Society's own picture of the flat Earth is described as proposed, not definitive.", sourceIds: ["fm-tfes-faq"], quote: "a proposed, but certainly not definitive, Flat Earth", locator: "What does the Earth look like?" },
  { id: "flat.nomap.flights", side: "flat", demos: ["all"], text: "The wiki says flight data cannot settle which flat model's layout is right.", sourceIds: ["fm-tfes-flights"], quote: "it is difficult to utilize the flights in any certain way in investigation of the Flat Earth geographic models in discussion", locator: "Issues in Flight Analysis" },

  /* ---- Bi-polar ---- */
  { id: "flat.bipolar.poles", side: "flat", demos: ["all"], text: "The Bi-Polar model has two poles and an Antarctic continent that exists in standard contexts.", sourceIds: ["fm-tfes-bipolar"], quote: "This model features two poles and an Antarctic continent which exists in standard contexts", locator: "Bi-Polar Model" },
  { id: "flat.bipolar.icewall", side: "flat", demos: ["all"], text: "An ice wall still exists in the Bi-Polar model, but it is not Antarctica.", sourceIds: ["fm-tfes-bipolar"], quote: "An 'Ice Wall' still exists in this model, but it is not Antarctica", locator: "Bi-Polar Model" },
  { id: "flat.bipolar.layout.unknown", side: "flat", demos: ["all"], text: "The wiki says the continental layout of the Bi-Polar map is unknown.", sourceIds: ["fm-tfes-bipolar"], quote: "The continental layout is unknown and has yet to be fully researched", locator: "Maps" },
  { id: "flat.bipolar.centres.wiki", side: "flat", demos: ["all"], text: "The Bi-Polar model has two areas of celestial rotation over the Earth.", sourceIds: ["fm-tfes-southrot"], quote: "there are two areas of celestial rotation over the Earth", locator: "Southern Celestial Rotation" },
  { id: "flat.bipolar.centres.stars", side: "flat", demos: ["all"], text: "In the 1918 text, stars of south declination go round a southern centre near Sigma Octantis, and those of north declination round Polaris.", sourceIds: ["fm-zetetes-1918"], quote: "stars with south declination around a southern centre near Sigma Octantis", locator: "Two Poles", scriptCheck: false },
  { id: "flat.bipolar.sun.circuits", side: "flat", demos: ["all"], text: "In the 1918 text the Sun goes round the north centre for six months and the south centre for six months.", sourceIds: ["fm-zetetes-1918"], quote: "the sun daily revolves around the north centre for six months, then it crosses into the south circuit for six months", locator: "Two Poles", scriptCheck: false },
  { id: "flat.bipolar.sun.height", side: "flat", demos: ["all"], text: "The 1918 text puts the Sun at not more than about 2,700 miles above the Earth.", value: 2700, unit: "mi", sourceIds: ["fm-zetetes-1918"], quote: "certainly not more than, about 2,700 miles", locator: "The Sun's Distance and Focussed Image", scriptCheck: false },
  { id: "flat.bipolar.equinox", side: "flat", demos: ["all"], text: "At the equinox the Sun's area of light makes a figure eight round the two poles.", sourceIds: ["fm-tfes-bipolar"], quote: "makes a figure eight around the model", locator: "Eastward Sunrise" },

  /* ---- "Pac-Man" ---- */
  { id: "flat.pacman.wrap", side: "flat", demos: ["all"], text: "Darren Nesbit, as reported, proposed that space-time wraps round, so that travelling off one side brings you back on the other (the \"Pac-Man effect\").", sourceIds: ["fm-nesbit-age"], quote: "space-time wraps around and we get a Pac-Man effect", locator: "first UK Flat Earth Convention report", scriptCheck: false },
  { id: "flat.pacman.teleport", side: "flat", demos: ["all"], text: "As reported, in his theory celestial bodies pass from one side of the planet to the other at the horizon.", sourceIds: ["fm-nesbit-age"], quote: "celestial bodies are able to teleport from one side of the planet to the other when they reach the horizon", locator: "first UK Flat Earth Convention report", scriptCheck: false },
  { id: "flat.pacman.diamond", side: "flat", demos: ["all"], text: "As reported, his own shape for the Earth is a diamond on pillars with the North and South poles in opposite corners.", sourceIds: ["fm-nesbit-age", "fm-nesbit-guardian"], quote: "supported by pillars and shaped like a diamond, with the North and South poles in opposite corners", locator: "first UK Flat Earth Convention report", scriptCheck: false },

  /* ---- Infinite plane ---- */
  { id: "flat.plane.sentence", side: "flat", demos: ["all"], text: "Some flat-Earth thought has the Earth on an infinite plane with the Sun moving overhead.", sourceIds: ["fm-tfes-faq"], quote: "the Earth sits on an infinite plane, with the sun moving overhead", locator: "Physics and Cosmology" },

  /* ---- Ferguson 1893 (Methods page only) ---- */
  { id: "flat.ferguson.map", side: "flat", demos: ["all"], text: "Orlando Ferguson's 1893 map of the \"square and stationary earth\", published in Hot Springs, South Dakota.", sourceIds: ["fm-ferguson-1893"], quote: "four hundred passages in the Bible that condemn the Globe Theory", locator: "Library of Congress catalogue record" },
]);
