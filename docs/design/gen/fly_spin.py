"""Demo 9, section 1 "Spin": the cutaway (globe and flat) and its panel.   Not run on its own."""
import math

import air
import fly
from fly_parts import *

PLACES = [("eq", 0.0, "Equator"), ("mid", 45.0, "45° N"), ("pole", 90.0, "North Pole")]
IDX = {"eq": 0, "mid": 1, "pole": 2}
LAT = {"eq": 0.0, "mid": 45.0, "pole": 90.0}
FLAT_PLACES = [("ctr", "Centre"), ("ring", "Equator ring"), ("rim", "Rim")]
K = air.K_DEFAULT                     # the shared Disc scale default (the Equator, D58)
FLAT_R_KM = {"ctr": 0.0, "ring": air.disc_r_km(0.0, K), "rim": air.rim_km(K)}
CARD_W = 176


def geo_(phone):
    if phone:
        return dict(g=PHONE, cx=104, cy=262, r0=68, Lmax=54, off=8, k=.72, size=12)
    return dict(g=DESK, cx=250, cy=345, r0=150, Lmax=100, off=16, k=1.25, size=12)


def key_value(ppx, maxpx):
    for v in (50, 20, 10, 5, 2, 1, .5, .2, .1, .05, .02, .01):
        if v * ppx <= maxpx:
            return v
    return .01


def key_html(ppx, mag, phone=False, dot=False):
    v = key_value(ppx, 46 if phone else 60)
    wd = v * ppx + 6
    bar = f'<svg width="{wd:.0f}" height="12" viewBox="0 0 {wd:.0f} 12" aria-hidden="true"><path d="M3 6H{3 + v * ppx:.1f}M3 2V10M{3 + v * ppx:.1f} 2V10" stroke="{IVORY}" stroke-width="2" stroke-linecap="round"/></svg>'
    if phone:
        return bar + f'<span>= {v:g} m/s²</span>' + ('<span class="fo-key-mag">Push ×50</span>' if mag else "")
    t = f'<span>= {v:g} m/s². Both arrows share this scale.</span>'
    if mag:
        t += '<span class="fo-key-mag">The spin push is drawn 50 times longer.</span>'
    elif dot:
        t += '<span class="fo-key-2">The dot is the spin push: under a pixel long.</span>'
    else:
        t += '<span class="fo-key-2">People are drawn far larger than the Earth.</span>'
    return bar + f'<span class="fo-key-t">{t}</span>'


def round_one_in(x):
    return f"{x:.0f}" if x < 100 else f"{int(round(x, -1))}"


def take_text(pl, sel):
    lat = LAT[sel]
    where = {"eq": "At the equator", "mid": "At 45° N", "pole": "At the North Pole"}[sel]
    if pl["spin"] == 0:
        return "With no spin there is no push at all."
    if sel == "pole":
        return "On the axis the spin pushes you nowhere: nothing is cancelled."
    ll = fly.lift_lat(pl)
    if ll is not None and abs(pl["spin"] / fly.critical_spin(pl) - 1) < 0.01:
        return "At this speed the spin cancels all of your weight at the equator."
    if ll is not None:
        return f"Loose things at the equator now lift off, up to {ll:.0f}° N and S."
    f = fly.lighter_pct(pl, lat) / 100
    if f >= 0.1:
        return f"{where}, the spin cancels about {f * 100:.0f}% of your weight."
    return f"{where}, the spin cancels about 1/{round_one_in(1 / f)}th of your weight."


