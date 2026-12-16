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
