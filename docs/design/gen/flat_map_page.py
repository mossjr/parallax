"""Flat model selector, round 1: mock-ups.   python3 flat_map_page.py  ->  ../flat-map.html   (serve the repo root; the page links ../../src/styles/app.css)

Design for ARCHITECTURE 6.11 (D60 to D67) and Karan's docs/FLAT-MODELS-RESEARCH.md:
  - the selector (panel section, Settings row, phone), the four map pictures and icons
  - the three honest states of a flat prediction: stated (no label), "What if" (labelled), "This model doesn't say"
  - Flights on every map (round 1): the comparison card, the stage (wrap-around as two pieces, bi-polar halves), the disc scale per map (D62)
  - the Methods page: the module x model matrix (Karan's section 5, shortened) and the two described-only entries

Figures in the Flights frames come from this file's own small calculation (haversine; each map's projection at the Equator default), NOT from core.
They show the layout; Karan's tests are the oracle and his numbers replace these.
"""
import math
import os

import disc_scale_page as ds
import flat_map_icons as fi

ds.DEFAULT_LAT = 0.0  # D58 as decided by Kyle: the Equator is the shared default

R = ds.R
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "flat-map.html")
uid, frame, notes, panel, plain_section, km = ds.uid, ds.frame, ds.notes, ds.panel, ds.plain_section, ds.km

# id: (name, one line, long label for the layout status, short stage chip)
MAPS = {
    "monopole": ("Monopole disc", "North Pole at the centre. The map used so far.", "", ""),
    "bipolar": ("Bi-polar", "A north and a south centre. The layout is a what if.", "two-disc layout", "What if: two-disc layout"),
    "periodic": ("“Pac-Man” rectangle", "East–west wraps around. The rectangle is a what if.", "periodic rectangle (Nesbit’s own shape is a diamond)", "What if: periodic rectangle"),
    "plane": ("Infinite plane", "No rim; the plane goes on. The map is a what if.", "the monopole map with no rim", "What if: no rim"),
}
DEFAULT = "monopole"
HINT = ("The flat model has more than one published map. This picks the one the flat side uses in every demo. "
        "It does not change the globe model.")


# ------------------------------------------------------------------ the selector
def cards(sel, compact=False, grid=False):
    gid = uid("fm-g")
    out = []
    for k in fi.MAPS:
        name, line = MAPS[k][:2]
        on = k == sel
        out.append(f'<button class="fm-opt" type="button" role="radio" aria-checked="{"true" if on else "false"}" tabindex="{0 if on else -1}">'
                   f'{fi.thumb(k, 40 if compact else 48, uid(k))}<span class="fm-text"><span class="fm-name">{name}</span><span class="fm-line">{line}</span></span>'
                   f'<span class="fm-radio" aria-hidden="true"></span></button>')
    return f'<div class="fm-group{" is-grid" if grid else ""}" role="radiogroup" aria-label="Flat map" id="{gid}">{"".join(out)}</div>'


def layout_line(sel):
    """the persistent layout status (D67): what the selected map's layout is, in words"""
    if sel == DEFAULT:
        return ""
    return f'<p class="fm-layout"><span class="fm-chip is-whatif">What if</span><span>No source gives this layout: {MAPS[sel][2]}. <a class="link-quiet" href="#methods">Methods</a></span></p>'


def section(sel=DEFAULT, open_=True):
    sid, bid = uid("ps-h"), uid("ps-b")
    changed = sel != DEFAULT
    val = f'<span class="section-value is-changed">{MAPS[sel][0]}</span>' if changed else ""
    head = (f'<button class="section-head" type="button" id="{sid}" aria-expanded="{"true" if open_ else "false"}" aria-controls="{bid}">{fi.icon(sel, 18)}'
            f'<span class="section-title">Flat map</span>{val}{ds.ICON_CHEV}</button>')
    if not open_:
        return f'<section class="section" data-section="flat-map">{head}</section>'
    body = (f'<div class="section-body" id="{bid}" role="region" aria-labelledby="{sid}"><p class="ds-only">Used by the flat model only. The globe model does not depend on it.</p>'
            f'{cards(sel)}{layout_line(sel)}<p class="hint">{HINT} <a class="link-quiet" href="#methods">Methods: flat maps</a></p></div>')
    return f'<section class="section" data-section="flat-map">{head}{body}</section>'


# ------------------------------------------------------------------ states
def chip(kind):
    if kind == "whatif":
        return '<span class="fm-chip is-whatif">What if</span>'
    if kind == "none":
        return '<span class="fm-chip is-none">Doesn’t say</span>'
    return ""


