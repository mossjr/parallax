# Methods & sources: handoff

Round 3 item: the "Methods & sources" page (`/methods`). Design is ARCHITECTURE section 6.5. This file is the work list for Karan (sources), Rohan (page and build), Siddharth (tests), Kabir (tone and quotes), plus the Flight paths text, which waits for that module.

Owner of sections 1 and 2 of the page (the approach and the per-demo text): Vikram. Files already on main:

- `src/app/methods-approach.ts`: the approach (five points), intro, labels, last-reviewed date, feedback address.
- `src/demos/star-trails/methods.ts`, `sunrise-sunset/methods.ts`, `moon-face/methods.ts`: one `MethodsBlock` each.
- `src/core/ranges.ts`: the slider ranges, in one place. **Rohan: make `src/app/shared.ts`, the Moon module and the Sun module import their `min`/`max`/`step` from here** (today they are typed inline, so the page and the sliders could drift apart).
- `src/contracts/app.ts`: `MethodsBlock`, `MethodsClaim`, `MethodsParam`, `MethodsDisagreement`, `SourceEntry`, `DemoEntry.methods?`.

## 1. Karan: `src/core/sources.ts`

A `Record<SourceId, SourceEntry>`. Every id below must resolve to a real page that you have read, with its URL (https), the date read, a locator (page, chapter, section) and, where a figure is stated in words, a quotation of at most about 25 words. No figure from memory. If you cannot find a source for an id, tell me and I will delete the claim that uses it (a claim with no resolvable source does not ship). A build check (`scripts/check-methods.ts`) fails on an unresolved id, a non-https URL, or a missing `retrieved` date.

### Globe side (`side: 'globe'`)

| id | Must support | Notes |
|---|---|---|
| `meeus-aa` | Sidereal time (ch. 12), precession (ch. 21), the Sun (ch. 25), rising and setting (ch. 15), the Moon (ch. 47), the Moon's axis and position angle (ch. 53) | Jean Meeus, Astronomical Algorithms, 2nd ed., Willmann-Bell, 1998. A bookseller or publisher URL is fine; quote nothing. |
| `bsc5` | The star catalogue: 5,080 stars to V 6.0 | Hoffleit and Warren, Yale Bright Star Catalogue, 5th rev. ed. (1991). Say we used the Harvard TDC copy and why (CDS was unreachable). "Freely distributed", not "public domain". |
| `globe-sidereal-day` | The Earth turns once in a sidereal day, about 23 h 56 min | An observatory, USNO or IERS page. |
| `globe-stars-distant` | The nearest star is about 4.2 light-years away, so stellar directions are effectively fixed | A NASA or ESA page. |
| `globe-pole-altitude` | The altitude of the celestial pole equals the observer's latitude | A university astronomy page or Meeus. |
| `noaa-solar-calc` | The sunrise and sunset method and the -0.833 degree convention | NOAA GML solar calculator documentation. |
| `nasa-sun-fact` | The Sun's apparent diameter, about 0.53 degrees | NASA Sun fact sheet. |
| `nasa-moon-fact` | Moon radius 1,737.4 km, distance range, apparent diameter | NASA NSSDCA Moon fact sheet (the URL is already in `core/moon.ts`). |
| `iau-wgccre` | The Moon's pole and the 1.5424 degree tilt | IAU Working Group report on cartographic coordinates and rotational elements, or the Cassini-state reference you used. |
| `nasa-svs-4720` | The Moon texture (CGI Moon Kit, LRO) | Record the licence terms you read on the page. |
| `jpl-horizons` | Design-time check only | Cite the API manual page. |
| `iugg-mean-radius` | R = 6371.0088 km | IUGG mean radius (Moritz 1980). |
| `wgs84` | The ellipsoid, for the "spherical vs ellipsoidal distance" note | NGA or EPSG page. |
| `ourairports`, `airportia`, `airmilescalculator` | Flights data | Already cited in `flight-routes.ts` and `airports.ts`. |
| `cruise-references` | Cruise speed | Already cited in `CRUISE_REFERENCES`. |
| `air-almanac-2026` | Polaris is 0.62 degrees from the pole in 2026 | Already in your test. |

