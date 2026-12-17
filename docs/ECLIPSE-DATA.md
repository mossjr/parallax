# Demo 6, The lunar eclipse: data and core (Karan, 2026-12-17)

Branch `eclipse` (cut from `origin/main` 2a3b738). Pure TS in `src/core`; nothing here touches the stage or the shell yet.

## What exists

| File | What |
|---|---|
| `src/core/eclipses.ts` | `LUNAR_ECLIPSES`: 11 eclipses (2021 to 2029), copied from NASA's per-eclipse chart: UT of greatest eclipse, TD, delta T, penumbral and umbral magnitude, gamma, shadow radii, axis distance, Sun and Moon size and parallax, the Moon's position, durations, and every contact that exists (P1 U1 U2 U3 U4 P4). |
| `src/core/lunar-eclipse.ts` | `shadowGeometry(t)`, `stageOf`, `computeEclipse` (greatest eclipse and contacts from the ephemeris), `observerEclipseView(obs, t)` (Moon altitude, azimuth, tilt, night or day for one observer; reuses `moonView`). |
| `src/core/sources.ts` | 13 new source entries: NASA (decade table, chart key, Danjon shadow rule, catalogue, Danjon brightness scale), the "2.7 Moon diameters" figure, and the flat model's own statements (FES wiki Shadow Object and Electromagnetic Acceleration pages, Rowbotham ch. XI). All with short quotes; `scripts/check-sources.ts` finds every scriptable quote. |
| `public/photos/eclipse-*.jpg` | Five composite or sequence photographs (one NASA, public domain; four CC BY or CC BY-SA 4.0), two places each for 2025-03-14 and 2025-09-07. |
| `src/contracts/core.ts` | `PhotoRecord`: demo `lunar-eclipse`, kind `eclipse-sequence`, optional `eclipseId` (additive). |

## Where the numbers come from, and how they were checked

The NASA charts (`LEplot/LEplot2001/LE<date>T.pdf`) are drawings: no text layer for most. Each was rendered and read on 2026-12-17. A misread digit would be a wrong published time, so `eclipses.test.ts` checks four ways:

1. the printed durations equal the differences between the printed contacts, to the second (11 of 11);
2. TD minus UT equals the printed delta T (11 of 11);
3. the printed shadow radii equal NASA's rule (below) applied to the printed Sun and Moon sizes, to 0.0006 degrees (11 of 11, both umbra and penumbra);
4. date, type, Saros series, umbral magnitude and time of greatest eclipse agree with NASA's decade table (a text page).

**Shadow rule.** NASA's catalogue uses Danjon's enlargement (https://eclipse.gsfc.nasa.gov/LEcat5/shadow.html, equations 1-5, 1-6): Rp = 1.01 Pm + Ss + Ps, Ru = 1.01 Pm - Ss + Ps, with Pm the Moon's parallax, Ss the Sun's semi-diameter, Ps the Sun's parallax. The chart key page (written in 1999) says "enlarged by 2%": that is the older Chauvenet rule and is not what the charts print; our check (3) shows the printed radii follow Danjon.

**Accuracy of our own contact times.** `computeCatalogued` uses Meeus's Moon (ch. 47) and low-accuracy Sun (ch. 25; astro.ts), where NASA uses ELP-2000/82 and VSOP87. Difference from NASA's printed contacts, across all 11 eclipses and every contact: at most 57 s (2029-06-26), usually under 40 s; magnitudes within 0.003 and axis distance within 0.002 degrees. The test tolerance is 60 s as the brief asks. The error is almost all a shift of the whole eclipse along the Moon's path (the Sun's 0.01 degree accuracy is 36 arc-seconds, about a minute of Moon motion); I tried Meeus's extra Sun terms and they did not reduce it, so they are not used. For the app: draw the catalogue's published contacts; use the computed geometry only for the picture between them.

## What the flat model's own sources say (no commentary; render exactly this)

