"""Demo 7, A sense of scale: mock-up generator (design for Vikram's rendering note, Karan's step data, Rohan's build).
A tour of side-view frames. Each frame centres one object at true scale on a no-topography Earth and draws the flat model's level line and the globe's curve together.
The camera zooms out step by step so the object always fills about the same screen height; the curve's drop is the only thing that changes.

The maths is the same as the Over the horizon golden table (spherical, R = 6371.0088 km, geometric, k = 0 by default):
  horizon distance from height h   d = sqrt(h (2R + h))          (k: R' = R / (1 - k))
  dip below level                  acos(R / (R + h))
  drop of the surface at distance x along the ground   R - sqrt(R^2 - x^2)
Every size below is a LAYOUT figure; Karan's cited dataset replaces them (see the notes on the page)."""
import math
import scale_sil as ss

R_KM = 6371.0088
R_M = R_KM * 1000.0
MOON_R_KM = 1737.4
MOON_DIST_KM = 384400.0
GLOBE = '#8DB6DD'
FLAT = '#E39A68'
IVORY = '#F3EEE2'
IVORY3 = '#C4BFB2'
INK = '#07090D'

# kind: up (stands on the surface), alt (a marker at an altitude, drawn with a vertical dimension), down (below the line), span (a length lying on the curve), earth, dist
# v is metres (up, alt, down), or the width in metres (span).  marker = (silhouette key, drawn width in px, real length in m, name)
STEPS = [
    dict(key='person', name='A person', sub='Standing, 1.75 m', kind='up', v=1.75, sil='person', hw=.35, w=.7, short='Person'),
    dict(key='car', name='A car', sub='A family saloon, 1.435 m high', kind='up', v=1.435, sil='car', hw=2.3, w=4.5, short='Car'),
    dict(key='bus', name='A double-decker bus', sub='Unladen, 4.42 m high', kind='up', v=4.42, sil='bus', hw=5.6, w=11.2, short='Bus'),
    dict(key='statue', name='The Statue of Liberty', sub='Ground to torch tip, 92.99 m', kind='up', v=92.99, sil='statue', hw=19, w=38, short='Statue'),
    dict(key='tree', name='The tallest known tree', sub='A coast redwood, 115.52 m', kind='up', v=115.52, sil='tree', hw=16, w=32, short='Redwood'),
    dict(key='eiffel', name='The Eiffel Tower', sub='With its antennas, 330 m', kind='up', v=330.0, sil='lattice', hw=62, w=125, short='Eiffel'),
    dict(key='burj', name='Burj Khalifa', sub='To the tip of the needle, 828 m', kind='up', v=828.0, sil='tower', hw=38, w=76, short='Burj'),
    dict(key='everest', name='Mount Everest', sub='Summit above sea level, 8,849 m', kind='up', v=8848.86, sil='mountain', hw=12800, w=25600, short='Everest', dimlabel='8,849 m'),
    dict(key='airliner', name='An airliner at cruise', sub='About 35,000 ft', kind='alt', v=10668.0, marker=('airliner', 92, 66.0, 'airliner'), short='Airliner'),
    dict(key='trench', name='The Mariana Trench', sub='Challenger Deep, about 10.9 km below the line', kind='down', v=10935.0, short='Trench'),
    dict(key='concorde', name='Concorde at cruise', sub='About 60,000 ft', kind='alt', v=18288.0, marker=('concorde', 92, 61.7, 'Concorde'), short='Concorde'),
    dict(key='jump', name='The highest freefall jump', sub='Alan Eustace, 2014, 41.4 km', kind='alt', v=41422.0, marker=('balloon', 44, 130.0, 'balloon'), short='41 km jump'),
    dict(key='karman', name='The Kármán line', sub='100 km, a convention', kind='alt', v=100000.0, marker=None, short='Kármán'),
    dict(key='iss', name='The International Space Station', sub='250 miles, 402 km up', kind='alt', v=402336.0, marker=('station', 112, 109.0, 'station'), short='ISS'),
    dict(key='usa', name='The width of the contiguous United States', sub='Coast to coast, 4,654 km', kind='span', v=4654.2e3, short='United States'),
    dict(key='earthmoon', name='The whole Earth, and the Moon at true size', sub='Earth 12,742 km across, Moon 3,475 km', kind='earth', v=2 * R_M, short='Earth and Moon'),
    dict(key='moondist', name='The Moon at its true distance', sub='384,400 km, centre to centre (optional last frame)', kind='dist', v=MOON_DIST_KM * 1000, short='Moon distance'),
]
N = len(STEPS)


