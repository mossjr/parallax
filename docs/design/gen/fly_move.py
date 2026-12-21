"""Demo 9, section 2 "Moving with the Earth": two panes (an aircraft cabin and the ground), the Space | Earth reference, the inset and the panel.   Not run on its own.
Follows ARCHITECTURE 6.13.4: the Space picture uses separate horizontal and vertical scales, prints both rulers and a 'squeezed xN' badge; nothing is squeezed silently."""
import math
import random

import air
import fly
from fly_parts import *
import fly_spin as fsn

DRINK = STEEL
BALL = IVORY
CAB_MS = 250.0                 # 900 km/h
CAB_KMH = 900.0
G = 9.80665
EARTH = fly.planet()


def stars(w, h, n, seed):
    rng = random.Random(seed)
    return "".join(f'<circle cx="{rng.uniform(6, w - 6):.0f}" cy="{rng.uniform(40, h - 6):.0f}" r="{rng.choice([.7, .9, 1.2])}" fill="#F6F1E6" fill-opacity="{rng.choice([.25, .4, .6]):.2f}"/>' for _ in range(n))


def pane_frame(x, y, w, h, title, sub, body, badge="", fz=12):
    t = label(14, 25, title, fz + 1, "start", 1.0).replace("<text ", '<text font-weight="600" ')
    return (f'<g transform="translate({x} {y})"><rect width="{w}" height="{h}" rx="16" fill="#0C0F16" fill-opacity=".6" stroke="{IVORY}" stroke-opacity=".16"/>'
            f'{t}{label(14 + 7.9 * len(title), 25, sub, fz, "start", .75)}{badge}{body}</g>')


def badge(w, factor, phone=False, fz=12):
    if phone:
        return chip(w - 12, 22, f"Squeezed ×{factor:.0f}", IVORY, "end", dashed=True, size=fz)
    return chip(14, 52, f"Sideways squeezed ×{factor:.0f}", IVORY, "start", dashed=True, size=fz)


def pane_labels(ref, W, H, fz, moving, lines, rulers_h, short):
    out = ""
    y1, y2 = (H - 52, H - 28) if not short else (H - 40, H - 18)
    out += chip(W / 2, y1, lines[0][1 if short else 0], IVORY if moving else CLAY, "middle", size=fz, dashed=not moving)
    if not short:
        out += label(W / 2, y2, lines[1], fz, "middle", .75)
    return out


