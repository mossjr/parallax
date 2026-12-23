"""Demo 9, section 1 "Spin": the cutaway (globe and flat) and its panel.   Not run on its own.
Follows ARCHITECTURE 6.13.3 (arrows on one scale, the magnified twin with a stated factor) and 6.13.6 (the flat model)."""
import math

import air
import fly
from fly_parts import *

PLACES = [("eq", 0.0, "Equator"), ("mid", 45.0, "45° N"), ("pole", 90.0, "North Pole")]
IDX = {"eq": 0, "mid": 1, "pole": 2}
LAT = {"eq": 0.0, "mid": 45.0, "pole": 90.0}
K = air.K_DEFAULT                     # the shared Disc scale default (the Equator, D58)
FLAT_PLACES = [("ctr", "Centre"), ("d45", "45° ring"), ("ring", "Equator ring"), ("rim", "Rim")]
FLAT_R_KM = {"ctr": 0.0, "d45": air.disc_r_km(45.0, K), "ring": air.disc_r_km(0.0, K), "rim": air.rim_km(K)}
CARD_W = 196
COL_X = 536
FCARD_W = 184
FCOL_X = 548


def geo_(phone):
    if phone:
        return dict(g=PHONE, cx=100, cy=232, r0=48, Lmax=46, off=8, k=.66, size=12)
    return dict(g=DESK, cx=250, cy=372, r0=112, Lmax=100, off=16, k=1.2, size=12)


def key_value(ppx, maxpx):
    for v in (50, 20, 10, 5, 2, 1, .5, .2, .1, .05, .02, .01):
        if v * ppx <= maxpx:
            return v
    return .01


def key_html(ppx, f, phone=False):
    v = key_value(ppx, 40 if phone else 56)
    wd = v * ppx + 6
    bar = f'<svg width="{wd:.0f}" height="12" viewBox="0 0 {wd:.0f} 12" aria-hidden="true"><path d="M3 6H{3 + v * ppx:.1f}M3 2V10M{3 + v * ppx:.1f} 2V10" stroke="{IVORY}" stroke-width="2" stroke-linecap="round"/></svg>'
    twin = f"Dashed arrows: the push, magnified {fly.factor_text(f)}." if f and f > 1 else ""
    if phone:
        return bar + f"<span>= {v:g} m/s²</span>" + (f'<span class="fo-key-mag">Dashed: push {fly.factor_text(f)}</span>' if twin else "")
    t = f"<span>= {v:g} m/s². Arrows share this scale.</span>"
    t += f'<span class="fo-key-mag">{twin}</span>' if twin else '<span class="fo-key-2">People are drawn far larger than the Earth.</span>'
    return bar + f'<span class="fo-key-t">{t}</span>'


def round_one_in(x):
    return f"{x:.0f}" if x < 100 else f"{int(round(x, -1))}"


def one_in_text(f):
    return "about 1 in " + round_one_in(1 / f) if f > 0 else "none"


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
    return f"{where}, the spin cancels {one_in_text(f)} of your weight."


# ------------------------------------------------------------------ the globe cutaway
def card_rows(pl, key, lat, ppx, f, mag, sel):
    g = pl["g"]
    pv = fly.push(pl, lat)
    rows = [(IVORY, False, False, f"Gravity {g:.2f} m/s²")]
    if lat >= 90:
        return rows + [(STEEL, False, False, "Push 0 on the axis")]
    small = " · too small to see" if pv * ppx < 3 else ""
    rows += [(STEEL, False, False, f"Push {fly.fmt(pv)} m/s²"), (None, False, False, f"1 in {round_one_in(g / pv)} of gravity")]
    if small:
        rows.append((None, False, False, "True arrow: too small to see"))
    if mag and f > 1:
        rows.append((STEEL, True, True, f"Magnified {fly.factor_text(f)}"))
    if key == "mid" and sel == "mid":
        rows.append((STEEL, True, False, f"Straight up {fly.fmt(fly.push_up(pl, lat))}"))
        rows.append((STEEL, True, False, f"Along the ground {fly.fmt(fly.along_ground(pl, lat))}"))
    return rows


