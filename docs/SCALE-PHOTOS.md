# Demo 7, "A sense of scale": the "View from here" photographs (Karan, 2026-12-18)

Files: `public/photos/scale-*.jpg` (15, each 200 KB or less, metadata removed), records in `public/photos/photos.json` (demo `scale`, kind `scale-view`, a `scale` block), built from `scripts/photo-list.json` by `scripts/build-photos.ts --only=scale-`. Core: `src/core/scale-photos.ts`. Tests: `tests/scale-photos.test.ts`. Author, licence, licence URL and the file page are read from the Commons file page by the build script; the captions are ours and say what the file page says.

Each record's `scale` block holds only what the source states: `viewFromM` (or `depthM`) with `viewFromStated`, the source's own words; `lensFocalMm` and `fovDeg` only if stated (none is); `looking`, what the picture looks at. The caption line is built by `viewFacts()`: "Taken from <the source's words>" or "Height not stated by the source", and "Lens: not stated". No prediction or overlay is attached to any of them.

## What is there

| Step | Photographs | Height as the source states it |
|---|---|---|
| Person (1.75 m) | Biarritz, a ship at the horizon (CC BY-SA 4.0, Artistosteles) | about 1.6 m, standing; telephoto lens, focal length not given |
| Car | none | |
| Double-decker bus (4.42 m) | Biarritz promenade, a ship at the horizon (CC BY-SA 4.0, Artistosteles) | about 4 m; telephoto, focal length not given |
| Statue of Liberty, tallest tree, Eiffel Tower | none | |
| Burj Khalifa | Dubai and the sea from the At the Top SKY deck (CC BY 2.0, Guilhem Vellut) | the page names the deck, no height |
| Mount Everest | none | |
| Airliner | Adak Island from JAL57's window (CC BY-SA 4.0, Jidanni) | 35,996.573 ft, FL360, in the photographer's flight data |
| Mariana Trench | the southern wall of the Western Pool, from the submersible DSV Limiting Factor (CC BY-SA 4.0, Vlvescovo) | an estimated depth of 10,800 m. Not a view towards a horizon: the wall in the submersible's light |
| Concorde | sunset from Concorde G-BOAB, 1984 (CC BY 2.0, M McBey) | cruising at 55,000 feet, in the photographer's words |
| Highest jump (41.4 km) | Thai balloon, Openspace Project, 2011 (CC BY-SA 2.0); Armadillo Aerospace Stiga rocket camera, 2011 (CC BY 3.0) | the balloon: "burst at altitude 29,394 m" (the burst altitude, not necessarily this frame); the rocket: apogee "near 140,000 ft" (not necessarily this frame) |
| Karman line | first photograph of Earth from space, V-2 rocket, 24 October 1946 (Public domain, PD-USGov on the file page) | 105 km (65 miles) |
| ISS | two NASA photographs of the horizon (18 Nov 2024, 20 Apr 2025) | NASA's captions say 261 and 258 miles. These are 420 and 415 km, so they differ from the 250 miles (402 km) the step uses: NASA's own round figure |
| Width of the contiguous US | Suomi NPP, most of North America (Public domain, NASA) | about 826 km (the file page); a composite of swaths, as the caption says |
| Earth and Moon | Apollo 17, the whole Earth (Public domain, NASA); Artemis II, the Moon and the Earth in one frame, 6 April 2026 (Public domain, NASA) | Apollo 17: about 45,000 km per NASA Earth Observatory, about 29,400 km per the Commons file page (they disagree; the record uses NASA's and says so; NASA's image catalogue gives none); Artemis II: none stated. In the Artemis II frame the Moon looks larger than the Earth because the spacecraft is much nearer to it (NASA's caption says the Earth is "tiny compared to the Moon") |
| Moon's distance (optional) | Earth and Moon photographed by HiRISE at Mars (Public domain, NASA/JPL-Caltech/University of Arizona) | 142 million km; the page says the Earth is about 90 pixels across and the Moon 24 |

## Not found, and what was tried

Car, Statue of Liberty, tallest tree, Eiffel Tower, Everest summit. Searched Commons by keyword and by category ("Views from the Eiffel Tower", "Views from the Statue of Liberty", the Everest and summit categories, airliner and observation-deck categories, drone and "photographed from a height of 100 metres" phrases). What exists:

- Statue of Liberty and Eiffel Tower: many photographs from the crown and the tower, almost all of city streets. None states a height or looks towards a horizon with the horizon in view; not used.
- Everest: portraits of climbers on the summit and views of Everest from below (Kala Patthar, aircraft, the Space Station). No photograph of the view from the summit. The two summit portraits were looked at and set aside.
- Car and tallest tree: no photograph from a car's roof height that shows a horizon, and none from a tree's crown.
- "View from here" at 93 to 330 m over the sea: no photograph found with a stated height.

Also set aside: a Mars Global Surveyor image of the Earth and Moon (the file page gives no author, and the build script refuses a record without one); balloon photographs whose pages give no altitude (RITCHIE-1, another weather balloon); a 1947 V-2 panorama (above 100 miles, so higher than the step); the Galileo Earth-and-Moon image (a composite, with the Moon placed in the frame, not to scale); airliner photographs that state no altitude.

## Notes for the licence check (Kabir)

- Licences are the ones the file pages show: CC BY 2.0 / 3.0, CC BY-SA 2.0 / 4.0, and Public domain (NASA; and one U.S. Army / White Sands photograph tagged PD-USGov). For the public-domain non-NASA file the licence URL is the file page itself, because Commons gives no separate licence page; `src/core/photos.test.ts` allows exactly that.
- NASA wording: the credit line names NASA; the NASA records link NASA's media-guidelines page as the licence page. None of the captions says "public domain" for NASA material in prose; the licence field repeats what Commons shows.
- CC BY and CC BY-SA records carry the modification note (resized, recompressed, metadata removed). BY-SA photographs are shown with their attribution; nothing here relicenses them.
- The Biarritz, Concorde and Thai-balloon descriptions are the photographers' own; nothing in the captions adds to them.

## Gallery fields (Aditya's gallery design, 2026-12-18)

Every scale photo's `scale` block now also carries `title`, `description` (one line), `alt` (what is visible; no prediction), `taken` (when and where, as the file page or NASA's caption gives it, as text), and `thumbFile` / `thumbWidth` / `thumbHeight` (a 720 px wide copy for the corner gallery, 31-164 KB; the full file, up to 1600 px, is for the enlarged view). `viewFacts()` returns all of them. `scripts/check-credits.ts` requires each of them, that the thumb exists, is 640-720 px wide, under 200 KB, with no metadata, and that the manifest's size matches. `node scripts/make-scale-thumbs.ts` makes the thumbs from the full files (run it after `build-photos.ts` rewrites a scale photo).

Two things confirmed against NASA for the mock-up photos:
- **Apollo 17 distance.** NASA's Earth Observatory ("History of the Blue Marble", read 2026-12-18) says "from a distance of about 45,000 km (28,000 mi)". The 29,400 km is the Commons file page's (and Wikipedia's, which cites a reference not read here). NASA's image catalogue (NSSDC) says "Distance/Range (km): N/A". The record gives NASA's figure and the file page's, and says they disagree.
- **DSCOVR "Globe epc 2015198".** NASA's EPIC gallery says the Moon's transit was on 16 July 2015, 16:30 to 20:10 EDT (20:30 UT on 16 July to 00:10 UT on 17 July). The file name's 2015198 is day 198 = 17 July (UT), and the gallery's last transit frames are 2015198000709, 003208 and 004604 (UT), so the frame is from the last minutes of the transit; its exact time is not stated on the Commons page, whose date (4 August 2015) is when NASA published it, not when it was taken. This image is not in the gallery: it is Aditya's mock-up.
