"""Flat models round 2: what a module says on each map.   python3 flat_states_page.py  ->  ../flat-states.html   (serve the repo root; links ../../src/styles/app.css)

Round 2 design (ARCHITECTURE 6.11, D63, D67; the matrix is src/core/flat-model-support.ts):
  the three honest states of a flat prediction (stated / What if / This model doesn't say), as panel rows, a per-section state block, stage labels and a stage notice,
  then every R2 module on every map the matrix touches: Star trails, Sunrise and sunset, The Moon's face, The lunar eclipse, the title screen.

Numbers: monopole frames reuse the live app's own values (Hervey Bay, as read from the running build). Other maps' numbers are SAMPLES: layout only. Core and the oracle decide the real ones.
Reasons ("why") are the strings in flat-model-support.ts, so wording here is the wording the app carries.
"""
import os

import flat_map_icons as fi
import flat_map_page as fm

ds = fm.ds
uid, frame, notes, panel, plain_section = ds.uid, ds.frame, ds.notes, ds.panel, ds.plain_section
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "flat-states.html")

NONE = "This model doesn’t say"
SUBPOINT = "each body above the ground point that is under it on the globe"


# ------------------------------------------------------------------ parts
def readout(label, val, tone="model-flat", unit="", none=False):
    cls = f"readout tone-{tone}" + (" is-none" if none else "")
    v = NONE if none else val
    return (f'<div class="{cls}" role="group"><span class="tone-dot" aria-hidden="true"></span><span class="readout-label">{label}</span>'
            f'<span class="readout-right"><span class="readout-val">{v}</span><span class="readout-unit">{unit}</span></span></div>')


CHIPS = {"S": '<span class="fm-chip is-stated">Stated</span>', "W": '<span class="fm-chip is-whatif">What if</span>',
         "O": '<span class="fm-chip is-ours">Ours</span>', "D": '<span class="fm-chip is-none">Doesn’t say</span>'}


def state_block(rows, link="What each source covers"):
    """rows: (kind, body, text). One block per section, at the top of its body; one row per body that is not simply stated."""
    li = "".join(f'<li class="fm-state-row">{CHIPS[k]}<span><b>{b}</b> {t}</span></li>' for k, b, t in rows)
    return f'<div class="fm-state" role="group" aria-label="What this map’s sources say here"><ul>{li}</ul><a class="link-quiet fm-more" href="#methods">{link}</a></div>'


def section(key, title, body, open_=True, icon="eye"):
    sid, bid = uid("ps-h"), uid("ps-b")
    ic = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg>'
    head = f'<button class="section-head" type="button" id="{sid}" aria-expanded="{"true" if open_ else "false"}" aria-controls="{bid}">{ic}<span class="section-title">{title}</span>{ds.ICON_CHEV}</button>'
    if not open_:
        return f'<section class="section" data-section="{key}">{head}</section>'
    return f'<section class="section" data-section="{key}">{head}<div class="section-body" id="{bid}" role="region" aria-labelledby="{sid}">{body}</div></section>'


def unused(text):
    """a parameter section whose prediction does not exist on this map: no slider, no greyed control, just the reason (same pattern as Disc scale on the rectangle)"""
    return f'<p class="note fm-unused">{text}</p>'


def pill_row(sel):
    return fm.pill("Flat model · " + fm.MAPS[sel][0])


# ------------------------------------------------------------------ stage schematics
CLUSTER = ('<span class="fm-circ"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l4 6M21 9l-4 6"/></svg></span>'
           '<span class="fm-circ is-flat"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.6"/></svg></span>')
FONT = 'font-family="Geist, sans-serif"'
W_, H_ = 560, 400