def pred(kind, title="Flat model predicts", rows=None, why=""):
    """a standalone prediction card (Sunrise and sunset style) in one of the three states. rows are SAMPLE numbers (layout only)."""
    rows = rows or []
    if kind == "none":
        body = (f'<p class="fm-none">This model doesn’t say.</p><p class="fm-why">{why}</p><a class="link-quiet fm-more" href="#methods">What the source covers</a>')
    else:
        body = "".join(f'<div class="ds-row"><dt>{a}</dt><dd>{b}</dd></div>' for a, b in rows)
        body = f'<dl class="ds-facts">{body}</dl>'
        if kind == "whatif":
            body += (f'<p class="fm-why">{why}</p><a class="link-quiet fm-more" href="#methods">How this construction is built</a>')
    cls = {"stated": "", "whatif": " is-whatif", "none": " is-none"}[kind]
    return (f'<div class="fm-pred{cls}" role="group" aria-label="{title}"><div class="fm-pred-head"><span class="fm-pred-title">{title}</span>{chip(kind)}</div>{body}</div>')


def pill(text):
    return f'<div class="chip ds-pill"><span class="ds-dot"></span>{text}</div>'


# ------------------------------------------------------------------ Flights: numbers (this file's own calculation, not core)
SYD, SCL, LON = ("Sydney", -33.8688, 151.2093), ("Santiago", -33.4489, -70.6693), ("London", 51.4700, -0.4543)
K0 = 2 / math.pi            # the Equator default (D58): k = sin(90 deg)/(pi/2)
CRUISE = 900.0              # km/h, sample


def globe_km(a, b):
    p1, l1, p2, l2 = map(math.radians, (a[1], a[2], b[1], b[2]))
    return 2 * R * math.asin(math.sqrt(math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin((l2 - l1) / 2) ** 2))


def disc_xy(p, k=K0, south=False):
    """azimuthal equidistant about a pole, scaled by k, in km. lon 0 points down, east counter-clockwise on screen"""
    c = math.radians(90 + p[1] if south else 90 - p[1])
    r = k * c * R
    lon = math.radians(p[2])
    return (r * math.sin(lon), r * math.cos(lon))


def mono_km(a, b):
    return math.dist(disc_xy(a), disc_xy(b))


def bipolar_south_km(a, b):
    return math.dist(disc_xy(a, south=True), disc_xy(b, south=True))


def periodic_km(a, b, s=1.0):
    dl = abs(a[2] - b[2])
    dl = min(dl, 360 - dl)
    return math.hypot(s * R * math.radians(dl), R * math.radians(abs(a[1] - b[1])))


def hm(h):
    m = round(h * 60)
    return f"{m // 60} h {m % 60:02d} min"


# ------------------------------------------------------------------ Flights: the comparison card (the live .fl-card grid)
def flights_card(route, g_km, f_km, note_kind=None, note_text="", flat_unit="Straight line on the disc"):
    a, b = route
    name = f"{a[0]} to {b[0]}"
    note = f'<div class="fl-card-row fm-card-note"><span class="fm-chip is-whatif">What if</span><span>{note_text}</span></div>' if note_kind == "whatif" else ""
    head = ('<div class="fl-card-row fl-card-head"><span></span><span class="fl-tone fl-tone-globe"><i class="tone-dot"></i>Globe model predicts</span>'
            '<span class="fl-tone fl-tone-flat"><i class="tone-dot"></i>Flat model predicts</span></div>')

    def row(label, g, f):
        return f'<div class="fl-card-row"><span class="fl-card-label">{label}</span><span class="fl-card-val">{g}</span><span class="fl-card-val">{f}</span></div>'

    def val(main, sub=""):
        return f'<span><strong>{main}</strong>{f"<small>{sub}</small>" if sub else ""}</span>'

    if f_km is None:
        none = '<span class="fm-cell-none"><strong>This model doesn’t say</strong><small>A line from one half to the other isn’t given.</small></span>'
        dash = '<span class="fm-cell-none"><strong>—</strong><small>Needs a distance</small></span>'
        rows = (row("Distance", val(km(g_km), "Great circle"), none) + row(f"Time at {CRUISE:.0f} km/h", val(hm(g_km / CRUISE)), dash)
                + '<div class="fl-card-eq"><span class="fl-card-label">Matching latitude where flat equals globe</span><span class="fm-cell-none"><strong>—</strong><small>Needs a distance</small></span></div>')
    else:
        rows = (row("Distance", val(km(g_km), "Great circle"), val(km(f_km), flat_unit)) + row(f"Time at {CRUISE:.0f} km/h", val(hm(g_km / CRUISE)), val(hm(f_km / CRUISE)))
                + '<div class="fl-card-eq"><span class="fl-card-label">Matching latitude where flat equals globe</span><strong>As now</strong><small>Core works it out for the map in use.</small></div>')
    return f'<div class="fl-card fm-flcard" role="group" aria-label="{name}"><p class="fm-route">{name}</p>{head}{note}{rows}</div>'


# ------------------------------------------------------------------ Flights: stage schematics (SVG, computed positions)
FONT = 'font-family="Geist, sans-serif"'


