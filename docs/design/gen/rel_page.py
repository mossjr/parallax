"""Demo 10, "Relative to...": layout and controls mock-up.   python3 rel_page.py  ->  ../relative.html
Serve the REPO ROOT (the page links ../../src/styles/app.css and the earlier design CSS).

What is drawn (Kyle's plan, docs/NEXT-DEMO-10.md; Vikram's ARCHITECTURE 6.14 and Karan's RELATIVE-DATA.md decide the build and the figures):
  A  the five globe frames of the same instant (the Sun, the stars, the Earth, You, the Moon) at 1100 x 640, with the angles, the scrubber and the guided card
  B  schematic vs TRUE scale, orbit shape, the Moon's orbit angles
  C  the flat model: the disc, the Sun, You, and a map the sources do not cover
  D  phone (375 x 700, sheet 330) for each frame
  E  the panel at 340 px: frame, time, angles, scale, place, guided, what each model predicts, flat
  F  notes: arc and label style, behaviour, open questions

Honesty rules: every figure is computed in rel.py (SAMPLE; Karan's core and Siddharth's oracle decide); the flat frames use only what the app already states (Sun 4,828 km up, 51.5 km wide,
the Disc scale default) and anything else says This model doesn't say; angles are always true, sizes and distances are schematic unless the scale is TRUE SCALE.
"""
import datetime as dt
import os

import disc_scale_page as ds
import flat_states_page as fs
import rel
import rel_frames as sc
import spinning_air_page as sa

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "relative.html")
uid = ds.uid
DESK = dict(w=1100, h=640, phone=False)
PHONE = dict(w=375, h=700, phone=True)
D_DEF = rel.days(2027, 2, 12, 15)     # a sample "now": 12 Feb 2027, 15:00 UTC
D_ECL = rel.days(2027, 2, 6, 15)      # an annular solar eclipse day: the Moon is at a node, between Earth and the Sun
NONE = fs.NONE
ICON_PLAY = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>'
ICON_PAUSE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>'
ICON_BACK = ds.ICON_BACK
ICON_CHEV = ds.ICON_CHEV
ICON_CHECK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
GLOBE_FRAMES = [("sun", "The Sun", "Sun"), ("stars", "The stars", "Stars"), ("earth", "The Earth", "Earth"), ("you", "You", "You"), ("moon", "The Moon", "Moon")]
FLAT_FRAMES = [("disc", "The disc", "Disc"), ("sun", "The Sun", "Sun"), ("you", "You", "You")]
TAKE = {
    "sun": "Sun and orbit plane stay still. Earth goes round once a year and its axis keeps pointing the same way, so each half leans toward the Sun, then away.",
    "stars": "The distant stars stay still, with Earth at the centre. The Sun goes round the ecliptic once a year, tilted 23.44° to the sky’s equator.",
    "earth": "The ground stays still. The Sun, Moon and stars sweep round once a day, and the Sun’s circle creeps north and south over the year.",
    "you": "Your horizon stays still. The Sun’s noon height follows its declination: higher in summer, lower in winter.",
    "moon": "The Moon stays still. Earth hangs almost in one place in its sky (tidal locking) and the Sun goes round once a lunar day.",
    "f_disc": "The disc stays still. The Sun and the Moon circle above it, and the Sun’s circuit moves between the tropics over the year.",
    "f_sun": "The Sun stays still, so the disc turns beneath it once a day. The same circuit, drawn from the Sun.",
    "f_you": "Your horizon stays still. The angle to the Sun follows from its stated height and its distance along the ground.",
}
TAKE_PH = {
    "sun": "Sun and orbit plane stay still. Earth’s axis keeps pointing the same way all year.",
    "stars": "The stars stay still. The Sun goes round the ecliptic, tilted 23.44° to the sky’s equator.",
    "earth": "The ground stays still. Sun, Moon and stars sweep round once a day.",
    "you": "Your horizon stays still. The noon Sun is higher in summer, lower in winter.",
    "moon": "The Moon stays still. Earth hangs in one place in its sky; the Sun goes round once a lunar day.",
    "f_disc": "The disc stays still. The Sun and Moon circle above it.",
    "f_sun": "The Sun stays still. The disc turns beneath it once a day.",
    "f_you": "Your horizon stays still. The angle follows from the Sun’s stated height and distance.",
}
SHORT = {TAKE[k]: TAKE_PH[k] for k in TAKE}


# ------------------------------------------------------------------ stage parts
def frames_strip(sel, flat=False, phone=False):
    items = FLAT_FRAMES if flat else GLOBE_FRAMES
    b = "".join(f'<button class="rl-fr" type="button" role="radio" aria-checked="{"true" if k == sel else "false"}" tabindex="{0 if k == sel else -1}">{short if phone else long}</button>' for k, long, short in items)
    return f'<div class="rl-frames{" is-flat" if flat else ""}" role="radiogroup" aria-label="Relative to"><span class="rl-frames-l">Relative to</span>{b}</div>'


