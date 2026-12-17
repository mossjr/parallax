"""Scenes, inset and panel for Demo 3, "The Moon's face" (design mock-ups; numbers are mock-up geometry, the app uses Karan's core)."""
import math, random, datetime as dt
import numpy as np
import geo, art, sky, sunmath, moonmath as mm, moonimg, moonephem as me
from art import svg, starfield, globe_group, disc_group, grain_rect, IVORY, STEEL, CLAY, SUN
import scenes2 as sc
from scenes2 import tag, pin, arrow, space_bg, W, H
from geo import fmt
from ui_parts import *

D2R = math.pi / 180
WHEN = dt.datetime(2026, 12, 26, 14, 0)              # the held moment (UTC)
SUB = me.moon_subpoint(WHEN)                           # (dec, lon) point under the Moon at that moment
A_NAME, B_NAME = 'London', 'Sydney'
A, B = mm.CITIES[A_NAME], mm.CITIES[B_NAME]
TOTAL_KM = mm.gc_km(A, B)
FEATURES = [('Tycho', -11.4, -43.3), ('Copernicus', -20.0, 9.7), ('Mare Crisium', 59.1, 17.0), ('Mare Imbrium', -15.6, 32.8)]
ROT = -120   # disc rotation used by the other flat frames

_unw = {}
def turned(model, t, face='down'):
    """Continuous angle the Moon has turned since the start of the journey (degrees, clockwise positive). Uses an unwrapped series so there is no jump at 180."""
    key = (model, face)
    if key not in _unw:
        ser = []
        for i in range(241):
            p = mm.great_circle(A, B, i / 240)
            th = mm.globe_moon(p[0], p[1], SUB)['theta'] if model == 'globe' else mm.flat_moon(p[0], p[1], SUB, face=face)['theta']
            if ser: th = ser[-1] + ((th - ser[-1] + 180) % 360 - 180)
            ser.append(th)
        _unw[key] = ser
    s = _unw[key]; x = t * 240; i = min(int(x), 239); f = x - i
    return (s[i] + (s[i + 1] - s[i]) * f) - s[0]

def stage(scene, inner='', cls='', label='', muted=False, nomute=False):
    mb = '' if nomute else mute_bead(muted)
    return f'<div class="row-item"><div class="stage {cls}" role="group" aria-label="{label}">{scene}{inner}{mb}</div></div>'

def hemi(lat): return f'{abs(lat):.0f}° {"N" if lat >= 0 else "S"}'
def deg(x): return f'{x:.0f}°'

def pos(t): return mm.great_circle(A, B, t)

def state(model, t, face='down', sub=None):
    sub = sub or SUB
    p = pos(t)
    if model == 'globe':
        g = mm.globe_moon(p[0], p[1], sub)
        Fc, Nc = (0, 0, 1), (math.sin(math.radians(g['theta'])), math.cos(math.radians(g['theta'])), 0)
        return dict(p=p, alt=g['alt'], az=g['az'], theta=g['theta'], Fc=Fc, Nc=Nc, off=0.0, size=0.52, dist=384400)
    f = mm.flat_moon(p[0], p[1], sub, face=face)
    Fc, Nc = mm.flat_FN_cam(p[0], p[1], sub, face=face)
    return dict(p=p, alt=f['alt'], az=f['az'], theta=f['theta'], Fc=Fc, Nc=Nc, off=f['face_off'], size=f['size'], dist=f['dist'])

_img_cache = {}
def moon_href(model, t, face='down', size=360, sub=None, tag_=''):
    st = state(model, t, face, sub)
    key = f'{model}-{face}-{t:.3f}-{size}{tag_}'
    if key not in _img_cache:
        _img_cache[key] = moonimg.render(f'm-{model[0]}{face[0]}-{int(round(t*1000)):04d}-{size}{tag_}', st['Fc'], st['Nc'], size)
    return _img_cache[key]

def feature_xy(st, lon, lat, r):
    la, lo = lat * D2R, lon * D2R
    b = np.array([math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la)])
    F = np.array(st['Fc'], float); N = np.array(st['Nc'], float); N = N - (N @ F) * F; N /= np.linalg.norm(N)
    E = np.cross(N, F)
    p = b[0] * F + b[1] * E + b[2] * N
    return p[0] * r, -p[1] * r, p[2]