# ------------------------------------------------------------------ the aircraft cabin
def cabin_body(ref, s, W, H, t, short=False, fz=12):
    """a drink poured from 0.9 m above the cup in a cabin moving at 900 km/h. t is how far through the 0.43 s fall (0 to 1)."""
    ch_m = 2.4
    cx0, cy0 = 22, (74 if not short else 44)
    ch = (H - cy0 - 90) if not short else (H - cy0 - 62)         # the cabin's drawn height, px
    vs = ch / ch_m                                              # px per m, vertical
    cw = min(224 * (1 if not short else .9), W - 120)
    fall_m = 0.9
    T = math.sqrt(2 * fall_m / G)
    shift_px = 70 if ref == "space" else 0.0
    hs = (shift_px / (CAB_MS * T)) if shift_px else 0.0         # px per m, horizontal
    squeeze = vs / hs if hs else 1.0
    out = ""

    def cab(dx, ghost):
        da = ' stroke-dasharray="3 5"' if ghost else ""
        o = f'<rect x="{cx0 + dx:.1f}" y="{cy0:.1f}" width="{cw:.1f}" height="{ch:.1f}" rx="20" fill="{"none" if ghost else "#131A27"}" fill-opacity=".7" stroke="{IVORY}" stroke-opacity="{.32 if ghost else .85}" stroke-width="1.6"{da}/>'
        if not ghost:
            for i in range(3):
                o += f'<rect x="{cx0 + dx + 24 + i * (cw - 90) / 2:.1f}" y="{cy0 + 16:.1f}" width="34" height="20" rx="9" fill="#07090D" stroke="{IVORY}" stroke-opacity=".3"/>'
        return o
    for i in ([0, 2] if shift_px else []):
        out += cab(shift_px * i / 5, True)
    out += cab(shift_px, False)
    # the cup stands on a tray 1.0 m below the jug's spout
    jug_x = cx0 + cw / 2
    jug_y = cy0 + 0.30 * vs                                     # the spout, 0.3 m below the ceiling
    cup_y = jug_y + fall_m * vs                                 # the cup's rim
    tx = jug_x + shift_px
    out += f'<rect x="{tx - 50:.1f}" y="{cup_y + 14:.1f}" width="100" height="6" rx="2" fill="{IVORY}" fill-opacity=".7"/>'
    out += f'<path d="M{tx - 11:.1f} {cup_y:.1f}L{tx - 8:.1f} {cup_y + 14:.1f}H{tx + 8:.1f}L{tx + 11:.1f} {cup_y:.1f}" fill="none" stroke="{IVORY}" stroke-width="1.8" stroke-linejoin="round"/>'
    n_pts = 6
    pts = []
    for i in range(n_pts):
        tt = T * i / (n_pts - 1)
        pts.append((jug_x + shift_px * i / (n_pts - 1), jug_y + 0.5 * G * tt * tt * vs))
    n_show = max(1, int(round(t * (n_pts - 1))) + 1)
    if n_show > 1:
        out += f'<path d="M{"L".join(f"{x:.1f},{y:.1f}" for x, y in pts[:n_show])}" fill="none" stroke="{DRINK}" stroke-opacity=".6" stroke-dasharray="2 4" stroke-width="2"/>'
    for i, (x, y) in enumerate(pts[:n_show]):
        out += f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{4.6 if i == n_show - 1 else 3.4}" fill="{DRINK}" fill-opacity="{1 if i == n_show - 1 else .45}"/>'
    out += f'<path d="M{jug_x - 10:.1f} {jug_y - 24:.1f}h20v22l-4 4h-12l-4-4z" fill="none" stroke="{IVORY}" stroke-opacity=".8" stroke-width="1.6" stroke-linejoin="round"/>'
    # rulers: the vertical one always, the horizontal one when the picture is squeezed
    out += ruler(W - 26, cy0 + ch, vs * 1.0, "1 m", True, fz)
    if shift_px:
        out += ruler(14, H - (10 if not short else 7), 100 * hs, "100 m", False, fz)
    if ref == "space":
        ay_ = cy0 - (10 if not short else 3)
        out += arrow(200 if not short else 22, ay_, 1, 0, 46, IVORY, 2.4, None, 9) + label(254 if not short else 76, ay_ + 4, f"{CAB_KMH:,.0f} km/h", fz, "start", 1.0)
    return out, squeeze, T