def stage_wrap(H=370):
    """periodic rectangle: Sydney to Santiago leaves the right edge and re-enters at the left, drawn as two pieces"""
    x0, y0, w, h = 40, 22, 380, 190

    def X(lon):
        return x0 + w * (lon + 180) / 360

    def Y(lat):
        return y0 + h * (90 - lat) / 180
    ax, ay, bx, by = X(SYD[2]), Y(SYD[1]), X(SCL[2]), Y(SCL[1])
    ym = ay + (by - ay) * (x0 + w - ax) / ((x0 + w - ax) + (bx - x0))   # where the line crosses the seam
    grid = ""
    for i in range(1, 6):
        grid += f'<line x1="{x0 + w * i / 6:.1f}" y1="{y0}" x2="{x0 + w * i / 6:.1f}" y2="{y0 + h}" stroke="#F3EEE2" stroke-opacity=".12"/>'
    for i in range(1, 4):
        grid += f'<line x1="{x0}" y1="{y0 + h * i / 4:.1f}" x2="{x0 + w}" y2="{y0 + h * i / 4:.1f}" stroke="#F3EEE2" stroke-opacity=".12"/>'
    return (f'<svg class="fm-stage-svg" viewBox="0 0 560 {H}" width="560" height="{H}" aria-hidden="true"><g transform="translate(50 56)"><rect x="{x0}" y="{y0}" width="{w}" height="{h}" rx="3" fill="#131A27"/>{grid}'
            f'<path d="M{x0 + 3} {y0}H{x0 + w - 3}M{x0 + 3} {y0 + h}H{x0 + w - 3}" stroke="#E39A68" stroke-width="2.4" stroke-linecap="round" fill="none"/>'
            f'<path d="M{x0} {y0 + 4}V{y0 + h - 4}M{x0 + w} {y0 + 4}V{y0 + h - 4}" stroke="#E39A68" stroke-width="2.4" stroke-dasharray="4 4" fill="none"/>'
            f'<path d="M{ax:.1f} {ay:.1f}L{x0 + w} {ym:.1f}" stroke="#F3EEE2" stroke-width="2.2" fill="none"/>'
            f'<path d="M{x0} {ym:.1f}L{bx:.1f} {by:.1f}" stroke="#F3EEE2" stroke-width="2.2" fill="none"/>'
            f'<circle cx="{ax:.1f}" cy="{ay:.1f}" r="4.5" fill="#F3EEE2"/><circle cx="{bx:.1f}" cy="{by:.1f}" r="4.5" fill="#F3EEE2"/>'
            f'<text x="{ax - 8:.1f}" y="{ay + 18:.1f}" text-anchor="end" fill="#F3EEE2" font-size="12" {FONT}>{SYD[0]}</text>'
            f'<text x="{bx + 8:.1f}" y="{by + 18:.1f}" fill="#F3EEE2" font-size="12" {FONT}>{SCL[0]}</text></g></svg>')


def stage_halves(across, H=306):
    """bi-polar: two discs touching at the equator. Within a half: a straight line. Across: no line is drawn."""
    r = 100
    cxn, cxs, cy = 128, 332, 125

    def put(p, south):
        c = math.radians(90 + p[1] if south else 90 - p[1])
        rho = r * c / (math.pi / 2)
        lon = math.radians(p[2])
        sgn = -1 if south else 1
        return ((cxs if south else cxn) + sgn * rho * math.sin(lon), cy + rho * math.cos(lon))
    spots = [(SYD, True), (SCL, True)] if not across else [(SYD, True), (LON, False)]
    xy = [put(p, s) for p, s in spots]
    line = ""
    if not across:
        line = f'<path d="M{xy[0][0]:.1f} {xy[0][1]:.1f}L{xy[1][0]:.1f} {xy[1][1]:.1f}" stroke="#F3EEE2" stroke-width="2.2" fill="none"/>'
    dots = "".join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="4.5" fill="#F3EEE2"/><text x="{x + (-8 if i == 0 else 8):.1f}" y="{y + 15:.1f}" text-anchor="{"end" if i == 0 else "start"}" fill="#F3EEE2" font-size="12" {FONT}>{p[0]}</text>' for i, ((x, y), (p, _)) in enumerate(zip(xy, spots)))
    discs = (f'<circle cx="{cxn}" cy="{cy}" r="{r - 1}" fill="#131A27" stroke="#E39A68" stroke-width="2.4"/><circle cx="{cxs}" cy="{cy}" r="{r - 1}" fill="#131A27" stroke="#E39A68" stroke-width="2.4"/>'
             f'<circle cx="{cxn}" cy="{cy}" r="{(r - 1) / 2:.1f}" fill="none" stroke="#F3EEE2" stroke-opacity=".18"/><circle cx="{cxs}" cy="{cy}" r="{(r - 1) / 2:.1f}" fill="none" stroke="#F3EEE2" stroke-opacity=".18"/>'
             f'<circle cx="{cxn}" cy="{cy}" r="2.6" fill="#F3EEE2"/><circle cx="{cxs}" cy="{cy}" r="2.6" fill="#F3EEE2"/>'
             f'<text x="{cxn}" y="{cy + r + 16}" text-anchor="middle" fill="#B8B3A6" font-size="11" {FONT}>North centre</text><text x="{cxs}" y="{cy + r + 16}" text-anchor="middle" fill="#B8B3A6" font-size="11" {FONT}>South centre</text>')
    return f'<svg class="fm-stage-svg" viewBox="0 0 560 {H}" width="560" height="{H}" aria-hidden="true"><g transform="translate(50 56)">{discs}{line}{dots}</g></svg>'