### Flat side (`side: 'flat'`): the ones that need most care

Quote accurately, with page or URL and date read. Arjun's brief names Rowbotham's *Zetetic Astronomy* (public domain), the 1892 Gleason map and the Flat Earth Society (FES) wiki.

| id | Must support | What I already know (secondary, to be checked against the primary) |
|---|---|---|
| `fes-wiki-earth-shape` | The Earth is a disc, the North Pole at the centre, Antarctica as an outer wall or ring | Wikipedia, "Modern flat Earth beliefs" says the FES model has a 150-foot ice wall at the outer edge. Find the FES wiki page itself. |
| `gleason-1892` | The disc map and its projection | Gleason's New Standard Map of the World (1892). Check whether it has true distances from the pole (our k = 1 case) or another scale, and say what you find, because Demo 4 relies on it. |
| `fes-wiki-sun` | Sun about 32 miles across, about 3,000 miles up | Wikipedia (Modern flat Earth beliefs; Samuel Shenton) and flatatlas.app give 32 miles (51 km) and 3,000 miles (4,800 km). Read the FES wiki's own page and quote it. |
| `fes-wiki-daynight` | Daylight is where the Sun's light reaches, like a spotlight | I believe the FES wiki describes this; confirm and quote, or tell me and I will remove the claim. |
| `fes-wiki-sun-bending` | The variant with a Sun height of about 6,000 miles when light bends upwards | From flatatlas.app only so far. |
| `rowbotham-1881` | Sun height about 700 miles in the third edition | From flatatlas.app only so far. Read *Zetetic Astronomy* itself (public domain) and give the chapter and page. Also whether Rowbotham gives 3,000 miles anywhere, as Wikipedia says. |
| `fes-wiki-moon` | The Moon about 32 miles across; its height | FES wiki, "several thousand miles" up (flatatlas.app); Wikipedia gives 3,000 miles. Find the exact FES statement. |
| `shenton-moon` | The Moon at 2,550 miles, 32 miles across (Samuel Shenton) | Wikipedia's Samuel Shenton article. Find the primary, or cite Wikipedia plainly as the secondary source. |
| `fes-wiki-stars` | The stars are above the disc and turn about the point over the North Pole | The old Wikipedia text mentions stars about 100 miles above the Sun and Moon, marked "citation needed", so do not use that unless you find a primary. |

Where sources differ, the page lists the range and says which we chose (`disagreements` in the demo block). The Sun and Moon ones are drafted; please confirm or correct the values.

### Questions only you can answer

1. **Align the flat defaults to the cited figures?** Arjun asks for this "if confirmed". The citations I can see give 32 miles = 51.50 km and 3,000 miles = 4,828 km (we use 52 km and 5,000 km). If you confirm them on the FES wiki itself, tell me and Arjun, and I will regenerate the golden values that depend on the Sun and Moon numbers: ARCHITECTURE 4.6 (flat sun tables), 6.3.4 (the Moon table: roll, offsets, angular sizes), your flat tests and Siddharth's baselines. Two decisions come with it, for Arjun: (a) does the star dome height follow the Sun (4,828) or stay a separate "ours" 5,000; (b) the Moon's default height: 4,828 (same as the Sun, FES) or 4,100 (Shenton)?
2. **Is there a published rule for where individual stars sit, or for which way the Moon's face points?** The star-trails and Moon texts say we found none. If you find one, tell me and I will change the text to cite it.
3. **Did Gleason's map use the same disc scale as our k = 1 case?** See above.

## 2. Rohan: the page

