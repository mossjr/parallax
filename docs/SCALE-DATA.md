# Demo 7, "A sense of scale": data, sources and numbers (Karan, 2026-12-18)

Code: `src/core/scale.ts` (steps, frames, facts), `src/core/scale-sources.ts` (sources and claims), `src/demos/scale/methods.ts` (Methods block, not yet on the page, see below). Tests: `src/core/scale.test.ts`, `src/demos/scale/methods.test.ts`.
Every size is a claim with a source, a quote under 25 words, a locator and the date read (2026-12-18). `scripts/check-sources.ts` found the quote on every page a script can read; four pages answer scripts with a 403 (the Eiffel Tower, AP, two FAI pages) and were read by hand, as were the PDFs (NASA, TfL, USGS) and the JavaScript-built Burj Khalifa page. Feet and miles are converted with the exact definitions (our arithmetic).

## The steps (the brief's 16, plus the optional distance frame)

The brief's order is kept except that the Statue of Liberty (92.99 m) comes before the tallest tree (115.5 m), so every step from the car on is larger than the last. The car (1.435 m) is lower than the person (1.75 m), so the first move is a slight zoom in.

| Step | Size and source (read 2026-12-18) |
|---|---|
| Person | 1.75 m: CDC, mean height of US men 20 and over (as Over the horizon) |
| Car | 1.435 m high, 4.63 m long: Toyota Corolla saloon, Toyota Ireland specifications |
| Double-decker bus | 4.42 m high, 11.232 m long: New Routemaster, unladen, Transport for London specification (PDF). Stands in for "a house", see below |
| Statue of Liberty | 92.99 m ground to the tip of the torch: National Park Service, Statue Statistics |
| Tallest known tree | 379 ft = 115.52 m: NPS Redwood National and State Parks FAQ. The page says the title changes over time and does not name the tree |
| Eiffel Tower | 330 m (1,083 ft) since 15 March 2022: the Tower's own page |
| Burj Khalifa | 828 m architectural: CTBUH Skyscraper Center (829.8 m to the tip, listed as a disagreement) |
| Mount Everest | 8,848.86 m above sea level: AP, on the joint Chinese and Nepali announcement of 8 December 2020 |
| Airliner at cruise | 35,000 ft = 10,668 m: NASA technical report 20110014792, "Typical cruise speeds at 35,000 ft are Mach 0.785 for the 737-800 and Mach 0.84 for the 777-200LR" |
| Mariana Trench | 10,935 m below sea level, Challenger Deep: NOAA Ocean Exploration |
| Concorde at cruise | 55,000 to 60,000 ft: National Air and Space Museum; the step uses 60,000 ft = 18,288 m |
| Highest freefall jump | 41,422 m, Alan Eustace, 24 October 2014: Guinness World Records. Baumgartner's FAI-verified exit altitude, 38,969.4 m, is in the card's sentence |
| Karman line | 100 km: FAI statement. The same page reports analyses arguing for 80 km: listed as a disagreement |
| ISS | 250 miles = 402.3 km: NASA Station Science 101. Varies by tens of km; the brief's "~420 km" is not on a NASA page we read, so it is not used |
| Width of the contiguous US | 2,892 statute miles = 4,654.2 km, West Quoddy Head to Point Arena, computed to mean sea level: USGS (PDF) |
| Earth and Moon | radii 6,371.0088 and 1,737.4 km (existing Earth and Moon claims); the Moon's diameter is two radii, 3,474.8 km, shown as 3,475 km |
| Moon's distance (optional) | 384,400 km mean distance (existing claim); frame width = distance plus both radii |

## Not included, and why

- A house: no primary page gives a typical house height. The pages that do are builders' blogs with ranges that disagree (6 to 8 m, 8 to 10 m for the same kind of house); a government permitted-development page gives limits, not heights. The bus is in the same size range and has a published figure. If Kyle wants a house, one named house with a published height would do.
- A lighthouse: the Cape Hatteras light (58.58 m) is already an Over the horizon object and appears in the tree's sentence.
- An outline of the United States: the step is a width; the outline is the drawing, which is Aditya's. A public-domain outline (Natural Earth) would need its own source line.

