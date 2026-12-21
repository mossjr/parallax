# Demo 9, "Why don't we fly off?": figures, sources and the flat-model account (Karan)

Read 2026-12-21 (UTC; 22 Dec in Brisbane). Code: `src/core/flyoff.ts` (spin, arrows, g(h), the throw), `flyoff-atmosphere.ts` (Standard Atmosphere, scale height, escape, speeds), `flyoff-constants.ts`, `flyoff-flat.ts` (what the flat sources state), `flyoff-sources.ts` (sources and claims). Tests: `tests/flyoff.test.ts`, `flyoff-atmosphere.test.ts`, `flyoff-sources.test.ts`. Plan: `docs/NEXT-DEMO-9.md`.

## 1. Every figure in the brief, recomputed

All from the code, with the sources in section 5. "Plan" is the number in NEXT-DEMO-9.md.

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

Latitude table (Earth, rigid sphere, 7.29e-5 rad/s): the push is omega^2 a cos(lat), of which omega^2 a cos^2(lat) lifts and omega^2 a cos(lat) sin(lat) pushes along the ground toward the equator.

| Latitude | Speed m/s | Outward push m/s^2 | Upward part | Along the ground | Share of gravity cancelled |
|---|---|---|---|---|---|
| 0 | 465.1 | 0.03392 | 0.03392 | 0 | 0.346 % |
| 30 | 402.8 | 0.02937 | 0.02544 | 0.01469 | 0.260 % |
| 45 | 328.9 | 0.02398 | 0.01696 | 0.01696 | 0.173 % |
| 60 | 232.6 | 0.01696 | 0.00848 | 0.01469 | 0.087 % |
| 90 | 0 | 0 | 0 | 0 | 0 |

