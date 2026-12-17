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


## The register the Methods page reads (`SOURCE_ENTRIES`, round 3)

`src/core/sources.ts` exports `SOURCE_ENTRIES: Record<SourceId, SourceEntry>`: 47 entries, one per id used in a `MethodsBlock` plus the Over the horizon ids. Most are views of `SOURCES` (same URL and date, nothing typed twice). `source-entries.test.ts` checks that every id used in the three Methods blocks resolves, that every URL is https and every date ISO, that quotes are under 25 words and that every flat-side entry carries one. `scripts/check-sources.ts` now also opens every entry's URL and looks for its quote (2026-12-17: 0 missing; 8 quotes read by hand: a PDF, a 403 page, text inside a script, or an Internet Archive record).

Findings for the flat side, read on the primary pages:
- The Flat Earth wiki's Sun and Moon pages say 32 miles across and "several thousand miles" up. The only numbers for the height are on its Distance to the Sun page: about 3,000 miles (straight-line model), about 6,000 (Electromagnetic Acceleration). So the 3,000-mile figure cites `fes-wiki-sun-distance`, not `fes-wiki-sun`, and the Moon's height has no FES number at all (we use the Sun's and say so). Shenton's 2,550 miles is a Wikipedia statement (secondary).
- Rowbotham (1881, ch. V, p. 104): 700 statute miles. The "3,000 miles" attributed to him is in neither the 1865 nor the 1881 edition.
- Gleason: the patent describes a flat circular map with latitude circles from the pole to 90 degrees south; it does not state their spacing. The projection is called azimuthal equidistant by the Internet Archive record (an uploader's subject tag, so weak) and by a modern reproduction site; azimuthal equidistant means true distance from the pole, which is our Flight paths scale k = 1.
- The FES wiki explains the horizon two ways (perspective with a vanishing point at one arcminute; Electromagnetic Acceleration bending light up). Demo 5 uses the first.

## The Methods page (public/methods.html)

`npx vite-node scripts/build-methods.ts` writes `public/methods.html` from `APPROACH`, the five `methods` blocks (star-trails, sunrise-sunset, moon-face, flights, over-the-horizon), `SOURCE_ENTRIES` and `photos.json`; `src/app/methods-render.ts` is the renderer (pure; everything escaped; https links only) and `public/methods.css` its style (Aditya design 535f1a4). The page is static and works without JavaScript, so the same words serve readers and search engines. `src/app/methods-render.test.ts` fails if the committed file is out of date, if a cited source does not resolve, if a numeric default on the page differs from the app constant, or if a link is not https, mailto, an anchor or a site path. Rebuild after any change to a methods block, `sources.ts` or `photos.json`. The page carries `noindex` like the rest of the site until it is launched; remove the meta tag in `methods-render.ts` then.
