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
3. **Waves** raise the hidden part beyond the horizon by the crest height and bring the horizon in (eye height measured from the crests). Not applied to the flat model. A simplification; the Methods page should say so.
4. **Default k is the standard 1/7 (7/6 R).** Presets: None 0, Surveyors' 0.13, Standard 0.143, Sea level 0.17, Strong 0.25. The Strong value is our own illustration and is labelled that way; measured values run from -4 to +16 (Hirt et al. 2010). Mirages and ducting are not modelled (`REFRACTION_NOT_MODELLED` has the sentence).
5. **The eye's limit is 1 arcminute** (Webvision: the minimum angle of resolution for 6/6 vision). The better-than-average figure of 0.47 arcminute is not used.
6. **Towers on land** (CN Tower, Willis Tower) are measured from their base. Their base height above the lake is not in any cited figure, so it is not added; the card says so (`measuredFrom: "base"`).
7. **Skipped: the oil platform.** The pages found disagree (Hibernia: 50 m of topsides out of the water on one, 224 m total with 80 m under water on another; Statfjord A and Snorre B give decks 18 to 25 m up). Add one when a height has two agreeing sources.
8. **Person is 1.75 m** (68.9 in, CDC FastStats, US men 20 and over, 2021-2023), not 1.8.
9. **Cruise ship** is the Oasis class at 72 m (air draft, funnels extended). The Icon class has no height above the waterline we could trace.
10. **Telephoto marks** live in `lens-tele.ts`; the contract's `LENS_MIN_DEG: 10` and `LensMark` keys are unchanged. Vikram to decide whether to fold them in.

## Checks

- `horizon.test.ts` (90 tests): 28 Metabunk cases (miles and km, k from 0 to 0.36), each against the printed horizon, dip, hidden height (both distance meanings), refracted versions, and the "Pure Angular Size" angles; Bislin's effective radii; hand-checked figures; invariants (the lowest visible point sits on the horizon line to 1e-9 degrees, hidden + visible = height, the vector construction of the elevation, 1 mm at 200 km); waves; vanishing distances; sail-away; the side profile.
- `horizon-data.test.ts`: object claims, presets, telephoto marks.
- Live: `npx vite-node scripts/check-sources.ts` finds every Demo 5 quote on its page (16 of 20 quotes are scriptable; the other 4 were read by hand: Hirt abstract (403), the Metabunk working text (inside its script), the Flanders PDF, the WEF page (403 to our checker's user-agent, readable otherwise)).

Retrieved 2026-12-17.