**Lift-off (the slider past 17x).** The upward part reaches gravity when omega^2 a cos^2(lat) = GM / a^2, i.e. when cos(lat) = omega_c / omega. So for a spin of m times the critical rate loose objects lift inside |lat| < acos(1 / m): the equator at m = 1, then 8.1 degrees at 1.01, 48.2 at 1.5, 60 at 2, 78.5 at 5, 86.6 at 17 (that is 290x today's), and never the poles. The slider shows the rigid-sphere answer; see the limits below.

**The throw (section 2).** A ball thrown straight up at 10 m/s at the equator is in the air 2.05 s, rises 5.12 m, and lands **1.02 mm west** of where it left: (4/3) omega cos(lat) v0^3 / g^2 (g here is the effective gravity, 9.764 m/s^2, with the spin's push already in it). Three independent routes agree (tests): the closed form; conservation of angular momentum in the inertial frame; a full 3-D rotating-frame integration (0.05 %); and a full integration in the inertial frame under central gravity (0.5 %, at the equator). The drift is zero at the poles and cos(lat) of the equator's elsewhere. A car going 0 to 100 km/h in 9.3 s averages 2.99 m/s^2, 88 times the 0.0339 m/s^2 the Earth's turn gives a point on the equator.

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

## 3. What the flat sources state (claims quoted, checked against the pages; `src/core/flyoff-flat.ts`)

Wiki pages, revision on each source entry; quotes under 25 words, each script-checked against the page text.

| Topic | What the Flat Earth Society's wiki states | Page |
|---|---|---|
| Why things fall | "accelerating 'upward' at a constant rate of 9.8m/s^2"; this "produces the effect commonly referred to as 'gravity'". The FAQ says the same with a car that "never stops speeding up". | Universal Acceleration (rev 19002) |
| Moving with the Earth | "you are moving at the same speed as the Earth, much like when you are sitting in a car" | same |
| The other account | The Davis model: "the earth is an infinite plane exerting a finite gravitational pull (g)" | same |
| Whether the Earth turns | "The experiment showed that the stars move relative to a fixed Earth." ... "the mechanical gyroscope is used as evidence that the Earth is not rotating" | Airy's Failure (rev 19525); Mechanical Gyroscope (rev 19181) |
| Weight by latitude | "weight increases by a fraction of one percent near the polar areas, as compared to areas near the warmer equator"; attributed to "a buoyancy related to pressure, humidity, air viscosity, temperature, etc". The page on it describes the round-earth account as "a combination of the centrifugal effect from the rotation of the earth and the increased mass at the equator" | Variations in Gravity (rev 18681); Weight Variation by Latitude (rev 18726) |
| Why the air stays | A finite flat earth's atmosphere "must be contained by a barrier"; three ideas: a Greater Ice Wall, a Dark Energy Field ("held in by a complex reaction to the streams of Dark Energy at the edge of the world"), the Lip Hypothesis ("may simply be contained by a natural declination of pressure due to an increasingly freezing environment"); and "If the earth is eternal, it is not necessary to hold in the atmolayer" | Atmolayer (rev 18651) |
| Air thins with height | only the observation: "pressure is greater at lower altitudes near sea level and lesser at higher altitudes" | Weight Variation by Latitude |
| The air moving with the Earth | **not stated** (the Universal Acceleration pages say nothing of how the air comes to move with an accelerating Earth) | , |

So the flat panel does not read "This model doesn't say" for everything. As in Demo 8, the cells are **stated on the Monopole disc and the Infinite plane** (the wiki's pages are about "the Flat Earth Model" and do not pick a layout; the Society's FAQ treats the disc as the generally accepted map) and **"doesn't say" on Bi-polar and Wrap-around**. The air thinning is stated as an observation, with its reason not given ("notStated" in the cell). "Why the air moves with the Earth" is "doesn't say" on every map. What the flat side never gives is any calculation (no equation for the pull, the air's scale height or the leak); anything drawn beyond these statements is ours.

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
| `nasa-earth` (existing) | NASA Earth Fact Sheet | equatorial radius 6,378.137 km; surface acceleration 9.780 / 9.832 / 9.820; escape velocity 11.186 km/s; GM 0.39860e6 km^3/s^2 (claims `flyoff.g.equator`, `flyoff.escape`, `flyoff.gm`) |
| `fo-us76` | U.S. Standard Atmosphere 1976, NTRS 19770009539 | Tables 2 to 4, Table 3, the sea-level row of Table II, Table I rows 86 to 100 km, section 1.2.3 on gravity ("the centrifugal force, which results from the choice of an earthbound, rotating frame of reference"), p. 6 on hydrostatic breakdown |
| `fo-nist-k`, `fo-nist-na` | NIST CODATA | k = 1.380649e-23 J/K, N_A = 6.02214076e23 /mol, both exact |
| `fo-toyota-corolla` | Toyota Ireland product guide, March 2025 | 0 to 100 km/h in 9.3 s |
| `scale.iss`, `scale.karman` (existing) | NASA; FAI | 402.3 km; 100 km |
| `globe.sidereal` (existing) | | 86,164.0905 s |
| `fo-tfes-ua`, `-atmolayer`, `-vig`, `-wvl`, `-airy`, `-gyro` | Flat Earth Wiki | section 3 |

`scripts/check-sources.ts`: all new quotes found on the pages (0 missing); the Standard's claims and the car are marked read-by-hand (scan, PDF); the NTRS link times out for the script on some runs, the page opens in a browser.

## 6. Test plan for Siddharth (the oracle is in the tests; these are the cases)

1. **Spin share and arrows to scale** (`flyoff.test.ts`): 0.0339 m/s^2, 0.346 %, cos(lat) / cos^2 / sin cos by geometry; the arrow ratio equals push/g for any gravity-arrow length; 300 px of gravity gives a 1.04 px push arrow at the equator (draw it with the magnifier and label "x N").
2. **The critical period**: 2 pi sqrt(a^3 / GM) = 5,069 s; the upward push equals gravity at the equator at exactly that rate; the band of lift-off is acos(wc / w); the poles never lift; the sliders scale it as sqrt(M) and R^(-3/2).
3. **g(h)**: inverse-square, 96.9 % at 100 km, 88.5 % at 402.3 km, by Newton's law with GM cancelled.
4. **The barometric curve**: layers from Tables 2 to 4 against the document's 86 km row; the 29 table rows against rho = P M0 / (R* T_M); the hydrostatic integral; the half-pressure height 5.48 km.
5. **Frame consistency** (Reference Space | Earth): the vertical throw by the closed form, by angular momentum, by a rotating-frame integration and by an inertial integration under central gravity agree (1.02 mm west at 10 m/s at the equator); the Earth view is just the ground-fixed one.
6. **Molecules and escape**: Maxwell tail against numerical integration to 1e-7 (and the log10 form against it); 11.186 km/s; Jeans parameter scales as M / T.
7. **Flat cells**: every stated cell names claims that exist and are flat; monopole and plane state five topics; bi-polar and Pac-Man none.

## 7. Open points

1. **Arjun / Vikram:** the demo's default "g" label: the sphere's 9.80 (GM/a^2) or NASA's measured 9.78? I use 9.798 in the sliders and print 9.780 as the measured value beside it.
2. **Vikram:** the flat topics here (`falls`, `spin`, `weight`, `air-stays`, `air-thins`, `air-moves`) are a separate table, not extra `FlatBody` values, so as not to collide with Demo 8's three new bodies on the `cyclones` branch. If you want them in `flat-model-support.ts` they can move there at merge.
3. **Rohan:** the arrow at the Earth's equator is 1/289 of the gravity arrow: a hair at any size. `magnifierFactor` gives the "x N" label; a zoom inset is the other way.
4. **Merging with `cyclones`:** `sources.ts` (the `Demo` union gains "flyoff", the registers gain `FLYOFF_*`) and `flat-model-support.ts` will conflict trivially; `public/methods.html` is regenerated.
5. The Methods block for Demo 9 (`src/demos/flyoff/methods.ts`) is not written: it needs Vikram's 6.13 and the demo's panel sections.