def dock(span="year", d=D_DEF, phone=False, paused=False):
    t = dt.datetime(2000, 1, 1, 12) + dt.timedelta(days=d)
    pct = {"day": (t.hour + t.minute / 60) / 24 * 100, "year": t.timetuple().tm_yday / 365 * 100, "nodal": (t.year + t.timetuple().tm_yday / 365 - 2027) / 19 * 100}[span]
    when = {"day": f"{rel.hhmm(d)} UTC · {rel.date_text(d)}", "year": rel.date_text(d), "nodal": rel.date_text(d).split(" ", 1)[1]}[span]
    if phone:
        when = {"day": rel.hhmm(d) + " UTC", "year": rel.date_text(d).rsplit(" ", 1)[0], "nodal": rel.date_text(d).rsplit(" ", 1)[1]}[span]
    sid = uid("dk")
    ticks = ""
    if not phone:
        marks = {"day": ["00", "06", "12", "18", "24"], "year": ["Jan", "Apr", "Jul", "Oct", "Dec"], "nodal": ["2027", "2032", "2037", "2042", "2046"]}[span]
        ticks = '<div class="rl-ticks" aria-hidden="true">' + "".join(f"<span>{m}</span>" for m in marks) + "</div>"
    return (f'<div class="rl-dock"><button class="rl-play" type="button" aria-label="{"Play" if paused else "Pause"}">{ICON_PLAY if paused else ICON_PAUSE}</button>'
            f'<div class="rl-scrub"><input class="slider" type="range" id="{sid}" min="0" max="100" value="{pct:.0f}" aria-label="Time, {span}" aria-valuetext="{when}" style="--fill:{pct:.0f}%">{ticks}</div>'
            f'<output class="rl-when" for="{sid}">{when}</output></div>')


def take_html(text):
    return f'<p class="rl-take">{text}</p>'


def guide_html(title, step, n, text):
    return (f'<div class="rl-guide" role="region" aria-label="Guided: {title}"><div class="rl-guide-h"><b>{title}</b><span>Step {step} of {n}</span></div><p>{text}</p>'
            f'<div class="rl-guide-b"><button class="btn btn-secondary" type="button"{" disabled" if step == 1 else ""}><span>Back</span></button><button class="btn btn-primary" type="button"><span>{"Done" if step == n else "Next"}</span></button>'
            f'<button class="link-quiet" type="button">Exit</button></div></div>')


def scale_chip(true=False):
    return ('<span class="chip rl-scale"><span class="ds-dot"></span>True scale: markers are enlarged</span>' if true
            else '<span class="chip rl-scale"><span class="ds-dot"></span>Schematic: angles true, sizes and distances not</span>')


def screen(svg, pill_text, sel, panel, g=DESK, take="", extra="", flat=False, span="year", d=D_DEF, true=False, guide=None, paused=False):
    w, h = g["w"], g["h"]
    ph = g["phone"]
    cls = " sa-ph rl-ph" if ph else ""
    top = f'<div class="sa-top"><span class="chip sa-menu">{ICON_BACK}<span>Menu</span></span>{ds.pill(pill_text)}</div>'
    body = guide if guide else (take_html(SHORT.get(take, take) if ph else take) if take else "")
    chip = "" if (ph or flat) else scale_chip(true)
    return (f'<div class="sa-screen rl-screen{cls}" style="width:{w}px;height:{h}px"><svg class="sa-svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" aria-hidden="true">{svg}</svg>'
            f'{top}{frames_strip(sel, flat, ph)}{chip}{body}{dock(span, d, ph, paused)}{extra}{panel}</div>')


# ------------------------------------------------------------------ panel parts
def sec(title, body, open_=True, value=None):
    sid, bid = uid("rh"), uid("rb")
    ic = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg>'
    v = f'<span class="section-value is-changed">{value}</span>' if value else ""
    head = f'<button class="section-head" type="button" id="{sid}" aria-expanded="{"true" if open_ else "false"}" aria-controls="{bid}">{ic}<span class="section-title">{title}</span>{v}{ICON_CHEV}</button>'
    if not open_:
        return f'<section class="section">{head}</section>'
    return f'<section class="section">{head}<div class="section-body" id="{bid}" role="region" aria-labelledby="{sid}">{body}</div></section>'


def rd(label, val, tone="model-globe", unit="", none=False):
    return fs.readout(label, val, tone, unit, none)


KEYS = {"tilt": ("Earth’s axial tilt", "ivory"), "eqecl": ("Ecliptic to sky’s equator", "ivory"), "moon_ecl": ("Moon’s orbit to ecliptic", "silver"),
        "moon_eq": ("Moon’s orbit to equator", "silver"), "moon_axis": ("Moon’s axis to ecliptic", "silver"), "ecc": ("Orbit shape", "ivory"),
        "decl": ("Sun’s declination today", "gold"), "noon": ("Noon Sun height here", "gold")}
SHOWN = {"tilt": ("sun", "stars"), "eqecl": ("stars", "earth", "you"), "moon_ecl": ("sun", "moon"), "moon_eq": ("stars",), "moon_axis": ("moon",), "ecc": ("sun",), "decl": ("earth", "you"), "noon": ("you",)}
NAMES = {"sun": "The Sun", "stars": "The stars", "earth": "The Earth", "you": "You", "moon": "The Moon"}


def angle_values(d, place):
    nm, lat, lon, off = rel.PLACES[place]
    dec = rel.sun_dec(d)
    return {"tilt": "23.44°", "eqecl": "23.44°", "moon_ecl": "5.14°", "moon_eq": f"{rel.moon_equator_angle(d):.1f}°", "moon_axis": "1.54°", "ecc": "0.0167",
            "decl": f"{dec:+.1f}°".replace("-", "−"), "noon": f"{rel.noon_alt(lat, dec):.1f}°"}


