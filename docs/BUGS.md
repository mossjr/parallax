# Parallax: bugs (QA)

Severity: Blocker (do not deploy), High, Medium, Low, Info. Owner in brackets.

## Smoke test of 476607f (2026-12-17, Chrome 145 with GPU, port 5190, `?perf=off`)

| ID | Sev | Owner | Summary | Status |
|---|---|---|---|---|
| PX-1 | Blocker | Rohan | Mouse drag, wheel zoom and click-to-pick never reach the 3D view in either demo | FIXED, verified on 39e2786 |
| PX-2 | Low | Rohan | Outside view (globe) settles at distance 2.77: the globe is 106% of the viewport height at 1440×900, so it is clipped about 30 px top and bottom. The pin and most of the model are visible. Flat is fine (whole disc in frame) | PARTLY FIXED on 39e2786, downgraded to Low |
| PX-3 | Low | Rohan / Aditya | Altitude ruler labels are faint over the bright daytime sky (sunrise demo) | OPEN |
| PX-4 | Low | Rohan / Aditya | Title screen: the subtitle's last word and the "A Serious Goose Media app" footer sit over the globe's edge at 1440×900 | OPEN |
| PX-5 | Low | Rohan | Flat model, Outside view, zoomed in: the coastline is visibly pixelated | OPEN |