# ------------------------------------------------------------------ the ground
def ground_body(ref, s, W, H, t, u, lat_speed, moving, short=False, fz=12, word="east"):
    """a ball thrown straight up at u m/s from a person on the ground that moves east at lat_speed m/s (in the non-turning frame)"""
    Tf = 2 * u / G
    apex = u * u / (2 * G)
    top0 = 74 if not short else 44
    gy = H - (84 if not short else 64)
    vs = (gy - top0 - 4) / (apex + 1.8)                         # px per m, vertical: a 1.8 m person, the ball and the whole toss fit
    k_ = max(.3, min(1.5, 1.8 * vs / 37.0))
    px0 = 40
    out = f'<rect x="0" y="{gy:.1f}" width="{W}" height="10" fill="#16233B" stroke="{IVORY}" stroke-opacity=".3"/>'
    space = (ref == "space" and moving)
    span = (W - 120) if space else 0.0
    hs = (span / (lat_speed * Tf)) if (space and lat_speed * Tf > 0) else 0.0
    squeeze = vs / hs if hs else 1.0
    n_pts = 5
    ts = [Tf * i / (n_pts - 1) for i in range(n_pts)]
    n_show = max(1, int(round(t * (n_pts - 1))) + 1)
    if space:
        for i in range(0, int(W), 22):          # ground ticks stream by: fixed marks in space, the ground moves under them
            out += f'<path d="M{i} {gy:.1f}l-6 10" stroke="{IVORY}" stroke-opacity=".12"/>'
    x_of = lambda tt: px0 + (hs * lat_speed * tt if space else 0.0)
    h_of = lambda tt: (u * tt - 0.5 * G * tt * tt)
    if space:
        for i in range(n_pts - 1):
            out += person(x_of(ts[i]), gy, 0, -1, k_, ghost=True, ball=False)
    out += person(x_of(ts[n_show - 1]), gy, 0, -1, k_, ball=False)
    top_of_person = 1.8 * vs
    if space:
        pts = [(x_of(tt) + 4, gy - top_of_person - h_of(tt) * vs) for tt in ts]
        out += f'<path d="M{"L".join(f"{x:.1f},{y:.1f}" for x, y in pts[:n_show])}" fill="none" stroke="{BALL}" stroke-opacity=".6" stroke-dasharray="2 4" stroke-width="2"/>'
        for i, (x, y) in enumerate(pts[:n_show]):
            out += f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{5 if i == n_show - 1 else 3.6}" fill="{BALL}" fill-opacity="{1 if i == n_show - 1 else .45}"/>'
    else:
        x = px0 + 6
        yb = gy - top_of_person
        out += f'<path d="M{x - 5:.1f} {yb:.1f}V{yb - apex * vs:.1f}M{x + 5:.1f} {yb - apex * vs:.1f}V{yb:.1f}" stroke="{BALL}" stroke-opacity=".55" stroke-dasharray="2 4" stroke-width="2"/>'
        for i, tt in enumerate(ts):
            if i < n_show:
                xx = x - 5 if tt <= Tf / 2 + 1e-9 else x + 5
                out += f'<circle cx="{xx:.1f}" cy="{yb - h_of(tt) * vs:.1f}" r="{5 if i == n_show - 1 else 3.6}" fill="{BALL}" fill-opacity="{1 if i == n_show - 1 else .45}"/>'
        out += arrow(x - 18, yb - apex * vs * .4, 0, -1, 24, IVORY, 2, None, 8) + arrow(x + 18, yb - apex * vs * .6, 0, 1, 24, IVORY, 2, None, 8)
    out += ruler(W - 26, gy, vs * (1.0 if apex < 20 else 10.0), "1 m" if apex < 20 else "10 m", True, fz)
    if space:
        out += ruler(14, H - (10 if not short else 7), 100 * hs, "100 m", False, fz)
        out += arrow(px0 + 40, top0 + 8, 1, 0, 50, IVORY, 2.4, None, 9) + label(px0 + 98, top0 + 12, f"{word} · {lat_speed * 3.6:,.0f} km/h", fz, "start", 1.0)
    return out, squeeze, Tf, apex


def labels(ref, kind, W, H, fz, moving, short):
    out = ""
    y1, y2 = (H - 56, H - 34) if not short else (H - 40, H - 20)
    if kind == "cabin":
        a, b = (("Cabin and drink move along together", "The drink keeps its 900 km/h, so it lands in the cup.") if ref == "space" else ("The drink falls straight into the cup", "You ride with the cabin, so it holds still."))
        if short:
            a = "Cabin and drink move along" if ref == "space" else "Falls straight into the cup"
    else:
        if not moving:
            a, b = "In this model the ground does not move", "Up and down, nothing sideways."
            if short:
                a = "The ground does not move"
        elif ref == "space":
            a, b = "Ground, person and ball move along together", "The ball keeps the ground’s sideways speed."
            if short:
                a = "All move along together"
        else:
            a, b = "Straight up, straight down, back in the hand", "You ride with the ground, so it holds still."
            if short:
                a = "Straight up and straight down"
    out += chip(W / 2, y1, a, IVORY if moving or kind == "cabin" else CLAY, "middle", size=fz, dashed=(kind == "ground" and not moving))
    if not short:
        out += label(W / 2, y2, b, fz, "middle", .75)
    return out


def moving_scene_svg(ref, show, moving, phone, t, u, lat, ground_speed, word, flat):
    fz = 12
    out = ""
    space = ref == "space" and moving
    if space:
        out += stars(750 if not phone else 375, 640 if not phone else 360, 70 if not phone else 28, 7)
    if phone:
        px, py, pw, ph = 12, 150, 351, 186
        if show == "cabin":
            b, sq, T = cabin_body(ref, 1, pw, ph, t, True)
            b += labels(ref, "cabin", pw, ph, fz, True, True)
            return out + pane_frame(px, py, pw, ph, "Aircraft cabin", f"{CAB_KMH:,.0f} km/h", b, badge(pw, sq, True) if ref == "space" else "")
        b, sq, Tf, apex = ground_body(ref, 1, pw, ph, t, u, ground_speed, moving, True, 12, "east" if not flat else "disc")
        b += labels(ref, "ground", pw, ph, fz, moving, True)
        sub = f"{ground_speed * 3.6:,.0f} km/h" if moving else "in this model"
        return out + pane_frame(px, py, pw, ph, "The ground", sub, b, badge(pw, sq, True) if space else "")
    pw, ph, py = 350, 340, 214
    b, sq, T = cabin_body(ref, 1, pw, ph, t)
    b += labels(ref, "cabin", pw, ph, fz, True, False)
    out += pane_frame(16, py, pw, ph, "Aircraft cabin", f"{CAB_KMH:,.0f} km/h", b, badge(pw, sq) if ref == "space" else "")
    b2, sq2, Tf, apex = ground_body(ref, 1, pw, ph, t, u, ground_speed, moving, False, 12, "east" if not flat else "the way it turns")
    b2 += labels(ref, "ground", pw, ph, fz, moving, False)
    sub = (f"{ground_speed * 3.6:,.0f} km/h " + ("at the equator" if (not flat and lat == 0) else "")) if moving else "in this model"
    out += pane_frame(380, py, pw, ph, "The ground", sub.strip(), b2, badge(pw, sq2) if space else "")
    return out


