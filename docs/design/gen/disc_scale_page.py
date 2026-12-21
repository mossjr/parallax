"""Disc scale (assumed): the one shared control, as mock-ups.

Run:  python3 disc_scale_page.py   -> ../disc-scale.html  (links ../../src/styles/app.css, so serve the repo root, not docs/design)

Maths (the same as core/flights.ts matchScale, restated so the readouts here come from one place):
  c0 = 90 deg - match latitude;  k = sin(c0) / c0   (k = 1 at the pole, 2/pi at the equator)
  disc radius        = k * pi * R
  equator ring       = 2 pi * (k * pi/2 * R) = k * pi^2 * R      (the globe's equator: 2 pi R)
  north-south        = k times true
  east-west at colatitude c  = k * c / sin(c) times true          (1 at the matching latitude)
R = 6371.0088 km (the app's Earth radius). Every figure below is computed here, not typed in; Karan's tests are the oracle.
"""
import math
import os

R = 6371.0088
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "disc-scale.html")
LAT_MAX, LAT_MIN = 90.0, -75.0          # the range Arjun set
PLACE = ("Brisbane", -27.5)               # an example observer; every demo with an observer uses its own
DEFAULT_LAT = 90.0                        # the shared default match latitude; flat_map_page.py sets 0 (Kyle's D58, built on main 3cf3a69)


def k_of(lat):
    c0 = math.radians(90.0 - lat)
    return 1.0 if c0 == 0 else math.sin(c0) / c0


def ew(lat_match, lat_place):
    """east-west stretch at a place, for a disc matched at lat_match"""
    c = math.radians(90.0 - lat_place)
    if c < 1e-9:
        return k_of(lat_match)
    return k_of(lat_match) * c / math.sin(c)


def km(v):
    return f"{round(v):,} km"


def facts(lat, place=PLACE):
    k = k_of(lat)
    d = {"k": k, "radius": k * math.pi * R, "ring": k * math.pi ** 2 * R, "globe_ring": 2 * math.pi * R, "ns": k}
    if place:
        d["ew"] = ew(lat, place[1])
    return d


def lat_text(lat):
    if lat >= 89.95:
        return "90° N (North Pole)"
    if abs(lat) < 0.05:
        return "0° (Equator)"
    return f"{abs(round(lat))}° {'N' if lat > 0 else 'S'}"


def name_text(lat):
    """short name for the collapsed header, the model pill and the Settings readout"""
    if lat >= 89.95:
        return "North Pole"
    if abs(lat) < 0.05:
        return "Equator"
    return f"{abs(round(lat))}° {'N' if lat > 0 else 'S'}"


def pos(lat):
    """position along the track, 0 = left. Left is the North Pole (the disc's centre), right is 75 deg S (towards the rim), as Flights already draws it."""
    return (LAT_MAX - lat) / (LAT_MAX - LAT_MIN)


MARKS = [(90, "N Pole", "North Pole · scale 1"), (45, "45° N", "45° N"), (0, "Equator", "Equator · scale 0.637 (default)"), (-45, "45° S", "45° S"), (-75, "75° S", "75° S (the limit)")]

ICON_ORBIT = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 12.5a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4Z"></path><path d="M4.2 15.5C2.8 13 3.4 9.4 6.6 6.4c3.6-3.4 8.6-4 11-1.6s1.8 7.4-1.8 10.8c-3.4 3.2-7.4 4-9.8 2.4"></path></svg>'
ICON_CHEV = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 9.5l6 6 6-6"></path></svg>'
ICON_BACK = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>'

HINT = ("An assumption you set: no flat-model source states how big the disc is. "
        "Match latitude is where east–west distances on the disc equal the globe's.")
FOOT = "× 1 is the globe's distance. Heights and sizes stay in km as stated; only the map scales."

_n = [0]


def uid(p):
    _n[0] += 1
    return f"{p}-{_n[0]}"


