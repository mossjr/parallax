"""Demo 9, section 2 "Moving with the Earth": two panes (an aircraft cabin and the ground), the Space | Earth reference, and the panel.   Not run on its own."""
import math
import random

import air
import fly
from fly_parts import *
import fly_spin as fsn

DRINK = STEEL
BALL = IVORY
CAB_KMH = 900.0
G = 9.80665


def stars(w, h, n, seed, op=.5):
    rng = random.Random(seed)
    return "".join(f'<circle cx="{rng.uniform(6, w - 6):.0f}" cy="{rng.uniform(40, h - 6):.0f}" r="{rng.choice([.7, .9, 1.2])}" fill="#F6F1E6" fill-opacity="{rng.choice([.25, .4, .6]) * op / .5:.2f}"/>' for _ in range(n))


def pane_frame(x, y, w, h, title, sub, body, fz=13):
    return (f'<g transform="translate({x} {y})"><rect width="{w}" height="{h}" rx="16" fill="#0C0F16" fill-opacity=".6" stroke="{IVORY}" stroke-opacity=".16"/>'
            f'{label(14, 25, title, fz + 1, "start", 1.0).replace("<text ", "<text font-weight=" + chr(34) + "600" + chr(34) + " ")}{label(14 + 8.2 * len(title), 25, sub, fz, "start", .75)}{body}</g>')


# ------------------------------------------------------------------ the aircraft cabin
def cabin_body(ref, s=1.0, fz=12, t=1.0, moving=True):
    """the drink poured in a cabin moving at 900 km/h. t: how far through the pour (0 to 1): a drop falls 0.44 m in 0.3 s.
    Earth view: the cabin holds still and the drink falls straight down. Space view: the cabin moves right, the drink moves along with it."""
    cx0, cy0, cw, ch = 22 * s, 100 * s, 224 * s, 214 * s
    out = ""
    shift = 70 * s if (ref == "space" and moving) else 0.0
    ts = [i * 0.06 for i in range(6)]
    n_show = max(1, int(round(t * 5)) + 1)

    def cab(dx, ghost):
        da = ' stroke-dasharray="3 5"' if ghost else ""
        so = .32 if ghost else .85
        fill = "none" if ghost else "#131A27"
        o = (f'<rect x="{cx0 + dx:.1f}" y="{cy0:.1f}" width="{cw:.1f}" height="{ch:.1f}" rx="{22 * s:.1f}" fill="{fill}" fill-opacity=".7" stroke="{IVORY}" stroke-opacity="{so}" stroke-width="1.6"{da}/>')
        if not ghost:
            for i in range(3):
                o += f'<rect x="{cx0 + dx + (28 + i * 66) * s:.1f}" y="{cy0 + 22 * s:.1f}" width="{36 * s:.1f}" height="{24 * s:.1f}" rx="{10 * s:.1f}" fill="#07090D" stroke="{IVORY}" stroke-opacity=".3"/>'
            o += f'<path d="M{cx0 + dx + 10 * s:.1f} {cy0 + ch - 30 * s:.1f}H{cx0 + dx + cw - 10 * s:.1f}" stroke="{IVORY}" stroke-opacity=".25"/>'
            # the tray table and the cup
            tx = cx0 + dx + 128 * s
            o += f'<rect x="{tx - 54 * s:.1f}" y="{cy0 + 148 * s:.1f}" width="{108 * s:.1f}" height="{6 * s:.1f}" rx="2" fill="{IVORY}" fill-opacity=".7"/>'
            o += f'<path d="M{tx - 11 * s:.1f} {cy0 + 128 * s:.1f}L{tx - 8 * s:.1f} {cy0 + 148 * s:.1f}H{tx + 8 * s:.1f}L{tx + 11 * s:.1f} {cy0 + 128 * s:.1f}" fill="none" stroke="{IVORY}" stroke-width="1.8" stroke-linejoin="round"/>'
        return o

    steps = [0, 2, 5] if shift else [5]
    if shift:
        for i in steps[:-1]:
            out += cab(shift * i / 5, True)
    out += cab(shift, False)
    jug_x, jug_y = cx0 + 128 * s, cy0 + 52 * s                   # where the pour starts
    fall = 66 * s
    pts = []
    for i, tt in enumerate(ts):
        x = jug_x + shift * i / 5
        y = jug_y + fall * (tt / 0.3) ** 2 * 1.0
        pts.append((x, y))
    if n_show > 1:
        out += f'<path d="M{"L".join(f"{x:.1f},{y:.1f}" for x, y in pts[:n_show])}" fill="none" stroke="{DRINK}" stroke-opacity=".6" stroke-dasharray="2 4" stroke-width="2"/>'
    for i, (x, y) in enumerate(pts[:n_show]):
        last = i == n_show - 1
        out += f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{(4.6 if last else 3.6) * max(s, .7):.1f}" fill="{DRINK}" fill-opacity="{1 if last else .45}"/>'
    # the jug
    out += f'<path d="M{jug_x - 10 * s:.1f} {jug_y - 26 * s:.1f}h{20 * s:.1f}v{22 * s:.1f}l{-4 * s:.1f} {4 * s:.1f}h{-12 * s:.1f}l{-4 * s:.1f} {-4 * s:.1f}z" fill="none" stroke="{IVORY}" stroke-opacity=".8" stroke-width="1.6" stroke-linejoin="round"/>'
    return out, (cx0, cy0, cw, ch, shift)


