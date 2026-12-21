"""Demo 9, section 3 "The air": a column of air with a density strip (linear and log) beside a graph (pressure and density on a log axis; a Gravity tab on a linear axis to 450 km),
a toy air column (fixed 0 to 100 km view, Zoom out steps), and the panel.   Not run on its own.
Follows ARCHITECTURE 6.13.5 (D93). People are not drawn here; the air is a measurement and shows on both models."""
import math
import random

import air
import fly
from fly_parts import *

AIR_C = "#D6E6F7"
LOG_LO = {"all": -7.0, "zoom": -2.0}          # log10 of the fraction at the left edge (percent: 0.00001% and 1%)
ZOOMS = [100, 1000, 10000, 100000]


def geom(phone, tab="air", zoom=False, toy=False):
    hmax = 450.0 if tab == "grav" else (20.0 if zoom else 100.0)
    if phone:
        return dict(g=PHONE, phone=True, sx=14, sw=20, lx=38, lw=8, gx0=96, gx1=356, y0=262, ytop=176, fz=12, hmax=hmax)
    return dict(g=DESK, phone=False, sx=56, sw=44, lx=104, lw=14, gx0=210, gx1=700, y0=520, ytop=212, fz=12, hmax=hmax)


def hy(G, h):
    return G["y0"] - (G["y0"] - G["ytop"]) * h / G["hmax"]


def gx(G, frac):
    return G["gx0"] + (G["gx1"] - G["gx0"]) * frac


def curve(G, fn, colour, w=3, dash=None, n=161):
    pts = [(fn(h), h) for h in [i * G["hmax"] / (n - 1) for i in range(n)]]
    pts = [(gx(G, x), hy(G, h)) for x, h in pts]
    da = f' stroke-dasharray="{dash}"' if dash else ""
    return f'<path d="M{"L".join(f"{x:.1f},{y:.1f}" for x, y in pts)}" fill="none" stroke="{colour}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"{da}/>'


P0 = fly.air(0)[0]
R0_ = fly.air(0)[1]


def lfrac(frac, lo):
    """position 0..1 on a log axis whose left edge is 10**lo and right edge is 1"""
    return max(0.0, (math.log10(max(frac, 10 ** lo)) - lo) / (-lo))


def pos_p(lo):
    return lambda h: lfrac(fly.air(h)[0] / P0, lo)


def pos_d(lo):
    return lambda h: lfrac(fly.air(h)[1] / R0_, lo)


def pos_g(h):
    return fly.g_pct(h) / 100.0


# ------------------------------------------------------------------ the real air
def strips(G, hmax_air, tab):
    """the density strip: linear (opacity = density / sea level) and a thin log one; each names its scale"""
    out = ""
    sx, sw, lx, lw, phone = G["sx"], G["sw"], G["lx"], G["lw"], G["phone"]
    if tab == "grav":
        top = hy(G, 100.0)
        out += f'<rect x="{sx}" y="{top:.1f}" width="{sw}" height="{G["y0"] - top:.1f}" fill="{AIR_C}" fill-opacity=".35" stroke="{IVORY}" stroke-opacity=".5"/>'
        out += label(G["sx"], top - 22, "The air:", G["fz"], "start", .85) + label(G["sx"], top - 7, "0 to 100 km", G["fz"], "start", .85) if not phone else label(G["sx"], top - 10, "Air", G["fz"], "start", .85)
    else:
        step = 0.25 if hmax_air <= 20 else 1.0
        n = int(round(hmax_air / step))
        for i in range(n):
            y1, y2 = hy(G, (i + 1) * step), hy(G, i * step)
            d = fly.air((i + .5) * step)[1] / R0_
            out += f'<rect x="{sx}" y="{y1:.1f}" width="{sw}" height="{y2 - y1 + .6:.1f}" fill="{AIR_C}" fill-opacity="{.86 * d + .02:.3f}"/>'
            lg = lfrac(d, LOG_LO["zoom" if hmax_air <= 20 else "all"])
            out += f'<rect x="{lx}" y="{y1:.1f}" width="{lw}" height="{y2 - y1 + .6:.1f}" fill="{AIR_C}" fill-opacity="{.86 * lg + .02:.3f}"/>'
        out += f'<rect x="{sx}" y="{hy(G, hmax_air):.1f}" width="{sw}" height="{G["y0"] - hy(G, hmax_air):.1f}" fill="none" stroke="{IVORY}" stroke-opacity=".5"/>'
        out += f'<rect x="{lx}" y="{hy(G, hmax_air):.1f}" width="{lw}" height="{G["y0"] - hy(G, hmax_air):.1f}" fill="none" stroke="{IVORY}" stroke-opacity=".5"/>'
    out += f'<rect x="{sx - 8}" y="{G["y0"]}" width="{(lx + lw if tab != "grav" else sx + sw) - sx + 16}" height="{10 if phone else 14}" fill="#16233B" stroke="{IVORY}" stroke-opacity=".3"/>'
    if tab != "grav":
        if not phone:
            out += label(sx, G["y0"] + 32, "Linear", G["fz"], "start", .85) + label(lx - 2, G["y0"] + 32, "Log", G["fz"], "start", .85)
            out += label(sx, G["y0"] + 48, "Darker is denser", G["fz"], "start", .65)
    return out


