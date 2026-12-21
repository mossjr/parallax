"""Shared drawing and panel parts for the Demo 9 mock-up (fly_off_page.py).   Not run on its own.

One stage is a 1100 x 640 screen (the live app's desktop frame) or a 375 x 700 phone. The panel is the live panel: 340 px, or a sheet 330 px high on a phone.
Everything drawn here is a layout; the numbers come from fly.py.
"""
import math
import random

import air
import disc_scale_page as ds
import flat_map_page as fm
import flat_states_page as fs
import fly
import geo
import spinning_air_page as sa

uid = ds.uid
IVORY, STEEL, CLAY = "#F3EEE2", "#8DB6DD", "#E39A68"
FONT = 'font-family="Geist, sans-serif"'
LAND = sa.LAND

sa.ICON["spin"] = ('<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
                   '<circle cx="12" cy="12" r="7"/><path d="M12 2v20M20 5.5l1.5-.5M20 5.5l.4 1.6"/></svg>')
sa.ICON["move"] = ('<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
                   '<path d="M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4"/></svg>')
sa.ICON["air"] = sa.ICON["wind"]
sa.ICON["book"] = ('<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
                   '<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h10"/></svg>')

DESK = dict(w=1100, h=640, phone=False)
PHONE = dict(w=375, h=700, phone=True)

SECTIONS = [("spin", "Spin", "spin"), ("move", "Moving with the Earth", "move"), ("air", "The air", "air")]


# ------------------------------------------------------------------ small drawing helpers
def arrow(x0, y0, dx, dy, L, colour, w=3, dash=None, head=10, op=1.0, hollow=False, tiny_head=False):
    """an arrow from (x0,y0) along the unit direction (dx,dy), length L px. Under 3 px the true arrow is still drawn, as a hairline with a small head, and the picture marks it 'to scale: too small to see'."""
    n = math.hypot(dx, dy) or 1.0
    dx, dy = dx / n, dy / n
    da = f' stroke-dasharray="{dash}"' if dash else ""
    if L < 3.0:
        x1, y1 = x0 + dx * max(L, 0.6), y0 + dy * max(L, 0.6)
        nx, ny = -dy, dx
        h = 5.0
        pts = [(x1 + dx * h, y1 + dy * h), (x1 + nx * h * .5, y1 + ny * h * .5), (x1 - nx * h * .5, y1 - ny * h * .5)]
        p = " ".join(f"{a:.1f},{b:.1f}" for a, b in pts)
        return (f'<path d="M{x0:.1f} {y0:.1f}L{x1:.1f} {y1:.1f}" stroke="{colour}" stroke-width="1.2" stroke-linecap="round" stroke-opacity="{op}"/>'
                f'<polygon points="{p}" fill="{colour}" fill-opacity="{op}"/>')
    h = min(head, L * 0.6)
    x1, y1 = x0 + dx * L, y0 + dy * L
    s = f'<path d="M{x0:.1f} {y0:.1f}L{x1 - dx * h * .6:.1f} {y1 - dy * h * .6:.1f}" stroke="{colour}" stroke-width="{w}" stroke-linecap="round" stroke-opacity="{op}"{da}/>'
    nx, ny = -dy, dx
    pts = [(x1, y1), (x1 - dx * h + nx * h * .55, y1 - dy * h + ny * h * .55), (x1 - dx * h - nx * h * .55, y1 - dy * h - ny * h * .55)]
    p = " ".join(f"{a:.1f},{b:.1f}" for a, b in pts)
    if hollow:
        return s + f'<polygon points="{p}" fill="#07090D" stroke="{colour}" stroke-width="2" stroke-linejoin="round" stroke-opacity="{op}"/>'
    return s + f'<polygon points="{p}" fill="{colour}" fill-opacity="{op}"/>'


def chip(x, y, text, colour=IVORY, anchor="start", dashed=False, size=12, line=None):
    """a label pill centred on y; text in words, never colour alone"""
    wd = 0.55 * size * len(text) + 20
    x0 = x if anchor == "start" else (x - wd if anchor == "end" else x - wd / 2)
    da = ' stroke-dasharray="3 3"' if dashed else ""
    edge = colour if line is None else line
    return (f'<rect x="{x0:.1f}" y="{y - size - 1:.1f}" width="{wd:.1f}" height="{2 * size + 2:.1f}" rx="{size + 1}" fill="#07090D" fill-opacity=".86" stroke="{edge}" stroke-opacity=".6"{da}/>'
            f'<text x="{x0 + 10:.1f}" y="{y + size * .36:.1f}" fill="{IVORY}" font-size="{size}" {FONT}>{text}</text>')