def spin_svg(pl, sel, mag, G):
    cx, cy, off, k, fz = G["cx"], G["cy"], G["off"], G["k"], G["size"]
    phone = G["g"]["phone"]
    r = G["r0"] * pl["size"] ** 0.4
    g, peq = pl["g"], fly.push(pl, 0)
    ppx = G["Lmax"] / max(g, peq)
    f = fly.magnify_factor(peq * ppx) if (mag and peq > 0) else 1
    ll = fly.lift_lat(pl)
    gid = uid("pg")
    air_px = 100 / (fly.R_EQ * pl["size"] / 1000) * r        # the air is 100 km thick, to scale
    s = (f'<defs><radialGradient id="{gid}" cx="{cx - .3 * r:.0f}" cy="{cy - .35 * r:.0f}" r="{1.6 * r:.0f}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#22385D"/><stop offset="1" stop-color="#0A1526"/></radialGradient></defs>'
         f'<circle cx="{cx}" cy="{cy}" r="{r:.1f}" fill="url(#{gid})"/>'
         f'<circle cx="{cx}" cy="{cy}" r="{r + air_px / 2:.2f}" fill="none" stroke="{STEEL}" stroke-opacity=".4" stroke-width="{max(air_px, 1.2):.2f}"/>'
         f'<circle cx="{cx}" cy="{cy}" r="{r:.1f}" fill="none" stroke="{STEEL}" stroke-opacity=".6" stroke-width="1.4"/>'
         f'<path d="M{cx - r - 8:.1f} {cy}H{cx + r + 8:.1f}" stroke="{IVORY}" stroke-opacity=".16" stroke-dasharray="3 5"/>'
         f'<path d="M{cx} {cy - r - (52 * k if not phone else 26):.1f}V{cy + r + (40 * k if not phone else 16):.1f}" stroke="{IVORY}" stroke-opacity=".6" stroke-dasharray="6 4" stroke-width="1.4"/>')
    if ll:
        pts = [(cx + (r + 10) * math.cos(math.radians(t)), cy - (r + 10) * math.sin(math.radians(t))) for t in [(-ll + i * 2 * ll / 24) for i in range(25)]]
        s += f'<path d="M{"L".join(f"{x:.1f},{y:.1f}" for x, y in pts)}" fill="none" stroke="{STEEL}" stroke-width="{5 * k + 1}" stroke-linecap="round" stroke-opacity=".55"/>'
    items, cards = "", ""
    lay = {}
    ycur = 112
    for key, lat, nm in PLACES[::-1]:
        rows = card_rows(pl, key, lat, ppx, f, mag, sel)
        hh = 24 + 21 * len(rows) + 12
        lay[key] = (ycur, rows, hh)
        ycur += hh + 8
    for key, lat, nm in PLACES:
        a = math.radians(lat)
        nx, ny = math.cos(a), -math.sin(a)
        x, y = cx + r * nx, cy + r * ny
        px_, py_ = -ny, nx
        ox, oy = x + px_ * off, y + py_ * off
        on = key == sel
        lifted = ll is not None and lat <= ll + 1e-9
        Lg = g * ppx
        Lp = fly.push(pl, lat) * ppx
        if lifted:
            items += person(x, y, nx, ny, k, 0, ghost=True) + person(x, y, nx, ny, k, 20 * k)
            items += arrow(x + nx * 58 * k, y + ny * 58 * k, nx, ny, 30 * k, STEEL, 2, "4 4", 9)
        else:
            items += person(x, y, nx, ny, k)
        items += hit(x + nx * 18 * k, y + ny * 18 * k, 24 if phone else 28, on, nm)
        items += arrow(ox, oy, -nx, -ny, Lg, IVORY, max(3.0, 3 * k + .4), None, 11 * k)
        if lat < 90:
            items += arrow(ox, oy, 1, 0, Lp, STEEL, max(3.0, 3 * k + .4), None, 11 * k)
            if mag and f > 1:
                tx, ty_ = ox + px_ * 9, oy + py_ * 9
                items += arrow(tx, ty_, 1, 0, Lp * f, STEEL, 2.6, "6 4", 10, hollow=True)
                if key == "mid" and on:
                    items += arrow(tx, ty_, nx, ny, fly.push_up(pl, lat) * ppx * f, STEEL, 1.6, "2 3", 7)
                    items += arrow(tx, ty_, px_, py_, fly.along_ground(pl, lat) * ppx * f, STEEL, 1.6, "2 3", 7)
        if phone:
            if not on:
                if key == "pole":
                    items += label(x + 16, y - 4, "Pole", fz, "start", .95)
                else:
                    items += label(x + nx * 38 * k + 6, y + ny * 38 * k, nm, fz, "start", .95)
        else:
            top_, rows, hh = lay[key]
            c, _ = card(COL_X, top_, CARD_W, nm, rows, on, fz)
            cards += c + leader(x + nx * 44 * k, y + ny * 44 * k, COL_X, top_ + hh / 2)
    s += items + cards
    ty = min(cy + r + 40 * k, 590 if not phone else cy + r + 16)
    if not phone:
        s += chip(cx, ty, ("Spin axis · one turn every " + fly.day_text(fly.day_s(pl))) if pl["spin"] else "Spin axis · not turning", IVORY, "middle", size=fz)
        ax, ay = cx + r * math.cos(math.radians(-32)), cy - r * math.sin(math.radians(-32))
        s += f'<path d="M{ax:.1f} {ay:.1f}L{ax + 22:.1f} {ay + 18:.1f}" stroke="{IVORY}" stroke-opacity=".5"/>' + label(ax + 26, ay + 28, "Air: 100 km thick, to scale", 12, "start", .8)
        s += inset_globe(56, 462, 36, sel=int(LAT[sel]), note="Seen from outside", size=12)
    else:
        s += inset_globe(330, 152, 24, sel=int(LAT[sel]), note="Same spin", size=12)
    return s, ppx, f