def disc_preview(lat, size=84):
    """A small plan view: the disc at this scale (filled), the default disc (outline), the equator ring (dashed) and the matching ring (red).
    The default disc is always drawn at the same size, so the change in scale reads at a glance."""
    k = k_of(lat)
    c0 = math.radians(90.0 - lat)
    s = size / 2.0
    full = s - 2
    r = full * k
    eq = full * k * 0.5
    match = full * k * c0 / math.pi
    parts = [f'<circle cx="{s}" cy="{s}" r="{full:.1f}" fill="none" stroke="var(--line-3)" stroke-width="1" stroke-dasharray="2 3"/>',
             f'<circle cx="{s}" cy="{s}" r="{r:.1f}" fill="#131A27" stroke="var(--model-flat)" stroke-width="1.6"/>',
             f'<circle cx="{s}" cy="{s}" r="{eq:.1f}" fill="none" stroke="var(--ivory-300)" stroke-opacity=".55" stroke-width="1" stroke-dasharray="2 2"/>']
    if match > 1.2:
        parts.append(f'<circle cx="{s}" cy="{s}" r="{match:.1f}" fill="none" stroke="#EE4E5E" stroke-width="1.6"/>')
    parts.append(f'<circle cx="{s}" cy="{s}" r="1.8" fill="var(--ivory-100)"/>')
    return (f'<svg class="ds-prev" width="{size}" height="{size}" viewBox="0 0 {size} {size}" role="img" '
            f'aria-label="The disc at this scale, drawn inside the default disc (dotted). Radius {km(k * math.pi * R)}.">{"".join(parts)}</svg>')


def slider(lat, label="Match latitude", focus=None):
    p = pos(lat)
    sid, hid = uid("sl"), uid("hint")
    on = None
    for v, _, _ in MARKS:
        if abs(v - lat) < 0.6:
            on = v
    ticks = []
    for i, (v, text, detail) in enumerate(MARKS):
        cls = "slider-tick"
        if v == 90:
            cls += " is-first"
        if v == DEFAULT_LAT:
            cls += " is-emph"
        if v == -75:
            cls += " is-last"
        if on == v:
            cls += " is-on"
        if focus == v:
            cls += " is-kbd"
        ticks.append(f'<button class="{cls}" type="button" title="{detail}" aria-label="{detail}" style="--p:{pos(v):.4f}"><span class="slider-tick-text">{text}</span></button>')
    return (f'<div class="field"><label class="field-label" for="{sid}"><span>{label}</span><output class="slider-out" for="{sid}">{lat_text(lat)}</output></label>'
            f'<div class="slider-marked" aria-describedby="{hid}"><input class="slider" type="range" id="{sid}" min="0" max="1000" step="1" value="{round(p * 1000)}" '
            f'aria-valuetext="{lat_text(lat)}" style="--fill:{p * 100:.3f}%"><div class="slider-ticks" role="group" aria-label="{label} presets">{"".join(ticks)}</div></div>'
            f'<p class="hint" id="{hid}">{HINT} <a class="link-quiet" href="#methods">Methods: disc scale</a></p></div>')


LIT_KM = 14153.0  # the lit circle at the North Pole scale (D57: 14,153 km x k), Vikram's ARCHITECTURE 6.10.1 table


def facts_card(lat, place=PLACE, wide=False, extra="", lit=False):
    f = facts(lat, place)
    k = f["k"]
    rows = [("Disc radius", km(f["radius"]), ""),
            ("Equator ring", km(f["ring"]), f"globe {km(f['globe_ring'])[:-3]}"),
            ("North–south", f"× {f['ns']:.2f}", ""),
            ]
    if place:
        rows.append(("East–west at your place", f"× {f['ew']:.2f}", ""))
    if lit:
        rows.append(("Lit circle", km(LIT_KM * k), "on this disc"))
    dl = "".join(f'<div class="ds-row"><dt>{a}</dt><dd>{b}{f"<small>{c}</small>" if c else ""}</dd></div>' for a, b, c in rows)
    dl += extra
    body = f'<dl class="ds-facts">{dl}</dl>'
    if wide:
        body = f'<div class="ds-wide">{disc_preview(lat)}{body}</div>'
    return f'<div class="ds-card" role="group" aria-label="Disc at this scale">{body}<p class="ds-foot">{FOOT}</p></div>'


def reset_btn(lat, start=90, chosen=None):
    """Reset sets the shared value back to 'never chosen' (D58): each demo then starts from its own point. The label names this screen's starting point."""
    if chosen is None:
        chosen = abs(lat - start) > 0.05
    name = "North Pole" if start >= 89.95 else "Equator"
    return (f'<div class="field"><button class="btn btn-secondary ds-reset" type="button"{"" if chosen else " disabled"}><span>Back to the {name}</span></button></div>')


