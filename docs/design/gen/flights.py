"""Demo 4, Flight paths: maths, scenes and panel for the mock-ups.
Geometry only. Distances come from the haversine formula on a sphere of radius 6,371 km and from the azimuthal equidistant disc with a matching circle
(k = sin c0 / c0). Karan's core replaces these numbers; the design does not quote them as results.
Airport positions are from OurAirports (public domain), see airports_subset.json. Scheduled times are cited with source and date checked."""
import math, json, os
import numpy as np
import art, geo
from art import svg, globe_group, disc_group, grain_rect, IVORY, STEEL, CLAY
from scenes2 import tag, space_bg
from ui_parts import *

_HERE = os.path.dirname(os.path.abspath(__file__))
RE = 6371.0
D2R = math.pi / 180
MATCH = '#EE4E5E'
CRUISE = 900.0
AIRPORTS = json.load(open(os.path.join(_HERE, 'airports_subset.json')))
CHECKED = '17 Dec 2026'

# curated routes: key -> (from, to, group, flight, airline, scheduled hours, source label, source url)
ROUTES = {
    'SYD-SCL': ('SYD', 'SCL', 'S', 'QF27', 'Qantas', 12.5, 'FlightStats, QF27, scheduled flight time', 'https://www.flightstats.com/v2/flight-details/QF/27'),
    'PER-JNB': ('PER', 'JNB', 'S', None, None, None, None, None),
    'SYD-JNB': ('SYD', 'JNB', 'S', None, None, None, None, None),
    'MEL-SCL': ('MEL', 'SCL', 'S', None, None, None, None, None),
    'JNB-GRU': ('JNB', 'GRU', 'S', None, None, None, None, None),
    'LHR-JFK': ('LHR', 'JFK', 'N', 'BA117', 'British Airways', 8.0, 'FlightStats, BA117, scheduled flight time', 'https://www.flightstats.com/v2/flight-details/BA/117'),
    'LAX-NRT': ('LAX', 'NRT', 'N', None, None, None, None, None),
    'PER-SYD': ('PER', 'SYD', 'X', None, None, None, None, None),   # not curated: used to show the "no recorded time" state
}

# ------------------------------------------------------------------ maths
def vec(lat, lon):
    la, lo = lat * D2R, lon * D2R
    return np.array([math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la)])

def gc_km(a, b):
    va, vb = vec(*a), vec(*b)
    return RE * math.atan2(np.linalg.norm(np.cross(va, vb)), float(va @ vb))

def gc_point(a, b, s):
    va, vb = vec(*a), vec(*b)
    w = math.acos(max(-1, min(1, float(va @ vb))))
    if w < 1e-9: return a
    p = (math.sin((1 - s) * w) * va + math.sin(s * w) * vb) / math.sin(w)
    return (math.degrees(math.asin(max(-1, min(1, p[2])))), math.degrees(math.atan2(p[1], p[0])))

def k_of(lat0):
    c0 = (90.0 - lat0) * D2R
    return 1.0 if c0 < 1e-6 else math.sin(c0) / c0

def ae_xy(p, k):
    c = (90.0 - p[0]) * D2R
    r = RE * k * c
    return (r * math.sin(p[1] * D2R), r * math.cos(p[1] * D2R))

def flat_km(a, b, k):
    xa, ya = ae_xy(a, k); xb, yb = ae_xy(b, k)
    return math.hypot(xa - xb, ya - yb)

def rim_km(k): return k * math.pi * RE
def ring_km(lat0): return 2 * math.pi * RE * math.sin((90.0 - lat0) * D2R)

def hm(h):
    m = int(round(h * 60)); return f'{m // 60} h {m % 60:02d} m'

def km(x): return f'{x:,.0f}'

def lat_txt(lat):
    if abs(lat) < 0.05: return '0° · Equator'
    return f'{abs(lat):.0f}° {"N" if lat > 0 else "S"}'

def ap(code): return AIRPORTS[code]
def pos(code): a = AIRPORTS[code]; return (a['lat'], a['lon'])