def cap_text(pl, sel):
    lat = LAT[sel]
    nm = {"eq": "Equator", "mid": "45° N", "pole": "North Pole"}[sel]
    pv = fly.push(pl, lat)
    if lat >= 90:
        return f"<b>{nm}</b> · Gravity {pl['g']:.2f} · Push 0 m/s²"
    return f"<b>{nm}</b> · Gravity {pl['g']:.2f} · Push {fly.fmt(pv)} m/s² · 1 in {round_one_in(pl['g'] / pv)}"


def spin_screen(spin=1.0, mass=1.0, size=1.0, sel="eq", mag=True, phone=False, byday=False):
    pl = fly.planet(spin, mass, size)
    G = geo_(phone)
    svg, ppx, f = spin_svg(pl, sel, mag, G)
    pan = panel(acc("spin", {"spin": spin_panel_body(pl, sel, mag, byday)}), 359 if phone else 340, phone)
    hint = "Tap a person to look at that place · Sliders are in the panel"
    take = take_text(pl, sel)
    if fly.lift_lat(pl) is not None and not phone:
        take += '<small>What the numbers say happens to loose things. The toy is a rigid sphere; a real planet would change shape first.</small>'
    return screen(svg, "Globe model · side-on slice" if not phone else "Globe model", pan, hint, take, key_html(ppx, f, phone), "", G["g"], False, "spin", cap_text(pl, sel))


