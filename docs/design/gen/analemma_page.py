"""Analemma in Sunrise & sunset: layout mock-up.   python3 analemma_page.py  ->  ../analemma.html
Serve the REPO ROOT (the page links ../../src/styles/app.css).

The Sun's position at the SAME CLOCK TIME every 4 days for a year (92 dots), the clock being local mean time at a fixed UTC offset (no daylight saving).
Every number here is computed in this file (NOAA's equation-of-time and declination series, good to about 0.1 min and 0.05 deg) so the figures have the right shape;
they are layout samples. Karan's analemmaPoints() and its tests decide the real ones. Flat model: the same subsolar point placed under the stated 5,000 km sun,
seen through the same observer-sky path (sunmath.flat_sun here; the app uses the flat core).
"""
import math
import os

import numpy as np

import disc_scale_page as ds
import geo
import sunmath

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "analemma.html")
LAND = geo.load_land(os.path.join(HERE, "land110.json"))
D2R = math.pi / 180
IVORY, GOLD, STEEL, CLAY, INK = "#F3EEE2", "#F2C56E", "#8DB6DD", "#E39A68", "#07090D"
FONT = 'font-family="Geist, sans-serif"'
YEAR_DAYS = 365
STEP = 4
DESK = dict(w=1100, h=640, phone=False)
PHONE = dict(w=375, h=700, phone=True)
K_EQ = 2 / math.pi                    # the shared Disc scale default (the Equator, D58)
R_DISC = K_EQ * 20015.0               # the disc's radius on that scale, km
LIT_KM = 14153.0 * K_EQ               # the circle of light on that scale

PLACES = {"hb": ("Hervey Bay", -25.29, 152.85, 10.0), "ldn": ("London", 51.51, -0.13, 0.0)}
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
MDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
SPECIAL = [(79, "March equinox", "20 Mar"), (172, "June solstice", "21 Jun"), (265, "September equinox", "22 Sep"), (355, "December solstice", "21 Dec")]
TODAY = 43                             # 12 Feb: the Sun 14 min behind the clock


def date_text(d):
    m = 0
    while d > MDAYS[m]:
        d -= MDAYS[m]
        m += 1
    return f"{d} {MONTHS[m]}"


# ------------------------------------------------------------------ the numbers (NOAA series)
def eot_dec(day, hour=12.0):
    g = 2 * math.pi / 365 * (day - 1 + (hour - 12) / 24)
    eot = 229.18 * (0.000075 + 0.001868 * math.cos(g) - 0.032077 * math.sin(g) - 0.014615 * math.cos(2 * g) - 0.040849 * math.sin(2 * g))
    dec = (0.006918 - 0.399912 * math.cos(g) + 0.070257 * math.sin(g) - 0.006758 * math.cos(2 * g) + 0.000907 * math.sin(2 * g) - 0.002697 * math.cos(3 * g) + 0.00148 * math.sin(3 * g)) / D2R
    return eot, dec


def globe_altaz(lat, dec, hh_deg):
    ph, d, h = lat * D2R, dec * D2R, hh_deg * D2R
    alt = math.asin(math.sin(ph) * math.sin(d) + math.cos(ph) * math.cos(d) * math.cos(h))
    az = math.atan2(math.sin(h), math.cos(h) * math.sin(ph) - math.tan(d) * math.cos(ph)) + math.pi
    return alt / D2R, (az / D2R) % 360


def point(place, hour, day, model="globe"):
    """the Sun at this clock time on this day, for one place: alt, az, and the point under it"""
    _, lat, lon, off = PLACES[place]
    eot, dec = eot_dec(day, hour - off)
    utc = hour - off
    sub_lon = ((-15 * (utc - 12) - eot / 4 + 180) % 360) - 180
    hh = lon - sub_lon
    if model == "globe":
        alt, az = globe_altaz(lat, dec, hh)
        shown = alt > 0
    else:
        f = sunmath.flat_sun(lat, lon, dec, sub_lon, R=R_DISC)
        alt, az, shown = f["alt"], f["az"], f["dist_ground"] <= LIT_KM
    return dict(day=day, eot=eot, dec=dec, alt=alt, az=az, sub_lon=sub_lon, shown=shown)


def figure(place, hour, model="globe"):
    days = list(range(1, YEAR_DAYS + 1, STEP))
    return [point(place, hour, d, model) for d in days]


# ------------------------------------------------------------------ small svg parts
def label(x, y, text, size=12, anchor="start", op=.92, colour=IVORY, weight=None):
    w = f' font-weight="{weight}"' if weight else ""
    return f'<text x="{x:.1f}" y="{y:.1f}" fill="{colour}" fill-opacity="{op}" font-size="{size}" text-anchor="{anchor}"{w} {FONT}>{text}</text>'