- FES wiki, *The Lunar Eclipse*: two proposed mechanisms, Electromagnetic Acceleration and a Shadow Object (Antimoon). It does not choose.
- Shadow Object: "a satellite of the sun" with an orbit tilted to the Sun's passes between the Sun and Moon; it is never seen because it is on the daylight side; the red tint is because it "is not sufficiently dense". **No size, distance or orbit radius is given.**
- Electromagnetic Acceleration: the Moon's path "wanders too far from the Sun, temporarily exiting the sunlight boundary". The shadow's curvature on the Moon is explained as the Moon's own: "a straight or slightly concave shadow can display as convexly curved upon the Moon". **No distances or sizes are given.**
- Prediction: "Astronomers use cycles to predict the recurrence of the eclipses."
- Rowbotham 1881, ch. XI, p. 148: "a lunar eclipse arises from a similar cause--a body semi-transparent and well-defined passing before the moon". p. 149: that body "exists at no great distance above the earth's surface". **No size, height or orbit is given.**

So the flat side has no geometry to render for the eclipsing body. The demo should say so plainly and show only what can be computed: where the local Sun and Moon are (flat model positions) at the published contact times, the same instants as the globe side.

## Added after Vikram's design 6.8 (2026-12-17)

- `src/core/eclipse.ts` (K6a): `shadowAt(t, {enlargement, deltaTSeconds})`, `contacts(approx)`, `contactsFor(eclipse)`, `contactsAtEnlargements` (0, 1, 2%), `shadowOnMoon(obs, t)` (centre and radii in Moon radii in the `moonView` frame; `moon.ts` gained `moonSightAxes`, the same sight frame), `umbralCoverage`. **One change to the spec's formula:** the enlargement multiplies the Earth's radius only (`r_u = k Re - a tan(alpha_u)`), not the whole cone term. As first written (`k (Re - a tan alpha_u)`) the umbra comes out 17 km too small at the Moon and U2/U3 of the short total eclipses miss NASA by up to 134 s (2021-05-26); NASA's own statement of Danjon's rule puts the 1.01 on the Moon's parallax only, i.e. on the Earth's radius. With it, every contact of all 11 eclipses is within 60 s (largest 58 s, 2029-06-26) and the Sept 2025 figures match the 6.8.1 table. `lunar-eclipse.ts` (NASA's angular form of the rule) is kept as a second, separate implementation; the tests require the two to agree within 20 s.
- Shadow on the Moon (acceptance): the centre's distance from the Moon's centre equals the Moon's offset from the axis (computed independently by a dot-product angle in `lunar-eclipse.ts`) to 0.01 Moon radii for four observers; the sight frame equals `moonView`'s (the Sun direction projected through it equals `moonView.sun` to 9 digits).
- `src/core/selenelion.ts` + `selenelion-presets.ts` + `scripts/make-selenelion.ts` (K6b): `selenelionAt(obs, t)` returns every number for the explanation panel (centre altitude, refraction in arc-minutes, semi-diameter, geometric and apparent upper-limb altitude for the Sun and the Moon, the Moon's parallax, margin). Two stored presets per eclipse (22): "margin" (both limbs highest; always within minutes of U1 or U4) and "deepest" (largest umbral magnitude with both limbs at least 3 arc-minutes up; always high latitude: Antarctic summer, Sun skimming the horizon). The 2025-09-07 "margin" preset is 37.1 S 18.3 E at 16:27:02 UT (U1), margin +0.75 deg: it reproduces Vikram's Cape candidate (38 S 18 E, +0.74 deg), which is the same code, so still **unchecked against JPL Horizons (Siddharth's Q6)**. The stored values are recomputed by the tests.
- `OBSERVER_PRESETS` (Hervey Bay, London, Quito, Calgary, Perth, Tokyo; coordinates from Wikipedia, IANA time zones) in `eclipses.ts`.
- `src/demos/lunar-eclipse/methods.ts` (K6c): the Methods block (7 globe claims, 9 flat claims, 8 parameters, maths, limits, one disagreement: 1% vs 2%); `methods.html` rebuilt with a sixth section.
- Tests: 830 in 57 files.

## Not done yet

- The module, panel, scene and inset row (Vikram or Rohan after D5; Aditya's layout).
- The "shadow edge across eclipses" card: radius in Moon diameters is `shadowAt(greatest).umbraRadiusMoonRadii` for each catalogued eclipse (2.55 to 2.85 in the tests; the exact spread is in the Methods text once Vikram confirms). The photo predictions (stage and shadow circle for each photograph's eclipse and place) need a time, which the file pages do not state, so the card should show the eclipse's contact times, not an instant.
- The Danjon L value per eclipse is not predicted by anything here (NASA says it depends on the atmosphere).
- Penumbral eclipses and earlier ones (the 2011 Athens and 2018 Davao composites exist on Commons) are not in the catalogue.
