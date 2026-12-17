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
- The flat model's numbers (sun height, sun diameter, light radius; star dome apex in Star trails) are shown as editable **assumed values** with a "Reset to defaults" button and a one-line reason for each, never hidden.
- When a model predicts something that isn't visible (Polaris from the southern hemisphere), the HUD says so plainly: "26° below the horizon from here" (Globe) or "21° above the horizon in this model" (Flat). No "debunk" language anywhere.

## Round 2 (Kyle's five fixes): what changed in the design

Pages: `map-style.html` (new), `demo-sun.html` and `demo-stars.html` (updated). Same tokens.

- **Map: Line art / Satellite (fix 5).** A segmented control labelled "Map" in the panel, directly under Model and View, Outside view only (the observer sees the sky, not the map). Line art stays the default. Satellite shows real Earth colours on the globe and the disc from the same equirectangular texture. Night side: about 15% brightness, blue-ink tint, a soft 14° terminator, so Hervey Bay can still be found. Flat disc: the unlit area is about 22% brightness, the light radius keeps its dashed amber ring. The 30° graticule stays on, drawn as a dark under-line plus an ivory line so it holds over snow and desert. Loading (progress hairline, line art stays until ready), failure ("Try again") and the credit line under the control are all specified on the page.
- **Labels (fix 2).** A "Labels" chip group in each demo panel, remembered on this device. Sunrise and sunset: Sun, Place, and Terminator (globe) or Light radius (flat). Star trails: Polaris, Sigma Octantis, Southern Cross. Sun and star labels are separate sets.
- **Parameters per demo (fix 3).** Each demo's "Model parameters" shows only what matters there. Star trails, flat: star dome apex. Star trails, globe: nothing to adjust (stars very far, fixed). Sunrise and sunset, flat: sun height, sun diameter, light radius. Globe: fixed values, shown read-only. "Lit circle" is now "Light radius" everywhere.
- **Sun size (fix 4).** Observer view draws the sun at its true angular size, radius in px = f × tan(size ÷ 2). A "Sun's angular size" card shows size now, the observed ≈ 0.53° (NASA Sun Fact Sheet), the range while lit (flat: 0.20° to 0.59° at Hervey Bay on 14 Dec with the default values) and a small chart across the day with a "now" dot. An optional "Magnify sun ×1 to ×20" slider is display-only, labelled on the scene ("drawn ×10") and in the panel. At ×1 the flat sun is only a few pixels wide, which is the true size, so the frames at 8:00 am use ×10 for both models. Outside view keeps the sun as a marker and says so ("marker not to scale"). When the flat model puts a place outside the light radius (6:21 pm at Hervey Bay), the sky is dark and the sun is shown as an outline, with the reason in its label.
- **Panel length.** The panel now scrolls at 1440×900 (header and sound card stay pinned; a soft fade at the bottom edge shows there is more). I no longer claim it fits without scrolling.

Numbers in these frames come from the mock-up geometry, not Karan's core. Wherever the two differ, the core wins.

## Round 2 (more from Kyle): global mute (item 13)

Page: `mute.html` (new). Every other page now shows the bead too (it is in all 58 frames).

- **Placement.** One 44 px dark-glass bead, bottom-left, 24 px from each edge, on every screen. On a phone (under 700 px) it moves to the top right, left of Back, because the bottom sheet covers the bottom-left at every snap height. Everything that lived in that corner moved: hints start at 80 px from the left, HUD columns and the Moon inset end 80 px above the bottom, the menu copy sits 96 px up. An automated overlap test over all 58 frames reports no collisions; it cannot see scene art in the SVG.
- **Behaviour.** Master gain for all audio, sliders untouched, 150 ms fade, remembered in settings, M key (not in text fields). Superseded in part by item 13b below: Begin no longer touches sound, and the bead starts muted on a first visit. Full table on the `mute.html` page.
- **Sliders when muted.** Settings and the panel's sound card dim to 50% and say "Sound is off. Your levels are kept…". The speaker icons beside the sliders are now plain icons, so there is exactly one mute control.

### Open decisions for item 13 (for Arjun)

1. **Tooltip text when muted.** I made it "Unmute (M)" (the brief says "Mute (M)"), so the hover always says what the click does. The accessible name stays "Mute" with aria-pressed.
2. **Unmute before Begin.** If the visitor left it muted and presses the bead before Begin, I start the title track at once (that press is the click the browser needs). Begin then only navigates.
3. **Muted music keeps playing at zero volume**, so unmute carries on rather than restarting.
4. **Phone placement** is top-right, not bottom-left, for the reason above. Say if you would rather have it riding above the sheet and hiding when the sheet is full.

