# Parallax: bugs (QA)

Severity: Blocker (do not deploy), High, Medium, Low, Info. Owner in brackets.

## Smoke test of 476607f (2026-12-17, Chrome 145 with GPU, port 5190, `?perf=off`)

| ID | Sev | Owner | Summary | Status |
|---|---|---|---|---|
| PX-1 | Blocker | Rohan | Mouse drag, wheel zoom and click-to-pick never reach the 3D view in either demo | OPEN |
| PX-2 | Medium | Rohan | Outside view settles too close: the whole model is not in frame after the fly-in | OPEN (re-check after PX-1) |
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
