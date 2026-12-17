# Sources and citations (Methods & sources page)

The data is `src/core/sources.ts`: `SOURCES` (27 sources, each with URL, retrieval date and whether the page or only a search excerpt was read), `CLAIMS` (31 figures with source ids, a short exact quote and a locator), `FLAT_HEIGHT_FIGURES` and `FLAT_HEIGHT_CHOICE` (where the flat-model sources disagree). The page should be generated from it. Nothing in it is from memory.

The flat-model defaults come from the same place (`src/core/flat-figures.ts`): 32 miles across and 3,000 miles up, as 51.499008 km and 4,828.032 km, for the Sun and the Moon. `src/core/sources.test.ts` checks that every number on the page equals the number the app uses.

## Checking the links and quotes

    NODE_OPTIONS="--dns-result-order=ipv4first --network-family-autoselection-attempt-timeout=500" npx vite-node scripts/check-sources.ts

Result on 2026-12-17: 27 links (22 ok); 19 quotes found on the live page; 0 quotes missing. Not checkable by script, each read by hand that day:

- `rowbotham-1881` (sacred-texts.com, Cloudflare returns 403 to scripts): 5 quotes, chapters V, VI, IX and X.
- `nga-wgs84` (earth-info.nga.mil did not answer from this machine): the WGS 84 values were read from the search excerpt of the document; `epsg-wgs84` (reachable, names NGA as its source) gives the same two numbers.
- `airportia` and `airmiles` (403 to scripts): used by the flight data; the flight pages and dates are in `routes.json`.
- `globe.stars`: the VizieR page is built by JavaScript.

## Things the sources say that differ from what we were told

- The Flat Earth Wiki's Sun and Moon pages give 32 miles across and "several thousand miles" up, with no number. Its "Distance to the Sun" page gives two: about 3,000 miles (straight-line model) and about 6,000 miles (Electromagnetic Acceleration). Rowbotham himself (1881, ch. V) has the Sun at 700 statute miles and every luminary within 1,000; his 1865 edition says "less than 4,000". The figure "Rowbotham: 3,000 miles" that circulates (for example on Wikipedia) is not in the text of either edition we read.
- Gleason's map is dated 1892; the patent on its time-chart device was granted on 23 May 1893 (filed 15 August 1892).
- The Yale Bright Star Catalogue is credited to Hoffleit and Warren (1991) and is not called public domain. `public/data/stars.json` said "Public-domain data." until this change.
