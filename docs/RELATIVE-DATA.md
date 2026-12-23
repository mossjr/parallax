# Relative to... (Demo 10): the data and the core (Karan)

Code: `src/core/relative.ts` (pure; no three, no DOM), sources `src/core/relative-sources.ts` (claims `rel.*`), the flat cells in `src/core/flat-model-support.ts` (module `relative`), the Methods block `src/demos/relative/methods.ts` (written, **not yet registered**: see section 7).
Tests: `tests/relative.test.ts` (69), `relative-flat.test.ts` (8), `relative-methods.test.ts` (7). Fixtures: `tests/fixtures/relative-horizons.json` (JPL Horizons), `relative-eclipses.json` (NASA catalogue), `relative-usno.json` (Naval Observatory equinoxes, solstices, apsides 2024-2028). Read 2026-12-23.
Plan: `docs/NEXT-DEMO-10.md`. Architecture (Vikram): ARCHITECTURE 6.14.

## 1. The idea in the code

One set of positions, five cameras. Everything is computed once in **ECL** (Vikram's 6.14.2: the ecliptic of date, x to the March equinox, z to the ecliptic's north, centre the Sun; km), from the Sun and Moon series the other demos use (`astro.ts`, `moon.ts`). A **frame** is a rotation of ECL and a shift of origin (`FrameBasis`), so the angle between two directions is the same number in every frame. `tests/relative.test.ts` checks that for 12 angles, 8 instants, 5 places, all 5 frames, to 1e-9 degrees.

| Frame | Origin | Axes | What it shows |
|---|---|---|---|
| `stars` | Earth's centre | ECL (fixed among the stars) | the Sun goes round the Earth once a year along the ecliptic |
| `sun` | the Sun | ECL | the Earth goes round; the axis keeps its direction; the lean toward the Sun is the declination |
| `earth` | Earth's centre | z = axis, x = Greenwich meridian (turns with the ground) | the sky turns once a day |
| `you` | the observer | east, north, up | the sky dome; heights and azimuths |
| `moon` | the Moon | z = lunar north, x = toward the Earth's mean position | the Earth hangs almost still (libration up to about 10 degrees) |

## 2. API (`src/core/relative.ts`)

| Function | Gives |
|---|---|
| `sceneAt(epochMs, obs, frame)` | positions (km) of the Sun, Earth, Moon and observer, and unit directions of the Earth's axis, the ecliptic's axis, the Moon's axis, the Moon's orbit axis and the observer's up/east/north, **in that frame's coordinates**. Also the frame's basis in G |
| `sceneInEcl`, `bodiesAt`, `observerFrame`, `frameBasis`, `pointInFrame`, `directionInFrame`, `pointFromFrame` | the pieces: Rohan can ease the camera by interpolating two bases |
| `angles(epochMs, place?)` | the nine arcs of 6.14.4: `earth-axial-tilt`, `ecliptic-equator`, `moon-orbit-ecliptic`, `sun-node`, `moon-orbit-equator` (mean), `moon-orbit-equator-true`, `moon-axis`, `sun-declination`, and `noon-sun-height` (only when a place is given). Each has `degrees`, `a` and `b` (unit vectors in ECL: apply `directionInFrame` to draw in a frame; `degrees` is exactly the angle between them), where to draw it (`origin`, `at`), `needsPlace`, the claim ids, and one plain sentence |
| `relativeReadouts(epochMs, obs)` | obliquity, declination, noon height of the Sun (`noon`: by search, and by the formula, with the bearing), the year's noon-height range at that latitude, the Sun's distance, days from perihelion and the year's two dates, eccentricity, the Moon's orbit to the equator now, node longitude, phase of the 18.6-year cycle, Sun-to-node distance, libration |
| `sunState`, `moonState`, `apsides(year)`, `perihelionNear`, `orbitEllipse`, `seasonInstants(year)` (Meeus ch. 27, within 2 minutes of the Naval Observatory), `noonAltitudeAt(obs, epochMs)`, `noonAltitudeDeg(lat, dec)`, `nodeCycle`, `eclipseMargin` | the building blocks |
| `syzygies(fromMs, toMs)` | every new and full moon, with the Moon's ecliptic latitude, the Sun's distance from the node and `chance` (`certain` / `possible` / `none`) for the "why not every month" preset |
| `earthInMoonSky(epochMs)`, `moonFrameAxes`, `moonAxis`, `moonOrbitNormal`, `orbitToEquatorDeg` | the Moon's frame and tilt |
| `TIME_SPANS` | the scrubber's three spans: a day, a tropical year, one turn of the nodes (18.61 years) |
| `TRUE_SCALE` | sizes and distances in km for the True scale switch, and the ratios (Sun 109.2 Earths wide, 23,481 Earth radii away; Moon 60.3 Earth radii away, 0.2727 Earths wide) |
| `RELATIVE_CONSTANTS`, `RELATIVE_FRAMES` | the stated figures; the frames' "holds still" and "you see" sentences from the brief |