def stage_plane(H=306):
    """infinite plane: the known region as a disc with a dashed edge, the plane continuing as a fading grid"""
    lines = "".join(f'<line x1="{20 + i * 40}" y1="0" x2="{20 + i * 40}" y2="{H}" stroke="#F3EEE2" stroke-opacity=".3"/>' for i in range(14)) + "".join(f'<line x1="0" y1="{9 + i * 40}" x2="560" y2="{9 + i * 40}" stroke="#F3EEE2" stroke-opacity=".3"/>' for i in range(9))
    a, b = disc_xy(SYD), disc_xy(SCL)
    sc = 100 / (K0 * math.pi * R)
    cx, cy = 280, 181
    A, B = (cx + a[0] * sc, cy + a[1] * sc), (cx + b[0] * sc, cy + b[1] * sc)
    return (f'<svg class="fm-stage-svg" viewBox="0 0 560 {H}" width="560" height="{H}" aria-hidden="true"><defs><radialGradient id="pl-g" cx="{cx}" cy="{cy}" r="290" gradientUnits="userSpaceOnUse"><stop offset="0.3" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>'
            f'<mask id="pl-m"><rect width="560" height="{H}" fill="url(#pl-g)"/></mask></defs><g mask="url(#pl-m)">{lines}</g>'
            f'<circle cx="{cx}" cy="{cy}" r="100" fill="#131A27" fill-opacity=".92"/><circle cx="{cx}" cy="{cy}" r="100" fill="none" stroke="#E39A68" stroke-width="2" stroke-dasharray="5 5"/>'
            f'<circle cx="{cx}" cy="{cy}" r="50" fill="none" stroke="#F3EEE2" stroke-opacity=".18"/><circle cx="{cx}" cy="{cy}" r="2.6" fill="#F3EEE2"/>'
            f'<path d="M{A[0]:.1f} {A[1]:.1f}L{B[0]:.1f} {B[1]:.1f}" stroke="#F3EEE2" stroke-width="2.2"/><circle cx="{A[0]:.1f}" cy="{A[1]:.1f}" r="4.5" fill="#F3EEE2"/><circle cx="{B[0]:.1f}" cy="{B[1]:.1f}" r="4.5" fill="#F3EEE2"/>'
            f'<text x="{A[0] + 8:.1f}" y="{A[1] + 15:.1f}" fill="#F3EEE2" font-size="12" {FONT}>{SYD[0]}</text><text x="{B[0] - 8:.1f}" y="{B[1] + 15:.1f}" text-anchor="end" fill="#F3EEE2" font-size="12" {FONT}>{SCL[0]}</text>'
            f'<text x="546" y="{H - 12}" text-anchor="end" fill="#B8B3A6" font-size="11" {FONT}>Beyond the known region: unmapped</text></svg>')


def stage(svg, sel, note="", pill_text=None):
    chipt = MAPS[sel][3]
    ch = f'<a class="fm-stage-chip" href="#methods"><span class="fm-chip is-whatif">{chipt}</span></a>' if chipt else ""
    n = f'<div class="fm-st-note">{note}</div>' if note else ""
    return (f'<div class="fm-stage" role="img" aria-label="Schematic of the stage">{svg}<div class="fm-st-top">{pill(pill_text or "Flat model · " + MAPS[sel][0])}{ch}</div>{n}</div>')


# ------------------------------------------------------------------ Settings sheet
def settings_sheet(sel=DEFAULT, w=560, grid=True):
    row = (f'<div class="st-row is-stacked ds-row-st"><div class="st-label"><span class="st-name">Flat map</span><span class="st-hint">{HINT} The same setting as the Flat map section in each demo.</span></div>'
           f'{cards(sel, compact=True, grid=grid)}{layout_line(sel)}</div>')
    return (f'<div class="glass st-sheet ds-sheet" style="width:{w}px"><h2 class="st-head" style="font:var(--t-h2)">Settings</h2><div class="st-body"><section class="st-group"><h3>View</h3>{ds.VIEW_ROWS}'
            f'{row}</section></div></div>')


def icon_sheet():
    big = "".join(f'<figure class="fm-ic"><div class="fm-ic-row">{fi.thumb(k, 128, "b" + k)}{fi.thumb(k, 64, "m" + k)}{fi.thumb(k, 40, "s" + k)}{fi.thumb(k, 16, "x" + k)}</div>'
                  f'<div class="fm-ic-row">{fi.icon(k, 48)}{fi.icon(k, 24)}{fi.icon(k, 18)}{fi.icon(k, 16)}</div><figcaption>{MAPS[k][0]}</figcaption></figure>' for k in fi.MAPS)
    return f'<div class="fm-ic-wrap">{big}</div>'


# ------------------------------------------------------------------ disc scale on the periodic map (D62): width, s = cos(match latitude)
PER_MARKS = [(75, "75° N"), (45, "45° N"), (0, "Equator"), (-45, "45° S"), (-75, "75° S")]