def section(lat, open_=True, place=PLACE, flights=False, wide=False, start=90, chosen=None, lit=False, lit_slider=False):
    sid, bid = uid("ps-h"), uid("ps-b")
    changed = abs(lat - DEFAULT_LAT) > 0.05      # "changed" means: not the shared default (D58 as decided: the Equator; this page was drawn when it was the North Pole)
    val = f'<span class="section-value is-changed">{name_text(lat)}</span>' if changed else ""
    head = (f'<button class="section-head" type="button" id="{sid}" aria-expanded="{"true" if open_ else "false"}" aria-controls="{bid}">{ICON_ORBIT}'
            f'<span class="section-title">Disc scale (assumed)</span>{val}{ICON_CHEV}</button>')
    if not open_:
        return f'<section class="section" data-section="disc-scale">{head}</section>'
    extra = ""
    if flights:
        # Flights draws the matching circle (the red ring) so it keeps its one extra row
        extra = f'<div class="ds-row"><dt>Matching circle</dt><dd>{km(2 * math.pi * R * math.cos(math.radians(lat)))}<small>both models</small></dd></div>'
    body = (f'<div class="section-body" id="{bid}" role="region" aria-labelledby="{sid}">'
            f'<p class="ds-only">Used by the flat model only. The globe model does not depend on it.</p>'
            f'{slider(lat)}{facts_card(lat, None if flights else place, wide, extra, lit)}{reset_btn(lat, start, chosen)}</div>')
    return f'<section class="section" data-section="disc-scale">{head}{body}</section>'


def lit_slider(lat):
    """The existing 'Lit circle radius' slider, unchanged in range (6,000 to 20,000 km, meaning 'at the North Pole scale'), with one new line that prints the radius on this disc (D57)."""
    sid = uid("sl")
    v = 14153
    p = (v - 6000) / (20000 - 6000) * 100
    k = k_of(lat)
    return ('<section class="section"><button class="section-head" type="button" aria-expanded="true">'
            f'{ICON_ORBIT}<span class="section-title">Model parameters</span>{ICON_CHEV}</button><div class="section-body">'
            f'<div class="field"><label class="field-label" for="{sid}"><span>Lit circle radius</span><output class="slider-out" for="{sid}">{km(v)}</output></label>'
            f'<input class="slider" type="range" id="{sid}" min="6000" max="20000" step="1" value="{v}" style="--fill:{p:.2f}%">'
            f'<p class="hint ds-onthis">At the North Pole scale. On this disc: <b>{km(v * k)}</b>.</p></div></div></section>')


def plain_section(title, icon="eye"):
    sid = uid("ph")
    ic = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg>'
    return f'<section class="section"><button class="section-head" type="button" id="{sid}" aria-expanded="false">{ic}<span class="section-title">{title}</span>{ICON_CHEV}</button></section>'


def panel(title, inner, w=340, phone=False):
    cls = "panel glass ds-panel" + (" is-phone" if phone else "")
    return (f'<aside class="{cls}" style="width:{w}px"><header class="panel-head"><h2 class="panel-title">{title}</h2></header>'
            f'<div class="panel-body">{inner}</div></aside>')


def pill(text, tag=None):
    t = f'<span class="ds-pilltag">Disc scale: {tag}</span>' if tag else ""
    return f'<div class="chip ds-pill"><span class="ds-dot"></span>{text}{t}</div>'


# ----------------------------------------------------------------------- Settings sheet
VIEW_ROWS = """<div class="st-row"><div class="st-label"><span class="st-name">Map style</span><span class="st-hint">Line art is a drawn outline. Satellite is a NASA photograph, the same on both models.</span></div><div class="st-ctl"><div class="seg st-seg" role="radiogroup" style="--n:2"><button class="seg-opt" type="button" role="radio" aria-checked="true">Line art</button><button class="seg-opt" type="button" role="radio" aria-checked="false">Satellite</button></div></div></div>
<div class="st-row"><div class="st-label"><span class="st-name">Labels</span><span class="st-hint">Names for stars, the Sun, the Moon and the poles. Each demo's own switches still work.</span></div><div class="st-ctl"><div class="seg st-seg" role="radiogroup" style="--n:2"><button class="seg-opt" type="button" role="radio" aria-checked="true">On</button><button class="seg-opt" type="button" role="radio" aria-checked="false">Off</button></div></div></div>"""