def chip(x, y, text, colour=IVORY, anchor="start", dashed=False, size=12):
    wd = 0.55 * size * len(text) + 20
    x0 = x if anchor == "start" else (x - wd if anchor == "end" else x - wd / 2)
    da = ' stroke-dasharray="3 3"' if dashed else ""
    return (f'<rect x="{x0:.1f}" y="{y - size - 1:.1f}" width="{wd:.1f}" height="{2 * size + 2:.1f}" rx="{size + 1}" fill="{INK}" fill-opacity=".82" stroke="{colour}" stroke-opacity=".6"{da}/>'
            f'<text x="{x0 + 10:.1f}" y="{y + size * .36:.1f}" fill="{IVORY}" font-size="{size}" {FONT}>{text}</text>'), (x0, y - size - 1, wd, 2 * size + 2)


class Cam:
    """a look-around camera: heading az0, pitch up, focal length f px, screen centre (cx, cy)"""
    def __init__(self, az0, pitch, f, cx, cy):
        self.az0, self.p, self.f, self.cx, self.cy = az0, pitch * D2R, f, cx, cy

    def proj(self, alt, az):
        a, z = alt * D2R, (az - self.az0) * D2R
        x, y, zz = math.cos(a) * math.sin(z), math.sin(a), math.cos(a) * math.cos(z)
        y2 = y * math.cos(self.p) - zz * math.sin(self.p)
        z2 = zz * math.cos(self.p) + y * math.sin(self.p)
        if z2 <= 0.02:
            return None
        return self.cx + self.f * x / z2, self.cy - self.f * y2 / z2


def horizon(cam, W, H, uid):
    pts = []
    for i in range(-90, 91, 3):
        p = cam.proj(0, cam.az0 + i)
        if p:
            pts.append(p)
    vis = [p for p in pts if -40 < p[1] < H + 40]
    if len(vis) < 2:
        return "", False
    d = "M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in vis)
    ground = d + f"L{vis[-1][0]:.1f},{H}L{vis[0][0]:.1f},{H}Z"
    return (f'<path d="{ground}" fill="#0E1A2A" fill-opacity=".92"/><path d="{d}" fill="none" stroke="{IVORY}" stroke-opacity=".7" stroke-width="1.6"/>'), True


def sky_defs(uid, W, H):
    return (f'<defs><linearGradient id="{uid}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14305A"/><stop offset=".6" stop-color="#2F5E92"/><stop offset="1" stop-color="#5C8AB5"/></linearGradient>'
            f'<radialGradient id="{uid}g"><stop offset="0" stop-color="{GOLD}" stop-opacity=".85"/><stop offset="1" stop-color="{GOLD}" stop-opacity="0"/></radialGradient></defs>'
            f'<rect width="{W}" height="{H}" fill="url(#{uid}s)"/>')