# ------------------------------------------------------------------ the panel body
def spin_panel_body(pl, sel, mag, byday=False):
    lat = LAT[sel]
    n, m, sz = pl["spin"], pl["mass"], pl["size"]
    t_sp = fly.t_of_spin(n)
    crit_t = min(fly.t_of_spin(fly.critical_spin(pl)), .97)
    b = '<p class="hint">Globe model: what the numbers give. The push from the spin is a toy-planet sum, not a claim about any planet’s shape.</p>'
    b += sa.seg("Look at", [("eq", "Equator"), ("mid", "45° N"), ("pole", "North Pole")], IDX[sel], "Or tap a person on the picture.")
    b += sa.seg("Set the spin by", [("speed", "Speed"), ("day", "Length of the day")], 1 if byday else 0)
    if byday:
        b += slider_t("Length of the day", fly.day_text(fly.day_s(pl)), t_sp, [(0.0, "No spin"), (fly.t_of_spin(1.0), "Today"), (crit_t, "Lift-off")],
                      f"Shorter days spin faster. Lift-off is a day of {fly.day_text(fly.critical_day_s(pl))} on this planet.")
    else:
        out = "Stopped" if n == 0 else (f"{n:.1f}× today" if n != int(n) else f"{n:g}× today")
        b += slider_t("Spin speed", out, t_sp, [(0.0, "Stopped"), (fly.t_of_spin(1.0), "Today"), (crit_t, "Lift-off")], f"Today is 1×. Lift-off is {fly.critical_spin(pl):.1f}× on this planet.")
    b += slider_t("Gravity (the planet’s mass)", f"{m:g}×", fly.t_of_mass(m), [(0, "0.1×"), (.5, "Earth"), (1, "10×")])
    b += slider_t("Planet size", f"{sz:g}×", fly.t_of_size(sz), [(0, "¼×"), (.5, "Earth"), (1, "4×")])
    b += sa.field("", f'<div class="chips">{sa.toggle("Magnify the push", mag)}</div>',
                  "Adds a dashed twin of the push at a stated factor. The true arrow is always drawn beside it.")
    b += sa.field("", sa.btn("Back to Earth’s numbers", "quiet", disabled=(n == 1.0 and m == 1.0 and sz == 1.0)))
    v = fly.speed(pl, lat)
    pv = fly.push(pl, lat)
    f_ = fly.lighter_pct(pl, lat) / 100
    peq = fly.push(pl, 0)
    ppx = 100.0 / max(pl["g"], peq)
    fac = fly.magnify_factor(peq * ppx) if (mag and peq > 0) else 1
    share = (fly.push_up(pl, lat) / pl["g"]) if lat < 90 else 0.0
    b += tug(min(share, 1.0), f"{share * 100:.2f}%" + (f" = 1 in {round_one_in(1 / share)}" if share > 0 else ""))
    rows = fs.readout("Length of the day", fly.day_text(fly.day_s(pl)), "model-globe")
    rows += fs.readout("Speed of the ground here", f"{v:,.0f}", "model-globe", f"m/s · {v * 3.6:,.0f} km/h")
    rows += fs.readout("Gravity here", f"{pl['g']:.2f}", "model-globe", "m/s²")
    rows += fs.readout("Push from the spin here", fly.fmt(pv) if lat < 90 else "0", "model-globe", "m/s²")
    rows += fs.readout("Share of gravity", f"1 in {round_one_in(pl['g'] / pv)}" if (lat < 90 and pv > 0) else "0", "model-globe")
    rows += fs.readout("… part straight up", fly.fmt(fly.push_up(pl, lat)) if lat < 90 else "0", "model-globe", "m/s²")
    rows += fs.readout("… part along the ground", fly.fmt(fly.along_ground(pl, lat)) if 0 < lat < 90 else "0", "model-globe", "m/s²")
    rows += fs.readout("Lighter by", f"{fly.lighter_pct(pl, lat):.2f}%" if lat < 90 else "0%", "model-globe", f"{fly.lighter_kg(pl, lat):.2f} kg of 100 kg" if lat < 90 else "no push on the axis")
    rows += fs.readout("Spin cancels", (one_in_text(f_) + " of your weight") if f_ > 0 else "none of your weight", "model-globe")
    rows += fs.readout("Dashed twin of the push", fly.factor_text(fac) if fac > 1 else "Not needed", "model-globe", "" if fac > 1 else "the arrows are the same length")
    rows += fs.readout("Plumb line leans", f"{fly.lean_deg(pl, lat):.4f}" if 0 < lat < 90 else "0", "model-globe", "degrees")
    rows += fs.readout("Grip to stay put", f"{fly.grip_needed(pl, lat):.4f}" if 0 < lat < 90 else "0", "model-globe", "along the ground, μ")
    rows += fs.readout("Lift-off day length", fly.day_text(fly.critical_day_s(pl)), "model-globe", f"{fly.critical_spin(pl):.1f}× today")
    rows += fs.readout("Today is", f"1/{fly.critical_spin(pl):.0f}", "model-globe", "of the lift-off speed")
    ll = fly.lift_lat(pl)
    rows += fs.readout("Loose things lift off", f"{ll:.0f}° S to {ll:.0f}° N" if ll else "Nowhere", "model-globe")
    out = b + '<div class="fo-rows">' + rows + "</div>"
    if ll:
        out += '<p class="hint">What the numbers say happens to loose things. The toy treats the planet as a rigid sphere. A real planet spun this fast would change shape first: the bulge grows, and water and air go before rock. The slider shows what the push would do to loose things on a sphere, not a prediction of the planet’s shape.</p>'
    else:
        out += '<p class="hint">Nowhere: the push is smaller than gravity at every place.</p>'
    out += '<p class="hint">A scale reads 9.780 m/s² at the equator and 9.832 at the pole, 0.052 apart: about two thirds of that is the spin and a third the Earth’s own bulge. This panel shows the spin’s share only, measured against the planet’s own pull, 9.798. <a class="link-quiet" href="#methods">Methods</a></p>'
    return out