# ------------------------------------------------------------------ inset and lock-on view
def moon_overlay(st, labels, VW, VH, cx, cy, mr, gy, colv, below, fs=1.0, ax=None, ay_top=None, ground=True, ay_base=None):
    """SVG overlay for the Moon view: horizon band, 'Your up' arrow, the Moon's north marker, a few named features."""
    th = math.radians(st['theta'])
    ov = []
    if ground:
        gy0 = max(gy, 0)
        ov.append(f'<rect x="0" y="{gy0:.1f}" width="{VW}" height="{max(0, VH-gy0):.1f}" fill="#04070C" fill-opacity="{.72 if below else .96}"/>')
        if gy > 0:
            ov.append(f'<path d="M0,{gy:.1f}L{VW},{gy:.1f}" stroke="{IVORY}" stroke-opacity=".55" stroke-width="1"/>')
            ov.append(f'<text x="{14*fs:.0f}" y="{gy+22*fs:.0f}" font-size="{12*fs:.0f}" font-weight="600" fill="{IVORY}" fill-opacity=".85" letter-spacing=".06em">HORIZON</text>')
    if 'up' in labels:
        ax = 34 * fs if ax is None else ax
        ay0, ay1 = (ay_base if ay_base is not None else gy - 22 * fs), (gy * 0.40 if ay_top is None else ay_top)
        ov.append(f'<path d="M{ax:.0f},{ay0:.0f}L{ax:.0f},{ay1:.0f}" stroke="{IVORY}" stroke-width="{1.8*fs:.1f}"/><path d="M{ax-6*fs:.0f},{ay1+9*fs:.0f}L{ax:.0f},{ay1:.0f}L{ax+6*fs:.0f},{ay1+9*fs:.0f}" stroke="{IVORY}" stroke-width="{1.8*fs:.1f}" fill="none"/>')
        ov.append(f'<text x="{ax+12*fs:.0f}" y="{ay0-6*fs:.0f}" font-size="{13*fs:.0f}" font-weight="600" fill="{IVORY}" stroke="#05080D" stroke-width="3" paint-order="stroke">Your up</text>')
    if 'north' in labels:
        ex, ey = cx + (mr + 2) * math.sin(th), cy - (mr + 2) * math.cos(th)
        ox, oy = cx + (mr + 20 * fs) * math.sin(th), cy - (mr + 20 * fs) * math.cos(th)
        ov.append(f'<path d="M{cx:.1f},{cy:.1f}L{ex:.1f},{ey:.1f}" stroke="{colv}" stroke-width="1.4" stroke-dasharray="4 4" stroke-opacity=".9"/>')
        ov.append(f'<circle cx="{ex:.1f}" cy="{ey:.1f}" r="{5*fs:.0f}" fill="{colv}" stroke="#05080D" stroke-width="2"/>')
        ox = max(18, min(VW - 18, ox)); oy = max(16, min(gy - 6, oy))
        ov.append(f'<text x="{ox:.1f}" y="{oy+5:.1f}" text-anchor="middle" font-size="{13*fs:.0f}" font-weight="700" fill="{colv}" stroke="#05080D" stroke-width="3" paint-order="stroke">N</text>')
    if 'features' in labels:
        shown = 0
        for nm, lo, la in FEATURES:
            fx, fy, fz = feature_xy(st, lo, la, mr)
            if fz > 0.3 and shown < 3:
                x, y = cx + fx, cy + fy
                if y > gy - 8: continue
                anchor = 'end' if x > VW - 110 * fs else 'start'
                tx = x - 8 if anchor == 'end' else x + 8
                ov.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{2.6*fs:.1f}" fill="{IVORY}" stroke="#05080D" stroke-width="1.5"/>')
                ov.append(f'<text x="{tx:.1f}" y="{y+4:.1f}" text-anchor="{anchor}" font-size="{12*fs:.0f}" font-weight="500" fill="{IVORY}" stroke="#05080D" stroke-width="3" paint-order="stroke">{nm}</text>')
                shown += 1
    return ''.join(ov)

def moon_rows(model, st, t, face):
    alt = st['alt']; tn = turned(model, t, face)
    rows = [('Moon\'s north', f'{abs(st["theta"]):.0f}° <small>{"right" if st["theta"] >= 0 else "left"} of up</small>'),
            ('Turned so far', f'{abs(tn):.0f}° <small>{"clockwise" if tn >= 0 else "anticlockwise"}</small>'),
            ('Moon height', (f'{alt:.0f}° <small>above the horizon</small>' if alt >= 0 else f'{abs(alt):.0f}° <small>below the horizon</small>'))]
    if model == 'flat':
        rows.append(('Face seen from', f'{st["off"]:.0f}° <small>off centre</small>'))
    return rows

