"""Demo 9, "Why don't we fly off?": layout mock-up.   python3 fly_off_page.py  ->  ../fly-off.html
Serve the REPO ROOT (the page links ../../src/styles/app.css and the earlier design CSS).

Three sections (Spin, Moving with the Earth, The air), phone first, one stage picture per panel section and a 3-tab strip on the stage (ARCHITECTURE 6.13.1 to 6.13.6).
Every number is computed in fly.py (SAMPLE: Karan's core and Siddharth's oracle decide).
The pieces: fly_parts.py (shared drawing and panel parts), fly_spin.py, fly_move.py, fly_air.py, fly.py (the figures).
"""
import os

import fly_air as fa
import fly_move as fmv
import fly_spin as fsn
from fly_parts import *

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "fly-off.html")
CRIT = fly.critical_spin(fly.planet())


def pan_spin(spin=1.0, sel="eq", mag=True, mass=1.0, size=1.0, byday=False):
    pl = fly.planet(spin, mass, size)
    return panel(acc("spin", {"spin": fsn.spin_panel_body(pl, sel, mag, byday)}))


def build():
    c = []
    F = ds.frame
    c.append('<p class="ds-lead">Format: a stage and the live panel. The panel’s three sections are the three scenes, and a three-tab strip on the stage switches between them (the same state), so a phone can change scene without opening the sheet. Desktop frames are 1100 × 640, phones 375 × 700 with the sheet 330 high. Figures are computed in fly.py. People are drawn far larger than the Earth, and the page says so. Arrows share one scale per picture; where the push is too small to see, the true arrow is drawn as a hairline and a dashed twin shows it at a stated factor (never a silent clamp).</p>')

    c.append("<h2>A · Spin: the tug of war</h2>")
    c.append('<div class="ds-row-f">')
    c.append(F("1 · Today, 1×, the Equator", "A side-on slice of the Earth with the spin axis, the air to scale (100 km is a thin ring) and three people: Equator, 45° N, North Pole. Each has two arrows on one scale: gravity (ivory, solid) and the push from the spin (steel). At today’s spin the push is 1 in 289 of gravity, under a pixel: the true arrow is drawn as a hairline with a head (the card says “too small to see”), and its dashed, hollow twin is magnified ×100 (a snapped 1, 2, 5 × 10ⁿ factor, said on the card and in the key). The toggle “Magnify the push” is on by default. The cards list each place’s numbers in words with the arrow sample in front, so colour is never the only key. The tabs (top left) switch scene.", fsn.spin_screen(), cls="ds-wide-fig"))
    c.append(F("2 · Today, magnify off", "Magnify off: only the true arrows are drawn. The push is a hairline beside a 100 px gravity arrow. The key stops mentioning a twin. The panel’s tug-of-war bar still shows the share, zoomed by a stated factor.", fsn.spin_screen(mag=False), cls="ds-wide-fig"))
    c.append(F("3 · 10× today, 45° N chosen", "A day of 2 h 24 min. The push at the equator is 35% of gravity, drawn to scale, so no twin is needed (×1). At 45° the push points away from the axis; the chosen place’s card lists its two parts, straight up (changes your weight) and along the ground (toward the equator), and thin dashed components show them.", fsn.spin_screen(spin=10, sel="mid"), cls="ds-wide-fig"))
    c.append(F("4 · Lift-off, 17×", "A day of 84.5 min: the spin push equals gravity at the equator, so the two arrows are the same length and the takeaway says so. Nothing has moved yet.", fsn.spin_screen(spin=CRIT), cls="ds-wide-fig"))
    c.append(F("5 · 20×: loose things lift off at the equator", "The band where loose things leave is drawn on the surface (32° S to 32° N), the figures in it lift with a dashed path, and the standing note says it is what the numbers say, for a rigid sphere, not a prediction of the planet’s shape (a real planet would change shape first).", fsn.spin_screen(spin=20), cls="ds-wide-fig"))
    c.append(F("6 · A different planet", "Gravity 0.25× and size 2×, spin 3×: lift-off is a day of 7 h 58 min and 3× is exactly that. The planet is drawn larger (compressed so it fits), the air stays 100 km, and every number recomputes.", fsn.spin_screen(spin=3.0, mass=.25, size=2.0), cls="ds-wide-fig"))
    c.append("</div>")

    c.append("<h2>A2 · Spin on a phone (375 px)</h2>")
    c.append('<div class="ds-row-f">')
    c.append(F("7 · Phone, today", "The tab strip is the first thing under the Menu row. Only the chosen place carries a card (on the stage the others are names only); the one-line caption above the sheet repeats the chosen place’s numbers and holds the scale key. Text is 12 px or more, arrows 3 px or more (the true push is a hairline), targets 44 px or more.", fsn.spin_screen(phone=True), cls="ds-phone"))
    c.append(F("8 · Phone, 17× at 45° N", "The same drawing at lift-off. The caption follows the chosen place.", fsn.spin_screen(spin=CRIT, sel="mid", phone=True), cls="ds-phone"))
    c.append(F("9 · Phone, 20×", "The lift-off band is a short labelled arc; the full sentence is in the panel’s readouts.", fsn.spin_screen(spin=20, phone=True), cls="ds-phone"))
    c.append("</div>")

    c.append("<h2>B · Moving with the Earth</h2>")
    c.append('<div class="ds-row-f">')
    c.append(F("10 · Earth reference (the default)", "Two panes: an aircraft cabin at 900 km/h and the ground at the equator at 1,674 km/h. In the Earth view you ride along, so the drink falls straight into the cup and the ball goes straight up and straight down. Each pane has a ruler (1 m); nothing is squeezed. Nothing plays by itself: “Throw the ball and pour the drink” runs it once, and Time steps through it. A 44 px pause shows while it runs. The inset globe holds still.", fmv.move_screen("earth"), cls="ds-wide-fig"))
    c.append(F("11 · Space reference", "You float above. The stars are fixed; the cabin and the ground move along (ghosts show earlier positions) and the drink and the ball keep moving along with them. A to-scale picture of a 2 s toss is 949 m wide and 5 m tall, so each pane uses separate horizontal and vertical scales, prints both rulers (100 m and 1 m) and carries a badge “Sideways squeezed ×N”. The inset globe turns (one turn per 12 s, accelerated).", fmv.move_screen("space"), cls="ds-wide-fig"))
    c.append(F("12 · Phone, ground, Space", "One pane at a time on a phone, chosen with the tabs’ neighbour control “Show” in the sheet. The badge and both rulers stay; the labels are shortened and the figures stay in the panel.", fmv.move_screen("space", True, "ground"), cls="ds-phone"))
    c.append(F("13 · Phone, cabin, Earth", "The same on the cabin.", fmv.move_screen("earth", True, "cabin"), cls="ds-phone"))
    c.append("</div>")

    c.append("<h2>C · The air</h2>")
    c.append('<div class="ds-row-f">')
    c.append(F("14 · Real air, the whole height", "Two density strips side by side, 0 to 100 km, each naming its scale: a wide linear one (so the air visibly vanishes) and a thin log one. Beside them, a graph on the same height axis: air pressure (solid) and density (dashed) as a percent of their sea-level values on a log axis (each step is 100 times less), with the Kármán line at 100 km named as a convention. A cursor card reads the pair of values at the chosen height, and is also the legend.", fa.air_screen("real"), cls="ds-wide-fig"))
    c.append(F("15 · Real air, the low 20 km", "“Low air” zooms in on a 1% to 100% log axis, so where the pressure halves can be read: ½ at 5.5 km, ¼ at 11 km, ⅛ at 16.4 km, with Mount Everest marked.", fa.air_screen("real", h=11.0, zoom=True), cls="ds-wide-fig"))
    c.append(F("16 · Real air, the Gravity tab", "The same cursor, a linear axis from 0 to 100% and a height of 0 to 450 km. The line is nearly vertical: 96.9% at 100 km and 88.3% at the ISS (408 km). The strip is shown as a bracket, “The air: 0 to 100 km”, so the thinness of the air against the whole height is part of the picture.", fa.air_screen("real", h=100.0, tab="grav"), cls="ds-wide-fig"))
    c.append(F("17 · Toy air", "A toy column, a fixed 0 to 100 km view (a ruler on the left always shows the km). The dots crowd toward the floor; the bars say how crowded each height is, the dashed line is what the toy should follow and the dotted one is Earth today. The panel prints the time-lapse (“1 s on screen is 14 s of the toy’s time”). It animates, so there is a 44 px pause on the stage and in the panel; reduced motion starts it settled.", fa.air_screen("toy"), cls="ds-wide-fig"))
    c.append(F("18 · Toy air, gravity ×0.01", "Gravity turned down: the air spreads out, 89% of it is above the 100 km picture (a chip says so) and the escape chance has become 1 in 10³. “Zoom out” in the panel offers 100, 1,000, 10,000 and 100,000 km.", fa.air_screen("toy", g=.01), cls="ds-wide-fig"))
    c.append(F("19 · Toy air, ×0.01 gravity, zoomed out to 10,000 km", "Same air, a taller picture: the ruler follows and the column is spread over it.", fa.air_screen("toy", g=.01, tv=10000), cls="ds-wide-fig"))
    c.append(F("20 · Toy air, hot", "Temperature 600 K: the air puffs out higher.", fa.air_screen("toy", T=600), cls="ds-wide-fig"))
    c.append(F("21 · Phone, real air", "Strips and graph side by side with the tab strip above; the cursor card shows two values, the rest are in the sheet.", fa.air_screen("real", phone=True), cls="ds-phone"))
    c.append(F("22 · Phone, gravity", "The Gravity tab on a phone.", fa.air_screen("real", h=100.0, tab="grav", phone=True), cls="ds-phone"))
    c.append(F("23 · Phone, toy air, ×0.01 gravity", "Same as 18.", fa.air_screen("toy", g=.01, phone=True), cls="ds-phone"))
    c.append("</div>")

    c.append("<h2>D · The flat model (neutral; the three states as in rounds 1 and 2)</h2>")
    c.append('<p class="ds-lead">The model selector stays. In the flat model the disc does not turn (Stated, Karan to verify), so there is nothing to fly off. The Spin picture shows one block of what the sources state about falling and the air staying, or “This model doesn’t say”. A turning disc is the same “Disc: Stationary | Spinning (what if)” choice as in Spinning air and reuses the same arrows: the push is sideways, along the ground, and grows toward the rim, so it never lifts. Where a figure is ours (the people, the grip of 0.6) it says so.</p>')
    c.append('<div class="ds-row-f">')
    c.append(F("24 · Spin, stationary disc, a reason stated", "A slab through the disc with four places (Centre, 45° ring, Equator ring, Rim: their distances follow the shared Disc scale). No push arrows, since nothing turns. Instead, one block: “What the flat sources state”, with the dashed clay arrow of the disc accelerating up, labelled as stated. The Stated chip and the quote are Karan’s; the people are ours.", fsn.flat_spin_screen(False), cls="ds-wide-fig"))
    c.append(F("25 · Spin, stationary, no source states why things fall", "The stage notice says “This model doesn’t say” in words, and no arrow is drawn.", fsn.flat_spin_screen(False, why="none"), cls="ds-wide-fig"))
    c.append(F("26 · Spin, turning disc (what if)", "A standing What if chip. Sideways push arrows at each place, growing from 0 at the centre to 0.068 m/s² at the rim, true arrows (hairlines) with a dashed twin at a stated factor. Things at the rim slide below a day of 2.57 h at an assumed grip of 0.6 (ours): the person is drawn nudged toward the rim and a dashed arrow shows the slide direction. The push never lifts, so “Lighter by 0%”.", fsn.flat_spin_screen(True, spin=20.0), cls="ds-wide-fig"))
    c.append(F("27 · Spin, bi-polar or Pac-Man", "No source gives a turn or a push on these layouts, so nothing of the cutaway is drawn and the notice says “This model doesn’t say”. Moving and The air still show; the tabs stay.", fsn.flat_none_spin_screen("bipolar"), cls="ds-wide-fig"))
    c.append(F("28 · Moving, stationary disc", "The cabin is the same on both models. The ground pane says the ground does not move in this model, so the ball goes up and down. Reference is disabled with “The disc is not turning: Space and Earth are the same view”.", fmv.move_screen("earth", flat=dict(spinning=False)), cls="ds-wide-fig"))
    c.append(F("29 · Moving, turning disc (what if), Space", "The same drawing as on the globe, with the ground’s speed at the chosen ring (the Equator ring is 1,674 km/h at the sidereal rate) and the direction called “the way the disc turns”. A What if chip stands on the stage and the inset is the disc from above.", fmv.move_screen("space", flat=dict(spinning=True)), cls="ds-wide-fig"))
    c.append(F("30 · The air on the flat model", "Pressure and density against height are measured, so the strips and the graph are the same. What differs is what each model says about why the air stays and about gravity by height: no source gives either, so the notice says so and the gravity line is replaced by a dashed “this model doesn’t say” marker. If Karan finds a source that states a reason, that row is Stated with its quote and the notice goes.", fa.air_screen("real", flat=True, why="none"), cls="ds-wide-fig"))
    c.append(F("31 · Toy air on the flat model", "The toy is the globe model’s 1/r² gravity, so it is not drawn beside a flat claim and called the flat answer: the stage says “This model doesn’t say” until a source states a mechanism (then it appears as What if).", fa.air_screen("toy", flat=True, why="none"), cls="ds-wide-fig"))
    c.append(F("32 · Phone, flat, turning disc", "The same sheet, caption and tab strip as the globe.", fsn.flat_spin_screen(True, phone=True, spin=20.0), cls="ds-phone"))
    c.append(F("33 · Phone, flat, air", "The stage notice sits above the sheet on a phone.", fa.air_screen("real", flat=True, why="none", phone=True), cls="ds-phone"))
    c.append("</div>")

    c.append("<h2>E · The panel (340 px)</h2>")
    c.append('<div class="ds-row-f">')
    c.append(F("34 · Spin", "Look at, Set the spin by (Speed or Length of the day), the three sliders, the magnify toggle, one quiet reset, the tug-of-war bar (gravity is the whole bar, the share the spin cancels shaded, then a zoom of it at a stated factor), and readouts: length of the day, speed of the ground, gravity, the push and its two parts, how much lighter you are (percent and kg of 100), the fraction of weight the spin cancels, plumb-line lean, the grip needed to stay put, lift-off day length, and where loose things lift off.", pan_spin()))
    c.append(F("35 · Spin, by the length of the day, 45° N at 10×", "The same slider by day length; marks say No spin, Today, Lift-off.", pan_spin(10, "mid", byday=True)))
    c.append(F("36 · Spin, past lift-off", "20×: loose things lift off from 32° S to 32° N, the readouts say so and the standing note says the planet would change shape first.", pan_spin(20)))
    c.append(F("37 · Moving with the Earth", "Reference, Show, throw speed and latitude sliders, one primary (Throw the ball and pour the drink), a Time slider, the speeds, where the ball lands (1.020 mm west at 10 m/s), and “What you feel” as bars on one linear scale: gravity 9.8, a car 3.09, a lift 1.0, the Earth’s turn 0.034 and the Earth round the Sun 0.006 (hairlines, which is honest).", panel(acc("move", {"move": fmv.move_panel_body("earth", "both", False)}))))
    c.append("</div>")
    c.append('<div class="ds-row-f">')
    c.append(F("38 · The air, real", "Show, Graph (Pressure and density | Gravity), Height range, Height with named places, the readouts, the one-sentence reason, then the bars for why it doesn’t escape (a typical molecule 0.46 km/s against an escape speed of 11.2 km/s) and the link to Spinning air.", panel(acc("air", {"air": fa.air_panel_body("real", 11.0, 1.0, 288.15, False)}))))
    c.append(F("39 · The air, toy", "Gravity (0.001 to 10×, log) and Temperature (150 to 3,000 K) sliders, Zoom out steps, one primary (Pause the air), and readouts: scale height, share above the picture, the escape chance (1 in 10³ at ×0.01 gravity), escape ÷ molecule speed and the time-lapse.", panel(acc("air", {"air": fa.air_panel_body("toy", 11.0, .01, 288.15, False)}))))
    c.append(F("40 · Flat model: Spin", "A state block first, then the controls; the parameters the flat model does not use are one line (“Not used by the flat model”), not disabled sliders.", panel(acc("spin", {"spin": fsn.flat_panel_body("rim", False, "stated", False)}, "flat", fm.section("monopole", False)))))
    c.append(F("41 · Flat model: Spin, turning", "The What if row, the Spin speed slider, the magnify toggle and readouts including the grip needed and the day length at which things slide (ours: grip 0.6).", panel(acc("spin", {"spin": fsn.flat_panel_body("rim", True, "stated", True, 20.0)}, "flat", fm.section("monopole", False)))))
    c.append("</div>")

    c.append("<h2>Notes for Vikram, Karan, Rohan and Siddharth</h2>")
    c.append(ds.notes([
        ("What is drawn", "Three scenes, one stage picture per panel section (6.13.1). The panel’s accordion and a three-tab strip on the stage are one state: tapping either changes both. The flat model uses the same layouts. Static mock-ups drawn from code; nothing behaves; not tested in a browser beyond screenshots."),
        ("Arrow rule (6.13.3)", "One pxPerUnit per picture; gravity is drawn at 100 px (desktop) or 50 px (phone). The push at today’s spin is 0.62 px at 180 px of gravity, so the true arrow is a hairline with a head and the card says “too small to see”; the twin is dashed and hollow at a snapped factor (×1, 2, 5 × 10ⁿ), named on the card and in the key. The factor falls to ×1 as the spin rises (×1 from about 10×). The magnify toggle is on by default. Text 12 px or more, targets 44 px or more at 375 px."),
        ("Moving (6.13.4)", "Space picture: separate horizontal and vertical scales, both rulers printed, a badge “Sideways squeezed ×N” always when they differ. Nothing is squeezed silently. A ‘Show it tall’ control (equal scales, the trace runs off the picture) is not drawn; it would be one more toggle in Show. Nothing plays by itself: a press runs it once, Time steps through it, reduced motion shows the end state."),
        ("The air (6.13.5)", "I drew the log axis from 100% down to 0.00001% (not 0.0001%) so that pressure (3.2 × 10⁻⁵ %) and density (4.6 × 10⁻⁵ %) at 100 km sit on the axis. Linear strip and thin log strip each name their scale. The toy has a fixed 0 to 100 km view, a ‘N% of the air is above this picture’ chip, Zoom out steps (100 to 100,000 km), the escape chance, and the time-lapse printed. The toy’s isothermal H = 8.43 km halves every 5.85 km, against real air’s 5.5 km."),
        ("Flat model (6.13.6)", "Stationary: no push arrows; one block of what the sources state (the disc accelerating up is an arrow labelled as stated), or ‘This model doesn’t say’. Spinning (what if): horizontal push arrows only, labelled ‘along the ground’; people at the centre, 45° ring, equator ring and rim; the slide day length uses the assumed grip 0.6 (ours: Karan to cite a typical figure). Bi-polar and Pac-Man: no Spin picture. The toy is not drawn on the flat model unless a source states a mechanism."),
        ("Figures (fly.py, SAMPLE)", "ω 7.2921159e-5; equator speed 465.1 m/s; push 0.0339 m/s², 1 in 289; lift-off day 84.49 min (17.0×); g(100 km) 96.9%, g(408 km) 88.3%; ball at 10 m/s lands 1.020 mm west; disc rim push 0.106 (k = 1) or 0.068 (k = 2/π) m/s²; grip 0.0109 / 0.0069. They agree with Vikram’s 6.13.2 table; Karan’s core and Siddharth’s oracle decide."),
        ("Reuse", "Reference Space | Earth, the Disc choice, the three states and chips, the stage notice and the ‘Not used’ line are the existing components. New, all in fly-off.css: the scene tab strip, the place cards, the arrow key, the phone caption, the tug-of-war bar, the linear bar row, the takeaway line and the stage pause."),
        ("Neutral", "No claim about which model is right. Labels are ‘Globe model’, ‘Flat model’, ‘What if’, ‘This model doesn’t say’. Where a number is measured (9.8 m/s² falling, pressure by height) both models show it."),
    ]))
    return page("\n".join(c))


def page(body):
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=1600"><title>Why don’t we fly off? · Parallax design</title>
<link rel="stylesheet" href="../../src/styles/app.css"><link rel="stylesheet" href="../../src/demos/flights/flights.css"><link rel="stylesheet" href="disc-scale.css"><link rel="stylesheet" href="flat-map.css"><link rel="stylesheet" href="flat-states.css"><link rel="stylesheet" href="spinning-air.css"><link rel="stylesheet" href="fly-off.css"></head>
<body class="ds-body"><div class="ds-page"><h1>Why don’t we fly off? (Demo 9)</h1>
{body}
</div></body></html>
"""


if __name__ == "__main__":
    with open(OUT, "w") as fh:
        fh.write(build())
    print("ok", OUT)