# ------------------------------------------------------------------ the observer view
def observer_svg(place, hour, model, g, uid, notice=False):
    W, H, phone = g["w"], g["h"], g["phone"]
    pts = figure(place, hour, model)
    alts = [p["alt"] for p in pts]
    azs = [p["az"] for p in pts]
    # circular mean of the azimuths so a north-facing figure doesn't average to south
    sx = sum(math.sin(a * D2R) for a in azs)
    sy = sum(math.cos(a * D2R) for a in azs)
    az0 = math.degrees(math.atan2(sx, sy)) % 360
    mean_alt = sum(alts) / len(alts)
    if phone:
        cam = Cam(az0, max(0, mean_alt - 2), 215, 187, 206)
    else:
        cam = Cam(az0, max(0, mean_alt - 4), 450, 392, 338)
    out = sky_defs(uid, W, H)
    # altitude scale: faint arcs every 15 degrees, named at the left of the picture
    for a in range(0, 91, 15):
        arc = [cam.proj(a, az0 + i) for i in range(-80, 81, 4)]
        arc = [p for p in arc if p]
        if len(arc) > 3 and a > 0:
            out += f'<path d="M{"L".join(f"{x:.1f},{y:.1f}" for x, y in arc)}" fill="none" stroke="{IVORY}" stroke-opacity=".14" stroke-dasharray="2 5"/>'
    hz, hz_on = horizon(cam, W, H, uid)
    out += hz
    # compass names on the horizon, or at the foot of the picture when the horizon is below it
    for nm, az in (("N", 0), ("NE", 45), ("E", 90), ("SE", 135), ("S", 180), ("SW", 225), ("W", 270), ("NW", 315)):
        p = cam.proj(0, az)
        if p and 30 < p[0] < (W - 380 if not phone else W - 30) and p[1] < H - (130 if not phone else 470):
            out += label(p[0], p[1] + 20, nm, 12, "middle", .8)
    fig = [(cam.proj(p["alt"], p["az"]), p) for p in pts]
    # the outline of the figure: solid above the horizon (or the light), dashed where the Sun is below it
    segs, cur, cur_up = [], [], None
    for (xy, p) in fig + [fig[0]]:
        if xy is None:
            continue
        up = p["alt"] > 0 and p["shown"]
        if cur_up is None or up == cur_up:
            cur.append(xy)
        else:
            cur.append(xy)
            segs.append((cur, cur_up))
            cur = [xy]
        cur_up = up
    if cur:
        segs.append((cur, cur_up))
    for pts_, up in segs:
        if len(pts_) > 1:
            da = "" if up else ' stroke-dasharray="2 4"'
            out += f'<path d="M{"L".join(f"{x:.1f},{y:.1f}" for x, y in pts_)}" fill="none" stroke="{IVORY}" stroke-opacity="{.35 if up else .18}" stroke-width="1"{da}/>'
    # the dots: filled above the horizon, faint hollow rings (dashed) below it
    for xy, p in fig:
        if not xy:
            continue
        if p["alt"] > 0 and p["shown"]:
            out += f'<circle cx="{xy[0]:.1f}" cy="{xy[1]:.1f}" r="{2.6 if not phone else 2.2}" fill="{IVORY}" stroke="{INK}" stroke-opacity=".5" stroke-width=".8"/>'
        else:
            out += f'<circle cx="{xy[0]:.1f}" cy="{xy[1]:.1f}" r="{2.6 if not phone else 2.2}" fill="none" stroke="{IVORY}" stroke-opacity=".5" stroke-width="1" stroke-dasharray="1.5 1.5"/>'
    # the four named dates, at their exact days, and today: names sit in two columns beside the figure, joined by leaders, never on top of each other
    fxs = [xy[0] for xy, _ in fig if xy]
    cx_fig = sum(fxs) / max(1, len(fxs))
    labs = []
    for day, nm, short in SPECIAL:
        p = point(place, hour, day, model)
        xy = cam.proj(p["alt"], p["az"])
        if not xy:
            continue
        out += f'<circle cx="{xy[0]:.1f}" cy="{xy[1]:.1f}" r="5" fill="none" stroke="{IVORY}" stroke-width="1.6"/>'
        labs.append((xy, nm if not phone else nm.split()[0], IVORY))
    t = point(place, hour, TODAY, model)
    txy = cam.proj(t["alt"], t["az"])
    if txy and t["alt"] > 0 and t["shown"]:
        out += f'<circle cx="{txy[0]:.1f}" cy="{txy[1]:.1f}" r="{34 if not phone else 24}" fill="url(#{uid}g)"/><circle cx="{txy[0]:.1f}" cy="{txy[1]:.1f}" r="{8 if not phone else 6.5}" fill="{GOLD}" stroke="{INK}" stroke-width="1.5"/>'
        labs.append((txy, f"Today, {date_text(TODAY)}" if not phone else "Today", GOLD))
    limit_r = (W - 400) if not phone else (W - 10)
    gap = 28 if not phone else 26
    boxes = []
    for side in ("l", "r"):
        grp = sorted([l for l in labs if (l[0][0] < cx_fig) == (side == "l")], key=lambda l: l[0][1])
        prev = -1e9
        colx = (min(fxs) - 84) if side == "l" else (max(fxs) + 84)
        for xy, text, colr in grp:
            ly = min(max(xy[1], prev + gap, 124 if phone else 120), (268 if phone else 500))
            prev = ly
            wd = 0.55 * 12 * len(text) + 20
            cxx = max(colx, 10 + wd) if side == "l" else min(colx, limit_r - wd)
            c, b = chip(cxx, ly, text, colr, "end" if side == "l" else "start", size=12)
            boxes.append(b)
            out += f'<path d="M{xy[0] + (-6 if side == "l" else 6):.1f} {xy[1]:.1f}L{cxx:.1f} {ly:.1f}" stroke="{colr}" stroke-opacity=".6"/>' + c
    # the height range: a bracket at the figure's edge on whichever side leaves room for its two end labels (the caption always has the words)
    lo, hi = min(alts), max(alts)
    pl, ph_ = cam.proj(lo, az0), cam.proj(hi, az0)
    if pl and ph_ and not notice:
        def free(x0, y0):
            bb = (x0, y0 - 14, 32, 18)
            return 6 < x0 and x0 + 32 < limit_r and all(bb[0] + bb[2] < b[0] - 3 or bb[0] > b[0] + b[2] + 3 or bb[1] + bb[3] < b[1] - 3 or bb[1] > b[1] + b[3] + 3 for b in boxes)
        for side in ("r", "l"):
            bx = max(fxs) + 22 if side == "r" else min(fxs) - 22
            lx = bx + 7 if side == "r" else bx - 39
            labs_ok = free(lx, ph_[1] + 4) and free(lx, pl[1] + 4)
            if labs_ok:
                break
        else:
            side, bx, lx = "r", max(fxs) + 22, None
        d = -5 if side == "r" else 5
        out += f'<path d="M{bx + d} {ph_[1]:.1f}H{bx}V{pl[1]:.1f}H{bx + d}" fill="none" stroke="{IVORY}" stroke-width="1.6"/>'
        if lx is not None:
            an = "start" if side == "r" else "end"
            lxx = lx if side == "r" else lx + 32
            out += label(lxx, ph_[1] + 4, f"{hi:.0f}°", 12, an, 1.0) + label(lxx, pl[1] + 4, f"{lo:.0f}°", 12, an, 1.0)
    return out, dict(lo=lo, hi=hi, az0=az0, hz_on=hz_on, today=t)