# ------------------------------------------------------------------ the flat cutaway
def slides(spin, key):
    """does a loose thing at this place begin to slide on the what-if disc at this spin? (a grip of 0.6 is ours)"""
    r = FLAT_R_KM[key]
    if r <= 0 or spin <= 0:
        return False
    return fly.day_s(fly.planet(spin)) < fly.slide_day_s(r)


def flat_cards(spinning, spin, mag, f):
    lay = {}
    y = 112
    w = spin * air.OMEGA if spinning else 0.0
    for key, nm in FLAT_PLACES:
        r = FLAT_R_KM[key]
        pv = w * w * r * 1000
        if spinning:
            if r:
                rows = [(CLAY, False, False, f"Push {fly.fmt(pv)} m/s²"), (None, False, False, "Along the ground")]
                if mag and f > 1:
                    rows[1] = (CLAY, True, True, f"Magnified {fly.factor_text(f)}")
                if slides(spin, key):
                    rows.append((None, False, False, "Slides (ours: grip 0.6)"))
            else:
                rows = [(None, False, False, "Push 0 at the centre")]
        else:
            rows = [(None, False, False, "The disc is not turning")]
        hh = 24 + 21 * len(rows) + 12
        lay[key] = (y, rows, hh)
        y += hh + 8
    return lay


def flat_svg(spinning, why, sel, mag, G, spin=1.0):
    cx, k, fz = G["cx"], G["k"], G["size"]
    cy = G["cy"]
    phone = G["g"]["phone"]
    half = 225 if not phone else 100
    top, th = cy, 26 * k + 6
    gid = uid("fd")
    n = spin if spinning else 0.0
    w = n * air.OMEGA
    ppx = (70.0 if not phone else 36.0) / max(9.80665, (spin * air.OMEGA) ** 2 * FLAT_R_KM["rim"] * 1000 if spinning else 0.0)   # one scale: a push as long as gravity would be 70 px (36 on a phone), or the longest push if it is bigger
    rim_true = w * w * FLAT_R_KM["rim"] * 1000 * ppx
    f = fly.magnify_factor(rim_true, lo=30.0) if (spinning and mag and rim_true > 0) else 1
    s = (f'<defs><linearGradient id="{gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A3F63"/><stop offset="1" stop-color="#0E1A2E"/></linearGradient></defs>'
         f'<rect x="{cx - half}" y="{top}" width="{2 * half}" height="{th}" rx="6" fill="url(#{gid})" stroke="{CLAY}" stroke-opacity=".65" stroke-width="1.4"/>')
    if spinning:
        s += f'<path d="M{cx} {top - (96 if not phone else 40):.1f}V{top + th + 60 * k:.1f}" stroke="{IVORY}" stroke-opacity=".6" stroke-dasharray="6 4" stroke-width="1.4"/>'
    if not phone:
        s += label(cx - half + 6, top - 10, "Edge of the drawn disc", fz, "start", .7)
    items, cards = "", ""
    xs = {key: cx + half * FLAT_R_KM[key] / FLAT_R_KM["rim"] for key, _ in FLAT_PLACES}
    lay = flat_cards(spinning, spin, mag, f)
    short = {"ctr": "Centre", "d45": "45°", "ring": "Ring", "rim": "Rim"}
    for key, nm in FLAT_PLACES:
        x, y = xs[key], top
        on = key == sel
        r_km = FLAT_R_KM[key]
        pv = w * w * r_km * 1000
        Lp = pv * ppx
        slide = spinning and slides(spin, key)
        items += person(x + (14 * k if slide else 0), y, 0, -1, k) + hit(x, y - 18 * k, 24 if phone else 28, on, nm)
        if spinning and r_km > 0:
            items += arrow(x + 12 * k, y - 8 * k, 1, 0, Lp, CLAY, max(3.0, 3 * k + .4))
            if mag and f > 1:
                items += arrow(x + 12 * k, y - 22 * k, 1, 0, Lp * f, CLAY, 2.6, "6 4", 10, hollow=True)
            if slide:
                items += arrow(x + 40 * k, y + th * .5, 1, 0, 26 * k, IVORY, 2, "3 4", 8)
        if phone:
            items += label(x + (10 if key == "ctr" else 0), y - 50 * k, short[key], fz, "end" if key == "ctr" else "middle", .95)
        else:
            top_, rows, hh = lay[key]
            c, _ = card(FCOL_X, top_, FCARD_W, nm, rows, on, fz)
            cards += c + leader(x + 6, y - 50 * k, FCOL_X, top_ + hh / 2)
    s += items + cards
    if not spinning:
        if not phone and why == "stated":
            s += arrow(cx - half + 44, top + th + 104, 0, -1, 70, CLAY, 3, "6 4", 11, hollow=True)
            s += (f'<rect x="{cx - half + 12}" y="{top + th + 112}" width="270" height="76" rx="12" fill="#07090D" fill-opacity=".86" stroke="{CLAY}" stroke-dasharray="4 3" stroke-opacity=".8"/>'
                  + label(cx - half + 24, top + th + 132, "What the flat sources state", fz + 1, "start", 1.0).replace("<text ", '<text font-weight="600" ')
                  + label(cx - half + 24, top + th + 152, "Falling: the disc accelerates up, 9.8 m/s².", fz, "start", .95)
                  + label(cx - half + 24, top + th + 170, "Stated. The people are drawn by us (ours).", fz, "start", .85))
        elif phone and why == "stated":
            s += arrow(cx - half * .6, top + th + 24, 0, -1, 22, CLAY, 3, "6 4", 10, hollow=True) + label(cx - half * .6, top + th + 46, "Disc accelerates up (stated)", 12, "middle", .95, CLAY)
    elif not phone:
        d = fly.day_text(fly.day_s(fly.planet(n)))
        s += chip(cx + 10, top - 112, "Spin axis · one turn every " + d, IVORY, "start", size=fz)
    sel_i = sel if sel in ("ctr", "ring", "rim") else None
    if not phone:
        s += inset_disc(404, 500, 34, spinning, sel_i, "Seen from above", 12)
    else:
        s += inset_disc(322, 152, 22, spinning, sel_i, "From above", 12)
    return s, ppx, f


