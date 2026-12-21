# Demo 8, "Spinning air": cited physics, storm tracks, sources and images (Karan)

Read on 2026-12-21. Code: `src/core/cyclone.ts` (physics), `cyclone-storms.ts` (tracks), `cyclone-sources.ts` (sources and claims). Tests: `tests/cyclone-physics.test.ts`, `tests/cyclone-storms.test.ts`, with the agencies' raw lines in `tests/fixtures/storm-source-lines.json`.

## 1. What the sources say about the rule (the "observed rule")

| Statement | Source | Quote (under 25 words) |
|---|---|---|
| Hurricanes turn counter-clockwise north, clockwise south | NOAA AOML Hurricane FAQ | "This force causes hurricanes in the Northern hemisphere to rotate counter-clockwise, and in the southern hemisphere to rotate clockwise" |
| The same | Bureau of Meteorology | "Tropical cyclones turn in different directions north and south of the equator" (then: anticlockwise in the northern hemisphere, clockwise in the southern) |
| The same, from the Flat Earth Society's wiki | wiki.tfes.org, Coriolis Effect (Weather), rev 19551 | "these rotational directions are generally true for the hurricanes and tropical cyclones" |
| The Coriolis force deflects air right (north), left (south) | NOAA | "deflects movement of air to the right coming from the Northern hemisphere and to the left coming from the Southern hemisphere" |
| It is zero at the equator | NOAA | "The force is greatest at the poles and zero at the equator" |
| No storm forms near the equator | NOAA | "the storm must be at least 300 miles from the equator in order for the Coriolis force to create the spin" |
| The same | Bureau of Meteorology | "we don't typically see cyclones forming within about 500 km of the equator" |

**Arjun's brief said "every tropical cyclone on record turns ...".** No source I found says "every"; NOAA, the Bureau and the flat wiki say the directions hold, and the wiki says "generally true". The demo says what they say and does not add "every". NASA's caption of the astronauts' photograph of the South Atlantic storm says "Note the clockwise circulation of Southern Hemisphere cyclones" (an observation caption).

**The band near the equator.** The brief says "about 5 degrees". The sources give distances: 300 miles = 483 km = **4.34 degrees** of latitude (NOAA) and 500 km = **4.50 degrees** (Bureau, "typically"). They agree within 0.2 degrees. The app uses **5 degrees** (`TC_MIN_LATITUDE_DEG`), the rounding up of both, so a seed placed closer than that is refused. The lowest latitude on any of the four preset tracks is 6.1 N (Haiyan). Listed on Methods as a rounding, not a disagreement.

## 2. What the Flat Earth Society's wiki states (for the flat panel and the support cells, 6.12.7)

