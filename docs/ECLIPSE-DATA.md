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

## Not done yet (Arjun's list)

- Selenelion preset (needs Sun and Moon altitude with refraction from `horizon.ts`'s k, which is on `horizon` and `core`, not on main yet).
- Shadow-edge curvature readout and overlay (Vikram's geometry); the umbra is 2.73 Moon diameters wide at the 2025-09-07 eclipse from NASA's own radii.
- The Danjon L value per eclipse is not predicted by anything here (NASA says it depends on the atmosphere); the module should show the scale, labelled as a visual guide.
- Observer presets with citations: Hervey Bay (-25.29, 152.84), London (51.50722, -0.1275), Quito (-0.22, -78.5125), Calgary (51.0475, -114.0625), coordinates from Wikipedia on 2026-12-17.
- Panel, insets, scene, registry entry, Methods block (`src/demos/lunar-eclipse/methods.ts`), tests for those.
- Penumbral eclipses and earlier ones (the 2011 Athens and 2018 Davao composites exist on Commons) are not in the catalogue.