def angles_section(on, frame, d=D_DEF, place="ldn", open_=True):
    vals = angle_values(d, place)
    rows = []
    for k in ("tilt", "eqecl", "moon_ecl", "moon_eq", "moon_axis", "ecc", "decl", "noon"):
        name, col = KEYS[k]
        pressed = k in on
        hint = ""
        if pressed and frame not in SHOWN[k]:
            where = " or ".join(NAMES[s] for s in SHOWN[k])
            hint = f'<p class="hint rl-ah">Not drawn in this view. Try {where}.</p>'
        rows.append(f'<div class="rl-angle"><button class="chip-toggle" type="button" aria-pressed="{"true" if pressed else "false"}"><span class="chip-check" aria-hidden="true">{ICON_CHECK}</span><i class="rl-key is-{col}" aria-hidden="true"></i><span>{name}</span></button>'
                    f'<span class="rl-angle-v">{vals[k]}</span></div>{hint}')
    n_on = len(on)
    return sec("Angles", '<div class="rl-angles">' + "".join(rows) + "</div>", open_, f"{n_on} on" if n_on else None)


HOLDS = {"sun": "the Sun and the orbit plane", "stars": "the distant stars", "earth": "the ground", "you": "your horizon", "moon": "the Moon", "disc": "the disc"}


def relative_section(sel, flat=False, open_=True):
    items = FLAT_FRAMES if flat else GLOBE_FRAMES
    keys = [k for k, _, _ in items]
    hold = "the Sun" if (flat and sel == "sun") else HOLDS[sel]
    hint = f"Holds still: {hold}. The picture eases across in half a second."
    label = [long for k, long, _ in items if k == sel][0]
    return sec("Relative to", sa.seg("", [(k, long) for k, long, _ in items], keys.index(sel), hint), open_, label)


def time_section(span="year", d=D_DEF, open_=True):
    i = {"day": 0, "year": 1, "nodal": 2}[span]
    body = (sa.seg("Time span", [("day", "A day"), ("year", "A year"), ("nodal", "18.6 years")], i, "The slider on the stage runs along this span.")
            + sa.seg("Speed", [("1", "×1"), ("4", "×4"), ("16", "×16")], 0, "At ×1: an hour a second over a day, ten days a second over a year, a year a second over 18.6 years.")
            + rd("Date", rel.date_text(d), "default") + rd("Clock", rel.hhmm(d), "default", "UTC")
            + '<div class="field"><button class="btn btn-secondary" type="button"><span>Back to now</span></button></div>')
    return sec("Time", body, open_)


def scale_section(true=False, open_=True):
    body = sa.seg("Scale", [("sch", "Schematic"), ("true", "True scale")], 1 if true else 0,
                  "True scale: the Sun is 109 Earths wide and 23,500 Earth radii away, so everything is tiny. Markers are enlarged so you can find them. Angles are true in both.")
    if not true:
        body += '<p class="hint">Schematic draws Earth, the Moon and the Sun larger than they are, and the Moon’s orbit wider. The angles are true.</p>'
    else:
        body += rd("Sun’s width", "109", "model-globe", "Earths") + rd("Sun’s distance", "23,481", "model-globe", "Earth radii") + rd("Moon’s distance", "60.3", "model-globe", "Earth radii")
    return sec("Scale", body, open_, "True scale" if true else None)


def place_section(place="ldn", open_=True):
    nm, lat, lon, off = rel.PLACES[place]
    body = (rd("Place", f"{nm}", "default", f"{abs(lat):.2f}° {'N' if lat >= 0 else 'S'}")
            + '<div class="field"><button class="btn btn-secondary" type="button"><span>Change place</span></button></div>'
            + '<div class="rl-links"><a class="link-quiet" href="#sunrise">Open Sunrise &amp; sunset here</a><a class="link-quiet" href="#analemma">Open the Analemma here</a></div>')
    return sec("Place", body, open_, nm)


PRESETS = [("seasons", "Why seasons", "The Sun, a year, the axial tilt", 3), ("eclipse", "Why not an eclipse every month", "The Sun, the Moon’s orbit and its nodes", 3),
           ("face", "Why we always see one face of the Moon", "The Moon, a lunar month", 3), ("noon", "Why the noon Sun is higher in summer", "You, a year", 3)]


def guided_section(open_=True, flat=False, running=None):
    rows = []
    for k, t, s, n in PRESETS:
        if flat and k in ("eclipse", "face"):
            rows.append(f'<button class="rl-preset is-none" type="button"><span class="rl-preset-t">{t}</span><span class="rl-preset-s"><span class="fm-chip is-none">Doesn’t say</span> No flat source states it</span></button>')
        else:
            on = " is-on" if running == k else ""
            rows.append(f'<button class="rl-preset{on}" type="button" aria-pressed="{"true" if running == k else "false"}"><span class="rl-preset-t">{t}</span><span class="rl-preset-s">{s} · {n} steps</span></button>')
    return sec("Guided", '<div class="rl-presets">' + "".join(rows) + "</div>", open_, "Running" if running else None)


def flat_sun_noon(d, place):
    nm, lat, lon, off = rel.PLACES[place]
    dec = rel.sun_dec(d)
    return sc.sunmath.flat_sun(lat, lon, dec, lon, h=sc.SUN_H_FLAT, R=sc.R_DISC, diam=sc.SUN_W_FLAT)


