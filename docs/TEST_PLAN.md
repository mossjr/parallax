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
