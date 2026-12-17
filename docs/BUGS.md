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

### Round 2 RELEASE-CANDIDATE test of origin/main 479aeea (items 13 to 16, plus regression), Siddharth, 2026-12-17
Pinned snapshot of 479aeea (Rohan has not named a hash; this is main's tip with items 13 to 16 and the Moon demo). Typecheck clean, 362 of 362 tests, build OK, preview on 5190, Chrome 1440 x 900 with real audio, no console errors, warnings or CSP violations on title, menu, star trails, sunrise and the Moon demo.

**PX-13 (High for phones, Rohan): the menu cannot scroll, so the third demo ("The Moon's face") is unreachable by mouse or touch on phone-sized screens.**
- Steps: open at 375 x 812, press Begin. The menu section is 1096 px tall inside an 812 px frame; `body` and `html` are `overflow: hidden`, and the section is not scrollable (wheel and touch swipe both move nothing). The Moon row sits at y 851 to 1058, wholly below the fold.
- Measured (menu rows, last row bottom vs viewport): 1440 x 900 fits; 1366 x 768 and 1280 x 720 the last row is partly cut but clickable (77 of 132 px visible at 720); 1024 x 768 and 768 x 1024 fit; 430 x 932 fits; 390 x 844 only an 18 px strip of the Moon row shows; **375 x 812 the Moon row is entirely off screen; 667 x 375 (landscape phone) only the first demo is on screen.** The Moon demo can still be opened from the keyboard (Tab, Enter); I confirmed that works.
- Expected: every demo reachable on a phone. Fix is probably `overflow-y: auto` on the menu section (and bottom padding). Regression: with two demos at 375 x 812 the second row was fully reachable; the Moon row made it overflow.
- Severity: High on phones (a demo is unreachable), nil on desktop. Recommend fixing before deploy; it is a CSS change.

**R2-5 (Low, Aditya or Rohan): at 375 px the mute bead overlaps the left edge of the "Sunrise and sunset" menu row** (36 x 44 px overlap with the row's icon circle in the first menu view). A tap on that part of the row hits the bead. Anywhere the menu list scrolls it will pass under a fixed bead; consider left padding on the rows or moving the bead on phones. Everywhere else (title, settings and credits, star trails, sunrise, Moon) at 375, 768 and 1440 the bead is visible, on top, inside the viewport, 44 x 44, with zero overlaps.

**R2-6 (Info, Rohan): the mute button keeps its label and tooltip "Mute (M)" while muted** (aria-pressed switches to true and the icon changes). With `aria-pressed` that is the correct accessible pattern (the name stays constant); only the hover tooltip reads oddly. Aditya's call.

**R2-7 (Info, Vikram or Rohan): the lens blend between about 106 and 130 degrees is not a true equidistant fisheye.** Brief: "true fisheye projection (equidistant) for 110 to 180". Measured: equidistant to 0.1 px at 150 and 179 degrees; at 125 degrees 2.3 px of 33 off; between 106 and 128 the picture's central magnification changes from rectilinear to equidistant, so a Sun 12 degrees off centre moves toward the centre until 112, away from it until 128, then toward it again (peak at 128). It is continuous (largest step 4 px per 2 degrees, no jump), only non-monotone. Matches the design note's "blend"; say if you want a hard switch or a smoother blend.

| Item | Result on 479aeea | Evidence |
|---|---|---|
| 13 Global mute | PASS | No audio context before Begin (silent); bead 44 x 44 at bottom left on every screen at 375, 768, 1440 (one overlap at 375, R2-5); real audio: Begin gives music (RMS 0.025), master gain 1; click mute: 95 to 5 percent in 117 ms with 7 intermediate readings, output exactly 0 after 213 ms, sliders unchanged (0.5, 0.6) and saved; M key unmutes in 123 ms; typing in the place search does not toggle; Ctrl and Cmd and Alt + M ignored; held M with auto-repeat toggles once; 20 rapid toggles end consistent, gain stays within 0 to 1; slider moved while muted does not unmute; saved muted state survives reload (first read already muted, Begin keeps gain 0 and output 0, unmute starts music, RMS 0.06); no media elements. Not tested: track change or cross-fade while muted, privacy page wording, Safari. |
| 14 Lens slider | PASS (see R2-7) | Slider 10 to 180, default 40 (39.6), marks 200 mm / 85 / 50 / 26 / 14 / Fisheye, readout "N degrees horizontal, like a N mm lens" within display rounding of 18 / tan(FOV / 2); Fisheye projection from about 104.25. Geometry vs my own projection: Sun label displacement within 0.2 px at 10.3, 23.9, 39.6, 69.4 and 104.25 degrees, 0.1 px at 150 and 179. Compass tape 139.6 / 34.9 / 9.77 px per degree against predicted 139.62 / 34.91 / 9.77; altitude ruler follows tan (30 degree mark at 98 px, predicted 98.5). Sun angular-size readouts identical at 6 FOVs. Wheel zooms the lens (60 to 29 after 5 ticks), limits exactly 10 and 180; saved as `lensFovDeg`, restored after reload, same value in star trails, sunrise and the Moon demo. Not tested: picking in fisheye, Outside framing at 10 and 180, drawn Sun and Moon pixel size, fisheye frame-time ratio and leak test, 375 px tick labels. |
| 15 Segmented pill | PASS | 5 collapse and expand cycles, sampled at 0.05, 0.3, 0.8, 2.0 s: 0 wrong (live site had 31 and 26 px errors); pill offset from option 0 for all 700 ms after expand (never travels); resize 1100, 800, 1440 and resize while collapsed: correct; reduced motion: correct; Globe to Flat slide still animates (5, 121, 138, 148, 149 px); pill is now placed by CSS (no inline pixel values). Not tested: phone bottom sheet, late-loading fonts, other `.seg` controls on the Moon demo. |
| 16 Trail length | PASS (design flag stays) | 0 to 1000 log slider, default 4 h; 41-point sweep monotone; shader angle equals hours x 15.0411 (1 min 0.251, 4 h 60.164, 12 h 180.493, end 360.000 exactly); readout degrees equal the shader angle rounded; paused slider changes the trail at once; marks 5m 30m 1h 4h 12h Full line up with the thumb; end label "Full circle - 23 h 56 min (one sidereal day) - trails sweep 360". Pixel arcs at the North Pole: 19.65 expected, median 19.6 and longest 19.9; 60.16 expected, longest 60.2; 180.49 expected, p90 179.5. At 360 degrees the geometry closes exactly, but with the tail boosted, 13 rings still show a 3 to 7 degree dark gap at the oldest end, because the trail fades to nothing there; at normal brightness the full circle reads as nearly closed rings with a bright head and dim tail, and the dimmest rings look open. Design question for Arjun and Aditya, not a defect. Not tested: flat model arcs, Outside view, playing growth then hold, saved value, 375 px tick overlap, perf ratio. |
| Regression 1 to 12 (cheap checks) | PASS | Ring texture test 0 of 129 wrong; backdrop off from the first poll in star trails (20 of 20), off in all four combinations, on in title and menu. Items 2 to 5, 7 to 10, 12 passed on 2ca6a2f (see the pre-release table above); not re-run on 479aeea. |

### Round 2 release pre-test on origin/main 4cb9692, Siddharth, 2026-12-17 (hash not yet named by Rohan)
4cb9692 = 479aeea plus: Ko-fi link and "A project by Kyle Davis" in the title footer, credits and privacy; soundtrack zip download; the new sound model (muted first, the bead is the only on/off control, first-visit prompt); the Moon demo. Typecheck clean, 402 of 402 tests, build OK, no console errors, warnings or CSP violations on the screens I opened.

**PX-13 is STILL OPEN on 4cb9692 (High on phones).** Menu section `overflow-y: visible`, 1096 px of content in an 812 px frame at 375 x 812; wheel and swipe move nothing; the Moon row is off screen at 375 x 812 and 667 x 375 (landscape) and shows only a strip at 390 x 844. At 667 x 375 a click at the clamped position opens the wrong demo. Rohan was messaged. Release should wait for this one-line CSS fix.

**New sound model (replaces the item 13 test from 479aeea): PASS.**
- Fresh visit: bead `aria-pressed` is already true at DOMContentLoaded (muted from the first frame), no audio context exists, the prompt "Want to listen to the music?" shows once (flag `parallax:sound-tip:v1`) and is gone after Begin or unmute.
- Begin does nothing to sound (still no context, no output, nothing saved).
- Unmute by the bead: context running, master gain 1, title music RMS 0.025, `muted:false` saved; in a demo RMS 0.037.
- Returning visitor with sound on: silent and no context until a real gesture; a click on the page starts it (RMS 0.023) and so does the key "a". The Shift key alone does not (browsers do not count a modifier as a gesture; it left the context suspended), which is correct.
- Returning visitor saved muted: after a click and a key press, still no context and no output.
- Corrupt saved values ("abc", null, {"muted":"yes"}, {"muted":1}, []): fall back to muted, no console errors.
- Ko-fi: a plain link, `target=_blank rel="noopener noreferrer"`, no widget script; credits and title footer carry "A project by Kyle Davis".
- NOT tested: the soundtrack zip download (my click replaced the browser context, so I could not read the zip: report only that the button "Download the soundtrack" exists), the privacy page wording, cross-fade or track change while muted, Safari.

**Moon demo ("The Moon's face"): PASS on geometry, against JPL Horizons (an independent published ephemeris).**
- 160 place-time samples (10 places including 40 N, 40 S, Alert, Quito, 2 days x 8 times): Moon altitude within 0.002 degrees, azimuth within 0.014 degrees, tilt of lunar north against local up within 0.5 degrees at 157 of 160; the 3 exceptions are within 7 degrees of the zenith or nadir where my own derivation from altitude and azimuth is ill-conditioned. The app's 3D roll and its closed form agree to 0.00000 degrees.
- Kyle's claim, globe model: with the Moon on the meridian, 40 N and 40 S see the face 178.3 to 179.75 degrees apart, on 7 consecutive days. At other hours the difference is 77 to 144 degrees (it depends on the hour angle).
- Drift London to Hervey Bay (100 steps): every sample within 0.000 km of the true great circle, progress monotone and ends exactly at B, roll turns smoothly from -16.8 to +142.3 degrees (largest step 2.4 degrees per 1 percent), no jumps.
- Occlusion: at a time when the Moon is below the horizon at the start of the path, the Earth is faded to 0.22 opacity and rises smoothly to 1.0 across the horizon crossing (-1.1 to +0.9 degrees altitude), no flicker; roll still continuous (largest step 2.0 degrees).
- Note (Info): the Moon core takes epoch milliseconds; a JavaScript Date gives NaN silently. The app passes numbers, so no user effect.
- NOT tested: the flat-model orientation arithmetic, the inset, Moon photos against hemisphere (Tycho position), drift controls (play, speed, Stop), Labels toggle for the Moon, 375 px layout of the Moon panel.

### Round 2 release verdict on origin/main 89d00b9, Siddharth, 2026-12-17
89d00b9 = 4cb9692 plus the PX-13 fix only (6 lines of CSS and a test). Typecheck clean, 405 of 405 tests, build OK.

**PX-13: FIXED.** The menu is `overflow-y: auto`, takes the pointer and stops above the mute bead. Real wheel and touch scrolling and a real click on the Moon row opens the Moon demo at 320 x 568, 360 x 640, 375 x 812, 390 x 844, 667 x 375 (landscape), 1280 x 720 and 1440 x 900. At 375 x 812 the scroll area ends at y 736 and the bead starts at 752; a screenshot shows the menu fading out above the bead. **R2-5 (bead over the menu row) is therefore resolved** (the only remaining geometric "overlap" is the clipped part of a row's box below the scroll edge, not visible).

**Re-run on 89d00b9:** ring texture 0 of 129 wrong; backdrop on in title and menu, off from the first poll in star trails (16 of 16); segmented pills 0 px deviation over 5 collapse and expand cycles; the bead is visible, on top and overlap-free on title, menu, star trails, sunrise and the Moon at 375, 768 and 1440; no console errors, warnings or CSP violations at any of them.

**Verdict: PASS for round 2 (items 1 to 16 plus the Moon demo), with the open items below.** Everything else carries over from the 2ca6a2f, 479aeea and 4cb9692 tests because the three later commits changed only the files named in their diffs (the PX-13 delta changes app.css and a test).

Open, non-blocking:
- Not tested at all: the soundtrack zip download contents, privacy page wording for mute and Ko-fi, track change or cross-fade while muted, Safari and iOS, the deployed CSP and headers (the local preview does not send `_headers`), the flat-model Moon arithmetic, the Moon inset, the Moon photos against hemisphere, picking in fisheye, Outside framing at 10 and 180 degrees, the fisheye frame-time ratio and leak test, flat and Outside trail arcs, the phone bottom sheet on pill, items 7 and 10 in the flat model and at the poles, Round 3 item 1 (not built).
- Frame rate: NOT TESTED (the test browser is the limit; the blank-canvas control ran no faster).
- PX-8 (favicon and share tags) PX-9 (debug handle in production), PX-10 (HSTS), R2-1, R2-2, R2-3, R2-4, R2-6, R2-7 stay Info or Low.

### Kyle's sound change (mute bead is the only on/off control), tested on origin/main 89d00b9, Siddharth, 2026-12-17: PASS
Real audio, 1440 x 900 and 375 x 812. Output tapped on the audio thread, AudioParam calls logged, media elements tracked.
- First visit: bead pressed from the first frame, no AudioContext, no media playing; Begin changes nothing (still 0 contexts, bead still pressed, nothing saved).
- Tooltip "Want to listen to the music?" (role status, aria-live polite): first visible about 1.5 s after load, gone by about 7 s (about 5.5 s on screen), a click anywhere hides it at once, flag `parallax:sound-tip:v1` set, not shown on reload. At 375 it sits right of the bead, fully inside the viewport, and does not take clicks.
- Bead click unmutes (title screen, menu and inside a demo): context running, correct track: Main Title on title and menu, a demo track in Sunrise (meditations) and Star trails (the-void), Main Title again on return to the menu. First unmute fades the music gain to 0.912 with a 0.5 s time constant (63% at 0.5 s, about 90% at 1.2 s).
- Mute: music gain to 0 with a 0.05 s time constant, output RMS 0.0 after 1.2 s, no clicks. The track keeps running silently, so unmute continues from where it would be, with no restart (position moved 6.3 s over about 4.8 s muted plus fade).
- Returning with sound ON: bead shows on, nothing plays and no context exists until the first gesture; Begin, a key press and a click on empty page each start Main Title (context running). If the AudioContext cannot be created (blocked) the bead shows muted, no console errors. Returning muted: still no context after Begin and a key.
- No console errors, warnings, unhandled rejections or CSP violations in any run.
Info (not blocking): (1) mute pauses nothing, it only silences, so the audio keeps decoding in the background; if Kyle meant a true pause ("keeping the track position"), say so. (2) Only the first unmute has the 1 s fade; later unmutes ramp in about 150 ms (the original item 13 value). (3) The unmute click plays a short 740 Hz blip. Not tested: Safari and iOS gesture rules, track end/shuffle while muted.

### PX-14 Globe looks washed-out and changes with the viewing angle (Kyle, via Arjun). Baseline on origin/main 9434e08, 2026-12-17. OPEN (High, Kyle's request)
Confirmed with numbers and by eye (screenshots `earth-shots-before/`, Satellite globe vs disc). Method: Star trails, Outside view, 800 x 600, camera dragged with real mouse events to 8 distinct directions per model and map style; the Earth is rendered alone (everything else hidden), the framebuffer is read back and the Earth pixels are masked against an empty render. Because raw saturation and brightness depend on which part of the map is in view (the Pacific is mostly sea), the main measure is content-independent: the same pixels rendered again with a throwaway unlit shader (texture only), so lit / unlit isolates the lighting. `satRatio` = saturation of what is drawn divided by the texture's own (1.0 = the map's colours as drawn). `gain` = linear luminance lit / unlit.
| style / model | satRatio | gain | raw luma | raw saturation | clipped pixels (max) |
| Line art, globe | 0.44 to 0.83 | 1.51 to 5.96 | 0.228 to 0.418 | 0.303 to 0.499 | 0.0% |
| Line art, disc | 1.01 at all 8 poses | 0.93 at all 8 | 0.155 to 0.204 | 0.585 to 0.674 | 0.0% |
| Satellite, globe | 0.37 to 0.73 | 1.27 to 6.93 | 0.235 to 0.447 | 0.293 to 0.533 | 2.2% |
| Satellite, disc | 1.00 at all 8 | 0.97 at all 8 | 0.162 to 0.193 | 0.692 to 0.754 | 0.0% |
Reading: the disc is constant (gain 0.93 and 0.97, as Arjun's read of the shader says). The globe varies 1.9x to 4x with direction: against the disc's satRatio, 0 of 8 camera directions are within 10% (deviation 18 to 57% line art, 27 to 63% satellite). Gains well above 1 are the additive limb term: it adds about 0.1 to 0.2 of linear light over a dark sea of about 0.01, which turns sea and land toward one blue-grey (Arjun's point 3). Clipping appears only on the globe (up to 2.2% of pixels in Satellite, from the fixed-light bright side). Raw luma is NOT a fair target: the disc's absolute luma (0.16 to 0.20) is lower than most globe faces (0.23 to 0.45), so matching "mean luma within 10%" would darken the globe; matching lighting (gain and satRatio) is the correct target, with a floor so the facing hemisphere is not dim. Raw numbers are in the report to Arjun.
Colour management checked: the maps are `SRGBColorSpace` and the shader includes `colorspace_fragment`, so the tone is not a colour-space error; it is the lighting and the additive limb.
After-fix acceptance (to run on the fix hash with the same script, `scripts/earth-color-measure.js` and `scripts/earth-color-run.py`): at each of 8 poses, in Line art and Satellite, globe `satRatio` and gain within 10% of the disc's, 0 clipped pixels, no pixel brighter than the unlit texture beyond the stated lighting, plus the title hero, the Moon and sunrise demos (day side as saturated as the disc, night side unchanged), and the limb still reads as an edge.

### Hash map after the public-repo history rewrite (2026-12-17)
Every commit hash changed when the repo went public. My older entries and plan sections quote the old hashes; use these (matched by commit subject on origin):
- 39e2786 (v1 live build, PX-1 fix) is now 06712cc
- 2767030 is now a4e81dc; 15866e5 is now c869c86; daf4f03 is now 790b7b1 (soundtrack); e1d7e87 is now a7e79fa (quick places)
- 2ca6a2f is now a25ce30 (decisions: open source plan)
- 479aeea is now 93acf71 (lens: star trails 14 segments)
- 4cb9692 is now df61a25 (sound: the mute bead is the only on/off control)
- 89d00b9 is now 37701a5 (PX-13 CSS guard test; the round 2 PASS build)
- b54a0bb is now 2acc698 (oss-prep merge)
- 476607f, a4bce94 and f159740 were merge commits with the same subject as others and have no unique successor; their content is in the history before the commits above.
- 9434e08 (PX-14 baseline) is unchanged: it was created after the rewrite point.

#### PX-14 after the fix: fba85cc (Globe lighting), tested on origin/main 2a817ad, 2026-12-17. Verdict: LIGHTING FIXED; saturation target NOT fully met (residual from the limb tint)
Same method, same 8 camera directions (real mouse drags), typecheck clean, 421 of 421 tests. `satRatio` = drawn saturation / the map's own; `gain (limb off)` = pure lighting (a third render with uLimb = 0).
| | before | after | disc |
| Line art globe, satRatio | 0.44 to 0.83 (0 of 8 within 10% of disc) | 0.897 to 0.935 (dev 7.5 to 11.2%; 5 of 8 within 10%; poses 2, 6, 7 at 11.2, 10.5, 10.7%) | 1.011 |
| Line art globe, lighting gain (limb off) | 1.5 to 6.0 (with limb) | 0.949 to 0.983 (dev 2.3 to 6.1%; 8 of 8 within 10%) | 0.927 |
| Satellite globe, satRatio | 0.37 to 0.73 (0 of 8) | 0.851 to 0.885 (dev 11.6 to 15.0%; 0 of 8 within 10%) | 1.001 |
| Satellite globe, lighting gain (limb off) | 1.3 to 6.9 (with limb) | 0.971 to 0.996 (dev 0.0 to 2.5%; 8 of 8) | 0.972 |
| Clipped pixels (any channel >= 253), max over 8 poses | 2.2% | 1.5% in Satellite, equal to the unlit texture's own 1.5% (white cloud and ice in the map): the lighting adds none | 0.0% |
| Raw luma spread max/min across the 8 views | 1.84 line, 1.90 satellite | 1.60, 2.07 (content: which part of the map is in view) | 0.155 to 0.204 |
- The disc is unchanged (gain 0.927 and 0.972, satRatio 1.01 and 1.00).
- **All of the remaining saturation shortfall is the limb tint.** Switching the limb off gives satRatio 1.00 at every pose I tried (Line art 1.003, 1.003, 1.002; Satellite 1.000, 1.000, 1.000), the same as the disc. The limb now changes more than 8/255 (summed RGB) on 29 to 35% of the Earth pixels in Line art and 31 to 38% in Satellite (mostly dark sea), so it is broader than a "thin edge glow" in dark areas: 0.45 x pow(1 - N.V, 5.5) mixed toward (0.42, 0.62, 0.95) lifts dark sea noticeably even at 1% mix. Suggested single change for Rohan: lower the 0.45 factor (try 0.25) and/or raise the 5.5 power (try 8), then re-measure; the target is satRatio within 10% at all 8 poses in both styles.
- Dim and clipped sides: gone. The facing hemisphere is lit like the disc at every pose (limb-off gain 0.95 to 1.0), and no pose has a dim side.
- Other screens: title hero satRatio 0.940, limb-off gain 0.975, 0.0% clipped; sunrise demo, Outside, sun overhead (Hervey Bay, 02:50 UT): day side satRatio 0.894 (Line art) and 0.855 (Satellite), limb-off gain 0.973 and 0.979, 0.0% clipped; night side not changed by this fix (not re-measured). Not tested: the Moon demo's Earth ghosting, Observer view ground, 375 px.
- Screenshots: `earth-shots-before/` and `earth-shots-after/` in my scratch dir (8 same-pose pairs, plus title hero and sunrise noon after). By eye: before, a grey-blue haze over the whole globe; after, deep blue oceans, orange Australia, white Antarctica, soft blue limb.

### Title screen model switch (caption and Earth click), tested on origin/main 595a914, Siddharth, 2026-12-17
Caption toggle: PASS. Earth click: FAIL (PX-15).
- Caption is a real `button.hero-toggle` (aria-label names the current model and the action, updates with the model, caption text matches the model at every sample), cursor pointer, swap icon, hover state, 180 x 36 px (375 px: 180 x 36, no overlap with the mute bead, no horizontal overflow). Begin stays the primary (`btn-primary`); the toggle is a quiet chip.
- 10 rapid clicks 100 ms apart: 10 flips, final model and caption agree (even count returns to the globe), the morph never jumped (largest per-frame step 0.004), the orbit never stalled (yaw advanced 10.9 deg, every frame step >= 0). A mid-morph retarget (flat, back at 0.5 s, flat again at 0.85 s) is smooth (peak 1.00, settles at the right end, largest frame step 0.117 at the headless frame rate, no snap).
- Orbit carries on through the morph (yaw 194.0 to 202.4 over 3.5 s, the 2.2 deg per second title rate).
- Keyboard: Tab order canvas, Begin, Settings and credits, then the toggle; visible 2 px white focus ring; Enter and Space each flip once, focus stays on the button, no page scroll, the label updates.
- Auto-alternate every 14 s is kept and the click restarts the wait: the next automatic flip came exactly 14.0 s after the click.
- Sound: muted first visit, the click starts no sound source and creates no AudioContext (0); unmuted, one tick oscillator starts per click. SFX slider at 0 not tested.
- Reduced motion: cross-fade (canvas opacity 1 to 0.44 to 1 in about 250 ms), the model swaps at the dimmest point, no intermediate morph frames; 10 rapid clicks end with caption and model in agreement and the canvas back at opacity 1. The auto-alternate is off in reduced motion.
- No console errors, warnings or rejections in any run.

**PX-15 Click on the Earth itself never toggles (Medium, the spec says "or click the Earth itself").** `stage.pick()` returns null unless `cam.mode === "outside"` (it begins `if (this.cam.mode !== "outside") return null`), and the title screen runs in `mode "title"`. `onStageClick` on the title calls `stage.pick(x, y)` first, so it is always null: 0 of 640 grid points on the canvas hit, in the globe and the flat state; clicks on visible Earth (element under the pointer confirmed as the canvas) change nothing, and calling `stage.onClick` directly changes nothing. Fix idea: on the title screen test the hit differently (for example allow `mode "title"` in `pick`, or a screen-space circle test for the Earth), then re-test. Also: the title text block is 880 px wide (the heading's box spans x 64 to 944 at 1280 px), so on a wide screen it covers the left part of the Earth (the Earth starts near x 524): clicks and drags there land on the heading and not on the canvas, and a drag from there selects the title text (a blue selection highlight, seen once). Suggest `pointer-events: none` on the block and `auto` on its buttons, or a narrower block.
Re-test for PX-15 once fixed: click at 6 points on the visible Earth (not on text) in both models, a drag that moves more than a few pixels must not toggle (drag then release), a click on empty background must not, the same rules with reduced motion and with the mute bead on.