def numbers(route, lat0, cruise=CRUISE):
    fr, to, grp, fno, air, sched, src, url = ROUTES[route]
    a, b = pos(fr), pos(to)
    k = k_of(lat0)
    dg, df = gc_km(a, b), flat_km(a, b, k)
    n = dict(a=a, b=b, k=k, dg=dg, df=df, tg=dg / cruise, tf=df / cruise, sched=sched, fno=fno, air=air, src=src, url=url, rim=rim_km(k), ring=ring_km(lat0))
    if sched:
        n['sg'] = dg / sched; n['sf'] = df / sched
    return n

# ------------------------------------------------------------------ scene helpers
def plane(x, y, ang_deg, color, size=26):
    """Lucide plane, nose pointing along the screen angle ang_deg (atan2(dy, dx), y down)."""
    d = ('M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z')
    s = size / 24
    return (f'<g transform="translate({x:.1f} {y:.1f}) rotate({ang_deg + 45:.1f}) scale({s:.3f}) translate(-12 -12)">'
            f'<path d="{d}" fill="none" stroke="#07090D" stroke-width="4.6" stroke-linejoin="round"/>'
            f'<path d="{d}" fill="{color}" stroke="{color}" stroke-width="1.4" stroke-linejoin="round"/></g>')

def pill(x, y, text, color, anchor='middle', w=None, sub=''):
    """small dark glass label with a coloured dot"""
    tw = w or (len(text) * 7.4 + 30 + (len(sub) * 6.6 + 8 if sub else 0))
    x0 = x - tw / 2 if anchor == 'middle' else (x if anchor == 'start' else x - tw)
    s = (f'<g><rect x="{x0:.1f}" y="{y-14:.1f}" width="{tw:.1f}" height="28" rx="14" fill="#0C0F16" fill-opacity=".9" stroke="{color}" stroke-opacity=".75" stroke-width="1.2"/>'
         f'<circle cx="{x0+14:.1f}" cy="{y:.1f}" r="4" fill="{color}"/>'
         f'<text x="{x0+25:.1f}" y="{y+4.6:.1f}" font-size="13" font-weight="600" fill="{IVORY}" font-family="Geist,system-ui,sans-serif">{text}'
         + (f'<tspan font-weight="400" fill="{IVORY}" fill-opacity=".7" dx="6">{sub}</tspan>' if sub else '') + '</text></g>')
    return s

def airport_mark(x, y, code, city, color, side='r', faded=False):
    op = .5 if faded else 1
    out = f'<g opacity="{op}"><circle cx="{x:.1f}" cy="{y:.1f}" r="5.5" fill="#0C0F16" stroke="{color}" stroke-width="2.2"/><circle cx="{x:.1f}" cy="{y:.1f}" r="12" fill="none" stroke="{color}" stroke-opacity=".35"/>'
    dy = 0
    out += (f'<text x="{x:.1f}" y="{y-28:.1f}" text-anchor="middle" font-size="14" font-weight="700" fill="{IVORY}" font-family="Geist,system-ui,sans-serif" stroke="#07090D" stroke-width="3.2" paint-order="stroke" letter-spacing=".04em">{code}</text>'
            f'<text x="{x:.1f}" y="{y-14:.1f}" text-anchor="middle" font-size="12.5" fill="{IVORY}" fill-opacity=".85" font-family="Geist,system-ui,sans-serif" stroke="#07090D" stroke-width="3" paint-order="stroke">{city}</text></g>')
    return out

def scale_bar(x, y, px, label):
    return (f'<g><path d="M{x:.1f},{y}h{px:.1f}M{x:.1f},{y-5}v10M{x+px:.1f},{y-5}v10" stroke="{IVORY}" stroke-opacity=".8" stroke-width="1.5" fill="none"/>'
            f'<text x="{x+px/2:.1f}" y="{y+20}" text-anchor="middle" font-size="12.5" fill="{IVORY}" fill-opacity=".85" font-family="Geist,system-ui,sans-serif">{label}</text></g>')

