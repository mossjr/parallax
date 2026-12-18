# Demo 7, "A sense of scale": data, sources and numbers (Karan, 2026-12-18)

Code: `src/core/scale.ts` (steps, frames, facts), `src/core/scale-sources.ts` (sources and claims), `src/demos/scale/methods.ts` (Methods block, not yet on the page, see below). Tests: `src/core/scale.test.ts`, `src/demos/scale/methods.test.ts`.
Every size is a claim with a source, a quote under 25 words, a locator and the date read (2026-12-18). `scripts/check-sources.ts` found the quote on every page a script can read; four pages answer scripts with a 403 (the Eiffel Tower, AP, two FAI pages) and were read by hand, as were the PDFs (NASA, TfL, USGS) and the JavaScript-built Burj Khalifa page. Feet and miles are converted with the exact definitions (our arithmetic).

## The steps (the brief's 16, plus the optional distance frame)

The brief's order is kept except that the Statue of Liberty (92.99 m) comes before the tallest tree (115.5 m), so every step from the car on is larger than the last. The car (1.435 m) is lower than the person (1.75 m), so the first move is a slight zoom in.

| Step | Size and source (read 2026-12-18) |
|---|---|
| Person | 1.75 m: CDC, mean height of US men 20 and over (as Over the horizon) |
| Car | 1.435 m: Toyota Corolla saloon, Toyota Ireland specifications |
| Double-decker bus | 4.42 m: New Routemaster, unladen, Transport for London specification (PDF). Stands in for "a house", see below |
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
| Earth and Moon | radii 6,371.0088 and 1,737.4 km (existing Earth and Moon claims) |
| Moon's distance (optional) | 384,400 km mean distance (existing claim); frame width = distance plus both radii |

## Not included, and why

- A house: no primary page gives a typical house height. The pages that do are builders' blogs with ranges that disagree (6 to 8 m, 8 to 10 m for the same kind of house); a government permitted-development page gives limits, not heights. The bus is in the same size range and has a published figure. If Kyle wants a house, one named house with a published height would do.
- A lighthouse: the Cape Hatteras light (58.58 m) is already an Over the horizon object and appears in the tree's sentence.
- An outline of the United States: the step is a width; the outline is the drawing, which is Aditya's. A public-domain outline (Natural Earth) would need its own source line.

## What each card computes (all on the IUGG sphere, R = 6,371.0088 km, k = 0)

Frame: the object fills half the frame's height (the width for the United States and the two bodies); width = aspect x height (16:9). The horizon distance is along the surface, R acos(R/(R+h)); the sight line is sqrt(2Rh + h^2); the dip is the same central angle. The drop is R - sqrt(R^2 - x^2) at the frame's half-width x, computed without cancellation, and the card also gives it as a share of the frame height (`dropFractionOfFrame`), so a renderer can say how many pixels it is (`dropPixels`). The curve "turns past vertical" once the half-width reaches R (the two Earth-Moon frames), and then there is no single drop.

At 1,080 px the drop is under a thousandth of a pixel for a person, about 0.1 px at Burj Khalifa, about 1.2 px at Everest, 13 px at the Karman line and 54 px at the ISS.

