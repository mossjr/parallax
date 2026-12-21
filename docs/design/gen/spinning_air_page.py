"""Demo 8, "Spinning air" (hurricanes and cyclones): layout and controls mock-up.   python3 spinning_air_page.py  ->  ../spinning-air.html
Serve the REPO ROOT (the page links ../../src/styles/app.css and the earlier design CSS).

What is drawn (Arjun's brief, ARCHITECTURE 6.12 is Vikram's and decides the solver):
  A  the stage in the two modes (Snow globe, Simulate reality), in both reference frames (Space, Earth), the storm-seed states, the flat model
  B  the panel sections at 340 px, the gallery, the observed rule, the flat model's panel
  C  a phone
  D  notes: behaviour, touch and keyboard routes, open questions

Honesty rules: every number is computed in air.py (SAMPLE, oracle to confirm); storm names and years are from memory and Karan's cited table
replaces them; positions of the storms are DRAWING positions; the streak drawings are not a solver; image slots are slots (no picture is faked).
"""
import math
import os
import random
import re

import numpy as np

import air
import disc_scale_page as ds
import flat_map_page as fm
import flat_states_page as fs
import geo

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "spinning-air.html")
LAND = geo.load_land(os.path.join(HERE, "land110.json"))
uid = ds.uid
IVORY, STEEL, CLAY = "#F3EEE2", "#8DB6DD", "#E39A68"
AIR = "#D6E6F7"
FONT = 'font-family="Geist, sans-serif"'
W, H = 1100, 640

ICON = dict(
    back='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
    left='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
    right='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    up='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    down='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
    pause='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg>',
    wind='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h11a3 3 0 1 0-3-3M3 15h15a3 3 0 1 1-3 3M3 12h7"/></svg>',
    cam='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-2h6l2 2h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    globe=ds.ICON_ORBIT,
)


def spin_icon(ccw, size=18):
    """a circular arrow: counter-clockwise or clockwise as seen on the screen"""
    if ccw:
        d = '<path d="M5 12a7 7 0 1 0 2.2-5.1"/><path d="M5 4.5V8h3.5"/>'
    else:
        d = '<path d="M19 12a7 7 0 1 1-2.2-5.1"/><path d="M19 4.5V8h-3.5"/>'
    return f'<svg viewBox="0 0 24 24" width="{size}" height="{size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{d}</svg>'


# ------------------------------------------------------------------ panel parts
def field(label, inner, hint=None):
    h = ""
    if hint:
        h = f'<p class="hint" id="{uid("hint")}">{hint}</p>'
    lab = f'<div class="field-label">{label}</div>' if label else ""
    return f'<div class="field">{lab}{inner}{h}</div>'


def seg(label, opts, i, hint=None, disabled=False):
    n = len(opts)
    d = " disabled" if disabled else ""
    b = "".join(f'<button class="seg-opt" type="button" role="radio" data-value="{k}" aria-checked="{"true" if j == i else "false"}" tabindex="{0 if j == i else -1}"{d}><span>{t}</span></button>' for j, (k, t) in enumerate(opts))
    return field(label, f'<div class="seg" role="radiogroup" aria-label="{label}" style="--n: {n}; --i: {i};"><span class="seg-pill" aria-hidden="true"></span>{b}</div>', hint)


def btn(text, kind="secondary", icon="", disabled=False, cls=""):
    d = " disabled" if disabled else ""
    return f'<button class="btn btn-{kind} {cls}" type="button"{d}>{icon}<span>{text}</span></button>'


def slider(label, out, pct, marks, hint=None):
    sid = uid("sl")
    tk = "".join(f'<button class="slider-tick{" is-on" if abs(p - pct / 100) < 0.04 else ""}" type="button" title="{t}" aria-label="{t}" style="--p: {p};"><span class="slider-tick-text">{t}</span></button>' for p, t in marks)
    inner = (f'<label class="field-label" for="{sid}"><span>{label}</span><output class="slider-out" for="{sid}">{out}</output></label>'
             f'<div class="slider-marked"><input class="slider" type="range" id="{sid}" min="0" max="100" value="{pct}" aria-valuetext="{out}" style="--fill: {pct}%;">'
             f'<div class="slider-ticks" role="group" aria-label="{label} marks">{tk}</div></div>')
    return field("", inner, hint)


def toggle(text, on=False):
    return f'<button class="chip-toggle" type="button" aria-pressed="{"true" if on else "false"}"><span class="chip-check">✓</span>{text}</button>'


def push_pad():
    names = [("left", "Push the surface left"), ("right", "Push the surface right"), ("up", "Push the surface up"), ("down", "Push the surface down")]
    b = "".join(f'<button class="btn btn-secondary sa-push-btn" type="button" aria-label="{n}">{ICON[k]}</button>' for k, n in names)
    return field("Give it a push", f'<div class="sa-push" role="group" aria-label="Give the globe a push">{b}</div>', "Same as dragging. Arrow keys do it too when the globe has focus.")


def presets(sel=None):
    chips = "".join(f'<button class="chip-btn place-chip" type="button" aria-pressed="{"true" if p["id"] == sel else "false"}">{p["name"]}</button>' for p in air.PRESETS)
    return f'<p class="chips-title">On record</p><div class="chips">{chips}</div>'


def spin_row(ccw, text):
    return f'<span class="sa-spinrow">{spin_icon(ccw)}<span>{text}</span></span>'


def observed_card():
    return ('<div class="sa-observed"><span class="fm-chip is-stated">Observed</span><p>Every tropical cyclone on record turns counter-clockwise in the northern hemisphere and clockwise in the southern.</p>'
            '<p class="photo-credit">Source line: NOAA or Bureau of Meteorology page, title and link from Karan’s table.</p></div>')


def sec(key, title, body, open_=True, icon="wind"):
    sid, bid = uid("ph"), uid("pb")
    head = f'<button class="section-head" type="button" id="{sid}" aria-expanded="{"true" if open_ else "false"}" aria-controls="{bid}">{ICON[icon]}<span class="section-title">{title}</span>{ds.ICON_CHEV}</button>'
    if not open_:
        return f'<section class="section" data-section="{key}">{head}</section>'
    return f'<section class="section" data-section="{key}">{head}<div class="section-body" id="{bid}" role="region" aria-labelledby="{sid}">{body}</div></section>'


def model_section(flat=False, open_=False):
    body = seg("Model of the Earth", [("globe", "Globe"), ("flat", "Flat")], 1 if flat else 0, "Both show the same storms. Only the geometry changes.")
    return sec("model", "Model and view", body, open_, "globe")


MODE_HINT = {
    "snow": "Drag or flick the globe to spin it about any axis. Right-drag, Shift-drag or two fingers look around. The air lags, then the ground drags it along.",
    "reality": "The globe turns once a day, sped up. Click or tap the globe to drop a low-pressure centre (up to 4).",
}
REF_HINT = {
    "space": "You float beside the Earth. The globe turns, and moving air keeps its heading while the ground turns under it.",
    "earth": "You ride with the ground. The ground holds still, and the same air curves.",
}
EARTH_SPIN_HINT = "In the Earth view the ground holds still while you spin it, so only the air moves."
LABEL_REALITY = "Spin at Earth’s rate"   # Arjun's brief says "Simulate reality"; see the note on wording


def air_section(mode="snow", ref="space", sel=None, none=False, spin_on=True, seeds=0, picked=False):
    hint = MODE_HINT[mode] + (" " + EARTH_SPIN_HINT if (mode == "snow" and ref == "earth") else "")
    modeseg = seg("What the globe does", [("snow", "Snow globe"), ("reality", LABEL_REALITY)], 0 if mode == "snow" else 1, hint)
    refseg = seg("Reference", [("space", "Space"), ("earth", "Earth")], 0 if ref == "space" else 1, REF_HINT[ref])
    if mode == "snow":
        ctl = field("", btn("Stop the globe", "primary", disabled=not spin_on))
        ctl += push_pad()
    else:
        ctl = field("", btn("Pause time", "primary", ICON["pause"]))
        ctl += slider("One day lasts", "24 s", 25, [(0.03, "12 s"), (0.25, "24 s"), (0.97, "60 s")], "How fast the globe turns. A day is 24 hours of Earth time whichever you choose.")
        ctl += slider("Storm strength", "Medium", 50, [(0.04, "Weak"), (0.5, "Medium"), (0.96, "Strong")], "How deep the low-pressure centre is. Drawn about 4 times larger than a real storm so it can be seen.")
        ctl += field("", f'<div class="chips">{toggle("Show the band near the equator")}</div>', "About 5° either side of the equator.")
        ctl += field("", f'<div class="sa-pair">{btn("Remove this storm", "quiet", disabled=not picked)}{btn("Clear all", "quiet", disabled=seeds == 0)}</div>')
    return sec("air", "Spinning air", modeseg + refseg + ctl, True, "wind")


TRACK_SRC = "NOAA NHC HURDAT2"   # placeholder name: Karan's table decides the source id for each storm


def storm_card(p):
    north = p["lat"] > 0
    word = "counter-clockwise" if north else "clockwise"
    return (f'<div class="sa-card" role="group" aria-label="{p["name"]}"><b>{p["name"]}</b><span class="sa-sub">{p["where"]} · {p["year"]}</span>'
            + spin_row(north, f'{"Northern" if north else "Southern"} hemisphere · recorded: {word}')
            + f'<span class="sa-sub">Track from {TRACK_SRC}. The air is the model’s. The low follows the recorded path.</span>'
            + '<span class="sa-compare"><span>Model turns</span><b>' + word.capitalize() + '</b><span>Recorded</span><b>' + word.capitalize() + '</b></span></div>')


def storms_section(sel=None, open_=True):
    body = presets(sel) + (storm_card(next(p for p in air.PRESETS if p["id"] == sel)) if sel else '<p class="hint">Choose a storm to place its low on the recorded track and see how the air turns.</p>')
    return sec("storms", "Storms on record", body, open_, "cam")