def inset_for_move(ref, flat, phone):
    """on a phone the inset is a bare 18 px globe or disc beside the takeaway (the panel's Reference hint says what it shows)"""
    if flat:
        return inset_disc(650 if not phone else 340, 82 if not phone else 128, 26 if not phone else 18, bool(flat.get("spinning")), None, "Seen from above" if not phone else "", 12)
    return inset_globe(650 if not phone else 340, 82 if not phone else 128, 26 if not phone else 18, sel=0, note=("Turns once per 12 s" if ref == "space" else "Held still") if not phone else "", size=12)


def move_screen(ref="earth", phone=False, show="both", flat=None, t=1.0, u=10.0, lat=0.0, place="ring"):
    """flat: None, or dict(spinning=bool) for the flat model's version"""
    g = PHONE if phone else DESK
    moving = True if not flat else flat["spinning"]
    if flat:
        r = fsn.FLAT_R_KM[place]
        v = air.OMEGA * r * 1000.0
    else:
        v = fly.speed(EARTH, lat)
    if moving and v == 0:
        moving = False if flat else True
    word = "east" if not flat else "the way the disc turns"
    if phone and show not in ("cabin", "ground"):
        show = "ground"
    svg = moving_scene_svg(ref if moving else "earth", show, moving, phone, t, u, lat, v, word, bool(flat))
    svg += inset_for_move(ref, flat, phone)
    take = "We feel changes in speed, not speed itself."
    body = move_panel_body(ref, show, phone, flat, u, lat, place)
    if flat:
        pan = panel(acc("move", {"move": body}, "flat", fm.section("monopole", False)), 359 if phone else 340, phone)
        top = ds.pill("Flat model") + ('<a class="fm-stage-chip" href="#methods"><span class="fm-chip is-whatif">What if: disc spins</span></a>' if flat["spinning"] and not phone else "") if phone else \
            sa.flat_top("earth", flat["spinning"]).replace("Earth frame", "local view").replace("Monopole disc · ", "")
        if phone:
            top = ds.pill("Flat model")
    else:
        pan = panel(acc("move", {"move": body}), 359 if phone else 340, phone)
        top = "Globe model · local view" if not phone else "Globe model"
    hint = "Press Throw to play it · or drag the Time slider" if not phone else ""
    pause = f'<button class="fo-pause{" is-ph" if phone else ""}" type="button" aria-label="Pause">{sa.ICON["pause"]}</button>'
    return screen(svg, top, pan, hint, take, "", pause, g, bool(flat), "move")