# ------------------------------------------------------------------ the globe cutaway
def spin_svg(pl, sel, mag, G):
    cx, cy, off, k, fz = G["cx"], G["cy"], G["off"], G["k"], G["size"]
    phone = G["g"]["phone"]
    r = G["r0"] * math.sqrt(pl["size"])
    g, peq = pl["g"], fly.push(pl, 0)
    ppx = G["Lmax"] / max(g, peq)
    ll = fly.lift_lat(pl)
    gid = uid("pg")
    air_px = 100 / (fly.R_EQ * pl["size"] / 1000) * r        # the air is 100 km thick, to scale
    s = (f'<defs><radialGradient id="{gid}" cx="{cx - .3 * r:.0f}" cy="{cy - .35 * r:.0f}" r="{1.6 * r:.0f}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#22385D"/><stop offset="1" stop-color="#0A1526"/></radialGradient></defs>'
         f'<circle cx="{cx}" cy="{cy}" r="{r:.1f}" fill="url(#{gid})"/>'
         f'<circle cx="{cx}" cy="{cy}" r="{r + air_px / 2:.2f}" fill="none" stroke="{STEEL}" stroke-opacity=".4" stroke-width="{air_px:.2f}"/>'
         f'<circle cx="{cx}" cy="{cy}" r="{r:.1f}" fill="none" stroke="{STEEL}" stroke-opacity=".6" stroke-width="1.4"/>'
         f'<path d="M{cx - r - 8:.1f} {cy}H{cx + r + 8:.1f}" stroke="{IVORY}" stroke-opacity=".16" stroke-dasharray="3 5"/>'
         f'<path d="M{cx} {cy - r - 52 * k:.1f}V{cy + r + 40 * k:.1f}" stroke="{IVORY}" stroke-opacity=".6" stroke-dasharray="6 4" stroke-width="1.4"/>')
    if ll:
        pts = [(cx + (r + 10) * math.cos(math.radians(t)), cy - (r + 10) * math.sin(math.radians(t))) for t in [(-ll + i * 2 * ll / 24) for i in range(25)]]
        s += f'<path d="M{"L".join(f"{x:.1f},{y:.1f}" for x, y in pts)}" fill="none" stroke="{STEEL}" stroke-width="{5 * k + 1}" stroke-linecap="round" stroke-opacity=".55"/>'
    items, cards = "", ""
    col_x = 548
    tops = {"pole": 112, "mid": 205, "eq": 322}
    for key, lat, nm in PLACES:
        a = math.radians(lat)
        nx, ny = math.cos(a), -math.sin(a)
        x, y = cx + r * nx, cy + r * ny
        px_, py_ = -ny, nx
        ox, oy = x + px_ * off, y + py_ * off
        on = key == sel
        lifted = ll is not None and lat <= ll + 1e-9
        Lg = g * ppx
        pushv = fly.push(pl, lat)
        Lp = pushv * ppx * (50 if mag else 1)
        if lifted:
            items += person(x, y, nx, ny, k, 0, ghost=True) + person(x, y, nx, ny, k, 20 * k)
            items += arrow(x + nx * 58 * k, y + ny * 58 * k, nx, ny, 30 * k, STEEL, 2, "4 4", 9)
        else:
            items += person(x, y, nx, ny, k)
        items += hit(x + nx * 18 * k, y + ny * 18 * k, 24 if phone else 28, on, nm)
        items += arrow(ox, oy, -nx, -ny, Lg, IVORY, max(3.0, 3 * k + .4), None, 11 * k)
        items += arrow(ox, oy, 1, 0, Lp, STEEL, max(3.0, 3 * k + .4), "6 4" if mag else None, 11 * k, hollow=mag)
        up = None
        if key == "mid" and on and Lp > 0:
            up = fly.push_up(pl, lat)
            items += arrow(x - px_ * off, y - py_ * off, nx, ny, up * ppx * (50 if mag else 1), STEEL, 2, "2 4", 9 * k)
        pt_ = fly.fmt(pushv) if lat < 90 else "0"
        if phone:
            if on:
                rows = [(IVORY, False, False, f"Gravity {g:.2f}"), (STEEL, mag, mag, f"Push {pt_}")]
                c, hh = card(240, 186, 124, nm, rows, True, fz)
                cards += c + leader(x + nx * 40 * k, y + ny * 40 * k, 240, 186 + hh / 2)
            if not on:
                items += label(x + nx * 40 * k + (6 if key != "pole" else 10), y + ny * 40 * k + (4 if key == "pole" else 0), nm if key != "pole" else "Pole", fz, "start", .95)
        else:
            rows = [(IVORY, False, False, f"Gravity {g:.2f} m/s²"), (STEEL, mag and Lp > 0, mag and Lp > 0, f"Spin push {pt_} m/s²" + (" (×50)" if mag and Lp > 0 else ""))]
            if up is not None:
                rows.append((STEEL, True, False, f"Lifts you {fly.fmt(up)} m/s²"))
            c, hh = card(col_x, tops[key], CARD_W, nm, rows, on, fz)
            cards += c + leader(x + nx * 44 * k, y + ny * 44 * k, col_x, tops[key] + hh / 2)
    s += items + cards
    ty = min(cy + r + 40 * k, 590 if not phone else cy + r + 16)
    if not phone:
        s += chip(cx, ty, ("Spin axis · one turn every " + fly.day_text(fly.day_s(pl))) if pl["spin"] else "Spin axis · not turning", IVORY, "middle", size=fz)
        if ll:
            lc = (f'<rect x="{col_x}" y="410" width="{CARD_W}" height="62" rx="12" fill="#07090D" fill-opacity=".86" stroke="{STEEL}" stroke-dasharray="4 3" stroke-opacity=".8"/>'
                  + label(col_x + 12, 431, "Lift-off band", 13, "start", 1.0).replace("<text ", '<text font-weight="600" ')
                  + label(col_x + 12, 450, f"Loose things leave the ground", fz, "start", .95) + label(col_x + 12, 466, f"from {ll:.0f}° S to {ll:.0f}° N", fz, "start", .95))
            s += lc
        ax, ay = cx + r * math.cos(math.radians(-32)), cy - r * math.sin(math.radians(-32))
        s += f'<path d="M{ax:.1f} {ay:.1f}L{ax + 22:.1f} {ay + 18:.1f}" stroke="{IVORY}" stroke-opacity=".5"/>' + label(ax + 26, ay + 28, "Air: 100 km thick, to scale", 12, "start", .8)
        s += inset_globe(66, 470, 38, sel=int(LAT[sel]), note="Seen from outside", size=12)
    else:
        s += label(cx, ty + 4, ("Turns once every " + fly.day_text(fly.day_s(pl))) if pl["spin"] else "Not turning", 12, "middle", .85)
        s += inset_globe(330, 122, 26, sel=int(LAT[sel]), note="Same spin", size=12)
    return s, ppx