def predicts_globe(d=D_DEF, place="ldn", open_=True):
    nm, lat, lon, off = rel.PLACES[place]
    dec = rel.sun_dec(d)
    fl = flat_sun_noon(d, place)
    body = (rd("Globe: axial tilt", "23.44", "model-globe", "°") + rd("Flat: axial tilt", "", none=True)
            + rd("Globe: declination", f"{dec:+.1f}".replace("-", "−"), "model-globe", "°") + rd("Flat: Sun’s circuit", f"at {abs(dec):.1f}° {'N' if dec >= 0 else 'S'}".replace("-", "−"), "model-flat", "")
            + rd("Globe: noon Sun here", f"{rel.noon_alt(lat, dec):.1f}", "model-globe", "°") + rd("Flat: noon Sun here", f"{fl['alt']:.1f}", "model-flat", "°")
            + rd("Globe: Moon’s orbit tilt", "5.14", "model-globe", "°") + rd("Flat: Moon’s orbit tilt", "", none=True)
            + '<p class="hint rl-ah">The flat angle follows from the stated Sun height and the Disc scale (assumed).</p>')
    return sec("What each model predicts", body, open_)


def flat_state_for(sel_map="monopole"):
    if sel_map == "monopole":
        return fs.state_block([("S", "The Sun and Moon:", "each goes round above the disc once a day; the Sun’s circuit moves between the tropics over the year."),
                               ("O", "Heights:", "the Sun is 4,828 km up, set in Flat model: the sun."),
                               ("D", "The tilts, and why eclipses are rare:", "no source gives the Moon’s orbit tilt, the Moon’s axis or a reason, so nothing is shown for them.")])
    if sel_map == "periodic":
        return fs.state_block([("W", "The Sun and Moon:", "shown as " + fs.SUBPOINT + ". Our construction, not the model’s claim."),
                               ("D", "The tilts, and why eclipses are rare:", "no source states them on this map.")])
    return fs.state_block([("D", "The Sun and Moon:", "the sources say the Sun goes round each centre for six months, but give no rule for where it is, so no circuit or angle is drawn."),
                           ("D", "The tilts, and why eclipses are rare:", "no source states them on this map.")])


def predicts_flat(d=D_DEF, place="ldn", sel_map="monopole", open_=True):
    nm, lat, lon, off = rel.PLACES[place]
    dec = rel.sun_dec(d)
    fl = flat_sun_noon(d, place)
    if sel_map == "bipolar":
        rows = "".join(rd(a, "", none=True) for a in ("Flat: Sun’s circuit", "Flat: Sun’s height", "Flat: Sun’s angle here", "Flat: Moon’s circuit"))
    else:
        rows = (rd("Flat: Sun’s circuit radius", f"{sc.R_DISC * (90 - dec) / 180:,.0f}", "model-flat", "km") + rd("Flat: circuit range", f"{sc.R_DISC * (90 - rel.EPS) / 180:,.0f} to {sc.R_DISC * (90 + rel.EPS) / 180:,.0f}", "model-flat", "km")
                + rd("Flat: Sun’s height", f"{sc.SUN_H_FLAT:,.0f}", "model-flat", "km") + rd("Flat: along the ground", f"{fl['dist_ground']:,.0f}", "model-flat", "km") + rd("Flat: Sun’s angle here", f"{fl['alt']:.1f}", "model-flat", "°")
                + rd("Flat: tilt of the Moon’s orbit", "", none=True) + rd("Flat: why eclipses are rare", "", none=True))
    glob = rd("Globe: Sun’s angle here", f"{rel.noon_alt(lat, dec):.1f}", "model-globe", "°")
    return sec("What each model predicts", flat_state_for(sel_map) + glob + rows + '<p class="hint rl-ah">Radii use the Disc scale (assumed). Heights stay in km.</p>', open_)


def flat_angles_section(d=D_DEF, place="ldn", open_=True, none_all=False):
    dec = rel.sun_dec(d)
    fl = flat_sun_noon(d, place)

    def row(name, val, dn=False):
        v = '<span class="rl-angle-v"><span class="fm-chip is-none">Doesn’t say</span></span>' if dn else f'<span class="rl-angle-v">{val}</span>'
        return (f'<div class="rl-angle{" is-none" if dn else ""}"><button class="chip-toggle" type="button" aria-pressed="{"false" if dn else "true"}"><span class="chip-check" aria-hidden="true">{ICON_CHECK}</span>'
                f'<i class="rl-key is-{"ivory" if dn else "gold"}" aria-hidden="true"></i><span>{name}</span></button>{v}</div>')
    if none_all:
        rows = [row("Sun’s circuit and height", "", True), row("Sun’s angle at your place", "", True)]
    else:
        rows = [row("Sun’s circuit radius", f"{sc.R_DISC * (90 - dec) / 180:,.0f} km"), row("Sun’s angle at your place", f"{fl['alt']:.1f}°")]
    rows += [row("Earth’s axial tilt", "", True), row("Moon’s orbit tilt", "", True), row("Moon’s axis", "", True), row("Why eclipses are rare", "", True)]
    return sec("Angles", '<div class="rl-angles">' + "".join(rows) + "</div>", open_)


def panel_html(sections, w=340, phone=False, card=""):
    secs = list(sections)
    if phone:
        # the sheet is scrolled to its first open section: a grabber replaces the title, the closed rows above it are out of sight
        while secs and 'aria-expanded="false"' in secs[0] and "section-body" not in secs[0]:
            secs.pop(0)
        inner = '<div class="rl-grab" aria-hidden="true"></div>' + (f'<div class="in-sheet">{card}</div>' if card else "") + "".join(secs)
        return ds.panel("Relative to", inner, w, True).replace('<header class="panel-head"><h2 class="panel-title">Relative to</h2></header>', "")
    return ds.panel("Relative to", (f'<div class="in-sheet">{card}</div>' if card else "") + "".join(secs), w, phone)