# ------------------------------------------------------------------ the panel
def move_panel_body(ref, show, phone, flat=None, u=10.0, lat=0.0, place="ring"):
    still = bool(flat) and not flat["spinning"]
    hint = {"space": "You float above. The ground and the ball both move along; so does the cabin and the drink.",
            "earth": "You ride along. The ball just goes up and down; the drink just falls."}[ref]
    b = ""
    if flat:
        if still:
            b += fs.state_block([("S", "The disc:", "the flat sources describe a disc that does not turn. Source line: Karan to verify and cite.")], "What each source covers")
        else:
            b += fs.state_block([("W", "A turning disc:", "no flat source says the disc turns. Our construction, not the model’s claim.")], "What each source covers")
    if still:
        b += sa.seg("Reference", [("space", "Space"), ("earth", "Earth")], 1, "The disc is not turning: Space and Earth are the same view.", disabled=True)
    else:
        b += sa.seg("Reference", [("space", "Space"), ("earth", "Earth")], 0 if ref == "space" else 1, hint)
    if phone:
        b += sa.seg("Show", [("cabin", "Aircraft cabin"), ("ground", "The ground")], 0 if show == "cabin" else 1, "Both fit side by side on a wider screen.")
    else:
        b += sa.seg("Show", [("both", "Both"), ("cabin", "Aircraft cabin"), ("ground", "The ground")], {"both": 0, "cabin": 1, "ground": 2}.get(show, 0))
    b += slider_t("Throw speed (the ball)", f"{u:g} m/s", (u - 3) / 27.0, [(0, "3"), ((10 - 3) / 27.0, "10"), (1.0, "30 m/s")], "How fast it leaves your hand, straight up.")
    if not flat:
        b += slider_t("Latitude", f"{lat:g}°", lat / 90.0, [(0, "Equator"), (33.87 / 90, "Sydney"), (1.0, "Pole")], "Where you throw it. The ground’s speed is ω R cos φ.")
    elif not still:
        b += sa.seg("Look at", [("ctr", "Centre"), ("d45", "45° ring"), ("ring", "Equator ring"), ("rim", "Rim")], [k for k, _ in fsn.FLAT_PLACES].index(place), "How far from the centre follows the shared Disc scale.")
    b += sa.field("", sa.btn("Throw the ball and pour the drink", "primary", sa.ICON["move"]))
    b += slider_t("Time", "2.0 s", 1.0, [(0, "0 s"), (.5, "1 s"), (1.0, "2 s")], "Drag to step through it. The dots are where things were at each quarter of the way.")
    if flat:
        r = fsn.FLAT_R_KM[place]
        v = air.OMEGA * r * 1000.0 if not still else 0.0
    else:
        v = fly.speed(EARTH, lat)
    tone = "model-flat" if flat else "model-globe"
    Tf = 2 * u / G
    rows = fs.readout("Cabin speed", f"{CAB_KMH:,.0f}", tone, f"km/h · {CAB_MS:,.0f} m/s")
    rows += fs.readout("Ground speed here", f"{v * 3.6:,.0f}", tone, f"km/h · {v:,.0f} m/s")
    rows += fs.readout("The ball’s sideways speed", f"{v * 3.6:,.0f}", tone, "km/h, the ground’s")
    rows += fs.readout("The ball is in the air", f"{fly.ball_flight_s(EARTH, lat, u):.2f}" if not flat else f"{Tf:.2f}", tone, "s")
    if not flat:
        rows += fs.readout("It lands", f"{fly.ball_west_mm(EARTH, lat, u):.3f} mm west", tone, "of your hand")
        rows += fs.readout("Its path bends from straight by", f"{100 * fly.bend_m(EARTH, lat, u):.1f}", tone, "cm (in the non-turning frame)")
    else:
        rows += fs.readout("It lands", "In your hand", tone)
    b += '<div class="fo-rows">' + rows + "</div>"
    if not flat:
        b += '<p class="hint">Real, and about 1/100 of a hand’s width: it is the same turn that bends storms. The ball’s sideways speed is the ground’s, so it keeps up with you.</p>'
    # what you feel: linear bars on one scale (0 to 10 m/s²), so the Earth's turn stays a hairline
    feel = '<p class="chips-title">What you feel, in m/s²</p>'
    for nm, val in fly.ACCEL:
        if nm.startswith("The Earth’s turn"):
            if flat:
                pv = (air.OMEGA ** 2) * fsn.FLAT_R_KM["ring"] * 1000 if not still else 0.0
                feel += bar_row("The disc’s turn, at the equator ring" if not still else "The disc’s turn", pv / 10.0, fly.fmt(pv) if pv else "0", "model-flat", 0 if still else 2)
            else:
                pu = fly.push(EARTH, lat)
                feel += bar_row("The Earth’s turn here", pu / 10.0, fly.fmt(pu) if pu else "0", "model-globe")
        else:
            feel += bar_row(nm, val / 10.0, f"{val:g}", "observed")
    feel += '<p class="hint">You feel a push when your speed or direction changes. The Earth’s turn changes your direction so gently that the effect is small next to a car pulling away.</p>' if not flat else \
            '<p class="hint">You feel a push when your speed or direction changes.</p>'
    return b + feel