# ---------------------------------------------------------------- maths
def horizon_km(h_m, k=0.0):
    h = h_m / 1000.0
    Re = R_KM / (1 - k)
    return math.sqrt(h * (2 * Re + h))


def dip_deg(h_m, k=0.0):
    h = h_m / 1000.0
    Re = R_KM / (1 - k)
    return math.degrees(math.acos(Re / (Re + h)))


def drop_m(x_m):
    """how far the globe's surface has fallen below the level line, at a distance x along the ground (metres)"""
    x = min(abs(x_m), R_M)
    return x * x / (R_M + math.sqrt(R_M * R_M - x * x))


# ---------------------------------------------------------------- formatting
def comma(x, nd=0):
    return f'{x:,.{nd}f}'


def fmt_len(m):
    a = abs(m)
    if a < 1e-12: return '0 m'
    if a < 1e-6: return f'{m * 1e9:.0f} nm'
    if a < 1e-3: return f'{m * 1e6:.3g} µm'
    if a < 1:
        return f'{m * 1000:.2g} mm' if a < .01 else f'{m * 100:.3g} cm' if a < .1 else f'{m:.2f} m'
    if a < 10: return f'{m:.2f} m'
    if a < 1000: return (f'{m:.1f}'.rstrip('0').rstrip('.') if a < 1000 else f'{m:.0f}') + ' m'
    km = m / 1000
    if km < 10: return f'{km:.2f} km'
    if km < 100: return f'{km:.1f} km'
    return f'{comma(km)} km'


def fmt_ang(deg):
    if deg >= 0.1: return f'{deg:.1f}°'
    arcmin = deg * 60
    if arcmin >= 0.1: return f'{arcmin:.2f}′'
    return f'{arcmin * 60:.1f}″'


def fmt_px(px):
    if px < 0.01: return 'far less than a pixel'
    if px < 1: return f'{px:.2f} px, under a pixel'
    return f'{px:.0f} px' if px >= 10 else f'{px:.1f} px'


def nice(m):
    e = 10 ** math.floor(math.log10(m))
    for f in (1, 2, 5, 10):
        if f * e >= m: return f * e
    return 10 * e


# ---------------------------------------------------------------- layouts: stage size, the drawing area, and the 'target' height an object fills
LAYOUTS = {
    'desktop': dict(W=1440, H=900, cx=532, dw=1064, target=400, base=700, top=112, bot=744, fs=14, tag=26, chip=True),
    'tablet': dict(W=820, H=1100, cx=410, dw=820, target=360, base=560, top=96, bot=610, fs=14, tag=26, chip=True),
    'phone': dict(W=390, H=844, cx=195, ox=120, dw=390, target=210, base=400, top=76, bot=470, fs=12, tag=22, chip=False),
}