def per_pos(lat):
    for i in range(4):
        a, b = PER_MARKS[i][0], PER_MARKS[i + 1][0]
        if b <= lat <= a:
            return (i + (a - lat) / (a - b)) / 4
    return 0 if lat > 75 else 1


def per_section(lat=0.0):
    sid, bid, sl, hid = uid("ps-h"), uid("ps-b"), uid("sl"), uid("hint")
    s = math.cos(math.radians(lat))
    width = 2 * math.pi * R * s
    p = per_pos(lat)
    ewf = s / math.cos(math.radians(-27.5))
    ticks = "".join(f'<button class="slider-tick{" is-emph" if v == 0 else ""}{" is-on" if v == round(lat) else ""}{" is-first" if v == 75 else ""}{" is-last" if v == -75 else ""}" type="button" aria-label="{t}" style="--p:{i / 4:.4f}"><span class="slider-tick-text">{t}</span></button>' for i, (v, t) in enumerate(PER_MARKS))
    changed = abs(lat) > 0.05
    val = f'<span class="section-value is-changed">{ds.name_text(lat)}</span>' if changed else ""
    head = f'<button class="section-head" type="button" id="{sid}" aria-expanded="true" aria-controls="{bid}">{ds.ICON_ORBIT}<span class="section-title">Disc scale (assumed)</span>{val}{ds.ICON_CHEV}</button>'
    hint = ("An assumption you set: no flat-model source states how big the map is. This is the latitude where east–west distances on the rectangle equal the globe's. "
            "On this map the poles are the top and bottom edges, so the slider stops at 75° either way.")
    body = (f'<div class="section-body" id="{bid}"><p class="ds-only">Used by the flat model only. The globe model does not depend on it.</p>'
            f'<div class="field"><label class="field-label" for="{sl}"><span>Match latitude</span><output class="slider-out">{ds.lat_text(lat)}</output></label>'
            f'<div class="slider-marked" aria-describedby="{hid}"><input class="slider" type="range" id="{sl}" min="0" max="1000" value="{round(p * 1000)}" style="--fill:{p * 100:.2f}%"><div class="slider-ticks" role="group" aria-label="Match latitude presets">{ticks}</div></div>'
            f'<p class="hint" id="{hid}">{hint} <a class="link-quiet" href="#methods">Methods: disc scale</a></p></div>'
            f'<div class="ds-card" role="group" aria-label="Map at this scale"><dl class="ds-facts"><div class="ds-row"><dt>Map width</dt><dd>{km(width)}<small>globe {km(2 * math.pi * R)[:-3]}</small></dd></div>'
            f'<div class="ds-row"><dt>North–south</dt><dd>× 1.00</dd></div><div class="ds-row"><dt>East–west at your place</dt><dd>× {ewf:.2f}</dd></div></dl>'
            f'<p class="ds-foot">× 1 is the globe’s distance. Heights and sizes stay in km as stated; only the map scales.</p></div></div>')
    return f'<section class="section" data-section="disc-scale">{head}{body}</section>'


# ------------------------------------------------------------------ Methods
CELL = {"S": ("is-stated", "Stated"), "W": ("is-whatif", "What if"), "D": ("is-none", "Doesn’t say")}


def cell(kind, text):
    if kind == "T":
        return f'<td><span class="fm-ct">{text}</span></td>'
    cls, word = CELL[kind]
    return f'<td><span class="fm-cp"><span class="fm-chip {cls}">{word}</span>{f"<small>{text}</small>" if text else ""}</span></td>'


def matrix():
    S, W, D, T = "S", "W", "D", "T"
    rows = [
        ("Map and edges", [(S, "Disc, North Pole at the centre, an ice wall"), (W, "Layout. The two centres and an ice wall are stated; the layout is “unknown”"), (W, "Rectangle. East–west wrap is stated; top and bottom are not"), (W, "The monopole map with no rim. “Endless” is the one stated thing")]),
        ("Flights: distances and traced figures", [(S, "The straight line is our reading of the map"), (W, "Within a half. Across the equator: doesn’t say"), (W, "Shortest line to the nearest east–west copy"), (W, "Same numbers as the monopole")]),
        ("Flights: times", [(T, "Our cruise speeds, as now. No source gives one, on any map")] * 4),
        ("Sun position", [(S, "3,000 miles up, once round the hub each day"), (D, "Only partly stated. No rule for the hour-by-hour position"), (W, "The sub-point rule on the rectangle. “Teleport” at the horizon is all that’s stated"), (W, "The monopole’s Sun over a map with no rim")]),
        ("Lit area (day and night)", [(W, "Our assumption, labelled (14,153 km × k)"), (D, ""), (D, ""), (D, "")]),
        ("Moon: position and face", [(S, "Position stated. Face: what if"), (D, "No periods or heights given"), (W, "Position by the sub-point rule. Face: doesn’t say"), (W, "As the monopole’s Moon. Face: doesn’t say")]),
        ("Lunar eclipse", [(W, "Positions only; no shadow geometry is stated"), (D, ""), (W, "Positions only. Shadow: doesn’t say"), (W, "Positions only. Shadow: doesn’t say")]),
        ("Star trails", [(S, "3,100 miles up, once round the hub each sidereal day"), (S, "The two centres are stated. The height is ours (our 5,000 km dome)"), (W, "Horizontal lines along constant declination"), (W, "The monopole’s sky unchanged")]),
        ("Title screen", [(T, "Shows the map")] + [(W, "Shows it labelled")] * 3),
    ]
    head = "".join(f"<th>{MAPS[k][0]}</th>" for k in fi.MAPS)
    trs = "".join(f'<tr><th scope="row">{name}</th>' + "".join(cell(*c) for c in cells) + "</tr>" for name, cells in rows)
    return f'<table class="fm-matrix"><tr><th></th>{head}</tr>{trs}</table>'