def settings_row(lat, w=560, chosen=True):
    """chosen=False is the stored value null (never moved): each demo uses its own starting point (North Pole, or the Equator in Flight paths)."""
    p = pos(lat)
    marks = "".join(f'<button class="st-mark{" is-on" if chosen and abs(v - lat) < 0.6 else ""}" type="button" style="left:{pos(v) * 100:.2f}%" title="{d}" aria-label="{d}">{t}</button>' for v, t, d in MARKS)
    rid = uid("st-r")
    if chosen:
        read = f"Match latitude {lat_text(lat)}"
        card = facts_card(lat, None, wide=True)
        cls = ""
    else:
        read = "Not set: each demo uses its own starting point"
        card = ('<div class="ds-card"><p class="ds-unset">The North Pole in every demo except Flight paths, which starts at the Equator. '
                'Move the slider to use one scale everywhere.</p></div>')
        cls = " is-unset"
    return (f'<div class="st-row is-stacked ds-row-st{cls}"><div class="st-label"><span class="ds-st-top"><span class="st-name" id="{rid}">Disc scale (assumed)</span>'
            f'<button class="ds-link" type="button"{"" if chosen else " disabled"}>Back to each demo\'s start</button></span>'
            f'<span class="st-hint">{HINT} The same setting as the Disc scale control in each demo.</span></div>'
            f'<div class="st-lens"><input class="st-range" type="range" min="0" max="1000" step="1" value="{round(p * 1000)}" aria-labelledby="{rid}" aria-valuetext="{read}" style="--v:{p * 100:.2f}%">'
            f'<div class="st-marks">{marks}</div><output class="st-val st-lens-read">{read}</output></div>'
            f'{card}</div>')


def settings_sheet(lat, w=560, phone=False, chosen=True):
    return (f'<div class="glass st-sheet ds-sheet" style="width:{w}px"><h2 class="st-head" style="font:var(--t-h2)">Settings</h2><div class="st-body"><section class="st-group"><h3>View</h3>{VIEW_ROWS}'
            f'{settings_row(lat, w, chosen)}</section></div></div>')


# ----------------------------------------------------------------------- page
def frame(title, sub, inner, w=None, cls=""):
    style = ""
    return f'<figure class="ds-fig {cls}"{style}><div class="ds-stage">{inner}</div><figcaption><b>{title}</b><span>{sub}</span></figcaption></figure>'


def notes(rows):
    tr = "".join(f"<tr><td>{a}</td><td>{b}</td></tr>" for a, b in rows)
    return f'<table class="ds-notes"><tr><th>Item</th><th>Decision</th></tr>{tr}</table>'