def pill_text(model, place, hour, phone=False):
    nm = PLACES[place][0]
    h = f"{int(hour):02d}:{int(round((hour % 1) * 60)):02d}"
    off = PLACES[place][3]
    return f"{'Globe' if model == 'globe' else 'Flat'} model · {nm} · {h}" + ("" if phone else f" (UTC{off:+g})".replace("+0", "+0"))


def screen(svg, pill_html, panel_html, g=DESK, legend="", cap="", extra=""):
    w, h = g["w"], g["h"]
    ph = " sa-ph" if g["phone"] else ""
    return (f'<div class="sa-screen an-screen{ph}" style="width:{w}px;height:{h}px"><svg class="sa-svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" aria-hidden="true">{svg}</svg>'
            f'<div class="sa-top"><span class="chip sa-menu">{ICON_BACK}<span>Menu</span></span>{"" if g["phone"] else pill_html}</div>'
            f'{"<div class=sa-ph-pill>" + pill_html + "</div>" if g["phone"] else ""}{extra}'
            f'{f"<p class=an-cap>{cap}</p>" if cap else ""}{f"<div class=an-key>{legend}</div>" if legend else ""}{panel_html}</div>')


ICON_BACK = ds.ICON_BACK
ICON_CHEV = ds.ICON_CHEV
ICON_CHECK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
ICON_SUN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
ICON_CLOCK = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/></svg>'
ICON_COMPASS = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/></svg>'
ICON_FIG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 12c-2-3-3.5-6-1.5-7.5S14 6 12 12s-3.5 9.5-1.5 7.5S14 15 12 12z" transform="rotate(0 12 12)"/><path d="M12 12c2-3 3.5-6 1.5-7.5"/></svg>'


# ------------------------------------------------------------------ the panel
def sec_closed(title, icon):
    return f'<section class="section"><button class="section-head" type="button" aria-expanded="false">{icon}<span class="section-title">{title}</span>{ICON_CHEV}</button></section>'


def readout(label_, value, tone="default", unit="", hint=""):
    h = f'<p class="hint an-rh">{hint}</p>' if hint else ""
    return (f'<div class="readout tone-{tone}" role="group"><span class="tone-dot" aria-hidden="true"></span><span class="readout-label">{label_}</span>'
            f'<span class="readout-right"><span class="readout-val">{value}</span><span class="readout-unit">{unit}</span></span></div>{h}')


def toggle(label_, on):
    return (f'<button class="chip-toggle" type="button" aria-pressed="{"true" if on else "false"}"><span class="chip-check" aria-hidden="true">{ICON_CHECK}</span><span>{label_}</span></button>')


def none_row(label_):
    return (f'<div class="readout tone-model-flat is-none" role="group"><span class="tone-dot" aria-hidden="true"></span><span class="readout-label">{label_}</span>'
            f'<span class="readout-right"><span class="readout-val"><span class="fm-chip is-none">This model doesn’t say</span></span></span></div>')


def analemma_section(on, place, hour, model="globe", bipolar=False):
    head = f'<button class="section-head" type="button" aria-expanded="true">{ICON_FIG}<span class="section-title">Analemma</span>{"<span class=section-value is-changed>On</span>" if on else ""}{ICON_CHEV}</button>'
    body = ('<div class="field"><div class="chips">' + toggle("Show the Analemma", on) + '</div>'
            '<p class="hint">The Sun’s place in the sky at this time of day, every 4 days for a year. The clock is local mean time at a fixed UTC offset, so there are no daylight-saving jumps.</p></div>')
    if on:
        nm, lat, lon, off = PLACES[place]
        t = point(place, hour, TODAY, "globe")
        e = t["eot"]
        word = "behind" if e < 0 else "ahead of"
        gp = figure(place, hour, "globe")
        glo, ghi = min(p["alt"] for p in gp), max(p["alt"] for p in gp)
        body += ('<div class="an-rows">'
                 + readout("Clock time used", f"{int(hour):02d}:{int(round((hour % 1) * 60)):02d}", "default", f"UTC{off:+g}", "Follows the time of day set under Date and time.")
                 + readout("Equation of time, today", f"{e:+.1f}".replace("-", "−"), "observed", "min", f"The Sun is {abs(e):.0f} min {word} the clock.")
                 + readout("Declination, today", f"{t['dec']:+.1f}".replace("-", "−"), "observed", "°")
                 + "</div>")
        if model == "globe":
            body += '<div class="an-rows">' + readout("Globe: figure height", f"{glo:.0f}° to {ghi:.0f}°", "model-globe", "", "Lowest and highest dot above the horizon line.") + "</div>"
        else:
            if bipolar:
                body += '<div class="an-rows">' + none_row("Flat: figure height") + "</div>"
            else:
                fp = figure(place, hour, "flat")
                flo, fhi = min(p["alt"] for p in fp), max(p["alt"] for p in fp)
                body += '<div class="an-rows">' + readout("Flat: figure height", f"{flo:.0f}° to {fhi:.0f}°", "model-flat", "", "The same dates, through the flat model’s sun.") + "</div>"
        body += ('<p class="hint an-legend">One dot every 4 days (92). Dashed rings are dots where the Sun is below the horizon'
                 + (" or, on the flat model, where this place is outside the circle of light." if model == "flat" else ".")
                 + " The four named dates are at their exact days. <a class=\"link-quiet\" href=\"#methods\">Methods</a></p>")
    return f'<section class="section" data-section="analemma">{head}<div class="section-body">{body}</div></section>'


