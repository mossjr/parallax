# Analemma in Sunrise & sunset: the core (Karan)

Code: `src/core/analemma.ts`, `analemma-sky.ts` (pure, globe Sun of `astro.ts`), sources `analemma-sources.ts`, tests `tests/analemma.test.ts` (the figure) and `tests/analemma-sky.test.ts` (physics checks, readouts, sources). Read 2026-12-21.

## API (two files: the figure, and the rest the panel needs)

`src/core/analemma.ts` (the figure; first on `origin/analemma`, 47f0985): `analemmaEpochs(year, utcOffsetH, clockH, stepDays = 4)` (instants, 0-based `doy`), `analemmaPoints(lat, lon, utcOffsetH, year, stepDays = 4, clockH = 12)` (92 points; `altDeg`, `azDeg`, `declDeg`, `eotMin`), `analemmaKeyDates(year, utcOffsetH, clockH)` (equinoxes and solstices with `name` and `month`), `analemmaSummary(points)`, `eotSentence(eotMin)`, `standardOffsetHours(zone, year)`, `clockHours`, `pointAt`.

`src/core/analemma-sky.ts` (mine, added on top):

| Function | Gives |
|---|---|
| `analemmaToday(lat, lon, utcOffsetH, epochMs)` | today's dot: the Sun at that instant, with `clockH`, `doy` and `year` taken from it (draw the figure for these and the dot sits on it) |
| `analemmaReadouts(lat, lon, utcOffsetH, epochMs)` | `eotNowText` ("Sun 14 min behind the clock"), `eotNowMin`, `declNowDeg`, the figure's height range (`minAltDeg`, `maxAltDeg`, `spanDeg`) and the year's extremes (`eotMax`, `eotMin`, `minDeclDeg`, `maxDeclDeg`), by daily samples |
| `subsolarAnalemma(year, stepDays = 4, utcHour = 12)` | the outside view: where the Sun is overhead at one UTC time on each day (`lat` = declination, `lon` east-positive) |
| `isBelowHorizon(altDeg)` | the faint/dashed rule: below -0.833 degrees (the sunrise line) |
| `localMeanOffsetH(lon)`, `clockYearDoy(epochMs, off)`, `sunEotDecl(epochMs)` | helpers |

**The clock** is a fixed-offset clock (`localMeanOffsetH(lon)` for local mean time, or `standardOffsetHours` for a zone's standard time): the spacing between points is exactly `stepDays` days, so no daylight-saving jump can enter.

**Flat model.** These files know only the globe's Sun. Every point carries `epochMs` (and `analemmaEpochs` gives the instants alone): hand each to the flat map's own Sun (R1/R2 `flat-model-paths.ts`, Disc scale) through the same observer-sky path Sunrise uses, gating on `flatSupport(map, "sun")` as R2 does (not stated: "This model doesn't say", no dots).

## What was checked (tests)

- 92 points at the 4-day step (also in a leap year); the same clock time to the millisecond for whole, half and negative offsets; spacing exactly the step.
- The equation of time peaks at about +16.4 min in early November and bottoms at about -14.2 min in mid February; zeros within 2 days of 15 April, 13 June, 1 September, 25 December; the declination runs +-23.44 degrees.
- Independent route: at local mean noon the hour angle is the equation of time over 4, and the textbook altitude formula (from the declination alone) reproduces every point to 0.02 degrees in four places; the figure's height range at noon is 90 - |lat - dec| at the solstices (London 15.1 to 61.9 degrees, Hobart 23.7 to 70.6).
- The figure: exactly one self-crossing in (equation of time, declination), near 9 degrees north; the southern lobe is the wider (spread over 28 minutes against under 14); the dots close up at the year's end (within 1 degree of the angle between the two directions).
- In the sky: lower at high latitude; 46.9 degrees tall at noon away from the tropics; inverted in the south (Sun north of the zenith, highest in December); the figure tilts one way in the morning, the other in the afternoon, and stands upright at noon, in both hemispheres.
- Below-horizon dots flagged at -0.833 degrees, today's dot equal to `sunAltAz` at the instant, subsolar longitude equal to -15 (UT - 12) minus the equation of time over 4.
- Time: the whole figure and its readouts take well under 100 ms.

## Sources and where they disagree

NOAA/Meeus for the Sun (claim `globe.sunpos`, `analemma.method`); NASA's obliquity 23.44 (claim `analemma.obliquity`). The published extremes come from Wikipedia's *Equation of time* (revision 1390644842), a secondary source that disagrees with itself: prose 16 min 33 s ahead and 14 min 6 s behind; its table (epoch 2000) +16 min 25 s and -14 min 15 s. The code gives +16.44 min (16 min 26 s) and -14.20 min (14 min 12 s), inside both pairs. Meeus (ch. 28) notes the extremes drift slowly with the date of perihelion, so no single pair is exact for every year. The demo uses the computed value, and the Methods page should list the published pairs beside it.

Limits for Methods: heights are geometric (no refraction); the Sun is a point (no 0.53 degree disc); the figure is for one clock time, and "today's dot" is on it only when the figure is drawn for the clock time of today's instant (which `analemmaToday` guarantees).
