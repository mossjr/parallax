# Parallax: test plan (Q1)

Owner: Siddharth. Status: DRAFT, written from BRIEF, DECISIONS, BOARD and the two design inputs. ARCHITECTURE.md (Vikram, V1) has not landed, so section 3 names behaviour, not module names. I'll tighten it when V1 is on main. Nothing here has been run yet.

Test target: the build Rohan names as usable, pinned by commit hash and run from a `git archive` snapshot, never from another agent's worktree. My port is 5190. Test data: only the app's own bundled data and public Open-Meteo place queries. No real personal data is involved.

## 1. Approach

| Layer | What | Who/how |
|---|---|---|
| Unit (sky core) | Maths against **independent** reference values | Karan's tests, plus my own oracle script (section 2) so the checker is not the code under test |
| Component/module | Demo registration, panel schema, shared controls, audio manager | Rohan/Karan's Vitest; I review coverage and add cases |
| End to end | Real Chrome (Playwright or CDP) driving the built app at 1440, 768, 375 | Me |
| Visual/UX | Screenshots at the three sizes, in both models and both views | Me, judged against Aditya's mock-ups and the anti-slop list |
| Performance | Frame time, load size, memory | Me, in real Chrome with GPU (not software rendering) |
| Deployed | Access gate, headers, CSP | Me, after Rahul deploys |

Verdict format for Arjun: pass/fail per criterion with evidence (command, number or screenshot path). A criterion I could not check is marked NOT TESTED with the reason.

## 2. Astronomy oracle (the thing most likely to be quietly wrong)

The brief's done-when for K1 is "sunrise in Hervey Bay matches a published table ±2 min". I will not take the code's own output as proof. Independent checks:

1. **Sun times:** a stdlib Python script (`scripts/sky-oracle.py`) implementing the NOAA solar calculator equations, compared with the core for about 6 places (Hervey Bay, Sydney, Reykjavik, Quito, Cape Town, McMurdo) on 4 dates (both solstices, both equinoxes). Tolerance: sunrise/sunset ±2 min, noon ±1 min. Where Karan cites a published table (for example Geoscience Australia), I check that against the table too. I won't write down table values from memory.
2. **Polar cases:** polar day/night returns "no sunrise" and not a bogus time (Reykjavik in June, Tromsø in December, McMurdo in December). The UI must say it in words.
3. **Stars:** Polaris altitude equals latitude within about 1° (Polaris is about 0.7° off the pole), at five latitudes. Sigma Octantis (dec about -88.96°) circles within about 1° of the south pole. At the equator both poles are on the horizon. At the north pole Polaris is overhead and circles the zenith. Star RA/Dec spot-check against 10 well-known stars (Sirius, Vega, Betelgeuse, Rigel, Acrux, Alpha Centauri, Antares, Arcturus, Canopus, Polaris) from the catalogue source cited in the repo.
4. **Sidereal time:** GMST at J2000.0 (2000-01-01 12:00 UT) is about 18.697 h. A sidereal day is 23 h 56 m 4.09 s: advance 86164.09 s and the star returns to the same alt/az within 0.1°.
5. **Terminator:** the day/night boundary lies 90° from the subsolar point. Subsolar latitude equals solar declination (about ±23.44° at the solstices, about 0° at the equinoxes). Check 12 random lat/lon points: lit or dark must agree with the sign of solar altitude.
6. **Flat model:** with the stated parameters (sun height about 5,000 km, path between the tropics) the code's elevation and angular size agree with plain trigonometry computed by hand from the same numbers. The sun's apparent size must come out as the model computes it. I do not judge the model, I check the arithmetic. Parameters are editable and shown, and changing one changes the result.
7. **Disc map:** azimuthal equidistant from the north pole. Round trip lat/lon to disc to lat/lon within 1e-6°. North pole at the centre, the equator at half the rim radius, the south pole ring (Antarctica) at the rim. Longitude order matches the globe seen from above the north pole.
8. **Fuzz/edge:** latitude ±90, longitude ±180 and 180 vs -180, dates in 1900 and 2100, leap day, midnight, time zones across the date line. Never NaN, never throws.

## 3. Feature acceptance

### 3.1 Title screen and menu
- T1: Opens with an orbiting globe or disc (random or alternating, both appear across 10 reloads), the title fades in, then the menu. One primary action. No emoji icons.
- T2: Mouse only works end to end (no keyboard needed). Keyboard also works: Tab order, visible 2px focus ring, Enter/Space.
- T3: Menu lists both demos from the registry. Adding a stub module to the registry adds a menu entry with no other edit (proves modularity).
- T4: A user who lands cold can reach "fly to Hervey Bay, start a star trail, flip the model, see the photo" with a mouse and no instructions. I'll time this and count wrong clicks. This is the brief's success test.
- T5: No autoplaying audio before a user gesture. Browser autoplay policy respected.