def moon_y(alt, mr, gy):
    """Vertical placement of the Moon in the view: it sinks to the horizon as it gets low, and below it when it is under the horizon."""
    top = mr + 14; bottom_visible = gy - mr - 8
    k = max(0.0, min(1.0, (alt + 10) / 40))
    return (gy + mr * 0.55) + (top - (gy + mr * 0.55)) * k if alt < 30 else top + (bottom_visible - top) * 0.0

def inset(model, t, face='down', labels=('up', 'north', 'features'), left=24, bottom=80, w=312, sub=None):
    st = state(model, t, face, sub)
    col = 'var(--model-globe)' if model == 'globe' else 'var(--model-flat)'
    colv = STEEL if model == 'globe' else CLAY
    VW, VH, mr = 288, 250, 80
    gy = VH - 36
    alt = st['alt']
    cy = moon_y(alt, mr, gy)
    cx = VW / 2 + 14
    href = moon_href(model, t, face, 360, sub)
    below = alt < 0
    ov = moon_overlay(st, labels, VW, VH, cx, cy, mr, gy, colv, below)
    sky_grad = f'linear-gradient(180deg,#05080F 0%,#0B1424 {int(gy/VH*100)}%,#142238 100%)'
    img = f'<img src="{href}" alt="The Moon as the observer sees it, north {abs(st["theta"]):.0f} degrees {"right" if st["theta"] >= 0 else "left"} of up" style="position:absolute;left:{cx-mr:.1f}px;top:{cy-mr:.1f}px;width:{2*mr}px;height:{2*mr}px;display:block">'
    rows = ''.join(f'<span class="k">{k}</span><span class="v">{v}</span>' for k, v in moon_rows(model, st, t, face))
    note = '<div class="caption" style="margin-top:8px;font-size:12px">Below your horizon here, so it is shown as if the Earth were clear.</div>' if below else ''
    return (f'<div class="hud-card inset" style="left:{left}px;bottom:{bottom}px;width:{w}px;padding:14px 12px 14px">'
            f'<div style="display:flex;align-items:center;justify-content:space-between;margin:0 4px 8px"><h3 style="margin:0">The Moon as you see it</h3><span style="width:9px;height:9px;border-radius:50%;background:{col};display:inline-block"></span></div>'
            f'<div style="position:relative;width:{VW}px;height:{VH}px;overflow:hidden;border-radius:14px;background:{sky_grad};margin:0 auto">{img}'
            f'<svg width="{VW}" height="{VH}" viewBox="0 0 {VW} {VH}" style="position:absolute;inset:0" aria-hidden="true">{ov}</svg></div>'
            f'<div class="readout" style="margin:10px 4px 0">{rows}</div>{note}</div>')

def lockon_scene(model, t, face='down', labels=('up', 'north', 'features'), fov=40.0, mag=30, cx=542):
    """Observer view: camera locked on the Moon. The horizon and the Moon's size follow the field of view (rectilinear, so up to 110 degrees):
    the Moon is drawn at its true angular size times the display magnification, the horizon at f * tan(altitude) below it."""
    st = state(model, t, face)
    colv = STEEL if model == 'globe' else CLAY
    Wd, Hd = 1440, 900
    fv = min(fov, 110.0)
    f = 542.0 / math.tan(math.radians(fv) / 2)
    cx, cy = cx, 450
    mr = max(f * math.tan(math.radians(st['size'] / 2)) * mag, 3.0)
    alt = st['alt']
    gy = cy + f * math.tan(math.radians(alt))
    ground = gy < Hd - 6
    below = alt < 0
    labs = tuple(x for x in labels if not (x == 'features' and mr < 100))
    ay_base = None if ground and gy < Hd - 90 else Hd - 130
    href = moon_href(model, t, face, 720)
    ov = moon_overlay(st, labs, Wd, Hd, cx, cy, mr, gy, colv, below, fs=1.25, ax=max(150, cx - mr - 44), ay_top=(Hd - 130 - 150) if ay_base else 380, ground=ground, ay_base=ay_base)
    defs = (f'<linearGradient id="lk{model[0]}{int(fov)}" x1="0" y1="0" x2="0" y2="{max(gy, 200):.0f}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#04070D"/><stop offset=".7" stop-color="#0B1424"/><stop offset="1" stop-color="#16243A"/></linearGradient>')
    body = (f'<rect width="{Wd}" height="{Hd}" fill="url(#lk{model[0]}{int(fov)})"/>' + starfield(Wd, int(min(max(gy, 60), Hd)), 240, 41, avoid=(cx, cy, mr + 10), maxr=1.1)
            + f'<image href="{href}" x="{cx-mr:.1f}" y="{cy-mr:.1f}" width="{2*mr:.1f}" height="{2*mr:.1f}"/>' + ov + grain_rect(Wd, Hd, .04))
    return svg(Wd, Hd, body, defs, 'scene', f'The Moon as the observer sees it, north {abs(st["theta"]):.0f} degrees {"right" if st["theta"] >= 0 else "left"} of up'), st