def map_svg(sel, up, lit=None):
    """the map only. up = unique id prefix. lit = (x, y, r) draws a lit area (only where the matrix lets it)."""
    cy = 190
    if sel == "monopole":
        cx, r = 280, 118
        s = f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="#131A27" stroke="#E39A68" stroke-width="2.6"/><circle cx="{cx}" cy="{cy}" r="{r // 2}" fill="none" stroke="#F3EEE2" stroke-opacity=".16"/><circle cx="{cx}" cy="{cy}" r="2.8" fill="#F3EEE2"/>'
    elif sel == "bipolar":
        r = 100
        s = "".join(f'<circle cx="{c}" cy="{cy}" r="{r - 1}" fill="#131A27" stroke="#E39A68" stroke-width="2.4"/><circle cx="{c}" cy="{cy}" r="{r // 2}" fill="none" stroke="#F3EEE2" stroke-opacity=".16"/><circle cx="{c}" cy="{cy}" r="2.6" fill="#F3EEE2"/>' for c in (180, 380))
    elif sel == "periodic":
        x0, y0, w, h = 90, 95, 380, 190
        g = "".join(f'<line x1="{x0 + w * i / 6}" y1="{y0}" x2="{x0 + w * i / 6}" y2="{y0 + h}" stroke="#F3EEE2" stroke-opacity=".12"/>' for i in range(1, 6)) + "".join(f'<line x1="{x0}" y1="{y0 + h * i / 4}" x2="{x0 + w}" y2="{y0 + h * i / 4}" stroke="#F3EEE2" stroke-opacity=".12"/>' for i in range(1, 4))
        s = (f'<rect x="{x0}" y="{y0}" width="{w}" height="{h}" rx="3" fill="#131A27"/>{g}<path d="M{x0 + 3} {y0}H{x0 + w - 3}M{x0 + 3} {y0 + h}H{x0 + w - 3}" stroke="#E39A68" stroke-width="2.4" stroke-linecap="round"/>'
             f'<path d="M{x0} {y0 + 4}V{y0 + h - 4}M{x0 + w} {y0 + 4}V{y0 + h - 4}" stroke="#E39A68" stroke-width="2.4" stroke-dasharray="4 4"/>')
    else:
        cx, r = 280, 100
        gl = "".join(f'<line x1="{20 + i * 40}" y1="0" x2="{20 + i * 40}" y2="{H_}" stroke="#F3EEE2" stroke-opacity=".3"/>' for i in range(14)) + "".join(f'<line x1="0" y1="{10 + i * 40}" x2="{W_}" y2="{10 + i * 40}" stroke="#F3EEE2" stroke-opacity=".3"/>' for i in range(9))
        s = (f'<defs><radialGradient id="{up}-g" cx="{cx}" cy="{cy}" r="290" gradientUnits="userSpaceOnUse"><stop offset=".3" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient><mask id="{up}-m"><rect width="{W_}" height="{H_}" fill="url(#{up}-g)"/></mask></defs>'
             f'<g mask="url(#{up}-m)">{gl}</g><circle cx="{cx}" cy="{cy}" r="{r}" fill="#131A27" fill-opacity=".92"/><circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="#E39A68" stroke-width="2" stroke-dasharray="5 5"/><circle cx="{cx}" cy="{cy}" r="2.6" fill="#F3EEE2"/>')
    if lit:
        s += f'<circle cx="{lit[0]}" cy="{lit[1]}" r="{lit[2]}" fill="#F2C56E" fill-opacity=".16" stroke="#F2C56E" stroke-opacity=".5"/>'
    return s


def body_mark(x, y, label, kind, colour="#F2C56E"):
    """a drawn body with its label. what if = dashed ring and a dashed label; stated = solid, plain label"""
    wlab = 7 * len(label) + 20
    dash = ' stroke-dasharray="3 3"' if kind == "whatif" else ""
    ring = f'<circle cx="{x}" cy="{y}" r="9" fill="{colour}" fill-opacity=".25" stroke="{colour}" stroke-width="2"{dash}/>'
    lab = (f'<rect x="{x + 14}" y="{y - 13}" width="{wlab}" height="26" rx="13" fill="#07090D" fill-opacity=".78" stroke="#E39A68" stroke-width="1.2"{dash if kind == "whatif" else ""}/>'
           f'<text x="{x + 24}" y="{y + 4.5}" fill="#F3EEE2" font-size="12" {FONT}>{label}</text>')
    return ring + lab