def methods_blocks():
    legend = ('<p class="fm-legend"><span class="fm-chip is-stated">Stated</span> a source gives the rule · <span class="fm-chip is-whatif">What if</span> our construction, labelled · '
              '<span class="fm-chip is-none">Doesn’t say</span> nothing is drawn</p>')
    img = ('<div class="fm-img-slot" role="img" aria-label="Image slot"><span>Image slot</span><small>The Library of Congress record shows no rights advisory and the map is from 1893. Kabir confirms the licence before it goes in; credit line “Library of Congress, Geography and Map Division”. Until then the card has no image.</small></div>')
    cards_ = (f'<div class="fm-mcards"><article class="fm-mcard">{img}<h4>Ferguson, 1893: “Square and Stationary”</h4>'
              '<p>A hand-coloured map from Hot Springs, South Dakota. It draws a disc centred on the North Pole on a square slab, an angel at each corner, with the Sun and Moon above. Its printed text is Scripture and an offer of a book.</p>'
              '<p class="fm-note-s">Described here only. Not a selectable map: it gives no distances to compute, and its face states no Sun, Moon or star heights or paths.</p></article>'
              '<article class="fm-mcard"><h4>The “no map” stance</h4>'
              '<p>The Flat Earth Society’s own pages decline to fix one map. Its FAQ calls its picture “a proposed, but certainly not definitive, Flat Earth”, and its bi-polar page says the continental layout “is unknown and has yet to be fully researched”.</p>'
              '<p class="fm-note-s">Described here only. Nothing is drawn for it.</p></article></div>')
    return (f'<div class="fm-methods"><h3>Which flat map, and what each says</h3>{legend}<div class="fm-scroll">{matrix()}</div>'
            f'<p class="fm-ph">Cells follow Karan’s matrix (docs/FLAT-MODELS-RESEARCH.md, section 5), shortened. The Methods page prints each map’s sources and quotes; the cell text here is layout, his wording rules.</p><h3>Maps described but not drawn</h3>{cards_}</div>')