# ------------------------------------------------------------------ outside, globe
def globe_view(R, cx, cy, sub=None):
    sub = sub or SUB
    m = mm.vec(*sub); mids = mm.vec(*mm.great_circle(A, B, .5))
    w = mids - (mids @ m) * m; w /= np.linalg.norm(w)
    north = np.array([0, 0, 1.0])
    v = north - (north @ w) * w; v /= np.linalg.norm(v)
    u = np.cross(v, w)
    view = geo.Ortho(0, 0, R, cx, cy); view.u, view.v, view.w = u, v, w
    return view, m

def path_pieces(view, t, show_hidden):
    pts = [mm.great_circle(A, B, s) for s in np.linspace(0, 1, 181)]
    proj = [view.proj(mm.vec(*p)) for p in pts]
    out = []   # (style, d)
    def flush(seg, kind):
        if len(seg) > 1: out.append((kind, 'M' + 'L'.join(fmt(q) for q in seg)))
    for who, rng in (('done', (0.0, t)), ('ahead', (t, 1.0))):
        cur, vis = [], None
        for s, (xy, z) in zip(np.linspace(0, 1, 181), proj):
            if s < rng[0] - 1e-9 or s > rng[1] + 1e-9: continue
            v = z > 0
            if vis is None: vis = v
            if v != vis:
                flush(cur, f'{who}-{"v" if vis else "h"}'); cur = [cur[-1]] if cur else []; vis = v
            cur.append(xy)
        flush(cur, f'{who}-{"v" if vis else "h"}')
    return out