Moon changes: `moon.ts` gains one export, `moonEclipticOf(epochMs)` (ecliptic longitude and latitude, distance, mean longitude, node, true obliquity). Nothing else in it changed.

## 3. The figures and where they come from

Every row has a claim in `relative-sources.ts` (quote, locator, the page's date); `scripts/check-sources.ts` re-opens each page and found every quote except the two PDF ones, which were read by hand.

| Figure | Value | Claim | Source |
|---|---|---|---|
| Earth's axial tilt (obliquity) | 23.44 degrees; 84381.406" at J2000.0, falling 46.836769" a century (IAU 2006) | `rel.obliquity.nasa`, `rel.obliquity.iau` | NASA Earth fact sheet; USNO Circular 179, Table 5.1 and formula 5.12 (PDF, by hand) |
| Precession of the axis | 5028.796195" a century, once round in about 25,770 years | `rel.precession` | USNO Circular 179, Table 5.1 (PDF, by hand) |
| Eccentricity | 0.0167 | `rel.earth.ecc` | NASA Earth fact sheet |
| Perihelion, aphelion | 2026: 3 Jan 17:15 UT, 6 Jul 17:30. 2027: 3 Jan 02:33, 5 Jul 05:06 | `rel.perihelion.2026`, `.2027` | USNO Astronomical Applications API |
| Tropical year | 365.242 days | `rel.year.tropical` | NASA Earth fact sheet |
| Astronomical unit | exactly 149,597,870,700 m | `rel.au` | IAU 2012 Resolution B2 |
| Sun / Earth width | 695,700 km / 6,371 km = 109.2 | `rel.sun.ratio` | NASA Sun fact sheet |
| Moon's orbit to the ecliptic | 5.145 degrees (mean) | `rel.moon.incl` | NASA Moon fact sheet |
| Moon's orbit to the equator | 18.28 to 28.58 degrees | `rel.moon.equator`, `rel.moon.standstill` | NASA Moon fact sheet; Wikipedia *Moon* (oldid 1392864377) |
| Node's turn | 18.6 years = 6,793.48 days (against the stars); 18.61 years (against the equinox) | `rel.moon.node`, `rel.moon.node.wp` | NASA eclipse pages (Espenak); Wikipedia *Moon* |
| Moon's axis | 1.5424 degrees to the ecliptic; 6.687 to its orbit (NASA: 6.68) | `rel.moon.axis`, `rel.moon.axis.orbit` | Wikipedia *Moon* infobox; NASA Moon fact sheet |
| Tidal locking | rotation 655.720 h = orbit 27.3217 d | `rel.moon.locked`, `.rotation`, `.period` | Wikipedia *Moon*; NASA Moon fact sheet |
| Why not every month | the tilt of the Moon's orbit | `rel.eclipse.tilt` | NASA Science, *The Moon & Eclipses* |
| Eclipse limit | Sun within about 17 degrees of a node (15.39 to 18.59 at new moon); zone 34 degrees wide, crossed in 34.5 days; 4 to 7 eclipses a year | `rel.eclipse.limit`, `.season`, `.count` | NASA eclipse pages |
| Noon height of the Sun | 90 degrees - |latitude - declination| | `rel.noon` | Meeus, formula 13.6 with H = 0 (book, by hand) |
| The Sun and Moon positions | Meeus ch. 25 and 47; the Moon's axis ch. 53 | `rel.method` | Meeus (book) |

### Where figures disagree (listed on the Methods page)

- **Node period.** 18.61 years (against the equinox; Meeus, Wikipedia) or 6,793.48 days = 18.60 years (against the stars; NASA). The same motion counted from a point that itself moves by the precession: 1 / (1/18.613 + 1/25,771.6) years = 18.5997 years = 6,793.5 days, a test.
- **The tilt.** NASA 23.44; IAU 2006 23.4393 at J2000 and 23.4376 in December 2026. The scene uses the IAU value for the date plus the nutation the Sun and Moon series already use.
- **The Moon's axis to its orbit.** 6.68 (NASA) against 6.687 (Wikipedia). 5.145 + 1.5424 = 6.6874: the ecliptic's axis, the orbit's axis and the Moon's axis lie in one plane (a Cassini state), which the code builds in; a test checks it. The two published numbers are the same, rounded.
- **Perihelion and aphelion.** The Sun's distance in the series gives 3 Jan 18:10 and 5 Jul 09:17 for 2026 (USNO 17:15 and 6 Jul 17:30), and 4 Jan 00:24 for 2027 (USNO 02:33 on the 3rd): up to 1.3 days off. The Methods page quotes USNO's dates; the demo's own are used only to place the dot on the orbit.

## 4. What was checked, by routes that do not share the code

- **JPL Horizons (DE441), 16 instants through 2026** (`relative-horizons.json`): the Moon's ecliptic longitude within 0.002 degrees, latitude 0.001, right ascension 0.002, declination 0.001, distance within 42 km; the Sun's longitude within 0.009, declination 0.004. The tests allow 0.003, 0.002, 0.003, 0.002 and 100 km for the Moon, 0.01 and 0.005 for the Sun.
- **Libration** (the Earth's place in the Moon's sky, from the Moon frame) against Horizons' sub-Earth longitude and latitude: within 0.22 degrees (longitude) and 0.04 (latitude) on all 16. The model turns the Moon steadily at its mean rate; Horizons adds the physical libration and uses the IAU frame, which is the whole of the difference. The libration reaches 7.8 degrees in longitude and 6.85 in latitude over almost three years.
- **The standstills.** Horizons' declination of the Moon each day of 5 Jan to 12 Feb 2025 and 1 May to 8 Jun 2034 (39 days each) against the code: within 0.001 degrees every day. The extremes are 28.60 degrees in 2025 and 18.40 in 2034; NASA's range is 28.58 and 18.28; the obliquity plus and minus 5.145 is 28.58 and 18.29. The real extremes sit about 0.02 and 0.1 degrees past those because the real inclination wobbles by about 0.15.
- **Eclipses.** NASA's catalogue 2021 to 2030: all 22 solar and 22 lunar eclipses are flagged new and full moons (`certain` or `possible`), to within 20 minutes of the time NASA gives; nothing flagged `certain` is missing from the catalogue; one extra new moon (30 May 2022, 17.4 degrees from the node) is flagged `possible`, which is what NASA's 15.39 to 18.59 band means. Every year has 4 to 6 flagged (NASA: four to seven). 2026: exactly new moons 17 Feb and 12 Aug and full moons 3 Mar and 28 Aug.
- **The noon Sun.** The highest Sun of the day, found by search on the sky code, against 90 - |lat - dec| (declination at that moment) in five places across the year: within 0.01 degrees; past the zenith the height is 180 minus the formula.
- **The You frame** against the sky code: the Sun's altitude within 0.01 degrees and azimuth within 0.02 (the Sun's parallax is 0.002); the Moon's height equals the geocentric height less the parallax R/d x cos(height) within 0.03.
- **The Earth frame**: the observer's coordinates are (R cos lat cos lon, R cos lat sin lon, R sin lat), and the Sun's longitude in the frame is the subsolar longitude, within 0.004.
- **The frames**: the Sun frame's axis lean is the declination (to 0.003 degrees, 24 instants; plus 23.44, minus 23.44 at the solstices, 0 at the equinoxes); the axis moves under 0.01 degrees in a year; the Moon frame keeps the Earth within 10.5 degrees of +x, while the Sun goes round the Moon's sky once in 29.53 days.
- **Light**: five frames, eight arcs and readouts in under 100 ms (about 1 ms); a year of new and full moons in about 25 ms.