def split_visible(pts):
    """pts: list of ((x, y), z). returns list of (visible, [xy...]) runs"""
    runs = []; cur = []; vis = None
    for xy, z in pts:
        v = z > 0
        if vis is None: vis = v
        if v != vis:
            runs.append((vis, cur)); cur = [cur[-1]] if cur else []; vis = v
        cur.append(xy)
    if cur: runs.append((vis, cur))
    return runs

def path_d(xs): return 'M' + 'L'.join(geo.fmt(p) for p in xs)

def line2(d, color, w, op=1, dash=''):
    """a path with a dark underlay so it reads on land and ocean"""
    da = f' stroke-dasharray="{dash}"' if dash else ''
    return (f'<path d="{d}" fill="none" stroke="#07090D" stroke-opacity=".55" stroke-width="{w+2.8}" stroke-linecap="round" stroke-linejoin="round"{da}/>'
            f'<path d="{d}" fill="none" stroke="{color}" stroke-opacity="{op}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"{da}/>')

# ------------------------------------------------------------------ the two maps
HW, HH = 542, 900

def scales(n):
    """one scale for both maps, so the disc grows and shrinks around the ring: px per km, globe radius px, disc rim radius px"""
    px = min(258.0 / n['rim'], 200.0 / RE)
    return px, RE * px, n['rim'] * px

def globe_half(route, lat0, s_g, uid='fg', R=None, cx=271, cy=322, labels=('Airports', 'Distances')):
    fr, to = ROUTES[route][0], ROUTES[route][1]
    a, b = pos(fr), pos(to)
    n = numbers(route, lat0)
    pxkm, R, _ = scales(n)
    mid = gc_point(a, b, .5)
    lat_c = max(-50.0, min(50.0, mid[0] * 0.75))
    view = geo.Ortho(mid[1], lat_c, R, cx, cy)
    d, body = globe_group(view, uid)
    out = [space_bg(41, avoid=(cx, cy, R + 10)), body]
    # matching circle: the parallax at lat0 (front solid, back dotted)
    ring = [view.proj(vec(lat0, lo)) for lo in np.linspace(-180, 180, 241)]
    front_pts = []
    for vis, xs in split_visible(ring):
        if len(xs) < 2: continue
        dd = path_d(xs)
        if vis:
            out.append(line2(dd, MATCH, 2.6)); front_pts += xs
        else:
            out.append(f'<path d="{dd}" fill="none" stroke="{MATCH}" stroke-opacity=".4" stroke-width="1.6" stroke-dasharray="2 5" stroke-linecap="round"/>')
    # route
    pts = [view.proj(vec(*gc_point(a, b, s))) for s in np.linspace(0, 1, 181)]
    for vis, xs in split_visible(pts):
        if len(xs) < 2: continue
        if vis: out.append(line2(path_d(xs), STEEL, 3.2))
        else: out.append(f'<path d="{path_d(xs)}" fill="none" stroke="{STEEL}" stroke-opacity=".4" stroke-width="2" stroke-dasharray="2 5" stroke-linecap="round"/>')
    # airports (when the two are close on screen, codes only and no distance pill)
    sep = math.hypot(*(np.array(view.proj(vec(*a))[0]) - np.array(view.proj(vec(*b))[0])))
    tight = sep < 120
    for code, p, side in ((fr, a, 'r'), (to, b, 'l')):
        (x, y), z = view.proj(vec(*p))
        out.append(airport_mark(x, y, code, '' if tight else ap(code)['city'], STEEL, side, faded=z <= 0) if (z > 0 and 'Airports' in labels) else '')
    # distance pill at the visible midpoint
    (mx, my), mz = view.proj(vec(*mid))
    if mz > 0 and 'Distances' in labels:
        out.append(pill(mx, my + (34 if not tight else 40), f'{km(n["dg"])} km', STEEL, 'middle', sub='great circle'))
    # plane
    s = max(0.0, min(1.0, s_g))
    p0 = gc_point(a, b, max(0, s - .004)); p1 = gc_point(a, b, min(1, s + .004))
    (x0, y0), z0 = view.proj(vec(*p0)); (x1, y1), z1 = view.proj(vec(*p1))
    if 0 < s and z0 > 0 and z1 > 0:
        out.append(plane((x0 + x1) / 2, (y0 + y1) / 2, math.degrees(math.atan2(y1 - y0, x1 - x0)), STEEL))
    # ring label: outside the ring on the open side (above when the ring is above the centre, below when it is below), kept inside the half
    if front_pts:
        txt = f'Matching circle · {lat_txt(lat0)}'
        w_ = len(txt) * 7.4 + 30
        mean_y = sum(q[1] for q in front_pts) / len(front_pts)
        if mean_y <= cy:
            anchor_pt = min(front_pts, key=lambda q: q[1]); ly = anchor_pt[1] - 26
        else:
            anchor_pt = max(front_pts, key=lambda q: q[1]); ly = anchor_pt[1] + 26
        lx = max(w_ / 2 + 10, min(HW - w_ / 2 - 10, anchor_pt[0]))
        out.append(pill(lx, ly, txt, MATCH, 'middle'))
    else:
        out.append(pill(cx, cy + R + 34, f'Matching circle · {lat_txt(lat0)} (other side of the globe)', MATCH, 'middle'))
    # scale bar, near the centre of the globe the scale is R / 6,371 px per km
    out.append(scale_bar(24, 166, 2000 * pxkm, '2,000 km'))
    out.append(grain_rect(HW, HH, .04))
    return svg(HW, HH, ''.join(out), d, 'scene', f'Globe model: great-circle route from {ap(fr)["city"]} to {ap(to)["city"]} with the matching circle at {lat_txt(lat0)}')