def frame(i, model='both', lay='desktop', k=0.0, tour=None):
    """the scene: one SVG sized to the stage. tour = (a, b, t): a frame part-way between steps a and b (log zoom), t in 0..1"""
    L = LAYOUTS[lay]
    W, H, cx, dw, tgt, base, ytop, ybot, fs, th = (L[x] for x in ('W', 'H', 'cx', 'dw', 'target', 'base', 'top', 'bot', 'fs', 'tag'))
    S = STEPS[i]
    kind = S['kind']
    if kind in ('up', 'alt', 'down'): cx = L.get('ox', cx)     # on a phone the object stands left of centre, so the tags have room on the right
    compact = lay == 'phone'
    narrow = lay != 'desktop'
    gl = model in ('both', 'globe')
    fl = model in ('both', 'flat')
    el = []
    # ---- the scale s (px per metre) and the baseline
    if tour:
        a, b, t = tour
        sa, sb = scale_of(STEPS[a], L), scale_of(STEPS[b], L)
        s = math.exp((1 - t) * math.log(sa) + t * math.log(sb))
    else:
        s = scale_of(S, L)
    by = base
    if kind == 'down': by = ytop + 96
    if kind == 'span': by = ytop + 0.30 * (ybot - ytop)
    if kind == 'earth': by = ytop + 0.5 * (ybot - ytop) + (L['target'] * .57 if lay == 'desktop' else 100)
    if kind == 'dist': by = ytop + 0.45 * (ybot - ytop)

    def curve_y(xpx):
        if kind in ('earth', 'dist'): return by
        return by + drop_m(xpx / s) * s

    def txt(x, y, t, size=fs, weight=500, fill=IVORY, anchor='start', extra=''):
        return (f'<text x="{x:.1f}" y="{y:.1f}" text-anchor="{anchor}" style="font:{weight} {size}px var(--font-ui);fill:{fill};paint-order:stroke;stroke:{INK};stroke-width:4px;stroke-linejoin:round" {extra}>{t}</text>')

    def tag(x, y, t, color, anchor='start', dot=True):
        w = len(t) * (fs * .56) + (30 if dot else 18)
        x0 = x if anchor == 'start' else x - w
        o = (f'<g><rect x="{x0:.1f}" y="{y:.1f}" width="{w:.1f}" height="{th}" rx="{th / 2}" fill="rgba(12,15,22,.88)" stroke="{color}" stroke-opacity=".85"/>')
        if dot: o += f'<circle cx="{x0 + 14:.1f}" cy="{y + th / 2:.1f}" r="4.5" fill="{color}"/>'
        o += f'<text x="{x0 + (26 if dot else 9):.1f}" y="{y + th / 2 + fs * .36:.1f}" style="font:500 {fs}px var(--font-ui);fill:{IVORY}">{t}</text></g>'
        return o, w

    defs = ('<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#07090D"/><stop offset="1" stop-color="#0d1220"/></linearGradient>'
            '<linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#18202f"/><stop offset="1" stop-color="#0a0d14"/></linearGradient>'
            '<linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c3550" stop-opacity=".75"/><stop offset="1" stop-color="#0d1a2a" stop-opacity=".9"/></linearGradient></defs>')
    el.append(f'<rect width="{W}" height="{H}" fill="url(#sk)"/>')

    # ---- ground (below whichever surface is on show)
    xs = [x for x in range(-int(cx) - 8, int(W - cx) + 16, 8)]
    if kind not in ('earth', 'dist'):
        gpts = ' '.join(f'{cx + x:.1f},{(curve_y(x) if gl else by):.1f}' for x in xs)
        if kind == 'down':
            el.append(f'<polygon points="{cx + xs[0]:.1f},{by:.1f} {cx + xs[-1]:.1f},{by:.1f} {cx + xs[-1]:.1f},{H} {cx + xs[0]:.1f},{H}" fill="url(#sea)"/>')
        else:
            el.append(f'<polygon points="{gpts} {cx + xs[-1]:.1f},{H} {cx + xs[0]:.1f},{H}" fill="url(#gr)"/>')

    # ---- the earth and the moon bodies
    body_info = None
    if kind == 'earth':
        Rpx = R_M * s
        ecx = cx - (L['target'] * .28 if lay == 'desktop' else 40)
        ecy = by - Rpx
        mr = MOON_R_KM * 1000 * s
        mcx = ecx + Rpx + (70 if lay == 'desktop' else 30) + mr
        el.append(f'<circle cx="{ecx:.1f}" cy="{ecy:.1f}" r="{Rpx:.1f}" fill="url(#gr)"/>')
        if gl: el.append(f'<circle cx="{ecx:.1f}" cy="{ecy:.1f}" r="{Rpx:.1f}" fill="none" stroke="{GLOBE}" stroke-width="2.4"/>')
        el.append(f'<circle cx="{mcx:.1f}" cy="{ecy:.1f}" r="{mr:.1f}" fill="#3a3d45" stroke="{IVORY3}" stroke-opacity=".7" stroke-width="1.4"/>')
        body_info = (ecx, ecy, Rpx, mcx, mr)
    if kind == 'dist':
        Rpx = R_M * s
        ex = cx - (dw * .43)
        mx = ex + MOON_DIST_KM * 1000 * s
        mr = MOON_R_KM * 1000 * s
        ey = by - Rpx
        el.append(f'<circle cx="{ex:.1f}" cy="{ey:.1f}" r="{max(Rpx, 2):.1f}" fill="url(#gr)" stroke="{GLOBE}" stroke-width="1.6"/>')
        el.append(f'<circle cx="{mx:.1f}" cy="{ey:.1f}" r="{max(mr, 1.5):.1f}" fill="#3a3d45" stroke="{IVORY3}" stroke-width="1"/>')
        body_info = (ex, ey, Rpx, mx, mr)

    # ---- the surfaces: the globe's curve (steel, solid) and the flat model's level line (clay, dashed, on top so both show where they coincide)
    if kind == 'earth' or kind == 'dist':
        ex, ey, Rpx, mx, mr = body_info
        if fl: el.append(f'<line x1="0" x2="{W}" y1="{ey + Rpx:.1f}" y2="{ey + Rpx:.1f}" stroke="{FLAT}" stroke-width="2" stroke-dasharray="9 7"/>')
    else:
        if gl:
            el.append(f'<polyline points="{" ".join(f"{cx + x:.1f},{curve_y(x):.1f}" for x in xs)}" fill="none" stroke="{GLOBE}" stroke-width="2.6" stroke-linejoin="round"/>')
        if fl:
            el.append(f'<line x1="0" x2="{W}" y1="{by:.1f}" y2="{by:.1f}" stroke="{FLAT}" stroke-width="2.2" stroke-dasharray="{"9 7" if gl else "none"}"/>')

    # ---- the object
    dim = None  # what to say in the card and where the dimension line goes
    top_y = None
    if kind == 'up':
        hw = S['hw']
        o = ss.sil(S['sil'])
        op = tour[2] if tour else 1.0
        if tour and STEPS[tour[0]]['kind'] == 'up':          # mid-zoom: the object we are leaving fades out as the next one fades in
            el.append(f'<g opacity="{1 - op:.2f}" transform="translate({cx:.1f},{by:.1f}) scale({s:.8g},{-s:.8g})">{ss.sil(STEPS[tour[0]]["sil"])}</g>')
        el.append(f'<g opacity="{op:.2f}" transform="translate({cx:.1f},{by:.1f}) scale({s:.8g},{-s:.8g})">{o}</g>')
        top_y = by - S['v'] * s
        wide = hw * s > (dw / 2 - 120)
        dx = cx if wide else cx + hw * s + 44
        el.append(f'<path d="M{dx:.1f},{by:.1f}V{top_y:.1f}M{dx - 7:.1f},{top_y:.1f}h14M{dx - 7:.1f},{by:.1f}h14" stroke="{IVORY}" stroke-width="1.4" fill="none" {"stroke-dasharray=\"4 4\"" if wide else ""}/>')
        lab = S.get('dimlabel') or fmt_len(S['v'])
        el.append(txt(dx + 12, (by + top_y) / 2 + 5 if not wide else top_y + 52, lab, fs + 3, 600))
    elif kind == 'alt':
        top_y = by - S['v'] * s
        el.append(f'<path d="M{cx:.1f},{by:.1f}V{top_y:.1f}M{cx - 7:.1f},{by:.1f}h14" stroke="{IVORY}" stroke-width="1.4" stroke-dasharray="4 5" fill="none"/>')
        mk = S.get('marker')
        if mk:
            key, wpx, real, nm = mk
            if compact: wpx *= .62
            ms = wpx / real
            # the marker sits so that its middle is at the altitude
            el.append(f'<g transform="translate({cx:.1f},{top_y:.1f}) scale({ms:.6g},{-ms:.6g})">{ss.sil(key)}</g>')
            el.append(f'<circle cx="{cx:.1f}" cy="{top_y:.1f}" r="{wpx * .62:.1f}" fill="none" stroke="{IVORY3}" stroke-opacity=".55" stroke-dasharray="3 5"/>')
            note = f'marker not to scale ({fmt_len(real)} long)' if narrow else f'marker not to scale: the {nm} is {fmt_len(real)} long, {fmt_px(real * s)} here'
            el.append(txt(cx + (60 if compact else -(wpx * .62 + 12)), top_y - wpx * .62 - 10 if compact else top_y - 8, note, fs - 1, 400, IVORY3, 'middle' if compact else 'end'))
        else:
            el.append(f'<line x1="0" x2="{W}" y1="{top_y:.1f}" y2="{top_y:.1f}" stroke="{IVORY}" stroke-opacity=".7" stroke-width="1.4" stroke-dasharray="2 6"/>')
            t, w = tag(24, top_y - th - 8, f'{S["name"]}, {fmt_len(S["v"])}', IVORY)
            el.append(t)
        el.append(txt(cx - 14 if compact else cx + 14, (by + top_y) / 2 + 5, fmt_len(S['v']), fs + 3, 600, IVORY, 'end' if compact else 'start'))
        el.append(f'<path d="M{cx - 7:.1f},{top_y:.1f}h14" stroke="{IVORY}" stroke-width="1.4"/>')
    elif kind == 'down':
        d = S['v'] * s
        pf = 4200.0 * s  # the abyssal plain, schematic
        prof = [(-cx - 10, pf)]
        for xk, dk in [(-11500, 4200), (-7000, 5200), (-3200, 8300), (-1100, 10400), (-250, 10935), (350, 10935), (1300, 10300), (3800, 7600), (7500, 5200), (11500, 4200)]:
            prof.append((xk * s, dk * s))
        prof.append((W - cx + 10, pf))
        pts = ' '.join(f'{cx + x:.1f},{by + y:.1f}' for x, y in prof)
        el.append(f'<polygon points="{pts} {W + 10},{H + 10} -10,{H + 10}" fill="#161b27" stroke="#2a3244" stroke-width="1.2"/>')
        if gl:
            el.append(f'<polyline points="{" ".join(f"{cx + x:.1f},{curve_y(x):.1f}" for x in xs)}" fill="none" stroke="{GLOBE}" stroke-width="2.6"/>')
        if fl:
            el.append(f'<line x1="0" x2="{W}" y1="{by:.1f}" y2="{by:.1f}" stroke="{FLAT}" stroke-width="2.2" stroke-dasharray="{"9 7" if gl else "none"}"/>')
        ev = 8848.86 * s
        el.append(f'<line x1="{cx + 40:.1f}" x2="{min(W, dw - 20):.1f}" y1="{by + ev:.1f}" y2="{by + ev:.1f}" stroke="{IVORY3}" stroke-opacity=".7" stroke-dasharray="3 6"/>')
        el.append(txt(dw - 24, by + ev - 8, 'Everest’s height, 8,849 m, measured down from the line', fs - 1, 400, IVORY3, 'end'))
        el.append(f'<path d="M{cx:.1f},{by:.1f}V{by + d:.1f}M{cx - 7:.1f},{by + d:.1f}h14M{cx - 7:.1f},{by:.1f}h14" stroke="{IVORY}" stroke-width="1.4" fill="none"/>')
        el.append(txt(cx + 14, by + d / 2 + 5, fmt_len(S['v']), fs + 3, 600))
        el.append(txt(cx - 14, by + d + 4, 'schematic profile', fs - 1, 400, IVORY3, 'end'))
        top_y = by
    elif kind == 'span':
        half = S['v'] / 2 * s
        pts = ' '.join(f'{cx + x:.1f},{curve_y(x):.1f}' for x in range(int(-half), int(half) + 1, 6))
        el.append(f'<polyline points="{pts}" fill="none" stroke="{IVORY}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" opacity=".95"/>')
        for sx in (-half, half):
            el.append(f'<path d="M{cx + sx:.1f},{curve_y(sx) - 22:.1f}V{curve_y(sx) + 22:.1f}" stroke="{IVORY}" stroke-width="1.6"/>')
        el.append(txt(cx, by - 56, 'Contiguous United States, coast to coast', fs + 1, 600, IVORY, 'middle'))
        el.append(txt(cx, by - 36, fmt_len(S['v']), fs + 3, 600, IVORY, 'middle'))
    elif kind == 'earth':
        ex, ey, Rpx, mx, mr = body_info
        el.append(txt(ex, ey + 6, 'Earth', fs + 4, 600, IVORY, 'middle'))
        el.append(txt(ex, ey + 6 + fs + 8, f'{comma(2 * R_KM)} km across', fs, 400, IVORY3, 'middle'))
        el.append(txt(mx, ey - mr - 34, 'Moon', fs + 2, 600, IVORY, 'middle'))
        el.append(txt(mx, ey - mr - 34 + fs + 7, f'{comma(2 * MOON_R_KM)} km across', fs - 1, 400, IVORY3, 'middle'))
    elif kind == 'dist':
        ex, ey, Rpx, mx, mr = body_info
        el.append(f'<path d="M{ex + max(Rpx, 2) + 6:.1f},{ey:.1f}H{mx - max(mr, 2) - 6:.1f}M{ex + max(Rpx, 2) + 6:.1f},{ey - 8:.1f}v16M{mx - max(mr, 2) - 6:.1f},{ey - 8:.1f}v16" stroke="{IVORY}" stroke-width="1.4" fill="none"/>')
        el.append(txt((ex + mx) / 2, ey - 14, f'{comma(MOON_DIST_KM)} km, centre to centre', fs + 3, 600, IVORY, 'middle'))
        el.append(txt(ex, ey - 28, 'Earth', fs, 500, IVORY, 'middle'))
        el.append(txt(mx, ey - 28, 'Moon', fs, 500, IVORY, 'middle'))

    # ---- the sightline from the top of the object (up and alt): globe horizon below level, flat model's horizon at level
    sight = None
    if top_y is not None and kind in ('up', 'alt'):
        dipd = dip_deg(S['v'], k)
        edge = dw - 24
        gap = math.tan(math.radians(dipd)) * (edge - cx)
        if gap >= 3:
            if gl:
                yend = top_y + math.tan(math.radians(dipd)) * (W - cx)
                el.append(f'<line x1="{cx:.1f}" y1="{top_y:.1f}" x2="{W}" y2="{yend:.1f}" stroke="{GLOBE}" stroke-width="1.6" stroke-opacity=".95"/>')
            if fl:
                el.append(f'<line x1="{cx:.1f}" y1="{top_y:.1f}" x2="{W}" y2="{top_y:.1f}" stroke="{FLAT}" stroke-width="1.4" stroke-dasharray="2 6" stroke-opacity=".95"/>')
            # the dip, drawn as a small wedge near the top
            if gl and fl:
                r0 = min(110, (edge - cx) * .6)
                el.append(f'<path d="M{cx + r0:.1f},{top_y:.1f}A{r0:.1f},{r0:.1f} 0 0 1 {cx + r0 * math.cos(math.radians(dipd)):.1f},{top_y + r0 * math.sin(math.radians(dipd)):.1f}" fill="none" stroke="{IVORY}" stroke-width="1.2"/>')
            tg = []
            if fl:
                t, w = tag(edge, top_y - th - 8, 'level from top (flat)' if narrow else 'level from the top (flat model)', FLAT, 'end')
                tg.append(t)
            if gl:
                gt = (f'globe: {fmt_len(horizon_km(S["v"], k) * 1000)}, {fmt_ang(dipd)} below' if narrow
                      else f'globe horizon: {fmt_len(horizon_km(S["v"], k) * 1000)} away, {fmt_ang(dipd)} below level')
                t, w = tag(edge, top_y + gap + 10, gt, GLOBE, 'end')
                tg.append(t)
            el += tg
            sight = (dipd, gap)

    # ---- the two surface labels: the level line named above the line, the globe's curve under it
    lvl_y = (body_info[1] + body_info[2]) if kind in ('earth', 'dist') else by
    if fl:
        above = kind != 'dist'
        t, w = tag(24 if sight is not None else dw - 24, (lvl_y - th - 8) if above else (lvl_y + 12), 'level line (flat model)', FLAT, 'start' if sight is not None else 'end')
        el.append(t)
    if gl:
        gy = (lvl_y + 12) if kind in ('earth', 'dist') else curve_y(-cx + 24) + 12
        t, w = tag(24, gy, 'globe surface (R = 6,371 km)', GLOBE)
        el.append(t)

    # ---- a scale bar
    bar_m = None
    for e10 in range(-9, 12):
        for f in (1, 2, 5):
            m = f * 10.0 ** e10
            if 90 <= m * s <= 250 and bar_m is None:
                bar_m = m
    bar_m = bar_m or nice(100 / s)
    blabel = fmt_len(bar_m)
    if '.' in blabel: blabel = blabel.rstrip('0').rstrip('.') if blabel.endswith('0') else blabel
    blabel = blabel.replace('.00 ', ' ').replace('.0 ', ' ')
    bx1, by1 = dw - 24, ybot + 28
    bw = bar_m * s
    el.append(f'<path d="M{bx1 - bw:.1f},{by1:.1f}h{bw:.1f}M{bx1 - bw:.1f},{by1 - 6:.1f}v12M{bx1:.1f},{by1 - 6:.1f}v12" stroke="{IVORY}" stroke-width="1.6" fill="none"/>')
    el.append(txt(bx1, by1 - 12, f'{blabel}', fs, 600, IVORY, 'end'))

    svg = f'<svg class="scene" viewBox="0 0 {W} {H}" role="img" aria-label="{S["name"]}, drawn to scale with the globe surface and the flat level line" preserveAspectRatio="xMidYMid slice">{defs}{"".join(el)}</svg>'
    return svg, dict(s=s, by=by)


