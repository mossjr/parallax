# Parallax: visual direction (board A1)

Author: Aditya. Open `index.html` (serve the folder: `python3 -m http.server`). Build with `tokens.css` then `ui.css`, both plain CSS. Screenshots of every frame are in `img/`.

## Direction in one paragraph

Restrained, cinematic, matte. The interface is monochrome: warm ivory on deep ink, a serif wordmark, and a single liquid-glass panel on the right. Colour is only ever *data*: **steel** is the Globe model, **clay** is the Flat model, **amber** is the sun. Nothing else is coloured, so the two models read as equals (their luminances match: 0.44 and 0.40) and the eye goes to the sky. No neon cyan, no purple gradient, no glow orbs, no sci-fi display face, no emoji.

| Item | Choice |
|---|---|
| Palette | Ink 950 `#07090D` (space) · Ink 900 `#0C0F16` (panel) · Ivory 100 `#F3EEE2` (text, the one primary button) · Ivory 300 `#C4BFB2` (secondary text) · Steel `#8DB6DD` (Globe) · Clay `#E39A68` (Flat) · Sun `#F2C56E` |
| 60-30-10 | 60% ink canvas and space; 30% glass surfaces, hairlines and secondary text; 10% ivory actions plus the three meaning colours |
| Type | Instrument Serif (display, titles) + Geist (everything else, tabular numbers on every readout). Two families only, both SIL OFL, self-hosted in `fonts/` |
| Reference theme | Observatory plate / title card: a serif wordmark on a dark ground, one hairline-and-glass instrument panel. Cinematic like Halo's menu, but quiet |
| Icons | Lucide (ISC), 1.75 stroke, 20 px |
| Spacing | 8pt grid (4, 8, 16, 24, 32, 48, 64, 96, 128) |

## What changed from the liquid-glass spec, and why

1. **Fill is rgba(12,15,22,.78), not 8% white.** The spec's own §5 requires 4.5:1 over unpredictable content, and 8% white fails over a sunset sky or the lit side of the globe. Specular sheen, rim light, 24 px radius, white sliding pill and 320 ms spring all kept.
2. **340 px wide, not 260-280.** The panel carries sliders, readouts and a photo; 280 forced two-line labels everywhere.
3. **Mirrored to the right**, 16 px margin, collapse chevron points right. Collapsed rail is 72 px of 44 px beads.
4. **Active pill is ivory** (not pure white) so it matches the text colour and never glares on a projector or a dark room.

## Contrast (measured)

At the shipped fill of 0.78, over a plain white scene (the worst case, which no real scene produces): Ivory 100 8.4:1, Ivory 300 5.3:1, Sun 6.0:1, Steel 4.6:1, Clay 4.2:1. Over the brightest real backdrop (noon sky) Ivory 100 is 10.5:1 and Ivory 300 6.6:1; over space 16.7:1 and 10.5:1. Steel and clay only ever colour markers and dots, so they need 3:1, not 4.5:1. Ink on the ivory button 16.6. Title text over art 17.2 and 10.9. Ivory 500 is decorative only (3.3:1 worst case) and is never used for text that matters.

## Nine Unslop passes, done by hand

Hallmark, Astryx, 21st.dev, Hairline and Unslop are not connected to this team, so none was used (DECISIONS row 11). I followed their written rules instead:

1. Spacing: 8pt, generous panel padding, 96 px title margin. 2. Colour: ivory on ink plus three meaning colours. 3. Icons: one family, one stroke. 4. Copy: plain verbs, no hype, neutral labels ("What this model predicts", "What cameras record"). 5. Type: two families, serif for titles only, tabular numbers. 6. Layout: title is asymmetric, the demo menu is two full-height halves instead of a card grid, the panel is the only repeating structure. 7. Details: 1 px hairlines, 24 / 16 / 12 radii, one shadow recipe. 8. Visuals: real photos (two, credited), real map data; the 3D views are the hero, never a glossy blob. 9. Motion: 150-320 ms, transform and opacity only, reduced motion respected.

## Neutral tone: how the design enforces it

- Both models get the same layout, the same size, the same HUD and the same words; they differ only by a 9 px dot and the geometry.
- Every model-specific number is labelled as that model's ("this model", "what it predicts"). The photo card is titled "What cameras record" with the photographer and licence beside it.
- The flat model's numbers (sun height, lit-circle radius, sun diameter, star dome apex) are shown as editable **assumed values** with a "Reset to defaults" button and a one-line reason for each, never hidden.
- When a model predicts something that isn't visible (Polaris from the southern hemisphere), the HUD says so plainly: "26° below the horizon from here" (Globe) or "21° above the horizon in this model" (Flat). No "debunk" language anywhere.

## Open items

1. **Flat-model parameters: settled with Karan (core), shown as "assumed".** Sun height 5,000 km (assumed, near the commonly quoted figure; not re-verified against a primary source), sun diameter 52 km (same), lit-circle radius 14,153 km (the team's own calibration, ARCHITECTURE D3: it gives the equator a 12-hour day at the equinox), star dome a half-ellipsoid with its apex 5,000 km over the pole and falling to zero at the rim (Arjun's ruling). No source gives a complete set, so every flat value is labelled "assumed" in the panel and on the scene, with a "Reset to defaults" button. With these, Karan's core predicts Hervey Bay sunset on 14 Dec at 4:14 pm (flat) against 6:34 pm (globe). The design shows both side by side in a "What each model predicts" card and states it plainly; it is what the stated parameters give, not an error to hide. Wording stays "Flat model predicts / Globe model predicts / What cameras record".
2. **Flat star altitude is never below 0** in the core's straight-line geometry, so the flat observer view has no "below the horizon" state (the Polaris card says "above the horizon in this model" only).
3. **"Both" (compare) mode** is my addition: a third option in the Model switch that splits the view. It costs a second camera and viewport (scissor test), not a second scene. Arjun to OK or cut.
4. **Photo set**: the card needs 4-8 photos per demo with a north-facing and a south-facing star trail. Karan's manifest (9 photos, `public/photos/photos.json`, each with verified author, licence and URLs) decides; the two photos here are for the mock-up (both CC BY 4.0, credit verified on the Commons file pages). The card's heading shows `place`, `lat`, and "facing north/south" from `kind`.
5. **Open Graph image and favicon**: I'll export once the hero is signed off. The wordmark has no logo yet; the title is the logo. A favicon is a 1.5 px ring offset over a second ring (the parallax shift), to be drawn once Kyle likes the name.
6. **Legal pages**: wording drafted from what v1 really does (no cookies, no analytics, Open-Meteo for place search). Kyle needs to supply the legal name, contact and date.

## Status against Kyle's standards (§5 sign-off)

1. Direction chosen: above. 2. Tools applied: none connected; written rules followed by hand. 3. Checklist (design side): 404 page, privacy and terms template, footer links, hero with a single primary action, 375/768/1440 layouts, alt text on both photos, and favicon / OG image / analytics / cookie banner either listed as pending or not needed (no cookies, no analytics in v1).

## Handoff to Rohan

- `tokens.css` and `ui.css` are build-ready; class names are in the component page. The panel is one element with `backdrop-filter`; do not nest blurs.
- The HUD (compass tape, readout card, altitude ruler, look bar, star tags) is an HTML overlay above the canvas, not canvas text. Labels follow world positions via projection each frame.
- Photo credits must show on the card and in full in the enlarged view.
- The scenes in the mock-ups are SVG stand-ins: land is Natural Earth, stars are 40 real bright stars plus seeded filler.