def globe_panel(frame, on, d=D_DEF, span="year", place="ldn", true=False, open_set=("rel", "angles"), guided=None, phone=False, card=""):
    o = set(open_set)
    secs = [guided_section("guided" in o, False, guided), relative_section(frame, False, "rel" in o), time_section(span, d, "time" in o), angles_section(on, frame, d, place, "angles" in o),
            scale_section(true, "scale" in o), place_section(place, "place" in o), predicts_globe(d, place, "predicts" in o)]
    return panel_html(secs, 359 if phone else 340, phone, card)


def flat_panel(frame, d=D_DEF, span="year", place="ldn", sel_map="monopole", open_set=("rel", "angles"), phone=False, none_all=False):
    o = set(open_set)
    secs = [guided_section("guided" in o, True), relative_section(frame, True, "rel" in o), time_section(span, d, "time" in o), flat_angles_section(d, place, "angles" in o, none_all),
            place_section(place, "place" in o), predicts_flat(d, place, sel_map, "predicts" in o)]
    return panel_html(secs, 359 if phone else 340, phone)


# ------------------------------------------------------------------ the frames
def g_sun(g=DESK, d=D_DEF, on=("tilt",), moon=False, ecc=False, true=False, guide=None, open_set=("rel", "angles"), take=None):
    svg = sc.true_scene(g, d) if true else sc.sun_scene(g, d, tuple(on), moon, ecc)
    ph = g["phone"]
    panel = globe_panel("sun", set(on), d, "year", "ldn", true, open_set, guide[0] if guide else None, ph, guide[1] if (guide and ph) else "")
    return screen(svg, "Globe model", "sun", panel, g, "" if (guide and ph) else (take or TAKE["sun"]), true=true, guide=guide[1] if (guide and not ph) else None, d=d)


def g_stars(g=DESK, d=D_DEF, on=("tilt", "eqecl"), span="year", open_set=("rel", "angles")):
    svg = sc.stars_scene(g, d, tuple(on), moon=("moon_eq" in on))
    return screen(svg, "Globe model", "stars", globe_panel("stars", set(on), d, span, "ldn", False, open_set, None, g["phone"]), g, TAKE["stars"], span=span, d=d)


def g_earth(g=DESK, d=D_DEF, on=("decl", "eqecl"), span="day", open_set=("rel", "angles")):
    svg = sc.earth_scene(g, d, "ldn")
    return screen(svg, "Globe model", "earth", globe_panel("earth", set(on), d, span, "ldn", False, open_set, None, g["phone"]), g, TAKE["earth"], span=span, d=d)


def g_you(g=DESK, d=D_DEF, place="ldn", on=("decl", "noon", "eqecl"), span="year", open_set=("rel", "angles")):
    svg, info = sc.you_scene(g, d, place)
    return screen(svg, "Globe model", "you", globe_panel("you", set(on), d, span, place, False, open_set, None, g["phone"]), g, TAKE["you"], span=span, d=d)


def g_moon(g=DESK, d=D_DEF, on=("moon_axis", "moon_ecl"), span="year", open_set=("rel", "angles")):
    svg = sc.moon_scene(g, d)
    return screen(svg, "Globe model", "moon", globe_panel("moon", set(on), d, span, "ldn", False, open_set, None, g["phone"]), g, TAKE["moon"], span=span, d=d)


def f_disc(g=DESK, d=D_DEF, frame="disc", open_set=("rel", "angles")):
    svg, f = sc.flat_disc_scene(g, d, "ldn", frame)
    return screen(svg, "Flat model · Monopole disc", frame, flat_panel(frame, d, "year", "ldn", "monopole", open_set, g["phone"]), g, TAKE["f_" + frame], flat=True, d=d)


def f_you(g=DESK, d=D_DEF, open_set=("rel", "angles")):
    svg, info = sc.flat_you_scene(g, d, "ldn")
    return screen(svg, "Flat model · Monopole disc", "you", flat_panel("you", d, "year", "ldn", "monopole", open_set, g["phone"]), g, TAKE["f_you"], flat=True, d=d)


def f_none(g=DESK, d=D_DEF, open_set=("rel", "angles")):
    svg = sc.flat_none_scene(g)
    note = '<div class="fm-st-note rl-note"><span class="fm-chip is-none">Doesn’t say</span><span>The Sun and Moon’s circuits, heights and angles: this model doesn’t say, so none are drawn.</span></div>'
    chip = '<a class="fm-stage-chip rl-chip" href="#methods"><span class="fm-chip is-whatif">What if: two-disc layout</span></a>'
    return screen(svg, "Flat model · Bi-polar", "disc", flat_panel("disc", d, "year", "ldn", "bipolar", open_set, g["phone"], True), g, "", flat=True, d=d, extra=note + chip)


