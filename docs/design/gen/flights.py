"""Demo 4, Flight paths: maths, scenes and panel for the mock-ups (design for Vikram's ARCHITECTURE.md 6.4).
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

FS = ('FlightStats', 'https://www.flightstats.com/v2/flight-details/QF/27', 'Scheduled for 13 Dec 2026')
FR = ('Flightradar24', 'https://www.flightradar24.com/data/playback/42ffb881', 'Route average, period not stated by the source')
BA = ('FlightStats', 'https://www.flightstats.com/v2/flight-details/BA/117', 'Scheduled for 9 Dec 2026')

def _r(fr, to, grp, fno=None, air=None, block=None, airb=None, bsrc=None, asrc=None):
    return dict(fr=fr, to=to, grp=grp, fno=fno, air=air, block=block, airb=airb, bsrc=bsrc, asrc=asrc)

# curated routes (mock-up subset; Karan's file decides the real list). Hours; every figure here has a source and a date checked.
ROUTES = {
    'SYD-SCL': _r('SYD', 'SCL', 'S', 'QF27', 'Qantas', 12.5, 12 + 4 / 60, FS, FR),
    'PER-JNB': _r('PER', 'JNB', 'S'),
    'SYD-JNB': _r('SYD', 'JNB', 'S'),
    'MEL-SCL': _r('MEL', 'SCL', 'S'),
    'JNB-GRU': _r('JNB', 'GRU', 'S'),
    'LHR-JFK': _r('LHR', 'JFK', 'N', 'BA117', 'British Airways', 8.0, None, BA, None),
    'LAX-NRT': _r('LAX', 'NRT', 'N'),
    'PER-SYD': _r('PER', 'SYD', 'X'),   # not curated: shows the "no schedule in the list" state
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

def ae_inv(x, y, k):
    """disc point (km) back to (lat, lon); None past the rim"""
    r = math.hypot(x, y)
    c = r / (RE * k)
    if c > math.pi + 1e-9: return None
    return (90.0 - math.degrees(c), math.degrees(math.atan2(x, y)))

def flat_km(a, b, k):
    xa, ya = ae_xy(a, k); xb, yb = ae_xy(b, k)
    return math.hypot(xa - xb, ya - yb)

def gc_on_disc_km(a, b, k, n=240):
    pts = [ae_xy(gc_point(a, b, s), k) for s in np.linspace(0, 1, n)]
    return sum(math.hypot(p[0] - q[0], p[1] - q[1]) for p, q in zip(pts, pts[1:]))

def rim_km(k): return k * math.pi * RE
def ring_km(lat0): return 2 * math.pi * RE * math.sin((90.0 - lat0) * D2R)

def equal_lat(a, b):
    """matching latitude at which the flat straight-line distance equals the great-circle distance (None if not between 90 N and 60 S)"""
    dg = gc_km(a, b)
    f = lambda lat: flat_km(a, b, k_of(lat)) - dg
    lats = np.arange(89.5, -60.01, -0.25)
    prev = float(lats[0]); fp = f(prev)
    for lat in lats[1:]:
        lat = float(lat); fc = f(lat)
        if fp * fc < 0:
            lo, hi = lat, prev
            for _ in range(40):
                mid = (lo + hi) / 2
                if f(lo) * f(mid) <= 0: hi = mid
                else: lo = mid
            return (lo + hi) / 2
        prev, fp = lat, fc
    return None

def hm(h):
    m = int(round(h * 60)); return f'{m // 60} h {m % 60:02d} m'

def km(x): return f'{x:,.0f}'

def lat_txt(lat):
    if abs(lat) < 0.05: return '0° · Equator'
    return f'{abs(lat):.0f}° {"N" if lat > 0 else "S"}'

def lat_paren(lat):
    if abs(lat) < 0.5: return '0° (Equator)'
    if lat > 89.5: return '90° N (North Pole)'
    if lat < -59.5: return '60° S (limit)'
    return f'{abs(lat):.0f}° {"N" if lat > 0 else "S"}'

def ap(code): return AIRPORTS[code]
def pos(code): a = AIRPORTS[code]; return (a['lat'], a['lon'])
def ends(route): return pos(ROUTES[route]['fr']), pos(ROUTES[route]['to'])

def numbers(route, lat0, cruise=CRUISE, basis='block'):
    r = ROUTES[route]
    a, b = pos(r['fr']), pos(r['to'])
    k = k_of(lat0)
    dg, df = gc_km(a, b), flat_km(a, b, k)
    rec = r['block'] if basis == 'block' else r['airb']
    n = dict(a=a, b=b, k=k, dg=dg, df=df, tg=dg / cruise, tf=df / cruise, rec=rec, block=r['block'], airb=r['airb'], fno=r['fno'], air=r['air'],
             rim=rim_km(k), ring=ring_km(lat0), basis=basis)
    if rec:
        n['sg'] = dg / rec; n['sf'] = df / rec
    return n

# ------------------------------------------------------------------ scene helpers
def plane(x, y, ang_deg, color, size=26, hollow=False):
    """Lucide plane, nose pointing along the screen angle ang_deg (atan2(dy, dx), y down)."""
    d = ('M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z')
    s = size / 24
    fill = '#0C0F16' if hollow else color
    return (f'<g transform="translate({x:.1f} {y:.1f}) rotate({ang_deg + 45:.1f}) scale({s:.3f}) translate(-12 -12)">'
            f'<path d="{d}" fill="none" stroke="#07090D" stroke-width="4.6" stroke-linejoin="round"/>'
            f'<path d="{d}" fill="{fill}" stroke="{color}" stroke-width="{2.0 if hollow else 1.4}" stroke-linejoin="round"/></g>')

def pill(x, y, text, color, anchor='middle', w=None, sub=''):
    tw = w or (len(text) * 7.4 + 30 + (len(sub) * 6.6 + 8 if sub else 0))
    x0 = x - tw / 2 if anchor == 'middle' else (x if anchor == 'start' else x - tw)
    return (f'<g><rect x="{x0:.1f}" y="{y-14:.1f}" width="{tw:.1f}" height="28" rx="14" fill="#0C0F16" fill-opacity=".9" stroke="{color}" stroke-opacity=".75" stroke-width="1.2"/>'
            f'<circle cx="{x0+14:.1f}" cy="{y:.1f}" r="4" fill="{color}"/>'
            f'<text x="{x0+25:.1f}" y="{y+4.6:.1f}" font-size="13" font-weight="600" fill="{IVORY}" font-family="Geist,system-ui,sans-serif">{text}'
            + (f'<tspan font-weight="400" fill="{IVORY}" fill-opacity=".7" dx="6">{sub}</tspan>' if sub else '') + '</text></g>')

def airport_mark(x, y, code, city, color, faded=False, below=False):
    op = .5 if faded else 1
    out = f'<g opacity="{op}"><circle cx="{x:.1f}" cy="{y:.1f}" r="5.5" fill="#0C0F16" stroke="{color}" stroke-width="2.2"/><circle cx="{x:.1f}" cy="{y:.1f}" r="12" fill="none" stroke="{color}" stroke-opacity=".35"/>'
    y1, y2 = (y + 28, y + 42) if below else (y - 28, y - 14)
    out += (f'<text x="{x:.1f}" y="{y1:.1f}" text-anchor="middle" font-size="14" font-weight="700" fill="{IVORY}" font-family="Geist,system-ui,sans-serif" stroke="#07090D" stroke-width="3.2" paint-order="stroke" letter-spacing=".04em">{code}</text>')
    if city:
        out += f'<text x="{x:.1f}" y="{y2:.1f}" text-anchor="middle" font-size="12.5" fill="{IVORY}" fill-opacity=".85" font-family="Geist,system-ui,sans-serif" stroke="#07090D" stroke-width="3" paint-order="stroke">{city}</text>'
    return out + '</g>'

def scale_bar(x, y, px, label):
    return (f'<g><path d="M{x:.1f},{y}h{px:.1f}M{x:.1f},{y-5}v10M{x+px:.1f},{y-5}v10" stroke="{IVORY}" stroke-opacity=".8" stroke-width="1.5" fill="none"/>'
            f'<text x="{x+px/2:.1f}" y="{y+20}" text-anchor="middle" font-size="12.5" fill="{IVORY}" fill-opacity=".85" font-family="Geist,system-ui,sans-serif">{label}</text></g>')

def split_visible(pts):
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
    da = f' stroke-dasharray="{dash}"' if dash else ''
    return (f'<path d="{d}" fill="none" stroke="#07090D" stroke-opacity=".6" stroke-width="{w+2.8}" stroke-linecap="round" stroke-linejoin="round"{da}/>'
            f'<path d="{d}" fill="none" stroke="{color}" stroke-opacity="{op}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"{da}/>')

def ring_stroke(d):
    """the matching circle: constant 2.6 px red inside a near-opaque dark casing, so it keeps 3:1 or better on ocean, land, ice and cloud alike"""
    return (f'<path d="{d}" fill="none" stroke="#07090D" stroke-opacity=".88" stroke-width="6.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>'
            f'<path d="{d}" fill="none" stroke="{MATCH}" stroke-width="2.6" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>')

DASH = '8 6'

# ------------------------------------------------------------------ the two maps (drawn in a 542 x 900 box; tablet and phone crop it)
HW, HH = 542, 900
CY = 280

def scales(n):
    px = min(240.0 / n['rim'], 180.0 / RE)
    return px, RE * px, n['rim'] * px

def crop(svg_str, y0=76, h=410):
    return svg_str.replace(f'viewBox="0 0 {HW} {HH}"', f'viewBox="0 {y0} {HW} {h}"').replace('preserveAspectRatio="xMidYMid slice"', 'preserveAspectRatio="xMidYMid meet"')

def straight_pts(a, b, k, n=120):
    xa, ya = ae_xy(a, k); xb, yb = ae_xy(b, k)
    return [ae_inv(xa + (xb - xa) * s, ya + (yb - ya) * s, k) for s in np.linspace(0, 1, n)]

def globe_half(route, lat0, s_g, uid='fg', cx=271, cy=CY, labels=('Airports', 'Distances'), sat=False):
    r = ROUTES[route]; fr, to = r['fr'], r['to']
    a, b = pos(fr), pos(to)
    n = numbers(route, lat0)
    pxkm, R, _ = scales(n)
    mid = gc_point(a, b, .5)
    lat_c = max(-50.0, min(50.0, mid[0] * 0.75))
    view = geo.Ortho(mid[1], lat_c, R, cx, cy)
    d, body = globe_group(view, uid, sat=sat)
    out = [space_bg(41, avoid=(cx, cy, R + 10)), body]
    ring = [view.proj(vec(lat0, lo)) for lo in np.linspace(-180, 180, 241)]
    front_pts = []
    for vis, xs in split_visible(ring):
        if len(xs) < 2: continue
        dd = path_d(xs)
        if vis:
            out.append(ring_stroke(dd)); front_pts += xs
        else:
            out.append(f'<path d="{dd}" fill="none" stroke="{MATCH}" stroke-opacity=".5" stroke-width="1.8" stroke-dasharray="2 5" stroke-linecap="round"/>')
    # the two routes, one style each: great circle solid, the disc's straight line dashed (mapped back onto the globe)
    gcp = [view.proj(vec(*gc_point(a, b, s))) for s in np.linspace(0, 1, 181)]
    for vis, xs in split_visible(gcp):
        if len(xs) < 2: continue
        out.append(line2(path_d(xs), STEEL, 3.2) if vis else f'<path d="{path_d(xs)}" fill="none" stroke="{STEEL}" stroke-opacity=".45" stroke-width="2" stroke-dasharray="2 5" stroke-linecap="round"/>')
    sp = [view.proj(vec(*q)) for q in straight_pts(a, b, n['k']) if q]
    for vis, xs in split_visible(sp):
        if len(xs) < 2: continue
        out.append(line2(path_d(xs), STEEL, 2.4, .95, DASH) if vis else f'<path d="{path_d(xs)}" fill="none" stroke="{STEEL}" stroke-opacity=".4" stroke-width="1.6" stroke-dasharray="2 5" stroke-linecap="round"/>')
    sep = math.hypot(*(np.array(view.proj(vec(*a))[0]) - np.array(view.proj(vec(*b))[0])))
    tight = sep < 120
    for code, p, below in ((fr, a, False), (to, b, tight)):
        (x, y), z = view.proj(vec(*p))
        if z > 0 and 'Airports' in labels:
            out.append(airport_mark(x, y, code, '' if tight else ap(code)['city'], STEEL, below=below))
    (mx, my), mz = view.proj(vec(*mid))
    if mz > 0 and 'Distances' in labels:
        out.append(pill(mx, my + (74 if tight else 40), f'{km(n["dg"])} km', STEEL, 'middle', sub='great circle'))
    s = max(0.0, min(1.0, s_g))
    p0 = gc_point(a, b, max(0, s - .004)); p1 = gc_point(a, b, min(1, s + .004))
    (x0, y0), z0 = view.proj(vec(*p0)); (x1, y1), z1 = view.proj(vec(*p1))
    if 0 < s and z0 > 0 and z1 > 0:
        out.append(plane((x0 + x1) / 2, (y0 + y1) / 2, math.degrees(math.atan2(y1 - y0, x1 - x0)), STEEL))
    txt = f'Matching circle · {lat_txt(lat0)}'
    w_ = len(txt) * 7.4 + 30
    if front_pts:
        mean_y = sum(q[1] for q in front_pts) / len(front_pts)
        if mean_y <= cy: ap_pt = min(front_pts, key=lambda q: q[1]); ly = ap_pt[1] - 26
        else: ap_pt = max(front_pts, key=lambda q: q[1]); ly = ap_pt[1] + 26
        lx = max(w_ / 2 + 10, min(HW - w_ / 2 - 10, ap_pt[0]))
        ly = min(ly, 440)   # keep clear of the comparison card below the maps
        out.append(pill(lx, ly, txt, MATCH, 'middle'))
    else:
        out.append(pill(cx, cy + R + 34, txt + ' (other side)', MATCH, 'middle'))
    out.append(scale_bar(24, 166, 2000 * pxkm, '2,000 km'))
    out.append(grain_rect(HW, HH, .04))
    return svg(HW, HH, ''.join(out), d, 'scene', f'Globe model: great-circle route and the disc\'s straight line from {ap(fr)["city"]} to {ap(to)["city"]}, with the matching circle at {lat_txt(lat0)}')

def disc_half(route, lat0, s_f, uid='fd', cx=271, cy=CY, sq=0.72, labels=('Airports', 'Distances'), sat=False, third=False, s_third=0.0):
    r = ROUTES[route]; fr, to = r['fr'], r['to']
    a, b = pos(fr), pos(to)
    n = numbers(route, lat0)
    pxkm, _, R = scales(n)
    mid = gc_point(a, b, .5)
    D = geo.Disc(R, cx, cy, rot=-mid[1], squash=sq)
    d, body = disc_group(D, uid, wall=16, sat=sat)
    out = [space_bg(42, avoid=(cx, cy, R + 10)), body]
    r0 = R * (90.0 - lat0) / 180.0
    ring_d = f'M{cx-r0:.1f},{cy}A{r0:.1f},{r0*sq:.1f} 0 1 0 {cx+r0:.1f},{cy}A{r0:.1f},{r0*sq:.1f} 0 1 0 {cx-r0:.1f},{cy}Z'
    if r0 < 1.5: ring_d = f'M{cx-1.5},{cy}a1.5,1.5 0 1 0 3,0a1.5,1.5 0 1 0 -3,0Z'
    out.append(ring_stroke(ring_d))
    gcp = [D.proj(p[1], p[0]) for p in (gc_point(a, b, s) for s in np.linspace(0, 1, 181))]
    out.append(line2(path_d(gcp), CLAY, 3.2))
    pa = D.proj(a[1], a[0]); pb = D.proj(b[1], b[0])
    out.append(line2(f'M{pa[0]:.1f},{pa[1]:.1f}L{pb[0]:.1f},{pb[1]:.1f}', CLAY, 2.4, .95, DASH))
    dtight = math.hypot(pa[0] - pb[0], pa[1] - pb[1]) < 120
    if 'Airports' in labels:
        for code, q, below in ((fr, pa, False), (to, pb, dtight)):
            out.append(airport_mark(q[0], q[1], code, '' if dtight else ap(code)['city'], CLAY, below=below))
    mxp, myp = (pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2
    if 'Distances' in labels:
        out.append(pill(mxp, myp + (68 if dtight else 34), f'{km(n["df"])} km', CLAY, 'middle', sub='straight line'))
    s = max(0.0, min(1.0, s_f))
    if s > 0:
        out.append(plane(pa[0] + (pb[0] - pa[0]) * s, pa[1] + (pb[1] - pa[1]) * s, math.degrees(math.atan2(pb[1] - pa[1], pb[0] - pa[0])), CLAY))
    if third and s_third > 0:
        i = max(1, min(180, int(round(s_third * 180))))
        (x0, y0), (x1, y1) = gcp[i - 1], gcp[i]
        out.append(plane((x0 + x1) / 2, (y0 + y1) / 2, math.degrees(math.atan2(y1 - y0, x1 - x0)), STEEL, hollow=True))
    txt = f'Matching circle · {lat_txt(lat0)}'
    out.append(pill(cx, cy - r0 * sq - 26, txt, MATCH, 'middle'))
    near_pole = min(math.hypot(q[0] - cx, q[1] - cy) for q in (pa, pb)) < 90
    out.append(f'<circle cx="{cx}" cy="{cy}" r="3.2" fill="{IVORY}"/>' + ('' if near_pole else tag(cx, cy - 22, 'North pole', IVORY, 'middle')))
    out.append(scale_bar(24, 166, 2000 * pxkm, '2,000 km'))
    out.append(grain_rect(HW, HH, .04))
    return svg(HW, HH, ''.join(out), d, 'scene', f'Flat model: the great-circle route and the straight line between {ap(fr)["city"]} and {ap(to)["city"]} with the matching circle at {lat_txt(lat0)}')

# ------------------------------------------------------------------ the cards on the stage
def route_name(route):
    r = ROUTES[route]
    return f'{ap(r["fr"])["city"]} to {ap(r["to"])["city"]}'

def basis_name(basis): return 'block' if basis == 'block' else 'airborne'

def link(label, url): return f'<a href="{url}">{label}</a>'

def cmp_card(route, lat0, cruise=CRUISE, basis='block', cls='', style=''):
    n = numbers(route, lat0, cruise, basis)
    def cell(big, small=''): return f'<div class="c"><b>{big}</b><small>{small}</small></div>'
    nm = basis_name(basis)
    if n['rec']:
        sg = cell(f'{km(n["sg"])} km/h', f'{n["sg"]/cruise:.2f}× cruise'); sf = cell(f'{km(n["sf"])} km/h', f'{n["sf"]/cruise:.2f}× cruise')
    else:
        why = f'No {nm} time yet'
        sg = cell('—', why); sf = cell('—', why)
    eq = equal_lat(n['a'], n['b'])
    if eq is None:
        eqt = '<b>No circle between 90° N and 60° S</b><small>The flat distance is always shorter, or always longer, than the globe\'s.</small>'; btn = ''
    else:
        eqt = f'<b>{lat_txt(eq)}</b><small>The straight line on the disc is as long as the great circle: {km(n["dg"])} km</small>'
        btn = f'<button class="btn quiet sm" style="height:36px;align-self:flex-start;margin-top:4px">{ico("target","sm")}Show this circle</button>'
    return (f'<div class="fl-card {cls}" role="table" aria-label="Route comparison" style="{style}">'
            f'<div class="h"></div><div class="h"><span class="key globe"></span>Globe model<small>predicts</small></div><div class="h"><span class="key flat"></span>Flat model<small>predicts</small></div>'
            f'<div class="k">Distance</div>{cell(km(n["dg"]) + " km", "Great circle")}{cell(km(n["df"]) + " km", "Straight line on the disc")}'
            f'<div class="k">Time at {km(cruise)} km/h</div>{cell(hm(n["tg"]))}{cell(hm(n["tf"]))}'
            f'<div class="k">Speed needed to match the {nm} time</div>{sg}{sf}'
            f'<div class="k">Matching latitude where flat equals globe</div><div class="c span2">{eqt}{btn}</div>'
            f'</div>')

def airlines_block(route, basis='block', cls='', style=''):
    r = ROUTES[route]
    note = '<div class="fx">Scheduled times include taxi, winds, routing and traffic, which neither model includes. The speeds are distance divided by time, not measured speeds.</div>'
    if not (r['block'] or r['airb']):
        body = ('<div class="none"><b>No schedule in the list yet</b><small>This pair is not one of the curated routes, so there is no cited airline time to compare with. Distances and times at the cruise speed still work.</small></div>')
        return f'<div class="fl-air {cls}" style="{style}"><div class="hd">What airlines schedule</div>{body}{note}</div>'
    def row(label, val, src, on):
        b = f'<b>{val}</b>' if val else '<b class="dim">Not in the list yet</b>'
        sm = (f'<small>{src[2]} · {link(src[0], src[1])} · checked {CHECKED}</small>' if (val and src) else '<small>No cited figure for this route</small>')
        return f'<div class="r{" on" if on else ""}"><span class="l">{label}</span>{b}{sm}</div>'
    rows = (row('Block time', hm(r['block']) if r['block'] else '', r['bsrc'], basis == 'block') + row('Airborne time', hm(r['airb']) if r['airb'] else '', r['asrc'], basis == 'air'))
    return (f'<div class="fl-air {cls}" style="{style}"><div class="hd">What airlines schedule</div>'
            f'<div class="fl">{r["fno"]} · {r["air"]} · {route_name(route)}</div>{rows}{note}</div>')

def clock_bar(route, lat0, t_h, cruise=CRUISE, basis='block', playing=False, speed='1', mini=False, drag=False, third=False, style='', cls='', tw=None):
    n = numbers(route, lat0, cruise, basis)
    rec = n['rec']
    third_t = gc_on_disc_km(n['a'], n['b'], n['k']) / cruise if third else None
    tmax = max(n['tg'], n['tf'], rec or 0, third_t or 0) * 1.02
    def x(t): return t / tmax * 100
    done = x(min(t_h, tmax))
    labs = [(n['tg'], 'globe', f'Globe {hm(n["tg"])}'), (n['tf'], 'flat', f'Flat {hm(n["tf"])}')]
    if rec: labs.append((rec, 'cam', f'{basis_name(basis).capitalize()} {hm(rec)}'))
    if third_t: labs.append((third_t, 'third', f'Third plane {hm(third_t)}'))
    TW = tw or (330.0 if mini else 460.0)
    last = {'up': -1e9, 'dn': -1e9}
    ticks = ''
    groups = []
    for it in sorted(labs):
        if groups and (it[0] - groups[-1][-1][0]) / tmax * TW < 14: groups[-1].append(it)
        else: groups.append([it])
    for g in groups:
        text = ' · '.join(t for _, _, t in g)
        t_ = g[-1][0]
        px_ = t_ / tmax * TW; w_ = len(text) * 6.9 + 4
        row = 'up' if last['up'] <= px_ - w_ - 10 else ('dn' if last['dn'] <= px_ - w_ - 10 else ('up' if last['up'] < last['dn'] else 'dn'))
        last[row] = px_
        for j, (tt, kind, _) in enumerate(g):
            lab_ = f'<b class="{row} r">{text}</b>' if (j == len(g) - 1 and not mini) else ''
            ticks += f'<i class="tk {kind}" style="left:{x(tt):.2f}%">{lab_}</i>'
    ic = ico('pause') if playing else ico('play')
    tip = f'<span class="htip" style="left:{done:.2f}%">{hm(t_h)}</span>' if drag else ''
    spd = ''
    if not mini:
        spd = (f'<div class="spd"><span class="eyebrow">Speed</span>{seg([("1", "1×", None, ""), ("2", "2×", None, ""), ("4", "4×", None, ""), ("8", "8×", None, "")], speed, "Playback speed")}</div>'
               f'<button class="bead" aria-label="Restart">{ico("rotate-ccw")}</button>')
    st = ('position:relative;left:0;bottom:0;' if style == 'static' else style)
    return (f'<div class="fl-clock hud-card {"mini" if mini else ""} {cls}" style="{st}"><button class="bead" aria-label="{"Pause" if playing else "Play"}">{ic}</button>'
            f'<div class="clk"><span class="eyebrow">Flight clock</span><span class="num">{hm(t_h)}</span></div>'
            f'<div class="trk" role="slider" aria-label="Flight time" aria-valuemin="0" aria-valuemax="{tmax:.2f}" aria-valuenow="{t_h:.2f}"><span class="line"></span><span class="done" style="width:{done:.2f}%"></span>{ticks}'
            f'<span class="head{" drag" if drag else ""}" style="left:{done:.2f}%"></span>{tip}</div>{spd}</div>')

# ------------------------------------------------------------------ the panel
def route_rows(selected=None):
    def row(key):
        r = ROUTES[key]
        on = key == selected
        return (f'<button class="route-row" aria-pressed="{"true" if on else "false"}"><span class="iata">{r["fr"]}</span>{ico("arrow-right","sm")}<span class="iata">{r["to"]}</span>'
                f'<span class="nm">{ap(r["fr"])["city"]} to {ap(r["to"])["city"]}</span>{ico("check","sm") if on else ""}</button>')
    s = '<div class="grp">Southern routes</div>' + ''.join(row(k) for k, v in ROUTES.items() if v['grp'] == 'S')
    s += '<div class="grp">Northern routes</div>' + ''.join(row(k) for k, v in ROUTES.items() if v['grp'] == 'N')
    return s

def any_two(from_val='', to_val='', focus=None, results_for=None):
    def fld(label, val, foc):
        st = ' style="border-color:var(--line-3);outline:2px solid var(--focus);outline-offset:2px"' if foc else ''
        txt = f'<span style="flex:1;font-size:15px">{val}</span>' if val else '<span style="flex:1;font-size:15px;color:var(--ivory-300)">Airport or city</span>'
        return f'<div style="flex:1;min-width:0"><div class="field-label"><span class="eyebrow">{label}</span></div><div class="search"{st}>{ico("plane","sm")}{txt}</div></div>'
    s = f'<div style="display:flex;gap:8px">{fld("From", from_val, focus == "from")}{fld("To", to_val, focus == "to")}</div>'
    if results_for:
        li = ''.join(f'<li class="{"hl" if i == 0 else ""}">{ico("plane","sm")}<span class="t">{a["name"]}<small>{a["code"]} · {a["country"]}</small></span></li>' for i, a in enumerate(results_for))
        s += f'<ul class="results" role="listbox">{li}<li class="src" style="display:block;padding:6px 10px 4px;font-size:12px;color:var(--ivory-300)">Airports from OurAirports</li></ul>'
    s += '<div class="note">Any two airports with scheduled service. Distances and times come from the maths; an airline time appears only for routes in the curated list.</div>'
    return s

def lat_pct(lat): return (90.0 - lat) / 150.0 * 100

def match_control(lat0, n, focus=False, at_limit=False):
    pct = lat_pct(lat0)
    ticks = ''.join(f'<i class="tick{" on" if abs(m - lat0) < .6 else ""}" style="left:{lat_pct(m):.1f}%"></i>' for m in (90, 45, 0, -30, -60))
    lab = ('<div class="fov-labs top" style="height:16px"><span class="fl" style="left:0">North Pole</span>'
           f'<span class="fl{" on" if abs(lat0) < .6 else ""}" style="left:{lat_pct(0):.1f}%;transform:translateX(-50%)">Equator</span><span class="fl{" on" if at_limit else ""}" style="right:0">60° S (limit)</span></div>')
    fst = ' style="outline:2px solid var(--focus);outline-offset:3px;border-radius:12px;padding:8px 10px"' if focus else ''
    sl = (f'<div class="slider fov-slider match" role="slider" aria-label="Matching circle latitude" aria-valuemin="-60" aria-valuemax="90" aria-valuenow="{lat0:.0f}" '
          f'aria-valuetext="{lat_paren(lat0)}" style="--v:{pct:.2f}%"><span class="track"></span><span class="fill"></span>{ticks}<span class="knob"></span></div>')
    read = (f'<div class="match-read" aria-live="off">Matching latitude <b>{lat_paren(lat0)}</b> · scale <b>{n["k"]:.3f}</b> · disc radius <b>{km(n["rim"])} km</b> · ring <b>{km(n["ring"])} km</b></div>')
    why = f'<div class="note{" strong" if at_limit else ""}" style="margin-top:6px">Stops at 60° S: beyond that the disc shrinks towards a point.</div>'
    reset = '' if abs(lat0) < .6 else f'<button class="btn quiet sm" style="align-self:flex-start;height:36px;margin-top:6px">{ico("rotate-ccw","sm")}Back to the equator</button>'
    return (f'<div{fst}><div class="field-label"><span class="eyebrow" style="display:flex;align-items:center;gap:8px"><span class="key" style="width:10px;height:10px;border-radius:50%;background:{MATCH};display:inline-block"></span>Matching circle</span><span class="num">{lat_txt(lat0)}</span></div>'
            f'{lab}{sl}{read}{why}{reset}</div>')

def cruise_control(v=CRUISE, focus=False):
    pct = (v - 600) / 400 * 100
    fst = ' style="outline:2px solid var(--focus);outline-offset:3px;border-radius:12px;padding:8px 10px"' if focus else ''
    return (f'<div{fst}><div class="field-label"><span class="eyebrow">Cruise speed</span><span class="num">{km(v)} km/h</span></div>'
            f'{slider(round(pct), ticks=(75,))}<div class="note" style="margin-top:6px">Typical airliner cruise is about 900 km/h. Both planes fly at this speed; only the distance differs.</div></div>')

def basis_control(basis='block'):
    s = seg([('block', 'Block', None, ''), ('air', 'Airborne', None, '')], basis, 'Airline time to compare')
    note = 'Block is gate to gate and includes taxi. Airborne is wheels up to wheels down. The card compares the distances with whichever you pick.'
    return f'<div>{field_label("Airline time to compare")}{s}<div class="note" style="margin-top:6px">{note}</div></div>'

def all_routes(lat0, open_=False):
    rows = ''
    for k, v in ROUTES.items():
        if v['grp'] == 'X': continue
        a, b = pos(v['fr']), pos(v['to'])
        dg, df = gc_km(a, b), flat_km(a, b, k_of(lat0))
        rows += f'<tr><td>{v["fr"]} to {v["to"]}</td><td>{km(dg)}</td><td>{km(df)}</td><td>{df/dg:.2f}×</td></tr>'
    tbl = f'<table class="mini-t"><tr><th>Route</th><th>Globe km</th><th>Flat km</th><th>Flat ÷ globe</th></tr>{rows}</table><div class="note">At the matching circle set above ({lat_txt(lat0)}).</div>'
    return accordion('All routes at this scale', tbl, open_=open_)

def route_card(route, open_=False, any_=None):
    r = ROUTES[route]
    fno = r['fno']
    sub = f'{fno} · {r["air"]}' if fno else 'Not in the curated list'
    sel = (f'<div class="card pad route-sel"><div class="pair"><span class="iata">{r["fr"]}</span>{ico("plane","sm")}<span class="iata">{r["to"]}</span>'
           f'<button class="bead sm" aria-label="Swap direction">{ico("arrow-left-right","sm")}</button></div>'
           f'<div class="nm">{route_name(route)}</div><div class="sub">{sub}</div></div>')
    body = route_rows(route) + '<div class="grp">Any two airports</div>' + (any_ or f'<button class="route-row"><span class="iata" style="width:auto">{ico("plane","sm")}</span><span class="nm">Pick two airports</span>{ico("chevron-right","sm")}</button>')
    acc = accordion('Change route', f'<div class="route-list">{body}</div>', open_=open_)
    return f'<div>{field_label("Route")}{sel}{acc}</div>'

def flights_panel(route='SYD-SCL', lat0=0.0, cruise=CRUISE, basis='block', open_route=False, any_=None, focus=None, at_limit=False, labels=None, mapstyle='line',
                  open_all=False, style='', body_only=False, card_html='', third=False):
    n = numbers(route, lat0, cruise, basis)
    labs = labels or [('Airports', True), ('Distances', True), ('Grid', True), ('Third plane', third)]
    secs = [route_card(route, open_route, any_), match_control(lat0, n, focus == 'match', at_limit)]
    if card_html: secs.append(card_html)
    secs += [cruise_control(cruise, focus == 'cruise'), basis_control(basis),
             labels_chips(labs, 'Remembered on this device. "Third plane" flies the globe\'s great-circle route on the disc, tinted for the Globe model.'),
             map_row(mapstyle), all_routes(lat0, open_all), reset_button()]
    body = ''.join(secs)
    if body_only: return body
    return f'<aside class="panel" aria-label="Controls" style="{style}">{head("Flight paths")}<div class="panel-body">{body}</div><div class="panel-foot">{sound_card()}</div></aside>'

def hud_chips(w=HW, left=24):
    return (f'<div class="chip-glass" style="top:24px;left:{left}px"><span class="key globe"></span>Globe model<small>what it predicts</small></div>'
            f'<div class="chip-glass" style="top:24px;left:{w+left}px"><span class="key flat"></span>Flat model<small>what it predicts</small></div>')

def legend(third=False, cls='', style=''):
    def it(sw, text): return f'<span class="lg">{sw}{text}</span>'
    return (f'<div class="fl-legend hud-card {cls}" style="{style}">'
            + it('<i class="sw solid"></i>', 'Great-circle route')
            + it('<i class="sw dash"></i>', 'Straight line on the disc')
            + it(f'<i class="sw ring" style="border-color:{MATCH}"></i>', 'Matching circle')
            + (it('<i class="sw hollow"></i>', 'Great circle flown on the disc') if third else '') + '</div>')

def crop_half(svg_str, left, top, w, y0=76, h=410):
    hh = w * h / HW
    inner = crop(svg_str, y0, h).replace('<svg ', '<svg style="position:absolute;inset:0;width:100%;height:100%" ', 1)
    return f'<div style="position:absolute;left:{left}px;top:{top}px;width:{w}px;height:{hh:.0f}px;overflow:hidden">{inner}</div>', hh

def flights_stage(route='SYD-SCL', lat0=0.0, t_h=7.0, cruise=CRUISE, basis='block', playing=False, sat=False, third=False, speed='1', drag=False, **pk):
    from build import stage
    n = numbers(route, lat0, cruise, basis)
    sg = min(1.0, t_h / n['tg']); sf = min(1.0, t_h / n['tf'])
    third_len = gc_on_disc_km(n['a'], n['b'], n['k']) if third else 1
    s3 = min(1.0, t_h * cruise / third_len) if third else 0
    tag_ = f'{route[:3]}{int(lat0)}{int(t_h*10)}{"s" if sat else "l"}{"t" if third else ""}'
    gs = globe_half(route, lat0, sg, uid=f'fg{tag_}', sat=sat)
    ds = disc_half(route, lat0, sf, uid=f'fd{tag_}', sat=sat, third=third, s_third=s3)
    halves = (f'<div class="half" style="left:0;width:{HW}px">{gs}</div><div class="half" style="left:{HW}px;width:{HW}px">{ds}</div><div class="divider-v" style="left:{HW}px"></div>')
    card = cmp_card(route, lat0, cruise, basis, style='left:96px;width:640px;bottom:116px')
    air = airlines_block(route, basis, style='left:752px;width:308px;bottom:116px')
    inner = (halves + hud_chips() + legend(third) + card + air + clock_bar(route, lat0, t_h, cruise, basis, playing, speed, third=third, drag=drag)
             + flights_panel(route, lat0, cruise, basis, mapstyle='sat' if sat else 'line', third=third, **pk))
    return stage('', inner, label=f'Flight paths, {route_name(route)}')

# ------------------------------------------------------------------ tablet (768) and phone (375)
def tablet_stage(route='SYD-SCL', lat0=0.0, t_h=7.0, cruise=CRUISE, basis='block', panel_open=False):
    from build import stage
    n = numbers(route, lat0, cruise, basis)
    sg = min(1.0, t_h / n['tg']); sf = min(1.0, t_h / n['tf'])
    gs = globe_half(route, lat0, sg, uid=f'tg{route[:3]}{int(panel_open)}'); ds = disc_half(route, lat0, sf, uid=f'td{route[:3]}{int(panel_open)}')
    g_html, hh = crop_half(gs, 0, 64, 384); d_html, _ = crop_half(ds, 384, 64, 384)
    chips = ('<div class="chip-glass" style="top:12px;left:12px"><span class="key globe"></span>Globe model<small>predicts</small></div>'
             '<div class="chip-glass" style="top:12px;left:396px"><span class="key flat"></span>Flat model<small>predicts</small></div>')
    y = 64 + hh + 8
    leg = legend(False, 'wrap', f'position:absolute;left:12px;right:12px;top:{y:.0f}px;height:auto;padding:8px 14px;flex-wrap:wrap;gap:8px 18px')
    y2 = y + 54
    card = cmp_card(route, lat0, cruise, basis, 'tab', f'left:12px;width:744px;top:{y2:.0f}px;bottom:auto')
    y3 = y2 + 312
    air = airlines_block(route, basis, 'tab', f'left:12px;width:744px;top:{y3:.0f}px;bottom:auto')
    clk = clock_bar(route, lat0, t_h, cruise, basis, False, '1', style='left:84px;bottom:24px;width:672px', cls='stack', tw=630)
    if panel_open:
        pan = flights_panel(route, lat0, cruise, basis, style='width:300px')
        scrim = '<div style="position:absolute;z-index:4;inset:0;background:rgba(7,9,13,.45)"></div>'
        pbtn = ''
    else:
        pan, scrim = '', ''
        pbtn = f'<button class="bead" style="position:absolute;z-index:5;right:12px;top:8px" aria-label="Open controls">{ico("panel-right-open")}</button>'
    out = stage('', g_html + d_html + chips + leg + card + air + clk + scrim + pan + pbtn, 'tablet', f'Flight paths on a tablet, {route_name(route)}')
    return out.replace('class="stage tablet"', 'class="stage tablet" style="width:768px;height:1190px"')

def phone_stage(route='SYD-SCL', lat0=0.0, t_h=7.0, cruise=CRUISE, basis='block', kind='peek'):
    from build import stage
    n = numbers(route, lat0, cruise, basis)
    sg = min(1.0, t_h / n['tg']); sf = min(1.0, t_h / n['tf'])
    gs = globe_half(route, lat0, sg, uid=f'pg{route[:3]}{kind}'); ds = disc_half(route, lat0, sf, uid=f'pd{route[:3]}{kind}')
    g_html, hh = crop_half(gs, 0, 56, 375)
    d_html, _ = crop_half(ds, 0, 56 + hh + 4, 375)
    chips = (f'<div class="chip-glass" style="top:12px;left:12px;height:36px;padding:0 12px 0 10px;font-size:13px"><span class="key globe"></span>Globe model</div>'
             f'<div class="chip-glass" style="top:{56+hh+8:.0f}px;left:12px;height:36px;padding:0 12px 0 10px;font-size:13px;z-index:4"><span class="key flat"></span>Flat model</div>'
             f'<button class="bead" style="position:absolute;z-index:4;right:12px;top:8px" aria-label="Back to demos">{ico("arrow-left")}</button>')
    handle = '<div style="height:20px;display:flex;justify-content:center;padding-top:8px;flex:none"><span style="width:36px;height:4px;border-radius:2px;background:var(--line-3)"></span></div>'
    if kind == 'peek':
        mini = clock_bar(route, lat0, t_h, cruise, basis, False, mini=True, style='position:static;width:auto;height:64px;border:0;box-shadow:none;background:none;backdrop-filter:none;padding:0;')
        sheet = (f'<div class="panel" style="left:8px;right:8px;top:auto;bottom:8px;width:auto;height:148px;border-radius:24px 24px 20px 20px">{handle}'
                 f'<div style="padding:4px 16px 12px;display:flex;flex-direction:column;gap:6px"><div style="display:flex;align-items:center;justify-content:space-between"><b style="font:600 16px var(--font-ui)">{route_name(route)}</b>'
                 f'<span class="caption" style="font-size:13px">Matching circle {lat_txt(lat0)}</span></div>{mini}</div></div>')
    else:
        card_html = cmp_card(route, lat0, cruise, basis, 'ph') + airlines_block(route, basis, 'ph')
        if kind == 'card':
            body = card_html + match_control(lat0, n)
        else:
            body = route_card(route) + match_control(lat0, n) + card_html + cruise_control(cruise) + basis_control(basis)
        sheet = (f'<div class="panel" style="left:0;right:0;top:120px;bottom:0;width:auto;border-radius:28px 28px 0 0">{handle}'
                 f'<div class="panel-head" style="padding-top:4px"><h1>Flight paths</h1><button class="bead" aria-label="Collapse">{ico("chevron-down")}</button></div><div class="panel-body">{body}</div></div>')
    out = stage('', g_html + d_html + chips + sheet, 'phone', f'Flight paths on a phone, {kind}')
    return out.replace('class="stage phone"', 'class="stage phone" style="width:375px;height:812px"')

def menu_scene():
    W, H = 1440, 900
    R = 330; cx, cy = 900, 520
    view = geo.Ortho(-150, -30, R, cx, cy)
    d, body = globe_group(view, 'mnf')
    out = [space_bg(43, avoid=(cx, cy, R + 10)), body]
    ring = [view.proj(vec(0.0, lo)) for lo in np.linspace(-180, 180, 241)]
    for vis, xs in split_visible(ring):
        if len(xs) > 1 and vis: out.append(ring_stroke(path_d(xs)))
    for key in ('SYD-SCL', 'PER-JNB'):
        a, b = ends(key)
        pts = [view.proj(vec(*gc_point(a, b, s))) for s in np.linspace(0, 1, 121)]
        for vis, xs in split_visible(pts):
            if len(xs) > 1 and vis: out.append(line2(path_d(xs), STEEL, 3.2))
    out.append(grain_rect(W, H, .04))
    return svg(W, H, ''.join(out), d, 'scene', 'A globe with two flight routes and the matching circle')