def predict_section(lat=26.0, lon=-89.0, flat_view=False, open_=True, spin_val="+0.031", life="Holding · day 1.5", block=True):
    ns = "N" if lat >= 0 else "S"
    ew = "W" if lon < 0 else "E"
    f = air.f_of(lat)
    t = air.inertial_h(lat)
    word = air.spin_word(lat)
    sense = word.capitalize() if word != "none" else "No turning"
    near_eq = word == "none"
    rows = fs.readout("Storm seed at", f"{abs(lat):.1f}° {ns}, {abs(lon):.1f}° {ew}", "default")
    rows += fs.readout("Globe model predicts", sense, "model-globe")
    rows += fs.readout("Flat model predicts", "", none=True)
    rows += fs.readout("Observed", word.capitalize() if not near_eq else "No storms form here", "observed")
    rows += fs.readout("Coriolis strength f at the seed", air.sci(abs(f)), "model-globe", "per s")
    rows += fs.readout("Inertial circle, Earth time", f"{t:.1f}", "model-globe", "h")
    rows += fs.readout("Inertial circle, on screen", f"{24.0 / (2 * abs(math.sin(math.radians(lat)))):.0f}", "model-globe", "s") if not near_eq else ""
    rows += fs.readout("Simulated spin", ("None: the low fills" if near_eq else f"{sense} {spin_val} R² per s"), "default")
    rows += fs.readout("Storm life", life, "default")
    if near_eq:
        rows += '<p class="note fm-unused">Too close to the equator: the Coriolis term is too weak to turn the inflow, so the low fills.</p>'
    if flat_view:
        blk = fs.state_block([("D", "Why air turns:", "the sources state no cause for the spin of cyclones."),
                              ("D", "How air moves over the map:", "no source gives it, so no air is drawn.")]) if block else ""
        rows = blk + fs.readout("Flat model predicts", "", none=True) + fs.readout("Observed", "Counter-clockwise in the north, clockwise in the south", "observed")
    return sec("predict", "What each model predicts", rows, open_, "cam")


def gallery_section(p=None, n=1, total=3, empty=False, open_=True):
    p = p or air.PRESETS[0]
    if empty:
        body = '<p class="note">No openly licensed photo found yet</p>'
    else:
        north = p["lat"] > 0
        cap = f'{p["name"]}, {p["where"]}, seen from space.'
        body = (f'<figure class="photo-card"><div class="photo-frame"><div class="sa-slot"><span>Image slot</span><small>A NASA or NOAA satellite image, public domain, from Karan’s table</small></div>'
                f'<span class="photo-badge">Observed</span><div class="photo-pager"><span class="photo-step">{ICON["left"]}</span><span class="photo-label">{n} / {total}</span><span class="photo-step">{ICON["right"]}</span></div></div>'
                f'<figcaption class="photo-meta"><p class="photo-cap">{cap}</p>'
                + spin_row(north, ("Northern hemisphere · counter-clockwise" if north else "Southern hemisphere · clockwise"))
                + '<p class="photo-credit">Credit line: author, licence and link, as Karan records them.</p></figcaption></figure>')
    return sec("photos", "Satellite images", body, open_, "cam")


def panel(inner, title="Spinning air", w=340, phone=False):
    return ds.panel(title, inner, w, phone)


# ------------------------------------------------------------------ stage drawing
def tag(x, y, text, dashed=False, anchor="start", colour=IVORY):
    wd = 6.6 * len(text) + 22
    x0 = x if anchor == "start" else x - wd
    da = ' stroke-dasharray="3 3"' if dashed else ""
    return (f'<rect x="{x0:.1f}" y="{y - 13:.1f}" width="{wd:.1f}" height="26" rx="13" fill="#07090D" fill-opacity=".8" stroke="{CLAY if dashed else "#F3EEE2"}" stroke-opacity="{1 if dashed else .28}"{da}/>'
            f'<text x="{x0 + 11:.1f}" y="{y + 4.5:.1f}" fill="{colour}" font-size="12" {FONT}>{text}</text>')


def stars_svg(view, n=140, seed=3):
    """about 300 fixed points in the app (inertial places); here a still sample, outside the globe, just so Space reads as space"""
    rng = random.Random(seed)
    out = []
    while len(out) < n:
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        if math.hypot(x - view.cx, y - view.cy) > view.R * 1.06 and x < W - 372:
            out.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rng.choice([.7, .9, 1.2])}" fill="#F6F1E6" fill-opacity="{rng.choice([.25, .4, .6])}"/>')
    return "".join(out)