def spin_screen(spin=1.0, mass=1.0, size=1.0, sel="eq", mag=False, phone=False, byday=False):
    pl = fly.planet(spin, mass, size)
    G = geo_(phone)
    svg, ppx = spin_svg(pl, sel, mag, G)
    pan = panel(acc("spin", {"spin": spin_panel_body(pl, sel, mag, byday)}), 359 if phone else 340, phone)
    hint = "Tap a person to look at that place · Sliders are in the panel"
    return screen(svg, "Globe model · side-on slice · Spin", pan, hint, take_text(pl, sel), key_html(ppx, mag, phone, dot=(fly.push(pl, 0) * ppx < 3 and not mag)), "", G["g"])


# ------------------------------------------------------------------ the panel body
def spin_panel_body(pl, sel, mag, byday=False):
    lat = LAT[sel]
    n, m, sz = pl["spin"], pl["mass"], pl["size"]
    t_sp = fly.t_of_spin(n)
    crit_t = min(fly.t_of_spin(fly.critical_spin(pl)), .97)
    b = sa.seg("Look at", [("eq", "Equator"), ("mid", "45° N"), ("pole", "North Pole")], IDX[sel], "Or tap a person on the picture.")
    b += sa.seg("Set the spin by", [("speed", "Speed"), ("day", "Length of the day")], 1 if byday else 0)
    if byday:
        b += slider_t("Length of the day", fly.day_text(fly.day_s(pl)), t_sp, [(0.0, "No spin"), (fly.t_of_spin(1.0), "Today"), (crit_t, "Lift-off")],
                      f"Shorter days spin faster. Lift-off is a day of {fly.day_text(fly.critical_day_s(pl))} on this planet.")
    else:
        out = "Stopped" if n == 0 else (f"{n:.1f}× today" if n != int(n) else f"{n:g}× today")
        b += slider_t("Spin speed", out, t_sp, [(0.0, "Stopped"), (fly.t_of_spin(1.0), "Today"), (crit_t, "Lift-off")], f"Today is 1×. Lift-off is {fly.critical_spin(pl):.1f}× on this planet.")
    b += slider_t("Gravity strength", f"{m:g}×", (math.log(m, 4) + 1) / 2, [(0, "¼×"), (.5, "Earth"), (1, "4×")], "The planet’s mass.")
    b += slider_t("Planet size", f"{sz:g}×", (math.log(sz, 2) + 1) / 2, [(0, "½×"), (.5, "Earth"), (1, "2×")])
    b += sa.field("", f'<div class="chips">{sa.toggle("Magnify the spin push (×50)", mag)}</div>',
                  "Draws only the spin push 50 times longer, so you can see it. The label says so when it is on.")
    b += sa.field("", sa.btn("Back to Earth’s numbers", "quiet", disabled=(n == 1.0 and m == 1.0 and sz == 1.0)))
    v = fly.speed(pl, lat)
    f_ = fly.lighter_pct(pl, lat) / 100
    rows = fs.readout("Length of the day", fly.day_text(fly.day_s(pl)), "model-globe")
    rows += fs.readout("Speed of the ground here", f"{v:,.0f}", "model-globe", f"m/s · {v * 3.6:,.0f} km/h")
    rows += fs.readout("Gravity here", f"{pl['g']:.2f}", "model-globe", "m/s²")
    rows += fs.readout("Spin push here", fly.fmt(fly.push(pl, lat)) if lat < 90 else "0", "model-globe", f"m/s² · {fly.push(pl, lat) / pl['g'] * 100:.2f}% of gravity")
    rows += fs.readout("Lighter by", f"{fly.lighter_pct(pl, lat):.2f}%" if lat < 90 else "0%", "model-globe", f"{fly.lighter_kg(pl, lat):.2f} kg of 100 kg" if lat < 90 else "no push on the axis")
    rows += fs.readout("Spin cancels", ("1/" + round_one_in(1 / f_) + "th of your weight") if f_ > 0 else "none of your weight", "model-globe")
    rows += fs.readout("Lift-off day length", fly.day_text(fly.critical_day_s(pl)), "model-globe", f"{fly.critical_spin(pl):.1f}× today")
    ll = fly.lift_lat(pl)
    rows += fs.readout("Loose things lift off", f"{ll:.0f}° S to {ll:.0f}° N" if ll else "Nowhere", "model-globe")
    return b + '<div class="fo-rows">' + rows + "</div>" + ("" if ll else '<p class="hint">Nowhere: the spin push is smaller than gravity at every place.</p>')