def build():
    c = []
    # A. the panel section
    c.append("<h2>A · The control in a demo panel (340 px)</h2>")
    c.append('<div class="ds-row-f">')
    c.append(frame("1 · Default: North Pole", "k = 1, nothing changes from live. The reset button is disabled.", panel("Star trails", plain_section("Observer") + section(90)), 340))
    c.append(frame("2 · Equator", "k = 2/π. The equator ring is 40,030 km, the same as the globe's equator, by construction.", panel("Star trails", plain_section("Observer") + section(0)), 340))
    c.append(frame("3 · 45° S", "A small disc: 6,007 km from the pole to the rim. The slider and the readouts follow.", panel("Star trails", plain_section("Observer") + section(-45)), 340))
    c.append(frame("4 · 75° S, the limit", "The slider stops here, because beyond it the disc shrinks to a point (k = 0 at 90° S).", panel("Star trails", plain_section("Observer") + section(-75)), 340))
    c.append("</div>")
    # B. folded
    c.append("<h2>B · Folded, and where it sits</h2>")
    c.append('<div class="ds-row-f">')
    fold = panel("Sunrise and sunset", plain_section("Place and date") + plain_section("Time of day") + section(90, open_=False) + plain_section("Labels"))
    fold2 = panel("Sunrise and sunset", plain_section("Place and date") + plain_section("Time of day") + section(-45, open_=False) + plain_section("Labels"))
    c.append(frame("5 · Folded, default", "The section sits after the demo's own model parameters and starts folded in demos 1 to 3, so their panels stay short. At the default the header shows nothing extra.", fold, 340))
    c.append(frame("6 · Folded, changed", "Clay text and a dot: a changed assumption is never hidden.", fold2, 340))
    c.append(frame("7 · Flight paths, untouched", "Starts at the Equator (D58), so the first view is unchanged from live. Reset is disabled because nothing has been chosen; its label names this screen's start. Flights keeps its red matching ring, so its list has one extra row; it has no observer, so no east–west row.", panel("Flight paths", plain_section("Route") + plain_section("What each model predicts") + section(0, flights=True, start=0, chosen=False) + plain_section("Flight")), 340))
    c.append(frame("7b · Flight paths, chosen 45° S", "Once the control is moved the value is shared, so every demo shows 45° S. Reset (now live) returns every demo to its own start.", panel("Flight paths", plain_section("Route") + plain_section("What each model predicts") + section(-45, flights=True, start=0, chosen=True) + plain_section("Flight")), 340))
    c.append(frame("7c · Sunrise and sunset, Equator", "Two lines tie the lit circle to the scale (D57): the radius on this disc joins the readouts, and the existing Lit circle slider (still 6,000 to 20,000 km) says it means the North Pole scale and prints the radius on this disc.", panel("Sunrise and sunset", lit_slider(0) + section(0, lit=True)), 340))
    c.append("</div>")
    # C. the stage
    c.append("<h2>C · On the stage: the model pill says it, only when not the standard map</h2>")
    c.append('<div class="ds-row-f">')
    c.append(frame("8 · Flat model, North Pole", "No extra text. Live looks exactly like today.", pill("Flat model · outside view"), 420, "ds-small"))
    c.append(frame("9 · Flat model, Equator", "The pill adds “Disc scale: Equator”, so a screenshot or a shared link shows the assumption. It shows whoever set the value, including Flight paths' own start. It does not show on the globe model.", pill("Flat model · outside view", "Equator"), 420, "ds-small"))
    c.append("</div>")
    # D. settings
    c.append("<h2>D · Settings sheet, View group</h2>")
    c.append('<div class="ds-row-f">')
    c.append(frame("10 · Not set (the stored value is null)", "The row sits after Default lens. The thumb rests at the North Pole, dimmed, with no fill; the card says what each demo does. “Back to each demo's start” is disabled.", settings_sheet(90, chosen=False), 560))
    c.append(frame("11 · Equator chosen", "The wide card adds the plan view: the dotted disc is the North Pole size, the red ring is the matching latitude, the dashed ring is the equator. The link is live.", settings_sheet(0), 560))
    c.append("</div>")
    # E. phone
    c.append("<h2>E · Phone (375 px, inside the bottom sheet)</h2>")
    c.append('<div class="ds-row-f">')
    c.append(frame("12 · Phone, default", "Fits the 359 px sheet. All five tick labels fit; below about 330 px the 75° S label hides and its tick stays (the existing is-crowded rule).", panel("Star trails", section(90), 359, True), 375, "ds-phone"))
    c.append(frame("13 · Phone, 45° S", "The facts card is one column of four rows; the preview is dropped on phones.", panel("Star trails", section(-45), 359, True), 375, "ds-phone"))
    c.append(frame("14 · Phone, Settings", "The Settings sheet is full width on phones; the row stacks, the link drops under the name.", settings_sheet(0, 359), 375, "ds-phone"))
    c.append("</div>")
    # F. notes
    k0, k45 = facts(0), facts(-45)
    c.append("<h2>Notes for Rohan, Karan and Vikram</h2>")
    c.append(notes([
        ("Name and wording", "Section and Settings row: “Disc scale (assumed)”. Slider: “Match latitude”. Neutral: it says no flat source states the size, and that the globe model does not depend on it. No “wrong”, no “real”."),
        ("Range, direction, presets", "−75 to 90, step 1, left = 90° N (the disc's centre), right = 75° S (towards the rim), as Flights draws it now. Presets are the five ticks (buttons, 44 px): North Pole (default, the emphasised tick), 45° N, Equator, 45° S, and the 75° S limit. The slider snaps within 1.5° of a tick, Alt bypasses, PageUp/Down jump between ticks (the existing marked slider already does all of this: reuse it, do not write a new one)."),
        ("Readouts (all computed)", f"Disc radius k·π·R. Equator ring k·π²·R against the globe's 2πR. North–south × k. East–west at the observer × k·c/sin c (c = colatitude of the place), which is 1 at the match latitude by construction. At the default: radius {km(facts(90)['radius'])}, equator ring {km(facts(90)['ring'])} (globe {km(facts(90)['globe_ring'])[:-3]}). At the equator: {km(k0['radius'])}, ring {km(k0['ring'])}. At 45° S: {km(k45['radius'])}, ring {km(k45['ring'])}. Brisbane's east–west is × {facts(90)['ew']:.2f}, × {k0['ew']:.2f} and × {k45['ew']:.2f}. Numbers follow the Units setting (miles or km). The east–west row appears only where the demo has an observer (not in Flights or the Settings sheet)."),
        ("Where the value comes from", "Vikram's 6.10: Settings.matchLatDeg (a number or null) mirrored into state.flat.matchLatDeg; k only from flatK. The panel section, the Settings row and the stage pill are three views of it, so they cannot disagree. Each demo's section is the same component with its observer's name and latitude passed in (or none: Flights)."),
        ("Default open or folded", "Folded by default in Star trails, Sunrise and sunset, Moon face, Lunar eclipse and the title screen's flat view, so those panels do not grow. Flights keeps it open (its Matching circle section is this control, renamed)."),
        ("Changed assumption stays visible", "“Changed” means not the standard k = 1 map, whoever set it (including Flight paths' own Equator start). The folded header shows the value in Clay with a dot, and the model pill adds “Disc scale: …” while the flat model is on. Nothing is added on the standard map."),
        ("Globe model", "The control stays available but the line “Used by the flat model only” explains it. Do not hide it: people change the model and expect to find it."),
        ("Reset and the unset state (D58)", "Reset writes null, so each demo goes back to its own start. The panel button names this screen's start (“Back to the North Pole”; “Back to the Equator” in Flight paths) and is disabled while the setting is null. The Settings row has the same action as a link, “Back to each demo's start”. While the setting is null the Settings slider rests at the North Pole, dimmed, with no fill, and the card says what each demo does; the first move sets a real value."),
        ("Lit circle (D57)", "The Lit circle radius slider keeps its km range and now means “at the North Pole scale”. One new line under it: “At the North Pole scale. On this disc: 9,010 km” (14,153 × k, Vikram's table). The same figure appears as a “Lit circle · on this disc” row in the Sunrise and sunset facts card. Other demos do not show it."),
        ("Reduced motion", "The disc eases to the new scale over about 0.5 s (D59); with reduced motion it jumps. The preview and readouts update at once either way."),
        ("Resolved: Flights' default", "Vikram's D58 keeps Flight paths at the Equator until the user touches the control, so nothing live changes. Frame 7 draws that."),
        ("Resolved: the 62,875 figure", f"Vikram confirmed π²·R = {km(facts(90)['ring'])}. The ring row uses the computed value."),
        ("Not built, not tested", "These are static mock-ups. No behaviour was exercised: not the drag, the snapping, the sync between Settings and the panel, the unset state, nor the lit-circle rule. The 14,153 × k figures are copied from ARCHITECTURE 6.10.1, not recomputed from the Sun's geometry."),
    ]))
    body = "\n".join(c)
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=1600"><title>Disc scale · Parallax design</title>
<link rel="stylesheet" href="../../src/styles/app.css"><link rel="stylesheet" href="disc-scale.css"></head>
<body class="ds-body"><div class="ds-page"><h1>Disc scale (assumed)</h1>
<p class="ds-lead"><b>Built and live (main 3cf3a69). Kept as the design record.</b> After this was drawn Kyle decided D58: the default is the Equator everywhere, and “changed” means not the Equator, so frames that show the North Pole as the default are out of date; the live app is the reference. One shared setting for every demo that draws the flat disc. Mock-ups built on the live app's own CSS (panel, marked slider, readouts, Settings rows), so only the new parts are new. Figures are computed by gen/disc_scale_page.py; nothing here is a measurement.</p>
{body}
</div></body></html>
"""


if __name__ == "__main__":
    with open(OUT, "w") as fh:
        fh.write(build())
    for lat in (90, 45, 0, -45, -75):
        f = facts(lat)
        print(f"{lat:>4}  k={f['k']:.4f}  radius={f['radius']:.0f}  ring={f['ring']:.0f}  ew@Bris={f['ew']:.3f}")
    print("ok", OUT)