Read 2026-12-21, wiki.tfes.org (MediaWiki, each page's revision is on the source entry):

| Statement | Page (revision) | Quote |
|---|---|---|
| The Earth is fixed; the stars move | Airy's Failure (19525) | "The experiment showed that the stars move relative to a fixed Earth." |
| The Earth is not rotating | Mechanical Gyroscope (19181) | "the mechanical gyroscope is used as evidence that the Earth is not rotating" |
| The cyclone directions are accepted | Coriolis Effect (Weather) (19551) | "these rotational directions are generally true for the hurricanes and tropical cyclones" |
| The cause is not Coriolis | same page | "entirely explainable with known and existing phenomena called Kelvin Waves which do not require the Coriolis Effect" |
| An equatorial current | same page | "at the equator there exists a strong wind current called the Equatorial Counter Current" |
| Friction vortexes | same page | "friction in water creates oppositely rotating vortexes" |

**What it does NOT give:** any equation, speed or latitude rule for the cyclone account, and no statement of how air moves round a low on a stationary disc, or that the disc ever turns. The stationary Earth is stated; the cause is stated in words; everything computed is ours. That is how the three support cells are set (`FLAT_SUPPORT`, bodies `cyclone-cause`, `air-stationary`, `air-spinning`):

| | Monopole | Plane | Bi-polar | Pac-Man |
|---|---|---|---|---|
| cause of the spin | stated (4 claims; no calculation) | stated | doesn't say | doesn't say |
| air on a disc that is not turning | stated (2 claims; the air drawn is ours) | stated (adds the plane sentence) | doesn't say | doesn't say |
| air on a disc that turns | What if | What if | doesn't say | doesn't say |

I did not find a flat source that says the disc turns. I searched the wiki for "stationary Earth", "rotating" and "spin" and read the Airy, Gyroscope and Ring Laser Gyroscope pages; the Rowbotham, Gleason and Ferguson texts I read earlier say nothing on cyclones. The bi-polar and Pac-Man cells follow Vikram's 6.12.7 (no source gives a rotation centre or a flow there).

## 3. Physics core (what Vikram's solver can rely on)

`src/core/cyclone.ts`: Omega = 2 pi / 86,164.0905 s = 7.2921158e-5 rad/s (the sidereal day the star demos already cite, claim `globe.sidereal`); f = 2 Omega sin(lat) (1.458e-4 per s at a pole, 0 on the equator, negative south); inertial period 2 pi / |f| = **11.967 h / |sin lat|** (the "12 h / sin" shorthand is within 0.3%; 23.93 h at 30 degrees); inertial radius V / |f|; ground speed Omega R cos(lat) = 464.6 m/s at the equator on the app's sphere; `cycloneSpin(lat)` (none inside 5 degrees); `headingRateOnGround(lat, u)` = -(f + u tan(lat) / R); gradient-wind balance `gradientWindMs`; Rossby number; the two frames (`earthToSpace`, `spaceToEarth`, velocity transforms, `coriolisAcceleration`).

**Two checks that the physics is not just asserted** (`tests/cyclone-physics.test.ts`, 65 tests):
1. A frictionless flow is integrated as vectors in the Earth's frame (acceleration = tangential part of -2 Omega x v, no latitude in the integrator); its heading rate matches -(f + u tan / R) at 8 latitudes x 6 flows within 0.3%, with the sign right (clockwise from above north, counter-clockwise south).
2. A parcel drawn toward a low is integrated step by step (RK4) on a tangent plane: its circulation is counter-clockwise for f > 0, clockwise for f < 0, zero for f = 0, mirror-symmetric, and weaker as f weakens.

**A modelling note for Vikram (affects the Space frame).** On a perfect sphere in the space frame a free particle goes on a great circle, but seen from the ground that path also feels the sphere's own centrifugal pull toward the equator (0.017 m/s^2 at 45 degrees, many times the Coriolis turn at 10 m/s). Real Earth is slightly flattened so that pull is cancelled by the shape, and the textbook (and NOAA) treatment leaves it out. Recommendation: the sim solves in the Earth's frame with Coriolis only (the standard model); the Space view is that state transformed with `velocitySpaceToEarth`'s inverse. The Space view's air then is "nearly straight" only for flows fast compared with the surface drag; label it as the same air seen from outside, not as a separate calculation. My first test (a great circle in space) failed for exactly this reason (heading rates 5 to 70 times too large), which is how I found it.

## 4. Storm presets (tracks, all from the agencies' files)

| Preset | Track source | Points | Spin (rule) | Seed (first 34 kt) | Peak (1-min wind) | Stated facts |
|---|---|---|---|---|---|---|
| Hurricane Katrina (2005) | NHC HURDAT2, storm AL122005 | 34 (6-hourly + 3 landfall records) | counter-clockwise | 2005-08-24 12:00 UTC, 24.5 N 76.5 W, 35 kt | 150 kt, 902 mb, 2005-08-28 18:00 UTC at 26.3 N 88.6 W | NHC report: peak and "near Buras, Louisiana at 1110 UTC 29 August" |
| Typhoon Haiyan (2013) | IBTrACS v04r01, SID 2013306N07162, JTWC wind | 36 (2 Nov 06 UTC to 11 Nov 06 UTC) | counter-clockwise | 2013-11-04 00:00 UTC, 6.1 N 152.0 E, 35 kt | 170 kt (JTWC, 1-min), 895 mb, 7 Nov 12:00 and 18:00 UTC; JMA 10-min 125 kt | NASA: first landfall 20:40 UTC 7 Nov; JTWC about 315 km/h (= 170 kt) |
| Severe Tropical Cyclone Yasi (2011) | IBTrACS v04r01, SID 2011028S13180 (JTWC wind; BoM/Fiji 10-min alongside) | 35 (29 Jan 00 UTC to 6 Feb 18 UTC) | clockwise | 2011-01-30 00:00 UTC, 13.2 S 170.2 E, 40 kt | 135 kt (JTWC, 1-min); BoM 110 kt (10-min), 2 Feb 06 UTC | BoM: landfall near Mission Beach between midnight and 1 am on 3 Feb (local) |
| Hurricane Catarina (2004) | IBTrACS v04r01, SID 2004086S29318 (ATCF), unnamed in the record | 12 (25 Mar 18 UTC to 28 Mar 12 UTC) | clockwise | 2004-03-25 18:00 UTC, 28.6 S 41.8 W, 45 kt (the record opens at 45) | 75 kt, 981 mb, 27 Mar 06 to 28 Mar 06 UTC | NASA EO: rare; no official warning system, so unnamed; NASA caption: "clockwise circulation of Southern Hemisphere cyclones" |

**Things to know.**
- **Wind averaging.** JTWC and the NHC report the 1-minute sustained wind; JMA, BoM and Fiji average over 10 minutes, so their figures are lower (Haiyan 170 kt vs 125 kt; Yasi 135 kt vs 110 kt). Both are stored (`windKt`, `windKtRegional`); the demo shows the 1-minute figure and says so (a disagreement entry for Methods).
- **Catarina's name.** "Catarina" is the Brazilian state it struck (NASA: "unofficially dubbed"). IBTrACS has the storm unnamed (`2004086S29318`, ATCF). The first two lines of the NASA ISS caption contradict each other on dates (hurricane strength "Friday, March 28", landfall "Saturday, March 27"); the demo takes the track from IBTrACS only. The Earth Observatory's Terra picture is dated 26 March, the Aqua picture 27 March.
- **Landfall times are checked against the tracks** (`tests/cyclone-storms.test.ts`): interpolating the 6-hourly track to 20:40 UTC on 7 November puts Haiyan at the east of Samar within 0.5 degrees of Guiuan; at 14:30 UTC on 2 February Yasi is within 0.3 degrees of Mission Beach; Katrina's HURDAT2 landfall record is at 29.3 N 89.6 W at 1110 UTC. (The town coordinates in those tests are the towns' own published positions, used only as a sanity check, not shipped.)
- Every raw line the tracks came from is in `tests/fixtures/storm-source-lines.json` and the tests compare every point.