# ------------------------------------------------------------------ the ground
def ground_body(ref, s=1.0, fz=12, t=1.0, moving=True, word="east", W=350):
    """a ball tossed straight up from a person standing on the ground. A toss that takes 2 s: up to 4.9 m and back.
    Earth view: the ball goes straight up and straight down. Space view: the ground moves along, the ball keeps moving along with it."""
    gy = 318 * s
    px0 = 46 * s
    out = f'<rect x="0" y="{gy:.1f}" width="{W}" height="{12 * s:.1f}" fill="#16233B" stroke="{IVORY}" stroke-opacity=".3"/>'
    for i in range(0, int(W), max(int(16 * s), 8)):
        out += f'<path d="M{i} {gy:.1f}l{-8 * s:.1f} {12 * s:.1f}" stroke="{IVORY}" stroke-opacity=".12"/>'
    k_ = max(s, .72)
    scale = 34 * s
    ts = [0, .5, 1.0, 1.5, 2.0]
    n_show = max(1, int(round(t * 4)) + 1)
    shift = 40 * s if (ref == "space" and moving) else 0.0
    up_pts = []
    for i, tt in enumerate(ts):
        h = (9.8 * tt - 4.9 * tt * tt) * scale
        up_pts.append((px0 + 16 * s + shift * i, gy - h))
    # the person (and, in Space, where the person is at each moment)
    for i in range(5):
        if shift and i < 4:
            out += person(px0 + shift * i, gy, 0, -1, k_, ghost=True, ball=False)
    out += person(px0 + shift * (n_show - 1 if shift else 0), gy, 0, -1, k_, ball=False)
    if shift:
        out += f'<path d="M{"L".join(f"{x:.1f},{y:.1f}" for x, y in up_pts[:n_show])}" fill="none" stroke="{BALL}" stroke-opacity=".6" stroke-dasharray="2 4" stroke-width="2"/>'
        for i, (x, y) in enumerate(up_pts[:n_show]):
            out += f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{(5 if i == n_show - 1 else 3.6) * k_:.1f}" fill="{BALL}" fill-opacity="{1 if i == n_show - 1 else .45}"/>'
    else:
        x = px0 + 16 * s
        up = [(x - 5 * s, gy - (9.8 * tt - 4.9 * tt * tt) * scale) for tt in ts[:3]]
        dn = [(x + 5 * s, gy - (9.8 * tt - 4.9 * tt * tt) * scale) for tt in ts[2:]]
        out += f'<path d="M{x - 5 * s:.1f} {gy - 30 * s:.1f}V{up[-1][1]:.1f}" stroke="{BALL}" stroke-opacity=".55" stroke-dasharray="2 4" stroke-width="2"/>'
        out += f'<path d="M{x + 5 * s:.1f} {dn[0][1]:.1f}V{gy - 30 * s:.1f}" stroke="{BALL}" stroke-opacity=".55" stroke-dasharray="2 4" stroke-width="2"/>'
        for i, tt in enumerate(ts):
            h = (9.8 * tt - 4.9 * tt * tt) * scale
            xx = x - 5 * s if tt <= 1.0 else x + 5 * s
            if i < n_show:
                out += f'<circle cx="{xx:.1f}" cy="{gy - 30 * s - h:.1f}" r="{(5 if i == n_show - 1 else 3.6) * k_:.1f}" fill="{BALL}" fill-opacity="{1 if i == n_show - 1 else .45}"/>'
        out += arrow(x - 14 * s, gy - 90 * s, 0, -1, 30 * s, IVORY, 2, None, 8) + arrow(x + 14 * s, gy - 120 * s, 0, 1, 30 * s, IVORY, 2, None, 8)
    return out, (gy, px0, shift, scale)