def real_svg(G, h=11.0, flat=False, tab="air"):
    fz, phone, hmax = G["fz"], G["phone"], G["hmax"]
    zoom = tab == "air" and hmax < 100
    lo = LOG_LO["zoom" if zoom else "all"]
    out = strips(G, 20.0 if zoom else 100.0, tab)
    # the graph box and its axes
    if tab == "grav":
        xs = [(0, "0%"), (.25, "25%"), (.5, "50%"), (.75, "75%"), (1.0, "100%")]
        ticks = (0, 100, 200, 300, 400)
    else:
        decs = list(range(int(lo), 1, 2 if not zoom else 1))
        xs = [((d - lo) / (-lo), (f"{10 ** (d + 2):g}%" if d + 2 >= 0 else f"{10 ** (d + 2):.{-(d + 2)}f}%")) for d in range(int(lo), 1)]
        keep = {0, len(xs) - 1} | set(range(0, len(xs), 2 if not zoom else 1))
        xs = [x for i, x in enumerate(xs) if i in keep]
        ticks = (0, 5, 10, 15, 20) if zoom else (0, 20, 40, 60, 80, 100)
    for f, txt in xs:
        out += f'<path d="M{gx(G, f):.1f} {hy(G, hmax):.1f}V{G["y0"]}" stroke="{IVORY}" stroke-opacity="{.5 if f in (0, 1) else .12}"/>'
        if not phone or (f > 0.02 and (len(xs) <= 5 or txt in ("100%", "1%", "0.0001%", "0%", "50%"))):
            out += label(gx(G, f), G["y0"] + (24 if not phone else 18), txt, fz, "middle", .8)
    if not phone:
        out += label((G["gx0"] + G["gx1"]) / 2, G["y0"] + 44, ("% of the surface value, linear scale" if tab == "grav" else "% of the sea-level value, log scale: each step is 100 times less"), fz, "middle", .75)
    for hh in ticks:
        y = hy(G, hh)
        edge = hh in (0, hmax)
        out += f'<path d="M{G["gx0"]:.1f} {y:.1f}H{G["gx1"]:.1f}" stroke="{IVORY}" stroke-opacity="{.5 if edge else .1}"/>'
        out += label(G["gx0"] - 8, y + 4, f"{hh} km", fz, "end", .8)
    if tab == "grav":
        if not flat:
            out += curve(G, pos_g, IVORY, 3.4)
            for hm, txt in ((100, "100 km: 96.9%"), (408, "The ISS, 408 km: 88.3%")):
                cx_, cy_ = gx(G, pos_g(hm)), hy(G, hm)
                out += f'<circle cx="{cx_:.1f}" cy="{cy_:.1f}" r="5" fill="{IVORY}" stroke="#07090D" stroke-width="1.5"/>'
                if hm == 408:
                    out += (chip(G["gx1"] - 8, cy_ + 28, txt, IVORY, "end", size=fz) if not phone else label(cx_ - 12, cy_ + 4, "ISS 408 km: 88.3%", fz, "end", .95))
                else:
                    out += (chip(cx_ - 14, cy_ + 28, txt, IVORY, "end", size=fz) if not phone else label(cx_ - 10, cy_ - 8, "100 km: 96.9%", fz, "end", .95))
        else:
            out += f'<path d="M{gx(G, .965):.1f} {hy(G, hmax):.1f}V{G["y0"]}" stroke="{CLAY}" stroke-width="2" stroke-dasharray="3 5" stroke-opacity=".7"/>'
            out += chip(gx(G, .08), hy(G, hmax * .5), "Gravity by height: this model doesn’t say", CLAY, "start", dashed=True, size=fz) if not phone else \
                label(gx(G, .02), hy(G, hmax * .5), "Gravity by height: doesn’t say", fz, "start", .95, CLAY)
        return out
    pf, df = pos_p(lo), pos_d(lo)
    out += curve(G, pf, STEEL, 3.2)
    out += curve(G, df, STEEL, 2.2, "6 4")
    hh_ = fly.half_height_km()
    if zoom:
        for i, txt in ((1, "½ at 5.5 km"), (2, "¼ at 11 km"), (3, "⅛ at 16.4 km")):
            h_ = hh_ * i
            xx = gx(G, pf(h_))
            out += f'<path d="M{G["gx0"]:.1f} {hy(G, h_):.1f}H{xx:.1f}" stroke="{STEEL}" stroke-opacity=".7" stroke-dasharray="2 4"/>' + label(xx + 10, hy(G, h_) + 4, txt, fz, "start", .95)
        out += f'<path d="M{G["gx0"] - 5:.1f} {hy(G, 8.8):.1f}h10" stroke="{IVORY}" stroke-width="2"/>' + label(gx(G, pf(8.8)) + 10, hy(G, 8.8) + 4 + (14 if not phone else 12), "Mount Everest, 8.8 km", fz, "start", .85)
    else:
        for hm in (hh_, 8.8, 10.7):
            out += f'<path d="M{G["sx"] - 6}  {hy(G, hm):.1f}h6" stroke="{IVORY}" stroke-width="1.6"/>'
        out += f'<path d="M{G["gx0"]:.1f} {hy(G, 100):.1f}H{G["gx1"]:.1f}" stroke="{IVORY}" stroke-opacity=".8" stroke-dasharray="6 4"/>'
        out += label(G["gx1"], hy(G, 100) + (-8 if not phone else 14), "Kármán line, 100 km (a convention)" if not phone else "100 km (a convention)", fz, "end", .85)
        if not phone:
            out += chip(gx(G, .42), hy(G, 80), "Pressure halves about every 5.5 km", STEEL, "start", size=fz)
    cy = hy(G, h)
    out += f'<path d="M{G["sx"] - 8:.1f} {cy:.1f}H{G["gx1"]:.1f}" stroke="{IVORY}" stroke-width="1.4" stroke-dasharray="6 4" stroke-opacity=".9"/>'
    for fn in (pf, df):
        out += f'<circle cx="{gx(G, fn(h)):.1f}" cy="{cy:.1f}" r="5" fill="{STEEL}" stroke="#07090D" stroke-width="1.5"/>'
    p, rho, T = fly.air(h)
    if phone:
        return out                                   # on a phone the cursor's numbers are in the caption strip above the sheet
    rows = [(STEEL, False, False, f"Air pressure {100 * p / P0:.3g}% of sea level"), (STEEL, True, False, f"Air density {100 * rho / R0_:.3g}% of sea level")]
    cw_ = 262
    cxx = gx(G, .02)
    ch_ = 24 + 21 * len(rows) + 12
    cyy = cy - 14 - ch_ if cy - 14 - ch_ >= G["ytop"] - 30 else cy + 14
    c, hh3 = card(cxx, cyy, cw_, f"{h:g} km up", rows, True, fz)
    out += c
    return out