def label(x, y, text, size=12, anchor="start", op=.9, colour=IVORY):
    return f'<text x="{x:.1f}" y="{y:.1f}" fill="{colour}" fill-opacity="{op}" font-size="{size}" text-anchor="{anchor}" {FONT}>{text}</text>'


def card(x, y, w, name, rows, on=False, size=12, compact=False):
    """a small card on the stage that names a place and lists its two arrows in words: rows are (colour, dashed, hollow, text). The arrow sample is in front of its words, so colour is never the only key."""
    rh = size + 9
    hh = 0 if compact else size + 12
    h = hh + rh * len(rows) + 12
    s = (f'<rect x="{x:.1f}" y="{y:.1f}" width="{w}" height="{h}" rx="12" fill="#07090D" fill-opacity=".86" stroke="{IVORY}" stroke-opacity="{.85 if on else .3}" stroke-width="{1.8 if on else 1}"/>')
    if not compact:
        s += label(x + 12, y + size + 8, name, size + 1, "start", 1.0).replace("<text ", '<text font-weight="600" ')
    for i, (col, dash, hollow, text) in enumerate(rows):
        yy = y + hh + 10 + rh * i + (size * .4 if compact else size * .4)
        if col is None:
            s += label(x + 12, yy + size * .35, text, size, "start", .85)
            continue
        da = ' stroke-dasharray="4 3"' if dash else ""
        s += f'<path d="M{x + 12:.1f} {yy:.1f}H{x + 30:.1f}" stroke="{col}" stroke-width="3" stroke-linecap="round"{da}/>'
        s += f'<polygon points="{x + 33:.1f},{yy:.1f} {x + 27:.1f},{yy - 3.6:.1f} {x + 27:.1f},{yy + 3.6:.1f}" fill="{"#07090D" if hollow else col}" stroke="{col}" stroke-width="1.4" stroke-linejoin="round"/>'
        s += label(x + 40, yy + size * .35, text, size, "start", .95)
    return s, h


def leader(x0, y0, x1, y1):
    return f'<path d="M{x0:.1f} {y0:.1f}L{x1:.1f} {y1:.1f}" stroke="{IVORY}" stroke-opacity=".35" stroke-dasharray="2 4" fill="none"/>'


def person(x, y, nx, ny, k=1.0, lifted=0.0, ghost=False, ball=True):
    """a standing figure at (x,y), feet on the surface, head along the outward normal (nx,ny); k scales it; lifted moves it off the ground along the normal"""
    ang = math.degrees(math.atan2(nx, -ny))    # rotate so that 'up' (0,-1) becomes the normal
    op = .38 if ghost else 1.0
    da = ' stroke-dasharray="2 3"' if ghost else ""
    lift = f"translate(0,{-lifted:.1f})" if lifted else ""
    b = (f'<circle cx="{13 * k:.1f}" cy="{-4 * k:.1f}" r="{3.6 * k:.1f}" fill="{IVORY}" fill-opacity="{op}"/>' if ball else "")
    g = (f'<g transform="translate({x:.1f} {y:.1f}) rotate({ang:.1f}) {lift}" opacity="{op}"><g stroke="{IVORY}" stroke-width="{2.6 * k:.1f}" stroke-linecap="round" stroke-linejoin="round" fill="none"{da}>'
         f'<path d="M0 {-27 * k:.1f}V{-13 * k:.1f}M0 {-13 * k:.1f}L{-5 * k:.1f} 0M0 {-13 * k:.1f}L{5 * k:.1f} 0M{-7 * k:.1f} {-21 * k:.1f}H{7 * k:.1f}"/></g>'
         f'<circle cx="0" cy="{-32 * k:.1f}" r="{4.6 * k:.1f}" fill="{IVORY}"/>{b}</g>')
    return g


def hit(x, y, r=24, sel=False, name=""):
    """the 44 px target round a place; the ring shows only on the chosen one"""
    st = f'fill="none" stroke="{IVORY}" stroke-width="2" stroke-dasharray="5 4" stroke-opacity=".9"' if sel else 'fill="transparent" stroke="none"'
    return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" {st}><title>{name}</title></circle>'


