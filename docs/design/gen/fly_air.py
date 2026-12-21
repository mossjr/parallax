"""Demo 9, section 3 "The air": a column of air beside a graph of pressure, density and gravity against height, a toy air-particle box, and the panel.   Not run on its own."""
import math
import random

import air
import fly
from fly_parts import *

AIR_C = "#D6E6F7"


def geom(phone, zoom=False, toy=False):
    hmax = 20.0 if zoom else 100.0
    if phone:
        return dict(g=PHONE, phone=True, sx=20, sw=26, gx0=70, gx1=350, y0=328, ytop=(186 if toy else 172), fz=12, hmax=hmax)
    return dict(g=DESK, phone=False, sx=56, sw=50, gx0=200, gx1=690, y0=520, ytop=(196 if not toy else 190), fz=12, hmax=hmax)


def hy(G, h):
    return G["y0"] - (G["y0"] - G["ytop"]) * h / G["hmax"]


def gx(G, frac):
    return G["gx0"] + (G["gx1"] - G["gx0"]) * frac


def curve(G, fn, colour, w=3, dash=None, n=121):
    pts = [(gx(G, fn(h)), hy(G, h)) for h in [i * G["hmax"] / (n - 1) for i in range(n)]]
    da = f' stroke-dasharray="{dash}"' if dash else ""
    return f'<path d="M{"L".join(f"{x:.1f},{y:.1f}" for x, y in pts)}" fill="none" stroke="{colour}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"{da}/>'


P0 = fly.air(0)[0]
R0_ = fly.air(0)[1]


def pfrac(h):
    return fly.air(h)[0] / P0


def dfrac(h):
    return fly.air(h)[1] / R0_


def gfrac(h):
    return fly.g_pct(h) / 100.0