def globe_svg(view, band=False):
    cx, cy, R = view.cx, view.cy, view.R
    gid = uid("gl")
    land = geo.land_paths_ortho(LAND, view, 2.5)
    grat = geo.graticule_ortho(view, 30, 30)
    s = stars_svg(view) + (f'<defs><radialGradient id="{gid}" cx="{cx - .3 * R:.0f}" cy="{cy - .35 * R:.0f}" r="{1.5 * R:.0f}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#1D3355"/><stop offset="1" stop-color="#0A1526"/></radialGradient>'
         f'<pattern id="{gid}h" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="7" stroke="{IVORY}" stroke-opacity=".38" stroke-width="1.4"/></pattern></defs>'
         f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="url(#{gid})"/><path d="{land}" fill="#2B4163" fill-opacity=".9"/><path d="{grat}" fill="none" stroke="{IVORY}" stroke-opacity=".09"/>')
    if band:
        ring = [air.vec(lo, air.NO_SPIN_DEG) for lo in np.linspace(-180, 180, 120)] + [air.vec(lo, -air.NO_SPIN_DEG) for lo in np.linspace(180, -180, 120)]
        bp = view.ring_path([r for r in ring])
        if bp:
            s += f'<path d="{bp}" fill="url(#{gid}h)" fill-opacity=".9"/>'
        for lat in (air.NO_SPIN_DEG, -air.NO_SPIN_DEG):
            for p in view.line_paths([air.vec(lo, lat) for lo in np.linspace(-180, 180, 240)]):
                s += f'<path d="{p}" fill="none" stroke="{IVORY}" stroke-opacity=".55" stroke-dasharray="4 4"/>'
    s += f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="{STEEL}" stroke-opacity=".5" stroke-width="1.6"/>'
    return s


def view_seeds(view, n, rng, rmax=0.95):
    out = []
    while len(out) < n:
        x, y = rng.uniform(-1, 1), rng.uniform(-1, 1)
        if x * x + y * y < rmax * rmax:
            out.append(view.u * x + view.v * y + view.w * math.sqrt(1 - x * x - y * y))
    return out


def storm_seeds(lat, lon, n, rng, max_km=1900.0):
    c = air.vec(lon, lat)
    e, nn = air.enu(c)
    out = []
    for _ in range(n):
        d = max_km * math.sqrt(rng.random()) / air.R
        b = rng.random() * 2 * math.pi
        out.append(c * math.cos(d) + (e * math.cos(b) + nn * math.sin(b)) * math.sin(d))
    return out


def streaks(view, seeds, vfun, n, h, min_len=3.0, boost=1.0, scale=70.0, width=1.5):
    out = []
    for p0 in seeds:
        sc = [view.proj(p) for p in air.trace(p0, vfun, n, h)]
        if any(z <= 0.08 for _, z in sc):
            continue
        xy = [a for a, _ in sc]
        ln = sum(math.dist(a, b) for a, b in zip(xy, xy[1:]))
        if ln < min_len:
            continue
        op = min(1.0, 0.3 + ln / scale) * boost
        m = len(xy) // 2
        d1 = "M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in xy[:m + 1])
        d2 = "M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in xy[m:])
        out.append(f'<path d="{d1}" fill="none" stroke="{AIR}" stroke-opacity="{op * .4:.2f}" stroke-width="{width - .1}" stroke-linecap="round"/>'
                   f'<path d="{d2}" fill="none" stroke="{AIR}" stroke-opacity="{op:.2f}" stroke-width="{width + .1}" stroke-linecap="round"/>'
                   f'<circle cx="{xy[-1][0]:.1f}" cy="{xy[-1][1]:.1f}" r="1.7" fill="{AIR}" fill-opacity="{min(1, op + .1):.2f}"/>')
    return "".join(out)


def dots(view, seeds, r=1.5, op=.55):
    out = []
    for p in seeds:
        (x, y), z = view.proj(p)
        if z > 0.08:
            out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{AIR}" fill-opacity="{op}"/>')
    return "".join(out)


def arrow_head(p, d, size=9, colour=IVORY, op=1.0):
    n = math.hypot(*d) or 1
    dx, dy = d[0] / n, d[1] / n
    nx, ny = -dy, dx
    pts = [(p[0] + dx * size, p[1] + dy * size), (p[0] - dx * 2 + nx * size * .55, p[1] - dy * 2 + ny * size * .55), (p[0] - dx * 2 - nx * size * .55, p[1] - dy * 2 - ny * size * .55)]
    return f'<polygon points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in pts)}" fill="{colour}" fill-opacity="{op}"/>'


def screen_xy(view, q):
    return (view.cx + view.R * float(q @ view.u), view.cy - view.R * float(q @ view.v))


def spin_ring(view, axis, label="", r=0.30, h=1.12, span=250, start=-30, colour=IVORY, labelpos=None):
    """a curved arrow around an axis (right-hand turn about +axis); drawn in the picture plane"""
    a = np.array(axis, float)
    a /= np.linalg.norm(a)
    t = np.cross(a, [0, 0, 1.0])
    if np.linalg.norm(t) < 1e-6:
        t = np.array([1.0, 0, 0])
    b1 = t / np.linalg.norm(t)
    b2 = np.cross(a, b1)
    pts = []
    for k in range(41):
        g = math.radians(start + span * k / 40)
        pts.append(screen_xy(view, a * h + r * (b1 * math.cos(g) + b2 * math.sin(g))))
    d = "M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in pts)
    s = f'<path d="{d}" fill="none" stroke="{colour}" stroke-width="2" stroke-linecap="round" stroke-opacity=".9"/>'
    s += arrow_head(pts[-1], (pts[-1][0] - pts[-3][0], pts[-1][1] - pts[-3][1]), 10, colour)
    if label:
        lx, ly = labelpos or (pts[0][0] + 14, pts[0][1] - 18)
        s += tag(lx, ly, label)
    return s


def axis_line(view, axis, ln=1.34):
    a = np.array(axis, float)
    a /= np.linalg.norm(a)
    p0, p1 = screen_xy(view, -a * ln), screen_xy(view, a * ln)
    return (f'<line x1="{p0[0]:.1f}" y1="{p0[1]:.1f}" x2="{p1[0]:.1f}" y2="{p1[1]:.1f}" stroke="{IVORY}" stroke-opacity=".5" stroke-dasharray="5 5"/>'
            f'<circle cx="{p1[0]:.1f}" cy="{p1[1]:.1f}" r="3" fill="{IVORY}" fill-opacity=".8"/>')


def ghost_pointer(x, y, label="Drag or flick to spin it"):
    """the first-visit drag cue: a pointer dot, a short arc to follow and a label"""
    return (f'<path d="M{x + 70} {y + 26} Q{x} {y - 40} {x - 92} {y + 10}" fill="none" stroke="{IVORY}" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round" stroke-opacity=".8"/>'
            + arrow_head((x - 92, y + 10), (-1, .5), 10, IVORY, .9)
            + f'<circle cx="{x + 70}" cy="{y + 26}" r="19" fill="{IVORY}" fill-opacity=".14" stroke="{IVORY}" stroke-opacity=".85" stroke-width="2"/><circle cx="{x + 70}" cy="{y + 26}" r="5" fill="{IVORY}"/>'
            + tag(x - 40, y - 52, label))


def ghost_seed(view, lat, lon, text, plain=False):
    (x, y), _ = view.proj(air.vec(lon, lat))
    da = "" if not plain else ' stroke-dasharray="3 4"'
    s = (f'<circle cx="{x:.1f}" cy="{y:.1f}" r="22" fill="{IVORY}" fill-opacity=".08" stroke="{IVORY}" stroke-width="1.8"{da}/>'
         f'<path d="M{x - 30:.1f} {y:.1f}H{x - 10:.1f}M{x + 10:.1f} {y:.1f}H{x + 30:.1f}M{x:.1f} {y - 30:.1f}V{y - 10:.1f}M{x:.1f} {y + 10:.1f}V{y + 30:.1f}" stroke="{IVORY}" stroke-width="1.6" stroke-linecap="round"/>')
    return s + tag(x + 32, y - 28, text)


def storm_marks(view, p, ccw, ref, r=96, label=None, selected=False, combined=None):
    (x, y), _ = view.proj(air.vec(p["lon"], p["lat"]))
    a0, a1 = (-60, -330) if ccw else (-120, 150)   # screen angles; decreasing = counter-clockwise on the screen
    pts = [(x + r * math.cos(math.radians(a)), y + r * math.sin(math.radians(a))) for a in np.linspace(a0, a1, 40)]
    d = "M" + "L".join(f"{px:.1f},{py:.1f}" for px, py in pts)
    s = ""
    if ref == "earth":
        s += f'<path d="{d}" fill="none" stroke="{IVORY}" stroke-width="2" stroke-linecap="round" stroke-opacity=".9"/>'
        s += arrow_head(pts[-1], (pts[-1][0] - pts[-3][0], pts[-1][1] - pts[-3][1]), 10)
        if not combined:
            s += tag(x + 16, y - r - 24, "Counter-clockwise" if ccw else "Clockwise")
    ring = f'<circle cx="{x:.1f}" cy="{y:.1f}" r="15" fill="none" stroke="{IVORY}" stroke-width="2"/>' if selected else ""
    s += ring + f'<circle cx="{x:.1f}" cy="{y:.1f}" r="8" fill="#8DB6DD" fill-opacity=".3" stroke="{STEEL}" stroke-width="2"/><text x="{x:.1f}" y="{y + 4:.1f}" text-anchor="middle" fill="{IVORY}" font-size="11" font-weight="600" {FONT}>L</text>'
    if combined:   # one tag, above a northern storm and below a southern one, so two storms never share a gap
        s += tag(x - 20, (y - r - 24) if ccw else (y + r + 30), combined)
    else:
        s += tag(x + 16, y + r + 30, label or f'{p["name"]} · seed')
    if ref == "space":
        e, _n = air.enu(air.vec(p["lon"], p["lat"]))
        q = air.vec(p["lon"], p["lat"])
        tip = screen_xy(view, q + e * 0.17)
        s += f'<line x1="{x:.1f}" y1="{y:.1f}" x2="{tip[0]:.1f}" y2="{tip[1]:.1f}" stroke="{CLAY}" stroke-width="2" stroke-dasharray="3 4"/>' + arrow_head(tip, (tip[0] - x, tip[1] - y), 9, CLAY)
        s += tag(tip[0] + 10, tip[1] - 4, "The ground turns east", dashed=False)
    return s


# ------------------------------------------------------------------ screens
def screen(svg, top, panel_html, hint, legend="", extra="", w=W, h=H):
    return (f'<div class="sa-screen" style="width:{w}px;height:{h}px"><svg class="sa-svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" aria-hidden="true">{svg}</svg>'
            f'<div class="sa-top"><span class="chip sa-menu">{ICON["back"]}<span>Menu</span></span>{top}</div>{extra}'
            f'<div class="sa-beads">{fs.CLUSTER}</div><p class="sa-hint">{hint}</p>{legend}{panel_html}</div>')


def legend(ref, storms=False):
    rel = "the ground" if ref == "earth" else "space"
    more = '<span class="sa-legend-2">Storms are drawn about 4 times larger than real ones so they can be seen.</span>' if storms else ""
    return (f'<div class="sa-legend"><svg width="46" height="12" viewBox="0 0 46 12" aria-hidden="true"><path d="M2 6H40" stroke="{AIR}" stroke-width="1.6" stroke-linecap="round" stroke-opacity=".45"/><path d="M20 6H40" stroke="{AIR}" stroke-width="1.8" stroke-linecap="round"/>'
            f'<circle cx="41" cy="6" r="2" fill="{AIR}"/></svg><span>Streaks are air. Longer and brighter means faster, as seen from {rel}.{more}</span></div>')


def pill_text(ref):
    return ds.pill("Globe model · outside view · " + ("Space frame" if ref == "space" else "Earth frame"))


HINT_SNOW = "Drag or flick to spin · Right-drag to look around · Scroll to zoom"
HINT_REAL = "Click to drop a storm · Drag to look around · Scroll to zoom"


def snow_screen(stage, ref):
    rng = random.Random(8)
    view = geo.Ortho(-45, 20, 255, 390, 350)
    axis = np.array([0.30, 0.18, 0.94])
    svg = globe_svg(view)
    seeds = view_seeds(view, 330, rng)
    extra = ""
    if stage == "first":
        svg += dots(view, seeds, 1.4, .5) + ghost_pointer(405, 312)
        pan = panel(model_section() + air_section("snow", ref, spin_on=False) + storms_section(None, False) + predict_section(open_=False) + gallery_section(open_=False))
        return screen(svg, pill_text(ref), pan, HINT_SNOW, legend(ref))
    svg += axis_line(view, axis, 1.3) + spin_ring(view, axis, "Spin: one turn every 5 s", r=0.26, h=1.1, labelpos=(470, 62))
    if ref == "space":
        svg += dots(view, seeds, 1.4, .5)
        # a few short tails: the air has barely moved while the globe has
        svg += streaks(view, seeds[:140], air.solid_field(axis, 0.12, 0.2), 4, 0.03, 2.0, .8)
        extra = '<div class="sa-callout" style="left:16px;top:68px"><b>Just after a flick</b><span>The globe turns under the camera. The air lags behind it.</span></div>'
    else:
        svg += streaks(view, seeds[:190], air.solid_field(axis, 0.5, 0.9, [0.7, -0.5, 0.3]), 14, 0.034, min_len=6.0, boost=0.8, width=1.3)
        extra = '<div class="sa-callout" style="left:16px;top:68px"><b>A moment later</b><span>You ride with the ground, so it holds still while you spin it. Only the air moves, sliding and swirling over it.</span></div>'
    pan = panel(model_section() + air_section("snow", ref) + storms_section(None, False) + predict_section(open_=False) + gallery_section(open_=False))
    return screen(svg, pill_text(ref), pan, HINT_SNOW, legend(ref), extra)


def storm_screen(pid, ref, band=False, ghost=None, empty=False, filling=None):
    p = next(q for q in air.PRESETS if q["id"] == pid) if pid else None
    rng = random.Random(21)
    if p:
        view = geo.Ortho(p["lon"], p["lat"], 390, 400, 330)
        ccw = p["lat"] > 0
    else:
        view = geo.Ortho(-70, 22, 300, 390, 340)
    svg = globe_svg(view, band) + axis_line(view, [0, 0, 1], 1.22)
    extra = ""
    if p:
        sp = ref == "space"
        fn = air.storm_field(p["lat"], p["lon"], 1 if ccw else -1, 1.0, 0.12 if sp else 1.0)
        svg += dots(view, view_seeds(view, 160, rng), 1.2, .28)
        svg += streaks(view, storm_seeds(p["lat"], p["lon"], 105 if not sp else 90, rng), fn, 16, 0.02 if not sp else 0.016, min_len=4.0, boost=0.85, scale=60.0, width=1.2)
        svg += storm_marks(view, p, ccw, ref, selected=True)
        if sp:
            extra = '<div class="sa-callout" style="left:16px;top:68px"><b>Seen from space</b><span>Moving air keeps its heading while the ground turns under it. The curve you see on Earth is that turn.</span></div>'
    else:
        svg += dots(view, view_seeds(view, 200, rng), 1.3, .4)
    if ghost:
        svg += ghost_seed(view, *ghost)
    if filling:
        (x, y), _ = view.proj(air.vec(filling[1], filling[0]))
        svg += (f'<circle cx="{x:.1f}" cy="{y:.1f}" r="26" fill="none" stroke="{IVORY}" stroke-width="1.8" stroke-dasharray="3 4" stroke-opacity=".7"/>'
                f'<circle cx="{x:.1f}" cy="{y:.1f}" r="8" fill="#8DB6DD" fill-opacity=".15" stroke="{STEEL}" stroke-width="1.6" stroke-dasharray="3 3"/><text x="{x:.1f}" y="{y + 4:.1f}" text-anchor="middle" fill="{IVORY}" fill-opacity=".7" font-size="11" font-weight="600" {FONT}>L</text>'
                + tag(x + 34, y + 4, "Filling: too close to the equator to turn", dashed=True))
    if p:
        pan = panel(model_section() + air_section("reality", ref, pid, seeds=1, picked=True) + storms_section(pid) + predict_section(p["lat"], p["lon"], open_=True))
    elif filling:
        pan = panel(model_section() + air_section("reality", ref, None, seeds=1, picked=True) + predict_section(filling[0], filling[1], open_=True, life="Filling fast"))
    else:
        pan = panel(model_section() + air_section("reality", ref, None, none=True) + storms_section(None))
    return screen(svg, pill_text(ref), pan, HINT_REAL, legend(ref, bool(p or filling)), extra)


def pair_screen():
    """two seeds dropped by hand, one each side of the equator: the two turn opposite ways"""
    rng = random.Random(9)
    view = geo.Ortho(-70, 0, 300, 390, 340)
    seeds = [dict(name="Storm 1", lat=20.0, lon=-70.0), dict(name="Storm 2", lat=-20.0, lon=-70.0)]
    svg = globe_svg(view) + axis_line(view, [0, 0, 1], 1.22) + dots(view, view_seeds(view, 120, rng), 1.2, .25)
    for s in seeds:
        ccw = s["lat"] > 0
        fn = air.storm_field(s["lat"], s["lon"], 1 if ccw else -1, 1.0, 1.0, r0_km=700.0, reach_km=1900.0)
        svg += streaks(view, storm_seeds(s["lat"], s["lon"], 80, rng, 1500), fn, 16, 0.02, min_len=4.0, boost=0.85, scale=60.0, width=1.2)
    for s in seeds:
        svg += storm_marks(view, s, s["lat"] > 0, "earth", r=70, selected=s is seeds[0], combined=f'{s["name"]} · {abs(s["lat"]):.0f}° {"N" if s["lat"] > 0 else "S"} · {"counter-clockwise" if s["lat"] > 0 else "clockwise"}')
    pan = panel(model_section() + air_section("reality", "earth", None, seeds=2, picked=True) + predict_section(20.0, -70.0, open_=True, spin_val="+0.034", life="Forming · day 0.4"))
    return screen(svg, pill_text("earth"), pan, HINT_REAL, legend("earth", True))


TRACKS = {   # DRAWING positions only (lat, lon); Karan's cited tracks replace them
    "katrina": [(23, -76), (25, -80), (26, -85), (27, -89), (29.5, -89.6), (33, -89)],
    "haiyan": [(7, 150), (9, 140), (10, 131), (11, 125), (12, 118), (18, 108)],
    "yasi": [(-12, 165), (-14, 158), (-17, 150), (-18, 146), (-19.5, 141)],
    "catarina": [(-27, -52), (-28.5, -45), (-28.5, -48), (-28, -49.5)],
}


def flat_screen():
    cx, cy, Rr = 390, 300, 200
    disc = geo.Disc(Rr, cx, cy)       # r = R*(90-lat)/180, so the rim (the south pole) is at Rr
    svg = (f'<circle cx="{cx}" cy="{cy}" r="{Rr}" fill="#131A27" stroke="{CLAY}" stroke-width="2.6"/>'
           f'<path d="{disc.land(LAND, 2.5)}" fill="#2D3446" fill-opacity=".95"/><path d="{disc.graticule(30, 30)}" fill="none" stroke="{IVORY}" stroke-opacity=".09"/>'
           f'<circle cx="{cx}" cy="{cy}" r="3" fill="{IVORY}"/>')
    lab = ""
    for p in air.PRESETS:
        pts = [disc.proj(lo, la) for la, lo in TRACKS[p["id"]]]
        sel = p["id"] == "katrina"
        svg += f'<path d="M{"L".join(f"{x:.1f},{y:.1f}" for x, y in pts)}" fill="none" stroke="{IVORY}" stroke-width="{3 if sel else 2}" stroke-opacity="{.95 if sel else .6}" stroke-linecap="round" stroke-linejoin="round"/>'
        svg += arrow_head(pts[-1], (pts[-1][0] - pts[-2][0], pts[-1][1] - pts[-2][1]), 9, IVORY, .9) + f'<circle cx="{pts[0][0]:.1f}" cy="{pts[0][1]:.1f}" r="3.5" fill="{IVORY}"/>'
        x, y = pts[len(pts) // 2]
        ccw = p["lat"] > 0
        svg += f'<circle cx="{x:.1f}" cy="{y:.1f}" r="15" fill="#07090D" fill-opacity=".75" stroke="{IVORY}" stroke-width="1.6" stroke-opacity=".9"/><g transform="translate({x - 10:.1f},{y - 10:.1f})" color="{IVORY}">{spin_icon(ccw, 20)}</g>'
        lab += tag(x + 22, y + 2, p["name"].split(" ", 1)[1])
    svg += lab
    note = ('<div class="fm-st-note"><span class="fm-chip is-none">Doesn’t say</span><span>Why air turns, or how it moves over this map: this model doesn’t say, so no air is drawn. Tracks and spins shown are what was recorded.</span></div>')
    pan = panel(model_section(True, True) + fm.section("monopole", False)
                + storms_section("katrina", False) + predict_section(26.0, -89.0, flat_view=True) + gallery_section(air.PRESETS[0], 1, 3, open_=False))
    top = ds.pill("Flat model · Monopole disc")
    return screen(svg, top, pan, "Choose a storm to see its recorded track · Scroll to zoom", "", f'<div class="sa-obs">{spin_row(True, "Counter-clockwise in the north")}{spin_row(False, "Clockwise in the south")}<small>Observed</small></div>' + note)


# ================================================================== the flat model with the same physics (Kyle's addition to Demo 8)
FC = (390, 330)      # the disc's centre on the stage
FR = 215             # the disc's radius on the stage
K_UI = air.K_DEFAULT  # the shared Disc scale (D58 default); the readouts follow it
SPIN_SRC = "Karan to verify and cite"


def disc_xy(lat, lon):
    d = geo.Disc(FR, FC[0], FC[1])
    return d.proj(lon, lat)


def plane_field(x0, y0, sign, inflow=1.0, turn=1.0, r0=62.0, reach=190.0):
    """a storm on the disc plane in screen pixels: an inflow toward the low plus a turn (sign +1 counter-clockwise on the screen, 0 none)"""
    def fn(x, y):
        dx, dy = x - x0, y0 - y            # y up
        r = math.hypot(dx, dy)
        if r < 1e-6:
            return (0.0, 0.0)
        rr = r / r0
        g = rr / (1 + rr * rr) * math.exp(-(r / reach) ** 2)
        ur, ut = -inflow * g, sign * turn * g * 1.25
        vx = ur * dx / r + ut * (-dy / r)
        vy = ur * dy / r + ut * (dx / r)
        return (vx, -vy)
    return fn


def plane_streaks(pts, fn, n=15, step=5.0, width=1.2, boost=0.85, min_len=6.0):
    out = []
    for x, y in pts:
        path = [(x, y)]
        for _ in range(n):
            vx, vy = fn(*path[-1])
            m = math.hypot(vx, vy)
            if m < 1e-6:
                break
            k = step * min(1.6, 0.4 + m * 3)
            path.append((path[-1][0] + vx / m * k, path[-1][1] + vy / m * k))
        if len(path) < 4 or any(math.hypot(a - FC[0], b - FC[1]) > FR - 2 for a, b in path):
            continue
        ln = sum(math.dist(a, b) for a, b in zip(path, path[1:]))
        if ln < min_len:
            continue
        op = min(1.0, 0.3 + ln / 60) * boost
        m = len(path) // 2
        d1 = "M" + "L".join(f"{a:.1f},{b:.1f}" for a, b in path[:m + 1])
        d2 = "M" + "L".join(f"{a:.1f},{b:.1f}" for a, b in path[m:])
        out.append(f'<path d="{d1}" fill="none" stroke="{AIR}" stroke-opacity="{op * .4:.2f}" stroke-width="{width - .1}" stroke-linecap="round"/>'
                   f'<path d="{d2}" fill="none" stroke="{AIR}" stroke-opacity="{op:.2f}" stroke-width="{width + .1}" stroke-linecap="round"/>'
                   f'<circle cx="{path[-1][0]:.1f}" cy="{path[-1][1]:.1f}" r="1.6" fill="{AIR}" fill-opacity="{min(1, op + .1):.2f}"/>')
    return "".join(out)


def around(x0, y0, n, rmax, rng):
    out = []
    while len(out) < n:
        a, r = rng.random() * 2 * math.pi, rmax * math.sqrt(rng.random())
        out.append((x0 + r * math.cos(a), y0 + r * math.sin(a)))
    return out


def flat_dots(n, rng, op=.4, r=1.3):
    return "".join(f'<circle cx="{a:.1f}" cy="{b:.1f}" r="{r}" fill="{AIR}" fill-opacity="{op}"/>' for a, b in around(FC[0], FC[1], n, FR - 10, rng))


def disc_base():
    disc = geo.Disc(FR, FC[0], FC[1])
    s = stars_svg(geo.Ortho(0, 0, FR, FC[0], FC[1]), 110, 5)
    s += (f'<circle cx="{FC[0]}" cy="{FC[1]}" r="{FR}" fill="#131A27" stroke="{CLAY}" stroke-width="2.6"/>'
          f'<path d="{disc.land(LAND, 2.5)}" fill="#2D3446" fill-opacity=".95"/><path d="{disc.graticule(30, 30)}" fill="none" stroke="{IVORY}" stroke-opacity=".09"/>'
          f'<circle cx="{FC[0]}" cy="{FC[1]}" r="3" fill="{IVORY}"/>')
    return s


def circ_arrow(cx, cy, r, ccw=True, a0=-20, a1=250, colour=IVORY, width=2):
    """an arc with a head; ccw as seen on the screen"""
    sgn = -1 if ccw else 1
    pts = [(cx + r * math.cos(math.radians(sgn * a)), cy + r * math.sin(math.radians(sgn * a))) for a in np.linspace(a0, a1, 50)]
    d = "M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in pts)
    return (f'<path d="{d}" fill="none" stroke="{colour}" stroke-width="{width}" stroke-linecap="round" stroke-opacity=".9"/>'
            + arrow_head(pts[-1], (pts[-1][0] - pts[-3][0], pts[-1][1] - pts[-3][1]), 10, colour))


def outward_arrows(avoid=None):
    s = ""
    for ring in (0.5, 0.78, 0.97):
        n = 6 if ring < .6 else 8
        for k in range(n):
            a = math.radians(22 + k * (360 / n) + (14 if ring > .9 else 0))
            r0 = FR * ring
            ln = 10 + 52 * ring
            p0 = (FC[0] + r0 * math.cos(a), FC[1] + r0 * math.sin(a))
            p1 = (p0[0] + ln * math.cos(a), p0[1] + ln * math.sin(a))
            if math.hypot(p1[0] - FC[0], p1[1] - FC[1]) > FR + 22:
                continue
            if avoid and math.hypot(p0[0] - avoid[0], p0[1] - avoid[1]) < 95:
                continue
            s += f'<line x1="{p0[0]:.1f}" y1="{p0[1]:.1f}" x2="{p1[0]:.1f}" y2="{p1[1]:.1f}" stroke="{CLAY}" stroke-width="2" stroke-linecap="round" stroke-opacity=".9"/>' + arrow_head(p1, (p1[0] - p0[0], p1[1] - p0[1]), 8, CLAY, .95)
    return s


def flat_top(ref, spin):
    chip = '<a class="fm-stage-chip" href="#methods"><span class="fm-chip is-whatif">What if: disc spins</span></a>' if spin else ""
    return ds.pill("Flat model · Monopole disc · " + ("Space frame" if ref == "space" else "Earth frame")) + chip


def spin_cards(w=359):
    """the same table on a phone: one card per storm, four labelled rows"""
    dash = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M7 12h10"/></svg>'
    out = ""
    for p in air.PRESETS[:2]:
        rec = p["lat"] > 0
        word = "Counter-clockwise" if rec else "Clockwise"
        rows = "".join(f'<span class="sa-cmp-l">{lab}</span><span class="sa-cmp-v">{ic}{t}</span>' for lab, ic, t in
                       (("Observed", spin_icon(rec, 16), word), ("Globe model", spin_icon(rec, 16), word), ("Disc, stationary", dash, "No preferred spin"), ("Disc, spinning (what if)", spin_icon(True, 16), "Counter-clockwise")))
        out += f'<div class="sa-card"><b>{p["name"].split(" ", 1)[1]}</b><span class="sa-sub">{"Northern" if rec else "Southern"} hemisphere</span><div class="sa-cmp">{rows}</div></div>'
    return f'<div class="sa-sheet is-phone" role="dialog" aria-label="Compare the four storms" style="width:{w}px"><div class="sa-sheet-head"><b>The four storms, under each model</b></div>{out}<p class="sa-sheet-note">Two of four shown; the sheet scrolls. A fixed table that does not change with the sliders.</p></div>'


def flat_none_screen(kind="bipolar"):
    """bi-polar and Pac-Man: no air, the standard line; the stage is round 1/2's schematic with one notice"""
    st = fs.stage(kind, "", fs.notice("Air: this model doesn’t say, so none is drawn. Recorded tracks and their spin still show."))
    pan = panel(model_section(True, True) + fm.section(kind, False) + flat_none_air_section() + storms_section("katrina", False) + predict_section(26.0, -89.0, flat_view=True, block=False) + gallery_section(air.PRESETS[0], 1, 3, open_=False))
    return f'<div class="sa-combo">{st}{pan}</div>'


def flat_air_section(mode="reality", spin=False, ref="earth", seeds=0, picked=False, centr=False, kind="monopole"):
    hint = ("Drag or flick the disc left or right to turn it about its centre. The air lags, then the disc drags it along. Right-drag or two fingers look around."
            if mode == "snow" else "Click or tap the disc to drop a low-pressure centre (up to 4).")
    body = seg("What the disc does", [("snow", "Snow globe"), ("reality", LABEL_REALITY)], 0 if mode == "snow" else 1, hint)
    if mode == "reality":
        dh = ("Spinning is our construction, not the model’s claim: the disc turns about its centre, once a day." if spin
              else "The disc is not turning: no Coriolis term, net circulation 0. The air flows straight into a low and no spin builds.")
        body += seg("Disc", [("stat", "Stationary"), ("spin", "Spinning (what if)")], 1 if spin else 0, dh)
    still = mode == "reality" and not spin
    body += seg("Reference", [("space", "Space"), ("earth", "Earth")], 0 if (ref == "space" and not still) else 1,
                ("When nothing turns, Space and Earth are the same view." if still
                 else "You float above the disc, where nothing turns. The disc turns under moving air." if ref == "space" else "You ride with the disc. It holds still, and the same air curves."),
                disabled=still)
    if mode == "snow":
        body += field("", btn("Stop the disc", "primary"))
        body += field("Give it a push", f'<div class="sa-push sa-push2" role="group" aria-label="Give the disc a push"><button class="btn btn-secondary sa-push-btn" type="button" aria-label="Turn the disc left">{ICON["left"]}</button><button class="btn btn-secondary sa-push-btn" type="button" aria-label="Turn the disc right">{ICON["right"]}</button></div>', "Same as dragging. Arrow keys do it too when the disc has focus.")
        body += fs.readout("Outward push at this spin", "Not to scale", "model-flat") + '<p class="hint">A hand-spun disc turns far faster than the Earth does, so its outward push is not comparable with the figures for a day-long turn.</p>'
    else:
        body += field("", btn("Pause time", "primary", ICON["pause"]))
        if spin:
            body += slider("One day lasts", "24 s", 25, [(0.03, "12 s"), (0.25, "24 s"), (0.97, "60 s")], "How fast the disc turns. A day is 24 hours of Earth time whichever you choose.")
        body += slider("Storm strength", "Medium", 50, [(0.04, "Weak"), (0.5, "Medium"), (0.96, "Strong")], "How deep the low-pressure centre is. Drawn about 4 times larger than a real storm so it can be seen.")
        if spin:
            body += field("", f'<div class="chips">{toggle("Show the outward push", centr)}</div>', "Centrifugal acceleration, drawn as arrows that grow with distance from the centre.")
        body += field("", f'<div class="sa-pair">{btn("Remove this storm", "quiet", disabled=not picked)}{btn("Clear all", "quiet", disabled=seeds == 0)}</div>')
        if spin:
            blk = fs.state_block([("W", "Spinning disc:", "no flat-model source states that the disc turns. Our construction, not the model’s claim.")], "What each source covers")
        else:
            blk = fs.state_block([("S", "Stationary disc:", "the flat model’s sources describe a disc that does not turn. Source line: " + SPIN_SRC + "."),
                                  ("W", "The air on it:", "no source gives one. The air flow is built around the stationary disc: our construction, not the model’s claim.")], "What each source covers")
        body = blk + body
    return sec("air", "Spinning air", body, True, "wind")


def flat_none_air_section():
    """bi-polar and Pac-Man: no source gives a rotation centre or a flow, so no air, and the standard panel line"""
    blk = fs.state_block([("D", "Air on this map:", "no source gives a rotation centre or a flow here, so no air is drawn."),
                          ("D", "Why storms turn:", "the sources state no cause for the spin of cyclones.")], "What each source covers")
    return sec("air", "Spinning air", blk + '<p class="note fm-unused">The observed rule, the storms on record and the images still show. They are observations.</p>', True, "wind")


def table_cell(ccw, text):
    dash = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M7 12h10"/></svg>'
    return f'<td><span class="sa-tc">{spin_icon(ccw, 16) if ccw is not None else dash}<span>{text}</span></span></td>'


def spin_table(w=640):
    """the frozen comparison (D87): from presetSpinTable() and tests/fixtures/air-spin-table.json in the build; here the sign follows the physics, the sizes are not shown"""
    rows = ""
    for p in air.PRESETS:
        rec = p["lat"] > 0
        word = "Counter-clockwise" if rec else "Clockwise"
        rows += (f'<tr><th scope="row">{p["name"].split(" ", 1)[1]}<small>{"North" if rec else "South"}</small></th>' + table_cell(rec, word) + table_cell(rec, word) + table_cell(None, "No preferred spin") + table_cell(True, "Counter-clockwise") + "</tr>")
    head = ('<tr><th></th><th scope="col">Observed</th><th scope="col">Globe model</th><th scope="col">Disc, stationary</th><th scope="col">Disc, spinning<span class="sa-wi">What if</span></th></tr>')
    return (f'<div class="sa-sheet" role="dialog" aria-label="Compare the four storms" style="width:{w}px"><div class="sa-sheet-head"><b>The four storms, under each model</b><span class="sa-sheet-x">{ICON["back"].replace("M15 6l-6 6 6 6", "M6 6l12 12M18 6L6 18")}</span></div>'
            f'<table class="sa-table"><thead>{head}</thead><tbody>{rows}</tbody></table>'
            '<p class="sa-sheet-note">On this what-if the model’s storms turn counter-clockwise on the whole disc. Recorded: counter-clockwise (Katrina, Haiyan), clockwise (Yasi, Catarina).</p>'
            '<p class="sa-sheet-note">A fixed table, worked out from the model at its standard settings. It does not change with the sliders. The running storm’s own figures are in What each model predicts.</p></div>')


def flat_storms_section(pid, spin, open_=True):
    p = next(q for q in air.PRESETS if q["id"] == pid)
    north = p["lat"] > 0
    word = "counter-clockwise" if north else "clockwise"
    card = (f'<div class="sa-card" role="group" aria-label="{p["name"]}"><b>{p["name"]}</b><span class="sa-sub">{p["where"]} · {p["year"]} · {"Northern" if north else "Southern"} hemisphere</span>'
            + spin_row(north, f"Recorded: {word}")
            + f'<span class="sa-sub">Track from {TRACK_SRC}. The low follows the recorded path; the air is the model’s.</span>'
            + field("", btn("Compare the four storms", "secondary")) + '</div>')
    return sec("storms", "Storms on record", presets(pid) + card, open_, "cam")


def flat_predict(pid, spin, open_=True, centr=True):
    p = next(q for q in air.PRESETS if q["id"] == pid)
    lat, lon = p["lat"], p["lon"]
    ns, ew = ("N" if lat >= 0 else "S"), ("W" if lon < 0 else "E")
    rec = lat > 0
    r = air.disc_r_km(lat, K_UI)
    rows = fs.readout("Storm at", f"{abs(lat):.1f}° {ns}, {abs(lon):.1f}° {ew}", "default")
    rows += fs.readout("Globe model predicts", "Counter-clockwise" if rec else "Clockwise", "model-globe")
    rows += fs.readout("Flat model predicts", ("Counter-clockwise (what if)" if spin else "No preferred spin"), "model-flat")
    rows += fs.readout("Observed", "Counter-clockwise" if rec else "Clockwise", "observed")
    if spin:
        rim = air.rim_km(K_UI)
        rows += fs.readout("Coriolis strength f, flat", air.sci(air.f_disc()), "model-flat", "per s")
        rows += fs.readout("Flat: same at every radius", "Yes", "model-flat")
        rows += fs.readout("Inertial circle, flat", f"{air.SIDEREAL_S / 2 / 3600:.2f}", "model-flat", "h, at every radius")
        rows += fs.readout("Outward push here", f"{air.centrifugal(r):.3f}", "model-flat", f"m/s² · {air.centrifugal_pct(r):.1f}% of g")
        rows += fs.readout("Outward push at the rim", f"{air.centrifugal(rim):.3f}", "model-flat", f"m/s² · {air.centrifugal_pct(rim):.1f}% of g")
        rows += fs.readout("Rim speed", f"{air.rim_speed_ms(rim):,.0f}", "model-flat", "m/s")
        rows += fs.readout("Globe equator, for comparison", f"{air.centrifugal(air.R):.3f}", "model-globe", f"m/s² · {air.centrifugal_pct(air.R):.2f}% of g")
        rows += fs.readout("Globe equator speed", f"{air.rim_speed_ms(air.R):,.0f}", "model-globe", "m/s")
        rows += '<p class="hint">At one turn per sidereal day, whatever “One day lasts” says: that slider scales time, not these figures.</p>'
        rows += fs.readout("Simulated spin, flat", "Counter-clockwise +0.034 R² per s", "default")
    else:
        rows += fs.readout("Coriolis strength f, flat", "0", "model-flat", "per s")
        rows += fs.readout("Net circulation", "0: the disc is not turning", "model-flat")
    rows += fs.readout("Coriolis strength f, globe", air.sci(abs(air.f_of(lat))), "model-globe", "per s")
    return sec("predict", "What each model predicts", rows, open_, "cam")


def flat_sim_screen(spin, mode="reality", ref="earth", pid="katrina", centr=False, cue=False):
    p = next(q for q in air.PRESETS if q["id"] == pid)
    rng = random.Random(33)
    x0, y0 = disc_xy(p["lat"], p["lon"])
    svg = disc_base()
    extra = ""
    if mode == "snow":
        if cue:
            svg += flat_dots(260, rng, .5, 1.4) + ghost_pointer(FC[0] + 20, FC[1] - FR + 70, "Drag or flick left or right")
        else:
            if ref == "earth":   # the air lags the disc's counter-clockwise turn, so on the ground it slides round clockwise, faster further out
                svg += plane_streaks(around(FC[0], FC[1], 120, FR - 12, rng), lambda x, y: ((y - FC[1]) * 0.012, -(x - FC[0]) * 0.012), n=12, step=7.0, width=1.3, boost=0.85, min_len=10.0)
                extra = '<div class="sa-callout" style="left:16px;top:68px"><b>A moment later</b><span>You ride with the disc, so it holds still while you turn it. Only the air moves, sliding round over it.</span></div>'
            else:
                svg += flat_dots(230, rng, .5, 1.4)
                extra = '<div class="sa-callout" style="left:16px;top:68px"><b>Just after a flick</b><span>The disc turns under you. The air lags behind it.</span></div>'
            svg += circ_arrow(FC[0], FC[1], 44, True, -30, 250) + tag(FC[0] + 52, FC[1] - 30, "Spin: one turn every 5 s")
    else:
        fn = plane_field(x0, y0, 1.0 if spin else 0.0, 1.0, 1.0 if ref == "earth" else 0.12)
        svg += flat_dots(130, rng, .28, 1.2)
        svg += plane_streaks(around(x0, y0, 110 if spin else 56, 150, rng), fn, n=16 if spin else 8, step=4.2 if spin else 6.0, width=1.2)
        tr = [disc_xy(la, lo) for la, lo in TRACKS[pid]]
        svg += f'<path d="M{"L".join(f"{a:.1f},{b:.1f}" for a, b in tr)}" fill="none" stroke="{IVORY}" stroke-opacity=".35" stroke-dasharray="2 6" stroke-width="2" stroke-linecap="round"/>'
        svg += f'<circle cx="{x0:.1f}" cy="{y0:.1f}" r="15" fill="none" stroke="{IVORY}" stroke-width="2"/><circle cx="{x0:.1f}" cy="{y0:.1f}" r="8" fill="#8DB6DD" fill-opacity=".3" stroke="{STEEL}" stroke-width="2"/><text x="{x0:.1f}" y="{y0 + 4:.1f}" text-anchor="middle" fill="{IVORY}" font-size="11" font-weight="600" {FONT}>L</text>'
        if spin and ref == "earth":
            svg += circ_arrow(x0, y0, 70, True, -60, 240) + tag(x0 + 78, y0 - 52, "Counter-clockwise")
        elif not spin:
            svg += tag(x0 + 28, y0 - 46, "No preferred spin: air flows straight in")
        svg += tag(x0 - 20, y0 + 96, f'{p["name"]} · low')
        if spin:
            svg += circ_arrow(FC[0], FC[1], FR + 14, True, -80, -10) + tag(FC[0] + 106, FC[1] + FR + 40, "Disc: one turn a day")
        if centr:
            svg += outward_arrows((x0, y0))
            extra += f'<div class="sa-callout" style="left:16px;top:68px"><b>Outward push</b><span>The push the pressure field has to balance (assumed). It grows with distance from the centre: {air.centrifugal(air.rim_km(K_UI)):.3f} m/s² at the rim, {air.centrifugal_pct(air.rim_km(K_UI)):.1f}% of g.</span></div>'
        elif spin and ref == "space":
            extra += '<div class="sa-callout" style="left:16px;top:68px"><b>Seen from above</b><span>Nothing turns up here. Moving air keeps its heading while the disc turns under it.</span></div>'
        elif not spin:
            extra += '<div class="sa-callout" style="left:16px;top:68px"><b>Stationary disc</b><span>The disc is not turning: no Coriolis term, net circulation 0. The air flows straight into the low and any swirl dies out.</span></div>'
    if mode == "snow":
        pan = panel(model_section(True, True) + fm.section("monopole", False) + flat_air_section("snow", True, ref))
    else:
        pan = panel(model_section(True, True) + fm.section("monopole", False) + flat_air_section("reality", spin, ref, seeds=1, picked=True, centr=centr) + flat_storms_section(pid, spin, False) + flat_predict(pid, spin, True, centr))
    hint = "Drag or flick left or right to turn the disc · Right-drag to look around" if mode == "snow" else HINT_REAL
    return screen(svg, flat_top(ref, spin or mode == "snow"), pan, hint, legend(ref, mode == "reality"), extra)


def phone_screen():
    rng = random.Random(5)
    w, h = 375, 700
    p = air.PRESETS[2]
    view = geo.Ortho(p["lon"], p["lat"], 190, 187, 220)
    svg = globe_svg(view)
    fn = air.storm_field(p["lat"], p["lon"], -1, 1.0, 1.0)
    svg += dots(view, view_seeds(view, 90, rng), 1.1, .28) + streaks(view, storm_seeds(p["lat"], p["lon"], 90, rng, 1700), fn, 16, 0.024, min_len=3.0, boost=0.85, scale=40.0, width=1.2)
    (x, y), _ = view.proj(air.vec(p["lon"], p["lat"]))
    svg += f'<circle cx="{x:.1f}" cy="{y:.1f}" r="7" fill="#8DB6DD" fill-opacity=".3" stroke="{STEEL}" stroke-width="2"/>' + tag(x - 46, y - 76, "Clockwise")
    sheet = ds.panel("Spinning air", air_section("reality", "earth", "yasi", seeds=1, picked=True), 359, True)
    return (f'<div class="sa-screen sa-ph" style="width:{w}px;height:{h}px"><svg class="sa-svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" aria-hidden="true">{svg}</svg>'
            f'<div class="sa-top"><span class="chip sa-menu">{ICON["back"]}<span>Menu</span></span></div><div class="sa-ph-pill">{ds.pill("Globe model · Earth frame")}</div>{sheet}</div>')


# ------------------------------------------------------------------ the page
def build():
    c = []
    c.append("<h2>A · The stage</h2>")
    c.append('<div class="ds-row-f">')
    c.append(ds.frame("1 · Snow globe, first visit (1100 × 640)", "An outside view only. The air is a scatter of dots at rest. A one-time cue shows how: a pointer follows a short arc and the label says “Drag or flick to spin it”. It plays twice and stops, and never returns once the user has dragged. With reduced motion it is the still picture. One finger or the primary button grabs the point under it and the globe follows; right-drag, Shift-drag, two fingers and the wheel still look around and zoom (D77).", snow_screen("first", "earth"), cls="ds-wide-fig"))
    c.append(ds.frame("2 · Snow globe, Space frame (the default), just after a flick", "The camera floats beside the Earth. The dashed axis, the curved arrow and the label show the spin the user gave it, whatever axis it is about. The air lags behind (dots with short tails) while the globe turns underneath.", snow_screen("flick", "space"), cls="ds-wide-fig"))
    c.append(ds.frame("3 · Snow globe, Earth frame, a moment later", "The same moment with the camera riding on the ground. In the Earth view the globe does not visibly move while you drag, so a one-line hint says so (in the callout and under the mode control) and only the air moves: it lags, then friction drags it along. Streaks are the air; length and brightness show speed relative to the ground.", snow_screen("flick", "earth"), cls="ds-wide-fig"))
    c.append(ds.frame("4 · " + LABEL_REALITY + ", nothing placed yet", "Drag now looks around, as in every other demo. A click or tap drops a storm seed (up to 4). The pointer shows where it would land, with its latitude. The panel’s “Storms on record” chips are the other way in. A thin axis line and the fixed stars are drawn; in the Earth view the stars slide past.", storm_screen(None, "earth", ghost=(22.0, -70.0, "Drop a storm seed here · 22° N")), cls="ds-wide-fig"))
    c.append(ds.frame("5 · Katrina, Earth frame (the default here)", "The low sits on the recorded track. It is marked with an L and a ring with an arrow: counter-clockwise, in words too. The air flows in and the Coriolis effect turns it. The ground holds still. The panel’s readout (section “What each model predicts”, below the fold here; frame 14 shows it open) gives f at the seed, the inertial circle in both clocks, the simulated spin and the storm’s life. Positions are for drawing only.", storm_screen("katrina", "earth"), cls="ds-wide-fig"))
    c.append(ds.frame("6 · The same storm, Space frame", "The camera floats beside the Earth. The ground turns east (the dashed arrow) and moving air keeps its heading while the ground and the low turn under it, so the curve is the turn of the ground. Calm air is carried round with the planet (D76), so the picture says “moving air”, not “air goes in straight lines”. Only the frame changed; the physics is the same.", storm_screen("katrina", "space"), cls="ds-wide-fig"))
    c.append(ds.frame("7 · Cyclone Yasi, southern hemisphere", "The same drawing with the sign flipped: clockwise, in words and in the arrow.", storm_screen("yasi", "earth"), cls="ds-wide-fig"))
    c.append(ds.frame("8 · Two storms, one each side of the equator", "Up to four seeds at once. Two seeds at 20° N and 20° S turn opposite ways, which is the point of the demo. The selected one has a ring; “Remove this storm” acts on it and “Clear all” on every one.", pair_screen(), cls="ds-wide-fig"))
    c.append(ds.frame("9 · A seed near the equator", "A seed at 3° N still draws, but it fills within a fraction of a day (D79: a stated toy rule, not a source’s) and no vortex forms. The seed is dashed and says “Filling: too close to the equator to turn”; the panel says the same in words and shows f. The band within 5° of the equator is hatched when the option is on.", storm_screen(None, "earth", band=True, filling=(3.0, -70.0)), cls="ds-wide-fig"))
    c.append("</div>")
    c.append("<h2>A2 · The flat model, with the same physics (Kyle’s addition)</h2>")
    c.append('<p class="ds-lead">On the flat model the demo runs the same simulation, with one change: the surface and the rotation. Globe: the spin axis is the polar axis and f = 2Ω sin φ. Disc: the spin is vertical and f = 2Ω, the same everywhere and the same sign. A <b>Disc</b> choice, Stationary or Spinning (what if), decides which. Neither is presented as the model’s claim beyond what its sources state: Stationary is what the flat sources describe (Karan to verify and cite); Spinning is our construction and is labelled What if.</p>')
    c.append('<div class="ds-row-f">')
    c.append(ds.frame("Flat model, Stationary disc (the default)", "The disc is not turning: no Coriolis term, net circulation 0. The air flows straight into the low and no spin builds; any swirl dies out. The stage says so in words, the panel shows f = 0 and “Net circulation: 0”, next to the observed spin, and the storm card’s button opens the comparison table. The recorded track stays as a faint dotted line. Reference is disabled here: Space and Earth are the same view when nothing turns.", flat_sim_screen(False), cls="ds-wide-fig"))
    c.append(ds.frame("Flat model, Spinning (what if), Katrina", "The disc turns about its centre, once a day (a standing chip says “What if: disc spins”). Coriolis f = 2Ω, so the inflow turns counter-clockwise, as for Katrina on the globe. The turn is drawn, the disc’s own turn is drawn, and the state block says it is our construction.", flat_sim_screen(True), cls="ds-wide-fig"))
    c.append(ds.frame("Flat model, Spinning (what if), Yasi", "The same disc, a storm in the south: it also turns counter-clockwise, because f has the same sign over the whole disc. The recorded spin for Yasi is clockwise. The page shows both, in words and arrows, and says nothing about which is right.", flat_sim_screen(True, pid="yasi"), cls="ds-wide-fig"))
    c.append(ds.frame("Flat model, Spinning, Space frame", "Reference applies on the disc too. Space is the non-rotating frame above the disc: the disc is seen turning, and moving air keeps its heading. The Earth frame is the one in the frame above.", flat_sim_screen(True, ref="space"), cls="ds-wide-fig"))
    c.append(ds.frame("Flat model, Spinning, outward push shown", "The centrifugal acceleration ω²r, outward, drawn as arrows that grow with distance from the centre, with its value at the rim in the callout. It follows the shared Disc scale (the Equator default here, rim 12,742 km), so changing the scale changes the figure. Off by default.", flat_sim_screen(True, centr=True), cls="ds-wide-fig"))
    c.append(ds.frame("Snow globe on the disc, first visit", "The same hands-on mode: drag or flick the disc left or right and it turns about its centre. The cue is the same pointer and arc, with its own words. One finger or the primary button turns it; right-drag, two fingers and the wheel still look around and zoom.", flat_sim_screen(True, mode="snow", cue=True), cls="ds-wide-fig"))
    c.append(ds.frame("Snow globe on the disc, Earth frame, a moment later", "The disc holds still on screen because you ride with it; the air slides round over it (opposite to the turn you gave it), then friction drags it along. A curved arrow around the centre shows the turn you gave it.", flat_sim_screen(True, mode="snow"), cls="ds-wide-fig"))
    c.append("</div>")

    c.append("<h2>B · The panel (340 px)</h2>")
    c.append('<div class="ds-row-f">')
    c.append(ds.frame("11 · Snow globe", "One primary button (Stop the globe; the flick coasts for a few seconds by itself). The push pad is the non-drag way to spin it. There is no friction slider: the ground-to-air drag is fixed (D77).", panel(air_section("snow", "space"))))
    c.append(ds.frame("12 · " + LABEL_REALITY, "One primary (Pause time: moving content needs a pause). “One day lasts” is the dayLen slider, 12 to 60 s, default 24 s; Earth time stays 24 hours. The storm-strength hint carries the toy-size label. “Remove this storm” and “Clear all” are quiet buttons, disabled until there is something to remove.", panel(air_section("reality", "earth", "katrina", seeds=2, picked=True))))
    c.append(ds.frame("13 · Storms on record", "Four chips; the chosen one shows a card with the hemisphere and recorded spin (words and arrow), the track source and the model’s sense next to the recorded one, so a mismatch would show. Choosing one from the snow-globe mode switches to " + LABEL_REALITY + " and places its low on the track.", panel(storms_section("yasi"))))
    c.append(ds.frame("14 · What each model predicts", "Same rows as the other demos, plus the readout Vikram asked for: f at the seed, the inertial circle in Earth time and on the screen’s clock, the simulated spin (stormSpin) and the storm’s life. SAMPLE values, computed in air.py; Karan’s core decides the real ones. The Flat row says “This model doesn’t say”.", panel(predict_section(26.0, -89.0))))
    c.append("</div>")
    c.append('<div class="ds-row-f">')
    c.append(ds.frame("15 · Satellite images", "The existing photo card: an Observed badge, the pager, the caption, and under it the hemisphere and the spin direction in words with an arrow. The image slot is a slot: Karan’s licensed NASA or NOAA image goes in it.", panel(gallery_section(air.PRESETS[0], 1, 3))))
    c.append(ds.frame("16 · A storm with no image", "If no openly licensed image is found for a storm, the section says so in the same words Demo 7 uses.", panel(gallery_section(empty=True))))
    c.append(ds.frame("17 · The observed rule", "Stated as an observation with a source line (NOAA/AOML or BoM, quoted under 25 words with its access date). The same sentence in both models.", panel(sec("rule", "What has been observed", observed_card(), True, "cam"))))
    c.append("</div>")
    c.append("<h2>B2 · The flat model’s panel (340 px)</h2>")
    c.append('<div class="ds-row-f">')
    c.append(ds.frame("Disc: Stationary", "A state block first (Stated: the sources describe a disc that does not turn, source line from Karan; and What if for the air we build on it), then the controls. Reference is disabled, with the sentence “When nothing turns, Space and Earth are the same view” (6.12.7). No day slider, because nothing turns.", panel(model_section(True, True) + flat_air_section("reality", False, "earth", seeds=1, picked=True))))
    c.append(ds.frame("Disc: Spinning (what if)", "The state block says What if and that it is our construction. “One day lasts” appears, and the outward-push toggle (off by default, with its one-line meaning).", panel(model_section(True, True) + flat_air_section("reality", True, "earth", seeds=1, picked=True, centr=True))))
    c.append(ds.frame("Snow globe on the disc", "One primary (Stop the disc) and a left/right push pair in place of the globe’s four. No Disc choice here: in this mode the user is the one turning it. The outward push shows “Not to scale”, because a hand-spun disc turns far faster than the Earth.", panel(model_section(True, True) + flat_air_section("snow", True, "space"))))
    c.append("</div>")
    c.append('<div class="ds-row-f">')
    c.append(ds.frame("Bi-polar (and Pac-Man): no air", "No source gives a rotation centre or a flow on these maps, so no air is drawn and the standard line says so (D85). The recorded tracks, the observed rule and the images still show. The standing “What if: two-disc layout” chip shows as on every non-monopole map. The stage is the round 2 schematic; tracks are drawn through toPlane in the build.", flat_none_screen("bipolar")))
    c.append(ds.frame("Compare the four storms", "The comparison is a fixed table (D87), not a second picture: Observed, Globe model, Disc stationary, Disc spinning. It opens from a button on the storm card. Words are neutral and the table says what it is: worked out at the model’s standard settings, not changing with the sliders. On a phone it becomes one card per storm (next frame).", spin_table(), cls="ds-small"))
    c.append(ds.frame("Compare the four storms, phone", "The same data, one card per storm with four labelled rows; the sheet scrolls.", spin_cards(), cls="ds-phone"))
    c.append("</div>")
    c.append('<div class="ds-row-f">')
    c.append(ds.frame("Storm card, Yasi", "Recorded spin in words and an arrow, the track source and one button to the table. The running storm’s own sense is in What each model predicts.", panel(flat_storms_section("yasi", False))))
    c.append(ds.frame("What each model predicts, Spinning", "Flat rows join the globe’s: f (2Ω, the same at every radius), the inertial circle, the outward push here and at the rim, the rim speed, and the globe’s equator for comparison. All computed, no comment. Sidereal-rate figures whatever “One day lasts” says. SAMPLE, computed in air.py; Karan’s figures decide.", panel(flat_predict("yasi", True))))
    c.append(ds.frame("What each model predicts, Stationary", "f = 0 and “Net circulation: 0: the disc is not turning”, next to the observed spin. No flat spin is predicted.", panel(flat_predict("yasi", False))))
    c.append("</div>")
    c.append('<div class="ds-row-f">')
    c.append(ds.frame("Gallery on the flat model", "The images and the observed rule are the same on both models (they are observations). Nothing here changes with the Disc choice.", panel(gallery_section(air.PRESETS[2], 2, 3))))
    c.append("</div>")

    c.append("<h2>C · A phone (375 px)</h2>")
    c.append('<div class="ds-row-f">')
    c.append(ds.frame("19 · Phone, Yasi", "The sheet takes the lower half; the globe stays above it. A tap drops a seed (a drag, past the usual slop, looks around; in the snow globe one finger spins and two fingers look around). The same sections as on the desktop panel.", phone_screen(), cls="ds-phone"))
    c.append("</div>")

    c.append("<h2>Notes for Vikram, Karan and Rohan</h2>")
    c.append(ds.notes([
        ("Built to ARCHITECTURE 6.12 (D74 to D82)", "Redrawn after Vikram’s note: the controls, hints and readouts now follow 6.12.3 to 6.12.7. Where I added something it is listed below as an addition."),
        ("Two modes, what a drag means", "Snow globe (6.12.4): one finger or the primary button grabs the point under it and the globe follows, about any axis; the flick coasts a few seconds. Right-drag, Shift-drag, two fingers and the wheel orbit and zoom as everywhere. " + LABEL_REALITY + ": a drag looks around; a click or tap under the usual slop drops a seed. The hint line changes with the mode."),
        ("Reference: Space or Earth", "6.12.3. Defaults: Space in the snow globe, Earth in " + LABEL_REALITY + " (Vikram’s open point 3, for Kyle). The one-line hint when the reference is Earth and the globe is spun: “In the Earth view the ground holds still while you spin it, so only the air moves.” The stars (about 300 fixed points) and a thin spin axis are drawn in both; the page shows a still sample."),
        ("Readout (6.12.5)", "“What each model predicts” gives f at the seed, the inertial circle in Earth time and on the screen’s clock (dayLen / (2 sin lat)), the simulated spin (stormSpin: the sense and the value, per second) and the storm’s life (forming, holding, filling). A preset card shows the model’s sense beside the recorded one, so a mismatch would be visible."),
        ("Storm seeds (D78)", "Up to 4. Click or tap to drop; “Remove this storm” acts on the selected seed (a ring), “Clear all” on every one. Presets place the low on the recorded track; the card says “Track from <source>. The air is the model’s.” The toy size is labelled twice: in the strength slider’s hint and in the stage legend (“about 4 times larger than real ones so they can be seen”). Wording is Vikram’s open point 4, for Kyle."),
        ("Equator (D79)", "A seed within about 5° still draws but fills quickly: it is shown dashed with “Filling: too close to the equator to turn”, and the panel says so in words and shows f. The hatched band is an option (off by default) so the globe is not cluttered."),
        ("Flat model: the same physics (Kyle’s addition; D80 revised, D83 to D87)", "Redrawn to Vikram’s 6.12.7. One component set for both surfaces; the surface and the rotation vector are the only difference. A Disc choice, Stationary | Spinning (what if), in the Earth-rate mode; the snow globe on the disc (drag or flick left or right, about the centre). Stationary is the default: the panel says “The disc is not turning: no Coriolis term, net circulation 0”, Stated pending Karan’s cite, and What if for the air we build on it; Reference is disabled with “When nothing turns, Space and Earth are the same view”. Spinning is What if: counter-clockwise seen from above, f = 2Ω everywhere, so every storm turns the same way, including the south. A hand drag the other way reverses the disc’s turn and every storm’s (the readouts follow; the chip and wording say “clockwise” then). Recorded spin sits beside it in words and arrows; the page never says which is right."),
        ("Which maps (D85)", "Monopole disc and the infinite plane: the air and the Spinning choice. Bi-polar and Pac-Man: no air, the standard “This model doesn’t say” line, the observed rule, tracks and gallery still show. The equator fill rule does nothing on the disc (f does not fall), so no equator band is drawn there. The rim recycles parcels and claims no wall; the plane has none."),
        ("Comparison table (D87)", "A fixed table from core presetSpinTable() and tests/fixtures/air-spin-table.json, opened from “Compare the four storms” on the storm card: Observed | Globe model | Disc, stationary | Disc, spinning (what if), with the neutral sentence from 6.12.7 under it. It says it does not change with the sliders. On a phone: one card per storm. Side by side viewports are a follow-up (half the parcels), not drawn."),
        ("Outward push (centrifugal)", "Readout and optional arrows, no comment; the arrows are labelled “the push the pressure field has to balance (assumed)” (D84). Figures at one turn per sidereal day, whatever “One day lasts” says: rim 0.106 m/s² (1.09% of g, 1,460 m/s) at the North Pole scale, 0.068 (0.69%, 929 m/s) at the Equator scale, globe equator 0.034 (0.35%, 465 m/s) for comparison, from air.py. air.py gives 1,460 m/s at the 20,015 km rim where 6.12.7 says 1,459: a rounding of 1,459.5, Karan to settle. The rim speed is shown as a readout row; Vikram has asked Arjun whether Kyle wants it off. A hand-spun disc shows “Not to scale”."),
        ("Open", "(1) Karan: Stationary’s Stated chip depends on your citation; if no source states it, one chip changes to What if. (2) The rim-speed row: Kyle’s call, one line to remove. (3) The page assumes the Disc choice resets to Stationary on load (the default)."),
        ("Not only a drag", "Addition, for keyboard and switch users: “Give it a push” (four buttons on the globe, left and right on the disc; arrow keys when the surface has focus; Escape stops it) in the snow globe, and in " + LABEL_REALITY + " a focusable crosshair moved with the arrow keys and dropped with Enter, plus the storm chips. Rohan: the push size is yours to pick; one press should be a visible nudge, not a spin-up."),
        ("Pause time", "Addition: moving content needs a pause (WCAG 2.2.2). Reduced motion starts paused, the first-visit cue is a still picture and streaks are short static strokes."),
        ("Removed since the first draft", "The friction slider and “After you let go” (6.12.4 fixes gamma and beta) and “Calm the air”."),
        ("One primary button per mode", "Snow globe: Stop the globe. " + LABEL_REALITY + ": Pause time. The mode itself is a segmented control, not a second button."),
        ("Wording to confirm", "Arjun’s brief calls the second mode “Simulate reality”. I drew “" + LABEL_REALITY + "” because the app avoids “real” as a label for one side. It is one string (LABEL_REALITY). The working title (6.12 open point 1) is Kyle’s call."),
        ("Legend", "One box at the bottom left: “Streaks are air. Longer and brighter means faster, as seen from the ground / space.” It follows the reference frame so it is never wrong about what the speed is relative to. In " + LABEL_REALITY + " it adds the toy-size line."),
        ("Flat model (D80, superseded for the air)", "Kept for the parts that still hold: the observed rule and the images are the same on both models, and the Earth morphs to the chosen map as everywhere. The “no air on flat” part is replaced by the note above. The cell cyclone-spin still decides what the flat model states; Karan to confirm."),
        ("Gallery", "The live photo card plus one line under the caption: hemisphere and spin, with an arrow and in words. An image with no usable licence is not shown: “No openly licensed photo found yet”. The slot is a slot; no picture is faked."),
        ("Sample figures", "All numbers come from air.py (f = 2Ω sin φ; inertial period 2π/|f|, 11.97 h / sin φ) and match Vikram’s 6.12.5 (24 h at 30°). They are SAMPLE until Karan’s core and Siddharth’s oracle confirm them. The stormSpin values (+0.031, +0.034) are placeholders: 0.031 is Vikram’s own example wording, not computed. Storm names and years are from memory; the track points and positions are drawing positions only. Karan’s cited table replaces all of it."),
        ("The drawings are not the solver", "The streaks show the idea (an inflow plus a turn whose sign follows the hemisphere; a solid-body lag for the snow globe). Their lengths, speeds and curvature are layout only."),
        ("Not built, not tested", "Static mock-ups drawn from code. Nothing behaves. The Menu button is drawn as on main 770b7d0."),
    ]))
    body = "\n".join(c)
    n = [0]

    def num(m):
        n[0] += 1
        return f"<figcaption><b>{n[0]} · "
    body = re.sub(r"<figcaption><b>(?:\d+ · )?", num, body).replace("frame 14 shows it open", "the “What each model predicts” frame shows it open")
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=1600"><title>Spinning air · Parallax design</title>
<link rel="stylesheet" href="../../src/styles/app.css"><link rel="stylesheet" href="../../src/demos/flights/flights.css"><link rel="stylesheet" href="disc-scale.css"><link rel="stylesheet" href="flat-map.css"><link rel="stylesheet" href="flat-states.css"><link rel="stylesheet" href="spinning-air.css"></head>
<body class="ds-body"><div class="ds-page"><h1>Spinning air (Demo 8)</h1>
<p class="ds-lead">Layout and controls for the hurricanes and cyclones demo: an outside globe view with a thin layer of air on it, a Snow globe mode you spin by hand, a mode where the globe turns at the Earth’s rate and you drop a storm seed, a Space or Earth reference frame, a satellite gallery, and the flat model’s “This model doesn’t say”. Mock-ups on the live app’s CSS; every number is a sample computed here; drawings are not the solver.</p>
{body}
</div></body></html>
"""


if __name__ == "__main__":
    with open(OUT, "w") as fh:
        fh.write(build())
    print("ok", OUT)