# ------------------------------------------------------------------ the flat cutaway
def flat_svg(spinning, why, sel, mag, G, spin=1.0):
    cx, k, fz = G["cx"], G["k"], G["size"]
    cy = G["cy"]
    phone = G["g"]["phone"]
    half = 225 if not phone else 100                  # half the drawn disc, px, for the rim at the Equator default scale (12,742 km)
    top, th = cy, 26 * k + 6
    gid = uid("fd")
    n = spin if spinning else 0.0
    w = n * air.OMEGA
    g = 9.8
    rim_push = w * w * FLAT_R_KM["rim"] * 1000
    ppx = G["Lmax"] / max(g, rim_push)
    s = (f'<defs><linearGradient id="{gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A3F63"/><stop offset="1" stop-color="#0E1A2E"/></linearGradient></defs>'
         f'<rect x="{cx - half}" y="{top}" width="{2 * half}" height="{th}" rx="6" fill="url(#{gid})" stroke="{CLAY}" stroke-opacity=".65" stroke-width="1.4"/>')
    if spinning:
        s += f'<path d="M{cx} {top - (96 if not phone else 40):.1f}V{top + th + 60 * k:.1f}" stroke="{IVORY}" stroke-opacity=".6" stroke-dasharray="6 4" stroke-width="1.4"/>'
    s += label(cx - half + 6, top - 10, "Edge of the drawn disc", fz, "start", .7) if not phone else ""
    items, cards = "", ""
    xs = {"ctr": cx, "ring": cx + half * FLAT_R_KM["ring"] / FLAT_R_KM["rim"], "rim": cx + half}
    col_x = 548
    tops = {"ctr": 112, "ring": 205, "rim": 298}
    for key, nm in FLAT_PLACES:
        x, y = xs[key], top
        on = key == sel
        r_km = FLAT_R_KM[key]
        pv = w * w * r_km * 1000
        Lp = pv * ppx * (50 if mag else 1)
        Lg = g * ppx
        items += person(x, y, 0, -1, k) + hit(x, y - 18 * k, 24 if phone else 28, on, nm)
        items += arrow(x - 8 * k, y + th + 2, 0, 1, Lg, IVORY, max(3.0, 3 * k + .4), None, 11 * k)
        if spinning:
            items += arrow(x + 12 * k, y - 8 * k, 1, 0, Lp, CLAY, max(3.0, 3 * k + .4), "6 4" if mag else None, 11 * k, hollow=mag)
        if phone:
            if on:
                rows = [(IVORY, False, False, f"Falls {g:.1f}")] + ([(CLAY, mag, mag, f"Push {fly.fmt(pv) if pv else 0}")] if spinning else [])
                c, hh = card(240, 196, 124, nm, rows, True, fz)
                cards += c + leader(x + 6, y - 46 * k, 240, 196 + hh / 2)
            items += label(x, y - 50 * k, ("Ring" if key == "ring" else nm if key != "ctr" else "Centre"), fz, "middle", .95)
        else:
            rows = [(IVORY, False, False, f"Things fall {g:.1f} m/s²")]
            if spinning:
                rows.append((CLAY, mag and Lp > 0, mag and Lp > 0, (f"Spin push {fly.fmt(pv)} m/s²" + (" (×50)" if mag and Lp > 0 else "")) if r_km else "Spin push 0"))
            else:
                rows.append((None, False, False, "No spin, so no spin push"))
            c, hh = card(col_x, tops[key], CARD_W, nm, rows, on, fz)
            cards += c + leader(x + 6, y - 50 * k, col_x, tops[key] + hh / 2)
    s += items + cards
    if why == "stated":
        if phone:
            s += arrow(cx - half * .6, top + th + 28, 0, -1, 22, CLAY, max(3.0, 3 * k + .4), "6 4", 10, hollow=True)
            s += label(cx - half * .6, top + th + 46, "Disc accelerates up", 12, "middle", .95, CLAY)
        else:
            ax = cx - half + 44
            s += arrow(ax, top + th + 104, 0, -1, 84, CLAY, max(3.0, 3 * k + .4), "6 4", 11 * k, hollow=True)
            s += (f'<rect x="{cx - half + 12}" y="{top + th + 116}" width="218" height="46" rx="12" fill="#07090D" fill-opacity=".86" stroke="{CLAY}" stroke-dasharray="4 3" stroke-opacity=".8"/>'
                  + label(cx - half + 24, top + th + 135, "Stated", fz + 1, "start", 1.0).replace("<text ", '<text font-weight="600" ')
                  + label(cx - half + 24, top + th + 152, "the disc accelerates up, 9.8 m/s²", fz, "start", .95))
    if spinning:
        d = fly.day_text(fly.day_s(fly.planet(n)))
        if not phone:
            s += chip(cx, top - 112, "Spin axis · one turn every " + d, IVORY, "middle", size=fz)
    return s, ppx