# ------------------------------------------------------------------ the real air
def real_svg(G, h=11.0, flat=False):
    fz, phone, hmax = G["fz"], G["phone"], G["hmax"]
    zoom = hmax < 100
    out = ""
    sx, sw = G["sx"], G["sw"]
    step = 0.25 if zoom else 1.0
    n = int(round(hmax / step))
    for i in range(n):
        y1, y2 = hy(G, (i + 1) * step), hy(G, i * step)
        out += f'<rect x="{sx}" y="{y1:.1f}" width="{sw}" height="{y2 - y1 + .6:.1f}" fill="{AIR_C}" fill-opacity="{.86 * dfrac((i + .5) * step) + .02:.3f}"/>'
    out += f'<rect x="{sx}" y="{hy(G, hmax):.1f}" width="{sw}" height="{G["y0"] - hy(G, hmax):.1f}" fill="none" stroke="{IVORY}" stroke-opacity=".5"/>'
    out += f'<rect x="{sx - 10}" y="{G["y0"]}" width="{sw + 20}" height="{10 if phone else 14}" fill="#16233B" stroke="{IVORY}" stroke-opacity=".3"/>'
    for f in (0, .25, .5, .75, 1.0):
        out += f'<path d="M{gx(G, f):.1f} {hy(G, hmax):.1f}V{G["y0"]}" stroke="{IVORY}" stroke-opacity="{.5 if f in (0, 1) else .12}"/>'
        if not phone or f in (0, .5, 1.0):
            out += label(gx(G, f), G["y0"] + (24 if not phone else 18), f"{int(f * 100)}" + ("%" if phone else ""), fz, "middle", .8)
    if not phone:
        out += label((G["gx0"] + G["gx1"]) / 2, G["y0"] + 42, "% of the value at sea level", fz, "middle", .7)
    ticks = (0, 5, 10, 15, 20) if zoom else (0, 20, 40, 60, 80, 100)
    for hh in ticks:
        y = hy(G, hh)
        edge = hh in (0, hmax)
        da = ' stroke-dasharray="4 4"' if (hh == hmax and not zoom) else ""
        out += f'<path d="M{G["gx0"]:.1f} {y:.1f}H{G["gx1"]:.1f}" stroke="{IVORY}" stroke-opacity="{.5 if edge else .1}"{da}/>'
        if not phone or hh in (0, 40, 100, 5, 10, 20):
            out += label(sx + sw + 8, y + 4, f"{hh} km", fz, "start", .8)
    out += curve(G, pfrac, STEEL, 3.2)
    out += curve(G, dfrac, STEEL, 2.2, "6 4")
    if not flat:
        out += curve(G, gfrac, IVORY, 3)
    else:
        out += f'<path d="M{gx(G, .965):.1f} {hy(G, hmax):.1f}V{G["y0"]}" stroke="{CLAY}" stroke-width="2" stroke-dasharray="3 5" stroke-opacity=".7"/>'
    hh_ = fly.half_height_km()
    if zoom:
        for i, txt in ((1, "½ at 5.5 km"), (2, "¼ at 11 km"), (3, "⅛ at 16.4 km")):
            h_ = hh_ * i
            xx = gx(G, pfrac(h_))
            out += f'<path d="M{G["gx0"]:.1f} {hy(G, h_):.1f}H{xx:.1f}" stroke="{STEEL}" stroke-opacity=".7" stroke-dasharray="2 4"/>' + label(xx + 10, hy(G, h_) + 4, txt, fz, "start", .95)
        out += f'<path d="M{G["gx0"] - 5:.1f} {hy(G, 8.8):.1f}h10" stroke="{IVORY}" stroke-width="2"/>' + label(gx(G, pfrac(8.8)) + 10, hy(G, 8.8) + 4, "Mount Everest, 8.8 km", fz, "start", .85)
    else:
        if not phone:
            out += chip(gx(G, .1), hy(G, 33), "Pressure halves about every 5.5 km", STEEL, "start", size=fz)
    cy = hy(G, h)
    out += f'<path d="M{G["sx"] - 8:.1f} {cy:.1f}H{G["gx1"]:.1f}" stroke="{IVORY}" stroke-width="1.4" stroke-dasharray="6 4" stroke-opacity=".9"/>'
    for fn in (pfrac, dfrac):
        out += f'<circle cx="{gx(G, fn(h)):.1f}" cy="{cy:.1f}" r="5" fill="{STEEL}" stroke="#07090D" stroke-width="1.5"/>'
    if not flat:
        out += f'<circle cx="{gx(G, gfrac(h)):.1f}" cy="{cy:.1f}" r="5" fill="{IVORY}" stroke="#07090D" stroke-width="1.5"/>'
    p, rho, T = fly.air(h)
    mk = [(STEEL, False, False, ""), (STEEL, True, False, ""), (IVORY, False, False, "")]
    if phone:
        rows = [(STEEL, False, False, f"Pressure {100 * p / P0:.0f}%")] + ([] if flat else [(IVORY, False, False, f"Gravity {fly.g_pct(h):.1f}%")])
        cw_ = 142
        c, hh3 = card(gx(G, .46), (cy - 12 - (24 + 21 * len(rows) + 12) if cy > G["ytop"] + 70 else cy + 12), cw_, f"{h:g} km up", rows, True, fz)
    else:
        rows = [(STEEL, False, False, f"Air pressure {100 * p / P0:.1f}% of sea level"), (STEEL, True, False, f"Air density {100 * rho / R0_:.1f}% of sea level")]
        rows += [] if flat else [(IVORY, False, False, f"Gravity {fly.g_pct(h):.1f}% of surface")]
        c, hh3 = card(gx(G, .4), (cy - 12 - (24 + 21 * len(rows) + 12) if cy > G["ytop"] + 150 else cy + 12), 250, f"{h:g} km up", rows, True, fz)
    out += c
    if flat:
        out += chip(gx(G, .46) if not phone else gx(G, .12), hy(G, hmax * .62), "Gravity by height: this model doesn’t say", CLAY, "start", dashed=True, size=fz)
    if not phone and not zoom:
        out += chip(gx(G, .99), hy(G, hmax) - 30, "The ISS orbits at 408 km: off the top, where gravity is 88%" if not flat else "The ISS orbits at 408 km: off the top", IVORY, "end", size=fz)
    return out