## 5. The flat sources (neutral; R1 and R2 rules)

New cells in module `relative`, on all four maps (`flat-model-support.ts`). **Stated** only with a claim id and a quote; our part is named.

| Cell | Monopole | Bi-polar | Wrap-around rectangle | Infinite plane |
|---|---|---|---|---|
| `sun-season` (the Sun's circuits through the year) | **Stated**: "The Sun moves in circles around the North Pole" (FAQ); "When the sun is further away from the North Pole, it's winter in the northern hemiplane (or hemisphere) and summer in the south" (FAQ); the Equinox page: "its Northward and Southward movements between the Tropic of Cancer and the Tropic of Capricorn". Ours: the size of each day's circuit, placed on the map's own tropics | Doesn't say (six months round each centre, no seasonal circuits) | What if: above the point under it on the globe | What if: the same |
| `moon-tilt` | Doesn't say | Doesn't say | Doesn't say | Doesn't say |
| `moon-axis` | Doesn't say | Doesn't say | Doesn't say | Doesn't say |
| `eclipse-rarity` | Doesn't say | Doesn't say | Doesn't say | Doesn't say |

The Sun's and Moon's heights (3,000 miles), the hub rate and the monopole stars are the existing cells and claims (`flat.mono.*`).

What the wiki does say, and the demo may quote beside "This model doesn't say":
- The FAQ gives the Moon's cycle as "about 347.81°/day" (`rel.flat.moon.rate`): the Moon's circuit turns 12.19 degrees a day slower than the Sun's.
- The Solar Eclipse page: "when the Moon is close to the ecliptic" (`rel.flat.eclipse.ecliptic`) and "Astronomers use cycles to predict the recurrence of the eclipses" (`rel.flat.eclipse.predict`); the Lunar Eclipse page lists two proposed mechanisms (`rel.flat.eclipse.lunar`). It gives no tilted lunar path, no nodes and no reason a new moon is not an eclipse each month.
- The prediction page **quotes** Gutzwiller's account of the traditional lunar model (an orbit inclined about 5 degrees to the ecliptic, its plane turning once in 18 years). It offers it as how astronomers predict, not as a flat-Earth model, so it is not a stated cell: the `moon-tilt` reason says so (`rel.flat.moon.gutzwiller`).
- The "Moon Tilt Illusion" page is about how the lit part of the Moon points, not the Moon's axis, so `moon-axis` stays "doesn't say" and says why.

No flat source gives an axis for the Earth (it does not turn), an ecliptic, or a precession; the frames on the flat side are the disc, the Sun and You, as in the brief.

## 6. Limits (for the Methods page; they are in the block)

Mean inclination 5.145 (the real one wobbles by about 0.15); the Moon's frame turns steadily (no physical libration); the observer is on a sphere (up differs from the real vertical by at most 0.19 degrees); no refraction; the Sun a point on the ecliptic; perihelion dates within 1.3 days of USNO's; schematic scale is not to scale (the screen says so).

## 7. For the others

- **Vikram (6.14):** the scene needs only `sceneAt` per frame and `frameBasis` for the 0.5 s ease (interpolate the two bases, or the two quaternions of the bases, and draw `pointInFrame` in between). The arcs are in G with `from`/`to` unit vectors: draw the shorter way, label with `deg` and `says`. The scrubber uses `TIME_SPANS`; the "Why not an eclipse every month" preset uses `syzygies` (flag colours certain, possible, none) and the Moon's latitude at each. The "Why we always see one face" preset: the Moon frame plus `earthInMoonSky` (the wobble). If you want a different clock for the day span (solar or sidereal) say so; the core takes any instant.
- **Rohan:** the Methods block is `src/demos/relative/methods.ts`. When the demo's page exists: register it in `scripts/build-methods.ts` and `METHODS_DEMOS` in `src/app/methods-render.ts` (after "Spinning air"), add it to `src/app/methods-render.test.ts`, rebuild `public/methods.html`, and write a page test like `tests/cyclone-methods-page.test.ts` (the lesson of Demo 8's HOLD). Registering earlier would put an "Open" link on a live page for a demo that is not there. The panel text must not show claim ids.
- **Aditya:** colours for the three eclipse chances; the arc label strings are in `relativeAngles` (`label`, `says`) so the wording stays in one place.
- **Siddharth:** the oracle is the table above; the same fixtures can be reused.
- **Kabir:** Wikipedia *Moon* (oldid 1392864377) is a secondary source used for the 1.5424 axis tilt and the 18.61-year figure; NASA's fact sheet and eclipse pages carry the rest. The two PDF quotes (USNO Circular 179) were read by hand. `SOURCES_REVIEWED` moved to 2026-12-23 and the main register's retrieved date is now its own constant (2026-12-21).