# ------------------------------------------------------------------ the toy air
def toy_particles(g, T, n=230, seed=11):
    """quantile sampling of exp(-z/H): the same particles move up and down as the sliders change, nothing jumps"""
    H = fly.h_iso_km(T, g * fly.G_MEAS)
    rng = random.Random(seed)
    pts = []
    for i in range(n):
        u = (i + .5) / n
        pts.append((-H * math.log(1 - u), rng.uniform(0.04, .96), rng.uniform(0, 2 * math.pi)))
    return H, pts


def toy_svg(G, g=1.0, T=288.15, view=100):
    fz, phone = G["fz"], G["phone"]
    H, pts = toy_particles(g, T)
    H0 = fly.h_iso_km(288.15, fly.G_MEAS)
    if phone:
        bx, bw, y0, y1 = 70, 140, G["y0"], G["ytop"] + 8
        px0, px1 = 232, 356
    else:
        bx, bw, y0, y1 = 120, 330, G["y0"], G["ytop"]
        px0, px1 = 500, 710
    ppk = (y0 - y1) / view
    out = f'<rect x="{bx}" y="{y1}" width="{bw}" height="{y0 - y1}" fill="#0C0F16" fill-opacity=".5" stroke="{IVORY}" stroke-opacity=".5"/>'
    out += f'<rect x="{bx - 8}" y="{y0}" width="{bw + 16}" height="{10 if phone else 14}" fill="#16233B" stroke="{IVORY}" stroke-opacity=".3"/>'
    above = 0
    nb = 20
    bins = [0] * nb
    for z, ux, ang in pts:
        if z > view:
            above += 1
            continue
        x = bx + 8 + ux * (bw - 16)
        y = y0 - z * ppk
        L = (2.6 + 3.4 * math.sqrt(T / 288.15)) * (1 if not phone else .8)
        out += (f'<path d="M{x:.1f} {y:.1f}l{L * math.cos(ang):.1f} {L * math.sin(ang):.1f}" stroke="{AIR_C}" stroke-opacity=".35" stroke-width="1.6" stroke-linecap="round"/>'
                f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{2.3 if not phone else 2.0}" fill="{AIR_C}" fill-opacity=".85"/>')
        bins[min(nb - 1, int(z / view * nb))] += 1
    pct = fly.pct_above(view, T, g * fly.G_MEAS)
    if above:
        out += arrow(bx + bw / 2, y1 - 4, 0, -1, 24, IVORY, 2.4, None, 9)
        out += chip(bx + bw / 2 + 16, y1 - 20, f"{pct:.0f}% of the air is above this picture" if not phone else f"{pct:.0f}% is above", IVORY, "start" if not phone else "end" if False else "start", size=fz)
    else:
        out += label(bx + bw / 2, y1 - 8, "The box is open at the top", fz, "middle", .75)
    kt = [view * i / 4 for i in range(5)]
    for k_ in kt:
        out += f'<path d="M{bx - 4:.1f} {y0 - k_ * ppk:.1f}h4" stroke="{IVORY}" stroke-opacity=".6"/>' + label(bx - 8, y0 - k_ * ppk + 4, f"{k_:,.0f}" + (" km" if k_ == kt[-1] else ""), fz, "end", .8)
    out += label(bx + bw / 2, y0 + (34 if not phone else 30), (f"A toy: 0 to {view:,} km, made up so the idea is visible" if not phone else f"Toy: 0 to {view:,} km"), fz, "middle", .75)
    mx = max(bins) or 1
    out += f'<path d="M{px0} {y1}V{y0}" stroke="{IVORY}" stroke-opacity=".5"/>'
    for i, b in enumerate(bins):
        yb = y0 - (i + 1) * view / nb * ppk
        out += f'<rect x="{px0}" y="{yb + 1:.1f}" width="{(px1 - px0) * .9 * b / mx:.1f}" height="{view / nb * ppk - 2:.1f}" fill="{STEEL}" fill-opacity=".45"/>'
    def expect(Hx):
        return [len(pts) * (math.exp(-(i * view / nb) / Hx) - math.exp(-((i + 1) * view / nb) / Hx)) for i in range(nb)]
    cid = uid("hc")
    out += f'<clipPath id="{cid}"><rect x="{px0}" y="{y1}" width="{px1 - px0}" height="{y0 - y1}"/></clipPath><g clip-path="url(#{cid})">'
    for Hx, dash, w, op in ((H0, "2 4", 1.6, .55), (H, "5 4", 2.2, 1.0)):
        ex = expect(Hx)
        pts_ = [(px0 + (px1 - px0) * .9 * ex[i] / mx, y0 - (i + .5) * view / nb * ppk) for i in range(nb)]
        out += f'<path d="M{"L".join(f"{x:.1f},{y:.1f}" for x, y in pts_)}" fill="none" stroke="{IVORY}" stroke-opacity="{op}" stroke-width="{w}" stroke-dasharray="{dash}"/>'
    out += "</g>"
    out += label(px0, y1 - 10 if not phone else y0 + 30, "How crowded, by height" if not phone else "How crowded", fz, "start", .8)
    if not phone:
        out += label(px0, y0 + 34, "Dashed: this toy · dotted: Earth today", fz, "start", .7)
    half = H * math.log(2)
    if half < view:
        yh = y0 - half * ppk
        out += f'<path d="M{bx} {yh:.1f}H{px1}" stroke="{IVORY}" stroke-opacity=".8" stroke-dasharray="2 4"/>'
        if not phone:
            out += chip(px1, yh - 16, f"Half the air is below {half:.3g} km", IVORY, "end", size=fz)
    return out, H, pct


# ------------------------------------------------------------------ screens
def air_screen(view="real", h=11.0, g=1.0, T=288.15, phone=False, flat=False, why="none", zoom=False, tab="air", tv=100):
    G = geom(phone, tab if view == "real" else "air", zoom and view == "real" and tab == "air", view == "toy")
    if view == "real":
        svg = real_svg(G, h, flat, tab)
        if tab == "grav":
            take = "Gravity is still 97% of its surface value at 100 km."
        elif zoom:
            take = "Pressure halves about every 5.5 km."
        else:
            take = "The air thins because the air above squeezes it." if phone else "The air thins because the air above squeezes the air below."
        top = "Globe model · air column" if phone else "Globe model · air column · The air"
    else:
        svg, H, pct = toy_svg(G, g, T, tv)
        take = "Less gravity, and the air spreads out."
        top = "Toy air · not to scale"
    if flat:
        top = ds.pill("Flat model") if phone else sa.flat_top("earth", False).replace("Earth frame", "air column" if view == "real" else "toy air").replace("Monopole disc · ", "")
    pan = panel(acc("air", {"air": air_panel_body(view, h, g, T, phone, flat, why, zoom, tab, tv)}, "flat" if flat else "globe", fm.section("monopole", False) if flat else ""), 359 if phone else 340, phone)
    extra = ""
    if flat and why != "stated" and view == "real" and tab == "air":
        extra = f'<div class="fm-st-note fo-wide">{fs.notice("Why the air stays: this model doesn’t say." if phone else "Why the air stays: this model doesn’t say, so none is drawn. The air’s thinning with height is measured, so it shows.")}</div>'
    if flat and view == "toy":
        extra = f'<div class="fm-st-note fo-wide">{fs.notice("Why the air stays: this model doesn’t say, so the toy is not drawn." if phone else "Why the air stays: this model doesn’t say, so the toy is not drawn. The globe’s toy would not be the flat model’s answer.")}</div>'
        svg = ""
    pause = "" if (view == "real" or (flat and view == "toy")) else f'<button class="fo-pause{" is-ph" if phone else ""}" type="button" aria-label="Pause the air">{sa.ICON["pause"]}</button>'
    hint = ("Drag the height slider, or tap a place on the graph" if view == "real" else "The dots keep moving until you pause them") if not extra else ""
    cap, legend = "", ""
    if phone and view == "real":
        p_, r_, _ = fly.air(h)
        if tab == "grav":
            cap = f"<b>{h:g} km up</b>" + ("" if flat else f" · Gravity {fly.g_pct(h):.1f}% of surface")
            legend = "Axis: % of the surface value, linear"
        else:
            cap = f"<b>{h:g} km up</b> · Pressure {100 * p_ / P0:.3g}% · Density {100 * r_ / R0_:.3g}%" + ("" if flat else f" · Gravity {fly.g_pct(h):.1f}%")
            legend = "Bars: left linear, right log · axis: % of sea level, log"
    return screen(svg, top, pan, hint, take if not (flat and view == "toy") else "", legend, extra + pause, G["g"], flat, "air", cap)


# ------------------------------------------------------------------ the panel
def air_panel_body(view, h, g, T, phone, flat=False, why="none", zoom=False, tab="air", tv=100):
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
        b += sa.seg("Graph", [("air", "Pressure and density"), ("grav", "Gravity")], 0 if tab == "air" else 1, "Pressure on a log axis; gravity on a linear one, to 450 km.")
        if tab == "air":
            b += sa.seg("Height range", [("all", "Up to 100 km"), ("low", "Low air, 20 km")], 1 if zoom else 0, "Zoom in to see where the pressure halves.")
        hm = 450.0 if tab == "grav" else (20.0 if zoom else 100.0)
        b += slider_t("Height", f"{h:g} km", h / hm, [(0, "0"), (.5, f"{hm / 2:g} km"), (1.0, f"{hm:g} km")], "Drag, or choose a place.")
        chips = "".join(f'<button class="chip-btn place-chip" type="button" aria-pressed="{"true" if abs(h - v) < .01 else "false"}">{t}</button>' for v, t in ((0, "Sea level"), (8.8, "Everest 8.8 km"), (10.7, "Airliners 10.7 km"), (30, "Balloons 30 km"), (100, "100 km")))
        b += f'<div class="chips">{chips}</div>'
        p, rho, _ = fly.air(h)
        rows = fs.readout("Air pressure", f"{p / 1000:.2f}" if p >= 100 else f"{p:.3g}", tone, ("kPa" if p >= 100 else "Pa") + f" · {100 * p / P0:.3g}%")
        rows += fs.readout("Air density", f"{rho:.3g}", tone, f"kg/m³ · {100 * rho / R0_:.3g}%")
        if not flat:
            rows += fs.readout("Gravity", f"{fly.g_pct(h):.1f}%", tone, f"{fly.G_STD * fly.g_pct(h) / 100:.2f} m/s²")
        else:
            rows += fs.readout("Gravity by height", "", "model-flat", none=True)
        rows += fs.readout("Pressure halves every", f"{fly.half_height_km():.1f}", tone, "km, at the bottom")
        b += '<div class="fo-rows">' + rows + "</div>"
        b += '<p class="hint">The percentages are shares of the sea-level value' + ("" if flat else ", and for gravity of its surface value") + ". The strips name their scales: the wide one is linear (so the air visibly vanishes), the thin one is log.</p>"
        b += '<p class="hint">Air thins with height mainly because the air above squeezes the air below. The pressure halves about every 5.5 km at the bottom.' + ("" if flat else " Gravity is still 97% of its surface value at 100 km, where the air is almost gone.") + "</p>"
        b += '<p class="chips-title">Why it doesn’t escape, in km/s</p>'
        vm, ve = fly.mean_speed() / 1000, fly.escape_speed() / 1000
        b += bar_row("A typical air molecule", vm / 12.0, f"{vm:.2f}", tone) + bar_row("Escape speed", ve / 12.0, f"{ve:.1f}", "observed")
        b += '<p class="hint">Escape speed is the speed a molecule would need to leave for good. Almost none reach it: the chance is 1 in 10^328.</p>' if not flat else \
             '<p class="hint">Escape speed is a number from the globe model’s gravity; this model says nothing about it.</p>'
        b += '<p class="hint">Why the air turns with us: friction with the ground drags it along. <a class="link-quiet" href="#/demo/spinning-air">See it in Spinning air</a></p>'
    else:
        b += slider_t("Gravity (the planet’s)", f"{g:g}×", (math.log10(g) + 3) / 4, [(0, "0.001×"), (.75, "Earth"), (1, "10×")], "Less gravity, and the air spreads out.")
        b += slider_t("Temperature", f"{T:.0f} K", (T - 150) / 2850, [(0, "150 K"), ((288.15 - 150) / 2850, "Earth"), (1, "3,000 K")], "Warmer air puffs out higher.")
        zc = "".join(f'<button class="chip-btn place-chip" type="button" aria-pressed="{"true" if v == tv else "false"}">{v:,} km</button>' for v in ZOOMS)
        b += sa.field("Zoom out", f'<div class="chips">{zc}</div>', "How tall the picture is. The ruler always shows the km.")
        b += sa.field("", sa.btn("Pause the air", "primary", sa.ICON["pause"]))
        b += sa.field("", sa.btn("Back to Earth’s numbers", "quiet", disabled=(g == 1.0 and abs(T - 288.15) < 1)))
        H, pts = toy_particles(g, T)
        pct = fly.pct_above(tv, T, g * fly.G_MEAS)
        vm = fly.mean_speed(T)
        ve = math.sqrt(2 * fly.G_MEAS * g * fly.RM)
        tl = fly.timelapse(T, g * fly.G_MEAS)
        rows = fs.readout("Scale height", f"{H:,.1f}", tone, "km")
        rows += fs.readout("Half the air is below", f"{H * math.log(2):,.1f}", tone, "km")
        rows += fs.readout("Above this picture", f"{pct:.0f}%", tone, f"of the air · picture is {tv:,} km tall")
        rows += fs.readout("Chance a molecule escapes", fly.esc_text(T, g * fly.G_MEAS), tone, "per try at the top")
        rows += fs.readout("Escape ÷ molecule speed", f"{ve / vm:.0f}", tone, "times")
        rows += fs.readout("Time-lapse", f"×{tl:,.0f}" if tl >= 10 else f"×{tl:.1f}", tone, f"1 s on screen is {tl:,.0f} s of the toy’s time")
        b += '<div class="fo-rows">' + rows + "</div>"
        b += '<p class="hint">Why it doesn’t escape: a molecule needs about 24 times its usual speed, and the chance of that falls off faster than anything. The leak only appears when gravity is turned down to a tiny fraction.</p>'
        b += '<p class="hint">A toy: one gas at one temperature, no wind, no weather, no layers. The real atmosphere’s temperature changes with height (see Real air).</p>'
    return b
