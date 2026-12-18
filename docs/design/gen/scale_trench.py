"""Demo 7, step 10: the Mariana Trench as a cut (cross-section), drawn from the cited GEBCO profile in trench_profile.py.

Depth is to scale (the same pixels per metre as every other frame). The ground distance is compressed by N (default 8) so the whole trench
fits the stage, and the frame says so in words, on the scale bar and in a second strip underneath that draws the same cut with no compression.
Everything in the cut, including the globe's curve, uses the same compressed ground distance, so the picture is one consistent cut.
"""
import math
import trench_profile as tp

N = 8                       # horizontal compression in the main cut
IVORY = '#F3EEE2'
IVORY3 = '#C4BFB2'
GLOBE = '#8DB6DD'
FLAT = '#E39A68'


def _pts(c, hs, xs, surf):
    """(x, seafloor y) along xs; the profile is clamped to its ends outside the sampled span"""
    lo, hi = tp.SPAN_KM
    out = []
    for x in xs:
        km = max(lo, min(hi, x / hs / 1000.0))
        out.append((x, surf(x) + tp.depth_at(km) * c['s']))
    return out


def under(c):
    """water and rock, drawn before the two surface lines"""
    s, by, cx, W, H = c['s'], c['by'], c['cx'], c['W'], c['H']
    hs = s / N
    d = tp.CITED_DEPTH_M * s
    xs = [x for x in range(-int(cx) - 8, int(W - cx) + 16, 3)]
    surf = (lambda x: c['curve_y'](x)) if c['gl'] else (lambda x: by)
    top = [(x, surf(x)) for x in xs]
    floor = _pts(c, hs, xs, surf)
    water = ' '.join(f'{cx + x:.1f},{y:.1f}' for x, y in top) + ' ' + ' '.join(f'{cx + x:.1f},{y:.1f}' for x, y in reversed(floor))
    rock = ' '.join(f'{cx + x:.1f},{y:.1f}' for x, y in floor) + f' {cx + xs[-1]:.1f},{H + 10} {cx + xs[0]:.1f},{H + 10}'
    line = ' '.join(f'{cx + x:.1f},{y:.1f}' for x, y in floor)
    o = (f'<defs><linearGradient id="wt-{c["lay"]}" gradientUnits="userSpaceOnUse" x1="0" y1="{by:.1f}" x2="0" y2="{by + d + 20:.1f}">'
         '<stop offset="0" stop-color="#2b5f8a"/><stop offset=".35" stop-color="#173654"/><stop offset=".7" stop-color="#0b1a2c"/><stop offset="1" stop-color="#050a13"/></linearGradient></defs>')
    o += f'<polygon points="{water}" fill="url(#wt-{c["lay"]})"/>'
    o += f'<polygon points="{rock}" fill="#141925"/>'
    o += f'<polyline points="{line}" fill="none" stroke="{IVORY3}" stroke-width="1.8" stroke-linejoin="round" stroke-opacity=".9"/>'
    return o