def flat_take(spinning, spin, phone=False):
    if not spinning:
        return "In this model the disc does not turn, so there is no spin push at all."
    rp = (spin * air.OMEGA) ** 2 * FLAT_R_KM["rim"] * 1000
    if phone:
        return f"If the disc turned, the push would grow toward the rim: {fly.fmt(rp)} m/s² at the edge."
    return f"If the disc turned, the push would grow toward the rim: {fly.fmt(rp)} m/s² at the edge, {rp / 9.80665 * 100:.2f}% of gravity."


def flat_panel_body(sel, spinning, why, mag, spin=1.0):
    n = spin if spinning else 0.0
    w = n * air.OMEGA
    r_km = FLAT_R_KM[sel]
    rows = ([("W", "A turning disc:", "no flat source says the disc turns. Our construction, not the model’s claim.")] if spinning else
            [("S", "The disc:", "the flat sources describe a disc that does not turn. Source line: Karan to verify and cite.")])
    if why == "stated":
        rows.append(("S", "Why things fall:", "the sources say the disc accelerates upward at 9.8 m/s² (universal acceleration). Source line: Karan to quote and cite."))
    else:
        rows.append(("D", "Why things fall:", "no source states a reason, so none is drawn."))
    b = fs.state_block(rows, "What each source covers")
    b += sa.seg("Disc", [("stat", "Stationary"), ("spin", "Spinning (what if)")], 1 if spinning else 0,
                "A turning disc is our construction (the same choice as in Spinning air)." if spinning else "The default: the disc is not turning.")
    b += sa.seg("Look at", [("ctr", "Centre"), ("ring", "Equator ring"), ("rim", "Rim")], [k_ for k_, _ in FLAT_PLACES].index(sel), "How far from the centre follows the shared Disc scale.")
    if spinning:
        b += slider_t("Spin speed", "Today (1×)" if spin == 1 else f"{spin:g}× today", fly.t_of_spin(spin), [(0.0, "Stopped"), (fly.t_of_spin(1.0), "Today"), (1.0, "20×")], "How fast the disc turns.")
        b += sa.field("", f'<div class="chips">{sa.toggle("Magnify the spin push (×50)", mag)}</div>', "Draws only the spin push 50 times longer, so you can see it.")
    b += '<p class="note fm-unused">Not used by the flat model: gravity strength and planet size. The disc’s size is the shared Disc scale.</p>'
    pv = w * w * r_km * 1000
    rows_ = fs.readout("Speed of the ground here", f"{w * r_km * 1000:,.0f}", "model-flat", f"m/s · {w * r_km * 3600:,.0f} km/h")
    rows_ += fs.readout("Things fall at", "9.8", "model-flat", "m/s²")
    rows_ += fs.readout("Spin push here", fly.fmt(pv) if pv else "0", "model-flat", f"m/s² · {pv / 9.80665 * 100:.2f}%")
    rows_ += fs.readout("Lighter by", "0%", "model-flat")
    return b + '<div class="fo-rows">' + rows_ + '</div><p class="hint">Things fall at 9.8 m/s² is measured; the two models explain it differently. A turning disc pushes sideways along the ground, not up, so it does not change your weight.</p>'


def flat_spin_screen(spinning=False, why="stated", sel="rim", mag=None, spin=1.0, phone=False):
    G = dict(geo_(phone))
    if mag is None:
        mag = spinning
    G["cx"], G["cy"] = (262, 330) if not phone else (128, 272)
    if phone:
        G["Lmax"] = 40
    svg, ppx = flat_svg(spinning, why, sel, mag, G, spin)
    body = flat_panel_body(sel, spinning, why, mag, spin)
    pan = panel(acc("spin", {"spin": body}, "flat", fm.section("monopole", False)), 359 if phone else 340, phone)
    top = sa.flat_top("earth", spinning).replace("Earth frame", "side-on slice · Spin")
    extra = ""
    if why != "stated":
        extra = f'<div class="fm-st-note">{fs.notice("Why things fall: this model doesn’t say, so no reason is drawn. The fall itself is measured.")}</div>'
    return screen(svg, top, pan, "Tap a place on the disc to look at it · Sliders are in the panel", flat_take(spinning, spin, phone), key_html(ppx, mag, phone), extra, G["g"], True)