# ------------------------------------------------------------------ the toy air
def toy_particles(g, T, n=230, seed=11):
    """quantile sampling of exp(-z/H): the same particles move up and down as the sliders change, nothing jumps"""
    H = 1.380649e-23 * T / (28.9644 * 1.66053906660e-27 * 9.80665 * g) / 1000.0     # km
    rng = random.Random(seed)
    pts = []
    for i in range(n):
        u = (i + .5) / n
        pts.append((-H * math.log(1 - u), rng.uniform(0.04, .96), rng.uniform(0, 2 * math.pi)))
    return H, pts


def toy_svg(G, g=1.0, T=288.15):
    fz, phone = G["fz"], G["phone"]
    H, pts = toy_particles(g, T)
    top_km = 40.0
    if phone:
        bx, bw, y0, y1 = 24, 150, G["y0"], G["ytop"]
        px0, px1 = 200, 352
    else:
        bx, bw, y0, y1 = 76, 330, G["y0"], G["ytop"]
        px0, px1 = 440, 700
    ppk = (y0 - y1) / top_km
    out = f'<rect x="{bx}" y="{y1}" width="{bw}" height="{y0 - y1}" fill="#0C0F16" fill-opacity=".5" stroke="{IVORY}" stroke-opacity=".5"/>'
    out += f'<path d="M{bx} {y1}H{bx + bw}" stroke="{IVORY}" stroke-width="2" stroke-dasharray="6 5" stroke-opacity=".8"/>'
    out += f'<rect x="{bx - 8}" y="{y0}" width="{bw + 16}" height="{10 if phone else 14}" fill="#16233B" stroke="{IVORY}" stroke-opacity=".3"/>'
    left = 0
    bins = [0] * 20
    for z, ux, ang in pts:
        if z > top_km:
            left += 1
            continue
        x = bx + 8 + ux * (bw - 16)
        y = y0 - z * ppk
        L = (2.6 + 3.4 * math.sqrt(T / 288.15)) * (1 if not phone else .8)
        out += (f'<path d="M{x:.1f} {y:.1f}l{L * math.cos(ang):.1f} {L * math.sin(ang):.1f}" stroke="{AIR_C}" stroke-opacity=".35" stroke-width="1.6" stroke-linecap="round"/>'
                f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{2.3 if not phone else 2.0}" fill="{AIR_C}" fill-opacity=".85"/>')
        bins[min(19, int(z / 2))] += 1
    if left:
        out += arrow(bx + bw / 2, y1 - 4, 0, -1, 24, IVORY, 2.4, None, 9)
        out += chip(bx + bw / 2 + 16, y1 - 20, f"{100 * left / len(pts):.0f}% have left the top", IVORY, "start", size=fz)
    else:
        out += label(bx + bw / 2, y1 - 8, "The box is open at the top", fz, "middle", .75)
    if not phone:
        for k_ in (0, 10, 20, 30, 40):
            out += label(bx - 12, y0 - k_ * ppk + 4, f"{k_}", fz, "end", .7)
        out += label(bx - 12, y1 - 12, "km", fz, "end", .7)
    out += label(bx + bw / 2, y0 + (32 if not phone else 28), "A toy box, 40 km tall: made up so the idea is visible" if not phone else "Toy box, 40 km tall", fz, "middle", .7)
    mx = max(bins) or 1
    out += f'<path d="M{px0} {y1}V{y0}" stroke="{IVORY}" stroke-opacity=".5"/>'
    for i, b in enumerate(bins):
        yb = y0 - (i + 1) * 2 * ppk
        out += f'<rect x="{px0}" y="{yb + 1:.1f}" width="{(px1 - px0) * .9 * b / mx:.1f}" height="{2 * ppk - 2:.1f}" fill="{STEEL}" fill-opacity=".45"/>'
    sc = (px1 - px0) * .9 / mx * len(pts) * (2 / H)
    cpts = [(px0 + min(sc * math.exp(-z / H), (px1 - px0)), y0 - z * ppk) for z in [i * top_km / 80 for i in range(81)]]
    out += f'<path d="M{"L".join(f"{x:.1f},{y:.1f}" for x, y in cpts)}" fill="none" stroke="{IVORY}" stroke-width="2" stroke-dasharray="5 4"/>'
    half = H * math.log(2)
    if half < top_km:
        yh = y0 - half * ppk
        out += f'<path d="M{bx} {yh:.1f}H{px1}" stroke="{IVORY}" stroke-opacity=".8" stroke-dasharray="2 4"/>'
        out += chip(px1, yh - 16, f"Half the air is below {half:.1f} km", IVORY, "end", size=fz)
    out += label(px0, (y1 - 10) if not phone else (y0 + 28), "How crowded, by height" if not phone else "How crowded", fz, "start", .8)
    return out, H, left / len(pts)


# ------------------------------------------------------------------ screens
def air_screen(view="real", h=11.0, g=1.0, T=288.15, phone=False, flat=False, why="stated", zoom=False):
    G = geom(phone, zoom and view == "real", view == "toy")
    if view == "real":
        svg = real_svg(G, h, flat)
        take = "Pressure halves about every 5.5 km." if zoom else ("The air thins because the air above squeezes it." if phone else "Gravity hardly weakens up there. The air thins because the air above squeezes the air below.")
        top = "Globe model · air column · The air" if not phone else "Globe model · air column"
    else:
        svg, H, left = toy_svg(G, g, T)
        take = "Turn gravity down and the air spreads out. Turn it up and it packs close." if not phone else "Less gravity, and the air spreads out and leaks away."
        top = "Toy air · not to scale"
    if flat:
        top = sa.flat_top("earth", False).replace("Earth frame", "air column" if view == "real" else "toy air").replace("Monopole disc · ", "")
    pan = panel(acc("air", {"air": air_panel_body(view, h, g, T, phone, flat, why, zoom)}, "flat" if flat else "globe", fm.section("monopole", False) if flat else ""), 359 if phone else 340, phone)
    extra = ""
    if flat and why != "stated" and view == "real":
        extra = f'<div class="fm-st-note">{fs.notice("Why the air stays, and gravity by height: this model doesn’t say, so no line is drawn.")}</div>'
    pause = "" if (view == "real" or phone) else f'<button class="fo-pause" type="button" aria-label="Pause the air">{sa.ICON["pause"]}</button>'
    hint = ("Drag the height slider, or tap a place on the graph" if view == "real" else "The dots keep moving until you pause them") if not extra else ""
    return screen(svg, top, pan, hint, take, "", extra + pause, G["g"], flat)


# ------------------------------------------------------------------ the panel
def air_panel_body(view, h, g, T, phone, flat=False, why="stated", zoom=False):
    b = ""
    if flat:
        rows = ([("S", "Why the air stays:", "the flat sources give a reason (density and buoyancy). Source line: Karan to quote and cite.")] if why == "stated" else
                [("D", "Why the air stays:", "no source states a reason, so none is drawn.")])
        rows.append(("D", "Gravity by height:", "no source gives a rule, so no line is drawn."))
        b += fs.state_block(rows, "What each source covers")
    b += sa.seg("Show", [("real", "Real air"), ("toy", "Toy air")], 0 if view == "real" else 1,
                "A graph of measured air." if view == "real" else "A toy: the dots and heights are made up so the idea is visible.")
    tone = "model-flat" if flat else "model-globe"
    if view == "real":
        b += sa.seg("Height range", [("all", "Up to 100 km"), ("low", "Low air, 20 km")], 1 if zoom else 0, "Zoom in to see where the pressure halves.")
        b += slider_t("Height", f"{h:g} km", h / (20.0 if zoom else 100.0), [(0, "0"), (.5, "10 km" if zoom else "50 km"), (1.0, "20 km" if zoom else "100 km")], "Drag, or choose a place.")
        chips = "".join(f'<button class="chip-btn place-chip" type="button" aria-pressed="{"true" if abs(h - v) < .01 else "false"}">{t}</button>' for v, t in ((0, "Sea level"), (8.8, "Everest 8.8 km"), (11, "Airliners 11 km"), (30, "Balloons 30 km"), (100, "100 km")))
        b += f'<div class="chips">{chips}</div>'
        p, rho, _ = fly.air(h)
        rows = fs.readout("Air pressure", f"{p / 1000:.2f}" if p >= 100 else f"{p:.3g}", tone, ("kPa" if p >= 100 else "Pa") + f" · {100 * p / P0:.1f}%")
        rows += fs.readout("Air density", f"{rho:.3g}", tone, f"kg/m³ · {100 * rho / R0_:.1f}%")
        if not flat:
            rows += fs.readout("Gravity", f"{fly.g_pct(h):.1f}%", tone, f"{fly.G_STD * fly.g_pct(h) / 100:.2f} m/s²")
        else:
            rows += fs.readout("Gravity by height", "", "model-flat", none=True)
        rows += fs.readout("Pressure halves every", f"{fly.half_height_km():.1f}", tone, "km")
        b += '<div class="fo-rows">' + rows + "</div>"
        b += '<p class="hint">The percentages are shares of the sea-level value' + ("" if flat else ", and for gravity of its surface value") + ".</p>"
        b += ('<p class="hint">Air thins with height mainly because the air above squeezes the air below. ' + ("" if flat else "Gravity is hardly weaker over the whole depth of the air: 97% of its surface value at 100 km.") + "</p>")
        b += '<p class="chips-title">Why it doesn’t escape, in km/s</p>'
        vm, ve = fly.mean_speed() / 1000, fly.escape_speed() / 1000
        b += bar_row("A typical air molecule", vm / 12.0, f"{vm:.2f}", tone) + bar_row("Escape speed", ve / 12.0, f"{ve:.1f}", "observed")
        b += '<p class="hint">Escape speed is the speed a molecule would need to leave for good. Almost none reach it.</p>'
        b += '<p class="hint">Why the air turns with us: friction with the ground drags it along. <a class="link-quiet" href="#/demo/spinning-air">See it in Spinning air</a></p>'
    else:
        b += slider_t("Gravity (toy)", f"{g:g}×", (math.log(g, 5) + 1) / 2, [(0, "⅕×"), (.5, "Earth"), (1, "5×")], "Less gravity, and the air spreads out.")
        b += slider_t("Temperature", f"{T:.0f} K", (T - 100) / 500, [(0, "100 K"), ((288.15 - 100) / 500, "Earth"), (1, "600 K")], "Warmer air puffs out higher.")
        b += sa.field("", sa.btn("Pause the air", "primary", sa.ICON["pause"]))
        b += sa.field("", sa.btn("Back to Earth’s numbers", "quiet", disabled=(g == 1.0 and abs(T - 288.15) < 1)))
        H, pts = toy_particles(g, T)
        left = sum(1 for z, _, _ in pts if z > 40.0) / len(pts)
        vm = fly.mean_speed(T)
        ve = math.sqrt(2 * fly.G_STD * g * fly.R_EQ)
        rows = fs.readout("Scale height", f"{H:.1f}", tone, "km")
        rows += fs.readout("Half the air is below", f"{H * math.log(2):.1f}", tone, "km")
        rows += fs.readout("Left the top of the box", f"{100 * left:.0f}%", tone)
        rows += fs.readout("Escape ÷ molecule speed", f"{ve / vm:.0f}", tone, "times")
        b += '<div class="fo-rows">' + rows + "</div>"
        b += '<p class="hint">Scale height is how far you go up for the air to thin to about 37% (a little over a third) of its value. Real air halves every 5.5 km; the toy has one temperature all the way up, so its numbers differ a little.</p>'
    return b