# ------------------------------------------------------------------ page
def build():
    c = []
    obs = plain_section("Observer")
    dis = ds.section(0, open_=False, start=0)
    c.append("<h2>A · The four map drawings</h2>")
    c.append(icon_sheet())
    c.append('<p class="ds-lead">Each map has a filled picture (cards, Settings, the stage) and a 24 px line icon (section header, rail). The pictures are our own schematics of each layout: where the centres are and where the edges are. They are not copies of anyone’s map. The rectangle has solid top and bottom edges (the poles: no wrap, D65) and dashed sides (where east–west wraps). At 16 px the filled pictures hold their shape; the line icons are for 18 to 24 px.</p>')
    c.append("<h2>B · The selector in a demo panel (340 px)</h2>")
    c.append('<div class="ds-row-f">')
    c.append(frame("1 · Folded, default", "Starts folded after the demo's own parameters, so panels stay short. Nothing extra shows while the monopole disc is selected.", panel("Star trails", obs + section(DEFAULT, open_=False) + dis), 340))
    c.append(frame("2 · Open, default", "Four radio cards. The selected one has a white ring and a filled dot, so it never depends on colour. Arrow keys move and select.", panel("Star trails", obs + section(DEFAULT) + dis), 340))
    c.append(frame("3 · Bi-polar selected", "A map no source draws gets a standing “What if” line under the cards (D67): what the layout is, in words. The header icon follows the choice.", panel("Star trails", obs + section("bipolar") + dis), 340))
    c.append(frame("4 · Folded, changed", "A changed map is never hidden: its name shows in Clay with a dot, as Disc scale does.", panel("Star trails", obs + section("periodic", open_=False) + dis), 340))
    c.append("</div>")
    c.append("<h2>C · How a module says what its source says</h2>")
    c.append('<div class="ds-row-f">')
    s = [("Sunrise", "05:47"), ("Sunset", "17:52")]
    c.append(frame("5 · Stated", "The normal card. No chip: a stated prediction needs no label. SAMPLE numbers.", panel("Sunrise and sunset", pred("stated", rows=s)), 340))
    c.append(frame("6 · What if", "A dashed Clay outline and a “What if” chip, the same words everywhere. The note says whose construction it is and never calls it the model's claim. SAMPLE numbers.", panel("Sunrise and sunset", pred("whatif", rows=s, why="No source gives how the Sun moves on this map. This is one reading we built so you can compare. It is our construction, not the model’s claim.")), 340))
    c.append(frame("7 · Doesn’t say", "No numbers, no drawing. Plain words, then what the source does cover.", panel("Sunrise and sunset", pred("none", why="The sources for this map give no rule for the Sun’s position hour by hour.")), 340))
    c.append("</div>")
    c.append("<h2>D · Settings sheet, View group</h2>")
    c.append('<div class="ds-row-f">')
    c.append(frame("8 · Settings, default", "After Default lens, before Disc scale. Two columns at 560 px, so all four show without scrolling.", settings_sheet(DEFAULT), 560))
    c.append(frame("9 · Phone (359 px)", "One column of four rows (64 px). The status line sits under the cards.", settings_sheet("bipolar", 359, grid=False), 375, "ds-phone"))
    c.append("</div>")
    c.append("<h2>E · Flights on every map (round 1)</h2>")
    gk = globe_km(SYD, SCL)
    c.append('<div class="ds-row-f">')
    c.append(frame("10 · Monopole: Sydney to Santiago", "The card as it is now. No chip, no note. Figures in these frames come from this page’s own calculation at the Equator default; core’s numbers replace them.", flights_card((SYD, SCL), gk, mono_km(SYD, SCL)), 360))
    c.append(frame("11 · Bi-polar, within one half", "Both places are in the southern half, so the line is the disc maths about the south centre. A “What if” note sits above the rows (the layout is ours); the column heads stay as they are.", flights_card((SYD, SCL), gk, bipolar_south_km(SYD, SCL), "whatif", "No source gives the two-disc layout. This line is on the southern half.", "Straight line, southern disc"), 360))
    c.append(frame("12 · Bi-polar, across the equator", "No line between the halves is stated, so no number and no line. Time and the matching latitude say what they are waiting for.", flights_card((SYD, LON), globe_km(SYD, LON), None, "whatif", "No source gives the two-disc layout."), 360))
    c.append(frame("13 · Pac-Man rectangle: the shortest line wraps", "The shortest line is to the nearest east–west copy of the destination, here eastward off the right edge. Core returns two pieces and says it wrapped; the card says so in the unit line.", flights_card((SYD, SCL), gk, periodic_km(SYD, SCL), "whatif", "No source draws this rectangle (Nesbit’s own shape is a diamond). Wrap-around is as reported.", "Shortest straight line · crosses the east–west edge"), 360))
    c.append(frame("14 · Infinite plane", "The same numbers as the monopole: a straight line between two places on the known region stays inside it (the disc is convex).", flights_card((SYD, SCL), gk, mono_km(SYD, SCL), "whatif", "The known region is the monopole map with no rim: no source gives more.", "Straight line on the known region"), 360))
    c.append("</div>")
    c.append('<div class="ds-row-f">')
    c.append(frame("15 · Stage: wrap-around", "A route that leaves one side comes back on the other, drawn as two pieces with the same line weight. The dashed sides are the wrap, the solid top and bottom are the poles. The standing “What if” chip (D67) sits beside the model pill and links to Methods.", stage(stage_wrap(370), "periodic", "Sydney to Santiago: the shortest line crosses the east–west edge and is drawn as two pieces."), 560))
    c.append(frame("16 · Stage: bi-polar, within a half", "Two touching discs, each with its pole at the centre. The line stays on the southern disc.", stage(stage_halves(False, 306), "bipolar"), 560))
    c.append(frame("17 · Stage: bi-polar, across the equator", "No line is drawn, and one notice says why.", stage(stage_halves(True, 370), "bipolar", '<span class="fm-chip is-none">Doesn’t say</span><span>Sydney to London: this model doesn’t say how to draw a line from one half to the other.</span>'), 560))
    c.append(frame("18 · Stage: infinite plane", "The known region keeps its dashed edge and the grid fades outward, labelled “unmapped”. The edge is dashed, never a solid wall.", stage(stage_plane(306), "plane"), 560))
    c.append("</div>")
    c.append("<h2>F · Disc scale on each map (D62)</h2>")
    c.append('<div class="ds-row-f">')
    c.append(frame("19 · Bi-polar, monopole, plane", "Unchanged: Disc radius, Equator ring, North–south, East–west (each bi-polar half uses the same k). The default is the Equator everywhere (D58).", panel("Star trails", obs + section("bipolar", open_=False) + ds.section(0, start=0)), 340))
    c.append(frame("20 · Pac-Man rectangle", "The same control with the map’s own words. “Map width” replaces “Disc radius”; the scale is cos(match latitude), so the pole is not a sensible match and the slider stops at 75° N. PROPOSAL for Vikram: the five ticks are 75° N, 45° N, Equator (default), 45° S, 75° S.", panel("Star trails", obs + section("periodic", open_=False) + per_section(0.0)), 340))
    c.append(frame("21 · Pac-Man at 45° N", "Map width 28,306 km: east–west distances equal the globe’s at 45° N, and the map is narrower than at the equator.", panel("Star trails", obs + section("periodic", open_=False) + per_section(45.0)), 340))
    c.append("</div>")
    c.append("<h2>G · Methods page</h2>")
    c.append(methods_blocks())
    c.append("<h2>Notes for Rohan, Vikram and Karan</h2>")
    c.append(notes([
        ("Name: a question for Arjun", "I call the control “Flat map”. The app already has a “Flat model” globe/flat toggle and a pill reading “Flat model · …”, so a control also called “Flat model” would read as the same thing. ARCHITECTURE 6.11 says “Flat model”; one string (the label and the Settings row) changes if Arjun prefers it. The values are Monopole disc, Bi-polar, “Pac-Man” rectangle, Infinite plane."),
        ("Control", "Four radio cards (role=radiogroup, one role=radio button each, roving tabindex, arrows move and select): picture, name, one line, a radio dot. Rows are at least 64 px, so each is a 44 px+ target. Not a segmented control: the names are long and the picture is the quickest way to tell them apart. Settings uses the same cards in two columns from 480 px."),
        ("Where", "Panel section “Flat map”, folded by default, after the demo’s own parameters and before “Disc scale (assumed)”. Settings View group: after Default lens, before Disc scale. One value in both (the store, as for the disc scale). The folded header shows the name in Clay with a dot when it is not the monopole disc."),
        ("One honest line per map (D67)", "While bi-polar, Pac-Man or the plane is selected the panel shows the standing line “What if · No source gives this layout: …” and the stage shows the chip beside the model pill. The long form for the rectangle is “periodic rectangle (Nesbit’s own shape is a diamond)”; the stage chip is the short “What if: periodic rectangle”. Nothing shows on the monopole."),
        ("Stated / what if / doesn’t say (D63)", "Chip text is fixed: “What if” and “Doesn’t say”. Panel line when not stated: “This model doesn’t say” (no number, nothing drawn, the globe side unaffected). A what-if card has a dashed Clay border, a note that it is our construction, and a link to how it is built. A stated cell that is partly ours (bi-polar stars: centres stated, height ours) prints its `ours` part as a small line under the numbers, not a chip. State is always in words, never colour alone."),
        ("Flights card", "Frames 10 to 14 reuse the live .fl-card grid. A “What if” note row spans the card above the rows when the map is a layout nobody states. A not-stated cell replaces the number in the Flat column only: “This model doesn’t say”, with a one-line reason; Time and Matching latitude show “—” and “Needs a distance”. The card never hides a row, so the layout stays steady when the map changes. For Pac-Man the unit line reads “Shortest straight line · crosses the east–west edge” when `wraps > 0`."),
        ("Stage", "The wrapped route is two pieces with the same weight and no arrowhead; the sides are dashed, the top and bottom solid. Bi-polar across the equator draws markers for both places and no line, and one notice chip says why. The plane keeps a dashed edge on the known region and a faded grid labelled “unmapped”: never a solid wall. All four stages are schematic (our computed positions, not a render)."),
        ("Disc scale per map", "Frame 20 is a proposal. D62 says the match latitude is shared and each map defines its own scale. For the rectangle the control says “Map width”, the pole is excluded (the slider ends at 75° N) and the default is the Equator (cos 0 = 1, width = the globe’s equator, 40,030 km). Vikram and Karan confirm the range and whether 60° would be a safer limit."),
        ("Morph", "Changing the map eases the flat surface to the new layout, about 0.6 s (D61), every place, route and marker riding it; with reduced motion it jumps. Frames between maps are the engine’s; I have not drawn them."),
        ("Pictures", "Own schematics: a graticule and the same abstract land shapes as the app icon. They show layout only (centres, edges), not coastlines to scale."),
        ("Methods", "The matrix follows Karan’s section 5, shortened: it uses only what he marked stated, what if or doesn’t say. Cell wording is his to correct. Ferguson’s image is held back until Kabir confirms the Library of Congress rights (no advisory is shown; the map is from 1893); the credit line is ready. The “no map” card quotes the Society’s own words."),
        ("Figures", "Frames 10 to 14 use this page’s own calculation (haversine for the globe; each map’s projection at the Equator default; 900 km/h). They show layout, not oracle values: Karan’s core and Siddharth’s independent calculation decide the numbers."),
        ("Not built, not tested", "Static mock-ups on the live CSS. No behaviour, keyboard or morph was exercised."),
    ]))
    body = "\n".join(c)
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=1600"><title>Flat map selector · Parallax design</title>
<link rel="stylesheet" href="../../src/styles/app.css"><link rel="stylesheet" href="../../src/demos/flights/flights.css"><link rel="stylesheet" href="disc-scale.css"><link rel="stylesheet" href="flat-map.css"></head>
<body class="ds-body"><div class="ds-page"><h1>Flat map selector</h1>
<p class="ds-lead">Design for Flat models round 1 (ARCHITECTURE 6.11): one shared setting for the map the flat side uses (monopole disc, bi-polar, “Pac-Man” rectangle, infinite plane), the three honest states a prediction can be in, Flights on every map, and the Methods page. Mock-ups on the live app’s CSS. What each source says is Karan’s research; nothing here claims it.</p>
{body}
</div></body></html>
"""


if __name__ == "__main__":
    with open(OUT, "w") as fh:
        fh.write(build())
    print("ok", OUT)