def disc_half(route, lat0, s_f, uid='fd', R=None, cx=271, cy=318, sq=0.72, labels=('Airports', 'Distances')):
    fr, to = ROUTES[route][0], ROUTES[route][1]
    a, b = pos(fr), pos(to)
    n = numbers(route, lat0)
    pxkm, _, R = scales(n)
    mid = gc_point(a, b, .5)
    D = geo.Disc(R, cx, cy, rot=-mid[1], squash=sq)
    d, body = disc_group(D, uid, wall=16)
    out = [space_bg(42, avoid=(cx, cy, R + 10)), body]
    pxkm = R / n['rim']
    r0 = R * (90.0 - lat0) / 180.0
    # matching circle
    out.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{r0:.1f}" ry="{r0*sq:.1f}" fill="none" stroke="#07090D" stroke-opacity=".55" stroke-width="5.4"/>')
    out.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{r0:.1f}" ry="{r0*sq:.1f}" fill="none" stroke="{MATCH}" stroke-width="2.6"/>')
    # the globe's great-circle route drawn on the disc (as flown), dashed ivory
    gcp = [D.proj(*(lambda p: (p[1], p[0]))(gc_point(a, b, s))) for s in np.linspace(0, 1, 181)]
    out.append(line2(path_d(gcp), IVORY, 2.2, .9, '7 6'))
    # the straight line on the disc (shortest on the disc), clay
    pa = D.proj(a[1], a[0]); pb = D.proj(b[1], b[0])
    out.append(line2(f'M{pa[0]:.1f},{pa[1]:.1f}L{pb[0]:.1f},{pb[1]:.1f}', CLAY, 3.2))
    # airports
    for code, p, q, side in ((fr, a, pa, 'r'), (to, b, pb, 'l')):
        if 'Airports' in labels:
            out.append(airport_mark(q[0], q[1], code, ap(code)['city'], CLAY, side))
    # distance pill beside the straight line midpoint
    mxp, myp = (pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2
    if 'Distances' in labels:
        out.append(pill(mxp, myp + 30, f'{km(n["df"])} km', CLAY, 'middle', sub='straight line'))
    # plane on the straight line
    s = max(0.0, min(1.0, s_f))
    if s > 0:
        px_, py_ = pa[0] + (pb[0] - pa[0]) * s, pa[1] + (pb[1] - pa[1]) * s
        out.append(plane(px_, py_, math.degrees(math.atan2(pb[1] - pa[1], pb[0] - pa[0])), CLAY))
    # ring label
    out.append(pill(cx, cy - r0 * sq - 26, f'Matching circle · {lat_txt(lat0)}', MATCH, 'middle'))
    out.append(f'<circle cx="{cx}" cy="{cy}" r="3.2" fill="{IVORY}"/>' + tag(cx, cy - 22, 'North pole', IVORY, 'middle'))
    out.append(scale_bar(24, 166, 2000 * pxkm, '2,000 km'))
    out.append(grain_rect(HW, HH, .04))
    return svg(HW, HH, ''.join(out), d, 'scene', f'Flat model: the straight line and the great-circle route between {ap(fr)["city"]} and {ap(to)["city"]} with the matching circle at {lat_txt(lat0)}')

# ------------------------------------------------------------------ the cards on the stage
def route_name(route):
    fr, to = ROUTES[route][0], ROUTES[route][1]
    return f'{ap(fr)["city"]} to {ap(to)["city"]}'

def cmp_card(route, lat0, cruise=CRUISE, bottom=116, static=False):
    n = numbers(route, lat0, cruise)
    fr, to = ROUTES[route][0], ROUTES[route][1]
    def cell(big, small='', cls=''):
        return f'<div class="c {cls}"><b>{big}</b><small>{small}</small></div>'
    if n['sched']:
        cam_t = cell(hm(n['sched']), f'Scheduled flight time, {n["fno"]} ({n["air"]}). <a href="#">{n["src"].split(",")[0]}</a>, checked {CHECKED}', 'cam')
        sg = cell(f'{km(n["sg"])} km/h', f'{n["sg"]/cruise:.2f}× the {km(cruise)} km/h cruise')
        sf = cell(f'{km(n["sf"])} km/h', f'{n["sf"]/cruise:.2f}× the {km(cruise)} km/h cruise')
        cam_s = cell('', '')
    else:
        cam_t = cell('No recorded time yet', 'This pair is not in the curated list, so there is no cited flight time to compare with.', 'cam none')
        sg = cell('—', 'Needs a recorded time'); sf = cell('—', 'Needs a recorded time'); cam_s = cell('', '')
    st = 'position:static;width:964px' if static else f'bottom:{bottom}px'
    return (f'<div class="fl-card" role="table" aria-label="Route comparison" style="{st}">'
            f'<div class="h"></div><div class="h"><span class="key globe"></span>Globe model<small>what it predicts</small></div><div class="h"><span class="key flat"></span>Flat model<small>what it predicts</small></div><div class="h cam">What cameras record</div>'
            f'<div class="k">Distance</div>{cell(km(n["dg"]) + " km", "Great circle")}{cell(km(n["df"]) + " km", "Straight line on the disc")}{cell("", "")}'
            f'<div class="k">Time at {km(cruise)} km/h</div>{cell(hm(n["tg"]))}{cell(hm(n["tf"]))}{cam_t}'
            f'<div class="k">Speed needed to match the recorded time</div>{sg}{sf}{cam_s}'
            f'</div>')

def clock_bar(route, lat0, t_h, cruise=CRUISE, playing=False, static=False):
    n = numbers(route, lat0, cruise)
    tmax = max(n['tg'], n['tf'], n['sched'] or 0) * 1.02
    def x(t): return t / tmax * 100
    done = x(min(t_h, tmax))
    labs = [(n['tg'], 'globe', f'Globe arrives {hm(n["tg"])}'), (n['tf'], 'flat', f'Flat arrives {hm(n["tf"])}')]
    if n['sched']: labs.append((n['sched'], 'cam', f'Recorded {hm(n["sched"])}'))
    TW = 640.0
    last = {'up': -1e9, 'dn': -1e9}
    ticks = ''
    srt = sorted(labs)
    groups = []
    for it in srt:
        if groups and (it[0] - groups[-1][-1][0]) / tmax * TW < 45: groups[-1].append(it)
        else: groups.append([it])
    for g in groups:
        text = ' · '.join(t for _, _, t in g)
        t_ = g[-1][0]
        px_ = t_ / tmax * TW; w_ = len(text) * 6.9 + 4
        row = 'up' if last['up'] <= px_ - w_ - 10 else ('dn' if last['dn'] <= px_ - w_ - 10 else ('up' if last['up'] < last['dn'] else 'dn'))
        last[row] = px_
        for j, (tt, kind, _) in enumerate(g):
            lab_ = f'<b class="{row} r">{text}</b>' if j == len(g) - 1 else ''
            ticks += f'<i class="tk {kind}" style="left:{x(tt):.2f}%">{lab_}</i>'
    ic = ico('pause') if playing else ico('play')
    return (f'<div class="fl-clock hud-card"{' style="position:relative;left:0;bottom:0"' if static else ""}><button class="bead" aria-label="{"Pause" if playing else "Play"}">{ic}</button>'
            f'<div class="clk"><span class="eyebrow">Flight clock</span><span class="num">{hm(t_h)}</span></div>'
            f'<div class="trk"><span class="line"></span><span class="done" style="width:{done:.2f}%"></span>{ticks}<span class="head" style="left:{done:.2f}%"></span></div>'
            f'<button class="btn quiet sm" style="height:44px">{ico("rotate-ccw","sm")}Restart</button></div>')

# ------------------------------------------------------------------ the panel
def route_rows(selected=None):
    def row(key):
        fr, to = ROUTES[key][0], ROUTES[key][1]
        on = key == selected
        return (f'<button class="route-row" aria-pressed="{"true" if on else "false"}"><span class="iata">{fr}</span>{ico("arrow-right","sm")}<span class="iata">{to}</span>'
                f'<span class="nm">{ap(fr)["city"]} to {ap(to)["city"]}</span>{ico("check","sm") if on else ""}</button>')
    s = '<div class="grp">Southern routes</div>' + ''.join(row(k) for k, v in ROUTES.items() if v[2] == 'S')
    s += '<div class="grp">Northern routes</div>' + ''.join(row(k) for k, v in ROUTES.items() if v[2] == 'N')
    return s

def any_two(from_val='', to_val='', focus=None, results_for=None):
    def fld(label, val, foc):
        st = ' style="border-color:var(--line-3);outline:2px solid var(--focus);outline-offset:2px"' if foc else ''
        txt = f'<span style="flex:1;font-size:15px">{val}</span>' if val else '<span style="flex:1;font-size:15px;color:var(--ivory-300)">Airport or city</span>'
        return f'<div style="flex:1;min-width:0"><div class="field-label"><span class="eyebrow">{label}</span></div><div class="search"{st}>{ico("plane","sm")}{txt}</div></div>'
    s = f'<div style="display:flex;gap:8px">{fld("From", from_val, focus == "from")}{fld("To", to_val, focus == "to")}</div>'
    if results_for:
        items = [(a['name'], f'{a["code"]} · {a["country"]}') for a in results_for]
        li = ''.join(f'<li class="{"hl" if i == 0 else ""}">{ico("plane","sm")}<span class="t">{nm}<small>{sub}</small></span></li>' for i, (nm, sub) in enumerate(items))
        s += f'<ul class="results" role="listbox">{li}<li class="src" style="display:block;padding:6px 10px 4px;font-size:12px;color:var(--ivory-300)">Airports from OurAirports</li></ul>'
    s += '<div class="note">Any two airports with scheduled service. Distances and times come from the maths; a recorded time appears only for routes in the curated list.</div>'
    return s

def lat_pct(lat): return (90.0 - lat) / 150.0 * 100

def match_control(lat0, n, focus=False, at_limit=False):
    pct = lat_pct(lat0)
    marks = [(90, '90° N'), (0, 'Equator'), (-60, '60° S')]
    ticks = ''.join(f'<i class="tick{" on" if abs(m[0] - lat0) < .6 else ""}" style="left:{lat_pct(m[0]):.1f}%"></i>' for m in [(90,), (45,), (0,), (-30,), (-60,)])
    lab = ('<div class="fov-labs top" style="height:16px"><span class="fl" style="left:0">90° N</span>'
           f'<span class="fl{" on" if abs(lat0) < .6 else ""}" style="left:{lat_pct(0):.1f}%;transform:translateX(-50%)">Equator</span><span class="fl" style="right:0">60° S</span></div>')
    fst = ' style="outline:2px solid var(--focus);outline-offset:3px;border-radius:12px"' if focus else ''
    sl = (f'<div class="slider fov-slider match" role="slider" aria-label="Matching circle latitude" aria-valuemin="-60" aria-valuemax="90" aria-valuenow="{lat0:.0f}" '
          f'aria-valuetext="{lat_txt(lat0)}" style="--v:{pct:.2f}%"><span class="track"></span><span class="fill"></span>{ticks}<span class="knob"></span></div>')
    rows = (f'<div class="rows"><div class="row" style="min-height:40px"><span class="k">Matching latitude</span><span class="field">{lat_txt(lat0)}</span></div>'
            f'<div class="row" style="min-height:40px"><span class="k">Disc radius to the rim</span><span class="field">{km(n["rim"])}<small>km</small></span></div>'
            f'<div class="row" style="min-height:40px"><span class="k">Ring length, both models</span><span class="field">{km(n["ring"])}<small>km</small></span></div></div>')
    note = ('The slider stops at 60° S. Beyond that the disc shrinks toward a point, so there is nothing useful left to compare.' if at_limit else
            'Where the flat disc and the globe agree on length. Everything else on the disc scales from this ring.')
    reset = '' if abs(lat0) < .6 else f'<button class="btn quiet sm" style="align-self:flex-start;height:36px">{ico("rotate-ccw","sm")}Back to the equator</button>'
    return (f'<div{fst}><div class="field-label"><span class="eyebrow" style="display:flex;align-items:center;gap:8px"><span class="key" style="width:10px;height:10px;border-radius:50%;background:{MATCH};display:inline-block"></span>Matching circle</span><span class="num">{lat_txt(lat0)}</span></div>'
            f'{lab}{sl}{rows}<div class="note" style="margin-top:8px">{note}</div>{reset}</div>')

def cruise_control(v=CRUISE, focus=False):
    pct = (v - 500) / 700 * 100
    fst = ' style="outline:2px solid var(--focus);outline-offset:3px;border-radius:12px"' if focus else ''
    return (f'<div{fst}><div class="field-label"><span class="eyebrow">Cruise speed</span><span class="num">{km(v)} km/h</span></div>'
            f'{slider(round(pct), ticks=(57,))}<div class="note" style="margin-top:6px">Typical airliner cruise is about 900 km/h. Both planes fly at this speed; only the distance differs.</div></div>')

def route_card(route, open_=False, any_=None):
    fr, to = ROUTES[route][0], ROUTES[route][1]
    fno = ROUTES[route][3]
    sub = f'{ROUTES[route][3]} · {ROUTES[route][4]}' if fno else 'No flight number: not in the curated list'
    sel = (f'<div class="card pad route-sel"><div class="pair"><span class="iata">{fr}</span>{ico("plane","sm")}<span class="iata">{to}</span>'
           f'<button class="bead sm" aria-label="Swap direction">{ico("arrow-left-right","sm")}</button></div>'
           f'<div class="nm">{route_name(route)}</div><div class="sub">{sub}</div></div>')
    body = route_rows(route) + '<div class="grp">Any two airports</div>' + (any_ or f'<button class="route-row"><span class="iata" style="width:auto">{ico("plane","sm")}</span><span class="nm">Pick two airports</span>{ico("chevron-right","sm")}</button>')
    acc = accordion('Change route', f'<div class="route-list">{body}</div>', open_=open_)
    return f'<div>{field_label("Route")}{sel}{acc}</div>'

def flights_panel(route='SYD-SCL', lat0=0.0, cruise=CRUISE, open_route=False, any_=None, focus=None, at_limit=False, labels=None):
    n = numbers(route, lat0, cruise)
    labs = labels or [('Airports', True), ('Distances', True), ('Grid', True)]
    body = (route_card(route, open_route, any_) + match_control(lat0, n, focus == 'match', at_limit) + cruise_control(cruise, focus == 'cruise')
            + labels_chips(labs) + reset_button())
    return f'<aside class="panel" aria-label="Controls">{head("Flight paths")}<div class="panel-body">{body}</div><div class="panel-foot">{sound_card()}</div></aside>'

def hud_chips():
    return ('<div class="chip-glass" style="top:24px;left:24px"><span class="key globe"></span>Globe model<small>what it predicts</small></div>'
            f'<div class="chip-glass" style="top:24px;left:{HW+24}px"><span class="key flat"></span>Flat model<small>what it predicts</small></div>')

def legend():
    def it(sw, text): return f'<span class="lg">{sw}{text}</span>'
    return ('<div class="fl-legend hud-card">'
            + it(f'<i class="sw" style="background:{STEEL}"></i>', 'Great-circle route')
            + it(f'<i class="sw" style="background:{CLAY}"></i>', 'Straight line on the disc')
            + it(f'<i class="sw dash"></i>', 'The same great-circle route drawn on the disc')
            + it(f'<i class="sw ring" style="border-color:{MATCH}"></i>', 'Matching circle')
            + '</div>')

def flights_stage(route='SYD-SCL', lat0=0.0, t_h=7.0, cruise=CRUISE, playing=False, **pk):
    from build import stage
    n = numbers(route, lat0, cruise)
    sg = min(1.0, t_h / n['tg']); sf = min(1.0, t_h / n['tf'])
    gs = globe_half(route, lat0, sg, uid=f'fg{route[:3]}{int(lat0)}{int(t_h*10)}')
    ds = disc_half(route, lat0, sf, uid=f'fd{route[:3]}{int(lat0)}{int(t_h*10)}')
    halves = (f'<div class="half" style="left:0;width:{HW}px">{gs}</div><div class="half" style="left:{HW}px;width:{HW}px">{ds}</div><div class="divider-v" style="left:{HW}px"></div>')
    inner = halves + hud_chips() + legend() + cmp_card(route, lat0, cruise) + clock_bar(route, lat0, t_h, cruise, playing) + flights_panel(route, lat0, cruise, **pk)
    return stage('', inner, label=f'Flight paths, {route_name(route)}')

def menu_scene():
    """preview art for the demo menu: a globe with two routes and the matching ring"""
    W, H = 1440, 900
    R = 330; cx, cy = 900, 520
    view = geo.Ortho(-150, -30, R, cx, cy)
    d, body = globe_group(view, 'mnf')
    out = [space_bg(43, avoid=(cx, cy, R + 10)), body]
    for lat0 in (0.0,):
        ring = [view.proj(vec(lat0, lo)) for lo in np.linspace(-180, 180, 241)]
        for vis, xs in split_visible(ring):
            if len(xs) > 1 and vis: out.append(line2(path_d(xs), MATCH, 2.4))
    for key in ('SYD-SCL', 'PER-JNB'):
        a, b = pos(ROUTES[key][0]), pos(ROUTES[key][1])
        pts = [view.proj(vec(*gc_point(a, b, s))) for s in np.linspace(0, 1, 121)]
        for vis, xs in split_visible(pts):
            if len(xs) > 1 and vis: out.append(line2(path_d(xs), STEEL, 3.2))
    out.append(grain_rect(W, H, .04))
    return svg(W, H, ''.join(out), d, 'scene', 'A globe with two flight routes and the matching circle')
