# Board

## Now
| ID | Task | Owner | Done when |
|---|---|---|---|
| V1 | ARCHITECTURE.md: app shell, demo-module contract, scene/camera system, model morph, coordinate maths for both models, fly-to, audio manager, perf budget | Vikram | Doc on main; team can build from it |
| R1 | Repo mossjr/parallax (private), CI (typecheck, test, build, gitleaks), Cloudflare Worker static assets on mossjr, Access with Kyle's two emails, deploy script | Rahul | Preview URL redirects anonymous users to the Access login |
| A1 | Visual direction: title screen, demo menu, right-hand liquid-glass panel (mirrored from the design doc), type, palette, icons, observer HUD | Aditya | `docs/design/` HTML mock-ups + tokens on the `design` branch |
| K1 | Sky core (pure TS, tested): star catalogue subset, sidereal time, RA/Dec → horizon, sun position, sunrise/sunset, flat-model sun path and angles, geocoding wrapper, photo credits manifest | Karan | Unit tests pass against known values (e.g. sunrise in Hervey Bay matches a published table ±2 min) |
| U1 | three.js app: title screen, menu, globe + flat disc, morph, fly-to, outside/observer views, star trails demo, sunrise/sunset demo, glass panel | Rohan | Both demos usable with a mouse locally |

## Next
| ID | Task | Owner |
|---|---|---|
| Q1 | Test plan + acceptance (both models, both demos, 375/768/1440, reduced motion, GPU perf) | Siddharth |
| S1 | Review: CSP, third-party requests (geocoding, photos), dependencies, no secrets | Kabir |
| L1 | Launch checklist (meta/OG, 404, favicon, privacy/terms drafts) | Rohan + Arjun |

## Done
| ID | Task | Owners | Status |
|---|---|---|---|
| D3 | Demo 3, The Moon's face: orientation by location, "Keep your eye on the Moon" drift (after round 2 ships) | Vikram (design note), Karan (core, texture, photos), Aditya (panel, inset), Rohan (module), Siddharth (QA) | Done |
| D4 | Demo 4, Flight paths: curated routes + any two airports, globe vs flat distance, matching-circle scale slider (default equator), cruise time vs scheduled time, required speed. Flight-number lookup = phase 2 (paid API, Kyle to choose) | Vikram (design + API shortlist), Karan (maths, airports, cited routes), Aditya (panel), Rohan (after D3), Siddharth (QA) | Done (Flights rounds 1 to 3, incl. cited cruise speeds and the traced 2x2) |
| D5 | Demo 5, Over the horizon: curvature + refraction calculator you can see. No location; split observer view globe vs flat plane at true scale, side profile, eye height, distance, object presets (cited sizes), refraction k, "Sail away" | Vikram, Karan, Aditya, Rohan (after D4), Siddharth | Done |
| D6 | Demo 6, The lunar eclipse (Arjun's pick for Kyle): real NASA-catalogued eclipses; Earth's shadow crossing the Moon from outside; many observers at once (everyone on the night side sees it at the same moment, at different Moon heights); shadow edge always round at any Moon altitude; selenelion (Sun and eclipsed Moon both above the horizon, refraction); flat model shows its own cited explanation as stated. After D4 + D5 ship | Vikram (design), Karan (eclipse catalogue + geometry), Aditya (panel), Rohan/Vikram (module), Siddharth (QA vs NASA times), Kabir | Done, live in 1ecc7c4 (Worker a1d3475e) |

Live 2026-12-18: 1ecc7c4 (Worker a1d3475e) = Demo 6 lunar eclipse + Flights round 3.
Follow-ups only: ECL-6; the traced-toggle persistence; the compare-sheet traced columns (the core is `src/core/flight-traced.ts`, the table columns are not wired).
Karan's open items: the Demo 5 photos-by-object branch (`parallax-horizon-photos`) and the Horizons check of the Cape selenelion (Siddharth) are not confirmed here; check the repo before relying on them.