def place_mark(x, y, label):
    return f'<circle cx="{x}" cy="{y}" r="4.5" fill="#F3EEE2"/><text x="{x - 9}" y="{y + 16}" text-anchor="end" fill="#F3EEE2" font-size="12" {FONT}>{label}</text>'


def stage(sel, parts="", note="", lit=None, extra="", H=H_):
    up = uid("st")
    svg = f'<svg class="fm-stage-svg" viewBox="0 0 {W_} {H}" width="{W_}" height="{H}" aria-hidden="true">{map_svg(sel, up, lit)}{parts}</svg>'
    s = fm.stage(svg, sel, note)
    return s[:-6] + extra + "</div>" if extra else s


def title_stage(sel):
    """the title screen's flat view: the chosen map, and at the bottom left the mute and globe/flat buttons with the standing chip"""
    up = uid("ti")
    svg = f'<svg class="fm-stage-svg" viewBox="0 0 {W_} {H_}" width="{W_}" height="{H_}" aria-hidden="true">{map_svg(sel, up)}</svg>'
    chip = "" if sel == "monopole" else f'<a class="fm-stage-chip" href="#methods"><span class="fm-chip is-whatif">{fm.MAPS[sel][3]}</span></a>'
    return f'<div class="fm-stage" role="img" aria-label="Schematic of the title screen">{svg}<div class="fm-st-top is-title">{CLUSTER}{chip}</div></div>'


def notice(*items):
    """the one stage notice: a Doesn't say chip, then what is not drawn and why. one notice per stage, however many bodies."""
    return f'<span class="fm-chip is-none">Doesn’t say</span><span>{" ".join(items)}</span>'