### PX-1 (Blocker)
- Steps: Begin, open Star trails (or Sunrise), Observer view. Drag across the 3D view, or scroll the wheel. In Outside view do the same, or click the model.
- Expected: Observer view looks around, Outside orbits, the wheel zooms, a click on the model moves the pin (the brief's shared controls, and the hint text "Drag to look around. Scroll to zoom").
- Actual: nothing happens. The look direction stays `az 0, alt 28, fov 75`, the camera position does not change, and picking is dead.
- Cause (confirmed): `src/styles/app.css` line 16, `#ui > * { pointer-events: auto; }` (specificity 1,0,0), beats line 17, `.screen { pointer-events: none; }` (0,1,0). The `section.screen.demo-screen` and `.labels` are direct children of `#ui`, so both become full-screen layers that take every mouse event before the canvas. `elementsFromPoint(500,400)` returns `DIV.hud-observer, DIV.labels, CANVAS` in the page and, before my test fix, `SECTION.screen.demo-screen` on top.
- Verified fix (injected in my browser only, nothing committed): `#ui > .screen, #ui > .labels { pointer-events: none }`, `#ui > .screen > * { pointer-events: auto }`, `#ui > .screen > .hud-observer { pointer-events: none }`. After it: the drag moved the look direction from az 0 / alt 28 to az 337 / alt 34, the wheel moved fov from 75 to 20, and the panel and Menu button still work.
- Not covered by this test: touch drag and pinch (same layers, so they should be fixed by the same change), and click-to-pick accuracy (±0.5° target in the test plan), which I'll check on the fixed build.

### PX-2 (Medium)
After the fly-in to a place the Outside camera ends close to the surface (globe at about 1.5 units, flat at about 2.4), so you see a coast, not the whole model with the pin, which the brief describes for the Outside view. It is hard to judge until PX-1 is fixed because the user cannot zoom out.

### PX-3, PX-4, PX-5
See the table. Screenshots are in my scratch directory and I can resend them.

## Verified in the same run (no bugs found)
- Typecheck, 155 unit tests and the production build pass. No console errors, warnings or unhandled rejections across the title, menu, both demos, the credits screen and a place search. **CSP was not exercised**: `vite preview` does not send `public/_headers`, so "no violations" here proves nothing. The CSP must be checked on the deployed site (Kabir's check, and my post-deploy check).
- Audio: no AudioContext exists before the first real click. After clicking Begin the context runs and Main Title plays. Entering a demo starts a demo track (queue of 10 left), and Menu and Title bring Main Title back. "Now playing" is shown in Sound and credits.
- Place search: one debounced request to Open-Meteo (the only third-party origin in the session), "Syd" gives Sydney first, and the fly-to ends at Sydney with the pole altitude equal to the latitude (33.9°).
- Hervey Bay (25.3°S) observer view facing south: Sigma Octantis is labelled near the centre of the circles and the pole altitude readout is 25.3°. The flat-model centre (21.3°) matches atan(5000 / (115.3° × 111.19 km/°)) by hand.
- Six star-trail photos (all six loaded and checked) and the first of the three sunset photos load, each with author, licence, source link, alt text and the resize note. The other two sunset photos were not opened, and no file page was checked against the manifest (NOT TESTED).
- 375px: no horizontal overflow on the title, menu or demo, and the panel becomes a bottom sheet.
- Privacy, terms, 404, soundtrack.json and mp3 Range (206) respond locally.

| PX-6 | Info | Rohan | Flat model parameters: the Light radius field shows "14,200 km" while the state and the sunrise readout say 14,153 km (the logged default). Looks like a display rounding in the field. Check that the stated parameters match everywhere | OPEN |
| PX-7 | Info | Aditya / Rohan | Flat model, Outside view: the dense star trails cover the map and the observer pin is hard to find. A design call | OPEN |

## Re-test of 39e2786 (2026-12-18, port 5190, `?perf=off`, real trusted mouse and touch events)

Result: **PASS, no blockers.**
- Typecheck, 163 tests and the build pass. Changes since 15866e5 are four files: camera.ts, starfield.ts, app.css and DECISIONS.md.
- PX-1 fixed. At (500,400) the top element is CANVAS and the panel and Menu still take clicks. Observer drag moved the look az 180 to 163 and alt 28 to 31. The wheel moved fov 75 to 20 (in) and 100 (out). Outside drag moved the camera and the wheel moved the distance from 2.77 to 1.39 (in) and 3.38 (out). Touch drag at 375px moved az 180 to 173. Sunrise demo: drag az 128 to 111 and wheel fov 85 to 26.
- Click-to-pick works: a click on the globe set the place to 7.83°S, 150.68°E (the Solomon Sea, where the pin shows). A click in empty space does nothing. Not measured: pick accuracy to the 0.5° target.
- Globe/Flat: 10 rapid flips ended on the correct final state (globe, morph 0) with no errors.
- Sunrise demo, London on 16 Dec: Globe sunrise 08:00, sunset 15:51, sun bearing 128° and 232°, time zone "Europe/London". Plausible, but not yet checked against my independent calculator (NOT TESTED).
- 375px: no horizontal overflow, bottom-sheet panel.
- No console errors, warnings or unhandled rejections in the whole run. The CSP is NOT exercised by `vite preview` (no `_headers`), so it must be checked on the deployed site.
- Not tested: GPU frame rate at full quality (this browser ran at about 23 fps with `?perf=off`), cross-fade and shuffle at track ends, reduced motion, photo file pages against the manifest, the astronomy oracle, Safari/iOS and the Range Worker on the real deploy.

## Full-plan run on the LIVE build 39e2786 (2026-12-17), new findings

| ID | Sev | Owner | Summary | Status |
|---|---|---|---|---|
| PX-8 | Medium | Rohan | No favicon, apple-touch-icon, Open Graph or Twitter tags, canonical link, or sitemap. Every page load requests /favicon.ico twice and gets a 404 (visible in the browser's network panel and console). Kyle's launch checklist (frontend standards section 4) requires the favicon, OG image 1200x630, twitter:card and apple-touch-icon. Only a description meta tag exists. | OPEN (also not fixed on main 2767030) |
| PX-9 | Info | Rohan / Arjun | `window.__parallax` (state, stage, audio) is present in the production bundle. ARCHITECTURE.md U1f says the test hook is "absent in production". It exposes internals only, and Arjun told me to use it, so this may be intended. Decide and update one of the two. | OPEN, decision for Arjun |
| PX-10 | Info | Rahul | No Strict-Transport-Security header on the workers.dev responses. I did not check whether workers.dev is on the browsers' HSTS preload list, so I cannot say it is already covered. | OPEN, check |
| PX-11 | Info | Vikram | ARCHITECTURE.md 4.6 Hervey Bay example row (12.70 deg, 348.09, 22,752 km, 22,195 km) is for 152.7694E. The app's Hervey Bay is 152.8531E, which gives 12.693 deg, 348.13, 22,755 km, 22,199 km. Doc only: the code is right and the numbers shown in the app are the code's. | OPEN, doc |
| PX-12 | Info | Kabir / Arjun | One photo is CC BY-SA 3.0 (Kevin Hadley, Polaris at 45N). The resized copy is an adaptation, so BY-SA asks for the same licence on it, a licence link and a note that it was changed. The credit says it was resized and names the licence. I did not check that the licence name links to the licence text. | OPEN, check |

### Verified in this run (nothing wrong)
- **Astronomy oracle** (`scripts/sky-oracle/`, 32 of 32 checks pass). References: PyEphem 4.2.1 (an independent full ephemeris), NOAA solar equations, hand trigonometry. Sunrise/sunset on 88 events at 10 places x 5 dates: worst difference 0.19 min (limit 2). Sun altitude/azimuth on 300 instants: worst 0.008 deg / 0.012 deg. Subsolar point 0.002 deg. Terminator 0.008 deg. 234 star positions (13 stars x 6 places x 3 instants, with precession): worst 0.007 deg altitude. GMST at J2000 is the standard 280.460618 deg. Polaris and Sigma Octantis circumpolar and at the right altitude at 5 latitudes each, both poles on the horizon at the equator, Polaris never rises at Hervey Bay, Sigma Octantis never rises in London. Disc map round trip 2.8e-14 deg, centre/equator/rim at 0/pi/2/pi, east is counter-clockwise seen from above the north pole, radius = true distance from the pole. Flat model arithmetic matches hand trigonometry to 6e-16 on 96 cases and 4 parameter sets. Polar day/night states right. 558 edge calls (poles, +-180, 1900, 2100, leap day) never throw or return NaN.
- **Hervey Bay table:** all 13 rows of Karan's fixture match the live timeanddate.com pages exactly (8 December, 5 June), so the fixture is not invented. The core matches it within 1.07 min (limit 2).
- **Photos:** all 9 file pages on Commons opened: author, licence and the original dimensions equal the manifest. All 9 files are 89 to 190 KB with no EXIF, XMP or IPTC. Coordinates are plausible and labelled approximate where they are.
- **Static scans of the built bundle:** no key-like strings, no source maps, no emoji characters in the source or pages, three self-hosted fonts, Open-Meteo is the only external URL. Gitleaks clean. Live site: one origin plus Open-Meteo, headers present, custom 404 page.
- **Tone sweep:** a search of the source, pages and photo captions for judgement words ("debunk", "myth", "proof", "wrong", "the earth is", and so on) found nothing in any user-visible string. The only hits are the word "false" in code and one code comment.
- **Not done:** a deliberate-defect (mutation) test of the oracle. That command waited on an approval prompt that timed out, so it did not run, and I did not retry it. The oracle did fail loudly on my own first mistakes (three checks that I then traced to Acrux being a double star, Sigma Octantis's drift away from the pole, and the doc coordinate), so it is not vacuous, but I have no planted-bug proof.

### Performance and leaks on 39e2786 (real Chrome 157 headless=new, Apple M4 Pro GPU, 1440x900, `scripts/perf-qa.mjs`)
- **Frame rate: NOT TESTED.** Every scene ran at 21 to 26 fps with a median frame of 33 to 50 ms, including the plain title orbit. But a blank 2D canvas in the SAME browser also runs at only 26 fps (median 33 ms, p95 67 ms; `CONTROL=1 node scripts/perf-qa.mjs`). That is the test browser's limit on this machine, not the app's, so these numbers neither pass nor fail the 60 fps budget. The scenes were: title orbit, star trails (default and maximum stars) in Observer and Outside views, the globe/flat morph, flat Outside at maximum stars, and the sunrise demo, each with dynamic resolution on and off. A real answer needs a headed Chrome on a screen, such as Kyle's laptop. Suggest Rohan adds an optional `?fps` overlay so Kyle or Arjun can read it in a normal browser.
- **Leaks: PASS.** Over 20 round trips between the menu and the two demos the JS heap stayed at 20.3 to 21.2 MB (20.8 at the end), geometries 8, textures 1, shader programs 6 and audio elements 0 at every checkpoint, and DOM nodes went from 55 to 56. No growth, so the demo enter/exit disposes its GPU resources.
- Bundle: first-load JS is 156 KB gzipped (561 KB raw) plus 6 KB CSS. The 533 KB `land-50m` chunk loads after the first frame, and the whole `dist` is 41.8 MB because 38.8 MB of it is the music (streamed, not preloaded).

### Round 2 baselines (measured before the fix hash arrives; Siddharth, 2026-12-17)
- **Ring (items 1 and 6), texture pixel test, `scripts/earth-points.json` (129 samples):** live 39e2786 fails 35 of 129. Arctic land at 60 to 75 N reads as ocean (Yamal, Kolyma, Chukotka, Kola, Nunavut mainland, Baffin, Norway/Sweden, Finland) and two seas read as land (Norwegian Sea, Denmark Strait). All Antarctic samples poleward of about 85 S (the pole itself, rings at 88 S and 85 S) read as ocean. The 75 S ice-sheet samples and all 7 controls were right, which fits two separate bands. Origin/main a4bce94 passes 129 of 129, controls included. Looked at as pictures on a4bce94: globe over Siberia (72 N), globe over Antarctica (75 S), the title screen, and the flat disc centred on the north pole all show a continuous coast with no swapped band. Still to check on the named hash: the rim of the disc (Antarctica) and Satellite style at the poles.
- **Camera (items 7 to 9) on a4bce94:** not built yet. Real vertical drags stop at pitch 1.5 (drag up) and 0.05 (drag down) and never pass them. Wheel zoom runs from 1.04 to 3.39 Earth radii. No Reset view button or R key exists. These are the "before" numbers for the free-orbit and zoom-range checks.
- **Pole sightline (item 10):** no ray exists yet in star trails on a4bce94.

### Round 2 PRE-RELEASE test of origin/main 2ca6a2f (items 1 to 12), Siddharth, 2026-12-17
Not a release verdict: items 13 to 16 are not in this build and the release hash is not named yet. Pinned snapshot, typecheck clean, 240 of 240 tests, build OK, preview on port 5190, headless Chrome 1440 x 900, no console errors, warnings or CSP violations on any screen I visited (title, menu, star trails, sunrise, Outside, Observer, Satellite).

| Item | Result | Evidence |
|---|---|---|
| 1 and 6 Arctic and Antarctic ring | PASS (texture level) | Rendered earth texture, 129 truth points (Arctic land and seas, ring sweeps at 88 and 86 N, 88 and 85 S, ice sheet, Southern Ocean, 7 controls): 0 wrong. Live 39e2786 fails 35. Looked at the disc in Line art: continuous coast, Antarctic rim is one ring, no swapped band. Satellite texture is a photograph so no fill problem; its orientation is right (41 of 41 non-polar points; a 180 degree shift scores 28, mirror 30, flipped 16). Still to do: globe above each pole by eye, rim sliver check, antimeridian seam by eye. |
| 2 Labels switch | PASS | Sun, Place and Terminator chips (Light radius in flat); camera pointed at the Sun: label drawn at the Sun when on, gone when off, back when on; the choice is saved in `parallax:settings:v1` (`labels.sun`) and survives a reload. The Labels section starts collapsed, so a quick test can miss the chips. |
| 3 Parameters per demo | PASS | Sunrise: sun height, sun diameter, light radius. Star trails: "Flat model: star dome" only. |
| 4 Flat sun size | PASS (arithmetic, one time of day) | "Flat model, now 0.36 degrees" at 8,249 km equals 2 atan(26 / 8249) = 0.3615; "0.20 to 0.60 while lit" equals my hand values (far edge 15,010 km gives 0.199; nearest 5,005 km gives 0.596). Observed "about 0.53". Magnify is 1 to 20, default "x1, true size". Not yet: 10 times of day, magnify drawing, other parameter sets. |
| 5 Map style | PASS | Control only in Outside; zero requests for blue-marble.jpg until Satellite is picked, then one 200; no console errors. |
| 7 Free Outside camera | PASS (Calgary, globe) | Real mouse drags: 1800 px of vertical drag rotates about 850 degrees with no stop; per-step rotation 4 to 17 degrees (smoothing lag), no zero step, no near-180 flip; horizontal and reverse the same. Zoom range 1.03 to 8.0 Earth radii (was 1.04 to 3.39). Not yet: the poles and equator as pin, roll with right or shift drag, touch and pinch, flat model, picking from below. |
| 8 Reset view | PASS | Button and R key return to exactly the same pose as a fresh fly-to (0.00 degrees, 0.000 distance) from 8 odd poses (upside down, distance 0.98 and 8.0); R typed in the place search does not reset. |
| 9 Outside and Observer switch | PASS | 7 of 7 odd Outside orientations (69 to 169 degrees from default): Outside to Observer to Outside returns to the default overview exactly (0.0 degrees, 0.0 percent). |
| 10 Pole rays | PASS (globe geometry) | Labels "Toward Polaris" and "Toward Sigma Octantis"; at Calgary the Polaris ray is 0.63 degrees off Earth's axis and the Sigma Octantis ray 1.17 degrees off (expected 0.62 and 1.2). Not yet: flat model, Labels toggle for the rays, the pole pins, NaN at the pole. |
| 11 No still starfield | PASS | Backdrop group hidden from the first poll after entering star trails (0 of 24 polls at 0.5 s), hidden in all four model and view combinations (0 of 10 polls each), back on in the title and menu. Not yet: the pixel difference test. |
| 12 Quick places | PASS | 11 chips in Kyle's order; every state equals the preset; globe pin latitude exact for all 11; flat disc radius equals (90 - lat) / 180 of the rim with 0.0000 error, North Pole at the centre, South Pole on the rim, longitude angle consistent (0 degrees spread). Default start is the Hervey Bay chip's point. Polaris altitude from the core vs PyEphem at 11 places and 4 times: worst difference 0.007 degrees, altitude minus latitude never beyond 0.62 degrees. |

New findings
- **R2-1 (Info, Rohan or Arjun):** the default Outside framing sits 17.19 degrees (exactly 0.3 radians) off the pin's normal, not head-on as item 8 words it. Same at all 11 places, so it is deliberate (an overview tilt). Say if head-on is wanted.
- **R2-2 (Info, Rohan):** each pole ray is drawn twice: four line objects, two pairs at identical positions. Harmless to the eye but doubles brightness and cost; check why.
- **R2-3 (Info):** PX-6 still present: the Light radius slider reads 14,200 km while the state and the readout say 14,153 km (slider step rounding).
- **R2-4 (Info):** the sunrise demo keeps the still backdrop for about 3.5 s after entry (star trails does not). Item 11 covers star trails only, so this is not a failure; say if it should match.
- PX-8 (favicon and meta tags), PX-9, PX-10: not re-checked in this pass.