def cabin_labels(ref, geo, s, fz, W=350, H=410, short=False):
    cx0, cy0, cw, ch, shift = geo
    out = ""
    mid = W / 2
    if ref == "earth":
        out += chip(mid, H - (40 if short else 62), "Falls straight into the cup" if short else "The drink falls straight into the cup", IVORY, "middle", size=fz)
        out += label(mid, H - (12 if short else 34), "You ride with the cabin." if short else "You ride with the cabin, so it holds still.", fz, "middle", .75)
    else:
        out += arrow(cx0 + 20 * s, cy0 - 14, 1, 0, 60 * s + 24, IVORY, 2.4, None, 9)
        out += label(cx0 + 20 * s + 60 * s + 32, cy0 - 10, f"{CAB_KMH:,.0f} km/h", fz, "start", 1.0)
        out += chip(mid, H - (40 if short else 62), "Cabin and drink move along" if short else "Cabin and drink move along together", IVORY, "middle", size=fz)
        out += label(mid, H - (12 if short else 34), "Sideways distances squeezed." if short else "Sideways distances squeezed to fit.", fz, "middle", .75)
    return out


def ground_labels(ref, geo, s, fz, moving=True, word="east", W=350, H=410, short=False):
    gy, px0, shift, scale = geo
    out = ""
    mid = W / 2
    y1, y2 = H - (40 if short else 62), H - (12 if short else 34)
    if not moving:
        out += chip(mid, y1, "The ground does not move" if short else "In this model the ground does not move", CLAY, "middle", size=fz, dashed=True)
        out += label(mid, y2, "Up and down, nothing sideways.", fz, "middle", .75)
    elif ref == "earth":
        out += chip(mid, y1, "Straight up, straight down" if short else "Straight up, straight down, back in the hand", IVORY, "middle", size=fz)
        out += label(mid, y2, "You ride with the ground." if short else "You ride with the ground, so it holds still.", fz, "middle", .75)
    else:
        out += arrow(px0 + 10, 62 + 40 * s, 1, 0, 60 * s + 24, IVORY, 2.4, None, 9)
        out += label(px0 + 10 + 60 * s + 32, 66 + 40 * s, f"{word} · {fly.speed(fly.planet(), 0) * 3.6:,.0f} km/h", fz, "start", 1.0)
        out += chip(mid, y1, "All move along together" if short else "Ground, person and ball move along together", IVORY, "middle", size=fz)
        out += label(mid, y2, "Sideways distances squeezed." if short else "Sideways distances squeezed to fit.", fz, "middle", .75)
    return out


def moving_scene_svg(ref, show="both", moving=True, phone=False, t=1.0, word="east", flat=False):
    fz = 12
    s = 0.5 if phone else 1.0
    out = ""
    if ref == "space" and moving:
        out += stars(750 if not phone else 375, 640 if not phone else 360, 70 if not phone else 28, 7, .5)
    if phone:
        px, py, pw, ph = 12, 136, 351, 220
        which = show if show in ("cabin", "ground") else "ground"
        if which == "cabin":
            b, geo = cabin_body(ref, s, fz, t, True)
            b += cabin_labels(ref, geo, s, fz, pw, ph, True)
            out += pane_frame(px, py, pw, ph, "Aircraft cabin", "900 km/h", b, fz)
        else:
            b, geo = ground_body(ref, s, fz, t, moving, word, pw)
            b += ground_labels(ref, geo, s, fz, moving, word, pw, ph, True)
            out += pane_frame(px, py, pw, ph, "The ground", "at the equator" if moving else "in this model", b, fz)
        return out
    pw, ph, py = 350, 410, 130
    b, geo = cabin_body(ref, s, fz, t, True)
    b += cabin_labels(ref, geo, s, fz, pw, ph)
    out += pane_frame(16, py, pw, ph, "Aircraft cabin", "900 km/h", b, fz)
    b2, geo2 = ground_body(ref, s, fz, t, moving, word, pw)
    b2 += ground_labels(ref, geo2, s, fz, moving, word, pw, ph)
    out += pane_frame(380, py, pw, ph, "The ground", "at the equator" if moving else "in this model", b2, fz)
    return out


def move_screen(ref="earth", phone=False, show="both", flat=None, t=1.0):
    """flat: None, or dict(spinning=bool) for the flat model's version"""
    g = PHONE if phone else DESK
    moving = True if not flat else flat["spinning"]
    word = "east" if not flat else "the way the disc turns"
    svg = moving_scene_svg(ref if moving else "earth", show, moving, phone, t, word, bool(flat))
    take = "You feel changes in speed, not speed itself."
    body = move_panel_body(ref, show, phone, flat)
    bodies = {"move": body}
    if flat:
        pan = panel(acc("move", bodies, "flat", fm.section("monopole", False)), 359 if phone else 340, phone)
        top = sa.flat_top("earth", flat["spinning"]).replace("Earth frame", "side-on · Moving with the Earth" if not phone else "local view")
        legend = ""
    else:
        pan = panel(acc("move", bodies), 359 if phone else 340, phone)
        top = "Globe model · local view · Moving with the Earth" if not phone else "Globe model · local view"
    hint = "Press Throw to play it · or drag the Time slider" if not phone else ""
    return screen(svg, top, pan, hint, take, "", "", g, bool(flat))