### Item 13b: the bead is the only sound switch (Kyle's change)

- **First visit is muted** from the first frame, on every screen. About 1.5 s after load a small glass prompt appears once: "Want to listen to the music?" with an arrow to the bead. On the title it sits above the bead (the credit is to its right); elsewhere to its right; on a phone under the top-right bead. It hides after about 6 s or on any click and never returns on that device. Polite live region, no close button, no pointer events.
- **Begin does nothing to sound.** Unmuting (bead or M) is the browser gesture: the track for the screen fades in over about 1 s; muting fades out in 150 ms and keeps its place.
- **Returning visitor, left on:** speaker shown, silent until the first click or key press (Begin counts), then it fades in; if the browser still refuses, the bead flips to the slash. **Left muted:** stays muted. No prompt for returning visitors.
- **Title layout:** the title text block moved up another 12 px (bottom edge 128 to 140) to leave room for the prompt above the bead. The title gallery frames now show the muted first-visit state.
- Old decisions 1 to 4 above still stand except 2 and 3, which this replaces (there is no "before Begin" case any more, and the track is no longer left playing at zero volume).

## Round 2 (more from Kyle): Demo 4, Flight paths

Page: `demo-flights.html` (new). The demo menu now has four panels (`menu.html`).

- **Layout.** Globe on the left, Flat disc on the right, the same route on both, a comparison card (640 px) with a "What airlines schedule" block beside it, a flight clock underneath and the panel on the right. Each model is labelled "what it predicts"; the card's columns are "Globe model predicts" and "Flat model predicts". Revised to follow Vikram's A4 spec (ARCHITECTURE.md 6.4.1 to 6.4.5).
- **Matching circle.** A slider from the North Pole to 60° S, default the equator, with the red ring drawn on both maps. The two maps share one scale, so the ring is the same size on both and the disc visibly grows and shrinks around it. Readouts: matching latitude, disc radius to the rim, ring length (the same on both). The slider stops at 60° S because beyond that the disc collapses toward a point. New token `--match` (#EE4E5E), used for the ring and nothing else.
- **Paths.** Two route lines on BOTH models, one style each: "Great-circle route" (solid) and "Straight line on the disc" (dashed), in the model's own tone (steel on the globe, clay on the disc), never red. On the globe the dashed line is the disc's straight line carried back onto the globe.
- **Planes and clock.** One plane per model at the same cruise speed, tinted by model tone, plus an optional third plane (hollow steel, off by default) that flies the globe's great-circle route on the disc. Flight clock: play, pause, restart, speed 1x/2x/4x/8x, a draggable playhead, ticks for each arrival and the airline time. Cruise slider 600 to 1,000 km/h, default 900.
- **Time basis.** A Block / Airborne toggle chooses which airline time the card compares with. A basis with no figure shows dashes and "No airborne time yet"; nothing is guessed.
- **Card rows.** Distance; time at the cruise speed; speed needed to match the chosen airline time (with the ratio to cruise speed, no verdict); matching latitude where flat equals globe (with a "Show this circle" button). Below the card sits "What airlines schedule" (flight, airline, block and airborne time, period, source link with the date checked) with the fixed note "Scheduled times include taxi, winds, routing and traffic, which neither model includes. The speeds are distance divided by time, not measured speeds." This replaces the earlier "What cameras record" column.
- **Matching-circle slider.** North Pole to 60° S, default the equator, marks "North Pole / Equator / 60° S (limit)", live readout "Matching latitude 0° (Equator) · scale 0.637 · disc radius 12,742 km · ring 40,030 km", and the line "Stops at 60° S: beyond that the disc shrinks towards a point." The ring is `--match` #EE4E5E, constant 2.6 px inside a dark casing, so it measures at least 4.3 to 1 on white ice and 5.0 to 1 on green land (red alone would be 3.3 and 1.1). The numbers are in the build notes on the page.
- **All routes at this scale.** An optional accordion table (globe km, flat km, ratio) for every curated route at the current ring.
- **Tablet (768) and phone (375).** Tablet: the maps side by side at 384 px, the card and airline block stacked, the clock in two rows, the panel behind a button with a scrim. Phone: the maps stacked, a bottom sheet (peek, open, scrolled to the card); the card goes to two columns with each row's label on its own line.
- **Route picker.** Selected-route card (codes, cities, flight number), a "Change route" list in Southern and Northern groups, and "Any two airports" (From and To search). No flight-number field in v1.
- **Real data in the mock-ups.** Airport positions from OurAirports (ten airports, public domain). Cited times: QF27 Sydney to Santiago scheduled 12 h 30 m and BA117 London to New York scheduled 8 h 00 m, FlightStats, checked 17 Dec 2026. The distances and flat figures come from the geometry, not from the app. The page has a table of what the matching circle does to the numbers.
- **Decisions for Arjun.** (1) The field-of-view slider is not shown in Flights: both maps are non-perspective, so it would do nothing. (2) The Moon preview in the menu moved to a smaller, centred Moon (field of view 40°, no labels) so it reads in a 360 px panel. (3) Recent actual times beside the scheduled one: the mock-up shows the Flightradar24 route average as the airborne time; say if Kyle wants only scheduled figures. (4) On a 1,024 px tablet the card and airline block scroll under a pinned clock; the mock-up shows the full 1,190 px length. (5) The mock-ups' route list is a stand-in; Karan's curated file decides it. Karan's tests should confirm the globe distances (Sydney to Santiago 11,340 km, London to New York 5,540 km) against a cited source, and the 900 km/h cruise default still needs a citation.

## Round 2 (more from Kyle): project credit and support slot (item C)

Page: `title.html` (frame 4) and `pages.html` (spec "Project credit and support slot").

- **Credit.** "A project by Kyle Davis" sits directly above "A Serious Goose Media app", same studio-credit type, stacked 8 px apart. On the title screen (bottom-left, 96 px line) and on the Credits page under the title. The title text block moved up 32 px (bottom edge 96 to 140, since extended for the sound prompt, see item 13b) to keep about 58 px clear of the buttons. The demos' panel footer and the 404, Privacy and Terms footers keep the studio line only; say if Kyle wants his name there too.
- **Support slot.** A hidden link, "Support the project", reserved in the title footer (right of the credit, same baseline) and as the last item in the page-footer navigation. Hidden with the `hidden` attribute until Kyle confirms the platform; switching it on moves nothing. Frame 4 shows it on.
- **Credits page copy** now lists Open-Meteo as CC BY 4.0, three.js (MIT), Music: Kyle Davis [licence wording to confirm] and "Source code: MIT licence [link when public]". The two bracketed items are placeholders for Kyle and Rahul.
- **Open-source prep.** The generators in `gen/` no longer contain absolute paths (they find their files relative to themselves) and the two source textures are included, so `cd docs/design/gen && python3 build.py` rebuilds the pages from a fresh clone. I checked it on four pages (title, pages, fov, demo-stars): the rebuilt HTML is byte-identical.

## Round 2 (more from Kyle): field of view (item 14)

Page: `fov.html` (new). The slider is in every demo's panel (View section, under Outside / Observer), so every Observer and panel frame in the gallery was re-shot with it.

- **Control.** Log scale 10° to 180°, six named marks (Telephoto, Portrait, Human eye, Phone, Wide, Fisheye) staggered above and below the track, the last 70° hatched as the fisheye zone. Readout: "62° horizontal · like a 30 mm lens"; on a mark a pill gives the long name ("Human eye, natural view"); above 110° it says "Fisheye projection". An info popover holds the lens table and the 200° note. The mark angles are the brief's rounded values; the exact ones are 10.3°, 23.9°, 39.6°, 69.4° and 104.3° from 2·atan(36 ÷ 2f).
- **Default.** Human eye, 40°. This is much tighter than the earlier mock-ups, which were about 80° wide, so the star-trail and Sun frames now show a smaller piece of sky. That is the point of the brief, but expect Kyle to notice.
- **Picture.** Normal perspective up to 110°, equidistant fisheye from 125°, blended between so nothing jumps (`blend` frames on the page). The ground becomes a closed loop in a fisheye, which the frames show.
- **Angles, not pixels.** The compass tape, the altitude ruler and the Sun and Moon discs all use the same lens as the scene. Tape ticks thin out or fill in by pixels per degree (1° ticks and number labels at Telephoto, 10° at 180°); the ruler skips a tick label where the pole marker sits. The Sun and Moon "Angular size" readouts are the same at every field of view; only the disc in pixels changes.
- **Wheel.** In Observer view the wheel changes the field of view and a pill shows the new value near the look bar. The hint now says "Scroll to change the field of view".
- **Moon demo.** At a true half a degree the Moon is a 14 px dot in a 40° view, so I added a **Magnify Moon** slider (x1 to x60, default x30, display only, same wording as Magnify sun) to the Observer view. This is my addition. The horizon only comes into view once the lens is wide enough (about 60° for a Moon 26° up); "Your up" is always drawn.
- **Panel height.** The View section is about 90 px taller, so in Star trails (Observer) the Labels chips now sit below the fold under the existing scroll fade.

Decisions for Arjun: (1) log scale rather than linear; (2) the Magnify Moon addition; (3) the 125° start of the fisheye and the blend, which Vikram should confirm along with the cost; (4) the angle measured across the view (window minus panel), not the whole window; (5) the Outside view mock-ups are drawn without perspective so they cannot show the lens, and I have not faked it.

## Round 2 (more from Kyle): quick-pick places (item 12)

Page: `places.html` (new). Labels and layout only; the design takes no coordinates (Karan's verified data file supplies them).

- **Layout.** A "Quick picks" accordion directly under Place search, in every demo (one app-level list). Three groups of 44 px chips: Poles & equator (North Pole, Alert Nunavut, South Pole, Equator · Quito), Cities (Calgary, Hervey Bay, London), Observatories (Paranal, Mauna Kea, Siding Spring, Roque de los Muchachos). Closed, the header shows the current place. Open on the first visit, then remembered. Typing in the search field replaces it with results. The Moon demo's From and To fields open the same list as a dropdown when focused and empty.
- **Trade-off.** Open, it adds about 375 px to the panel (about 500 px with the longest note) and pushes Model and View down. That is why it closes and remembers. The gallery frames on the other pages show it closed.
- **Notes.** A note card appears under the chips only for places with a note.

### Open decisions for item 12 (for Arjun)

1. **Two of the supplied notes are Globe-model claims.** "Both celestial poles on the horizon" at Quito is what the Globe model predicts. With the Flat model's assumed 5,000 km dome, Polaris is about 27° up from the equator (same mock-up geometry as the other demos; the core supplies the real figure). To keep the neutrality rule, the equator note names both models. "Polaris overhead" at the North Pole holds in both, so it says "Both models predict". Say if you want the notes dropped instead.
2. **The Flat model has no single south pole.** Latitude 90° S is the whole rim. The pin sits on the rim at a longitude the data file must choose; any is valid. Karan to confirm.
3. **Look presets at a pole.** N, E, S and W do not exist at a pole. My proposal: within 0.5° of a pole, relabel the buttons 0°, 90°E, 180°, 90°W (meridians, 0° toward Greenwich).
4. **North Pole to South Pole in the Moon demo** has no unique shortest path. Core to pick the 0° meridian, and the panel says so. No preset uses it.
5. **Does the chosen place carry over when you switch demos?** I assumed yes, within a session. Not decided.

## Round 2 (more from Kyle): free camera, Reset view, pole sightlines

Page: `outside-camera.html` (new). The Outside frames of the other demos now also show the Reset view button and the longer hint.

- **Sightlines (item 10).** Two thin lines from the pin, toward Polaris and toward Sigma Octantis, each with a pill label at the far end, in the model colour (steel for Globe, clay for Flat). Polaris: 2 px solid with an arrowhead. Sigma Octantis: 1.7 px dashed. Each has a dark 2.6 px underlay so it holds over land. In the Globe model the lines run parallel to the Earth's axis and the part that passes through the Earth is dotted ivory with "Passes through the Earth". In the Flat model each goes to the star's point on the dome. An angle arc at the pin shows the elevation of whichever line is above the horizon. Both lines are toggled by the existing Polaris and Sigma Octantis chips under Labels (the same chips also control the names in Observer). The numbers in the mock-ups come from my own simple geometry: the core replaces them. Calgary: Globe 51° above the north horizon and 51° below the south; Flat 49° and about 1° up. Hervey Bay: Globe 25° below the north horizon and 25° above the south; Flat 21° and about 1° up.
- **Camera (items 7 to 9).** Reset view button (44 px, key cap R) under the View switch; quiet at the default, outlined once the view is turned. A "View is turned" / "View is upside down" status chip beside the model chip with its own Reset button. The N and S ends of the axis are always labelled. Full orbit with no pitch limit using a trackball rotation, a wider zoom range, roll with Shift-drag. Observer always goes to the pin; Outside always comes back to the default overview, not to the angle you left (storyboard on the page). Details in the two tables at the bottom of the page.
- **Item 6 (the rings).** Not a design item, but I found a likely cause in my own mock-up art, which showed the same Arctic ring in any view of the north pole. The land outlines include a polygon that spans both +180° and −180° longitude (Afro-Eurasia, which includes Chukotka). When each edge is interpolated in longitude and latitude, the edge that jumps from +180° to −180° is drawn the long way round the globe, at roughly 65° to 70° N, and fills as a ring. I confirmed the Arctic ring in my art before the fix and its absence after. I did not confirm the Antarctic case before the fix (Kyle saw it in the app; my art looked clean at the south pole after the fix, checked at 85° S). My fix, in `gen/geo.py` `densify()`: unwrap the longitude across the antimeridian before interpolating (if two neighbouring points differ by more than 180°, add or subtract 360° from the second), then wrap each result back into −180° to 180°. This is a hypothesis for the app: I have not read the app's code, so Karan and Rohan should check whether their land-fill has the same jump.

## Round 3: Demo 3, "The Moon's face"

Pages: `demo-moon.html` (new), `menu.html` (now three demos). Same tokens, same panel.

- **What it shows.** A journey between two cities with the camera on the Moon. The "Keep your eye on the Moon" button is the one filled button in the panel. An inset, "The Moon as you see it", keeps the horizon at the bottom and a fixed "Your up" arrow while the Moon image turns; a dot on its rim marked N shows the Moon's north. A readout gives the Moon's north in degrees left or right of up, how far it has turned since the start (a continuous angle, so no jump at 180°), and its height. An "Observer" view enlarges the same picture full-bleed.
- **Outside view.** Earth north-up with the observer travelling the great circle, a dashed sightline to the Moon at a schematic distance (break mark and "not to scale"; the real distance is 384,400 km). When the Moon is below the observer's horizon, or the observer is on the side facing away from the camera, the Earth fades to 24% (dashed rim, hidden path at 40%) over 300 ms with a one-line reason. The Moon, the sightline and the observer are never faded. In the Flat model the same lat/lon path is mapped onto the disc (azimuthal equidistant) and the Moon is a marker above the disc at the stated height.
- **Photographs.** Two, side by side in the panel ("What cameras record", "Different nights, same Moon."): the Moon from Alabama, 34.7° N (Gregory H. Revera, CC BY-SA 3.0) and from Montevideo, 34.8° S (Fedaro, CC BY-SA 4.0). Karan's set of 2 to 4 pairs replaces them.
- **The moment.** 26 Dec 2026, 14:00 UTC, with the Moon's position from a low-precision series (a few degrees; the core replaces it). London to Sydney then runs from "Moon 20° below the horizon" through "sideways" at the equator to "north 146° left of up" in Sydney, in the Globe model (151° turned in all).
- **Moon texture.** NASA SVS CGI Moon Kit LROC colour map, `lroc_color_2k.jpg`, 2048×1024, 447 KB, public domain. Desaturate to about 38% and darken the limb a little in the material.

### Open decisions for Demo 3 (for Vikram's note and Arjun)

1. **Two assumptions decide the Flat model's orientation, not one.** "Which way the Moon's face points" is not enough on its own: the orientation also needs "which way the Moon's north points". With the defaults used here (face down at the disc; north toward the north pole at the disc's centre) the Flat model does NOT give one orientation. Along London to Sydney it gives north 8° right of up, 31° left, 56° left, 72° left, 85° left, 100° left, against the Globe model's 5° right, 23° left, 50° left, 79° left, 112° left, 146° left. So the two models rotate in the same direction here, but by different amounts at the far end. These are mock-up numbers from my own geometry; Karan's core decides.
2. **With the face pointing straight down, the observer sees the face from 60° or more off centre** at most places, so the Flat inset shows foreshortened, partly far-side terrain ("Face seen from 62° off centre"). Options: (a) face fixed down, the default, shown honestly with that readout; (b) the face always turns toward the observer ("At the observer"): the face is always centred and the orientation is the same as (a), since the north assumption is unchanged; (c) face toward the disc centre. The panel has "Face points" and "Moon's north" selects so options can be added; the journey strip in the page shows (a) and (b) side by side. My recommendation is to ship (a) as the default, offer (b), and keep the readout.
3. **Near the zenith the angle changes very fast.** This mock-up moment keeps the Moon low (at most 28° up), so it never happens here, but at other moments the journey passes close to straight overhead and the parallactic angle swings through almost 180° in a few percent of the path. The "turned so far" readout and the drift must use an unwrapped angle and, near the zenith, a smoothing or a speed cap. Karan to expose it; Siddharth to test a zenith-crossing moment.
4. **"Both" compare mode** is still my addition from Demo 1 and 2, still awaiting Arjun's OK; this demo's inset would need two insets.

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
