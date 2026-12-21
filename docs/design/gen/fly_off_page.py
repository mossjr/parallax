"""Demo 9, "Why don't we fly off?": layout mock-up.   python3 fly_off_page.py  ->  ../fly-off.html
Serve the REPO ROOT (the page links ../../src/styles/app.css and the earlier design CSS).

Three sections (Spin, Moving with the Earth, The air), phone first. Every number is computed in fly.py (SAMPLE: Karan's core and Siddharth's oracle decide).
The pieces: fly_parts.py (shared drawing and panel parts), fly_spin.py, fly_move.py, fly_air.py, fly.py (the figures).
"""
import os
import re

import fly_air as fa
import fly_move as fmv
import fly_spin as fsn
from fly_parts import *

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "fly-off.html")
CRIT = fly.critical_spin(fly.planet())


def pan_spin(spin=1.0, sel="eq", mag=False, mass=1.0, size=1.0, byday=False):
    pl = fly.planet(spin, mass, size)
    return panel(acc("spin", {"spin": fsn.spin_panel_body(pl, sel, mag, byday)}))


def build():
    c = []
    F = ds.frame
    c.append('<p class="ds-lead">Format: a stage and the live panel. The panel’s three sections are the three scenes; opening one puts its picture on the stage (one open at a time). Desktop frames are 1100 × 640, phones 375 × 700 with the sheet 330 high. Figures are computed in fly.py; people are drawn far larger than the Earth, and the page says so.</p>')

    c.append("<h2>A · Spin: the tug of war</h2>")
    c.append('<div class="ds-row-f">')
    c.append(F("1 · Today, 1×, the Equator", "A side-on slice of the Earth with the spin axis, the air to scale (100 km is a thin ring) and three people: Equator, 45° N, North Pole. Each place has two arrows on one scale: gravity (ivory, solid) and the spin push (steel). At today’s spin the push is under a pixel, so it is drawn as a dot and a hairline, never as a bigger arrow, and the key says so. The card at the right lists each place’s two arrows in words with the arrow sample in front, so colour is never the only key. The inset is the same spin seen from outside (a still here; a small 3D globe in the build).", fsn.spin_screen(), cls="ds-wide-fig"))
    c.append(F("2 · Today, spin push magnified ×50", "One toggle draws only the spin push 50 times longer. It is dashed and outlined when magnified, the card says “(×50)” and the key says so. Off by default, so the first picture is the true one.", fsn.spin_screen(mag=True), cls="ds-wide-fig"))
    c.append(F("3 · 10× today, 45° N chosen", "A day of 2 h 24 min. The push at the equator is 35% of gravity, drawn to scale. At 45° the push points away from the axis (sideways on the page); only the part along the vertical (dashed, “Lifts you”) changes your weight, and the readouts use that part.", fsn.spin_screen(spin=10, sel="mid"), cls="ds-wide-fig"))
    c.append(F("4 · Lift-off, 17×", "A day of 84.5 min: at the equator the spin push equals gravity, so the two arrows are the same length and the takeaway line says so. Nothing has moved yet.", fsn.spin_screen(spin=CRIT), cls="ds-wide-fig"))
    c.append(F("5 · 20×: loose things lift off at the equator", "Past lift-off the band where loose things leave is drawn on the surface (here from 32° S to 32° N), the figures in it float off with a dashed path, and a card says where. 45° N and the pole keep everything. The poles never lose anything.", fsn.spin_screen(spin=20), cls="ds-wide-fig"))
    c.append(F("6 · A different planet", "Gravity strength ¼× and size 2×, spin 3×: lift-off is a day of 7 h 58 min and 3× is exactly that. The planet is drawn larger (compressed: 2× is √2 wider on screen, so it fits), the air stays 100 km, and every number recomputes.", fsn.spin_screen(spin=3.0, mass=.25, size=2.0), cls="ds-wide-fig"))
    c.append("</div>")

    c.append("<h2>A2 · Spin on a phone (375 px)</h2>")
    c.append('<div class="ds-row-f">')
    c.append(F("7 · Phone, today", "Only the chosen place carries its numbers (a compact card, with the leader line to it); the others carry just a name. Text is 12 px or more, arrows 3 px or more, targets 48 px. The key and the takeaway keep their places; the planet sits clear of the sheet.", fsn.spin_screen(phone=True), cls="ds-phone"))
    c.append(F("8 · Phone, 17× at 45° N", "The same drawing at lift-off. The card follows the chosen place.", fsn.spin_screen(spin=CRIT, sel="mid", phone=True), cls="ds-phone"))
    c.append(F("9 · Phone, 20×", "The lift-off band is a short labelled arc beside the card’s numbers; the full sentence is in the panel’s readouts.", fsn.spin_screen(spin=20, phone=True), cls="ds-phone"))
    c.append("</div>")

    c.append("<h2>B · Moving with the Earth</h2>")
    c.append('<div class="ds-row-f">')
    c.append(F("10 · Earth reference (the default)", "Two panes side by side: an aircraft cabin at 900 km/h and the ground at the equator at 1,674 km/h. In the Earth view you ride along, so the drink falls straight into the cup and the ball goes straight up and straight down. The dots are where things were at each moment (here the end of the toss). Nothing plays by itself: “Throw the ball and pour the drink” runs it once, and the Time slider steps through it.", fmv.move_screen("earth"), cls="ds-wide-fig"))
    c.append(F("11 · Space reference", "You float above. The stars are fixed, the cabin and the ground move along (ghost outlines show where they were), and the drink and the ball keep moving along with them, so they land where they should. Sideways distances are squeezed to fit and the pane says so.", fmv.move_screen("space"), cls="ds-wide-fig"))
    c.append(F("12 · Phone, ground, Space", "One pane at a time on a phone, chosen with the “Show” control in the sheet (Both is for wider screens). The labels are shortened; the figures stay in the panel.", fmv.move_screen("space", True, "ground"), cls="ds-phone"))
    c.append(F("13 · Phone, cabin, Earth", "The same on the cabin.", fmv.move_screen("earth", True, "cabin"), cls="ds-phone"))
    c.append("</div>")

    c.append("<h2>C · The air</h2>")
    c.append('<div class="ds-row-f">')
    c.append(F("14 · Real air, the whole height", "A column of air to 100 km on the left, shaded by density, and beside it a graph on the same height axis: air pressure (solid) and density (dashed) against the share of their sea-level value, and gravity (ivory). The pressure is gone by 30 km while gravity is 97% of its surface value at 100 km: that contrast is the picture. A height cursor crosses both; its card lists the three values with line samples in front, so it is also the legend. The ISS (408 km) is named off the top.", fa.air_screen("real"), cls="ds-wide-fig"))
    c.append(F("15 · Real air, the low 20 km", "“Height range” zooms in, so where the pressure halves can be read: ½ at 5.5 km, ¼ at 11 km, ⅛ at 16.4 km, with Mount Everest marked. Everything else is the same.", fa.air_screen("real", h=11.0, zoom=True), cls="ds-wide-fig"))
    c.append(F("16 · Toy air", "A box of air dots (a toy: the dots, the 40 km height and their speeds are made up so the idea is visible, and the stage says so). The dots crowd toward the floor; the bars are how crowded each height is and the dashed curve is what the toy should follow. The dotted line marks where half the air is below. This animates by itself, so a 44 px pause control is on the stage and in the panel.", fa.air_screen("toy"), cls="ds-wide-fig"))
    c.append(F("17 · Toy air, low gravity", "Turn gravity down and the air spreads out, and the part above the box leaves: the chip says how much. The same particles move; nothing jumps.", fa.air_screen("toy", g=.2), cls="ds-wide-fig"))
    c.append(F("18 · Toy air, hot", "Turn the temperature up and the air puffs out higher.", fa.air_screen("toy", T=600), cls="ds-wide-fig"))
    c.append(F("19 · Phone, real air", "The graph keeps its shape on a phone; the cursor card shows two values, the rest are in the sheet.", fa.air_screen("real", phone=True), cls="ds-phone"))
    c.append(F("20 · Phone, toy air, low gravity", "Same as 17.", fa.air_screen("toy", g=.2, phone=True), cls="ds-phone"))
    c.append("</div>")

    c.append("<h2>D · The flat model (neutral; the three states as in rounds 1 and 2)</h2>")
    c.append('<p class="ds-lead">The model selector stays. In the flat model the disc does not turn (Stated, Karan to verify), so there is nothing to fly off; the page shows what the sources state about why things fall and why the air stays, or “This model doesn’t say”. A turning disc is the same “Disc: Stationary | Spinning (what if)” choice as in Spinning air, labelled What if, and it reuses the same arrows: the spin push grows toward the rim. Things fall at 9.8 m/s² is measured, so the arrow is drawn; why is what each model states.</p>')
    c.append('<div class="ds-row-f">')
    c.append(F("21 · Spin, stationary disc", "A slab through the middle of the disc with three places: Centre, Equator ring, Rim (their distances follow the shared Disc scale). The fall arrow is the measured 9.8 m/s². The dashed clay arrow under the slab is what the flat sources state about why (the disc accelerates upward): the Stated chip and the quote are Karan’s; if no source says it, this arrow goes and frame 22 is the result. The cards say “No spin, so no spin push”.", fsn.flat_spin_screen(False), cls="ds-wide-fig"))
    c.append(F("22 · Spin, if no source states why things fall", "The stage notice says “This model doesn’t say”, in words, and the arrow is not drawn.", fsn.flat_spin_screen(False, why="none"), cls="ds-wide-fig"))
    c.append(F("23 · Spin, spinning disc (what if), push magnified", "A standing What if chip. The push grows with distance from the centre: 0, 0.034 m/s² at the Equator ring and 0.068 m/s² at the rim (×50 drawn here). On a flat disc the push is sideways along the ground, not up, so “Lighter by” is 0 and the panel says why.", fsn.flat_spin_screen(True), cls="ds-wide-fig"))
    c.append(F("24 · Moving, stationary disc", "The cabin is the same on both models. The ground pane says the ground does not move in this model, so the ball goes up and down. Reference is disabled with “When nothing turns, Space and Earth are the same view”.", fmv.move_screen("earth", flat=dict(spinning=False)), cls="ds-wide-fig"))
    c.append(F("25 · Moving, turning disc (what if), Space", "The same drawing as on the globe, with the ground’s speed at the Equator ring (the disc’s radius there makes it the same 1,674 km/h) and the direction called “the way the disc turns”. A What if chip stands on the stage.", fmv.move_screen("space", flat=dict(spinning=True)), cls="ds-wide-fig"))
    c.append(F("26 · The air on the flat model", "Pressure and density against height are measured, so they are the same curves. What each model says about why the air stays and about gravity by height is what differs: here no source gives either, so the notice says so and the gravity line is replaced by a dashed “this model doesn’t say” marker. If Karan finds a source that states a reason, that row is Stated with its quote and the notice goes.", fa.air_screen("real", flat=True, why="none"), cls="ds-wide-fig"))
    c.append(F("27 · Phone, flat, spinning disc", "The same sheet and card pattern as the globe.", fsn.flat_spin_screen(True, phone=True), cls="ds-phone"))
    c.append(F("28 · Phone, flat, air", "The stage notice sits above the sheet on a phone.", fa.air_screen("real", flat=True, why="none", phone=True), cls="ds-phone"))
    c.append("</div>")

    c.append("<h2>E · The panel (340 px)</h2>")
    c.append('<div class="ds-row-f">')
    c.append(F("29 · Spin", "Look at (Equator, 45° N, North Pole), Set the spin by (Speed or Length of the day), the three sliders, the magnify toggle, one quiet reset, and the readouts the brief asks for: length of the day, speed of the ground, how much lighter you are (with kilograms of 100), the fraction of weight the spin cancels, and the lift-off day length and where loose things lift off.", pan_spin()))
    c.append(F("30 · Spin, by the length of the day, 45° N at 10×", "The same slider by day length; marks say No spin, Today, Lift-off.", pan_spin(10, "mid", byday=True)))
    c.append(F("31 · Spin, past lift-off", "20×: loose things lift off from 32° S to 32° N, and the readouts say so.", pan_spin(20)))
    c.append(F("32 · Moving with the Earth", "Reference, Show, one primary (Throw the ball and pour the drink), a Time slider, the speeds, and “What you feel” as bars on one linear scale: gravity 9.8, a car pulling away about 3, the Earth’s turn 0.034 (a hairline, which is honest).", panel(acc("move", {"move": fmv.move_panel_body("earth", "both", False)}))))
    c.append("</div>")
    c.append('<div class="ds-row-f">')
    c.append(F("33 · The air, real", "Show, Height range, Height with named places, the readouts, the one-sentence reason, then the bars for why it doesn’t escape (a typical molecule 0.46 km/s against an escape speed of 11.2 km/s) and the link to Spinning air for why the air turns with us.", panel(acc("air", {"air": fa.air_panel_body("real", 11.0, 1.0, 288.15, False)}))))
    c.append(F("34 · The air, toy", "Gravity and Temperature sliders, one primary (Pause the air), and readouts in the toy’s own units, with the real figure beside the one it should match.", panel(acc("air", {"air": fa.air_panel_body("toy", 11.0, .2, 288.15, False)}))))
    c.append(F("35 · Flat model: Spin", "A state block first, then the controls; the parameters the flat model does not use are one line (“Not used by the flat model”), not disabled sliders.", panel(acc("spin", {"spin": fsn.flat_panel_body("rim", False, "stated", False)}, "flat", fm.section("monopole", False)))))
    c.append(F("36 · Flat model: Spin, spinning", "The What if row, the Spin speed slider and the magnify toggle appear.", panel(acc("spin", {"spin": fsn.flat_panel_body("rim", True, "stated", True)}, "flat", fm.section("monopole", False)))))
    c.append("</div>")

    c.append("<h2>Notes for Vikram, Karan, Rohan and Siddharth</h2>")
    c.append(ds.notes([
        ("What is drawn", "Three scenes in one panel: Spin (a side-on slice of the Earth), Moving with the Earth (a cabin and the ground, local views), The air (a column and a graph, or a toy box). The three panel sections are the scene switcher: one is open at a time and the open one is on the stage. The flat model uses the same layouts. Static mock-ups drawn from code; nothing behaves; not tested."),
        ("Arrows to scale", "One scale per picture, chosen so the longest arrow is about 100 px (desktop) or 54 px (phone); the key shows what a bar is worth in m/s². Under 3 px an arrow is a dot and a hairline, never enlarged. “Magnify the spin push (×50)” enlarges only the spin push, dashes and outlines it, and says so on the card and in the key. At 375 px: gravity 3 px, head 8 px, card text 12 px, 48 px targets."),
        ("Figures (fly.py, SAMPLE)", "Spin push ω²R cos φ; the vertical part ω²R cos²φ is what changes weight; gravity GM/R² = 9.798 m/s² (WGS84; the brief’s 9.78 is the measured equatorial value, which already includes the spin, so the two arrows are drawn from the no-spin gravity); at the equator 465.1 m/s, 0.0339 m/s², 0.346% (1/289), 0.346 kg of 100 kg; lift-off day 84.49 min (17.0×); lift-off band edge acos(√(g/ω²R)): 31.8° at 20×; g(100 km) 96.9%, g(408 km) 88.3%; pressure halves at 5.48 km; mean air-molecule speed 459 m/s, escape speed 11.18 km/s. Karan’s core and Siddharth’s oracle decide the real ones."),
        ("Air figures", "US Standard Atmosphere 1976 layer formulas to 86 km (geopotential height); between 86 and 100 km a log-linear join to the table values at 100 km (0.032 Pa, 5.6e-7 kg/m³) that I typed from memory: Karan to check them against the table. Pressure at 11 km geometric comes out at 22,700 Pa (22,632 Pa at 11 km geopotential)."),
        ("Takeaway line", "One serif line on the stage, set by the state: at today’s spin and the equator “At the equator, the spin cancels about 1/290th of your weight”; at lift-off “At this speed the spin cancels all of your weight at the equator”; past it “Loose things at the equator now lift off, up to 32° N and S”; on the poles nothing is cancelled. It follows the sliders and the chosen place."),
        ("Planet size and mass", "The planet is drawn at 150 px × √size, so 2× fits; the air ring is drawn at its true share of the radius (100 km). Mass changes gravity; size changes gravity (1/R²), the ground speed and the lift-off day."),
        ("Moving with the Earth", "Nothing plays by itself: a press runs the toss and the pour once (about 2 s), the Time slider steps through them, and reduced motion shows the end state. Sideways distances are squeezed in the Space view and each pane says so. The toss (9.8 m/s up, 2 s, 4.9 m) and the pour (0.3 s over 0.44 m) are examples, not claims. “What you feel” bars are linear on one scale. A car pulling away at about 3 m/s² is a rounded figure that Karan has to cite."),
        ("The air", "Whole range and Low air (20 km) are one control. The toy samples a fall-off exp(-z/H) with H = kT/(m g) (8.4 km at 288 K, Earth gravity), so the same dots move as the sliders change; air above the 40 km box counts as having left (a toy rule, said on screen); the readouts give H, the half-height (5.8 km against real air’s 5.5 km, because the toy has one temperature), the share that left and escape speed ÷ molecule speed. The box, the dots and the speeds are made up so the idea is visible, and the stage says so. It animates by itself, so it has a pause on the stage and in the panel (WCAG 2.2.2); reduced motion starts it paused."),
        ("Flat model", "Stationary is Stated (Karan to verify and cite); a turning disc is What if. “Things fall at 9.8 m/s²” is measured, so its arrow is drawn on both models. The disc accelerating upward is drawn only as what the sources state, with Karan’s quote; if none, “This model doesn’t say” replaces it. On a turning disc the push is sideways along the ground, so “Lighter by 0%” and the panel says why. Spin push at the Equator ring is the same 0.034 m/s² as the globe’s equator (same ring length) and 0.068 at the rim. At very high spin loose things on the disc would slide outward (the push can exceed friction): not drawn, a question for Vikram."),
        ("Reuse", "Reference Space | Earth, the Disc choice, the three states and chips, the stage notice and the “Not used” line are the existing components. New: the place card on the stage, the arrow key, the takeaway line, the linear bar row and the pause on the stage; all in fly-off.css."),
        ("Questions", "Vikram: (1) is the section-as-scene switch right, or do you want a scene tab row on the stage; (2) a small 3D globe inset is drawn as a still; (3) at high spin should loose objects on the disc slide? Karan: (4) cite Kármán line 100 km, ISS 408 km, airliners about 11 km, balloons 30 km, the car 3 m/s²; (5) the flat sources on stationary, falling and air staying; (6) 9.798 against 9.78 as the gravity arrow. Arjun: (7) the name of the section 2 “Moving with the Earth” is the brief’s; the demo number is 9."),
        ("Neutral", "No claim about which model is right. Labels are “Globe model”, “Flat model”, “What if”, “This model doesn’t say”. Where a number is measured (9.8 m/s² falling, pressure by height) both models show it."),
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