def flat_take(spinning, spin, phone=False):
    if not spinning:
        return "In this model the disc does not turn, so there is no push from the spin." if not phone else "The disc does not turn, so there is no push from the spin."
    return "If the disc turned, the push would grow toward the rim, along the ground."


def flat_panel_body(sel, spinning, why, mag, spin=1.0):
    n = spin if spinning else 0.0
    w = n * air.OMEGA
    r_km = FLAT_R_KM[sel]
    rows = ([("W", "A turning disc:", "no flat source says the disc turns. Our construction, not the model’s claim."),
             ("O", "Grip 0.6:", "our assumption for how well a loose thing holds on the ground. Karan cites a typical figure.")] if spinning else
            [("S", "The disc:", "the flat sources describe a disc that does not turn. Source line: Karan to verify and cite.")])
    if why == "stated":
        rows.append(("S", "Why things fall:", "the sources say the disc accelerates upward at 9.8 m/s² (universal acceleration). Source line: Karan to quote and cite."))
    else:
        rows.append(("D", "Why things fall:", "no source states a reason, so none is drawn."))
    b = fs.state_block(rows, "What each source covers")
    b += sa.seg("Disc", [("stat", "Stationary"), ("spin", "Spinning (what if)")], 1 if spinning else 0,
                "A turning disc is our construction (the same choice as in Spinning air)." if spinning else "The default: the disc is not turning.")
    if spinning:
        b += sa.seg("Look at", [("ctr", "Centre"), ("d45", "45° ring"), ("ring", "Equator ring"), ("rim", "Rim")], [k_ for k_, _ in FLAT_PLACES].index(sel), "How far from the centre follows the shared Disc scale.")
        b += slider_t("Spin speed", "Today (1×)" if spin == 1 else f"{spin:g}× today", fly.t_of_spin(spin), [(0.0, "Stopped"), (fly.t_of_spin(1.0), "Today"), (1.0, "20×")], "How fast the disc turns.")
        b += sa.field("", f'<div class="chips">{sa.toggle("Magnify the push", mag)}</div>', "Adds a dashed twin of the push at a stated factor. The true arrow is always drawn beside it.")
    b += '<p class="note fm-unused">Not used by the flat model: gravity strength and planet size. The disc’s size is the shared Disc scale.</p>'
    pv = w * w * r_km * 1000
    pl = fly.planet(n)
    if spinning:
        rows_ = fs.readout("Speed of the ground here", f"{w * r_km * 1000:,.0f}", "model-flat", f"m/s · {w * r_km * 3600:,.0f} km/h")
        rows_ += fs.readout("Push from the spin here", fly.fmt(pv) if pv else "0", "model-flat", "m/s²")
        rows_ += fs.readout("Share of gravity", f"{pv / 9.80665 * 100:.2f}%", "model-flat", "along the ground")
        rows_ += fs.readout("Grip to stay put", f"{fly.disc_grip(pl, r_km):.4f}" if r_km else "0", "model-flat", "μ = ω²r / g")
        rows_ += fs.readout("Slides below a day of", fly.day_text(fly.slide_day_s(r_km)) if r_km else "never", "model-flat", "ours: grip 0.6")
        rows_ += fs.readout("Lighter by", "0%", "model-flat", "push is sideways")
        rim_push = w * w * FLAT_R_KM["rim"] * 1000
        rim_true = rim_push * 70.0 / max(9.80665, rim_push)
        fac = fly.magnify_factor(rim_true, lo=30.0) if (mag and rim_true > 0) else 1
        rows_ += fs.readout("Dashed twin of the push", fly.factor_text(fac) if fac > 1 else "Not needed", "model-flat")
    else:
        rows_ = fs.readout("Speed of the ground here", "0", "model-flat", "m/s")
        rows_ += fs.readout("Push from the spin", "The disc is not turning", "model-flat")
        rows_ += fs.readout("Why things fall", "Stated" if why == "stated" else "", "model-flat", "the disc accelerates up, 9.8 m/s²" if why == "stated" else "", none=(why != "stated"))
    return b + '<div class="fo-rows">' + rows_ + '</div><p class="hint">On this what-if the push is sideways, along the ground, and never lifts anything. A thing stays put while its grip is enough; 0.6 is our assumption.</p>'