# ------------------------------------------------------------------ the screen
def screen(svg, pill_text, panel_html, hint="", take="", legend="", extra="", g=DESK, flat=False, tab="spin", cap=""):
    w, h = g["w"], g["h"]
    top = pill_text if pill_text.startswith("<") else ds.pill(pill_text)
    ph = ' sa-ph' if g["phone"] else ""
    tk = f'<p class="fo-take{" is-ph" if g["phone"] else ""}">{take}</p>' if (take and not (g["phone"] and "fm-st-note" in extra)) else ""
    hn = f'<p class="sa-hint">{hint}</p>' if (hint and not g["phone"]) else ""
    lg = f'<div class="fo-key">{legend}</div>' if (legend and not g["phone"]) else ""
    cp = (f'<div class="fo-cap">{cap}' + (f'<div class="fo-cap-key">{legend}</div>' if legend else "") + "</div>") if (g["phone"] and (cap or legend)) else ""
    bead = f'<div class="sa-beads">{fs.CLUSTER}</div>' if not g["phone"] else ""
    return (f'<div class="sa-screen{ph} fo-screen" style="width:{w}px;height:{h}px"><svg class="sa-svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" aria-hidden="true">{svg}</svg>'
            f'<div class="sa-top"><span class="chip sa-menu">{sa.ICON["back"]}<span>Menu</span></span>{"" if g["phone"] else top}</div>'
            f'{"<div class=sa-ph-pill>" + top + "</div>" if g["phone"] else ""}{tabs(tab, g["phone"])}{tk}{extra}{bead}{hn}{lg}{cp}{panel_html}</div>')


def tabs(active, phone=False):
    """the three-tab strip on the stage (the same state as the panel's accordion): a phone can switch scene without opening the panel"""
    names = [("spin", "Spin"), ("move", "Moving"), ("air", "The air")]
    i = [k for k, _ in names].index(active)
    b = "".join(f'<button class="seg-opt" type="button" role="radio" data-value="{k}" aria-checked="{"true" if k == active else "false"}" tabindex="{0 if k == active else -1}"><span>{t}</span></button>' for k, t in names)
    return f'<div class="fo-tabs{" is-ph" if phone else ""}"><div class="seg" role="radiogroup" aria-label="Scene" style="--n: 3; --i: {i};"><span class="seg-pill" aria-hidden="true"></span>{b}</div></div>'


def ruler(x, y, px, text, vertical=False, size=12):
    """a printed ruler: a bar of px pixels with end ticks and its length in words"""
    if vertical:
        return (f'<path d="M{x:.1f} {y:.1f}V{y - px:.1f}M{x - 4:.1f} {y:.1f}H{x + 4:.1f}M{x - 4:.1f} {y - px:.1f}H{x + 4:.1f}" stroke="{IVORY}" stroke-width="1.6" fill="none"/>'
                + label(x + 8, y - px / 2 + 4, text, size, "start", .9))
    return (f'<path d="M{x:.1f} {y:.1f}H{x + px:.1f}M{x:.1f} {y - 4:.1f}V{y + 4:.1f}M{x + px:.1f} {y - 4:.1f}V{y + 4:.1f}" stroke="{IVORY}" stroke-width="1.6" fill="none"/>'
            + label(x + px + 8, y + 4, text, size, "start", .9))


def tug(share, label_, bar_px=300):
    """the tug-of-war bar (6.13.3): gravity is the whole bar; the share the spin cancels is shaded, and a second bar zooms the share by a stated factor"""
    f = fly.magnify_factor(share * bar_px, lo=bar_px * .35) if share > 0 else 1
    z = min(share * f, 1.0)
    return (f'<div class="fo-tug" role="img" aria-label="{label_}"><span class="fo-tug-l">Gravity: the whole bar</span>'
            f'<span class="fo-tug-bar"><span class="fo-tug-share" style="width:max(2px, {share * 100:.3f}%)"></span></span>'
            f'<span class="fo-tug-l">The share the spin cancels: {label_}</span>'
            f'<span class="fo-tug-l is-zoom">Zoomed {fly.factor_text(f)}</span>'
            f'<span class="fo-tug-bar is-zoom"><span class="fo-tug-share" style="width:max(2px, {z * 100:.2f}%)"></span></span></div>')


def inset_disc(cx, cy, R, spinning=False, sel=None, note="Seen from above", size=12):
    """the flat model's inset: the disc with its places, and the turn arrow when it spins"""
    s = (f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="#16233B" stroke="{CLAY}" stroke-opacity=".7" stroke-width="1.4"/>'
         f'<circle cx="{cx}" cy="{cy}" r="{R * .5:.1f}" fill="none" stroke="{IVORY}" stroke-opacity=".18" stroke-dasharray="2 4"/>')
    for fr, key in ((0, "ctr"), (.5, "ring"), (1.0, "rim")):
        x = cx + R * fr * math.cos(math.radians(-30))
        y = cy + R * fr * math.sin(math.radians(-30))
        on = sel == key
        s += f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{5 if on else 3.4}" fill="{IVORY if on else "#07090D"}" stroke="{IVORY}" stroke-width="1.6"/>'
    if spinning:
        pts = [(cx + R * 1.25 * math.cos(math.radians(a)), cy - R * 1.25 * math.sin(math.radians(a))) for a in range(200, 330, 6)]
        d = "M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in pts)
        s += f'<path d="{d}" fill="none" stroke="{IVORY}" stroke-width="1.6" stroke-linecap="round"/>' + sa.arrow_head(pts[-1], (pts[-1][0] - pts[-3][0], pts[-1][1] - pts[-3][1]), 7, IVORY)
    s += label(cx, cy + R + size + 8, note, size, "middle", .8)
    return s