### 3.2 Shared controls (every demo)
- S1 Place search: debounced (type "Herv" fast, one request after the pause), results list, keyboard and mouse pick, Hervey Bay found. Cached (the same query twice sends one request). Failure paths: offline, a 429/5xx, an empty result, a very long string, special characters and emoji, a script tag as the query (must render as text).
- S2 Fly-to: eases out, travels and eases in, in both models. No jump or flicker at the end. A second search mid-flight retargets cleanly, not queued or stuck. Fly-to from pole to pole and across the antimeridian takes the short way. Fly-to the same place does nothing odd.
- S3 Click-to-pick on the model sets the pin on both globe and disc, and the lat/lon matches the click (±0.5°). Clicking space or outside the disc does nothing.
- S4 Globe/Flat switch: the morph is smooth, interruptible (flip back mid-morph), keeps the observer location and the time, and ends in the correct final state after rapid toggling (20 flips in 5 s).
- S5 Outside/Observer switch: keeps place and model. Observer view looks from the pin with the correct horizon, compass and alt/az readouts. Look presets North/South/East/West/Up point where they say. Mouse drag looks around, with no gimbal lock at Up.
- S6 Panel: on the right, collapses and expands (the design doc's two states), `aria-expanded`, Tab order, Esc behaviour, solid focus rings.
- S7 State: the place, model and view survive a switch to the other demo and back (or the app says clearly that they reset). Browser Back from a demo returns to the menu.

### 3.3 Demo 1: star trails
- D1-1: Start/stop works. Speed slider changes the rate (check the log rate against the slider value: at 2x the angular rate doubles). Stop leaves the trails visible.
- D1-2: Complexity slider: the star count rises with it and follows the magnitude tiers. At the maximum the frame time stays within budget (section 5). At minimum the brightest stars remain.
- D1-3: Globe, observer at Hervey Bay (about 25°S): facing south, stars circle the south celestial pole, which is about 25° above the horizon. Facing north, Polaris is not visible (below the horizon). Facing east, stars rise at a slant to the horizon. Check the pole altitude against latitude.
- D1-4: Globe, a northern observer (for example Reykjavik): Polaris at about the latitude, trails are circles around it, and counter-clockwise looking north.
- D1-5: Equator: both poles sit on the horizon, and east/west trails are straight, vertical lines.
- D1-6: Polaris and Sigma Octantis labelled and placed at the right position. Sigma Octantis is faint, so it must still be findable at all complexity settings (or the label says it is hidden at that setting). The Southern Cross is shown as the pointer.
- D1-7: Flat model: the stars rotate on a dome above the centre pole. From each observer (north, equator, Hervey Bay, a high southern latitude) the rendered sky is whatever the model's geometry gives. I check that it is **consistent with the stated model geometry** and that **both predictions are shown side by side with the photos**. I do not check that either model "wins".
- D1-8: Photos card, "What cameras record": 4 to 8 photos, north-facing and south-facing, with credit. See section 4.

### 3.4 Demo 2: sunrise and sunset
- D2-1: Date/time scrubber: dragging updates sun position live. Play/pause day works, and the speed is sensible. The date picker handles 29 Feb and year ends. The time zone shown is the place's, not the browser's. Verify with a place in a different zone from mine.
- D2-2: Globe: the terminator is drawn and matches section 2 check 5. Sunrise/sunset times shown match the oracle within 2 min. Azimuth and elevation readouts match the oracle within 0.5°.
- D2-3: Polar day/night shows words and not a missing or garbage time.
- D2-4: Flat: the spotlight sun circles above the disc, and its height and seasonal radius parameters are visible and editable ("Model parameters"). The panel shows the observer's elevation and angular size from those parameters. Changing a parameter updates the numbers and the picture.
- D2-5: The observed values appear next to the model values, labelled neutrally ("What this model predicts" and "What cameras record").
- D2-6: Sunset photos card, credited.

### 3.5 Audio
- A1: Music and SFX sliders are independent, persist across reloads (localStorage is acceptable only if the privacy copy says so; see 6), and 0 means silent. No sound before a click.
- A2: Soundtrack data (static, no UI needed; run 2026-12-14 on daf4f03, see section 3.5a).
- A3: UI sounds are quiet, tasteful and short, and do not stack into noise on rapid clicking (50 clicks in 5 s).
- A4: Tab hidden: the audio ducks or pauses per the architecture. Resume is clean.

#### 3.5a Music (Kyle's 12 tracks, `public/audio/soundtrack.json`)

Static checks (DONE on daf4f03, scripted, no UI):
- M-S1: manifest has 12 tracks: 1 `title` (Main Title, loop) and 11 `demo`. Ids unique, every file present, no stray mp3, all required keys, one licence line. PASS.
- M-S2: files are 128 kbps, 2.1 to 4.2 MB each, 38.8 MB in total. Their tags hold only the encoder string, with no title, artist, art or comments. PASS.
- M-S3: loudness. Measured with ffmpeg ebur128, each track plus its `gainDb` lands at -16.4 to -16.5 LUFS. The spread is 0.1 LU. It is about 0.4 LU below the stated -16 target. True peaks are -3.3 to -5.5 dBFS (no clipping). PASS (information: the offset is uniform).

Runtime checks (when Rohan's wiring is on a hash):
- M-R1: Nothing plays and no console error appears before the first click. The title screen shows the begin prompt ("Press to begin" or similar). After the click, Main Title plays and loops. No "NotAllowedError" or unhandled promise rejection at any point, including a reload, a back/forward navigation and a click that comes before the audio has loaded.
- M-R2: Entering a demo fades the title track out and starts a demo track with the 1.5 s cross-fade (measure the overlap in the Web Audio graph or by recording the gain nodes; no silent gap, no jump). Returning to the title brings Main Title back.
- M-R3: Demo tracks play back to back in a shuffled order, with the 1.5 s cross-fade at each end. All 11 play before any repeats, and the same track is never played twice in a row, including across the shuffle boundary. Test by shortening playback (seek near the end) so 11 tracks do not need 40 minutes. Main Title never appears in the demo rotation.
- M-R4: Music slider: 0 is silent, 100% matches the manifest gain, and a change applies in under 200 ms with no zipper noise. SFX slider is independent: moving one never moves the other. Values persist across reload. Muting music leaves SFX audible, and the other way round.
- M-R5: "Now playing" line in the Sound section shows the current track title and artist, updates on each cross-fade, and says something sensible when music is 0 or nothing is playing. Text only, no emoji icons.
- M-R6: Load behaviour: tracks stream and do not preload all 38.8 MB (check the Network panel: only the current and the next track). Under 3 MB of audio is fetched before the title screen is interactive. A slow network (throttled to Fast 3G) never freezes the UI, and a failed track fetch (offline, 404) skips to the next track and does not stop the music or throw.
- M-R7: The tab hidden or the screen locked: behaviour matches ARCHITECTURE (duck or pause) and resumes cleanly. Opening two tabs does not double the music in one tab.
- M-R8: Demo-to-demo switch and menu round trips do not restart the track mid-song, and 20 round trips leave no growing count of audio elements or AudioContexts (the leak check, with the memory test in section 5).
- M-R9: Reduced motion does not affect audio. Settings "quality" does not disable music silently.
- M-R10: Credits: the licence line "Supplied by Kyle Davis for use in Parallax" is shown or linked from the app (the privacy/credits screen), and the in-app Open-Meteo credit is also present.
- M-R11: Deployed (after Rahul): `audio/*.mp3` return 200 or 206 with a correct Content-Type and Range support (Safari needs 206), served only after the Access login. CI's 200 KB image guard must not fail on mp3s (Rahul checks the next run).

### 3.6 Settings and quality
- Q1: Motion/quality setting changes the render load (measure it). `prefers-reduced-motion: reduce` turns off the title orbit, the morph and the fly-to as long animations (instant or short fades), with the app still fully usable and the demos' own animation (trails, day play) started only on the user's action.
- Q2: `prefers-reduced-transparency: reduce` and no `backdrop-filter` give a 92% solid panel with the text still readable (design doc section 5).
- Q3: WebGL unavailable or context lost: a clear message and a way back, not a blank page. Test with WebGL disabled and with `WEBGL_lose_context`.

## 4. Photos and licences (release blocker)

For every image in the manifest I open the file page on Wikimedia Commons, NASA or ESO myself and check: author, licence and URL in the manifest equal the file page; the licence permits reuse (CC0, public domain, CC BY, CC BY-SA, NASA media guidelines); the in-app credit shows author, licence and a working link; ≤200 KB; has useful `alt` text; the north/south/equatorial tag matches what the picture shows (I check the star-trail centre). Any image that fails is a blocker. NASA/ESO pages are checked for an embargo or a third-party credit exception. Unverifiable means removed.

## 5. Performance and size

Measured in real Chrome with a GPU, on this laptop, at 1440×900, 60-second runs:
- Title orbit, Star trails at maximum complexity, Sunrise/sunset, and the morph in mid-flight. Pass: median frame under 16.7 ms (60 fps) and the 99th percentile under 33 ms. I'll also record the 4x CPU throttle result as information.
- First load: transferred JS and total size against Vikram's budget (V1). Time to the title shown.
- Memory: the heap after 20 round trips (menu to demo to menu) must not grow steadily. three.js geometry/texture disposal leaks are the usual defect here.
- Disk is tight (about 11 GB free): I won't download large assets, and I'll delete my snapshot and screenshots when done.

## 6. Launch checklist from the frontend standards (section 4)

Some of Kyle's standards conflict with decisions already logged, so I'll report them as decisions for Arjun, not as failures:
- **Cookie banner and analytics** are required by the standards, but DECISIONS says v1 sets no cookies and loads no analytics. Pass condition: **no cookies set, no third-party request except Open-Meteo, no analytics** (checked in DevTools: Application, Network). If localStorage is used (audio volume), the privacy page must say so. Needs Arjun's call: no banner needed if nothing is set.
- **robots.txt allow and sitemap** conflict with "private preview behind Access". While private: `noindex`, and robots disallow. Needs a decision for go-live.
- **/privacy and /terms** pages: drafts exist, with the legal name pending (Kyle). Check they exist, link from the footer and have no invented legal entity.
- **Meta/OG:** a unique title under 60 characters and a description under 160. OG image is 1200×630 (the preview behind Access won't show it to crawlers, so check the tags themselves).
- **404 page** branded, with a button home. Favicon, apple-touch-icon.
- **Responsive:** 375, 768, 1440 with zero horizontal scroll. Phones get the simplified layout (brief item 8): I'll define "simplified" with Aditya's design, and check that nothing is cut off and the panel is reachable.
- **Alt text** on every meaningful image. HTTPS only, with no mixed content.
- **No secrets:** gitleaks on the full history, grep the built bundle for key patterns. Open-Meteo needs no key.

## 7. Design and tone checks (binding rules from the standards)

- Anti-slop: no neon cyan glow, no purple-blue gradients, no Orbitron, no glowing blobs, no emoji as icons, no two competing primary buttons, no buzzword copy. One primary action per view. 8pt spacing. Max two font families. Body 16px+. Contrast: body 4.5:1, controls 3:1, **measured over the glass at the worst backdrop** (a bright sunlit globe and a dark sky), not just on the mock-up. The design doc requires a scrim under the blur.
- Neutral tone: a text sweep of every string in the app (extracted from the bundle). No "debunk", "myth", "proof" or "wrong", no mocking, no verdict on either model. Labels follow "What this model predicts" and "What cameras record". Both models get the same visual weight, the same level of detail and the same quality of rendering. A lopsided treatment is a tone bug. I'll flag it for Arjun, since it is his call.
- Motion: 150 to 250 ms for hover and press, the spring curve for the panel, and the reduced-motion rule above.
- Copy sweep also checks that no sentence says "the earth is" or "the earth is not".

## 8. Security-adjacent checks I run (Kabir reviews the design)

- Only Open-Meteo is contacted (list every request origin in a full session). Place names from the API are rendered as text, never as HTML.
- CSP header present and the app runs under it (no violations in the console). Images and any audio are served from our own origin.
- Deployed: an anonymous request gets a 302 to Access. A request with the Access login shows the app. Public access is never enabled. Headers: HSTS, nosniff, referrer policy.

## 9. Test environments

| Item | Value |
|---|---|
| Browser | Chrome (current) with GPU, my own profile; Safari and Firefox smoke on request, since I can't drive Safari on iOS |
| Viewports | 1440×900, 1280×720 (a projector-style size), 768×1024, 375×812 |
| Port | 5190 (`vite preview` on a built snapshot) |
| Snapshot | `git archive <hash>` to my scratch directory, deleted after |
| Not covered | Real phones and iPads, a touch-only device, screen readers on real hardware, and the real audio output chain. I'll say so in the report |

## 10. Bug handling

Bugs go in `docs/BUGS.md` as PX-n with severity, steps, expected vs actual, screenshot path and owner. Sky maths goes to Karan, UI to Rohan, visuals to Aditya, deploy to Rahul, security to Kabir (copy Arjun). A fix is verified on the new hash before it is closed. Severity: Blocker (wrong astronomy, wrong or unverified licence, anonymous access, public deploy, tone violation), High (a feature unusable, WebGL crash, under 30 fps), Medium, Low, Info.

## 11. Entry and exit

- Entry: Rohan says the build is usable with a hash, CI is green, and Karan's core is merged (not a stub). I won't test a stubbed core as if it were real. If the core is stubbed, the astronomy checks are NOT TESTED.
- Exit: every must-have in BRIEF (1 to 8, except 7's public step) has a pass or a logged finding. The oracle checks pass. Every photo is verified. The checklist items are decided. The perf budget is met. Then I give Arjun a pass or fail with the evidence.

## 12. Questions for Arjun

1. The standards say a cookie banner and analytics, and DECISIONS says none for v1. I'm testing for "no cookies, no analytics", OK?
2. Is phone "simplified layout" a defined design, or should I test only that the page doesn't break at 375px?
3. Is the flat-model sun height (about 5,000 km) and the radius of the sun's path the only parameter set, and who supplies the source numbers I should check the arithmetic against?
4. Hervey Bay latitude/longitude and published sunrise table: Karan, please name the table so I can check it myself.

## 13. Round 2 (Kyle's five fixes): what I check

Run on the hash Rohan names, from a pinned snapshot, plus a regression pass (title, both demos, photos, music, 375/1440, no console errors).

1. **Arctic/Antarctic band.** Pixel test of the rendered earth texture with `scripts/earth-points.json` (51 points where land or sea is certain, in the Arctic, Antarctica and 7 controls): all must classify correctly, and the build before the fix is the baseline that must fail. Then look at the globe from above the north pole, the flat disc (the pole is the centre), and the title screen for a ring or swapped colours. Also check Antarctica and the antimeridian seam (Chukotka, Fiji) in both Line art and Satellite.
2. **Labels switch.** Sun label on and off, saved across a reload (and stated on the privacy page, since it is localStorage), applied in both demos and both views. Star labels separate if built.
3. **Parameters per demo.** Star trails shows only the star dome height. Sunrise/sunset shows sun height, sun diameter and light radius. Changing a value changes the picture and the readouts and nothing else. Reset restores the defaults (5,000, 52, 14,153, dome 5,000). The Light radius field must show 14,153 (earlier it showed 14,200: PX-6).
4. **Flat sun size.** Readout "Angular size now" equals 2 x atan(d / 2r) from the stated height and diameter (hand trigonometry, within 0.001 deg) at 10 times of day, and min and max over the day equal the extremes of my own calculation. The drawn sun changes size when the sliders change. A visible "Magnify" control is labelled with its factor, off by default, and the true size is the default. The observed figure carries its source (NASA Sun Fact Sheet) and wording stays neutral.
5. **Map style.** Line art is the default. Satellite loads only when chosen (Network panel: no earth image before that), shows on both the globe and the disc from the same texture, survives a model flip, and falls back with a message if the image fails (block the request). Credit for NASA Blue Marble in Credits with a working source link, texture under 1.5 MB. Contrast of labels, pin and graticule over Satellite on the bright (sunlit) and dark (night) sides, and the night shading still readable. Texture orientation: Hervey Bay in the right place, Greenland, the Nile, no mirror image or longitude shift (compare 6 known features against the line-art coast).

## 14. Demo 3, "The Moon's face" (Kyle, via Arjun)

Status: DRAFT from Arjun's brief. I'll tighten it when Vikram's note and Karan's core API land. NOT RUN.

### 14.1 Moon oracle (independent, as with the sun)
- Sources: PyEphem for the Moon's RA/Dec, topocentric alt/az, phase, elongation, `libration_lat`/`libration_long` (the sub-Earth point on the Moon) and the Sun, plus my own implementation of Meeus ch. 53 for the position angle P of the Moon's axis. Karan names the published ephemeris for his own tests; I check at least one value against a second, public source I open myself (Astronomical Almanac or NASA's published Moon tables), not from memory.
- **Convention-free rotation check:** build the visible Moon in 3D from selenographic coordinates (libration rotation), project it into the observer's local frame (up = zenith) and compare with what the core and the inset show for named features: Tycho (43.3 S, 11.4 W), Copernicus (9.7 N, 20.1 W), Plato (51.6 N, 9.3 W), Mare Crisium (17 N, 59 E). Tolerance 2 degrees (Arjun's own tolerance for P). This avoids trusting a sign convention for the parallactic angle.
- **Bright-limb check:** the lit side in the inset must point toward the Sun's direction as seen from the observer (bearing from Moon to Sun in the alt/az frame), within 2 degrees, at 8 times and 6 places, in the Globe model.
- Phase and illuminated fraction vs PyEphem within 1 percent.

### 14.2 Orientation, as Kyle describes it (Globe model predicts)
- N1: with the Moon on the meridian, an observer at 40 N and one at 40 S see the face about 180 degrees apart (the angle between lunar north and local up differs by 180, within 5 degrees). Same Moon, same instant, mirror latitudes.
- N2: from a northern observer the Moon is the "usual" way up for that observer (Tycho at the bottom, Crisium at the upper right at transit), and from a southern one it is turned over. I check this by looking at the inset with the named features labelled.
- N3: at the equator the Moon at rising and setting is "on its side" (about 90 degrees), and passes overhead without a flip in the displayed picture.
- N4: no mirror image anywhere: the Moon is rotated, never reflected (the order of Crisium, Tycho and Procellarum is preserved at every angle).
- N5: orientation changes with the Moon's altitude through the night (it turns as it rises and sets). The test steps through 12 hours at one place and compares with the oracle every hour.

### 14.3 Flat model: arithmetic, not a verdict
- The app computes the orientation from the STATED assumptions (Moon height and diameter, which way its face points, default face down toward the disc). I do not check that this matches the globe or any photograph; I check that it equals plain geometry from those numbers: hand trigonometry for the direction from the observer to the elevated Moon, the apparent size 2 x atan(D / 2r), and the rotation the same assumptions give. Changing a parameter (height, diameter, facing option) changes the readouts and the picture, and Reset restores the defaults. Ground truth for the rules comes from Vikram's note; if the geometry needs a choice, I test each option Arjun picks.
- Nothing in the code or text hard-codes a single orientation for the flat model. A search of the source for a constant rotation (for example a fixed angle or flag set per hemisphere) is part of this check.
- Both models get equal visual weight and the same panel structure. No word like "impossible", "debunked" or "proof". Labels are exactly "Globe model predicts / Flat model predicts / What cameras record". The tone sweep runs over the new strings.
- If the flat result disagrees with the photos, that must show up on its own in the readouts and photo card, with no extra commentary. I report what the numbers are, not what they should be.

### 14.4 "Keep your eye on the Moon" (the drift)
- D1: city pickers and presets (London to Sydney, plus others) set A and B; invalid, identical and antipodal pairs are handled with a message and no crash. Typing in the picker uses the same Open-Meteo search as before, debounced.
- D2: the observer moves along the great circle on the globe, and on the disc along the same lat/lon path mapped by azimuthal equidistant (so it is a curve on the disc, not a straight line). Check 40 samples: each is on the great circle (distance to the true great circle under 1 km) and the position is monotonic from A to B, ending exactly at B.
- D3: eased start and stop; speed control changes the duration; Stop and Resume work; starting a new drift mid-way retargets cleanly; switching Globe/Flat, view, or demo mid-drift neither crashes nor leaves a stuck animation or a running timer.
- D4: **continuity.** Record the rotation angle shown in the inset on every frame. The circular difference between frames must stay under 5 degrees at the default speed, with no jump of about 180 or 360 degrees at the 0/360 wrap (the classic unwrapping bug), no sign flip, and no sudden mirror. The one place a jump is physical is when the Moon is within about 2 degrees of the observer's zenith (local up is then undefined): the app must handle it smoothly (hold or ease through) and I will report what it does, with the Moon's altitude at that moment. London to Sydney is the case to test, plus an equator crossing at Quito to Singapore.
- D5: the camera stays locked on the Moon for the whole drift: the Moon's projected position stays inside the viewport and clear of the panel at 40 samples in both models (within the frame, not under the glass panel), and the Moon's apparent size does not jump.
- D6: **the Moon is never hidden.** At every sample, the sightline observer-to-Moon is checked: when the Earth blocks it (Moon below the horizon) the Earth is ghosted or faded enough that the Moon and the sightline are visible (pixel check at the Moon's projected position against the Moon's colour, and a measured Earth opacity at that moment). The fade is smooth (no flicker at the threshold: sample 20 steps around the horizon crossing). The Moon is also never hidden by the observer pin, labels or the panel.
- D7: the inset shows the horizon at the bottom, a "your up" arrow that stays pointing up on screen, and the Moon rotating; its illuminated side matches 14.1. The inset is readable at 1280 x 720 and not covered by the panel, has a text alternative for assistive tools, and at 375 px nothing overflows.
- D8: Reduced motion (calm): the drift is started by the user, so it may run, but there must be no automatic swoops, and a user who has chosen calm gets either a slower, fade-based or stepped drift (Aditya's design; I'll test what is built). Labels switch applies to the Moon labels.
- D9: performance and cleanup: 20 menu round trips (including the new demo) leave heap, geometries, textures and programs flat (the leak check from section 5), and the Moon texture is loaded only when this demo is opened.

### 14.5 Assets and credits (release blocker, same method as section 4)
- Moon texture: the NASA SVS CGI Moon Kit page checked by me (public domain or NASA media guidelines, no third-party exception), under 500 KB, correct orientation (near side centred, north up, not mirrored; I check Tycho, Copernicus and Mare Crisium positions on the texture against the lunar coordinates above), credit in Credits with a working link.
- 2 to 4 Moon photos from both hemispheres: each Commons or NASA file page opened for author, licence, location (or the stated hemisphere), date and time; EXIF stripped; 200 KB limit (or the stated exception); alt text. **Hemisphere is verified from the picture itself:** in a northern-hemisphere photo Tycho is at the bottom, in a southern one at the top (with the Moon's phase and time stated on the page where possible). A photo whose caption and content disagree is a blocker. Credits list author, licence, source link and the "resized, metadata removed" note like the existing photos.

### 14.6 Questions for the design (Vikram and Arjun), so the tests have a defined answer
1. When the Moon passes within a few degrees of the zenith during a drift, the local-up direction is undefined. What should the inset do (hold the last angle, ease through, or show a short notice)? I need one answer to write a pass condition.
2. Does the inset show the observer's view in both models, and for the flat model is it the same image rotated by the flat geometry, or a different rendering? What exactly is "the apparent rotation" in the flat model, in terms of the stated facing option?
3. Accuracy target for the Moon in the core: Arjun said the axis angle may be approximate within 2 degrees; what is the target for position (arcminutes) and phase?
4. What is the default drift duration, and is calm mode a stepped alternative?

### 13.1 Round 2, items 6 to 10 (added)

**6. Both poles.** `scripts/earth-points.json` now also has ring sweeps: 12 longitudes each at 88N and 86N (Arctic Ocean, must be sea), 80N across the Arctic basin, 88S and 85S (Antarctic ice, must be land), 75S on the East Antarctic ice sheet, and 58S in the Southern Ocean away from islands (must be sea). A swapped band shows as a whole ring failing. Then, by eye and by screenshot: the globe from directly above each pole (camera on the polar axis), the flat disc (north pole at the centre, the Antarctic coast on the rim), both map styles, and the title screen. Check the rim of the disc has no sliver or gap along the whole circle, and that Chukotka and Fiji have no seam at 180 degrees.

**7. Free Outside camera.** All with real mouse events on the canvas (not state setters).
- Orbit through the poles: drag a full vertical circle around the pin in 5-degree steps, then a horizontal circle. The camera position relative to the pin's local up must pass from above to below and back (no pitch stop at 0.05 or 1.5 rad), and again with the pin at Calgary, at the north pole, at the south pole and at the equator.
- No flip: at every step the camera orientation changes by an angle proportional to the drag (quaternion dot product near 1 between steps, no 180-degree roll jump), and the pin's on-screen north direction rotates continuously through the pole crossings. I record it on each step and report the worst step.
- Zoom: record the minimum and maximum distance (before and after). The maximum must be larger than before (Arjun asked for more range), the whole model and Polaris ray end must fit at maximum, nothing clips at the far plane, the camera never enters the Earth at minimum.
- Roll or tilt on right-drag or shift-drag if built: it works, the browser context menu does not open on right-drag, and the next left-drag still behaves.
- Regression: touch drag orbits and pinch zooms at 375 px, arrow keys and +/- still work, Observer view look-around is unchanged, picking (click the model) still hits the right place when the camera is upside down and from below, and the flat model (camera below the disc, above, from the side) is orbitable too.
- Dragging during a fly-to or a morph hands control over cleanly (no snap back).

**8. Reset view (button in View, and the R key).**
- From 8 random camera poses (upside down, from below, very close, far, mid-morph), Reset eases back to the default framing: Outside = pin head-on with the whole model in frame. I compare with the pose right after a fresh fly-to to the same place (distance within 1 percent, direction within 1 degree, north up). Observer = horizon level (roll 0) and facing the current look preset. It eases (duration measured), and with reduced motion it is instant or a short fade.
- R key: works with focus on the canvas or panel, does nothing while typing in the place search or any text field (type "Rio" and check), and does not hijack Cmd+R or Ctrl+R (page reload must still work) or other modifier combinations. Pressing R during a fly-to or a drift cancels cleanly.
- The button has a visible label and the key hint, a focus ring, an accessible name, and sits in the View section in both demos and both models.

**9. Outside and Observer switch.** From 8 different Outside orientations and zooms, switch to Observer and back to Outside: the Outside pose is always the default overview (same distance and direction each time within 1 percent and 1 degree), never "whatever you left". Observer always ends at the pin. Repeat 10 times alternating fast, with Globe/Flat flips and a running day or trail interleaved: the final state is right, no stuck transition, no timer left running. I need Rohan's definition of the Observer look direction after the switch (keep the last look, or the preset) to write the pass condition.

**10. Pole sightline rays (star trails).**
- Geometry, from the core, not by eye: Globe model: the ray from the pin points along the star's direction; for Polaris that is within 0.1 degree of the core's star vector and within 1 degree of Earth's axis (Polaris is 0.6 degrees from the pole, Sigma Octantis 1.2 degrees); the same for Sigma Octantis toward the south. Flat model: the ray ends at the star's point on the dome from `flatStarPosition` (within 0.001 scene units), starts at the pin, and the label is at the ray's end.
- It follows time (a slow motion for the star offset), follows the morph when flipping Globe/Flat, and follows the pin when a new place is chosen.
- Edge cases: pin at the north pole, the south pole (ray through the Earth, must stay readable and not produce NaN), on the antimeridian, and at the equator.
- Labels switch toggles the rays and their labels together (saved in settings), thin line, label text neutral and readable at 1280x720 and 375 px, not under the panel, and not covering the pin. The rays do not block picking or dragging.
- The rays appear only in the Outside view of star trails (confirm they are not drawn in Observer or in the sunrise demo unless designed to be).
- Neutral tone: the globe and flat rays get the same style and weight, and labels are factual ("toward Polaris").

### 13.2 Round 2, item 11: no stationary stars in star trails

Rule (Kyle): in star trails the only stars are the ones that turn with the sky (trail heads and their arcs), in Observer and Outside, in both models. Any decorative backdrop starfield is off. The title screen and menu may keep it. Labelled stars (Polaris, Sigma Octantis, Southern Cross) turn too, and Polaris barely moves.

Three checks, all on the named hash, in all four combinations (globe or flat, Observer or Outside), at 1440 x 900 and 375 x 812:
1. **Structural.** `window.__parallax.stage.backdrop.group.visible` is false in the demo from the first frame (not only after a delay), through every transition: entering the demo, Globe/Flat flip, Outside/Observer switch, fly-to, morph, Reset view. It is true again on the title screen and menu, and when going back to the menu from the demo. Poll once a second for 15 seconds after each action and record any true.
2. **Pixels, calibrated by a control.** Pause the sky and set the time to t, t+6h and t+12h (`state.set({time:{epochMs, playing:false}})`), UI layer hidden so only the canvas is measured. At each time capture the frame with the backdrop forced on and forced off (the property pinned with `Object.defineProperty`, because the stage rewrites it every frame). The difference is exactly what the backdrop draws. Pass means the backdrop contributes zero dark-sky pixels (difference of 30 or more) in the normal, unforced frame, and the unforced frame equals the forced-off frame. `scripts/fixed-stars.py` counts bright points that sit at the same pixel in all three frames, for use when no handle exists. Expected survivors: only points within a few pixels of a pole of rotation (Polaris in the north, Sigma Octantis in the south), the pin, the Earth or disc and its graticule. Those are not stars and are masked or explained in the report, not hidden from it.
3. **Labels move.** Polaris, Sigma Octantis and the Southern Cross labels follow their stars: positions change between t and t+6h (Southern Cross by more than 100 px at Hervey Bay, Polaris by less than 20 px), and no label hangs at a fixed spot with no star under it.

Regression: trails still draw and animate (the number of changed pixels over 6 h stays near the baseline below), the star count slider still changes how many trail heads there are, `perf` mode and the lowest quality tier still draw trails, and the sunrise demo's own sky is unchanged. One more point to raise with Rohan and Arjun: if the backdrop is hidden, check the sky does not look empty near the horizon, with dim stars, in the first frame of Observer.

**Baseline on live 39e2786 (measured 2026-12-17, headless Chrome, 1100 x 700, Hervey Bay, globe, Outside):**
- Structural: the backdrop group is visible the whole time in Outside, in both models. In Observer it is visible for about 5 seconds after entering the demo or switching, then turns off. So the problem Kyle sees is permanent in Outside and a 5-second flash in Observer.
- Pixels: at the same sky time, the backdrop lights 57 to 64 dark-sky pixels in 41 to 45 separate points (up to +122 brightness). 58 of those pixels are lit at the same screen position in all three frames (0, 6 and 12 hours). The turning sky itself changes 5,784 pixels over 6 hours. So the backdrop is a small number of dim, fixed points; its size, not its presence, is why it is easy to miss in a screenshot.
- A cheaper first-cut test I tried (bright local maxima that persist in three frames) is NOT usable on its own: it counted 349 fixed points with the backdrop off, because the Earth, pin and trail arcs also persist. It needs the on/off control above.
- Not yet measured: flat model Outside and Observer. The flat capture timed out twice in this headless browser (the session ended). I'll retry at a smaller size, or on the fix hash.

### 13.3 Round 2, item 12: quick-pick locations, shared by every demo

Already on main (e1d7e87: `src/core/places.ts`, `src/app/places.ts`, chips under Place search). I checked the data now, independently, and test the behaviour on the named hash.

**Data check (done, 2026-12-17).** I read each place from Wikipedia's coordinate API and cross-checked Wikidata P625 myself (not from memory, and not Karan's fetch script). All 11 entries in Karan's file match to within 0.3 km, except Hervey Bay, which is 7.1 km from Wikipedia's article point. That one is deliberate and explained in the file: it is the Open-Meteo/GeoNames point (id 6354957, -25.2876, 152.7694) that ARCHITECTURE already uses. Open-Meteo's search itself returns that point, so the chip and a typed "Hervey Bay" land on the same spot. Note for later: the live site's default start still used -25.2882, 152.8531 (the timeanddate table point, 8 km east), and the published-fixture tests use that one. Info only: sunrise differs by about 20 seconds over that distance, well inside my 2 minute tolerance. Check on the hash that the default start and the Hervey Bay chip are now the SAME point, so there are not two Hervey Bays. My table with sources is in `scripts/places-oracle.json`.

**Chip list.** Eleven chips (Arjun's ten plus Alert, Nunavut), in Kyle's order: North Pole, Alert, South Pole (Amundsen-Scott Station), Quito (equator), Calgary, Hervey Bay, London, Paranal, Mauna Kea, Siding Spring, Roque de los Muchachos. Groups "Poles & equator", "Cities", "Observatories". Labels match Kyle's wording ("Hervey", not "Harvey"). The notes ("Polaris is almost overhead", "Both celestial poles lie close to the horizon", "northernmost permanently inhabited place") are shown, and factual: Arjun's brief says "Polaris overhead" but Polaris is 0.62 degrees from the pole in 2026, so "almost overhead" is the accurate wording and I accept it. The same list appears in: star trails, sunrise/sunset, and the Moon demo's city pickers (once built). Search the source for any second hard-coded list of places.

**Fly to each preset, both models, both views (11 places x 2 x 2).** Real clicks on the chips. For each: the place state equals the chip's coordinates and time zone; the pin is at the right screen position (globe: latitude/longitude to a point on the sphere; flat: azimuthal equidistant, radius = (90 - lat)/180 of the disc radius, so North Pole is the centre and South Pole is the rim, checked within 0.5 percent of the disc radius); Outside ends head-on at the default overview distance (angle to the pin normal under 2 degrees); the pin label and the "place" chip show the chip's name; the easing and duration match a search fly-to of the same length (within 10 percent). Antimeridian and pole routes take the short way (Calgary to Hervey Bay, Hervey Bay to Roque, North Pole to South Pole) with no spin or flicker.

**Chip behaviour.** Clicking while a fly-to or a morph is running retargets cleanly; clicking the same chip twice does nothing odd; clicking all 11 in rapid order ends at the last one with no stuck animation. The active chip is marked; typing in the search box or picking a result clears the mark, and picking a chip fills or clears the box consistently. Keyboard: chips are real buttons in a sensible Tab order, Enter and Space work, visible focus ring, accessible names include the note. 375 px: chips wrap, nothing overflows, the panel is still usable. The reload keeps the chosen place if the app saves it (state what it does).

**Polaris altitude (star trails, Observer).** Set the time to the four test times and read the "Polaris altitude" readout; compare with PyEphem (`scripts/places-oracle.json`, apparent altitude, no refraction) within 0.05 degrees, and check Arjun's rule: for the northern chips altitude equals latitude within 0.65 degrees (the PyEphem numbers range from -0.62 to +0.62 over a day). Equal checks for Sigma Octantis at the southern chips (within 1.3 degrees of |latitude|, it is 1.2 degrees from the south pole). North Pole: Polaris 89.4 at every hour, hardly moving. South Pole: Polaris -89.4. Quito: both poles within 1.3 degrees of the horizon. Hervey Bay, Paranal and Siding Spring: Polaris below the horizon and the readout negative.

**Poles and the sunrise demo.** On 21 December and 21 June at North Pole, Alert and South Pole: polar night or day states are shown in words, never NaN or a blank, and agree with PyEphem. Alert: no sunrise on 21 December, no sunset on 21 June (the sun is above the horizon all day). At exactly 90 degrees the compass directions have no meaning: the Observer view must still open and show a sensible look direction, and I report what it does. In the flat model the South Pole is the whole rim, not a point: the pin goes at longitude 0 on the rim; I check nothing breaks there and report what the Observer view shows, without calling it right or wrong.

**Time zones.** Local-time readouts at each chip use the stated zone (for example Etc/GMT at North Pole, Antarctica/McMurdo at the South Pole, America/Iqaluit at Alert); sunrise at Calgary and London on 21 December match PyEphem within 2 minutes.

### 13.4 Round 2, item 13: global mute button

Not built yet (no "mute" anywhere in `src` on main f159740). The audio manager already has one master GainNode feeding the output (`src/app/audio.ts`), so a mute should drive that node. Test on the named hash.

**Instrument (built and calibrated on the live build).** `scripts/audio-probe.js`, injected before the page loads. It finds the master gain node (the node connected to the output), and taps the real output samples on the audio thread, logging for every 21 ms block the audio-clock time, the master gain, the RMS and the largest step between samples. Page timers are throttled in a headless browser, so everything is sampled on the audio thread. Calibration on live 39e2786: before Begin no audio context exists; after Begin the context runs, master gain is 1.0 and music RMS is about 0.03; driving the gain by hand, a smooth ramp reads back as about 14 intermediate blocks and a hard step as none, so the two can be told apart. Two findings from the calibration that shape the pass conditions: (a) the sample-to-sample step of the music itself (0.04 to 0.09) is as large as a click on this quiet track, so I cannot detect clicks from the audio samples; the click test uses the GAIN CURVE (a hard step shows no intermediate values); (b) the app's existing gain changes use a 0.05 s time constant, which takes about 330 ms to settle to under 0.1 percent, so "about 150 ms" needs a shorter time constant or a linear ramp, and the pass condition below is stated as time to cross 95 percent and 5 percent.

**Visible and placed.** The button is present and visible on EVERY screen: title (before and after Begin), menu, settings and credits, star trails, sunrise/sunset, Moon demo (once built), the 404 page (a plain static page: report whether it has audio, and if not, that no button is needed there), and privacy and terms (same note). Bottom-left bead at 1440 x 900, 768 x 1024 and 375 x 812. Overlap checks with `getBoundingClientRect` against every other visible interactive or HUD element on each screen and viewport (HUD readouts, the compass tape, Observer chips, the "Now playing" line, the Moon inset, the panel and its collapsed handle, the Menu button, labels, cookie-style footers, the credits scroll area, iOS-style safe-area insets): zero overlaps, and the bead stays at least 8 px inside the viewport and 44 x 44 px tappable (24 px minimum visual size is fine, but the hit target must be 44). It does not cover the pin or the compass when the user drags or picks on the canvas near the corner (a click on the bead must not also orbit or pick), and a click or drag on the canvas under it must not toggle it. With a very short viewport (landscape phone, 667 x 375) it still clears everything.

**Behaviour.**
- One control toggles ALL audio. A `button` with an accessible name, `aria-pressed` that matches the real state, icon speaker when sound is on and speaker-slash when muted, tooltip text "Mute (M)" (and "Unmute (M)" when muted, or whatever Aditya specifies; I'll report the exact strings), visible focus ring, works with Enter and Space, reachable in Tab order from every screen without trapping focus.
- **M key:** toggles on every screen; ignored while typing in the place search or any text field or select (type "Mumbai" and check no toggle, and the text is unchanged); ignored with Ctrl, Cmd or Alt held; no repeat-toggle when the key is held (key repeat); does not scroll or trigger browser find. Check the shortcut still works after clicking the canvas and after the panel gets focus.
- **Master only:** muting does not change the music or SFX slider positions or their saved values (read them before and after, in the Sound section and in saved settings), and unmuting restores exactly the same audible level (RMS within 5 percent of before at the same track position, or compare master gain 1.0). Slider moves while muted are remembered and take effect after unmuting, and a slider move while muted does not unmute.
- **Everything is silenced:** with muted, the tapped output RMS is exactly 0 (under 1e-6) within 300 ms, for the music, the SFX bus and the title ambience, across a track change (a cross-fade or end of track while muted stays silent), a scene change (title to demo, back to the menu, between demos), a SFX trigger (click sounds if any), and a page visibility change. Also no sound escapes through media elements: every `<audio>` and `<video>` element is either muted or paused, or routed through the master (check `muted`, `volume` and `paused` on each).
- **Fade quality (gain curve).** Time for the master gain to cross from 95 percent to 5 percent of its range, both directions, is between 80 and 250 ms; at least 4 intermediate blocks are logged; the largest step between consecutive 21 ms blocks is at most 0.5 of the full range (a hard step is 1.0); and there is no overshoot above 1.0 or below 0, no oscillation, and no click-sounding spike in output peak (peak after unmute does not exceed peak before by more than 10 percent). Rapid toggling 20 times in 2 seconds ends in the right state, with a monotone gain curve per toggle and no stuck half level.

**Start state and Begin.**
- Fresh visit (empty storage): before Begin no audio context exists or the output is silent, and the button shows the state that the app reports (Arjun: "muted/silent before Begin"; I'll state what the icon shows). Pressing Begin unmutes and starts the title track as it does now (RMS above 0.01 within 3 s).
- Press Mute BEFORE Begin, then Begin: the title track does not play (RMS 0), the button still shows muted, the context may start but the master stays at 0, and Unmute afterwards starts or restores the music from the current point with no restart glitch.
- Mute during the title track then press Menu or Begin again: stays muted. Unmute then reload: sound again after Begin.
- Persistence: the choice is saved in localStorage settings under the same key as the other settings (look at it, and that it holds only the mute flag and no personal data), survives a reload, a new tab and returning after closing the tab; muted last time means Begin keeps it muted and the button shows muted from the very first frame (no flash of the "unmuted" icon, no brief sound). Corrupt or missing saved value falls back to the default without an error (set it to "abc", null and an object and reload). Private mode (storage blocked): the button still works for the session and nothing throws.
- Browser autoplay: when the audio context is suspended by the browser, the button state and the real state stay in sync (no icon that says sound on while the context is suspended, or a mute that needs two presses).

**Demo changes and navigation.** The mute survives: demo to menu, menu to another demo, Globe/Flat flip, Outside/Observer, fly-to, drift, reduced-motion on and off, resize, orientation change, tab hidden and shown again, and a long idle. A track change while muted stays silent and it does not queue up a burst of sound when unmuting. The Now-playing line still updates correctly (or states it is muted, whichever Aditya designs).

**Privacy and credits.** The privacy page still describes localStorage correctly (it must now mention that the mute choice is saved, along with the other settings; if the page lists what is saved, "mute" must be there). No new third-party requests. No console errors on any screen.

**Accessibility.** Contrast of the icon against the bead and against the brightest and darkest canvas content under it (4.5:1 for the icon, 3:1 for the bead edge), `aria-pressed` toggles exactly with the visible icon, the tooltip also works on keyboard focus (not only hover), reduced motion removes any bead animation, and a screen reader name reads as "Mute" or "Unmute" with state, not just "button".

### 13.5 Round 2, item 14: global field-of-view (lens) slider

Not built yet (no FOV slider on main f159740). Oracle: `scripts/fov-oracle.json` (lens table from horizontal FOV = 2 atan(36 / 2f); f = 18 / tan(FOV/2)). The numbers: 200 mm = 10.29 deg, 85 mm = 23.91, 50 mm = 39.60, 26 mm = 69.39, 14 mm = 104.25; fisheye 180.

**Baseline on live 39e2786 (measured).** Today's `look.fovDeg` is the camera's VERTICAL angle (three.js convention). Default state says 75, but the camera is actually at 70 (state and camera disagree at start; after one wheel tick they agree, 46.41 and 46.41). At the 1.88 canvas aspect I measured, a 70 degree vertical view is 105.7 degrees HORIZONTAL, equivalent to a 13.6 mm lens. So today's default is a wide-angle view, which is the thing Kyle wants the slider to expose. The new slider is stated in HORIZONTAL degrees, so a straight rename of the existing number would be wrong by a factor that depends on the window shape. Wheel zoom works today and changes both numbers; there is no FOV slider.

**Flags for Arjun before it is built (they change what a pass means):**
1. The example readout "62 degrees horizontal, like a 28 mm lens" does not agree with the formula: 62 degrees is 30.0 mm, and 28 mm is 65.5 degrees. I test the readout against the formula, so Karan's rounding rule (nearest whole mm? nearest 5?) must be stated. The mark labels in the brief (10, 24, 40, 69, 104) are consistent with the formula.
2. The new default (50 mm, 39.6 degrees horizontal) is far narrower than today's 105.7. At a 16:10 window the vertical view is only 25 degrees, so the horizon may not be in frame at the default look (altitude 28 degrees looks at -28 to +53 at the old default; at 25 degrees vertical the bottom of the frame is at 15.5 degrees above the horizon). I will report what the default view shows for each look preset (North, South, East, West, Up) and whether Polaris, Sigma Octantis and the Southern Cross are in frame at their expected places. If the default view cannot show the horizon, that is a design issue for Aditya and Arjun, not a bug in the slider.
3. "Human eye, natural view (50 mm)" is a photographic convention for a normal lens, not a measured field of view of the eye. Karan's citation has to say that, and the label should not claim more than the source does. I will read the cited source myself.

**Definition (every test depends on it).** Horizontal FOV is the angle across the full width of the 3D canvas. It stays the stated value when the window is resized or the aspect changes (portrait phone included); the vertical angle follows from the aspect. Checked at 1440 x 900, 768 x 1024, 375 x 812 and 667 x 375.

**Slider and readout.**
- Present in the View section of every demo (star trails, sunrise, Moon), same control, the same value in all three after a change in one. Saved in settings and restored after reload; a corrupt saved value (text, 0, negative, 500, null) falls back to the default with no error. Shared with the wheel: a wheel tick moves the slider and the readout, and the slider moves the view, with no feedback loop or drift.
- Range from 10 to 180; keyboard: arrows, Page Up and Down, Home and End work; `aria-valuetext` reads as the readout ("40 degrees horizontal, like a 50 mm lens"); labelled ticks for the seven marks. Snap: dragging close to a mark lands exactly on its value (record the snap window), holding Alt or using the keyboard can reach unsnapped values; no snap makes the thumb jump away from the pointer.
- Readout: for 25 slider values (including each mark, 10, 110, 111, 179, 180) the number equals the slider and the lens equals 18 / tan(FOV/2) per the stated rounding, within 0.5 mm of the formula. At 180 it says Fisheye and not an invalid focal length (no Infinity, NaN, or 0 mm).
- The extra note "Full human vision including peripheral is about 200 degrees (cannot be shown flat on a screen)" is present and not on the slider range. At 375 px the seven tick labels do not overlap each other or the thumb (measure the label rectangles) and nothing overflows; labels may stagger or abbreviate, but each stays readable at 12 px or more.

**Geometry: angles, not pixels (the core of the check).** For the rectilinear range, a direction at angle theta from the view centre line appears at x = (W/2) tan(theta) / tan(FOV/2) from the centre. I test this directly:
1. Choose the Observer look direction, find two or more stars well-spaced in azimuth (use `scripts/earth-points`-style reference: the star alt/az from the core, cross-checked by my PyEphem oracle), read their on-screen label or point positions, and compare with the formula at the 7 marks and at 20, 30, 60, 90 degrees. Tolerance 1.5 px at 1440 wide.
2. **Altitude ruler and compass tape:** the tick for each 10 degrees of altitude or azimuth sits at the same projected position; spacing near the centre is (W/2) / tan(FOV/2) pixels per radian. For the compass tape, N, E, S and W labels sit at the projected position of those bearings; when the FOV changes, they move to the new position, not by a fixed pixel amount.
3. **Sun and Moon angular size:** the readout of angular size (the item 4 "Angular size now") is unchanged at every FOV (same value to the displayed digits at 10, 40, 104, 180). The drawn disc's pixel diameter at the view centre is (W/2) tan(alpha/2) / tan(FOV/2) times two (rectilinear), with magnify off. At the seven marks I measure the drawn Sun and Moon diameter against that prediction; for example a 0.53 degree Sun on a 1440 px wide canvas should measure about 74 px across at 10.3 degrees FOV and about 5 px at 104.3 degrees (rectilinear centre, magnify off). I compute each expected value from the formula in the test, not by hand.
4. Observer vs Outside: Outside uses the same slider. The whole globe or disc stays in frame at the default framing at every FOV from 10 to 180, or the behaviour is stated clearly and consistent (the camera distance scales with the FOV so the framing does not change, or it is documented that it does). No clipping at the near or far plane at 10 and at 180 degrees, no NaN in the camera matrix, no black frame.
5. Picking: click-to-pick in Observer and Outside hits the point under the cursor at each of 10, 40, 104 and 150 degrees (within 0.5 degrees of the expected direction), including in the fisheye range and near the image edge.

**Fisheye (above about 110 degrees).**
- The projection is equidistant: a direction at angle theta from the centre appears at radius r = theta / (FOV/2) x (W/2) (horizontally). I check ten stars at known angles from the centre (0 to 85 degrees at FOV 170 and 180) including near the cube-face seams at 45 degrees from the axis (a seam shows as a kink or doubled line; I check with straight reference lines such as the horizon and a trail arc across the diagonal). Tolerance 3 px.
- The label "Fisheye projection" appears at the same slider value at which the projection actually changes (record the switch value, and the size of the jump in a star's position across the threshold: step 105 to 115 in 1 degree steps; no blank or flicker frame, no label of a different mode). Moving the slider back and forth across the threshold 30 times leaves a consistent state (no stuck fisheye, no stale render target).
- DOM overlays (place pin label, star labels, compass tape, altitude ruler, the Moon inset, observer HUD) use the same projection as the picture: in fisheye mode each label sits on its star or point to within 3 px (a typical bug: the picture is post-processed but labels still use the rectilinear projection).
- Perf and resources: frame time with fisheye on vs off in the same browser, measured with `scripts/perf-qa.mjs` and the blank-canvas control (frame rate on this machine cannot be tested; I report the RATIO between fisheye and rectilinear in the same scene, and memory). Switching fisheye on and off 20 times leaves GPU render targets, textures and geometries constant (the leak test from section 5), and a window resize in fisheye re-creates targets correctly (no stretch or blur after resize). WebGL context loss is not required to be handled; report if the page goes blank.
- Edge and degenerate values: exactly 110.0, 179.9 and 180; the wheel at the limit does not exceed the range; resizing to a tiny window (200 x 150) does not crash.

**Defaults and flow.** Fresh visit in Observer: 50 mm mark selected by default, and the readout agrees; Outside uses the shared value (state which default it gets). Reset view (item 8) restores framing but does NOT reset the lens unless Arjun decides it should, and I report which. Changing demo, flipping Globe/Flat, the Observer to Outside round trip (item 9) and fly-to keep the FOV. Deep link `fov=` parameter: state which axis it means now and that old links still open without an error.

**Neutrality.** The slider is the same for both models. Both Globe and Flat views respect the same angles; I check that the flat model's sun and sky at 40 and 104 degrees stay consistent with item 4's formula (angular size 2 atan(d / 2r) at the stated height and diameter; no model gets different treatment). The copy beside the slider does not say that any lens "proves" anything.

### 13.6 Round 2, item 15: segmented-control pill after collapsing the panel

Check script: `scripts/seg-pill-check.js` (`__segBad()` lists any visible segmented control whose pill is more than 1.5 px away from the active option in position, width, top or height).

**Reproduced on live 39e2786 (2026-12-17, 1440 x 900, star trails).** A fresh page is correct. After ONE collapse and expand of the right panel (the "Collapse controls" / "Expand controls" button): Globe|Flat is 31 px too narrow (pill 113 px against an option of 144 px) and Outside|Observer is 26 px too narrow and 37 px off (the pill stays on the first option while Observer is active). It is deterministic: the same numbers after each of 5 cycles, at 0.05, 0.3, 0.8 and 2.0 seconds after the expand, so it never self-corrects. Clicking an option corrects that control only (clicking Flat fixed Globe|Flat; Outside|Observer stayed wrong until I clicked it). It also happens with reduced motion on, so it is not an animation-timing problem. The pill is positioned from measured pixels (`style="--x: 4px; --w: 113px"`), which fits Arjun's diagnosis: it was measured while the panel was mid-morph. Resizing the window does NOT break a correct pill (1440 to 1100, 800, 1280, back, all correct); I did not find a resize trigger. Phone layout (bottom sheet) not measured: my emulation did not re-lay out; I will test it on the hash.

**Regression pass on the fix hash** (all with real clicks, every visible segmented control on each screen, measured with the script):
1. Collapse and expand 5 times, measuring at 0.05, 0.3, 0.8 and 2 seconds after each expand and also mid-collapse: always 0 wrong.
2. While expanded, click each option of each control: pill ends exactly on the active option, with the slide animation intact (the position changes continuously over time: sample every frame for 400 ms and see intermediate positions). "Don't animate the correction on expand": after expand, the pill must not be seen travelling (sample its position every frame for the first 600 ms after expand: it is already in the final position, with no slide).
3. Resize the window 1440, 1100, 800, 375, 1440, including while the panel is collapsed, and then expand.
4. Switch demos (star trails, sunrise, Moon) and back; Globe/Flat and Outside/Observer from the keyboard (arrow keys move selection and pill together); the state flip made from outside the control (menu, deep link, Reset view) moves the pill.
5. Reduced motion on and off (including toggled while the panel is collapsed): pill still covers the active option, and with reduced motion the slide is instant or a short fade.
6. Collapse the individual sections (accordion beads) and reopen them: pill still correct. Controls inside a section that starts closed are correct when it first opens.
7. Page load with the panel saved as collapsed (if the app remembers it), and with fonts loaded late (throttle the font request and check after it arrives).
8. Every other segmented control in the app: Map style (Line art / Satellite), Model parameters, the new mute or FOV controls if they use `.seg`, and the Moon demo's pickers. The list comes from `document.querySelectorAll('.seg')` on each screen, and I report how many I measured.
9. Phone: 375 x 812 bottom sheet collapse and expand, plus rotation to landscape.
10. No layout shift: the panel's total height is the same before and after collapse/expand, and there are no console errors.

### 13.7 Round 2, item 16: trail length (exposure) slider

Not built yet. Oracle: arc degrees = hours x 15.0410686 (core constant `SIDEREAL_DEG_PER_HOUR`; one turn = 86164.0905 s = 23 h 56 min 4.09 s, which is also `SIDEREAL_RAD_PER_S` in the demo, so the two constants agree). Arjun's "x 15.04" is the same number rounded. Exact values: 30 min = 7.52 deg, 1 h = 15.04, 2 h = 30.08, 4 h = 60.16, 12 h = 180.49, one sidereal day = 360.00.

**How the trail works today (read from the code, then measured on the live build).** The demo accumulates `exposure` in radians from when the shutter opens ("Clear trails" sets it to 0) up to 2 pi, and passes it to the shader as `uTrail`. The trail is 56 straight segments whatever its length, and fades with alpha = (1 - j)^1.3 from the star's present position (bright) to its oldest point (invisible). The panel's "Exposure" and "Sky has turned" readouts come from the same number. So today there is no length setting at all, only a start-from-zero exposure that stops at a full turn. The new "grow up to the chosen length, then keep that length as it rotates" is NEW behaviour (a sliding window), not just a cap.

**Instruments (built and calibrated on live 39e2786, 2026-12-17).**
1. Numeric: the trail materials expose `uniforms.uTrail` (radians). Live check: uniform 63.169 deg against readout 63.2 deg, and 109.795 against 109.8, so the readout is faithful to the shader at those two values.
2. Pixel: `scripts/trail-arc-angle.py` fits the common centre of the arcs, unwraps to polar coordinates and reads the angular length of every lit run on rings fully inside the frame. For the capture, set `uBoost` to 60 on the star materials (QA instrument only) because the trail fades to nothing at the tail and a brightness threshold would cut it short; without it the arcs measured 51 to 58 percent of the true length. Calibration on live, North Pole looking straight up, boosted: expected 63.17 deg, modal arc 60 to 65 (max 64.7, p90 63.1); expected 109.80 deg, modal arc 105 to 110 (p90 108.4, median 106.5). So the pixel method agrees with the uniform to about 1.5 degrees (the last faint pixels). Pass tolerance: p90 and modal arc within 2 degrees of expected, and no arc more than 2 degrees longer.

**Slider and readout.**
- Range 1 min to one sidereal day. The right end is 86164.09 s, NOT 86160 s: 23 h 56 min exactly would stop 0.017 degrees short of a circle (86160 / 86164.09 x 360 = 359.983). The end label reads "Full circle - 23 h 56 min (one sidereal day)" (not 23:59), and the readout at the end says 360 degrees.
- Log-ish scale: 1 min to 1 h takes at least a third of the track (measure the thumb position at each tick). Ticks at 5 min, 30 min, 1 h, 4 h, 12 h and the full circle, each tick label at the thumb position for exactly that value; dragging near a tick snaps to it. Keyboard: arrows move by a sensible step (report it), Home and End jump to 1 min and the full circle, Page Up and Down move by a larger step; `aria-valuetext` equals the readout. Labels do not overlap at 375 px.
- Readout format "Exposure 2 h - trails sweep 30 degrees". For 25 values (each tick, 1 min, 59 s edge cases, 1 h 59 min, 23 h 55 min, the end): the degrees equal hours x 15.0411 to the displayed rounding, minutes and hours are formatted without "60 min" or "0 h 60 min" artefacts, and nothing shows NaN.
- The info tooltip says honestly that an all-night photo cannot run 24 hours because daylight interrupts it except in polar winter, and that the full circle is a visualisation. Keyboard-reachable (not hover only). Wording is neutral and the same for both models.

**Arc angle matches the length (Arjun's three values, plus more).** At 30 min, 2 h, 4 h, 12 h and the full circle (and the three values I pick at random at test time), in Globe and Flat, in Observer and Outside:
1. numeric: `uTrail` in degrees equals the readout and equals hours x 15.0411 within 0.01;
2. pixels: the polar-arc measurement (boosted capture) matches within 2 degrees. At 5 min the arc is 1.25 degrees, too short for the pixel method, so I check the numeric value and that the arc is visibly present (at least 5 px on a bright star near the edge). For the flat model, arcs are circles about the disc centre, and the Observer view at the pole is not available: I use the Outside view looking at the disc centre and the same method, and for the others the numeric check and the star's tail position (below).
3. Tail position: for 3 bright stars, the oldest point of the arc sits where the same star was L hours earlier: from the core, star alt/az at t and at t - L, projected to the screen; within 3 px at 1440 wide.

**Full circle closes without a gap or overlap.** (a) Geometry: at the end value `uTrail` is 2 pi to within 1e-6, so the oldest point of every star coincides with its head (start and end of the polyline at the same position, within 0.1 px). (b) Pixels: with the tail boosted, the ring of each bright star has no gap and no doubled arc: unwrapped runs are one continuous run of about 360 degrees (a run of at least 358 and no second overlapping run on the same ring). Record the ring facet error: the trail is 56 straight segments, so a full circle is a 56-gon with up to 0.8 px sagitta at 500 px radius and 1.6 px at 1000 px (the largest rings at 1440 wide); I note whether that is visible and whether Rohan raises the segment count with length. (c) Visual: because the trail fades to invisible at the oldest end, a full circle at the default brightness will not LOOK closed (a bright head against an invisible tail, like a comet or spiral), even though the geometry is closed. Kyle's request is for a full circle; I will report with screenshots whether the fade makes it read as an open arc, and recommend that the fade flattens as length grows, or is user-controlled. That is a design decision for Arjun and Aditya.

**Behaviour.**
- Applies in both models and both views, shared by the play and speed controls; works while playing (the trail grows up to the length and then keeps that length: measure `uTrail` every frame for 10 seconds at a length of 1 h: it rises, then stays constant at exactly the length, with no jitter, overshoot or creep) and while paused.
- Changing the slider while playing, while paused, mid-trail, at the cap, and at the end: no jump back to zero, no stuck state. "Clear trails" still empties them. "Show full exposure" (if kept) works and agrees with the new slider. Changing the speed does not change the arc length; changing the length does not change the speed.
- Saved in settings and restored after reload; a corrupt saved value falls back to the default with no error. Shared by both models and both views.
- The Flat model with a changed dome height and the Globe both draw the same angular length (the arc is about the sky's rotation).
- Perf: at the full circle with the maximum stars, frame time against the 5 minute exposure in the same browser (ratio, with the blank-canvas control).
- No console errors, no change to the starfield backdrop rule (item 11) and the labels still follow their stars.

**Questions for Arjun (so there is one answer to test against):**
1. When the slider is moved to a longer length while PAUSED, does the trail extend at once (a window of the last L hours, ending now), or only grow when the sky next plays? Today the trail is "since the shutter opened", so at the first play it starts from nothing; with a sliding window you can also show a ready-made trail of length L at any time. I recommend the ready-made window when paused, because otherwise the slider appears to do nothing.
2. What should happen to the fade at long lengths (see the closed-circle point above)?
3. Which rounding for hours and minutes in the readout (nearest minute under 4 h, nearest 5 min above)? I only need one rule.

## 15. Round 3, item 1: "Sun" look preset (sunrise/sunset demo)

Not built yet; to be tested after round 2 ships (Arjun's order). Reuses the camera lock that the Moon demo will use later, so I test it as a general "lock on a body" mechanism.

- **Where:** a Sun chip beside N, E, S, W, Up in Observer view only, hidden or disabled in Outside, in both models, in the sunrise demo only (and later the Moon demo gets its own).
- **Lock:** clicking Sun points the camera at the Sun and keeps it there while the time slider or the day playback moves. Oracle: the Sun's alt and az from the core (cross-checked with my PyEphem and NOAA oracle, flat model from `flatSunPosition`). At 40 times through a day, the on-screen Sun position is within 2 px of the view centre (allowing for the panel shift), and the camera azimuth and altitude equal the Sun's within 0.1 degree. Across sunrise, noon, sunset and the polar cases (North Pole in December, Alert in June, Hervey Bay) the lock keeps tracking; no jump at the 0 and 360 azimuth wrap (continuity, as in the Moon section D4), and none when the Sun passes the zenith (Hervey Bay near the solstice, Quito at an equinox): report what happens at azimuth flips near the zenith.
- **Below the horizon:** the lock still tracks; the ground fades or ghosts so the Sun can be seen; the label "below horizon" appears exactly when altitude is below the horizon definition used elsewhere (-0.833 degree for rise and set), and not before. The "Sun" label switch still applies.
- **Release and re-lock:** dragging, wheel (FOV zoom must NOT release the lock, but I will check what it does), touch drag and arrow keys release it; the chip shows unlocked; clicking Sun again re-locks and eases in. A different look preset (N, E, S, W, Up) replaces the lock. Switching Outside, the model, the demo or the place keeps the app consistent (no lock on a view that no longer has it; saved settings do not re-lock on reload unless Arjun says so).
- **Both models:** flat model tracks the computed local sun, so the lock follows the spotlight sun's direction (`flatSunPosition`), including when the sun parameters (height, diameter, light radius) are changed during the lock.
- **Interactions:** with the FOV slider (item 14) at 10 and 104 degrees, with the pixel readouts, with Reset view (releases the lock or keeps it: state which), with reduced motion (the ease-in becomes instant), with item 16's sky motion, and with the mute and quick places.
- **Accessibility:** the chip is a button with `aria-pressed` for locked state and a text alternative; the state change is announced; keyboard reachable.
- **No console errors, no leak after 20 lock and release cycles.**

## 16. Demo 4, "Flight paths" (Kyle, via Arjun, 2026-12-17)

Status: DRAFT from Arjun's brief, written before Vikram's note and Karan's data. NOT RUN. Build order is round 2, then Moon, then Flights, so none of this blocks the current release. I will tighten it when the core API and the routes file land.

### 16.1 Independent oracle (written now, `scripts/flights-oracle/oracle.py`, stdlib only)
- Airports come from OurAirports (public domain, `airports.csv` fetched by me), not from Karan's subset. Great-circle distance is computed two ways: haversine on a sphere (R 6371.0088 km) and Vincenty on WGS-84.
- Flat model: azimuthal equidistant about the north pole, disc radius = k x R x colatitude, matching circle at colatitude c0 with k = sin(c0) / c0. Checked by hand: ring circumference on the disc 2 pi k R c0 = 2 pi R sin(c0), the globe's circle at that latitude. Equator gives k = 0.6366 (disc radius 2R = 12,742 km), north pole gives k = 1 (the standard map, true meridian distances), 45 N gives 0.9003, 30 S gives 0.4135. k falls monotonically to 0 at the south pole, so the slider needs a cap.
- First oracle values (km, not an app result and not a verdict): SYD-SCL globe 11,340 (Vincenty 11,362), flat at equator 16,347, at 45 N 23,119, at pole 25,678, at 30 S 10,618. SYD-JNB 11,024 and 14,933 at equator. PER-JNB 8,310 and 11,682. MEL-SCL 11,296 and 16,920. JNB-GRU 7,439 and 9,862. LHR-JFK 5,540 and 3,765. LAX-NRT 8,753 and 6,034. SYD-LAX 12,061 and 9,656. SIN-LHR 10,883 and 7,441. So with the default matching circle the flat distance is longer than the globe's for southern routes and shorter for northern ones. That is what the geometry gives; the app must show it as numbers, and I report it that way.
- Tolerances: app vs my haversine within 0.1 km at the same radius (it is closed-form), vs Vincenty within 0.5 percent, vs a published figure (GCMap or the airline's own distance page, which I open myself, not Karan's copy) within 1 percent. Flat distances vs my AE formula within 0.5 km at 10 matching latitudes.

### 16.2 Core maths
- F1: haversine/Vincenty distance on the 9 routes above and 30 random airport pairs; symmetric (A to B equals B to A); zero for the same airport; never NaN.
- F2: the matching-circle identity: for 40 matching latitudes from the cap inward to the north pole (both signs of latitude), the red ring's circumference on the disc equals the globe's circle at that latitude within 0.01 percent. Measured from the rendered geometry, not only from the formula (ring vertex radii in the scene).
- F3: k at the three anchors (equator 2/pi, pole 1, 45 N 0.9003); the default on load is the equator, and Reset returns to it.
- F4: the cap. Near the south rim k tends to 0 and the disc collapses; the slider must stop before that, the cap must be explained in the panel in one line, and the full range from cap to pole is dragged with the mouse, arrow keys and touch with no NaN, no zero-size disc, no ring leaving the disc.
- F5: straight line on the disc is the straight chord between the two projected airports (length checked against my formula); the great-circle route mapped to the disc is the sampled geodesic projected with the same k. The two are drawn in two distinct styles, both visible, with a legend. The mapped route starts and ends exactly on the airports (within 1 km) and is continuous.
- F6: degenerate cases: same airport (message, no path); near-antipodal pair (great circle not unique: message or defined choice, no crash); routes crossing the antimeridian (LAX-NRT, SYD-LAX): the path is continuous on the globe, and on the disc has no jump or line across the disc; routes over or near the north pole (e.g. LHR to a Pacific city) and near the south pole: no flip, no spike through the centre; north and south hemisphere crossings (SYD-LAX, SIN-LHR); points at lat 90 and -90; longitude +180 and -180 are the same place.
- F7: path sampling: at least one sample per 50 km or the stated density; consecutive samples never more than a stated distance apart; path length summed from the samples matches the closed-form distance within 0.3 percent.

### 16.3 Per-route card (side by side, Globe model predicts / Flat model predicts / What cameras record)
- C1: every number on the card equals my oracle at the current cruise speed and matching latitude: globe distance, globe time, flat distance, flat time, scheduled time, and "Speed needed to match the real time" for each model (= distance / scheduled time, from the same distance as shown above). Checked at 5 routes x 3 cruise speeds x 3 matching latitudes.
- C2: which "real time" is used (block time or airborne time) is stated on the card; where the routes file has both, the one used is labelled. A route with no cited time is not offered. Time formats: under 1 h, over 24 h, rounding (59.6 min must not read 60 min).
- C3: the cruise slider (default about 900 km/h, range per Karan with the cited typical figure): changing it updates both times at once, never touches the distances or the "speed needed" numbers, and the readout has units. Keyboard and touch work. Speed 0 or an extreme value cannot produce divide-by-zero or Infinity.
- C4: the matching-circle slider: shows the matching latitude and the resulting disc radius in km (the equator value 12,742 km and the north-pole value 20,015 km for R 6371 are my checks), updates the flat numbers live, and does not change the globe's numbers.
- C5: both models get the same card layout and weight. Labels exactly "Globe model predicts / Flat model predicts / What cameras record". No "impossible", "debunked", "proof", "fake" or similar anywhere. Tone sweep over every new string in the bundle. The numbers carry the contrast on their own; any sentence that explains the difference is neutral ("the disc is scaled so that ...").
- C6: the scheduled time is cited with source URL and date checked on the card or its info popover, and the link opens.

### 16.4 Pickers and data
- P1: route picker has Southern and Northern groups plus "any two airports"; each curated route flies to a path and card. Any-two-airports search finds by name, IATA and city, debounced, accessible (labelled, keyboard operable), handles no result, accents, duplicate city names (Sydney AU vs Sydney CA), and two of the same airport.
- P2: **airport data check (release blocker).** For every airport in the subset: IATA code is 3 letters and unique, lat in -90..90, lon in -180..180, not closed, scheduled service flag, type large or medium. I compare 30 airports (all that appear in the curated routes, plus 10 random) against Wikipedia/Wikidata coordinates and the airport's own page; a mismatch over 3 km is a bug. Sign errors (a southern airport with a positive latitude) are the classic failure and I scan all of them with a hemisphere check on the country code.
- P3: **curated routes check (release blocker).** For every row: flight number, airline, airports, block time and (if given) airborne time, source URL, retrieval date all present. I open every source URL and compare the figure with the page. A figure with no working source, or from memory, or a retrieval date missing, is a blocker for that row (remove the row, not the release). Plausibility test: the scheduled time must exceed the globe distance / 1,000 km/h and be under distance / 400 km/h, which catches unit and minute/hour typos. Flight numbers may change over time; the card must say "as scheduled on <date>".
- P4: data size: the airport subset and routes file stay small (state a ceiling with Karan, I suggest 150 KB gzipped); loaded only when this demo opens; credits list OurAirports and every route source.
- P5: no live lookup in v1: no network request leaves for any flight-data API (network log on a full session), no API key or provider name in the bundle (string search for the three named providers and for "api_key", "token"), and no flight-number field that pretends to look anything up. If a flight-number box exists it says it is coming later.

### 16.5 Drawing and playback
- D1: globe: great-circle path as an arc above the surface, never inside the Earth, endpoints on the airports, red ring at the matching latitude drawn on the globe and the disc together. The ring is visible against both the land and sea textures and in both map styles (line art and satellite).
- D2: disc: straight line and mapped great circle (two styles) plus the ring; other demos' discs and the star trails and sunrise demos are unchanged after leaving Flights (per-demo scale restored; this is a regression check on the disc radius, mesh vertices and the pin position in the other two demos, before and after).
- D3: plane marker: flies on both models at the same cruise speed with a shared clock. The flat plane arrives at (flat distance / speed), the globe plane at (globe distance / speed); both arrival times equal the card within 1 s. The plane's heading follows the path, with no spin at the poles or the antimeridian. Play, pause, restart, scrub (if built) and speed change keep the two planes consistent; changing route mid-flight resets both cleanly. Pause on tab hide and resume.
- D4: Observer vs Outside views: the demo works in Outside; if Observer is offered, say what it shows. Globe/Flat toggle mid-flight does not break the clock. Reset view (R) works here. Camera framing fits the whole path, including the southern routes at the large equator-matched disc and the shrunk disc near the cap.
- D5: labels: airports named (IATA) at both ends, labels follow the Labels switch, no overlap at 1280 x 720, 375 x 812 and 768 x 1024; the panel and mute bead do not cover the route or the card.
- D6: calm (reduced motion): no auto-play of the plane; the user starts it.
- D7: performance and cleanup: 20 menu round trips with a route running leave heap, geometries, textures and programs flat; dragging the matching slider continuously for 10 s does not allocate per frame (geometry is updated, not rebuilt); frame rate stays NOT TESTED in my headless browser and needs real Chrome with a GPU.

### 16.6 Questions for Arjun, Vikram and Karan, so each check has one answer
1. Which radius does the core use for the globe: the sphere (6371.0088 km mean radius, or 6371 km) or WGS-84? The difference is 0.2 percent (SYD-SCL 11,340 vs 11,362 km). I will test against the one chosen and say which on the card.
2. Where does the matching slider stop on the southern side, and in what steps? (k tends to 0 at the south pole; I suggest a cap around 60 S, k about 0.19, but it is your call.)
3. Is k applied to the whole disc (the map, the ring, every marker) or only to the distance maths? Vikram recommends one; if it is the whole disc I also test that the continents and the pin move with it and that a user cannot mistake it for the other demos' disc (a visible "scaled to match at <lat>" note).
4. Which time is the real-flight figure on the card: block time (gate to gate), airborne time, or both side by side? Which one feeds "speed needed"?
5. Cruise slider range and default, and the citation for the typical figure.
6. Antipodal and same-airport pairs: message and no path, or something else?
7. In the "any two airports" case there is no scheduled time. Do the "what cameras record" and "speed needed" rows show "no cited time for this pair", or are they hidden? (I will test either, and check that nothing is made up.)

## 17. Menu change: fixed page, scrolling card list, "Coming soon" cards (Kyle, via Arjun, 2026-12-17)

Status: DRAFT, NOT RUN. It replaces the menu check from PX-13 (there the whole menu scrolled; here only the list does). Run at 1440 x 900, 768 x 1024, 375 x 812 and also 667 x 375 (landscape phone), 320 x 568 and 1440 x 500 (short desktop window, to force an overflow). Real wheel, touch and keyboard events, not state setters.

### 17.1 The page does not scroll
- M1: `document.scrollingElement.scrollHeight <= clientHeight` at every size above, on the menu only; no horizontal overflow; the wheel over the heading, intro, studio credits or footer moves nothing; keyboard (Space, PageDown, End) with focus on the body moves nothing on the page.
- M2: with the list scrolled to the bottom, the bounding boxes of heading, intro, credits and footer are identical (0 px change) to those at scrollTop 0.

### 17.2 The list scrolls inside its own area
- M3: one element holds the cards, with computed `overflow-y: auto` (not `visible` or `hidden`). When the cards do not fit (1440 x 500, 375 x 812, 667 x 375, 320 x 568) it scrolls by mouse wheel, touch swipe, scrollbar drag and keyboard: Tab to a card scrolls it fully into view (not hidden under a fade or the mute bead), arrow keys and PageDown work with the list focused (it has a focus stop and an accessible name, or the cards are the stops). The last card is fully reachable and clickable.
- M4: edge fades: no top fade at scrollTop 0, no bottom fade at the end, both present in between, none when everything fits. Fades take no pointer events (a click through the fade hits the card) and the text under them stays readable at rest. Reduced motion: the fades are static.
- M5: **minimum list height (the likely failure).** With heading, intro, credits and footer fixed, a short screen can leave the list almost no height. Pass: at 667 x 375 and 320 x 568 at least one full card is visible without scrolling the page and the list is still usable; fail if the list is under about 80 px or if the fixed blocks push it off screen. Also at browser zoom 200 percent and large text. If it fails, the fixed blocks need to compress or hide on short viewports (Aditya).
- M6: PX-13 stays fixed: the list area ends above the mute bead at 375 x 812 and 320 x 568 (scroll area bottom less than bead top); the bead and the first-visit tooltip overlap no card text; at 1440 and 768 no overlap.
- M7: round trip: open a demo and come back; the list works again, scroll position is reset or kept (state which; I test the one Aditya specifies), no console error, and 20 round trips leave heap and listeners flat.

### 17.3 "Coming soon" cards
- S1: the registry has `status: 'live' | 'soon'` (typed, required); a unit test fails if a demo lacks it or uses another value. Live demos (Star trails, Sunrise and sunset, and the Moon once it ships) behave as before: click and Enter open them, hash changes, no regression.
- S2: soon cards ("The Moon's face" while soon, "Flight paths"): visibly different (greyed or a quiet badge reading "Coming soon"), one-line description, `aria-disabled="true"` (not just a CSS class), not a link and no `href` or route, cursor not "pointer", no hover or press lift, and the accessible name says "Coming soon". Click, double click, Enter, Space, a touch tap and a click on the badge change nothing: the hash stays `#/menu` or whatever it was, no demo module is fetched (network log), no error. They are in the tab order or skipped (state which); either way Tab never gets stuck.
- S3: **direct route:** typing `#/demo/moon-face` or `#/demo/flights` while the status is soon. Which of these should happen (open anyway, redirect to menu, show a message) needs Arjun's answer; I test the one chosen and check there is no crash. If the route still opens, "not clickable" is cosmetic only, and I will say so.
- S4: when Moon flips to live: the card becomes a normal live card with no leftover badge or `aria-disabled`, order stays Star trails, Sunrise, Moon, Flights; Flights stays soon until it ships.
- S5: colour and legibility: the greyed text and badge keep at least 3:1 against the glass at the worst backdrop (disabled controls are exempt from 4.5:1, but the badge text is not decoration: measure it), and the soon cards are not mistaken for live ones in forced-colors or high-contrast mode.
- S6: tone: the new strings are neutral and promise no date ("Coming soon" only). Tone sweep as in section 7.

### 17.4 Neighbours I re-check after this change
Title screen, Settings and credits screen (it has its own scrolling), the mute bead and tooltip on every screen, quick-pick locations, and the PX-13 menu checks at the five phone sizes. Segmented-pill and Back/Home navigation are untouched.

### 17.5 Questions for Arjun and Aditya
1. Direct URLs of soon demos (S3): open, redirect, or message?
2. Are soon cards focusable? (Disabled with `aria-disabled` normally stays focusable so screen readers find it; I test whichever you pick.)
3. Scroll position when returning from a demo: kept or reset?
4. What happens to the fixed blocks on short screens (M5)? A one-line rule for when the intro collapses removes the guesswork.

## 18. Moon demo tuning (Kyle, round 3, via Arjun, 2026-12-17)

Status: DRAFT, NOT RUN. Adds to section 14. Oracle values below are my own arithmetic, not app output.

### 18.1 Oracle values
- Globe Moon: 2 atan(1737 / 384,400) = 0.5178 deg at the mean distance (0.558 deg at perigee 356,500 km, 0.489 deg at apogee 406,700 km); 384,400 km is 30.17 Earth diameters (Earth 12,742 km); the Moon's diameter is 0.2726 of the Earth's. The "observed about 0.52 deg" readout matches. For a given date I take distance from JPL Horizons (delta), as in the Moon pass, not from memory.
- Flat Moon at the stated defaults (51 km across, 5,000 km high), observer directly below: 0.5844 deg. Moving away along the disc (slant distance = hypot(ground distance, height); ground distance from my azimuthal-equidistant formula, section 16.1): 1,000 km 0.573 deg, 2,500 km 0.523 deg, 5,000 km 0.413 deg (elevation 45 deg), 10,000 km 0.261 deg, 20,000 km 0.142 deg. So the flat Moon's angular size changes about fourfold across the disc; the app must show it as numbers. A sphere always projects to a disc, and the visible cap is just under a hemisphere (89.7 deg), so "what the observer sees of the sphere" shows up as WHICH part of the surface faces them, not a different outline.
- The numbers above change with the sliders; the 51 km and 5,000 km defaults are the ones Arjun quoted, and Karan's cited figures win if they differ.

### 18.2 Globe: "Show true scale"
- T1: default view is the pulled-in scale and carries a visible label "Not to scale" (exact text from Aditya) in both Observer and Outside, and the label is present before and after the animation.
- T2: pressing the button runs one continuous animation: camera eases out, the Moon moves to 384,400 km and its size to 3,474 km, holds about 2 s with the readout "True scale · Moon 384,400 km away", then eases back. Total time is 6 to 8 s (I time it from the click to the last frame with motion, 5 runs, report min and max); the hold is 1.5 to 2.5 s. Distances in the readout and in the scene agree: at the hold, Moon centre distance from Earth centre / Earth diameter = 30.17 within 1 percent, Moon radius / Earth radius = 0.2726 within 1 percent, measured from the scene objects.
- T3: **returns to the exact same pose.** Before: record camera position, quaternion, FOV, orbit target and distance, Moon position and scale, Earth opacity, the view mode, the labels and the panel state. After the animation: all equal within 1e-6 relative (camera, Moon) and exactly equal for modes, labels and settings. Repeat from 3 different starting poses (default, upside down by orbit, close in), at both Globe views, and after a place change.
- T4: **cut short.** A click anywhere on the canvas, and Esc, end it at once. Where it ends needs Arjun's answer (I assume: it eases or snaps straight back to the previous pose, never leaving the Moon at true scale or the camera far out). Pass: after the cut the same pose-equality as T3 holds within the stated time, and nothing is left running (no stuck animation or timer; a second press works). Esc must not also close a panel or leave the demo, and typing Esc in the place search does not trigger it.
- T5: reduced motion: cross-fade instead of motion (measure that the camera does not travel through intermediate positions), the hold readout still shows, and the pose returns exactly.
- T6: interactions during the animation: dragging, wheel, Globe/Flat switch, the drift button, and leaving the demo mid-animation neither crash nor leave the scene scaled. Pressing the button twice quickly does not restart or stack. The Moon is never hidden by the Earth during the ease (use the Earth fade from 14.4 D6), and the whole Earth and Moon fit in frame at the far point at 1440 x 900 and 375 x 812.
- T7: neutral tone: wording "True scale" and "Not to scale" only; no "finally", "shows how big", "proves". Tone sweep over the new strings.

### 18.3 Flat model: the Moon at the model's stated scale
- F1: defaults equal the stated parameters exactly: Moon diameter slider default = 51 km, height default = 5,000 km (or Karan's cited figures; I compare with the source page the card cites), and what is drawn is true to scale: the scene Moon's diameter and height in scene units, divided by the disc scale, equal the readouts within 0.5 percent. Magnify is off by default and shows its factor (x1) when off.
- F2: sliders (Moon diameter, Moon height): the range is stated, each is keyboard and touch operable, Reset returns the defaults. Changing either updates the 3D mesh, the readout, the angular size and the inset (see 18.4) in the same frame; verified at 5 values each, including both extremes, with no NaN, no Moon inside the disc, and no Moon hidden by the disc or clipped by the near or far plane.
- F3: "Magnify xN": off by default, clearly labelled; turning it on changes only the drawn size. The angular size readout and the "observed about 0.52 deg" comparison must say which they show (computed from the true diameter, or the magnified one). I need Vikram's rule; I check that the readout and the inset never silently disagree and that Reset or toggling it off restores the true-scale drawing.
- F4: **"Show true scale" on the flat model.** Whatever Rohan chooses (hidden, disabled with a note, or an ease-out to the whole disc with the Moon at height), it is tested like 18.2 T3 to T6 if it animates, or checked absent or inert if hidden, with no dead button that does nothing.
- F5: the flat Moon is NOT hard-coded: changing height or diameter changes the computed orientation and size by geometry, as in 14.3, and a search of the source finds no constant angle or size for the flat Moon.
- F6: both models keep equal visual weight and the same panel structure; assumptions are listed in Model parameters with their source, and the sources open and say what the card claims (I open each).

### 18.4 Observer inset follows from the geometry
- I1: **angular size matches the core within 1 percent.** At 12 place-time samples per model (globe: Horizons delta at 8 times; flat: 6 observers from directly below to 20,000 km out and 3 parameter sets), the inset's readout "Angular size X deg" equals both the core's value and my oracle (2 atan(r / d) with my slant distance) within 1 percent, and the Moon's rendered diameter in the inset in pixels / the inset's field of view in degrees x pixels gives the same angle within 1 percent (measured from pixels, not only from the label). "Observed about 0.52 deg" is shown next to it and matches the cited observation.
- I2: **auto-zoom.** The Moon fills the inset "sensibly": its diameter is a stated fraction of the inset (I ask Aditya for the number, for example 40 to 60 percent) at every observer position and every slider value, never clipped and never a dot; the zoom factor is shown and equals inset field of view / the stated field of view for that zoom within 1 percent. Moving the observer or a slider changes the zoom smoothly (no flicker or jump at the frame boundary).
- I3: **geometry, not the globe's picture.** In the flat model the inset is rendered from the observer's position to the Moon's sphere, not the globe's face view with a rotation. Checks: (a) the sub-observer point on the Moon (the surface point facing the observer) is computed by me from the stated geometry (face direction down toward the disc by default) and compared with the surface point at the centre of the inset, using named features or fiducial marks on the texture and Rohan's debug hook, within 2 deg at 6 observers; at 14 deg elevation (20,000 km out) the face is seen about 76 deg off its axis, so the centre point differs strongly from the overhead case; (b) changing the face-direction option changes the picture; (c) the rotation shown is the computed one, within 2 deg of my hand trigonometry (14.3). A flat inset that looks the same as the globe inset at every place fails.
- I4: both models share the same inset layout and the horizon, "your up" arrow and rotation checks from 14.4 D7 still pass; readable at 1280 x 720, no overflow at 375 x 812, accessible text alternative that includes the angular size.
- I5: sliders change both the 3D view and the inset in the same frame (F2 plus I1 at each value), and Magnify behaves per F3. Switching Globe/Flat, view, or place keeps the inset consistent with the model shown.

### 18.5 Questions for Arjun, Vikram and Rohan
1. Cut short (T4): does a click or Esc return to the previous pose (animated or instant) or stop where it is? I assume it returns.
2. Magnify (F3): should the angular size readout use the true or the magnified diameter, and where is that said on screen?
3. The inset's fraction of Moon diameter to inset size (I2), and the stated field of view per zoom level.
4. A debug hook or named fiducial marks so I can read the sub-observer point from the inset (I3a) without guessing at pixels.
5. The "Not to scale" wording and whether the readout during the hold also names the Earth to Moon ratio ("about 30 Earth diameters").

## 19. Global settings on the title screen (Kyle, round 3, via Arjun, 2026-12-17)

Status: DRAFT, NOT RUN. Baseline read from `src/app/settings.ts` and `src/app/shell.ts` on main b54a0bb: one stored object under `parallax:settings:v1` with music, sfx, muted, lensFovDeg, motion (auto | reduced | full), quality (low | balanced | high), mapStyle (lines | satellite) and labels (8 booleans: moon, cities, place, terminator, sun, polaris, sigma, cross). There is no `units` field and no master labels switch yet. Units are not centralised: 35 non-test lines in `src/app/shared.ts`, `src/demos/moon-face`, `src/demos/sunrise-sunset`, `src/engine/flight.ts` and `src/core/*` hard-code " km" and format with `toLocaleString("en-AU")`. That is where a units switch will miss something.

### 19.1 Per setting: Settings to demo to Settings, reload, reset
Run each row at 1440 x 900 and 375 x 812. For every one of the 7 settings: (a) change it in Settings and open each live demo, which must reflect it on the first frame; (b) change it inside the demo's own panel and return to Settings, which must show the new value without a reload; (c) reload: value kept; (d) Reset all: default restored in Settings, in the demo, and in storage.
- Map style (Line art | Satellite): globe and disc both change; satellite loads lazily (no `blue-marble.jpg` request until chosen); the saved `mapStyle` matches.
- Labels On | Off (master): switching Off hides star, Sun, Moon and pole labels in every demo; per-demo chips still work afterwards and are seeded from the master. Define with Arjun what Off then a chip On means (see 19.4); I test that rule exactly, including the 8 stored booleans staying consistent with what is drawn. Load an old saved object (8 booleans, no master) and check it does not lose the user's chip choices.
- Units (Kilometres | Miles): see 19.2.
- Default lens: slider with the same marks (10, 24, 40 default "Human eye 50 mm", 69, 104, 180 degrees); the readout "62 degrees horizontal, like a 28 mm lens" format; the value is the same `lensFovDeg` the demos use; fisheye label above 110 degrees; the `?fov=` link still overrides for one visit only and does not write storage.
- Sound: music and SFX sliders move the same values as in the demos; they do not change `muted`; the mute bead stays the only on/off control; the sliders work while muted without sound starting; a slider drag creates no AudioContext before the user unmutes.
- Motion: whichever options are shown (the current control is Follow my system | Calm | Full; Kyle wrote Full | Reduced), the `reduced-motion` class, the camera easing, the fades and the pill animation follow it, and it overrides the OS setting both ways (test with the OS preference emulated on and off).
- Graphics quality: whichever options are shown (current: Low | Balanced | High; Kyle wrote Auto | High | Low), the pixel ratio and star count change as in the existing quality check, and "Auto" picks the right tier on a slow and a fast run.
- Two-way sync is tested with the demo open and the Settings sheet reachable from it. If Settings can only be opened from the title screen, the sync is tested by leaving the demo and returning; either way no stale value, and no setting is overwritten by the other side (the shared-copy risk in `settings.ts`: change 3 settings alternately in the shell and in a demo, then reload and check all 3 survive).

### 19.2 Units
- U1: **oracle.** 1 mile = 1.609344 km exactly. Examples I check by hand: 5,000 km = 3,106.86 mi; 51 km = 31.69 mi; 384,400 km = 238,855 mi; 900 km/h = 559.2 mph; 40,075 km (equator) = 24,901 mi; disc radius 20,015 km = 12,437 mi. Each displayed value equals the km value divided by 1.609344, rounded the way the km value is (same significant figures), never converted twice and never "km number with the word miles".
- U2: **sweep.** With Miles selected, extract all visible text and every accessible name, tooltip, `aria-label`, slider `aria-valuetext`, label on canvas and share or credits text on every screen and demo (title, menu, settings, credits, Star trails, Sunrise and sunset, Moon, and Flights when built, both models, both views) and search for the tokens km, kilometre, km/h and kph. Allowed: none, except a cited source quote. Then Kilometres selected: no "mi" or "mph". I also grep the source for new hard-coded " km" strings after the change; each remaining one is explained or is a bug. Quantities that are NOT distances (degrees, Earth diameters, hours, hPa) do not convert.
- U3: **flat-model parameters.** Sun height, Sun diameter, light radius, Moon height and Moon diameter sliders (and the Magnify factor, which is unitless) show miles with sensible steps; the stored value stays in km internally (check storage and the state) so switching Kilometres to Miles to Kilometres 50 times leaves 5,000 km exactly 5,000 and 51 exactly 51 (no drift from rounding in the slider); typing or dragging a value in miles converts back correctly; slider min, max, default hint ("Default 3,107 mi") and Reset all use the same unit.
- U4: Flights (when built): distance, speed, cruise slider, "speed needed to match the real time" in mph; times unchanged; the cited scheduled time is unchanged; the disc radius and matching-circle readouts convert; the comparison card reads the same ratio in both units (ratio of flat to globe distance equals within 0.1 percent).
- U5: thousands separators and decimal marks stay consistent with the page's locale choice (today "en-AU"); 1,000 and 1 000 must not mix; no "NaN mi", no "-0".
- U6: units persist (new `units` key), an old saved object without it loads as Kilometres, and a corrupt value ("yards", null, 5, an array) falls back to Kilometres with no console error. Reset all returns Kilometres. Does the default depend on the browser locale (US, UK)? Arjun to say; I test the stated default.
- U7: the unit change is live: switching in Settings changes an open readout without reload, and does not restart a demo or a flight in progress.

### 19.3 Reset all settings
- R1: small and secondary (not styled like a primary action), reachable by keyboard, with a confirm (a dialog with focus trap, Esc cancels, Cancel and clicking outside leave everything unchanged, the confirm button names what it does). After confirming: every setting equals the defaults in the UI, in the demos and in storage (compare with `DEFAULT_SETTINGS`), with no leftover keys.
- R2: what Reset does NOT touch must be stated: place and time of a demo (that is not a setting), the first-visit tooltip flag (`parallax:sound-tip:v1`), and the mute state. Arjun to say whether `muted` is reset: the default is muted, so a reset while listening silences the music; if reset leaves the sound on, that is the stated rule, but whichever it is I test that no sound burst or click occurs and that the bead matches the real state afterwards.
- R3: cancel path and double-click safety: pressing Reset twice quickly, or confirming while a demo animation runs, causes no crash and no half-reset state.
- R4: no console errors; all text is neutral and short.

### 19.4 Layout, accessibility, regression
- L1: the sheet is grouped as Aditya specifies (View, Sound, Accessibility and performance), short and top-level, with no per-demo detail. It fits 375 x 812 and 667 x 375 with its own scroll area (same rule as the menu: the page does not scroll, the sheet does; the mute bead does not cover the last row), 320 x 568 and 200 percent zoom included.
- L2: every control has a label, a visible focus ring, an accessible name and is operable by keyboard and touch; radios and segmented controls announce their state; the pill sits exactly under the active option after collapse, resize and font load (same pill check as item 15).
- L3: the existing settings behave as before: the soundtrack download button, credits, privacy and terms links, the sound tooltip and the PX-13 menu behaviour all still work.
- L4: corrupt or old stored values for each key fall back field by field (as `parseSettings` does today), with no console errors, and a poisoned `labels` object does not break the page.
- L5: performance: changing any setting repeatedly (30 toggles of map style and units) leaves heap, textures and listeners flat; the satellite texture is requested once.
- L6: tone sweep over the new strings.

### 19.5 Questions for Arjun, Aditya and Karan
1. Labels master Off then a per-demo chip On: does that chip show its label (master only seeds), or stay hidden? And does master On turn all 8 chips on, or restore the previous ones?
2. Motion: is "Follow my system" kept as the default (Kyle wrote only Full | Reduced)? Quality: is "Auto" the same as today's "Balanced", or a new automatic mode?
3. Does Reset all clear `muted` and the first-visit tooltip flag? I assume it leaves the tooltip flag and the sound alone; please confirm.
4. Is the default unit chosen from the browser locale, or always Kilometres? And is the locale for number formatting still en-AU for everyone?
5. Can the Settings sheet be opened from inside a demo? If not, the two-way sync test happens by leaving and returning.
6. Karan: the unit helper's API (one `formatDistance` and `formatSpeed` used everywhere?) and a unit test that a grep for hard-coded " km" in `src` finds none outside the helper.

## 20. "Methods & sources" page (Kyle, round 3, via Arjun, 2026-12-17)

Status: DRAFT, NOT RUN. This page is the app's fairness claim in writing, so I treat a wrong link, a wrong number or a one-sided paragraph as a release blocker, not polish.

### 20.1 What I checked before any build (pages opened 2026-12-17, by me)
- The flat defaults in code today are Sun and Moon height 5,000 km and diameter 52 km (`src/core/flat.ts` `DEFAULT_FLAT_PARAMS`, `src/core/moon.ts` `DEFAULT_MOON_PARAMS`).
- The Flat Earth Wiki "Sun" page (wiki.tfes.org/Sun) says: "a diameter of 32 miles and is located several thousand miles above the surface of the Earth". It gives no 3,000 miles figure. 32 miles = 51.50 km exactly, so 52 km is a rounding up of the cited figure, not the figure.
- The wiki "Distance to the Sun" page says: "Under a straight-line model, the Sun can be estimated to be about 3000 miles above the surface of the Earth" (4,828 km) and, "under the celestial model of Electromagnetic Acceleration where light curves", about 6000 miles (9,656 km). So the same source states two heights; 5,000 km is neither. Arjun's "3,000 miles" is the straight-line value on that second page, not the Sun page. Karan must cite the right page for each number, and the Methods page must list the range (3,000 and 6,000 miles) and say which one is the default and why. Secondary pages (Wikipedia, blogs) also give 3,000 mi / 4,800 km, Rowbotham's 1881 text is said to give different heights (about 700 miles); I have not opened a primary text yet and will not accept a figure without one.
- The Moon figure has not been checked by me yet (the wiki Moon page is next). The site is still `noindex` (header and meta tag), and Kyle's brief asks for a static HTML version "for search engines": that conflicts, so the decision is Arjun's (see 20.6).

### 20.2 Every link resolves (release blocker)
- K1: extract every `href` on `/methods` (and its static version) in the built output, plus Credits, the demo panel footers and the title link. For each external URL: request it twice (a day apart is ideal, at least two attempts a few minutes apart), follow redirects, require a final 200, record the final URL and the retrieval date; flag redirects to a different domain, paywalls, login walls, soft 404s (a 200 with "not found" in the body), and mismatched titles. A link to a PDF or a scanned book must open to the cited page (page number or anchor works). Failures are listed by id with the claim that depends on it.
- K2: every internal link and anchor (table of contents, each demo section, "Show the maths") exists, scrolls to the right place and has a focus target; the route works on first load, on reload, from a shared URL and with the browser Back button; the static version has the same links.
- K3: `mailto:info@seriousgoosemedia.com` is exactly that address (typo check), opens a mail client, and has an accessible name; no other personal email, name or private path appears (also the repo is public: the public-safe script stays green).
- K4: external links use `rel="noopener noreferrer"`, open as the rest of the app's links do, and give no third-party request until clicked (network log of a full page view shows only same-origin requests; no CDN fonts, scripts, images or KaTeX from outside).

### 20.3 Every claim matches its source (spot check becomes full check for numbers)
- Q1: for each cited figure on the page (size, height, distance, constants, formulas, dates), I open the source and confirm the figure and the wording. Every figure carries a link or a citation id and a retrieval date; a figure without one fails. Quotes: short, attributed, exact (I compare the quoted string with the source text), under a stated length (I count words; Kabir sets the limit), and the book or page number is given.
- Q2: unit conversions on the page are exact (1 mile = 1.609344 km; 32 mi = 51.50 km; 3,000 mi = 4,828 km; 6,000 mi = 9,656 km) and consistent with the Units setting (section 19): the page follows Kilometres or Miles, or states both, but never mixes without saying so.
- Q3: where flat-model sources disagree, the page lists the range and says which value is the default and why, and does the same for any other disagreement (Moon height, diameter, shape: disc or sphere). No source is dropped because it disagrees with the default.
- Q4: the globe sources are what the code actually uses: IAU and WGS84 constants, JPL Horizons (I use it as my own oracle, so I check the page's description against that call), Meeus chapter numbers match the formulas, NOAA calculator, Yale Bright Star Catalogue version and magnitude cut-off, Open-Meteo for geocoding if shown. A source listed but not used, or used but not listed, is a defect.
- Q5: "what cameras record" entries are real credited observations that exist in the app (the same photo list as Credits, with the same authors, licences and links); no new photo or number appears only on the Methods page.

### 20.4 Every number on the page equals the app's default (automated)
- N1: **generated from the same data.** Karan and Rohan build the page from each module's `methods` block and the core constants. My test is independent: a script loads the built page (rendered DOM, and the static HTML), pulls every number with its unit and label, and compares it with the running app's value read from the settings and core objects, with no copy of the numbers in my script that I typed from memory. Covered values: flat Sun height and diameter, flat Moon height and diameter and face rule, the Magnify factor default, parameter ranges (slider min and max in the panel), the matching latitude default and cruise speed default (Flights), the lens default and snap marks, the star trail range and the sidereal day, the radius and the Earth figures, the observed angular size (0.53 degrees), the quick-pick coordinates, quality tiers if mentioned. Any mismatch fails and names both values.
- N2: **mutation test.** Change one default in the core (for example flat Sun height 5,000 to 4,828) on a throwaway copy; the page must change with it with no edit to page text, and my comparison must stay green; change only the page text and it must go red. This proves the check is real (my earlier oracle mutation test never ran; I do this one).
- N3: if Karan changes the flat defaults to the cited figures (Arjun's note: 51.5 km and 4,828 km for the Sun, same for the Moon), then every place that mentions them is updated together: sliders, hints ("Default ..."), readouts, the Sunrise and Moon demos, the unit tests, the fixtures of published times (they depend on the flat Sun height: re-run the flat sunrise checks), the Flights disc maths if it uses them, and the Methods page. I re-run the full flat-model oracle (section 9 and 14.3) on the new numbers.
- N4: formulas under "Show the maths" are the ones the code implements: for each demo I evaluate the displayed formula with test inputs (my own implementation) and compare it with the app's output within 0.01 percent. A formula that is a different but equivalent form is fine; a formula that gives a different answer fails. Symbols are defined next to each formula.
- N5: limitations and simplifications are listed and true: no atmospheric refraction (check by comparing sunrise times against my oracle with and without refraction), spherical Earth radius used for the globe, the flat model has no stated rules for X (shown as an assumption), the Moon's position accuracy (arcminutes, from my Horizons comparison), and so on. I check each stated limit against what I measure.

### 20.5 Neutrality, structure and form
- T1: structure matches Arjun's: Our approach (the five statements), per demo (Star trails, Sunrise and sunset, Moon's face, and Flight paths once built; a demo that is "Coming soon" says so and has no claims yet), Sources, Found an error plus a "last reviewed" date (a real date, updated at release; I check it is not older than the release I test). Each demo section has: what the globe model states (cited), what the flat model states (cited), parameters with default and range, the maths in a sentence or two, what cameras record (cited), limitations.
- T2: **balance.** Per demo, the globe and flat sections have the same headings in the same order and similar length (word counts within 25 percent, I report them); equal font, weight and position; each side's claims are cited to that side's own sources. Our approach statements are present word for word as Kyle and Arjun listed (including "We don't tell you which model is right"); the page never says which is right.
- T3: tone sweep over every string: none of impossible, debunked, myth, conspiracy, pseudoscience, believers, deniers, obviously, absurd, proof, proves, fake, "so-called", "claims" used about one side only (the same verbs for both sides: "states", "describes", "records"). Lists: Kabir owns the tone check; mine is the mechanical sweep.
- T4: link text is descriptive ("Rowbotham, Zetetic Astronomy (1881), chapter, page") and not "here"; each source entry has author, title, year, publisher or site, URL, retrieval date.
- T5: static and rendered versions say the same thing (diff of the text content), the static one works with scripts disabled, has a title, description, canonical, language and headings in order, and "Show the maths" works without scripts (a details element). It uses no inline script (the CSP).
- T6: readability: contrast 4.5:1 at the worst backdrop, long-form line length and font size, table of contents with working keyboard navigation and a visible focus ring; at 375 x 812 no horizontal scroll (tables and formulas scroll inside their own box or wrap); at 200 percent zoom the content stays usable; print stylesheet optional. It is reachable from the title screen next to Settings with the same weight, from Credits and from each demo panel footer; the mute bead and tooltip overlap nothing on it. Back returns to where the user came from.
- T7: it is part of the public repo: the guard script `scripts/check-public-safe.sh` stays green, copyright: quotes short and attributed, any image of a map (1892 Gleason map) has its own source, date and licence checked on the file page (public domain status confirmed by me for each image), and bundle size increase is stated (the page and its data stay small, no large images unless exempt).

### 20.6 Questions for Arjun, Karan, Vikram and Kabir
1. noindex: a static HTML version "for search engines" contradicts the current noindex header and meta tag. Is the Methods page indexable while the rest stays noindex (needs a per-path header rule), or does the whole site stay noindex until Kyle clears it?
2. The 3,000 miles figure is on the wiki's Distance to the Sun page ("straight-line model"), the Sun page gives only "several thousand miles", and the same page also gives 6,000 miles. Which is the default, and does the page show the 3,000 to 6,000 range? Karan to cite both pages.
3. Diameter: 32 miles is 51.50 km. The code has 52. Align to 51.5 (Arjun's note), and say whether the sliders show the figure in miles when Units is Miles (so the page and slider read "32 mi" exactly).
4. Is the "last reviewed" date edited by hand or set at build time? I test that it is not stale at release either way.
5. Kabir: maximum quote length, and what is the rule for quoting a modern wiki (Creative Commons Attribution-ShareAlike 4.0: attribution and licence line needed on the page)?
6. Is Flights listed as "Coming soon" with no claims until it ships (my assumption), or with a draft section?