def build():
    c = []
    c.append('<p class="ds-lead">One module: pick what holds still (“Relative to”) and the same moment is redrawn from there. The angles are arcs you can switch on, each with a name and a value. All numbers are computed here as layout samples at one sample instant (12 February 2027, 15:00 UTC); Karan’s core and Siddharth’s oracle decide the real ones. Desktop frames are 1100 × 640 and phone frames 375 × 700.</p>')

    def R(*x):
        c.append('<div class="ds-row-f">' + "".join(x) + "</div>")
    F = ds.frame
    W = "ds-wide-fig"
    c.append("<h2>A · The five frames, one instant (globe model)</h2>")
    R(F("1 · Relative to the Sun", "The Sun and the orbit plane stay still. Earth goes round once a year; four small Earths show its axis pointing the same way all year (toward Polaris, near the sky’s pole), so the half that leans toward the Sun changes. The axial-tilt arc (23.44°) is on. A standing chip says the sizes are schematic.", g_sun(), cls=W),
      F("2 · Relative to the stars", "The stars stay still, Earth at the centre. The Sun rides the ecliptic (gold) once a year; the celestial equator (dashed ivory) is tilted 23.44° to it. Two arcs show the same angle two ways, at the pole and where the circles are furthest apart. The Moon’s own tilted ring is dashed silver.", g_stars(), cls=W))
    R(F("3 · Relative to the Earth", "The ground stays still (London is the pin). The Sun’s circle for today is gold, the yearly range is two dashed circles at ±23.44°, and the Moon has its own circle. The declination arc is the Sun’s height above the equator.", g_earth(), cls=W),
      F("4 · Relative to You (London)", "Your horizon stays still. Gold: today’s Sun path and its noon height; dashed: the two solstice paths and the celestial equator. The bracket is the declination, the gold line the noon height, so the arithmetic is on the picture.", g_you(), cls=W))
    R(F("5 · Relative to You (Hervey Bay)", "A southern place at noon in February: the Sun is north of overhead, so the view turns to face north and the noon height is 90° − |latitude − declination|. (The brief’s 90° − latitude + declination is the northern form; it overshoots 90° in the south. Karan to confirm.)", g_you(place="hb"), cls=W),
      F("6 · Relative to the Moon", "The Moon stays still. Earth is drawn at its true size ratio to the Moon (about 3.7 to 1) and hangs in one place; the Sun goes round once per 29.5 days. Three directions within 7°: the ecliptic’s axis, the Moon’s orbit axis (5.14° away) and the Moon’s own axis (1.54° away), each named.", g_moon(), cls=W))
    c.append("<h2>B · Scale, the orbit’s shape, the Moon’s orbit</h2>")
    R(F("7 · True scale", "The Sun is a 2 px dot, Earth is a ring marker (0.02 px wide), and a ruler says what 100 px is worth. The standing chip changes to say so in words. The panel’s Scale section holds the sizes.", g_sun(true=True, open_set=("rel", "scale")), cls=W),
      F("8 · Orbit shape (eccentricity 0.0167)", "The true orbit is the solid ring, almost a circle. The dashed clay ring draws the shape 20 times as far off-centre so you can see which side is closer: perihelion in early January, aphelion in early July. Earth stays on the solid ring. The caption says the shape is exaggerated and is not what causes the seasons.", g_sun(on=("ecc",), ecc=True, d=rel.days(2027, 8, 20, 15), take="The solid ring is the true orbit, almost a circle. The dashed ring draws its shape 20 times as far off-centre. Earth is nearest the Sun in early January, by about 3%, which is not what causes the seasons."), cls=W))
    R(F("9 · Why not an eclipse every month: step 2 of 3", "6 Feb 2027, an annular eclipse day. The Moon’s ring is tilted 5.14° to Earth’s orbit plane (faint ivory disc), so the Moon is usually above or below the Sun–Earth line. Today it is at a node (the diamonds), where the ring crosses the plane, and is between Earth and the Sun. The guided card replaces the one-line caption.",
        g_sun(d=D_ECL, on=("moon_ecl",), moon=True, guide=("eclipse", guide_html("Why not an eclipse every month", 2, 3, "The Moon’s path is tilted 5.14° to Earth’s. Only when the Moon is at a node (a diamond) can it line up with the Sun.")), open_set=("guided", "rel", "angles")), cls=W),
      F("10 · Relative to the stars: the Moon’s orbit to the equator", "The 18.6-year span: the Moon’s orbit stays tilted 5.14° to the ecliptic, but its nodes turn round once in 18.6 years, so its tilt to Earth’s equator swings between 18.3° and 28.6°. The arc and the range are in the label.", g_stars(on=("moon_eq", "moon"), span="nodal"), cls=W))
    c.append("<h2>C · The flat model (the app’s monopole disc; stated, What if, This model doesn’t say)</h2>")
    R(F("11 · Relative to the disc", "The Sun’s circuit today (gold ring) moves between the tropics over the year; the Moon has its own circuit; the circle of light is stated for this map. London is the pin. Angles the sources give no figure for (the Earth’s tilt, the Moon’s tilt and axis, why eclipses are rare) say so in the panel, once, and are not drawn.", f_disc(), cls=W),
      F("12 · Relative to the Sun (flat)", "The Sun stays put and the disc turns once a day beneath it (anticlockwise from above). It is the same circuit from another viewpoint, so no new claim; the caption says so.", f_disc(frame="sun"), cls=W))
    R(F("13 · Relative to You (flat)", "A cross-section: the Sun at its stated height, the ground distance to the place, and the angle at the place that follows. The flat angle and the globe angle are different numbers; the panel lists both with no comment. The angle depends on the Disc scale, which is an assumption.", f_you(), cls=W),
      F("14 · A map whose sources do not cover this", "On Bi-polar the sources say the Sun goes round each centre for six months but give no rule for where it is, so no circuit, height or angle is drawn and the panel rows say so. The standing What if layout chip stays. Pac-Man would show the Sun and Moon as a What if (subpoint) with the same chip.", f_none(), cls=W))
    c.append("<h2>D · Phone (375 × 700)</h2>")
    c.append("<p class='ds-lead'>Same state as the desktop. The frame strip sits on the stage so a phone changes frame without opening the sheet; the scrubber is a 44 px row above the sheet; the sheet holds span, speed, angles, scale, place and the guided list.</p>")
    R(F("15 · Sun, guided “Why seasons”, step 1", "The guided card takes the caption’s place with Back, Next and Exit; the scrubber stays visible. The sheet opens on the guided list.", g_sun(PHONE, on=("tilt",), guide=("seasons", guide_html("Why seasons", 1, 3, "Earth’s axis stays tilted 23.44° and points the same way all year.")), open_set=("guided",)), cls="ds-phone"),
      F("16 · Stars", "Two tilt arcs with short names.", g_stars(PHONE, open_set=("angles",)), cls="ds-phone"),
      F("17 · Earth", "The pin, the Sun’s circle and the declination arc.", g_earth(PHONE, open_set=("angles",)), cls="ds-phone"),
      F("18 · You (London)", "The noon height and the declination as brackets.", g_you(PHONE, open_set=("angles",)), cls="ds-phone"),
      F("19 · Moon", "Axis and orbit tilts as short chips.", g_moon(PHONE, open_set=("angles",)), cls="ds-phone"))
    R(F("20 · Flat disc", "The same frame strip with three frames.", f_disc(PHONE, open_set=("angles",)), cls="ds-phone"),
      F("21 · Flat You", "A cross-section at phone width.", f_you(PHONE, open_set=("angles",)), cls="ds-phone"),
      F("22 · True scale", "Markers enlarged; the chip says so.", g_sun(PHONE, true=True, open_set=("scale",)), cls="ds-phone"))
    c.append("<h2>E · The panel at 340 px</h2>")

    def P(body):
        return panel_html(body)
    R(F("23 · Guided, Relative to, Time", "Four guided rows with their length. Relative to is the same five-way choice as the stage strip (wrapped to rows of three as the live control does with five). Time has span, speed, date, clock and Back to now.", P([guided_section(True), relative_section("sun", False, True), time_section("year", D_DEF, True), angles_section({"tilt"}, "sun", D_DEF, "ldn", False)])),
      F("24 · Angles", "Eight toggles, each with a colour key line, a name and its value now. A toggle that is on but not drawn in this view says where it is (never disabled).", P([guided_section(False), relative_section("you", False, False), angles_section({"tilt", "decl", "noon", "moon_eq"}, "you", D_DEF, "ldn", True)])),
      F("25 · Scale, Place, What each model predicts", "True scale facts as readouts; the place with the two links to Sunrise & sunset and the Analemma; the model rows, with the flat Moon’s tilt saying it doesn’t.", P([scale_section(True, True), place_section("ldn", True), predicts_globe(D_DEF, "ldn", True)])))
    R(F("26 · Flat: Monopole", "Frames are disc, Sun and You. One state block says what is stated, what is ours and what is not said. Rows that are not said keep their place.", panel_html([guided_section(False, True), relative_section("disc", True, True), flat_angles_section(D_DEF, "ldn", True), predicts_flat(D_DEF, "ldn", "monopole", False)])),
      F("27 · Flat: Pac-Man", "The Sun and Moon are a What if (subpoint); the tilts and why eclipses are rare are not said.", panel_html([relative_section("disc", True, False), predicts_flat(D_DEF, "ldn", "periodic", True)])),
      F("28 · Flat: Bi-polar", "Nothing flat is predicted; every flat row says so and the reasons come from the same strings the app already carries.", panel_html([relative_section("disc", True, False), flat_angles_section(D_DEF, "ldn", True, True), predicts_flat(D_DEF, "ldn", "bipolar", False)])))
    c.append("<h2>F · Arc and label style, and notes for Vikram, Karan, Rohan, Siddharth</h2>")
    c.append(ds.notes(NOTES))
    return page("\n".join(c))


