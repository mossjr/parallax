# Demo 9, "Why don't we fly off?": figures, sources and the flat-model account (Karan)

Read 2026-12-21 (UTC; 22 Dec in Brisbane). Code: `src/core/flyoff.ts` (spin, arrows, g(h), the throw, grip), `flyoff-atmosphere.ts` (Standard Atmosphere and its graph table, scale height, escape, speeds), `flyoff-constants.ts`, `flyoff-flat.ts` (what the flat sources state; the three gated cells are in `flat-model-support.ts`), `flyoff-sources.ts` (sources and claims). Tests: `tests/flyoff.test.ts`, `flyoff-atmosphere.test.ts`, `flyoff-sources.test.ts`, `flyoff-golden.test.ts` (against `tests/fixtures/flyoff-golden.json`, made by `python3 scripts/flyoff_golden.py` from the cited constants alone). Plan: `docs/NEXT-DEMO-9.md`; design: ARCHITECTURE 6.13 (Vikram).

## 1. Every figure in the brief, recomputed

All from the code, with the sources in section 5. "Plan" is the number in NEXT-DEMO-9.md. The planet is the WGS 84 one: a = 6,378,137 m, GM = 3.986004418e14 m^3/s^2 (NGA; NASA's Earth Fact Sheet gives the same to five digits, 0.39860e6 km^3/s^2, 1.1e-5 lower), sidereal day 86,164.0905 s. Section 1.1 reconciles every row with ARCHITECTURE 6.13.2.

| Figure | Plan | Computed | Note |
|---|---|---|---|
| Spin | sidereal day 86,164 s | omega = 7.292116e-5 rad/s | 2 pi / 86,164.0905 s (claim `globe.sidereal`) |
| Speed at the equator | 465 m/s (1,674 km/h) | 465.1 m/s = 1,674.4 km/h | omega a, a = 6,378.137 km (NASA); 464.6 m/s with the mean radius |
| Outward push at the equator | 0.034 m/s^2 | **0.03392 m/s^2** | omega^2 a |
| Share of gravity | 0.35 % | **0.346 %** (1 / 289) | push / (GM / a^2 = 9.798 m/s^2); against NASA's measured 9.780 it is 0.347 %. "The spin cancels about 1/290th" holds either way |
| A 100 kg person | about 0.35 kg lighter | 0.346 kg | |
| Critical day | about 84.5 min | **84.49 min** (5,069 s) | 2 pi sqrt(a^3 / GM) |
| ... as a multiple of today's spin | about 17x | **16.997x** | the speed of a circular orbit at the surface is 7.905 km/s |
| Gravity at 100 km | 97 % | 96.9 % | inverse square from the centre, mean radius 6,371.0 km |
| Gravity at the ISS | 88 % at about 408 km | 88.5 % at 402.3 km (NASA's "250 miles") | 88 % at 408 km too (88.3 %): the plan's 408 is not a sourced figure; the demo uses NASA's 402.3 (claim `scale.iss`) |
| Pressure halves | every 5.5 km | **5.48 km** from the ground | between 4.3 and 7 km higher up (the layers have different temperatures) |
| Air molecules | about 0.5 km/s | N2 mean 467 m/s, rms 507 m/s; air mean 459 m/s | at 288.15 K; 458.94 m/s is the "particle speed" in the Standard's own Table II at sea level |
| Escape speed | 11.2 km/s | 11.186 km/s | NASA, from the volumetric mean radius; 11.18 from the equatorial one |

### 1.1 Reconciled with ARCHITECTURE 6.13.2 (FO-1)

`tests/flyoff-golden.test.ts` checks every row of the 6.13.2 table to the digits it prints (speeds, the push and its two parts, 0.3461 percent = 1 in 288.9, 0.346 kg, the lean 0.0993, the critical day 5,069.3 s = 84.49 min = 16.997, the lift-off bands 48.2, 60.0, 78.5, gravity at height 96.93, 88.33, 99.72, 99.66, escape 11,186, the molecule speeds 459, 467, 437, 498, 1,740, 1,235, H 8.43 km, lambda 756 = 1 in 10^328, the ball 2.048 s and 0.0275, 1.020, 27.53 mm, the orbit 7,905, 0.00593, the Standard's seven base pressures and the halving heights) and, separately, against a Python recomputation. All agree. Three rows differ in the choice behind them, not in the arithmetic:

1. **Halving heights.** 6.13.2's 5,477, 10,278, 14,681 and 19,077 m are in **geopotential** metres (the Standard's layer tables are written in them); in geometric metres (the graph's axis) they are 5,482, 10,294, 14,715 and 19,134 m. `geopotentialM` converts; the graph says which it uses.
2. **The car:** 3.09 m/s^2 (9 s, no source) against 2.99 (9.3 s, Toyota's figure, cited). The cited figure is used.
3. **The 408 km** of the plan and 6.13.2 against NASA's 402.3 km (250 miles) that Demo 7 uses: 88.33 and 88.5 percent; both are the same "about 88". `MARKED_HEIGHTS_M.iss` is 402.3 km; 6.13.2 may keep 408 if it cites a source for it (I found none).

Also: the escape chance **exp(-lambda) = 1 in 10^328** is for the Earth's mean air (M = 28.9644, lambda 756); the Maxwell fraction of **nitrogen** molecules above the escape speed is 1 in 10^316 (lambda 731, and a prefactor). They are different quantities; the page should print one and say which. The 6.13.5 toy runs a Maxwell wall, so its own escape fraction at small lambda is `fractionFasterThan`-like, not exp(-lambda): the two agree at the exponent's order, not the prefactor.

Latitude table (Earth, rigid sphere, 7.29e-5 rad/s): the push is omega^2 a cos(lat), of which omega^2 a cos^2(lat) lifts and omega^2 a cos(lat) sin(lat) pushes along the ground toward the equator.

| Latitude | Speed m/s | Outward push m/s^2 | Upward part | Along the ground | Share of gravity cancelled |
|---|---|---|---|---|---|
| 0 | 465.1 | 0.03392 | 0.03392 | 0 | 0.346 % |
| 30 | 402.8 | 0.02937 | 0.02544 | 0.01469 | 0.260 % |
| 45 | 328.9 | 0.02398 | 0.01696 | 0.01696 | 0.173 % |
| 60 | 232.6 | 0.01696 | 0.00848 | 0.01469 | 0.087 % |
| 90 | 0 | 0 | 0 | 0 | 0 |

**Lift-off (the slider past 17x).** The upward part reaches gravity when omega^2 a cos^2(lat) = GM / a^2, i.e. when cos(lat) = omega_c / omega. So for a spin of m times the critical rate loose objects lift inside |lat| < acos(1 / m): the equator at m = 1, then 8.1 degrees at 1.01, 48.2 at 1.5, 60 at 2, 78.5 at 5, 86.6 at 17 (that is 290x today's), and never the poles. The slider shows the rigid-sphere answer; see the limits below.

**The throw (Moving with the Earth).** A ball thrown straight up at 10 m/s at the equator is in the air 2.05 s, rises 5.12 m, and lands **1.02 mm west** of where it left: (4/3) omega cos(lat) v0^3 / g^2 (g here is the effective gravity, 9.764 m/s^2, with the spin's push already in it). Three independent routes agree (tests): the closed form; conservation of angular momentum in the inertial frame; a full 3-D rotating-frame integration (0.05 %); and a full integration in the inertial frame under central gravity (0.5 %, at the equator). The drift is zero at the poles and cos(lat) of the equator's elsewhere. A car going 0 to 100 km/h in 9.3 s averages 2.99 m/s^2, 88 times the 0.0339 m/s^2 the Earth's turn gives a point on the equator (6.13.2 prints 3.09 for "9 s", a rounded figure with no source; the cited Toyota Corolla figure is 9.3 s). The Earth round the Sun: 0.00593 m/s^2 (29.78 km/s over 149.598 million km, NASA).

**Plumb line, grip and sliding.** The plumb line leans at most 0.0993 degrees (at 45; `plumbLeanDeg`). "Grip needed to stay put" = sideways push / weight: 0.00173 at 45 degrees on the globe (the along-ground part over the pull), 0.0109 at the 20,015 km rim of the unscaled disc (0.0069 at the Equator scale). With a grip of 0.6 (ours: the bottom of the 0.6 to 0.8 band tables print for asphalt and dry ground, 0.4 to 0.6 for concrete and soil, Scientific Reports 16:4669 Table 1; other tables give 0.5 to 1.1, so the band, not the number, is the point) things at the rim begin to slide when the day is shorter than 3.22 hours (`slideDayS`).

**Moving with the Earth, in one sentence the code backs:** a point on the ground has an acceleration of omega^2 R cos(lat) toward the axis (0.034 m/s^2 at the equator), the same number as the outward push; what we feel is that acceleration, not the 465 m/s.

## 2. The air

**The Standard Atmosphere 1976** (NOAA/NASA/USAF, NASA TM-X-74335, https://ntrs.nasa.gov/citations/19770009539). The file is a scan with no usable text layer. I read the pages by eye and cross-checked them:

- **0 to 86 km: computed from the document's Tables 2, 3 and 4** (the constants: P0 = 101,325 Pa, T0 = 288.15 K, g0 = 9.80665 m/s^2, R* = 8.31432e3 J/(kmol K), r0 = 6,356.766 km; the seven layers; M0 = 28.9644). The check that ties the computation to the document: at 86 km the seven layers give **0.37338 Pa and 6.958e-6 kg/m^3, the first row of the document's own Table I** (to 2e-4 and 5e-4).
- **86 to 100 km: the document's Table I rows, copied** (every 0.5 km, 29 rows). The Standard stops being hydrostatic above 86 km ("Above 86 km the hydrostatic equilibrium of the atmosphere gradually breaks down": diffusion and vertical transport of each gas, its eq. 6), so there is no layer formula to compute them from. Interpolation between rows is log-linear. Every row satisfies the Standard's relation rho = P M0 / (R* T_M) to 5 in 10,000, which would fail on a misread digit; one density digit was unclear in the scan (93.5 km, 1.820 or 1.826 e-6) and the value the relation gives (1.828e-6) is used, said in the code.
- M0 = 28.9644 kg/kmol is the value that reproduces the table rows (the document prints 28.964 in Table II); the Table 3 composition sums to 28.9643 (tests).
- **Sea-level row of Table II** (printed p. 77, acceleration 9.8066): pressure scale height 8,434.5 m, number density 2.5470e25 per m^3, particle speed 458.94 m/s, molecular weight 28.964. The code matches the scale height to 2e-5 and the speed to 2e-5 with the Standard's own constants (3e-5 and 5e-5 with the 2019 SI constants the demo uses). Claim `flyoff.us76.sealevel`.

Values (pressure Pa, density kg/m^3, from the code): sea level 101,325 and 1.2250; 5.5 km 50,539 (0.499 of sea level); 11 km 22,700; 20 km 5,529; 32 km 889; 47 km 115.9; 50 km 79.78; 71 km 4.480; 86 km 0.3734 and 6.958e-6; 90 km 0.1836 and 3.416e-6; 100 km 0.03201 and 5.604e-7. Pressure is a thousandth of sea level at 48.1 km and a millionth at 93.4 km.

**Gravity hardly changes over the atmosphere: 96.9 % at 100 km.** Air thins with height because of the weight of the air above: dP = -rho g dz, tested by integrating the Standard's own densities over 40 to 60 km.

**The toy (sliders for gravity and temperature).** All in `flyoff-atmosphere.ts`, with k and N_A exact (NIST CODATA, SI 2019): scale height H = k T / (m g) (8.43 km for air at 288.15 K); isothermal pressure with gravity falling as 1/r^2 (closed form, checked against integration); Jeans parameter lambda = GM m / (r k T); the Maxwell fraction of molecules faster than the escape speed, as `fractionFasterThan` and, for tails smaller than any number a computer holds, `log10FractionFasterThan`.

| At 288.15 K on the Earth | mean m/s | rms m/s | escape over rms | Jeans lambda | faster than escape |
|---|---|---|---|---|---|
| N2 | 467 | 507 | 22.1 | 731 | 1 in 10^316 (10^-316.2) |
| O2 | 437 | 474 | 23.6 | 836 | 1 in 10^361 |
| He | 1,235 | 1,340 | 8.35 | 104 | 1 in 10^44 |
| H2 | 1,740 | 1,888 | 5.92 | 52.6 | 1 in 10^22 |

At 1,000 K nitrogen is still 11.9 times too slow (1 in 10^90). On a planet with a hundredth of the Earth's mass the same air is 2.2 times too slow. The "fraction faster than escape" is not a loss rate: a real loss needs the molecule moving outward above the layer where collisions stop (the exosphere); the demo says so.

## 3. What the flat sources state (claims quoted, checked against the pages; cells in `flat-model-support.ts`, extras in `flyoff-flat.ts`)

Wiki pages, revision on each source entry; quotes under 25 words, each script-checked against the page text.

| Topic | What the Flat Earth Society's wiki states | Page |
|---|---|---|
| Why things fall | "accelerating 'upward' at a constant rate of 9.8m/s^2"; this "produces the effect commonly referred to as 'gravity'". "Objects on the earth's surface have weight because all sufficiently massive celestial bodies are accelerating upward". The FAQ says the same with a car that "never stops speeding up". A falling object reaches terminal velocity when "the upward acceleration of the falling object is equal to the upward acceleration of the Earth". | Universal Acceleration (rev 19002; "Gravity" is the same page) |
| Moving with the Earth | "you are moving at the same speed as the Earth, much like when you are sitting in a car" | same |
| The other account | The Davis model: "the earth is an infinite plane exerting a finite gravitational pull (g)" | same |
| Whether the Earth turns | "The experiment showed that the stars move relative to a fixed Earth." ... "the mechanical gyroscope is used as evidence that the Earth is not rotating" | Airy's Failure (rev 19525); Mechanical Gyroscope (rev 19181) |
| Weight by latitude | "weight increases by a fraction of one percent near the polar areas, as compared to areas near the warmer equator"; attributed to "a buoyancy related to pressure, humidity, air viscosity, temperature, etc". The page on it describes the round-earth account as "a combination of the centrifugal effect from the rotation of the earth and the increased mass at the equator" | Variations in Gravity (rev 18681); Weight Variation by Latitude (rev 18726) |
| Why the air stays | A finite flat earth's atmosphere "must be contained by a barrier"; three ideas: a Greater Ice Wall, a Dark Energy Field ("held in by a complex reaction to the streams of Dark Energy at the edge of the world"), the Lip Hypothesis ("may simply be contained by a natural declination of pressure due to an increasingly freezing environment"); and "If the earth is eternal, it is not necessary to hold in the atmolayer" | Atmolayer (rev 18651) |
| Air thins with height | only the observation: "pressure is greater at lower altitudes near sea level and lesser at higher altitudes" | Weight Variation by Latitude |
| The air moving with the Earth | **not stated** (the Universal Acceleration pages say nothing of how the air comes to move with an accelerating Earth) | , |

**Density and buoyancy.** The plan names "density/buoyancy". I searched the wiki for a page that explains falling by density or buoyancy (search terms density, denser, buoyancy, atmosphere, air pressure; pages opened: Universal Acceleration, Evidence for Universal Acceleration, Variations in Gravity, Weight Variation by Latitude, Atmolayer). **I found none**: the buoyancy on those pages is about scale readings ("a buoyancy related to pressure, humidity, air viscosity, temperature"), not about why things fall, and the panel says so ("The page gives no account of ... the density and buoyancy it mentions concern scale readings, not falling"). If Kyle has a page in mind, it can be added as a claim and the cell updated.

**Cells (the matrix; module `flyoff`).**

| Cell | Monopole | Bi-polar | Pac-Man | Plane |
|---|---|---|---|---|
| `fall-cause` (why things fall) | Stated | Stated | Stated | Stated, and the Davis model |
| `air-stays` | Stated: three ideas | Stated: three ideas | Stated: three ideas | Stated: an infinite earth has nothing for it to fall off |
| `spin-push` (a turning disc) | What if | Doesn't say | Doesn't say | What if |

The wiki's accounts of falling and of the air are about "the Earth" and "finite earth models" and name no layout, so they are stated once for every map (Vikram's rule, 6.13.6); the Davis model is the plane's. The three containment ideas are for "finite earth models"; the page does not say which maps are finite, so the cell's `notStated` says the choice among the ideas is the wiki's and unmade. No source says a disc turns (the wiki says the Earth does not), so the push of a turning disc is a **What if** on the monopole and plane and "This model doesn't say" on Bi-polar and Pac-Man, as in Demo 8. In `flyoff-flat.ts` the extra lines (the Earth's rest, weight, the air thinning) are stated on every map; the air moving with the Earth is "doesn't say" on every map. What the flat side never gives is any calculation (no equation for the pull, the air's scale height or the leak); anything drawn beyond these statements is ours, marked "Ours".

**The "Spinning disc (what if)" arrows** are Demo 8's: on a disc turning about its centre every point is pushed outward along the ground by omega^2 r, growing from nothing at the centre to **0.106 m/s^2 at the 20,015 km rim of the unscaled disc (1.09 % of g), 0.068 at the Equator scale (12,742 km)**, none of it upward. `discOutwardPush`. No source says the disc turns; it is labelled "What if".

## 4. Limits and disagreements to print on Methods

1. **g.** The brief says g = 9.78 m/s^2. That is NASA's measured equatorial value, which already contains the spin's push and the bulge. The demo's rigid sphere has gravity GM/a^2 = 9.798 m/s^2 and the push on top, giving 9.764 at the equator, **0.16 % below the measured 9.780**: the difference is the equatorial bulge, which the rigid sphere leaves out. The share cancelled is 0.346 % by one figure and 0.347 % by the other. Both are listed; the sphere's is used so the sliders (mass, radius, spin) stay consistent.
2. **Equator to pole.** The measured difference is 0.052 m/s^2 (9.832 minus 9.780, NASA); the spin accounts directly for 0.034 of it, and the rest comes from the Earth's shape. The page should say "most, not all" if it states this.
3. **A real planet spun up would not stay a sphere.** Long before the 84.5-minute day the equator would bulge; the slider's lift-off is the rigid-sphere answer, labelled "if the planet stayed a rigid sphere". The along-the-ground part of the push (toward the equator) is what the bulge answers.
4. **The 408 km.** The plan's ISS height is not sourced; NASA's page says "250 miles" (402.3 km) and the station's altitude varies by tens of kilometres; 88 % either way.
5. **The Karman line** is a convention (the FAI uses 100 km and notes analyses for 80 km: claims `scale.karman`, `scale.karman.80`); the graph marks 100 km and says so.
6. **Above 86 km** the Standard is no longer hydrostatic; the graph's last 14 km are the document's tabulated values, interpolated.
7. **The air "spinning with us"** is Demo 8's: friction with the ground drags the air along. The cyclone sources and the stationary-Earth claims live on the `cyclones` branch (source ids `cy-tfes-airy`, `cy-tfes-gyro`); this branch carries the same two pages under `fo-tfes-airy`, `fo-tfes-gyro` so it stands alone. **At merge, delete one pair** (the Methods page would list the same page twice).

## 5. Sources

| Id | What | Used for |
|---|---|---|
| `nasa-earth` (existing) | NASA Earth Fact Sheet | equatorial radius 6,378.137 km; surface acceleration 9.780 / 9.832 / 9.820; escape velocity 11.186 km/s; GM 0.39860e6 km^3/s^2 (a check); mean orbital velocity 29.78 km/s; semimajor axis 149.598 million km (claims `flyoff.g.equator`, `flyoff.escape`, `flyoff.gm.nasa`, `flyoff.sun.speed`, `flyoff.sun.distance`) |
| `nga-wgs84` (existing) | WGS 84 (NGA.STND.0036) | GM = 3.986004418e14 m^3/s^2 (claim `flyoff.gm`; the document timed out for scripts, the value was read from the NGA page and cross-checked against the USGS/NGA gravity-computation sheet and the NOAA GRAV-D manual) |
| `fo-sci-friction` | Scientific Reports 16:4669 (2026), Table 1 | grip band 0.6 to 0.8 for asphalt and dry ground (claim `flyoff.mu`) |
| `fo-us76` | U.S. Standard Atmosphere 1976, NTRS 19770009539 | Tables 2 to 4, Table 3, the sea-level row of Table II, Table I rows 86 to 100 km, section 1.2.3 on gravity ("the centrifugal force, which results from the choice of an earthbound, rotating frame of reference"), p. 6 on hydrostatic breakdown |
| `fo-nist-k`, `fo-nist-na` | NIST CODATA | k = 1.380649e-23 J/K, N_A = 6.02214076e23 /mol, both exact |
| `fo-toyota-corolla` | Toyota Ireland product guide, March 2025 | 0 to 100 km/h in 9.3 s |
| `scale.iss`, `scale.karman` (existing) | NASA; FAI | 402.3 km; 100 km |
| `globe.sidereal` (existing) | | 86,164.0905 s |
| `fo-tfes-ua`, `-atmolayer`, `-vig`, `-wvl`, `-airy`, `-gyro` | Flat Earth Wiki | section 3 (16 flat claims) |

`scripts/check-sources.ts`: all new quotes found on the pages (0 missing); the Standard's claims and the car are marked read-by-hand (scan, PDF); the NTRS link times out for the script on some runs, the page opens in a browser.

## 6. Test plan for Siddharth (the oracle is in the tests; these are the cases)

1. **Golden figures, two outside routes** (`tests/flyoff-golden.test.ts`): `tests/fixtures/flyoff-golden.json` is recomputed in Python from the cited constants alone (`scripts/flyoff_golden.py`: re-run it and the file does not change); the same test checks every row of ARCHITECTURE 6.13.2 to the digits printed.
2. **Spin share and arrows to scale** (`flyoff.test.ts`): 0.0339 m/s^2, 0.346 %, cos(lat) / cos^2 / sin cos by geometry; the arrow ratio equals push/g for any gravity-arrow length; 300 px of gravity gives a 1.04 px push arrow at the equator (draw it with the magnifier and label "x N").
3. **The critical period**: 2 pi sqrt(a^3 / GM) = 5,069.3 s; the upward push equals gravity at the equator at exactly that rate; the lift-off band is acos(wc / w); the poles never lift; the sliders scale it as sqrt(M) and R^(-3/2).
4. **g(h)**: inverse-square, 96.93 % at 100 km, 88.5 % at 402.3 km (88.33 at 408), by Newton's law with GM cancelled.
5. **The barometric curve** (`flyoff-atmosphere.test.ts`): layers from Tables 2 to 4 against the document's 86 km row; the 29 table rows against rho = P M0 / (R* T_M); the sea-level row of Table II (scale height 8,434.5 m, speed 458.94 m/s); the hydrostatic integral; the halving heights; the 1,001-sample table for the graph.
6. **Frame consistency** (Reference Space | Earth): the vertical throw by the closed form, by angular momentum, by a rotating-frame integration and by an inertial integration under central gravity agree (1.02 mm west at 10 m/s at the equator); the Earth view is the ground-fixed one.
7. **Molecules and escape**: Maxwell tail against numerical integration to 1e-7 (and the log10 form against it); 11.186 km/s; Jeans parameter scales as M / T.
8. **Flat cells** (`flyoff-sources.test.ts`, `flat-model-support.test.ts`): every stated cell names claims that exist and are flat; `fall-cause` and `air-stays` stated on every map, the push a what-if on monopole and plane and "doesn't say" on bi-polar and Pac-Man; every flat claim is used by some cell; the texts carry no judging words.

## 7. Open points

1. **Arjun / Vikram:** the demo's default "g" label: the sphere's 9.80 (GM/a^2) or NASA's measured 9.78? I use 9.798 in the sliders and print 9.780 as the measured value beside it (D91).
2. **Vikram:** the toy (`air-column.ts`, FO-3) is yours; I have not written it. The Maxwell tail, scale height, Jeans parameter, escape speed and the `log10FractionFasterThan` it needs for the "1 in 10^N" readout are in `flyoff-atmosphere.ts` and tested.
3. **Rohan:** the arrow at the Earth's equator is 1/289 of the gravity arrow: a hair at any size. `magnifierFactor` gives the "x N" label; `arrowLayout` (6.13.3, D90) is yours (shared `arrows.ts`).
4. **Merging with `cyclones`:** `sources.ts` (the `Demo` union gains "flyoff", the registers gain `FLYOFF_*`), `flat-model-support.ts`, `flatGate.ts`, `flat-map-demo-methods.ts` and `methods-flat-maps.ts` will conflict trivially; `public/methods.html` is regenerated. The two TFES pages shared with Demo 8 (`fo-tfes-airy`, `fo-tfes-gyro` against `cy-tfes-airy`, `cy-tfes-gyro`) should be merged into one pair then.
5. The Methods block for Demo 9 (`src/demos/flyoff/methods.ts`) is not written: it needs the demo's panel sections.
6. The source file for the 1976 Standard is a scan; Kabir may want to check the 86 to 100 km transcription against the page images (the check I ran: the Standard's own relation holds on every row to 5e-4, and the sea-level and 86 km rows agree with the layers).