def inset_globe(cx, cy, R, marks=((0, "Equator"), (45, "45° N"), (90, "Pole")), sel=None, note="Same spin, outside view", size=12):
    """the small 3D globe inset (a still here): the same turn seen from outside, the three places marked, the axis dashed"""
    view = geo.Ortho(10, 24, R, cx, cy)
    gid = uid("ig")
    land = geo.land_paths_ortho(LAND, view, 2.5)
    s = (f'<defs><radialGradient id="{gid}" cx="{cx - .3 * R:.0f}" cy="{cy - .35 * R:.0f}" r="{1.5 * R:.0f}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#1D3355"/><stop offset="1" stop-color="#0A1526"/></radialGradient></defs>'
         f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="url(#{gid})"/><path d="{land}" fill="#2B4163" fill-opacity=".9"/>'
         f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="{STEEL}" stroke-opacity=".55" stroke-width="1.4"/>')
    (px, py), _ = view.proj(air.vec(0, 90))
    ex, ey = cx + (px - cx) * 1.55, cy + (py - cy) * 1.55
    s += f'<path d="M{cx * 2 - ex:.1f} {cy * 2 - ey:.1f}L{ex:.1f} {ey:.1f}" stroke="{IVORY}" stroke-opacity=".6" stroke-dasharray="4 3" stroke-width="1.2"/>'
    # the turn: an arc over the equator with a head
    a0, a1 = -150, -30
    pts = [(cx + R * 1.18 * math.cos(math.radians(a)), cy + R * .42 * math.sin(math.radians(a)) + R * .1) for a in range(a0, a1 + 1, 6)]
    d = "M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in pts)
    s += f'<path d="{d}" fill="none" stroke="{IVORY}" stroke-width="1.6" stroke-linecap="round"/>' + sa.arrow_head(pts[-1], (pts[-1][0] - pts[-3][0], pts[-1][1] - pts[-3][1]), 7, IVORY)
    for lat, nm in marks:
        (x, y), z = view.proj(air.vec(0, lat))
        if z > 0:
            on = sel == lat
            s += f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{5 if on else 3.4}" fill="{IVORY if on else "#07090D"}" stroke="{IVORY}" stroke-width="1.6"/>'
    s += label(cx, cy + R + size + 6, note, size, "middle", .8)
    return s


# ------------------------------------------------------------------ the panel
def acc(open_key, bodies, model="globe", flat_extra="", sources=True):
    """the whole panel: Model and view (shut), the three sections (one open: the open one is the scene on the stage), then the sources"""
    out = sa.model_section(model == "flat", False)
    if flat_extra:
        out += flat_extra
    for key, title, icon in SECTIONS:
        out += sa.sec(key, title, bodies.get(key, ""), key == open_key, icon)
    if sources:
        out += sa.sec("sources", "How this is worked out", sources_body(model), False, "book")
    return out


def sources_body(model):
    return ('<p class="hint">Every figure has a source line in Methods: the IERS and WGS84 values, the US Standard Atmosphere 1976 and the escape-speed sum. '
            '<a class="link-quiet" href="#methods">Methods and sources</a></p>')


def panel(inner, w=340, phone=False):
    return ds.panel("Why don’t we fly off?", inner, w, phone)


def bar_row(label_, frac, text, tone="model-globe", min_px=2):
    """a labelled bar on a linear scale: a hairline stays a hairline, so the size of the thing is honest"""
    return (f'<div class="fo-bar tone-{tone}"><span class="fo-bar-l">{label_}</span><span class="fo-bar-v">{text}</span>'
            f'<span class="fo-bar-t" role="img" aria-label="{label_}: {text}"><span class="fo-bar-f" style="width:max({min_px}px, {max(0.0, min(frac, 1.0)) * 100:.2f}%)"></span></span></div>')


def slider_t(label_, out, t, marks, hint=None):
    return sa.slider(label_, out, int(round(t * 100)), marks, hint)


def x_text(v):
    return f"{v:g}×"