- Route `/methods` (also a link next to Settings on the title screen, in Credits, and in each demo panel footer). Generated from `APPROACH` and `demos[].methods()`; no hand-written copy in the page code.
- Static HTML version for search engines: `scripts/build-methods.ts` imports the same data in Node (the files are pure data) and writes `dist/methods/index.html` (and `public/methods.html` if the host needs it). Same content, no JavaScript needed to read it. Add it to the sitemap; the page may be indexed (the app is public with no-index only while Kyle said so; check with Arjun).
- Section order per Arjun: Our approach; Per demo (Star trails, Sunrise and sunset, The Moon's face, Flight paths); Sources; Found an error; Last reviewed. Each demo section uses `METHODS_SECTION_HEADINGS`. "Show the maths" is a `<details>` element. Basis labels come from `BASIS_LABELS` as small tags beside each parameter.
- Sources section: group by `side` (globe, flat, observations, tools), each with title, author, year, URL, "read on", locator and licence. A source appears once, with "used in:" links back to the demos that cite it.
- Photographs: for each demo, the credited photo list from `photos.json` filtered by `photoDemo`. No new data.
- Text only through `textContent` or an escaping template. URLs only if `https:`.

## 3. Siddharth: tests

1. Every `SourceId` used anywhere resolves in `sources.ts`; every URL is https; every `retrieved` is a valid date.
2. Every link on the built page returns 200 (a script run on demand, not in the unit tests; network).
3. **Every number on the page matches the app.** For each `MethodsParam` with a `key`, compare `default`, `min`, `max` with the panel control's `value`, `min`, `max` built by `buildPanel` (they now come from the same constants, so this guards against someone typing a number again). Also compare `default` with `DEFAULT_FLAT_PARAMS`/`DEFAULT_MOON_PARAMS`.
4. No claim without a source (`sources.length >= 1`); no `disagreements` value without a source.
5. `METHODS_LAST_REVIEWED` is not older than the newest commit touching a methods file (fail with a clear message).
6. Static HTML and in-app route contain the same section headings and parameter rows.

## 4. Kabir: copyright and tone

Short quotations only (about 25 words), attributed, with the source link; no copying of whole passages from the FES wiki, Rowbotham or Wikipedia. Tone read: neutral, plain, no mockery, no "wrong", "myth" or "debunk", no judging a source's reliability beyond saying whether it is primary or secondary.

## 5. Flight paths: text for `src/demos/flight-paths/methods.ts`

Rohan adds this file when the demo lands (it needs `src/core/flights.ts` from the `core` branch). All numbers read from the same constants as the app: `MATCH_LAT_DEFAULT_DEG`, `MATCH_LAT_MAX_DEG`, `MATCH_LAT_MIN_DEG`, `CRUISE_SPEED_KMH_DEFAULT/MIN/MAX`, `EARTH_RADIUS_KM`. Wording, ready to paste:

```ts
import type { MethodsBlock } from "../../contracts/app";
import { EARTH_RADIUS_KM } from "../../core/geo";
import { CRUISE_SPEED_KMH_DEFAULT, CRUISE_SPEED_KMH_MAX, CRUISE_SPEED_KMH_MIN, MATCH_LAT_DEFAULT_DEG, MATCH_LAT_MAX_DEG, MATCH_LAT_MIN_DEG } from "../../core/flights";

export const methods: MethodsBlock = {
  demoId: "flight-paths",
  summary:
    "This demo draws a flight between two airports on both models and compares the distance, the time at a cruising speed, and the speed each model would need to match the time airlines schedule. A red circle shows where the two models' circumferences are made equal.",
  globe: [
    { text: "The Earth is very nearly a sphere, with a mean radius of 6,371.0088 km. The shortest path between two places is the great circle through them.", sources: ["iugg-mean-radius"] },
    { text: "The real Earth is slightly flattened, so distances measured on its ellipsoid differ from the spherical figure by up to about 0.3%.", sources: ["wgs84"] },
  ],
  flat: [
    { text: "The Earth is a disc centred on the North Pole. The standard map of it is an azimuthal equidistant projection from the pole, as in Gleason's 1892 map. On a flat disc the shortest path between two places is a straight line.", sources: ["gleason-1892", "fes-wiki-earth-shape"] },
  ],
  params: [
    { label: "Matching latitude (the red circle)", unit: "°", default: MATCH_LAT_DEFAULT_DEG, min: MATCH_LAT_MIN_DEG, max: MATCH_LAT_MAX_DEG, basis: "ours",
      why: "The flat model does not say how big its disc is, so we let you choose the circle of latitude whose circumference is the same on both models. The default is the equator, 40,030 km on both. Drag it north and the disc grows towards the standard map; drag it south and the disc shrinks. Every flat-model distance on this page scales with it." },
    { label: "Cruise speed", unit: "km/h", default: CRUISE_SPEED_KMH_DEFAULT, min: CRUISE_SPEED_KMH_MIN, max: CRUISE_SPEED_KMH_MAX, basis: "measured",
      why: "A modern wide-body airliner cruises at about Mach 0.85, roughly 900 km/h at flight altitude. It sets the time each model needs for its own distance.", sources: ["cruise-references"] },
    { label: "Scheduled and typical times", default: "From the route's source page", basis: "measured",
      why: "Each route's scheduled time and typical recent time come from a public flight-information site, shown with its link and the date we read it. They are a snapshot and change from day to day.", sources: ["airportia"] },
    { label: "Airports", default: "Large and medium airports with scheduled service", basis: "measured", why: "From the OurAirports public-domain data set.", sources: ["ourairports"] },
  ],
  maths: {
    plain:
      "On the globe we measure the great-circle distance. On the disc we place each airport at its distance from the pole, scaled so the matching circle has the same circumference on both models, and measure the straight line between them. Time at cruise is distance divided by speed. The speed a model needs to match a published time is its distance divided by that time.",
    formulas: [
      { label: "Disc scale", text: "k = sin(c₀) / c₀", where: "c₀ is the colatitude of the matching circle in radians. k is 1 at the North Pole and 2/π at the equator" },
      { label: "Place on the disc", text: "radius = k · R · c;  direction = longitude", where: "c is the colatitude of the place and R the Earth's radius" },
      { label: "Flat distance", text: "d = |P₁ − P₂|", where: "the straight line between the two places on the disc; it scales exactly with k" },
      { label: "Globe distance", text: "d = R · acos( sin φ₁ sin φ₂ + cos φ₁ cos φ₂ cos Δλ )" },
      { label: "Speed needed", text: "v = d / t", where: "t is the scheduled or typical time" },
      { label: "Where flat equals globe, for one route", text: "k* = globe distance / flat distance at k = 1", where: "then the matching latitude follows from k = sin c₀ / c₀" },
    ],
  },
  cameras: {
    text: "For flights, the record we show is what airlines publish and what recent flights took. These are times from schedules and flight-tracking sites, not photographs. Each has its source and the date we read it.",
    photoDemo: null,
  },
  limits: [
    "Winds, air routes, taxiing, holding and traffic are not modelled. Scheduled and typical times include them; neither model does.",
    "The speeds shown are distance divided by time, not measured speeds.",
    "Real flights do not follow great circles exactly. We draw the shortest path on each model, not the path flown.",
    "Scheduled and typical times are a snapshot from third-party sites and change; the card shows the source and the date we read it.",
    "Spherical distances can differ from ellipsoidal ones by up to about 0.3%.",
    "The matching latitude is our own control, not part of either model. The slider stops at the limits shown because the disc shrinks towards a point beyond them.",
  ],
};
```

Open item for the Flight paths text: confirm `fes-wiki-earth-shape` and `gleason-1892` support "azimuthal equidistant from the pole" (Karan, above).

## 6. Over the horizon: text for `src/demos/over-the-horizon/methods.ts`

Same rules; numbers from `core/horizon.ts` constants (`EARTH_RADIUS_M`, `REFRACTION_PRESETS`, `EYE_RESOLUTION_ARCMIN`) and `core/ranges.ts` once Karan adds the eye height, distance, wave and Earth radius ranges there. Source ids needed beyond the list above: `refraction-coefficient` (0.13, 0.143 and what k means), `radio-4-3-earth` (0.25), `eye-resolution` (1 arcminute), `metabunk-curve-calculator` / `bislin-curve-calculator` (cross-check), `fes-wiki-horizon` (what the flat model says the horizon is and why distant ships disappear), and one per object dimension.

```ts
export const methods: MethodsBlock = {
  demoId: "over-the-horizon",
  summary:
    "This demo puts an observer at an eye height over calm water and a target at a distance, and shows what each model says the observer sees. There is no place on Earth here, only the geometry. You can zoom in with a telephoto lens, change the amount the air bends light, and sail the target away.",
  globe: [
    { text: "The Earth is very nearly a sphere of radius 6,371 km. The water curves away below the observer, so the horizon is a circle at a distance of about 3.57 km times the square root of the eye height in metres, and the part of a distant object below the line of sight is hidden.", sources: ["iugg-mean-radius"] },
    { text: "Air bends light slightly towards the ground. This is described by a coefficient k, about 0.13 on average, which makes the Earth behave as if its radius were R / (1 − k) for straight light.", sources: ["refraction-coefficient"] },
  ],
  flat: [
    { text: "The water is a flat plane. Light travels in straight lines, so there is no horizon distance: the water meets the sky at eye level, and a distant object looks smaller with distance because of perspective until it is too small to see.", sources: ["fes-wiki-horizon"] },
  ],
  params: [
    { label: "Eye height", unit: "m", default: 2, basis: "ours", why: "About a standing person's eye height, rounded. Range 0.5 m to 1,000 m. The horizon distance grows with its square root." },
    { label: "Distance to the target (along the water)", unit: "km", default: 20, basis: "ours", why: "Range 0.1 km to 200 km." },
    { label: "Refraction coefficient k", default: 1 / 7, basis: "measured", why: "The standard value (7/6 Earth). Presets: none 0, surveyors' 0.13, standard 1/7, sea level 0.17, and a strong 0.25 that is our own illustration; or your own. Applied to the globe view only. Mirages and ducting are not modelled.", sources: ["refraction-coefficient", "radio-4-3-earth"] },
    { label: "Earth radius", unit: "km", default: "6,371.0088", basis: "measured", why: "The IUGG mean radius. Adjustable, so you can try another size.", sources: ["iugg-mean-radius"] },
    { label: "Wave height", unit: "m", default: 0, basis: "ours", why: "Raises the waterline of both models by half the wave height and ripples the water. A simplification." },
    { label: "What the unaided eye can resolve", unit: "arcminutes", default: 1, basis: "measured", why: "About one arcminute for normal vision. A camera lens has no such limit until its pixel size.", sources: ["eye-resolution"] },
  ],
  maths: {
    plain:
      "We treat light as straight and give the globe a slightly larger radius to stand for the bending of light. The observer's horizon is where the line of sight just grazes the water; a target beyond it is hidden up to the height where that line reaches it. On the flat plane nothing is hidden, and the target simply shrinks with distance. All positions are computed in double precision relative to the observer's eye, so the millimetre-sized effects at short range and the kilometre-sized effects at long range are both exact.",
    formulas: [
      { label: "Effective radius", text: "R′ = R / (1 − k)" },
      { label: "Horizon distance", text: "d_h = √(2 R′ h + h²)", where: "h is the eye height" },
      { label: "Horizon dip", text: "α = acos( R′ / (R′ + h) )" },
      { label: "Hidden height at distance d", text: "hidden = R′ ( sec(x) − 1 ),  x = d / R′ − α  (0 if x ≤ 0)", where: "about (d − d_h)² / (2 R′) for small x" },
      { label: "Flat: apparent height", text: "angle = atan( (H − h) / d ) − ( −atan( h / d ) )", where: "H is the target's height" },
    ],
  },
  cameras: {
    text: "Photographs of ships and skylines seen across water, each credited, with the eye height, distance and lens where the photographer or the file page states them. Where they do, we show what each model predicts for that setup.",
    photoDemo: "over-the-horizon",
  },
  limits: [
    "The water is calm and the air is clear. Haze, mirages and ducting, where layers of air bend light much more than the average, are not modelled.",
    "A single refraction coefficient is used for the whole line of sight; in real air it changes with height and temperature.",
    "The flat view uses straight light. We did not apply refraction to it because the flat model states no rule for it; applying the same bending to a flat plane would put the horizon where a horizontal ray meets the water (about 13 km for a 1.7 m eye at k = 0.13).",
    "The globe is a sphere of one radius; we do not model its slight flattening, which changes distances by up to about 0.3%.",
    "Objects are simple shapes built from their published dimensions, not detailed models.",
    "Waves are a simplification: the sea is treated as a surface one crest height higher everywhere, which changes the globe view only.",
  ],
};
```