def flat_spin_screen(spinning=False, why="stated", sel="rim", mag=True, spin=1.0, phone=False):
    G = dict(geo_(phone))
    G["cx"], G["cy"] = (232, 340) if not phone else (128, 250)
    svg, ppx, f = flat_svg(spinning, why, sel, mag, G, spin)
    body = flat_panel_body(sel, spinning, why, mag, spin)
    pan = panel(acc("spin", {"spin": body}, "flat", fm.section("monopole", False)), 359 if phone else 340, phone)
    top = ds.pill("Flat model") if phone else sa.flat_top("earth", spinning).replace("Earth frame", "side-on slice").replace("Monopole disc · ", "")
    extra = ""
    if why != "stated" and not spinning:
        extra = f'<div class="fm-st-note">{fs.notice("Why things fall: this model doesn’t say, so no reason is drawn.")}</div>'
    cap = ""
    if phone:
        nm = dict(FLAT_PLACES)[sel]
        w = (spin if spinning else 0.0) * air.OMEGA
        pv = w * w * FLAT_R_KM[sel] * 1000
        cap = f"<b>{nm}</b> · " + (f"Push {fly.fmt(pv)} m/s², along the ground" if spinning else "The disc is not turning")
    return screen(svg, top, pan, "" if extra else "Tap a place on the disc to look at it · Sliders are in the panel", flat_take(spinning, spin, phone), key_html(ppx, f, phone) if spinning else "", extra, G["g"], True, "spin", cap)


def flat_none_spin_screen(kind="bipolar", phone=False):
    """bi-polar and Pac-Man: no source gives a turn or a push, so nothing of the cutaway is drawn and the Spin section says so (6.13.6)"""
    G = geo_(phone)
    note = f'<div class="fm-st-note">{fs.notice("The push from the spin: this model doesn’t say, so no picture is drawn. Moving with the Earth and The air still show.")}</div>'
    blk = fs.state_block([("D", "A turn or a push:", "no source gives one on this layout, so nothing is drawn."), ("D", "Why things fall:", "no source states a reason here.")], "What each source covers")
    body = blk + '<p class="hint">The other two sections still show: the cabin and ground scenes, and the air, which is a measurement.</p>'
    pan = panel(acc("spin", {"spin": body}, "flat", fm.section(kind, False)), 359 if phone else 340, phone)
    top = ds.pill("Flat model" if phone else "Flat model · Bi-polar")
    return screen("", top, pan, "", "This model doesn’t say what a turn would push.", "", note, G["g"], True, "spin")