## 5. Satellite images (public domain, NASA/NOAA, via Wikimedia Commons file pages)

Not yet added to the photo manifest: waiting for Vikram's note (ARCHITECTURE 6.12) to fix the record type (`PhotoRecord.demo` needs `cyclones`). All candidates below were read from the Commons file page (licence, author) on 2026-12-21; I looked at the four main ones and each cloud spiral turns the way the rule says (Katrina and Haiyan counter-clockwise, Yasi and Catarina clockwise); NASA's own captions do not say so except for the ISS Catarina photograph.

| Storm | File (Commons) | Licence and credit on the page | Size |
|---|---|---|---|
| Katrina | Katrina 2005-08-28 1700Z.jpg (MODIS, 28 Aug 2005) | Public domain, NASA | 5400 x 7200 |
| Haiyan | Haiyan 2013-11-07 1350Z.jpg (Terra MODIS, peak intensity) | Public domain, NASA Terra MODIS | 3500 x 4500 |
| Haiyan | Typhoon Haiyan viewed from International Space Station.jpg (Karen Nyberg, 9 Nov 2013) | Public domain, NASA/Karen Nyberg | 4256 x 2832 |
| Yasi | Yasi 2011-02-02 0335Z.jpg (Aqua MODIS) | Public domain, NASA/Aqua-MODIS | 5800 x 7500 |
| Yasi | Yasi Feb 2 2011 0632Z.jpg (MTSAT-2 globe view, NOAA EVL) | Public domain, NOAA Environmental Visualization Lab | 4096 x 2048 |
| Catarina | Catarina 2004-03-27 1630Z.jpg (Aqua MODIS, Jeff Schmaltz) | Public domain, NASA/GSFC MODIS Rapid Response | 4000 x 5200 |
| Catarina | Hurricane Catarina from the ISS on March 26 2004.jpg | Public domain, NASA astronaut photograph ISS008-E-19646 | 3032 x 2008 |