def over(c):
    """gauge lines, the Deep, the labels, the true-shape strip and the sources"""
    s, by, cx, W, H, dw = c['s'], c['by'], c['cx'], c['W'], c['H'], c['dw']
    fs, th, txt, tag, fmt_len = c['fs'], c['th'], c['txt'], c['tag'], c['fmt_len']
    lay, ybot = c['lay'], c['ybot']
    gl, fl = c['gl'], c['fl']
    hs = s / N
    d = tp.CITED_DEPTH_M * s
    o = []
    # depth gauge: a faint line every 2 km, the figure at the right
    for km in (2, 4, 6, 8, 10):
        y = by + km * 1000 * s
        o.append(f'<line x1="0" x2="{dw}" y1="{y:.1f}" y2="{y:.1f}" stroke="{IVORY}" stroke-opacity=".14"/>')
        o.append(txt(dw - 24, y - 5, f'{km} km', fs - 1, 500, IVORY3, 'end'))
    # Everest's height, measured down from the line
    ev = 8848.86 * s
    o.append(f'<line x1="0" x2="{dw}" y1="{by + ev:.1f}" y2="{by + ev:.1f}" stroke="{IVORY}" stroke-opacity=".6" stroke-dasharray="3 6"/>')
    o.append(txt(24, by + ev - 7, 'Everest’s height, 8,849 m, measured down from sea level', fs - 1, 400, IVORY3))
    # Challenger Deep: a rule from the surface to the cited depth, with its figure
    o.append(f'<path d="M{cx:.1f},{by:.1f}V{by + d:.1f}M{cx - 7:.1f},{by:.1f}h14M{cx - 7:.1f},{by + d:.1f}h14" stroke="{IVORY}" stroke-width="1.4" fill="none"/>')
    o.append(f'<circle cx="{cx:.1f}" cy="{by + d:.1f}" r="3.5" fill="{IVORY}"/>')
    o.append(txt(cx + 12, by + 0.5 * d + 5, fmt_len(tp.CITED_DEPTH_M), fs + 3, 600))
    o.append(txt(cx, by + d + 26, 'Challenger Deep', fs + 3, 600, IVORY, 'middle'))
    o.append(txt(cx, by + d + 26 + fs + 6, f'{fmt_len(tp.CITED_DEPTH_M)} below sea level, ±{tp.CITED_PM_M:.0f} m', fs, 400, IVORY3, 'middle'))
    # ends
    lo, hi = tp.SPAN_KM
    for sign, name, anchor in ((-1, 'south', 'start'), (1, 'north', 'end')):
        x = sign * (cx - 24 if sign < 0 else dw - cx - 84)
        km = max(lo, min(hi, x / hs / 1000.0))
        surf_y = c['curve_y'](x) if gl else by
        o.append(txt(cx + x, surf_y + tp.depth_at(km) * s - 12, name, fs - 1, 500, IVORY3, anchor))
    # what is compressed, said plainly
    t, w = tag(24, c['curve_y'](-cx + 24) + 12 + th + 8 if gl else by + 12, f'Depth to scale · horizontal compressed ×{N}' if lay != 'phone' else f'Horizontal compressed ×{N}', IVORY, 'start')
    o.append(t)
    # the same cut, true shape
    sw = dw - 48.0
    win_km = dw / hs / 1000.0
    k2 = sw / win_km                                   # px per km, both ways
    x0 = 24.0
    sy = by + d + (80 if lay == 'desktop' else 76)     # the sea-level line of the strip
    sag = lambda xkm: c['drop_m'](xkm * 1000.0) * k2 / 1000.0
    cxs = x0 + sw / 2.0
    top_pad = 8
    box_y0 = sy - top_pad
    box_h = top_pad + tp.CITED_DEPTH_M / 1000.0 * k2 + 6
    xs2 = [i * 2.0 for i in range(int(sw / 2) + 1)]
    surf2 = lambda px: sy + (sag((px - sw / 2) / k2) if gl else 0.0)
    flo = []
    for px in xs2:
        km = max(lo, min(hi, (px - sw / 2) / k2))
        flo.append((x0 + px, surf2(px) + tp.depth_at(km) * k2 / 1000.0))
    top2 = [(x0 + px, surf2(px)) for px in xs2]
    wpoly = ' '.join(f'{x:.1f},{y:.1f}' for x, y in top2) + ' ' + ' '.join(f'{x:.1f},{y:.1f}' for x, y in reversed(flo))
    rpoly = ' '.join(f'{x:.1f},{y:.1f}' for x, y in flo) + f' {x0 + sw:.1f},{box_y0 + box_h:.1f} {x0:.1f},{box_y0 + box_h:.1f}'
    o.append(f'<clipPath id="trclip-{lay}"><rect x="{x0:.1f}" y="{box_y0:.1f}" width="{sw:.1f}" height="{box_h:.1f}" rx="10"/></clipPath>')
    o.append(f'<rect x="{x0:.1f}" y="{box_y0:.1f}" width="{sw:.1f}" height="{box_h:.1f}" rx="10" fill="#0a0e16"/>')
    o.append(f'<g clip-path="url(#trclip-{lay})"><polygon points="{wpoly}" fill="#173654"/><polygon points="{rpoly}" fill="#141925"/>'
             f'<polyline points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in flo)}" fill="none" stroke="{IVORY3}" stroke-width="1.3"/>')
    if gl:
        o.append(f'<polyline points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in top2)}" fill="none" stroke="{GLOBE}" stroke-width="1.6"/>')
    if fl:
        o.append(f'<line x1="{x0:.1f}" x2="{x0 + sw:.1f}" y1="{sy:.1f}" y2="{sy:.1f}" stroke="{FLAT}" stroke-width="1.4" stroke-dasharray="{"6 5" if gl else "none"}"/>')
    o.append('</g>')
    o.append(f'<rect x="{x0:.1f}" y="{box_y0:.1f}" width="{sw:.1f}" height="{box_h:.1f}" rx="10" fill="none" stroke="rgba(243,238,226,.22)"/>')
    sl_s, sl_n = tp.wall_slopes()
    o.append(txt(x0, box_y0 - 8, 'The same cut at true shape, nothing compressed' if lay == 'desktop' else 'Same cut, true shape', fs - 1, 500, IVORY3))
    o.append(txt(x0 + sw, box_y0 - 8, f'{fmt_len(win_km * 1000)} wide · walls slope about {sl_s:.0f}° (south) and {sl_n:.0f}° (north)' if lay == 'desktop' else f'walls about {sl_s:.0f}° and {sl_n:.0f}°', fs - 1, 400, IVORY3, 'end'))
    # the sources
    o.append(txt(24, ybot + (46 if lay == 'desktop' else 40), 'Cut along 142.592° E, looking west: GEBCO_2020 Grid, 15 arc-second. Depth of the Deep: NOAA, 2020.' if lay == 'desktop' else 'GEBCO_2020 Grid; NOAA, 2020', fs - 1, 400, IVORY3))
    return ''.join(o), dict(hs=hs, win_km=win_km, strip=(x0, box_y0, sw, box_h), k2=k2, slopes=(sl_s, sl_n))