## What each card computes (all on the IUGG sphere, R = 6,371.0088 km, k = 0)

**The picture is the layout's** (ARCHITECTURE 6.9.2, D52): desktop 1064 x 632 px with the object 400 px high (aspect 1.684, fill 0.633), tablet 820 x 514 with 360 px (1.595, 0.700), phone 390 x 394 with 210 px (0.990, 0.533). `scaleFacts(id, { layout })` takes the preset (or `aspect` and `fill`, which override it); with none of them it uses the first draft's 16:9 and 0.5 as a documented stand-in. Frame: height = object size / fill, width = aspect x height. **A cited width may widen the frame**: the car's length (4.63 m, Toyota Ireland) and the bus's length (11.232 m, TfL) are in the data (`widthM`, each a claim with a quote), and if such a width would take more than 0.86 of the picture's width the frame is widened until it takes exactly 0.86. The United States' arc (its width on screen, 2R sin(W/2R)) and the two Earth-Moon frames take 0.86 of the width. A width that is only the drawing's (Everest's base, the tree, the towers) is not in the data and never changes the frame; a test checks that only the car and the bus carry one. The card says "in this picture, W wide" (`pictureWidth`), so each figure refers to the picture it is printed beside.

The horizon distance is along the surface, R acos(R/(R+h)); the sight line is sqrt(2Rh + h^2); the dip is the same central angle. The drop is x^2 / (R + sqrt(R^2 - x^2)) at the picture's half-width x (no cancellation; the naive R - sqrt(R^2 - x^2) is wrong in the third figure at x = 1 m), also given as a share of the frame height (`dropFractionOfFrame`) and in pixels (`dropPixels`). The curve "turns past vertical" once the half-width reaches R (the two Earth-Moon frames), and then there is no single drop.

Desktop layout (the figures Vikram asked to be confirmed are in the Everest and ISS rows: Everest 10.9 m = 0.49 px, the ISS at 402.3 km 22.5 km; at Aditya's 420 km it would be 24.5 km; both are tests):

| # | Step | Size | Horizon from the top (surface) | Dip | Picture (w x h) | Drop at the picture's edge | Drop in px (632 px high) |
|---|---|---|---|---|---|---|---|
| 1 | A person | 1.75 m | 4.72 km | 0.04° | 4.655 m x 2.765 m | 0.425 µm | <0.001 |
| 2 | A car | 1.435 m | 4.28 km | 0.04° | 5.384 m x 3.198 m (set by a width) | 0.569 µm | <0.001 |
| 3 | A double-decker bus | 4.42 m | 7.5 km | 0.07° | 13.06 m x 7.758 m (set by a width) | 3.35 µm | <0.001 |
| 4 | The Statue of Liberty | 92.99 m | 34.42 km | 0.31° | 247.4 m x 146.9 m | 1.2 mm | 0.0052 |
| 5 | The tallest known tree | 115.5 m | 38.37 km | 0.35° | 307.3 m x 182.5 m | 1.85 mm | 0.0064 |
| 6 | The Eiffel Tower | 330 m | 64.84 km | 0.58° | 877.8 m x 521.4 m | 15.1 mm | 0.018 |
| 7 | Burj Khalifa | 828 m | 103 km | 0.92° | 2.2 km x 1.31 km | 95.2 mm | 0.046 |
| 8 | Mount Everest | 8.85 km | 336 km | 3.02° | 23.54 km x 13.98 km | 10.87 m | 0.49 |
| 9 | An airliner at cruise | 10.67 km | 368 km | 3.31° | 28.38 km x 16.86 km | 15.8 m | 0.59 |
| 10 | The Mariana Trench | 10.94 km | n/a | n/a | 29.09 km x 17.28 km | 16.6 m | 0.61 |
| 11 | Concorde at cruise | 18.29 km | 482 km | 4.34° | 48.65 km x 28.9 km | 46.43 m | 1.0 |
| 12 | The highest freefall jump | 41.42 km | 725 km | 6.52° | 110 km x 65.45 km | 238.2 m | 2.3 |
| 13 | The Karman line | 100 km | 1,121 km | 10.09° | 266 km x 158 km | 1.39 km | 5.6 |
| 14 | The International Space Station | 402 km | 2,207 km | 19.85° | 1,070 km x 636 km | 22.51 km | 22 |
| 15 | The width of the contiguous United States | 4,654 km | n/a | n/a | 5,292 km x 3,144 km (set by a width) | 576 km | 120 |
| 16 | The Earth and the Moon | 16,217 km | n/a | n/a | 18,857 km x 11,201 km (set by a width) | curve turns past vertical | n/a |
| 17 | The Moon's distance (optional) | 392,508 km | n/a | n/a | 456,405 km x 271,098 km (set by a width) | curve turns past vertical | n/a |

Tablet and phone, drop in px at the picture's edge (820 x 514 and 390 x 394):
- tablet: person 0.000064, burj 0.030, everest 0.32, airliner 0.39, karman 3.7, iss 15, us 89
- phone: person 0.000025, burj 0.012, everest 0.13, airliner 0.15, karman 1.4, iss 5.7, us 42


## Refraction

The main figures are geometric (k = 0). An optional note gives the horizon with a k (the standard 1/7 by default: about 8% farther) for steps whose top is 1,000 m or lower, the range the Over the horizon calculator covers; the k values we cite are surface-layer values and say nothing about a ray from 10 km up.

## Open questions

- Order: the brief's order puts the tree before the statue; swapped here so the zoom is outward from the car on, on all three layouts (the first move, person to car, depends on the layout). Fill and shape are settled by D52 (the layout's).
- The flat model draws no Earth or Moon sphere, so the last two frames show the globe sources' sizes; Methods says so. Whether the flat model should show its own Moon figure there is Vikram's and Aditya's call (the figures are in `flat-figures.ts`).
- Methods block: written, tested, not wired to the page. Add the section to `scripts/build-methods.ts` and the demos list in `src/app/methods-render.ts` when the demo is routable.
- `SOURCES_REVIEWED` is now 2026-12-18 (these sources were read today).