| # | Step | Size | Horizon from the top (surface) | Dip | Frame (w x h) | Drop at the frame's edge | Drop / frame height |
|---|---|---|---|---|---|---|---|
| 1 | A person | 1.75 m | 4.72 km | 0.04° | 6.22 m x 3.5 m | 0.76 µm | 2.2e-7 |
| 2 | A car | 1.435 m | 4.28 km | 0.04° | 5.1 m x 2.87 m | 0.511 µm | 1.8e-7 |
| 3 | A double-decker bus | 4.42 m | 7.5 km | 0.07° | 15.7 m x 8.84 m | 4.85 µm | 5.5e-7 |
| 4 | The Statue of Liberty | 92.99 m | 34.42 km | 0.31° | 330.6 m x 186 m | 2.14 mm | 1.2e-5 |
| 5 | The tallest known tree | 115.5 m | 38.37 km | 0.35° | 410.7 m x 231 m | 3.31 mm | 1.4e-5 |
| 6 | The Eiffel Tower | 330 m | 64.84 km | 0.58° | 1.17 km x 660 m | 27 mm | 4.1e-5 |
| 7 | Burj Khalifa | 828 m | 103 km | 0.92° | 2.94 km x 1.66 km | 170 mm | 1.0e-4 |
| 8 | Mount Everest | 8.85 km | 336 km | 3.02° | 31.46 km x 17.7 km | 19.4 m | 0.1% |
| 9 | An airliner at cruise | 10.67 km | 368 km | 3.31° | 37.93 km x 21.34 km | 28.2 m | 0.1% |
| 10 | The Mariana Trench | 10.94 km | n/a | n/a | 38.88 km x 21.87 km | 29.7 m | 0.1% |
| 11 | Concorde at cruise | 18.29 km | 482 km | 4.34° | 65.02 km x 36.58 km | 83 m | 0.2% |
| 12 | The highest freefall jump | 41.42 km | 725 km | 6.52° | 147 km x 82.84 km | 425.6 m | 0.5% |
| 13 | The Karman line | 100 km | 1,121 km | 10.09° | 356 km x 200 km | 2.48 km | 1.2% |
| 14 | The International Space Station | 402 km | 2,207 km | 19.85° | 1,431 km x 805 km | 40.28 km | 5.0% |
| 15 | The width of the contiguous United States | 4,654 km | n/a | n/a | 9,103 km x 5,120 km | 1,913 km | 37.4% |
| 16 | The Earth and the Moon | 16,217 km | n/a | n/a | 32,434 km x 18,244 km | curve turns past vertical | n/a |
| 17 | The Moon's distance (optional) | 392,508 km | n/a | n/a | 785,017 km x 441,572 km | curve turns past vertical | n/a |

- A person: Two people this tall, standing on calm water, are hidden from each other by the curve beyond 9.44 km, with no refraction.
- A car: A standing person (1.75 m) is 1.22 times the height of this car.
- A double-decker bus: This bus is 2.53 times the height of a person.
- The Statue of Liberty: The tallest known tree (115.5 m) is 22.5 m taller than the Statue of Liberty from the ground to the torch.
- The tallest known tree: The tallest known tree is 1.97 times the height of the Cape Hatteras light (58.6 m).
- The Eiffel Tower: The Eiffel Tower is 3.55 times the height of the Statue of Liberty from the ground to the torch.
- Burj Khalifa: Burj Khalifa is 2.51 times the height of the Eiffel Tower.
- Mount Everest: From the summit the horizon is 336 km away along the surface.
- An airliner at cruise: From a cruising airliner the horizon is 368 km away along the surface, and it sits 3.31° below eye level.
- The Mariana Trench: The Mariana Trench is 2.09 km deeper than Mount Everest is high.
- Concorde at cruise: Concorde's cruise altitude is 1.71 times that of an airliner.
- The highest freefall jump: Felix Baumgartner stepped out at 38.97 km (FAI). Alan Eustace's exit was 2.45 km higher.
- The Karman line: The line is a convention. The FAI uses 100 km, and the same page reports analyses that argue for 80 km.
- The International Space Station: The station orbits at 4.02 times the height of the Karman line.
- The width of the contiguous United States: The widest line across the 48 states is 41.9° of the globe's surface, 4,654 km of arc. A straight line between its ends is 103 km shorter, and passes 420 km below the surface at its middle.
- The Earth and the Moon: The Earth's diameter is 3.67 times the Moon's. From a 2 m eye height over a smooth surface, the horizon is 5.05 km away along the surface on the Earth and 2.64 km on the Moon.
- The Moon's distance: The Moon is 384,400 km away, 30.2 Earth diameters, measured centre to centre.


## Refraction

The main figures are geometric (k = 0). An optional note gives the horizon with a k (the standard 1/7 by default: about 8% farther) for steps whose top is 1,000 m or lower, the range the Over the horizon calculator covers; the k values we cite are surface-layer values and say nothing about a ray from 10 km up.

## Open questions

- Order and fill: the brief's order puts the tree before the statue; swapped here so the zoom is monotone. The fill (0.5) and the stage shape are parameters of `frameFor`.
- The flat model draws no Earth or Moon sphere, so the last two frames show the globe sources' sizes; Methods says so. Whether the flat model should show its own Moon figure there is Vikram's and Aditya's call (the figures are in `flat-figures.ts`).
- Methods block: written, tested, not wired to the page. Add the section to `scripts/build-methods.ts` and the demos list in `src/app/methods-render.ts` when the demo is routable.
- `SOURCES_REVIEWED` is now 2026-12-18 (these sources were read today).