NOTES = [
    ("What this is", "Layout for Demo 10 only. Figures are computed in gen/rel.py from low-precision mean elements and are layout samples; Karan’s core and RELATIVE-DATA.md carry the cited values. Nothing here is a solver."),
    ("The frame control", "“Relative to”: The Sun, The stars, The Earth, You, The Moon (flat: The disc, The Sun, You). One state, two controls: a strip of five chips on the stage (36 px buttons in a 44 px bar, 44 px buttons on touch; a radiogroup) and the same choice in the panel’s Relative to section (wrapped to rows of three, as the live segmented control does for five). The pill names the model only; the strip says which frame. Phone: the strip is full width under the pill. Switching eases the camera in 0.5 s (instant with reduced motion). Left and right arrows move along the strip."),
    ("Same instant in every frame", "Only the frame changes between frames 1–6: the date and clock are the same, the objects are the same, and the labels follow the objects. A frame that cannot draw an angle says so (see Angles)."),
    ("Arc and label style (the new component)", "An angle arc is a 2.2 px round-capped arc about the vertex, between two dashed reference lines, drawn in the plane of the two directions so it is true on screen as well as in 3D. A label chip is dark at 84% with a 1 px outline in the arc’s colour, 12 px text: the name in regular and the value in semibold, an optional second line for a range, and a leader line to the arc’s middle. Colour keys the kind and never carries the meaning: ivory = Earth’s angles, silver = the Moon’s, gold = the Sun’s and the noon height. The name is always in words. The far half of a ring is 30% and sits under the ball; the near half is full and over it."),
    ("Angles", "Eight toggles: Earth’s axial tilt (23.44°), ecliptic to the celestial equator (23.44°), the Moon’s orbit to the ecliptic (5.14°), to Earth’s equator (18.3° to 28.6°, today’s value shown), the Moon’s axis to the ecliptic (1.54°), orbit shape (0.0167), the Sun’s declination today, the noon Sun height here. Each row has a colour key, the name and the value now. A toggle that is on but not drawn in this frame stays enabled and says “Not drawn in this view. Try …”; it is never greyed. Defaults per frame: Sun: axial tilt; Stars: tilt and ecliptic to equator; Earth: declination and the range; You: declination and noon height; Moon: axis and orbit tilt."),
    ("Time", "The scrubber is one row on the stage (44 px play or pause, the slider, the date) at the bottom on desktop and above the sheet on a phone, so it is always reachable. Three spans in the panel: a day, a year, 18.6 years. Speed ×1, ×4, ×16 (×1 is an hour a second, ten days a second, a year a second). Back to now. The play button is a pause button while anything moves (WCAG 2.2.2); reduced motion starts paused."),
    ("Scale", "Schematic (default) and True scale are one control in the panel and a standing chip on the stage that says which, in words. Schematic: Earth, Moon and Sun are drawn larger than they are and the Moon’s orbit is drawn wide; angles are true. True scale: the Sun is a 2 px dot, Earth is 0.02 px (a ring marker, said in the label), a ruler says what 100 px is worth and the Moon is not separable. Offer: a “Zoom to Earth and the Moon” step in true scale (Vikram’s call; not drawn)."),
    ("Orbit shape", "The true orbit is solid. The dashed clay ring is 20 times the true eccentricity and says so in the caption; Earth stays on the true ring. Perihelion and aphelion are named. The caption says the shape is not the cause of the seasons."),
    ("Guided", "Four presets (Why seasons, Why not an eclipse every month, Why we always see one face of the Moon, Why the noon Sun is higher in summer), each three steps. Starting one sets the frame, the span, the angles and the date, shows a card (title, “Step 2 of 3”, one sentence, Back, Next, Exit), and leaves every control live; touching one ends the guide. The card replaces the one-line caption. Only “Why seasons” step 1 and “Why not an eclipse every month” step 2 are drawn; the sentences are drafts for Karan to cite. On the flat model the eclipse and Moon-face presets show This model doesn’t say and do not start."),
    ("You: noon height", "Noon height = 90° minus the gap between the latitude and the declination. The brief’s 90° − latitude + declination is right for a northern place with the Sun to its south and overshoots 90° for a southern place with the Sun to its north (Hervey Bay in February is about 80°, not 100°). Karan to write the core with the absolute gap; the view turns to face the side the Sun is on."),
    ("Moon frame", "Earth is drawn at its size ratio to the Moon (about 3.7 to 1) and hangs in one place; distances are schematic and the Sun and stars are directions only. The arcs are the Moon’s orbit axis (5.14° from the ecliptic’s) and the Moon’s own axis (1.54°, on the opposite side of the ecliptic pole from the orbit’s pole: Karan to confirm this Cassini-state arrangement). The Moon’s maria are original drawing positions."),
    ("Flat frames", "Only what the app already states: the Sun 4,828 km up and 51.5 km wide, the circle of light, the Disc scale default (the Equator). The Moon’s height and circuit are layout placeholders until Karan’s table. The Sun frame (disc turns under the Sun) is a change of viewpoint of the same circuit, so it has no What if chip; Vikram and Karan to confirm that this is how the app should treat it. Pac-Man: the Sun and Moon show as a What if with the standing chip; Bi-polar: nothing is drawn."),
    ("Doesn’t say", "Always in words: This model doesn’t say, with the hollow-dot row, the same as Sunrise and the Moon’s face. It covers the Earth’s tilt, the Moon’s orbit tilt, the Moon’s axis and why eclipses are rare. If Karan finds a flat source that states one of these, the row shows the quotation and its source and the chip changes to Stated."),
    ("Accessibility", "Text is 12 px or more; the scrubber and its play button are 44 px targets (the strip’s buttons are 36 px, 44 px on touch); every arc is named in words; far and near halves are also told apart by opacity; dashed means construction or hidden-from-view in the legend, never colour alone; reduced motion makes the frame switch instant and starts paused; reduced transparency makes the label chips opaque."),
    ("Performance", "One scene at a time: about 230 star points, three rings, two balls and Earth’s land as one path. Earth’s land is redrawn per frame; at ×16 cache the coastline as unit vectors (Vikram)."),
    ("Open", "(1) Karan: the noon-height form. (2) Arjun or Kyle: the guided sentences are drafts. (3) Vikram: whether a true-scale zoom step exists, and whether the flat Sun frame is a viewpoint (no chip) or a What if. (4) Karan: the flat Moon’s height and circuit for each map. (5) Rohan: the stage strip and the panel share one radiogroup."),
]


def page(body):
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=1600"><title>Relative to · Parallax design</title>
<link rel="stylesheet" href="../../src/styles/app.css"><link rel="stylesheet" href="disc-scale.css"><link rel="stylesheet" href="flat-map.css"><link rel="stylesheet" href="flat-states.css"><link rel="stylesheet" href="spinning-air.css"><link rel="stylesheet" href="relative.css"></head>
<body class="ds-body"><div class="ds-page"><h1>Relative to… (Demo 10)</h1>
{body}
</div></body></html>
"""


if __name__ == "__main__":
    with open(OUT, "w") as fh:
        fh.write(build())
    print("ok", OUT)