def scale_of(S, L):
    """px per metre for a step, so that the object fills about the same height"""
    kind = S['kind']
    tgt = L['target']
    dw = L['dw']
    if kind in ('up', 'alt', 'down'):
        s = tgt / S['v']
        if S.get('w'): s = min(s, 0.86 * dw / S['w'])      # a wide object (a car, a mountain) shrinks to fit the width instead of running off both sides
        return s
    if kind == 'span': return 0.80 * dw / S['v']
    if kind == 'earth': return (tgt * .57 if L is LAYOUTS['desktop'] else 100) / R_M
    if kind == 'dist': return 0.86 * dw / (MOON_DIST_KM * 1000)
    return 1.0


# ---------------------------------------------------------------- the facts for each step (one function, so the card, the sheet and the oracle agree)
def facts(i, k=0.0, lay='desktop'):
    S = STEPS[i]
    L = LAYOUTS[lay]
    kind = S['kind']
    s = scale_of(S, L)
    frame_m = L['dw'] / s
    half_m = frame_m / 2
    dr = drop_m(half_m)
    rows = []
    fact = ''
    if kind in ('up', 'alt'):
        h = S['v']
        hd = horizon_km(h, k) * 1000
        arc = R_M * math.acos(R_M / (R_M + h)) if k == 0 else None      # along the surface; the row is added where it differs from the line of sight by 1% or more
        rows = [('Height' if kind == 'up' else 'Altitude', fmt_len(h)), ('Line of sight to the horizon', fmt_len(hd)), ('Dip of the horizon', fmt_ang(dip_deg(h, k))),
                ('Curve drop, edge of frame', fmt_len(dr))]
        if arc and abs(hd - arc) / hd >= 0.01: rows.insert(2, ('Along the surface', fmt_len(arc)))
        fact = f'At this scale the curve falls {fmt_len(dr)} at each edge of a frame {fmt_len(frame_m)} wide: {fmt_px(dr * s)}.'
        if S['key'] == 'everest': fact = f'From the summit the horizon is about {fmt_len(hd)} away. The frame is {fmt_len(frame_m)} wide.'
        if S['key'] == 'airliner': fact = f'From cruise altitude the horizon is about {fmt_len(hd)} away, {fmt_ang(dip_deg(h, k))} below level.'
        if S['key'] == 'karman': fact = f'From 100 km up the horizon is about {fmt_len(hd)} away and the curve is plainly visible.' if dr * s > 4 else fact
    elif kind == 'down':
        rows = [('Depth', fmt_len(S['v'])), ('Everest’s height', fmt_len(8848.86)), ('Depth minus Everest', fmt_len(S['v'] - 8848.86)), ('Curve drop, edge of frame', fmt_len(dr))]
        fact = f'The trench is {fmt_len(S["v"] - 8848.86)} deeper than Everest is high.'
    elif kind == 'span':
        w = S['v']
        sag = R_M * (1 - math.cos(w / 2 / R_M))
        rows = [('Width', fmt_len(w)), ('Drop at each end', fmt_len(sag)), ('Frame width', fmt_len(frame_m)), ('Arc of the Earth', f'{math.degrees(w / R_M):.1f}°')]
        fact = f'Across this width the surface falls {fmt_len(sag)} at each end, below the level line at the middle.'
    elif kind == 'earth':
        rows = [('Earth, across', fmt_len(2 * R_M)), ('Moon, across', fmt_len(2 * MOON_R_KM * 1000)), ('Moon ÷ Earth', f'{MOON_R_KM / R_KM * 100:.0f}%'), ('Frame width', fmt_len(frame_m))]
        fact = 'The Moon is drawn at its true size beside the Earth. Its distance is not true here: that is the next frame.'
    elif kind == 'dist':
        rows = [('Moon’s distance', fmt_len(MOON_DIST_KM * 1000)), ('In Earth diameters', f'{MOON_DIST_KM / (2 * R_KM):.1f}'), ('Earth on screen', f'{2 * R_M * s:.0f} px'), ('Frame width', fmt_len(frame_m))]
        fact = f'Earth is {2 * R_M * s:.0f} px across here and the Moon {2 * MOON_R_KM * 1000 * s:.0f} px.'
    return dict(rows=rows, fact=fact, frame_m=frame_m, drop_m=dr, drop_px=dr * s, s=s)


if __name__ == '__main__':
    for i, S in enumerate(STEPS):
        f = facts(i)
        print(i + 1, S['name'], f['rows'], '|', f['fact'])