# ------------------------------------------------------------------ the panel
def move_panel_body(ref, show, phone, flat=None):
    still = bool(flat) and not flat["spinning"]
    hint = {"space": "You float above. The ground and the ball both move along; so does the cabin and the drink.",
            "earth": "You ride along. The ball just goes up and down; the drink just falls."}[ref]
    if still:
        b = fs.state_block([("S", "The disc:", "the flat sources describe a disc that does not turn. Source line: Karan to verify and cite.")], "What each source covers") if flat else ""
        b += sa.seg("Reference", [("space", "Space"), ("earth", "Earth")], 1, "When nothing turns, Space and Earth are the same view.", disabled=True)
    else:
        b = ""
        if flat:
            b += fs.state_block([("W", "A turning disc:", "no flat source says the disc turns. Our construction, not the model’s claim.")], "What each source covers")
        b += sa.seg("Reference", [("space", "Space"), ("earth", "Earth")], 0 if ref == "space" else 1, hint)
    if phone:
        opts = [("cabin", "Aircraft cabin"), ("ground", "The ground")]
        b += sa.seg("Show", opts, 0 if show == "cabin" else 1, "Both fit side by side on a wider screen.")
    else:
        b += sa.seg("Show", [("both", "Both"), ("cabin", "Aircraft cabin"), ("ground", "The ground")], {"both": 0, "cabin": 1, "ground": 2}.get(show, 0))
    b += sa.field("", sa.btn("Throw the ball and pour the drink", "primary", sa.ICON["move"]))
    b += slider_t("Time", "2.0 s", 1.0, [(0, "0 s"), (.5, "1 s"), (1.0, "2 s")], "Drag to step through the toss. The dots are where things were at each half second.")
    v = fly.speed(fly.planet(), 0)
    rows = fs.readout("Cabin speed", f"{CAB_KMH:,.0f}", "model-globe" if not flat else "model-flat", f"km/h · {CAB_KMH / 3.6:,.0f} m/s")
    note = ""
    if not flat:
        rows += fs.readout("Ground speed at the equator", f"{v * 3.6:,.0f}", "model-globe", f"km/h · {v:,.0f} m/s")
        rows += fs.readout("The ball’s sideways speed", f"{v * 3.6:,.0f}", "model-globe", "km/h")
        rows += fs.readout("Where the ball lands", "In your hand", "model-globe")
        note = '<p class="hint">The ball’s sideways speed is the ground’s, so it keeps up with you.</p>'
    elif still:
        rows += fs.readout("Ground speed", "0", "model-flat", "km/h")
        rows += fs.readout("Where the ball lands", "In your hand", "model-flat")
    else:
        r = fsn.FLAT_R_KM["ring"]
        w = air.OMEGA
        rows += fs.readout("Ground speed at the equator ring", f"{w * r * 3600:,.0f}", "model-flat", f"km/h · {w * r * 1000:,.0f} m/s")
        rows += fs.readout("The ball’s sideways speed", f"{w * r * 3600:,.0f}", "model-flat", "km/h")
        rows += fs.readout("Where the ball lands", "In your hand", "model-flat")
        note = '<p class="hint">The ball’s sideways speed is the ground’s, so it keeps up with you.</p>'
    b += '<div class="fo-rows">' + rows + "</div>" + note
    # what you feel: linear bars on one scale, so the Earth's turn stays a hairline
    pu = fly.push(fly.planet(), 0)
    feel = '<p class="chips-title">What you feel, in m/s²</p>' + bar_row("Gravity", 1.0, "9.8", "observed") + bar_row("A car pulling away", 3.0 / 9.8, "about 3", "observed")
    if not flat:
        feel += bar_row("The Earth’s turn, at the equator", pu / 9.8, fly.fmt(pu), "model-globe")
    elif not still:
        pv = (fly.OMEGA ** 2) * fsn.FLAT_R_KM["ring"] * 1000
        feel += bar_row("The disc’s turn, at the equator ring", pv / 9.8, fly.fmt(pv), "model-flat")
    else:
        feel += bar_row("The disc’s turn", 0.0, "0", "model-flat", 0)
    feel += '<p class="hint">You feel a push when your speed or direction changes. The Earth’s turn changes your direction so gently that the push is about 1/90th of a car pulling away.</p>' if not flat else \
            '<p class="hint">You feel a push when your speed or direction changes.</p>'
    b += feel
    return b