Pipeline when the type is agreed: the usual `build-photos` (author/licence from the file page, 640-720 px web copy under 200 KB, metadata stripped, credits test). Caption rule: "seen from above, the cloud bands turn counter-clockwise (Northern Hemisphere)" attributed to the rule in section 1, and the storm's date and instrument from the file page; no argument.

## 5b. Surfaces, strength and the table (6.12.7, Karan's figures)

- **One integrator, two surfaces** (`stepAir(..., { surface: "globe" | "disc" })`). The disc is the plane y = 0 in R units (the map's scene units, globe radius 1), parcels advance on straight lines, the vertical is +Y, f = 2 Omega_y the same everywhere, the Euler term is alpha_y x p (p from the centre), seeds are plane points. Tests run the same oracle on both (`tests/air.test.ts`, `tests/air-disc.test.ts`, 45 tests).
- **Strength (D78 table).** Depth D from `seedDepthForWind(0.1 Omega R, Omega, 20 degrees, r0 = 0.1)` = 0.0278 (Omega = 1), friction gamma = 0.25 Omega, life 0.5 / 2 / 1 days: the azimuthal-mean tangential wind peaks at **0.12 Omega R at 20 degrees** (55 m/s on the real scale), 0.08 at 10 degrees, 0.11 at 40 degrees. That is at the target (0.1); no extra factor is needed. Measured by binning the parcels' tangential speed in quarter-r0 rings and taking the largest bin with at least 12 parcels (a test).
- **The fill rule on the disc.** The rule (fill time shortens as |f| falls) exists to match the observed "no storms near the equator" on the globe. On the disc f is 2 Omega everywhere, or 0 when stationary, so applying it there would kill a stationary-disc seed at once. The sim uses the full life on both discs (f-ratio 1).
- **Centrifugal figures** (`discCentrifugal`, sidereal rate, the app's radius 6,371.0088 km): unscaled disc (pi R = 20,015 km) 0.106 m/s^2 = 1.09 % of g, rim speed 1,459.5 m/s (6.12.7 says 1,459); Equator scale (12,742 km) 0.068 m/s^2 = 0.69 %, 929 m/s; the globe's equator 0.034 m/s^2 = 0.35 %, 465 m/s (g = 9.80665 m/s^2).
- **The spin table** (`presetSpinTable()`, fixture `tests/fixtures/air-spin-table.json`, regenerate with `npx vite-node scripts/build-air-spin-table.ts`): a seed at each preset's first tropical-storm position, a sim day and a half. Mean angular momentum round the seed (R^2/s, counter-clockwise positive):

| Preset | Recorded | Globe | Disc, stationary | Disc, spinning |
|---|---|---|---|---|
| Katrina (24.5 N) | counter-clockwise | +0.0033 counter-clockwise | none (1e-19) | +0.0037 counter-clockwise |
| Haiyan (6.1 N) | counter-clockwise | +0.0010 counter-clockwise (weak: f is small) | none | +0.0037 counter-clockwise |
| Yasi (13.2 S) | clockwise | -0.0020 clockwise | none | +0.0037 counter-clockwise |
| Catarina (28.6 S) | clockwise | -0.0036 clockwise | none | +0.0037 counter-clockwise |

  The spinning disc gives the same size at every place (to 1 %, tested) and the same sign for every storm, so on that what-if Yasi and Catarina turn the opposite way to the record. The table states that and nothing more.

## 6. Open points for Vikram / Arjun

1. **Flat panel:** the wiki states a cause (section 2) and states a stationary Earth; the cells are set as in the section 2 table (they differ from the first draft, which had one `cyclone-spin` cell on all four maps).
2. **5 degrees:** a rounding of 4.34 and 4.50; say if you would rather use 4.5 exactly.
3. **Frame choice** (section 3 note): Earth-frame Coriolis-only solve, Space view derived by transformation.
4. **Types:** `Demo` in sources.ts gained `"cyclones"`. `PhotoRecord.demo` and the app's demo registry are Vikram's/Rohan's.
5. **Wind numbers shown:** 1-minute (JTWC/NHC) by default, 10-minute alongside; Arjun to confirm.

## 7. Per-preset facts for the layout (Aditya's request; all from `src/core/cyclone-storms.ts`, i.e. the agencies' files)

Positions are the recorded 6-hourly best-track points (UTC). "Seed" is the first point at 34 kt or more, where the demo drops the low. Spin is by hemisphere (the observed rule, NOAA/BoM, section 1).

| Preset | Name and year (as recorded) | Basin, hemisphere, spin | Track: first, seed, peak, last | Peak (1-min) | Track source |
|---|---|---|---|---|---|
| katrina | Hurricane Katrina, 2005 | North Atlantic, north, counter-clockwise | 23.1 N 75.1 W (23 Aug 18Z); seed 24.5 N 76.5 W (24 Aug 12Z); peak 26.3 N 88.6 W (28 Aug 18Z); last 40.1 N 82.9 W (31 Aug 06Z); 34 points | 150 kt, 902 mb | NHC HURDAT2 AL122005 |
| haiyan | Typhoon Haiyan (Yolanda in the Philippines), 2013 | Western North Pacific, north, counter-clockwise | 6.6 N 161.6 E (2 Nov 06Z); seed 6.1 N 152.0 E (4 Nov 00Z); peak 10.2 N 129.1 E (7 Nov 12Z); last 21.6 N 107.3 E (11 Nov 00Z); 36 points | 170 kt (JMA 10-min: 125 kt), 895 mb | IBTrACS v04r01 2013306N07162 |
| yasi | Severe Tropical Cyclone Yasi, 2011 | South Pacific / Coral Sea, south, clockwise | 14.3 S 173.7 E (29 Jan 00Z); seed 13.2 S 170.2 E (30 Jan 00Z); peak 17.1 S 148.1 E (2 Feb 06Z); last 24.7 S 130.9 E (6 Feb 12Z); 35 points | 135 kt (BoM 10-min: 110 kt) | IBTrACS v04r01 2011028S13180 |
| catarina | Hurricane Catarina, 2004 (unnamed in the record; named for the Brazilian state it struck) | South Atlantic, south, clockwise | 28.6 S 41.8 W (25 Mar 18Z, also the seed); peak 29.3 S 45.6 W (27 Mar 06Z); last 28.5 S 50.1 W (28 Mar 12Z); 12 points | 75 kt, 981 mb | IBTrACS v04r01 2004086S29318 |

Caveats for the labels: Haiyan's seed is 6.1 N, just outside the 5 degree band, so its spin on the globe is weak (the table in 5b); the track starts as a depression, so "first point" is not "formed here". Years and names above are the record's, not from memory.

**Observed-rule source line (one line):** "Hurricanes turn counter-clockwise in the Northern Hemisphere and clockwise in the Southern: NOAA Hurricane Research Division FAQ; Australian Bureau of Meteorology, What is a tropical cyclone?" (claims `cyclone.rotation.noaa`, `cyclone.rotation.bom`). Not "every storm on record": no source says "every".

**Pictures (public domain per the Commons file page; Kabir to confirm; none downloaded or resized yet):**

| Preset | First choice (credit as on the page) | Second choice |
|---|---|---|
| Katrina | Katrina 2005-08-28 1700Z.jpg, NASA (Worldview MODIS), 28 Aug 2005, 5400 x 7200 | Katrina 2005-08-28 1545Z.jpg, US NOAA, 1919 x 1198 |
| Haiyan | Haiyan 2013-11-07 1350Z.jpg, NASA Terra MODIS (EOSDIS Worldview), 7 Nov 2013 | Typhoon Haiyan viewed from International Space Station.jpg, NASA/Karen Nyberg, 9 Nov 2013 |
| Yasi | Yasi 2011-02-02 0335Z.jpg, NASA/Aqua-MODIS (EOSDIS Worldview), 2 Feb 2011 | Yasi Feb 2 2011 0632Z.jpg, NOAA Environmental Visualization Lab (MTSAT-2 globe view) |
| Catarina | Catarina 2004-03-27 1630Z.jpg, Jeff Schmaltz, MODIS Rapid Response Team, NASA/GSFC | Hurricane Catarina from the ISS on March 26 2004.jpg, NASA astronaut photograph ISS008-E-19646 |

Cloud spirals turn the way the rule says in the four first choices (I looked at them). Captions say only the hemisphere, the spin direction from above, the date and the instrument.

**Flat cause:** see section 2 (the wiki states one in words, and states a fixed Earth; no calculation).