def outside_globe(t, sat=False, uid='mg', R=205, cx=545, cy=455, sub=None, force_ghost=False):
    sub = sub or SUB
    view, m = globe_view(R, cx, cy, sub)
    st = state('globe', t, sub=sub)
    pvec = mm.vec(*st['p'])
    (ox, oy), oz = view.proj(pvec)
    below = st['alt'] < 0
    hidden_obs = oz <= 0.02
    ghost = below or hidden_obs or force_ghost
    mu, mv = float(m @ view.u), -float(m @ view.v)
    L = 2.45 * R
    mx, my = cx + L * mu, cy + L * mv
    d, b = globe_group(view, uid, sub=None, lit=(-0.55, -0.6), sat=sat)
    out = [space_bg(31, avoid=(cx, cy, R + 10))]
    # the faint Earth-Moon axis
    out.append(f'<path d="M{cx},{cy}L{mx:.1f},{my:.1f}" stroke="{IVORY}" stroke-opacity=".16" stroke-width="1" stroke-dasharray="2 6"/>')
    out.append(f'<g opacity="{0.24 if ghost else 1}">{b}</g>')
    if ghost:
        out.append(f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="{IVORY}" stroke-opacity=".35" stroke-width="1.2" stroke-dasharray="3 5"/>')
    # path
    for kind, dd in path_pieces(view, t, ghost):
        who, vis = kind.split('-')
        if vis == 'h' and not ghost: continue
        a = 1.0 if vis == 'v' else 0.4
        if who == 'done':
            out.append(f'<path d="{dd}" fill="none" stroke="{STEEL}" stroke-width="3" stroke-opacity="{a}" stroke-linecap="round"/>')
        else:
            out.append(f'<path d="{dd}" fill="none" stroke="{STEEL}" stroke-width="2" stroke-opacity="{a*.7}" stroke-dasharray="2 6" stroke-linecap="round"/>')
    # end cities
    for nm, ll in ((A_NAME, A), (B_NAME, B)):
        (x, y), z = view.proj(mm.vec(*ll))
        if z > 0 or ghost:
            out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="4.5" fill="#0C0F16" stroke="{STEEL}" stroke-width="2" opacity="{1 if z>0 else .5}"/>')
    # moon sprite
    Fc = (-(m @ view.u), -(m @ view.v), 0.0); Nn = (float(np.array([0, 0, 1.0]) @ view.u), float(np.array([0, 0, 1.0]) @ view.v), 0.0)
    sprite = moonimg.render(f'sp-g-{uid}-{int(t*1000):04d}', Fc, Nn, 112)
    sr = 30
    # sightline with a break mark
    dx, dy = mx - ox, my - oy; Ld = math.hypot(dx, dy); ux, uy = dx / Ld, dy / Ld
    ex, ey = mx - ux * (sr + 8), my - uy * (sr + 8)
    out.append(f'<path d="M{ox:.1f},{oy:.1f}L{ex:.1f},{ey:.1f}" stroke="{IVORY}" stroke-opacity=".85" stroke-width="1.6" stroke-dasharray="7 5"/>')
    out.append(arrow(ex - ux * 2, ey - uy * 2, ex, ey, IVORY, 1.6))
    bx, by = ox + dx * 0.72, oy + dy * 0.72
    nxp, nyp = -uy, ux
    out.append(f'<path d="M{bx-ux*5+nxp*8:.1f},{by-uy*5+nyp*8:.1f}L{bx-ux*5-nxp*8:.1f},{by-uy*5-nyp*8:.1f}M{bx+ux*5+nxp*8:.1f},{by+uy*5+nyp*8:.1f}L{bx+ux*5-nxp*8:.1f},{by+uy*5-nyp*8:.1f}" stroke="{IVORY}" stroke-width="1.6" stroke-opacity=".9"/>')
    out.append(f'<image href="{sprite}" x="{mx-sr:.1f}" y="{my-sr:.1f}" width="{2*sr}" height="{2*sr}"/>')
    out.append(f'<circle cx="{mx:.1f}" cy="{my:.1f}" r="{sr+4}" fill="none" stroke="{IVORY}" stroke-opacity=".3"/>')
    out.append(tag(mx + sr, my - sr - 26, 'Moon · not to scale', IVORY, 'end'))
    out.append('')
    # observer
    out.append(f'<g opacity="{1 if not hidden_obs or ghost else 0}"><circle cx="{ox:.1f}" cy="{oy:.1f}" r="13" fill="none" stroke="{IVORY}" stroke-opacity=".4"/><circle cx="{ox:.1f}" cy="{oy:.1f}" r="6.5" fill="{IVORY}" stroke="#0C0F16" stroke-width="2"/></g>')
    out.append(tag(ox - 22, oy - 26, f'You · {hemi(st["p"][0])}', IVORY, 'end'))
    note = ''
    return svg(W, H, ''.join(out), d, 'scene', f'Globe seen from the side with the observer travelling from {A_NAME} to {B_NAME}, a sightline to the Moon, and the Earth faded when it is in the way'), dict(ox=ox, oy=oy, ghost=ghost, below=below, hidden=hidden_obs, st=st, mx=mx, my=my)

# ------------------------------------------------------------------ outside, flat
def outside_flat(t, face='down', uid='mf', sat=False):
    R, cx, cy, sq = 370, 690, 540, 0.46
    D = geo.Disc(R, cx, cy, rot=ROT, squash=sq)
    lift = mm.H_MOON / mm.R_KM * R * math.sqrt(1 - sq * sq)
    sx, sy = D.proj(SUB[1], SUB[0])
    d, b = disc_group(D, uid, wall=18, sat=sat)
    out = [space_bg(32), b]
    # path on the disc: same lat/lon path, azimuthal equidistant
    pts = [mm.great_circle(A, B, s) for s in np.linspace(0, 1, 181)]
    xy = [D.proj(p[1], p[0]) for p in pts]
    n_done = int(round(t * 180))
    dd = 'M' + 'L'.join(fmt(q) for q in xy[:n_done + 1]); da = 'M' + 'L'.join(fmt(q) for q in xy[n_done:])
    out.append(f'<path d="{da}" fill="none" stroke="{CLAY}" stroke-width="2" stroke-opacity=".7" stroke-dasharray="2 6" stroke-linecap="round"/>')
    if n_done > 0:
        out.append(f'<path d="{dd}" fill="none" stroke="{CLAY}" stroke-width="3" stroke-linecap="round"/>')
    for nm, ll in ((A_NAME, A), (B_NAME, B)):
        x, y = D.proj(ll[1], ll[0])
        out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="4.5" fill="#0C0F16" stroke="{CLAY}" stroke-width="2"/>')
    # the Moon above the disc
    out.append(f'<path d="M{sx:.1f},{sy:.1f}L{sx:.1f},{sy-lift:.1f}" stroke="{IVORY}" stroke-opacity=".4" stroke-width="1" stroke-dasharray="2 4"/>')
    # sprite: viewed from the scene camera (elevation asin(sq)), face down
    e = math.asin(sq)
    wv = np.array([0, -math.cos(e), math.sin(e)]); uv = np.array([1.0, 0, 0]); vv = np.cross(wv, uv)
    xm, ym = mm.disc_xy(SUB[0], SUB[1] + ROT)
    Fw = np.array([0, 0, -1.0]) if face == 'down' else wv
    Nw = np.array([-xm, -ym, 0.0]); Nw /= np.linalg.norm(Nw); Nw = Nw - (Nw @ Fw) * Fw; Nw /= np.linalg.norm(Nw)
    cam = lambda a: (float(a @ uv), float(a @ vv), float(a @ wv))
    sprite = moonimg.render(f'sp-f-{uid}-{int(t*1000):04d}', cam(Fw), cam(Nw), 112)
    sr = 20
    out.append(f'<image href="{sprite}" x="{sx-sr:.1f}" y="{sy-lift-sr:.1f}" width="{2*sr}" height="{2*sr}"/><circle cx="{sx:.1f}" cy="{sy-lift:.1f}" r="{sr+4}" fill="none" stroke="{IVORY}" stroke-opacity=".3"/>')
    out.append(tag(sx - sr - 12, sy - lift, '5,000 km up (assumed) · not to scale', IVORY, 'end'))
    # observer and sightline
    st = state('flat', t, face)
    p = st['p']; ox, oy = D.proj(p[1], p[0])
    out.append(f'<path d="M{ox:.1f},{oy:.1f}L{sx:.1f},{sy-lift+sr+2:.1f}" stroke="{IVORY}" stroke-opacity=".85" stroke-width="1.6" stroke-dasharray="7 5"/>')
    out.append(f'<circle cx="{ox:.1f}" cy="{oy:.1f}" r="13" fill="none" stroke="{IVORY}" stroke-opacity=".4"/><circle cx="{ox:.1f}" cy="{oy:.1f}" r="6.5" fill="{IVORY}" stroke="#0C0F16" stroke-width="2"/>')
    out.append(tag(ox - 22, oy + 30, f'You · {hemi(p[0])}', IVORY, 'end'))
    out.append(tag(cx + 18, cy + 26, 'North pole (centre)', IVORY))
    return svg(W, H, ''.join(out), d, 'scene', f'Flat disc with the observer travelling from {A_NAME} to {B_NAME}, and the Moon above the disc'), dict(ox=ox, oy=oy, st=st)

# ------------------------------------------------------------------ panel
PRESETS = [('London', 'Sydney'), ('New York', 'Buenos Aires'), ('Reykjavik', 'Cape Town'), ('Tokyo', 'Auckland')]

def place_field(label, name, lat):
    return (f'<div style="flex:1;min-width:0"><div class="field-label"><span class="eyebrow">{label}</span></div>'
            f'<div class="field" style="width:100%;height:44px;font-size:15px;justify-content:flex-start;gap:8px">{ico("map-pin","sm")}<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{name}</span><small>{hemi(lat)}</small></div></div>')

def journey_block(t, running, a=A_NAME, b=B_NAME):
    la, lb = mm.CITIES[a][0], mm.CITIES[b][0]
    preset = (f'<div>{field_label("Preset")}<div class="field" style="width:100%;height:44px;font-size:15px">'
              f'<span style="display:flex;gap:8px;align-items:center">{ico("route","sm") if False else ico("map","sm")}{a} → {b}</span>{ico("chevron-down","sm")}</div></div>')
    pairs = f'<div style="display:flex;gap:8px;align-items:flex-end">{place_field("From", a, la)}<button class="bead" style="width:40px;height:40px;flex:none" aria-label="Swap the two places">{ico("arrow-up-from-line","sm")}</button>{place_field("To", b, lb)}</div>'
    if running:
        go = (f'<div style="display:flex;gap:8px"><button class="btn primary" style="flex:1;height:52px">{ico("pause")}Pause the journey</button><button class="btn ghost" style="height:52px;padding:0 16px" aria-label="Back to the start">{ico("rotate-ccw")}</button></div>')
    else:
        go = f'<button class="btn primary wide" style="height:52px">{ico("eye")}Keep your eye on the Moon</button>'
    km = f'{TOTAL_KM*t:,.0f}'
    prog = f'<div>{field_label("Along the path", f"{km} of {TOTAL_KM:,.0f} km")}{slider(round(t*100,1))}<div style="display:flex;justify-content:space-between;margin-top:2px" class="caption"><span>{a}</span><span>{b}</span></div></div>'
    speed = f'<div>{field_label("Journey takes", "40 seconds")}{slider(38, ticks=(0,33,66,100))}<div style="display:flex;justify-content:space-between;margin-top:2px" class="caption"><span>10 s</span><span>2 min</span></div></div>'
    when = (f'<div>{field_label("Moon time")}<div style="display:flex;gap:8px;align-items:center"><div class="field" style="flex:1;height:44px;font-size:15px;justify-content:flex-start;gap:8px">{ico("clock","sm")}<span style="flex:1">{WHEN.strftime("%d %b %Y, %H:%M").lstrip("0")} <small>UTC</small></span></div>'
            f'<button class="btn quiet sm" style="height:44px">Now</button></div>{chips([("Hold the time during the journey", True)])}</div>')
    return f'<div class="section">{preset}{pairs}{go}{prog}{speed}{when}</div>'

def preset_menu(sel=0):
    items = [f'{x} → {y}' for x, y in PRESETS] + ['Choose your own places']
    li = ''.join(f'<li class="{"hl" if i == sel else ""}" style="display:flex;align-items:center;gap:10px;min-height:44px;padding:0 12px;border-radius:10px;{"background:rgba(243,238,226,.10)" if i == sel else ""}"><span style="width:18px">{ico("check","sm") if i == sel else ""}</span><span style="font-size:15px">{t_}</span></li>' for i, t_ in enumerate(items))
    return f'<div style="width:340px;padding:16px;border-radius:24px;background:var(--glass-fill);border:var(--glass-rim);box-shadow:var(--glass-shadow)"><div class="field-label"><span class="eyebrow">Preset</span></div><ul style="list-style:none;margin:0;padding:6px;border-radius:14px;background:var(--inset-fill);border:1px solid var(--line-2)">{li}</ul></div>'

def moon_params(model, open_=False, face='down'):
    flat = model != 'globe'
    if flat:
        rows = [('Moon height', '5,000', 'km'), ('Moon diameter', '52', 'km')]
        sel = lambda k, v: f'<div class="row" style="min-height:44px"><span class="k">{k}</span><span class="field" style="min-width:150px">{v}{ico("chevron-down","sm")}</span></div>'
        prow = ''.join(f'<div class="row" style="min-height:40px"><span class="k">{k}</span><span class="field">{v}<small>{u}</small></span></div>' for k, v, u in rows)
        prow += sel('Face points', 'Down, at the disc' if face == 'down' else 'At the observer')
        prow += sel('Moon\'s north', 'Toward the pole')
        note = 'Assumed values, not a published standard. Two assumptions decide the orientation: which way the Moon\'s face points, and which way its north points. Change either and the picture updates.'
    else:
        rows = [('Moon distance', '384,400', 'km'), ('Moon diameter', '3,474', 'km')]
        prow = ''.join(f'<div class="row" style="min-height:40px"><span class="k">{k}</span><span class="field">{v}<small>{u}</small></span></div>' for k, v, u in rows)
        note = 'Fixed in this model. The Moon\'s own axis tilt and wobble come from the core\'s ephemeris, so nothing here is adjustable.'
    body = f'<div class="rows">{prow}</div><div class="note">{note}</div>' + (f'<button class="btn quiet sm" style="align-self:flex-start">{ico("rotate-ccw","sm")}Reset to defaults</button>' if flat else '')
    return accordion('Model parameters', body, open_=open_, right=f'<span class="caption">{"Assumed" if flat else "Fixed"}</span>')

def moon_photos():
    n_cr = 'Gregory H. Revera · CC BY-SA 3.0'; s_cr = 'Fedaro · CC BY-SA 4.0'
    def one(src, kind, where, cr, alt):
        return (f'<div style="flex:1;min-width:0"><div style="position:relative;border-radius:12px;overflow:hidden;border:1px solid var(--line-2);background:#000;aspect-ratio:1/1"><img src="{src}" alt="{alt}" style="width:100%;height:100%;object-fit:cover;display:block"></div>'
                f'<div style="font:600 13px/1.3 var(--font-ui);margin-top:6px">{kind}</div><div class="caption" style="font-size:12px">{where}</div><div class="caption" style="font-size:12px">{cr}</div></div>')
    body = ('<div style="display:flex;gap:10px">'
            + one('assets/photo-moon-north.jpg', 'Northern hemisphere', '34.7° N, Alabama, USA', n_cr, 'Photograph of the full Moon from Alabama, USA, with the dark maria at the top and the bright rayed crater Tycho at the bottom')
            + one('assets/photo-moon-south.jpg', 'Southern hemisphere', '34.8° S, Uruguay', s_cr, 'Photograph of the Moon from Uruguay, turned so that Tycho and its rays are toward the right and the dark maria toward the left')
            + '</div><div class="caption" style="font-size:12px;display:flex;justify-content:space-between;align-items:center"><span>Different nights, same Moon.</span><span style="display:flex;gap:6px;align-items:center"><button class="bead" style="width:32px;height:32px" aria-label="Enlarge the photos">' + ico("maximize-2","sm") + '</button></span></div>')
    return accordion('What cameras record', body, open_=True, right='<span class="caption">1 of 3</span>')

def moon_panel(model='globe', view='outside', t=0.5, running=False, open_params=False, photo_open=True, mapstyle='line', face='down', scrolled=False, labels=None, fov=40.0, mag=None):
    mv = model_view(model, view, False, mapstyle, 'quiet', fov)
    if view == 'observer' and mag:
        mv += (f'<div>{field_label("Magnify Moon", f"×{mag}")}{slider(max(0, (mag - 1) / 59 * 100), ticks=(0,))}'
               f'<div class="note" style="margin-top:6px">Display only. The readouts stay true to the model. At ×1 the Moon is drawn at its true angular size, about half a degree.</div></div>')
    lab = labels_chips(labels or [('Your up', True), ('Moon\'s north', True), ('Features', True)], 'Names and arrows on the Moon. Remembered on this device.')
    body = f'{mv}{journey_block(t, running)}{lab}{moon_params(model, open_params, face)}{moon_photos() if photo_open else accordion("What cameras record", "", open_=False, right="<span class=\"caption\">1 of 3</span>")}'
    return f'<aside class="panel" aria-label="Controls">{head("The Moon\'s face")}<div class="panel-body"{" data-scroll" if scrolled else ""}>{body}</div><div class="panel-foot">{sound_card()}</div></aside>'

# ------------------------------------------------------------------ HUD cards
def journey_card(model, t, col=False):
    st = state(model, t)
    p = st['p']
    rows = [('Where you are', f'{hemi(p[0])}'), ('Travelled', f'{TOTAL_KM*t:,.0f} <small>km</small>'), ('Moon direction', f'{st["az"]:.0f}° <small>{sc_compass(st["az"])}</small>')]
    pos_ = 'width:312px' if col else 'left:24px;top:80px;width:312px'
    return f'<div class="hud-card" style="{pos_}">{readout(rows, "Your journey")}</div>'

def sc_compass(az):
    names = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
    return names[int((az % 360) / 22.5 + 0.5) % 16]

def ghost_note(info):
    if not info['ghost']: return ''
    if info['below']:
        txt = 'The Moon is below your horizon here. The Earth is faded so the sightline stays in view.'
    else:
        txt = 'You are on the far side from this camera. The Earth is faded so you stay in view.'
    return f'<div class="hint" style="left:auto;right:auto;left:372px;bottom:24px;max-width:560px">{ico("info","sm")}{txt}</div>'

def frame_outside(model, t, running=False, sat=False, face='down', open_params=False, photo_open=True, hint_extra=''):
    if model == 'globe':
        sv, info = outside_globe(t, sat=sat)
        notes = ghost_note(info)
    else:
        sv, info = outside_flat(t, face, sat=sat)
        notes = ''
    chip = sc_chip(model)
    return stage(sv, chip + journey_card(model, t) + inset(model, t, face) + notes + moon_panel(model, 'outside', t, running, open_params, photo_open, 'sat' if sat else 'line', face, scrolled=open_params), label=f'The Moon\'s face, outside view, {model} model, {t*100:.0f}% of the way')

def sc_chip(model):
    name = 'Globe model' if model == 'globe' else 'Flat model'
    return f'<div class="chip-glass" style="top:24px;left:24px"><span class="key {model}"></span>{name}<small>· what it predicts</small></div>'

# ------------------------------------------------------------------ observer (the lock-on view)
def frame_observer(model, t, face='down', photo_open=False, fov=40.0, mag=30):
    sv, st = lockon_scene(model, t, face, fov=fov, mag=mag)
    chip = sc_chip(model)
    rows = moon_rows(model, st, t, face) + [('Angular size', f'{st["size"]:.2f}° <small>true, at any field of view</small>')]
    card = f'<div class="hud-col" style="bottom:auto;top:72px">{journey_card(model, t, col=True)}<div class="hud-card" style="width:312px">{readout(rows, "The Moon now")}</div></div>'
    txt = 'The camera is locked on the Moon. Your up stays up, so the Moon turns as you travel.' + (f' Moon drawn ×{mag} larger than true size. Display only.' if mag > 1 else '')
    hint = f'<div class="hint" style="max-width:520px">{ico("info","sm")}{txt}</div>'
    return stage(sv, chip + card + hint + hud_compass(st['az'], f'{st["az"]:.0f}° {sc_compass(st["az"])}', fov) + moon_panel(model, 'observer', t, False, False, photo_open, 'line', face, fov=fov, mag=mag), label=f"The Moon's face, observer view, {model} model, field of view {fov:.0f} degrees")
