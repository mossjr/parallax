# Demo 5, "Over the horizon": core, data and checks (Karan)

Core is pure TypeScript in `src/core`, imported as `import * as core from "../../core"`. No contract block yet (like Demo 4); Vikram decides whether to lift the names below into `src/contracts/core.ts`.

## What is there

| File | What |
| --- | --- |
| `horizon.ts` | The calculator. `horizonView(params)` returns both models' readouts. `sideProfile` / `flatSideProfile` return the diagram's geometry. Vanishing and "too small to see" distances. Refraction presets. Pixel helpers for the observer's view. |
| `horizon-objects.ts` | 10 objects, each height cited through a claim (`claimId`). |
| `horizon-sources.ts` | The sources and claims behind Demo 5 (refraction, formulas, eye limit, object heights, the 3,000 mm lens). Merged into `sources.ts`, so the Methods page and `check-sources.ts` pick them up. |
| `lens-tele.ts` | 400, 1,000 and 3,000 mm marks and a log slider for them. `lens.ts` (the contract) is untouched. |
| `fixtures/horizon-metabunk.json` | What Metabunk's calculator printed for 28 inputs (`scripts/make-horizon-reference.ts` regenerates it; needs the network). |

## The maths in one paragraph

Refraction is handled the way Bislin and Metabunk handle it: keep the ray straight and enlarge the Earth, R' = R / (1 - k). Horizon dip is atan2(sqrt(h(2R'+h)), R'); the horizon is R' times that angle along the water; hidden height at arc distance d is R' / cos(d/R' - dip) - R'. Elevation of any point at the eye is an exact `atan2` on the effective sphere. The flat model is a plane: nothing hidden, horizon at eye level, elevation `atan2(z - h, d)`. Everything is in metres in an eye-centred double-precision frame, with the cancelling subtractions rewritten (sin-squared forms), so millimetres survive at 200 km.

## Choices that need a look

1. **Distance means "along the water" (the arc).** Metabunk's calculator measures along the line of sight by default and also prints the arc version (its "Hidden2"). Both are tested: the printed "hidden" against `hiddenHeightFromSightDistanceM`, the arc one against `sightLineHeightM`. They differ by about 1 part in 10,000 at 100 km.
2. **Refraction does not apply to the flat model.** The flat model states no figure for it and the effective-radius trick needs a curved surface. The result is the same as before whatever k is (tested). The panel should say so.
3. **Waves** (design 6.6.1): wave height w raises the effective waterline by w / 2 in the globe model, which hides w / 2 more of a distant target and brings the horizon in. The flat model is unchanged (it never shows a hidden height other than 0). A simplification.
4. **Defaults follow the final design 6.6**: eye 2 m, distance 20 km, k = 1/7 (Standard, 7/6 Earth), radius 6,371.0088 km (IUGG). Presets: None 0, Surveyors' 0.13, Standard 0.143, Sea level 0.17 (Bislin), Strong 0.25 (= the radio standard atmosphere's 4/3 Earth, ITU-R P.310; an optical k over water can be far larger: Hirt et al. 2010 measured -4 to +16). Mirages and ducting are not modelled (`REFRACTION_NOT_MODELLED`).
5. **The eye's limit is 1 arcminute** (Webvision: the minimum angle of resolution for 6/6 vision). The better-than-average figure of 0.47 arcminute is not used.
6. **Towers on land** (CN Tower, Willis Tower) are measured from their base. Their base height above the lake is not in any cited figure, so it is not added; the card says so (`measuredFrom: "base"`).
7. **Skipped: the oil platform.** The pages found disagree (Hibernia: 50 m of topsides out of the water on one, 224 m total with 80 m under water on another; Statfjord A and Snorre B give decks 18 to 25 m up). Add one when a height has two agreeing sources.
8. **Person is 1.75 m** (68.9 in, CDC FastStats, US men 20 and over, 2021-2023), not 1.8.
9. **Cruise ship** is the Oasis class at 72 m (air draft, funnels extended). The Icon class has no height above the waterline we could trace.
10. **Telephoto marks** live in `lens-tele.ts`; the contract's `LENS_MIN_DEG: 10` and `LensMark` keys are unchanged. Vikram to decide whether to fold them in.