## The Mariana Trench cut (scale-2; design and data by Aditya, built by Rohan)

The trench step draws a sideways cut from one bathymetric profile. The numbers are in `src/demos/scale/trench.ts` (112 [latitude, elevation m] pairs, copied unedited from `docs/design/gen/trench_gebco2020.json` on `design-scale`, 9475e40).

- Source: GEBCO_2020 Grid (GEBCO Compilation Group, 2020), 15 arc-second, public domain with acknowledgement. Documentation and terms of use: https://dap.ceda.ac.uk/bodc/gebco/global/gebco_2020/ (both PDFs, URLs in the header of `trench.ts`). Read through the Open Topo Data public API on 2026-12-18. The DOI of the 2020 grid has NOT been checked, so none is quoted.
- Line: north-south along 142.592 E; 0.01 degree steps (about 1.1 km) from 10.97 to 11.77 N, 0.05 degree (about 5.6 km) outside, 10.20 to 12.50 N. Nothing smoothed or edited. Lowest sample 10,927 m, 8 m above the cited 10,935 m (NOAA, `scale.trench`), which the label and the mark use.
- Drawing: x px = (lat - 11.37) x 111,195 m x s / 8 from the Deep (south on the left); y = sea surface at that compressed distance + depth x s. Depth is to scale; the ground is compressed x8, said in a tag, on the scale bar and by a second strip with nothing compressed. The sea surface follows the globe curve over the same compressed distance (about 1.3 km down at the south edge).
- Computed, not cited: wall slopes 5.8 degrees (south) and 8.4 degrees (north) over 44.5 km each side.
- For Karan: these are constants in `trench.ts` and one limits line in `methods.ts`, not registry claims. Add a source entry (GEBCO_2020 Grid, its terms of use, the NOAA 10,935 m record) in `scale-sources.ts` if you want the quote check to cover them.
- Not built: Aditya's "real length and how many pixels it is here" second line under the symbol captions (for example "66 m is 2.5 px"). No cited length for the drawn airliner, Concorde, balloon and station exists in core; needs Karan, then one line each in `markerNote`.
- Not built: the car and the bus "zoomed out a little" (269 and 261 px tall) and standing right of centre. That changes `frameFor` in core (the frame width the card's drop figures refer to), so it is Karan's change.