# ------------------------------------------------------------------ frames
def build():
    c = []
    A = "Hervey Bay"
    # --- A: the parts
    c.append("<h2>A · The three states, and where each one shows</h2>")
    c.append('<p class="ds-lead">A flat prediction is always in one of three states, and the words never change: <b>stated</b> (a source gives the rule: shown as now, no label), <b>What if</b> (no source gives it, one sensible construction exists: shown and labelled), <b>This model doesn’t say</b> (no number, nothing drawn). The globe side is never affected. Four places carry the state, and every module uses the same four.</p>')
    c.append('<div class="ds-row-f">')
    demo = (readout("Flat: sun now", "20.4° up", unit="bearing 36°") + readout("Flat: light arrives", "", none=True) + readout("Flat: daylight", "", none=True))
    blk = state_block([("W", "Sun’s position:", "no source gives it. Shown as " + SUBPOINT + ". Our construction, not the model’s claim."),
                       ("D", "Where the light reaches:", "no source gives a lit area, so there are no light or daylight times.")])
    c.append(frame("1 · In a panel: rows and one state block", "Rows keep their place and label. A row that is not stated says “This model doesn’t say” where the number was, in the same type but quieter, with a hollow dot. One state block sits at the top of the section and says, once, which bodies are What if or Doesn’t say and why. No chip repeated on every row.", panel("Sunrise and sunset", section("predict", "What each model predicts", blk + demo)), 340))
    c.append(frame("2 · The four chips", "Always words, never colour alone. Dashed outline = a construction of ours. Solid thin outline = a stated rule. Dotted = the part of a stated rule that is ours (a height, a scale). Plain outline = nothing to show.", '<div class="fm-chiprow">' + "".join(CHIPS[k] for k in "SWOD") + "</div>", 360, "ds-small"))
    c.append(frame("3 · On the stage: label, notice, chip", "A What if body keeps a dashed ring and a dashed label with the words “what if”. A body the model doesn’t cover is not drawn at all, and one notice at the bottom lists everything missing, once. The standing layout chip (D67) stays beside the model pill.", stage("periodic", body_mark(250, 150, "Sun · what if", "whatif") + place_mark(330, 210, A), notice("Where the light reaches: this model doesn’t say, so no lit area or terminator is drawn.")), 560))
    c.append("</div>")

    # --- B: star trails
    c.append("<h2>B · Star trails</h2>")
    c.append('<div class="ds-row-f">')
    mono = readout("Globe model predicts", "pole 25.3° up, due south", "model-globe") + readout("Flat model predicts", "centre 31.5° up, north") + readout("Polaris altitude", "globe −25° · flat 32°", "default") + readout("Sigma Octantis altitude", "globe 25° · flat 2°", "default")
    c.append(frame("4 · Monopole", "Unchanged. Stated: nothing is added.", panel("Star trails", section("predict", "What each model predicts", mono)), 340))
    bi = (state_block([("S", "The two centres:", "the stars of the north turn about the north centre, those of the south about the south centre."), ("O", "The stars’ height:", "no source gives one. 5,000 km, set in Flat model: star dome.")])
          + readout("Globe model predicts", "pole 25.3° up, due south", "model-globe") + readout("Flat: north centre", "32° up, north") + readout("Flat: south centre", "14° up, south"))
    c.append(frame("5 · Bi-polar", "Stated for the centres, so the numbers show as now. Matrix D63: the part that is ours (the height) gets its own “Ours” line, not a What if chip on the whole thing. SAMPLE numbers.", panel("Star trails", section("predict", "What each model predicts", bi)), 340))
    pm = (state_block([("W", "Star paths:", "no source says how the stars move on this map. Shown as " + SUBPOINT + ", which gives straight lines of equal declination. Our construction, not the model’s claim.")])
          + readout("Globe model predicts", "pole 25.3° up, due south", "model-globe") + readout("Flat model predicts", "paths run east to west, 0° tilt") )
    c.append(frame("6 · Pac-Man rectangle (and plane)", "What if. The stage keeps the standing “What if: periodic rectangle” chip (D67). Nothing says “doesn’t say” here: the matrix has a sensible construction for the rectangle and the plane, so I used it rather than the brief’s default. SAMPLE text.", panel("Star trails", section("predict", "What each model predicts", pm)), 340))
    c.append("</div>")

    # --- C: sunrise and sunset
    c.append("<h2>C · Sunrise and sunset</h2>")
    c.append('<div class="ds-row-f">')
    live = [("Flat: light arrives", "07:16"), ("Flat: light leaves", "16:17"), ("Flat: daylight", "9 h 01 min"), ("Flat: sun now", "20.4° up, bearing 36°, 0.21° wide, 13,873 km away"), ("Flat: place is", "outside the light"), ("Flat sun, as stated", "4,828 km up, 51.5 km wide, lights 14,153 km")]
    glob = [("Globe: sunrise", "04:55"), ("Globe: sunset", "18:38"), ("Globe: daylight", "13 h 43 min"), ("Globe: sun now", "-4.1° up, bearing 118°")]
    g_html = "".join(readout(a, b, "model-globe") for a, b in glob)
    c.append(frame("7 · Monopole", "As the live app. The lit circle’s radius is already labelled an assumption in “Flat model: the sun” (Light radius), which is where the matrix’s What if for it lives, so nothing new shows by default. Values are the live build’s.", panel("Sunrise and sunset", section("predict", "What each model predicts", g_html + "".join(readout(a, b) for a, b in live))), 340))
    pbody = state_block([("W", "The Sun’s position:", "no source gives its hour-by-hour path on this map. Shown as " + SUBPOINT + ". Our construction, not the model’s claim."),
                         ("D", "Where the light reaches:", "no source gives a lit area, so there are no light or daylight times here.")])
    prow = (readout("Flat: light arrives", "", none=True) + readout("Flat: light leaves", "", none=True) + readout("Flat: daylight", "", none=True) + readout("Flat: sun now", "20.4° up, bearing 36°", unit="") + readout("Flat: place is", "", none=True))
    c.append(frame("8 · Pac-Man rectangle (and plane)", "The Sun is What if, so its position shows. The lit area is Doesn’t say, so every row that needs it says so. SAMPLE numbers except the globe’s.", panel("Sunrise and sunset", section("predict", "What each model predicts", pbody + g_html + prow)), 340))
    bbody = state_block([("D", "The Sun:", "the sources say it goes round each centre for six months, but give no rule for where it is hour by hour."), ("D", "Where the light reaches:", "the wiki gives a figure-eight light area at the equinox only.")])
    brow = "".join(readout(a, "", none=True) for a in ["Flat: light arrives", "Flat: light leaves", "Flat: daylight", "Flat: sun now", "Flat: place is"])
    c.append(frame("9 · Bi-polar", "Nothing flat is predicted, so every flat row says so and the block gives the reasons, quoted from the same strings the app carries. The globe rows are untouched.", panel("Sunrise and sunset", section("predict", "What each model predicts", bbody + g_html + brow)), 340))
    c.append("</div>")
    c.append('<div class="ds-row-f">')
    c.append(frame("10 · Stage: Pac-Man rectangle", "The Sun is drawn as a What if (dashed ring, dashed label). The map is drawn evenly: no day/night shading, no “Terminator” label, because no lit area exists on this map. One notice says so.", stage("periodic", body_mark(300, 160, "Sun · what if", "whatif") + place_mark(210, 205, A), notice("Where the light reaches: this model doesn’t say, so no lit area or terminator is drawn.")), 560))
    c.append(frame("11 · Stage: bi-polar", "No Sun, no shading. The places still show, so the map can be read. One notice names both bodies.", stage("bipolar", place_mark(380, 210, A), notice("The Sun and where its light reaches: this model doesn’t say, so neither is drawn.")), 560))
    c.append("</div>")
    c.append('<div class="ds-row-f">')
    sz = readout("Observed", "about 0.53°", "observed") + readout("Globe model, now", "0.54°", "model-globe") + readout("Flat model, now", "", none=True) + readout("Flat model, while lit today", "", none=True)
    c.append(frame("12 · “How big the sun looks”, bi-polar", "The same row rule everywhere: a flat row that needs a body the map doesn’t cover says so. Observed and the globe stay.", panel("Sunrise and sunset", section("sun-size", "How big the sun looks", sz)), 340))
    c.append(frame("13 · “Flat model: the sun”, bi-polar", "Parameters that would feed a prediction that doesn’t exist: the sliders are removed, not greyed out, and the reason is one line. Pac-Man keeps Sun height and diameter (they feed the What if Sun) and drops Light radius.", panel("Sunrise and sunset", section("parameters", "Flat model: the sun", unused("Not used by the Bi-polar map: no source gives the Sun’s hour-by-hour path or a lit area, so there is nothing to adjust. Your settings are kept for the other maps."))), 340))
    c.append("</div>")

    # --- D: moon face
    c.append("<h2>D · The Moon’s face</h2>")
    c.append('<div class="ds-row-f">')
    mrow = "".join([readout("Globe: tilt of the face", "−21.2°", "model-globe"), readout("Flat: tilt of the face", "", none=True), readout("Globe: Moon is", "5.5° above the horizon", "model-globe"), readout("Flat: Moon is", "37.9° above the horizon"), readout("Globe: size now", "0.55°", "model-globe"), readout("Flat: size now", "0.38°"), readout("Observed", "about 0.53°", "observed"), readout("Flat: face turned away by", "", none=True)])
    mb = state_block([("W", "The Moon’s position:", "no source gives it on this map. Shown as " + SUBPOINT + ". Our construction, not the model’s claim."), ("D", "The Moon’s face:", "no source says which face an observer sees on this map, so no tilt or turn is shown.")])
    c.append(frame("14 · Pac-Man rectangle (and plane)", "Position What if; face Doesn’t say. Tilt and “face turned away” rows say so. SAMPLE numbers except the globe’s and the observed.", panel("The Moon’s face", section("predict", "What each model predicts", mb + mrow)), 340))
    bb = state_block([("D", "The Moon:", "the sources say only that the same explanation applies to the Moon, with different periods and altitudes."), ("D", "The Moon’s face:", "no source places the Moon on this map.")])
    brow2 = "".join([readout("Globe: tilt of the face", "−21.2°", "model-globe"), readout("Flat: tilt of the face", "", none=True), readout("Globe: Moon is", "5.5° above the horizon", "model-globe"), readout("Flat: Moon is", "", none=True), readout("Globe: size now", "0.55°", "model-globe"), readout("Flat: size now", "", none=True), readout("Observed", "about 0.53°", "observed")])
    c.append(frame("15 · Bi-polar", "Nothing flat for the Moon at all.", panel("The Moon’s face", section("predict", "What each model predicts", bb + brow2)), 340))
    lock = section("scale", "Scale and face", unused("Not used by this map: no source gives the Moon’s face here, so there is nothing to lock. The lock is a What if made for the monopole’s centre, which this map doesn’t have. Wilson mode still works."))
    c.append(frame("16 · “Scale and face”, Pac-Man and bi-polar", "The “Lock the Moon’s face to a place” option turns the face toward a chosen place using the monopole’s centre. Question for Vikram: if you want it on the rectangle, it needs its own rule; until then it is replaced by this line. Wilson mode (a texture) stays.", panel("The Moon’s face", lock), 340))
    c.append("</div>")
    inset_none = ('<div class="fm-inset-none" role="group" aria-label="The Moon’s face on this map"><span class="fm-inset-title">The Moon’s face</span><strong>This model doesn’t say</strong><small>Which face an observer sees on this map.</small></div>')
    c.append('<div class="ds-row-f">')
    c.append(frame("17 · Stage: the face inset, Pac-Man", "The inset keeps its size and place (bottom left) so nothing jumps. Where the Moon’s picture and “Your up” were, the card says it doesn’t say. The Moon itself is on the map as a What if.", stage("periodic", body_mark(310, 150, "Moon · what if", "whatif") + place_mark(210, 205, "London"), "", extra=inset_none), 560))
    c.append(frame("18 · Stage: bi-polar", "No Moon on the map, an inset that says so, and one notice.", stage("bipolar", place_mark(380, 215, "London"), notice("The Moon and its face: this model doesn’t say, so neither is drawn."), extra=inset_none), 560))
    c.append("</div>")

    # --- E: eclipse
    c.append("<h2>E · The lunar eclipse</h2>")
    c.append('<div class="ds-row-f">')
    eb_m = state_block([("D", "The Earth’s shadow:", "the sources state no shadow geometry for an eclipse, so no stage, magnitude or duration is shown for the flat model. NASA’s published contact times stay in the clock and in Contact times.")])
    eb_p = state_block([("W", "Sun and Moon positions:", "shown as " + SUBPOINT + ". Our construction, not the model’s claim."), ("D", "The Earth’s shadow:", "the sources state no shadow geometry for an eclipse.")])
    eb_b = state_block([("D", "The Sun and the Moon:", "no source gives their positions on this map."), ("D", "The Earth’s shadow:", "the sources state no shadow geometry for an eclipse.")])
    pri = "<p class=\"note\">The Flat Earth Wiki lists two proposed mechanisms for a lunar eclipse: Electromagnetic Acceleration, and an unseen Shadow Object. It does not choose between them.</p>"
    c.append(frame("19 · Monopole", "Today’s sentence “The flat model’s sources give no stage, magnitude or duration…” becomes this block, in the same words, so the app says it one way everywhere. It already exists as text; only its form changes.", panel("The lunar eclipse", section("ec-flat", "The flat model", eb_m + pri)), 340))
    c.append(frame("20 · Pac-Man rectangle (and plane)", "Positions What if, shadow Doesn’t say. Because the section is folded by default, it opens by itself on any map but the monopole (once; the user can fold it).", panel("The lunar eclipse", section("ec-flat", "The flat model", eb_p + pri)), 340))
    c.append(frame("21 · Bi-polar", "Neither body, and no shadow.", panel("The lunar eclipse", section("ec-flat", "The flat model", eb_b + pri)), 340))
    c.append("</div>")
    c.append('<div class="ds-row-f">')
    c.append(frame("22 · Stage: Pac-Man", "The Sun and the Moon are marked What if. The shadow isn’t drawn, so the Moon is plain and the notice says why. The three Moon tiles (one per observer) stay as they are: their pictures are NASA’s, not the flat model’s.", stage("periodic", body_mark(220, 150, "Sun · what if", "whatif") + body_mark(360, 215, "Moon · what if", "whatif", "#C9D3E3"), notice("The Earth’s shadow on the Moon: this model doesn’t say, so none is drawn.")), 560))
    c.append(frame("23 · Stage: bi-polar", "Neither body is drawn. One notice names all three.", stage("bipolar", "", notice("The Sun, the Moon and the Earth’s shadow: this model doesn’t say, so none is drawn.")), 560))
    c.append("</div>")

    # --- F: title
    c.append("<h2>F · The title screen</h2>")
    c.append('<div class="ds-row-f">')
    for i, sel in enumerate(fi.MAPS):
        chip = "" if sel == "monopole" else f'<a class="fm-stage-chip" href="#methods"><span class="fm-chip is-whatif">{fm.MAPS[sel][3]}</span></a>'
        c.append(frame(f"{24 + i} · Title, {fm.MAPS[sel][0]}", "The monopole shows nothing extra." if sel == "monopole" else "The flat view shows the map you chose and the same standing What if chip (D67), beside the globe/flat button. It shows only while the flat view is on.", f'<div class="fm-title-bar">{CLUSTER}{chip}</div>', 420, "ds-small"))
    c.append("</div>")
    c.append('<div class="ds-row-f">')
    c.append(frame("28 · Title, flat view, Pac-Man", "The full composition: the chosen map where the disc is now, and the chip at the bottom left. Schematic.", title_stage("periodic"), 560))
    c.append("</div>")

    # --- G: elsewhere
    c.append("<h2>G · Elsewhere a flat number appears</h2>")
    c.append('<div class="ds-row-f">')
    cap = ('<div class="fm-cap"><p>At the time and place of this photo:</p><p><span class="fl-tone fl-tone-globe"><i class="tone-dot"></i>Globe model predicts</span> the Moon 5.5° above the horizon.</p>'
           f'<p><span class="fl-tone fl-tone-flat"><i class="tone-dot"></i>Flat model</span>: {NONE}.</p></div>')
    c.append(frame("29 · Photo caption", "“What cameras record” and the photo viewer print a flat prediction in a sentence. Same rule: the flat part becomes “This model doesn’t say”, never an empty gap. A What if figure is followed by “(what if)”. Text only; no chip in running text.", cap, 340, "ds-small"))
    ph = readout("Globe model predicts", "pole 25.3° up, due south", "model-globe") + readout("Flat model predicts", "", none=True)
    c.append(frame("30 · Phone (359 px)", "The block and the rows hold at 359 px: the chip column stays 84 px, the text wraps. Nothing scrolls sideways.", panel("Sunrise and sunset", section("predict", "What each model predicts", bbody + ph), 359, True), 375, "ds-phone"))
    c.append("</div>")

    # --- notes
    c.append("<h2>Notes for Rohan, Vikram and Karan</h2>")
    c.append(notes([
        ("For Arjun: the brief vs the matrix", "The brief says Pac-Man and plane show “This model doesn’t say” for Star trails unless the matrix has a sensible What if. It does (the sub-point rule), so Star trails shows What if on those maps. “Doesn’t say” appears on: Sunrise and sunset (bi-polar: Sun and lit area; Pac-Man and plane: lit area), Moon face (bi-polar: Moon and face; Pac-Man and plane: face), eclipse (bi-polar: all; Pac-Man and plane: shadow; monopole: shadow, as now). Bi-polar Star trails is stated for the two centres, with the height marked Ours (the brief said What if for the whole thing; the code says stated with one part ours, and I followed the code)."),
        ("Source of truth", "Every reason string is the `why` in src/core/flat-model-support.ts; every What if label is its `label`. Nothing here is typed separately, so changing a cell changes the app and the page together. A module asks flatSupportForModule(model, moduleId) and renders rows from the answer."),
        ("Four places carry the state", "(1) The readout row: a not-stated row says “This model doesn’t say” in .readout-val (class `is-none`: quieter type, hollow dot in the flat colour); a What if or stated row is unchanged. (2) One .fm-state block at the top of the section body, one row per body that is not simply stated: chip, bold body name, reason. (3) The stage: What if bodies keep a dashed ring and a dashed label with the words “what if”; bodies that don’t exist are not drawn. (4) One stage notice (.fm-st-note from round 1) listing everything not drawn, once."),
        ("Chips", "Stated (thin outline), What if (dashed Clay), Ours (dotted, grey), Doesn’t say (plain, grey). Chip column in .fm-state-row is 84 px wide so the text aligns across rows. “Ours” is for the part of a stated rule we supply (a height, a scale); it is not a What if because the stated part is stated."),
        ("Parameter sections", "A section whose sliders feed a prediction that doesn’t exist on this map is replaced by one line (“Not used by the … map: …”). No disabled sliders: a disabled control invites the question why. Settings are kept, so switching back restores them. Same pattern as Disc scale on the rectangle."),
        ("Moon lock", "Question for Vikram: “Lock the Moon’s face to a place” uses the monopole’s centre. On Pac-Man and the plane the matrix says the face is Doesn’t say, so I replaced the lock with the same line. If the lock should work there it needs its own rule."),
        ("The eclipse section", "The eclipse screen has no “What each model predicts” section, so its block goes at the top of “The flat model”, which opens by itself on any map but the monopole. That section already carried the sentence about stage, magnitude and duration; the block replaces it in the same words."),
        ("Title screen", "No new section: the chip sits beside the globe/flat button (bottom left), the same element as the stage chip, shown only while the flat view is on. The monopole shows nothing."),
        ("Phones", "Same components. The block is a one-column list; the chip column stays 84 px; the stage notice wraps. The Moon inset card keeps the inset’s size. Frame 30 is 359 px."),
        ("Sample numbers", "Monopole values are read from the running build (Hervey Bay). Values on other maps are SAMPLES for layout; core and Siddharth’s oracle decide them."),
        ("Not built, not tested", "Static mock-ups on the live CSS plus the schematic stages. No behaviour was exercised."),
    ]))
    body = "\n".join(c)
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=1600"><title>What each map says · Parallax design</title>
<link rel="stylesheet" href="../../src/styles/app.css"><link rel="stylesheet" href="../../src/demos/flights/flights.css"><link rel="stylesheet" href="disc-scale.css"><link rel="stylesheet" href="flat-map.css"><link rel="stylesheet" href="flat-states.css"></head>
<body class="ds-body"><div class="ds-page"><h1>What each map says (round 2)</h1>
<p class="ds-lead">Design for Flat models round 2 (ARCHITECTURE 6.11, D63, D67): how Star trails, Sunrise and sunset, the Moon’s face, the lunar eclipse and the title screen show a flat prediction that is stated, a What if, or “This model doesn’t say”. Mock-ups on the live app’s CSS; monopole values are read from the running build.</p>
{body}
</div></body></html>
"""


if __name__ == "__main__":
    with open(OUT, "w") as fh:
        fh.write(build())
    print("ok", OUT)