## The names design 6.6 / K5a uses

`EARTH_RADIUS_M`, `REFRACTION_PRESETS`, `EYE_RESOLUTION_ARCMIN`, `effectiveRadius`, `horizonDistance` (the sight line, sqrt(2R'h + h^2)), `horizonDip`, `hiddenHeight`, `visibleHeight`, `entirelyHiddenDistance`, `elevationAngles`, `angularHeight`, `angularWidth`, `resolutionFlags`, `eyeFrameBase` are all in `horizon.ts`, metres in and out, next to the kilometre-based `horizonView` set. `horizon-golden.test.ts` reproduces the whole golden table of 6.6.1 (R = 6,371,008.8 m) to the digits it prints. Ranges are in `ranges.ts` (`HORIZON_RANGES`).

## Checks

- `horizon.test.ts` (90 tests, plus 11 in `horizon-golden.test.ts`): 28 Metabunk cases (miles and km, k from 0 to 0.36), each against the printed horizon, dip, hidden height (both distance meanings), refracted versions, and the "Pure Angular Size" angles; Bislin's effective radii; hand-checked figures; invariants (the lowest visible point sits on the horizon line to 1e-9 degrees, hidden + visible = height, the vector construction of the elevation, 1 mm at 200 km); waves; vanishing distances; sail-away; the side profile.
- `horizon-data.test.ts`: object claims, presets, telephoto marks.
- Live: `npx vite-node scripts/check-sources.ts` finds every Demo 5 quote on its page (16 of 20 quotes are scriptable; the other 4 were read by hand: Hirt abstract (403), the Metabunk working text (inside its script), the Flanders PDF, the WEF page (403 to our checker's user-agent, readable otherwise)).

Retrieved 2026-12-17.


## Photographs by object (horizon-photos, 2026-12-18)

Eleven photographs now, each tied to one of the ten objects by `objectId` in `public/photos/photos.json` (the card lists the selected object's photographs first, the others below).

| Object | Photographs | Stated setup (file page only) |
|---|---|---|
| Willis Tower | 2 (Dune Acres, Beverly Shores; already there) | 25 and 35 miles |
| CN Tower | 3: Port Dalhousie (WikiPedant, CC BY-SA 4.0), Olcott (Ad Meskens, CC BY-SA 3.0), Niagara-on-the-Lake (APK; already there) | 51 km for Port Dalhousie; none for the others |
| Container ship | 1: North Sea, "half below the horizon" per the file page (Rhetos, CC0) | none |
| Sailboat | 2: Sarnia (Loozrboy, CC BY-SA 2.0), a lake shore (Joseph Gage, CC BY-SA 2.0) | none |
| Wind turbine | 2: Scroby Sands from a beach (Evelyn Simak, CC BY-SA 2.0), the Skegness farm under construction (Ian Paterson, CC BY-SA 2.0) | 2.5 km off the coast, hub 60 m and 40 m blades, for Scroby Sands; none for Skegness |
| Person, striped pole, NDBC weather buoy, lighthouse, cruise ship | none | none found; nothing substituted |

No eye height is stated on any file page, so none is recorded; the card says "eye height not stated: your setting" and uses the slider's.

What was searched (Wikimedia Commons file search, about 90 queries, and Wikipedia article image lists; read 2026-12-17/18): persons on distant shores, survey/ranging poles and the Bedford Level experiment, NDBC and other weather buoys, lighthouses seen from the sea (the Cape Hatteras files are all from land and close), cruise ships on the horizon, offshore wind farms with the bases hidden, ships "hull down". What Commons has instead, and was left out:

- Bedford Level: one 1904 photograph (Edgar Clifton, public domain, `Blount-photo-bedford-level.jpg`) of a canal view; its file page quotes an account of "the six miles view" but the picture shows no identifiable pole or screen, so it is not used.
- NDBC buoys: official NOAA product photographs, close up, none across water.
- Wind farms: none with the bases hidden; Scroby Sands (2.5 km) shows them whole.
- Lighthouses: close-ups from land or boat; none at a stated distance across water.
- Rhetos' `Horizontformel (Wangerooge).png` (CC0) gives three estimated camera heights (a few decimetres, about 1.7 m, about 10 m) at one beach but shows no target of ours.