def panel_html(on, place, hour, model="globe", bipolar=False, w=340, phone=False, flat_state=""):
    inner = (sec_closed("Date and time", ICON_CLOCK) + sec_closed("What each model predicts", ICON_COMPASS) + sec_closed("How big the sun looks", ICON_SUN)
             + analemma_section(on, place, hour, model, bipolar))
    return ds.panel("Sunrise &amp; sunset", inner, w, phone)


def stage_chip(text, kind="is-whatif"):
    return f'<div class="fm-stage-chip an-chip"><span class="fm-chip {kind}">{text}</span></div>'


def legend_html(model):
    dry = "Dashed ring: the Sun is below the horizon" if model == "globe" else "Dashed ring: below the horizon, or outside the circle of light"
    return ('<svg width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="3" fill="#F3EEE2"/></svg><span>A dot every 4 days</span>'
            f'<svg width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="3.2" fill="none" stroke="#F3EEE2" stroke-width="1.2" stroke-dasharray="1.5 1.5"/></svg><span>{dry}</span>'
            '<svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="#F2C56E" stroke="#07090D"/></svg><span>Today</span>')


def cap_text(place, hour, model, info=None, phone=False):
    t = point(place, hour, TODAY, "globe")
    e = t["eot"]
    s = f"Sun {abs(e):.0f} min {'behind' if e < 0 else 'ahead of'} the clock · declination {t['dec']:+.1f}°"
    if info:
        s += f" · height {info['lo']:.0f}° to {info['hi']:.0f}°"
    if phone:
        s += "<br><small>A dot every 4 days · dashed ring: below the horizon</small>"
    return s.replace("-", "−")


# ------------------------------------------------------------------ the screens
def obs_screen(place, hour, model="globe", phone=False, bipolar=False):
    g = PHONE if phone else DESK
    uid = ds.uid("an")
    if bipolar:
        out = sky_defs(uid, g["w"], g["h"])
        cam = Cam(0, 20, 330 if phone else 450, 187 if phone else 392, 240 if phone else 338)
        hz, _ = horizon(cam, g["w"], g["h"], uid)
        out += hz
        for nm, az in (("N", 0), ("NE", 45), ("E", 90), ("NW", 315)):
            p = cam.proj(0, az)
            if p and 30 < p[0] < (g["w"] - 380 if not phone else g["w"] - 30):
                out += label(p[0], p[1] + 20, nm, 12, "middle", .8)
        pan = panel_html(True, place, hour, "flat", True, 359 if phone else 340, phone)
        note = ('<div class="fm-st-note an-note"><span class="fm-chip is-none">Doesn’t say</span><span>The Sun’s place in the sky: this model doesn’t say, so no figure is drawn.</span></div>')
        pill = ds.pill("Flat model · Bi-polar · " + PLACES[place][0])
        return screen(out, pill, pan, g, "", "", note + stage_chip("What if: two-disc layout"))
    svg, info = observer_svg(place, hour, model, g, uid)
    on = True
    pan = panel_html(on, place, hour, model, False, 359 if phone else 340, phone)
    pill = ds.pill(pill_text(model, place, hour, phone))
    extra = ""
    if model == "flat":
        extra = stage_chip("Flat model: stated sun, 5,000 km up", "is-stated") if False else ""
    horizon_note = ""
    if not info["hz_on"]:
        horizon_note = f'<div class="an-hz">{"↓" } Horizon is below this view</div>'
    return screen(svg, pill, pan, g, "" if phone else legend_html(model), cap_text(place, hour, model, info, phone), extra + horizon_note)


# the outside view: where the Sun is overhead at this clock time, through the year
def outside_screen(place, hour, model="globe", phone=False):
    g = PHONE if phone else DESK
    W, H = g["w"], g["h"]
    uid = ds.uid("ao")
    nm, lat, lon, off = PLACES[place]
    pts = [point(place, hour, d, "globe") for d in range(1, YEAR_DAYS + 1, STEP)]
    lonc = math.degrees(math.atan2(sum(math.sin(p["sub_lon"] * D2R) for p in pts), sum(math.cos(p["sub_lon"] * D2R) for p in pts)))
    dl = ((lon - lonc + 180) % 360) - 180
    lon_mid = lonc + dl / 2
    out = (f'<defs><radialGradient id="{uid}b" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#16243C"/><stop offset="1" stop-color="#05070B"/></radialGradient>'
           f'<radialGradient id="{uid}g"><stop offset="0" stop-color="{GOLD}" stop-opacity=".85"/><stop offset="1" stop-color="{GOLD}" stop-opacity="0"/></radialGradient></defs>'
           f'<rect width="{W}" height="{H}" fill="url(#{uid}b)"/>')
    R = (190 if model == "globe" else 215) if not phone else 120
    cx, cy = (390, 350) if not phone else (187, 250)
    if model == "globe":
        view = geo.Ortho(lon_mid, 6, R, cx, cy)
        land = geo.land_paths_ortho(LAND, view, 2.5)
        out += (f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="#0C1626"/><path d="{land}" fill="#2B4163" fill-opacity=".92"/>'
                f'<path d="{geo.graticule_ortho(view, 30, 30)}" fill="none" stroke="{IVORY}" stroke-opacity=".08"/>'
                f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="{STEEL}" stroke-opacity=".6" stroke-width="1.4"/>')
        def pj(lon_, lat_):
            return view.proj(geo.vec(lon_, lat_))
    else:
        dsc = geo.Disc(R * 1.0, cx, cy, rot=0.0)
        land = dsc.land(LAND, 2.0)
        out += (f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="#0C1626"/><path d="{land}" fill="#2B4163" fill-opacity=".92"/>'
                f'<path d="{dsc.graticule(30, 30)}" fill="none" stroke="{IVORY}" stroke-opacity=".08"/>'
                f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="{CLAY}" stroke-opacity=".7" stroke-width="1.4"/>')
        def pj(lon_, lat_):
            return dsc.proj(lon_, lat_), 1
    fig = [(pj(p["sub_lon"], p["dec"]), p) for p in pts]
    out += f'<path d="M{"L".join(f"{xy[0]:.1f},{xy[1]:.1f}" for (xy, z), p in fig if z > 0)}Z" fill="none" stroke="{IVORY}" stroke-opacity=".4"/>'
    for (xy, z), p in fig:
        if z > 0:
            out += f'<circle cx="{xy[0]:.1f}" cy="{xy[1]:.1f}" r="{2.4 if not phone else 2.0}" fill="{IVORY}" stroke="{INK}" stroke-opacity=".6" stroke-width=".8"/>'
    xs = [xy[0] for (xy, z), p in fig if z > 0]
    ys = [xy[1] for (xy, z), p in fig if z > 0]
    mid = sum(xs) / len(xs)
    # labels sit in two columns beside the figure, joined by leader lines, never on top of each other
    labs = []
    for day, name, short in SPECIAL:
        p = point(place, hour, day, "globe")
        xy, z = pj(p["sub_lon"], p["dec"])
        if z > 0:
            out += f'<circle cx="{xy[0]:.1f}" cy="{xy[1]:.1f}" r="5" fill="none" stroke="{IVORY}" stroke-width="1.6"/>'
            labs.append((xy, name if not phone else name.split()[0], IVORY))
    t = point(place, hour, TODAY, "globe")
    (txy, tz) = pj(t["sub_lon"], t["dec"])
    if tz > 0:
        out += f'<circle cx="{txy[0]:.1f}" cy="{txy[1]:.1f}" r="22" fill="url(#{uid}g)"/><circle cx="{txy[0]:.1f}" cy="{txy[1]:.1f}" r="6.5" fill="{GOLD}" stroke="{INK}" stroke-width="1.5"/>'
        labs.append((txy, f"Today, {date_text(TODAY)}" if not phone else "Today", GOLD))
    (pxy, pz) = pj(lon, lat)
    pin_col = CLAY if model == "flat" else STEEL
    if pz > 0:
        out += f'<circle cx="{pxy[0]:.1f}" cy="{pxy[1]:.1f}" r="5" fill="{pin_col}" stroke="{INK}" stroke-width="1.5"/>'
        labs.append((pxy, nm, pin_col))
    gap = 30
    for side in ("l", "r"):
        grp = sorted([l for l in labs if (l[0][0] < mid) == (side == "l")], key=lambda l: l[0][1])
        prev = -1e9
        colx = (min(xs) - 44) if side == "l" else (max(xs) + 44)
        for xy, text, colr in grp:
            ly = max(xy[1], prev + gap)
            prev = ly
            c, b = chip(colx, ly, text, colr, "end" if side == "l" else "start")
            out += f'<path d="M{xy[0] + (-6 if side == "l" else 6):.1f} {xy[1]:.1f}L{colx:.1f} {ly:.1f}" stroke="{colr}" stroke-opacity=".6"/>' + c
    pill = ds.pill(("Globe" if model == "globe" else "Flat") + " model · outside view")
    pan = panel_html(True, place, hour, model, False, 359 if phone else 340, phone)
    cap = f"Where the Sun is overhead at {int(hour):02d}:00 clock time (UTC{off:+g}), through the year: a dot every 4 days."
    return screen(out, pill, pan, g, "", cap, '<div class="an-note-out">The Sun’s overhead point on the ground, not the sky figure</div>' if not phone else "")


def stage_frame(title, sub, html, cls="ds-wide-fig"):
    return ds.frame(title, sub, html, cls=cls)


def build():
    F = stage_frame
    c = ['<p class="ds-lead">A new toggle in the Sunrise &amp; sunset panel plots the Sun’s place in the sky at the same clock time every 4 days for a year (92 dots, one line). Clock time is local mean time at a fixed UTC offset. The figures below are computed (NOAA series), so the shape is right; Karan’s analemmaPoints() and its tests decide the real numbers. Day shown: 12 February, so the equation of time reads −14 min. Desktop frames 1100 × 640, phone 375 × 700.</p>']
    c.append("<h2>A · Observer view (the main one)</h2>")
    c.append('<div class="ds-row-f">')
    c.append(F("1 · Hervey Bay, 10:00, globe model", "The figure stands in the sky where the person is looking (the view turns to the figure). Dots are the Sun at 10:00 clock time every 4 days; today’s is gold with a glow and a chip; the four named dates are ringed with month names; a bracket gives the height range. The clock is UTC+10, fixed. The faint dotted arcs are altitude every 15°; the horizon is below this view, and says so.", obs_screen("hb", 10.0)))
    c.append(F("2 · London, 10:00, globe model", "The same control at 51° N: the figure is lower in the sky and tilted, with the horizon in view. The view turns south-east to follow it.", obs_screen("ldn", 10.0)))
    c.append(F("3 · London, 07:30: dots below the horizon", "At an hour when the Sun is still down for part of the year, those dots are faint dashed rings, and the line joining them is dashed. The legend says so in words.", obs_screen("ldn", 7.5)))
    c.append(F("4 · Hervey Bay, 15:00", "A different time of day changes the figure: it is now in the north-west and tilted the other way. It updates as the time slider moves, and when the place changes.", obs_screen("hb", 15.0)))
    c.append(F("5 · Phone, Hervey Bay, 10:00", "The figure keeps its size; names are shortened to the month and its kind (“June”), the bracket and the corner chips go, and the one-line caption above the sheet carries the equation of time and the declination.", obs_screen("hb", 10.0, phone=True), cls="ds-phone"))
    c.append(F("6 · Phone, London, 07:30", "Dashed rings below the horizon on a phone.", obs_screen("ldn", 7.5, phone=True), cls="ds-phone"))
    c.append("</div>")
    c.append("<h2>B · Outside view</h2>")
    c.append('<div class="ds-row-f">')
    c.append(F("7 · Globe: where the Sun is overhead", "I could not see a sky dome or direction rays in this demo’s outside view, so this is the fallback in the brief: the figure-8 that the Sun’s overhead point traces on the ground at this UTC time (00:00 UTC for 10:00 at UTC+10), labelled as that, with the observer’s pin. It is a different figure from the sky one, and the stage says so.", outside_screen("hb", 10.0)))
    c.append(F("8 · Flat model, outside view", "The same dates through the flat model’s map: the point under the stated sun, drawn on the disc at the shared Disc scale (the Equator default). No commentary.", outside_screen("hb", 10.0, "flat")))
    c.append("</div>")
    c.append("<h2>C · Flat model</h2>")
    c.append('<div class="ds-row-f">')
    c.append(F("9 · Hervey Bay, 10:00, flat model", "The same sky path: the flat model’s own sun (5,000 km up, over the same point) seen from the same place, through the same camera. The figure’s shape and height differ and nothing is said about why. Dashed rings mark dots where this place is outside the circle of light (none at this hour).", obs_screen("hb", 10.0, "flat")))
    c.append(F("10 · London, 10:00, flat model", "Same hour, other place. The flat figure is very different from frame 2 and is drawn the same way.", obs_screen("ldn", 10.0, "flat")))
    c.append(F("11 · A map that doesn’t place the Sun", "On bi-polar and Pac-Man no source places the Sun, so no figure is drawn and the standing line says “This model doesn’t say”, as for the rest of Sunrise &amp; sunset. The Analemma readouts say the same. The equation of time and the declination are dates, not models, so they still show.", obs_screen("hb", 10.0, "flat", bipolar=True)))
    c.append("</div>")
    c.append("<h2>D · The panel (340 px)</h2>")
    c.append('<div class="ds-row-f">')
    c.append(F("12 · Off (the default)", "One toggle and one line, in its own section under “How big the sun looks”.", panel_html(False, "hb", 10.0), cls=""))
    c.append(F("13 · On, globe", "Clock time used (follows Date and time), the equation of time today (“The Sun is 14 min behind the clock”), the declination, the figure’s height range, and a one-line legend with a link to Methods.", panel_html(True, "hb", 10.0), cls=""))
    c.append(F("14 · On, flat model", "The same rows, with the flat model’s own figure height in its tone.", panel_html(True, "hb", 10.0, "flat"), cls=""))
    c.append(F("15 · On, a map with no stated Sun", "The height row reads “This model doesn’t say”.", panel_html(True, "hb", 10.0, "flat", True), cls=""))
    c.append("</div>")
    c.append("<h2>Notes for Vikram, Karan, Siddharth</h2>")
    c.append(ds.notes([
        ("Toggle", "“Analemma”, off by default, in a new section under “How big the sun looks” (collapsible, open when the toggle is on, with “On” as the section value). Chip toggle like Labels. The hint says what it plots and that the clock has no daylight-saving jumps."),
        ("What is drawn", "92 dots (every 4 days, day 1 to 365), a thin joining line (one line object), one gold sun at today’s date, four ringed dates at their exact days (March equinox, June solstice, September equinox, December solstice, with month names), a height-range bracket. Below the horizon: hollow dashed rings and a dashed line; no other treatment. Dots are 2.6 px radius (2.2 on a phone), the Today dot 8 px with a glow, ringed dates 5 px."),
        ("The camera", "The sky view turns to the figure’s mean azimuth and tilts to its mean height (minus 4°), at a 72° vertical field, so the figure is always on screen; altitude arcs every 15° are faint dotted lines; if the horizon is out of view a chip says so. In the app this is the existing look-around camera, moved once when the toggle goes on or the place or hour changes, not every frame; the user can look around afterwards."),
        ("Outside view", "I could not tell whether a sky dome or direction rays exist in the outside view. If they do, draw the sky figure on them (it needs no new copy); otherwise use frame 7 and 8: the Sun’s overhead point, labelled “Where the Sun is overhead … not the sky figure”. Vikram’s call."),
        ("Flat model", "Through the existing flat observer-sky path, with the dashed rule extended to “outside the circle of light” (the place the sun cannot light). Question for Vikram: does the flat sky show the sun when the place is outside the circle of light? If it never draws it, those dots should be omitted rather than dashed. Maps with no sun: the gate already used for Sunrise (R2), no figure, “This model doesn’t say”."),
        ("Readouts", "Clock time used; equation of time today (minutes, signed, and the sentence “The Sun is 14 min behind the clock”); declination today; the figure’s height range for each model shown. Observed-tone for EoT and declination (they are dates, not models)."),
        ("Methods draft", "“Analemma. The Sun’s position at one clock time on every fourth day of the year. The clock is local mean time at a fixed UTC offset (no daylight saving). Equation of time and declination: Meeus, Astronomical Algorithms, ch. 25 (the same series as the rest of the app); cross-checked against NOAA’s solar calculator. The flat model uses the same subsolar point under its stated sun.” Karan to confirm the citations."),
        ("Accessibility", "Static, so reduced motion changes nothing. Text in words: dashed = below the horizon is in the legend, not colour alone. Chips are 12 px on a dark backing. The toggle is a 44 px target. Figures are 12 px or larger."),
        ("Numbers on this page", "NOAA series (about 0.1 min and 0.05°): EoT extremes are about +16.4 min early November and −14.2 min mid-February; the declination range ±23.44°. Samples only; Karan’s core and tests are the oracle."),
    ]))
    return page("\n".join(c))


def page(body):
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=1600"><title>Analemma · Parallax design</title>
<link rel="stylesheet" href="../../src/styles/app.css"><link rel="stylesheet" href="disc-scale.css"><link rel="stylesheet" href="analemma.css"></head>
<body class="ds-body"><div class="ds-page"><h1>Analemma in Sunrise &amp; sunset</h1>
{body}
</div></body></html>
"""


if __name__ == "__main__":
    with open(OUT, "w") as fh:
        fh.write(build())
    print("ok", OUT)
    e = [eot_dec(d)[0] for d in range(1, 366)]
    dd = [eot_dec(d)[1] for d in range(1, 366)]
    print("EoT max", round(max(e), 2), "on day", e.index(max(e)) + 1, " min", round(min(e), 2), "on day", e.index(min(e)) + 1, " dec", round(min(dd), 2), round(max(dd), 2))
