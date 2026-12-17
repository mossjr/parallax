"""Art for the Parallax mock-ups. Everything here is generated, illustrative geometry (Natural Earth land, public domain).
Star positions use a short list of real bright stars plus seeded random fill: the app draws the real sky from Karan's core."""
import math, random
import os
import numpy as np
import geo
from geo import vec, fmt, D2R

LAND = geo.load_land(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'land110.json'))
IVORY = '#F3EEE2'; STEEL = '#8DB6DD'; CLAY = '#E39A68'; SUN = '#F2C56E'
HB = (152.85, -25.29)     # Hervey Bay (lon, lat)

def starfield(w, h, n, seed, avoid=None, maxr=1.5):
    rnd = random.Random(seed); out = []
    for _ in range(n):
        x, y = rnd.random() * w, rnd.random() * h
        if avoid and (x - avoid[0]) ** 2 + (y - avoid[1]) ** 2 < avoid[2] ** 2: continue
        m = rnd.random() ** 3
        r = 0.4 + m * maxr
        a = 0.25 + m * 0.7
        tint = rnd.choice(['#F6F1E6'] * 6 + ['#CFE0F5', '#F5D9B8'])
        out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.2f}" fill="{tint}" opacity="{a:.2f}"/>')
    return ''.join(out)

GRAIN = '''<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7"/><feColorMatrix type="saturate" values="0"/></filter>'''

def grain_rect(w, h, op=0.05):
    return f'<rect width="{w}" height="{h}" filter="url(#grain)" opacity="{op}" style="mix-blend-mode:overlay"/>'

def svg(w, h, body, defs='', cls='scene', label=''):
    return (f'<svg class="{cls}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="{label}">'
            f'<defs><style>.tag text{{font:500 13px Geist,system-ui,sans-serif;letter-spacing:.005em}}</style>{GRAIN}{defs}</defs>{body}</svg>')

def globe_group(view, uid, sub=None, lit=(-0.55, -0.6), land_fill=('#5E7694', '#1C2738'), ocean=('#1F3A63', '#0A1220'), graticule=True, night_blur=34, extra_clip='', sat=False, grat_on=True):
    """Returns (defs, body) for a lit orthographic globe. sub = (lon, lat) subsolar point or None for a plain lit-from-upper-left look.
    sat=True draws the satellite (Blue Marble) map instead of the line art; day and night are baked into the texture render."""
    R, cx, cy = view.R, view.cx, view.cy
    if sat:
        import satmap
        href, n = satmap.render_globe(view, 'g-' + uid, sub)
        grat = geo.graticule_ortho(view) if grat_on else ''
        defs = f'<clipPath id="gc{uid}"><circle cx="{cx}" cy="{cy}" r="{R}"/></clipPath>'
        body = (f'<g><image href="{href}" x="{cx-R}" y="{cy-R}" width="{2*R}" height="{2*R}" clip-path="url(#gc{uid})" preserveAspectRatio="none"/>'
                f'<g clip-path="url(#gc{uid})"><path d="{grat}" fill="none" stroke="#07090D" stroke-opacity=".30" stroke-width="2.2"/>'
                f'<path d="{grat}" fill="none" stroke="{IVORY}" stroke-opacity=".38" stroke-width=".9"/></g>'
                f'<circle cx="{cx}" cy="{cy}" r="{R - .5}" fill="none" stroke="{STEEL}" stroke-opacity=".45" stroke-width="1.2"/>'
                f'<circle cx="{cx}" cy="{cy}" r="{R + 4}" fill="none" stroke="{STEEL}" stroke-opacity=".16" stroke-width="1"/></g>')
        return defs, body
    lx, ly = cx + lit[0] * R, cy + lit[1] * R
    land = geo.land_paths_ortho(LAND, view)
    grat = geo.graticule_ortho(view) if graticule else ''
    defs = f'''
<clipPath id="gc{uid}"><circle cx="{cx}" cy="{cy}" r="{R}"/></clipPath>
<radialGradient id="go{uid}" cx="{lx}" cy="{ly}" r="{R*1.9}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="{ocean[0]}"/><stop offset="1" stop-color="{ocean[1]}"/></radialGradient>
<linearGradient id="gl{uid}" x1="{lx}" y1="{ly}" x2="{cx - lit[0]*R}" y2="{cy - lit[1]*R}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="{land_fill[0]}"/><stop offset="1" stop-color="{land_fill[1]}"/></linearGradient>
<linearGradient id="gr{uid}" x1="{lx}" y1="{ly}" x2="{cx - lit[0]*R}" y2="{cy - lit[1]*R}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="{IVORY}" stop-opacity=".55"/><stop offset=".55" stop-color="{IVORY}" stop-opacity=".12"/><stop offset="1" stop-color="{IVORY}" stop-opacity=".04"/></linearGradient>
<filter id="gb{uid}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="{night_blur}"/></filter>'''
    night = ''
    if sub:
        anti = ((sub[0] + 180 + 180) % 360 - 180, -sub[1])
        night = (f'<g clip-path="url(#gc{uid})"><path d="{geo.cap_path(view, anti, 108)}" fill="#02040A" opacity=".30" filter="url(#gb{uid})"/>'
                 f'<path d="{geo.cap_path(view, anti, 90)}" fill="#02040A" opacity=".50" filter="url(#gb{uid})"/></g>')
    body = (f'<g><circle cx="{cx}" cy="{cy}" r="{R}" fill="url(#go{uid})"/>'
            f'<g clip-path="url(#gc{uid})"><path d="{grat}" fill="none" stroke="{IVORY}" stroke-opacity=".07" stroke-width="1"/>'
            f'<path d="{land}" fill="url(#gl{uid})" fill-rule="evenodd" stroke="{IVORY}" stroke-opacity=".22" stroke-width=".8"/></g>'
            f'{night}<circle cx="{cx}" cy="{cy}" r="{R - .5}" fill="none" stroke="url(#gr{uid})" stroke-width="1.2"/></g>')
    return defs, body

def disc_group(D, uid, rim=CLAY, lit=(-0.5, -0.7), land_fill=('#5E7694', '#1C2738'), ocean=('#1F3A63', '#0A1220'), wall=22, spot=None, sat=False, grat_on=True):
    """D: geo.Disc. spot = (x, y, r) light circle in disc plane coords (px, unsquashed x, y) or None. sat=True draws the satellite map."""
    R, cx, cy, sq = D.R, D.cx, D.cy, D.squash
    if sat:
        import satmap
        href, (iw, ih) = satmap.render_disc(D, 'd-' + uid, spot)
        grat = D.graticule(30, 30) if grat_on else ''
        wall_path = f'M{cx-R:.1f},{cy:.1f} A{R},{R*sq:.1f} 0 0 0 {cx+R:.1f},{cy:.1f} L{cx+R:.1f},{cy+wall:.1f} A{R},{R*sq:.1f} 0 0 1 {cx-R:.1f},{cy+wall:.1f} Z'
        defs = (f'<clipPath id="dc{uid}"><ellipse cx="{cx}" cy="{cy}" rx="{R}" ry="{R*sq}"/></clipPath>'
                f'<linearGradient id="dw{uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#242C3C"/><stop offset="1" stop-color="#090C13"/></linearGradient>')
        edge = ''
        if spot:
            sx, sy, sr = spot
            edge = f'<g clip-path="url(#dc{uid})"><ellipse cx="{sx}" cy="{sy}" rx="{sr}" ry="{sr*sq}" fill="none" stroke="{SUN}" stroke-opacity=".95" stroke-width="1.6" stroke-dasharray="6 5"/></g>'
        body = (f'<g><path d="{wall_path}" fill="url(#dw{uid})"/>'
                f'<image href="{href}" x="{cx-R}" y="{cy-R*sq}" width="{2*R}" height="{2*R*sq}" clip-path="url(#dc{uid})" preserveAspectRatio="none"/>'
                f'<g clip-path="url(#dc{uid})"><path d="{grat}" fill="none" stroke="#07090D" stroke-opacity=".30" stroke-width="2.2"/>'
                f'<path d="{grat}" fill="none" stroke="{IVORY}" stroke-opacity=".38" stroke-width=".9"/></g>{edge}'
                f'<ellipse cx="{cx}" cy="{cy}" rx="{R-.5}" ry="{R*sq-.5}" fill="none" stroke="{rim}" stroke-opacity=".8" stroke-width="1.4"/></g>')
        return defs, body
    land = D.land(LAND); grat = D.graticule()
    lx, ly = cx + lit[0] * R, cy + lit[1] * R * sq
    defs = f'''
<clipPath id="dc{uid}"><ellipse cx="{cx}" cy="{cy}" rx="{R}" ry="{R*sq}"/></clipPath>
<radialGradient id="do{uid}" cx="{lx}" cy="{ly}" r="{R*1.9}" gradientUnits="userSpaceOnUse" gradientTransform="translate(0 {cy*(1-sq):.1f}) scale(1 {sq})"><stop offset="0" stop-color="{ocean[0]}"/><stop offset="1" stop-color="{ocean[1]}"/></radialGradient>
<linearGradient id="dl{uid}" x1="{lx}" y1="{ly}" x2="{cx - lit[0]*R}" y2="{cy - lit[1]*R*sq}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="{land_fill[0]}"/><stop offset="1" stop-color="{land_fill[1]}"/></linearGradient>
<linearGradient id="dw{uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#242C3C"/><stop offset="1" stop-color="#090C13"/></linearGradient>'''
    # edge wall (thickness) below the front half of the rim
    wall_path = f'M{cx-R:.1f},{cy:.1f} A{R},{R*sq:.1f} 0 0 0 {cx+R:.1f},{cy:.1f} L{cx+R:.1f},{cy+wall:.1f} A{R},{R*sq:.1f} 0 0 1 {cx-R:.1f},{cy+wall:.1f} Z'
    spot_svg = ''
    if spot:
        sx, sy, sr = spot
        defs += f'<radialGradient id="ds{uid}" cx="{sx}" cy="{sy}" r="{sr}" gradientUnits="userSpaceOnUse" gradientTransform="translate(0 {sy*(1-sq):.1f}) scale(1 {sq})"><stop offset="0" stop-color="#FFE9B0" stop-opacity=".42"/><stop offset=".85" stop-color="#FFE9B0" stop-opacity=".26"/><stop offset="1" stop-color="#FFE9B0" stop-opacity=".06"/></radialGradient>'
        spot_svg = (f'<g clip-path="url(#dc{uid})"><ellipse cx="{cx}" cy="{cy}" rx="{R}" ry="{R*sq}" fill="#02040A" opacity=".55"/>'
                    f'<ellipse cx="{sx}" cy="{sy}" rx="{sr}" ry="{sr*sq}" fill="url(#ds{uid})"/>'
                    f'<ellipse cx="{sx}" cy="{sy}" rx="{sr}" ry="{sr*sq}" fill="none" stroke="{SUN}" stroke-opacity=".95" stroke-width="1.6" stroke-dasharray="6 5"/></g>')
    body = (f'<g><path d="{wall_path}" fill="url(#dw{uid})"/><ellipse cx="{cx}" cy="{cy}" rx="{R}" ry="{R*sq}" fill="url(#do{uid})"/>'
            f'<g clip-path="url(#dc{uid})"><path d="{grat}" fill="none" stroke="{IVORY}" stroke-opacity=".07" stroke-width="1"/>'
            f'<path d="{land}" fill="url(#dl{uid})" fill-rule="evenodd" stroke="{IVORY}" stroke-opacity=".22" stroke-width=".8"/></g>'
            f'{spot_svg}<ellipse cx="{cx}" cy="{cy}" rx="{R-.5}" ry="{R*sq-.5}" fill="none" stroke="{rim}" stroke-opacity=".8" stroke-width="1.4"/></g>')
    return defs, body

def title_globe(W=1440, H=900, R=540, cx=1110, cy=720, uid='tg', align='xMidYMid slice'):
    view = geo.Ortho(125, -18, R, cx, cy, roll=-16)
    d, b = globe_group(view, uid, sub=(92, 6), lit=(-0.62, -0.55))
    bg = (f'<rect width="{W}" height="{H}" fill="#07090D"/>'
          f'<radialGradient id="tv{uid}" cx="{cx}" cy="{cy-60}" r="900" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#0E1522"/><stop offset="1" stop-color="#07090D"/></radialGradient><rect width="{W}" height="{H}" fill="url(#tv{uid})"/>'
          + starfield(W, H, 420, 11, avoid=(cx, cy, R + 10)))
    # fine atmosphere hairline (not a glow): two thin arcs
    atmo = f'<circle cx="{cx}" cy="{cy}" r="{R+7}" fill="none" stroke="{STEEL}" stroke-opacity=".18" stroke-width="1"/><circle cx="{cx}" cy="{cy}" r="{R+14}" fill="none" stroke="{STEEL}" stroke-opacity=".07" stroke-width="1"/>'
    vig = f'<radialGradient id="vg{uid}" cx="50%" cy="50%" r="75%"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient><rect width="{W}" height="{H}" fill="url(#vg{uid})"/>'
    left = f'<linearGradient id="lf{uid}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#07090D" stop-opacity=".78"/><stop offset=".5" stop-color="#07090D" stop-opacity="0"/></linearGradient><rect width="{W*0.62}" height="{H}" fill="url(#lf{uid})"/>' if W > 800 else f'<linearGradient id="lf{uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#07090D" stop-opacity=".9"/><stop offset=".55" stop-color="#07090D" stop-opacity="0"/></linearGradient><rect width="{W}" height="{H}" fill="url(#lf{uid})"/>'
    return svg(W, H, bg + b + atmo + vig + left + grain_rect(W, H), d, 'scene hero', 'Slowly turning globe seen from space, with Australia lit at the left edge')

def title_disc():
    W, H = 1440, 900
    D = geo.Disc(700, 960, 560, rot=-35, squash=0.40)
    d, b = disc_group(D, 'td', lit=(-0.55, -0.7), wall=26)
    bg = (f'<rect width="{W}" height="{H}" fill="#07090D"/>'
          f'<radialGradient id="tv2" cx="960" cy="560" r="900" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#0E1522"/><stop offset="1" stop-color="#07090D"/></radialGradient><rect width="{W}" height="{H}" fill="url(#tv2)"/>'
          + starfield(W, H, 420, 12))
    ring = f'<ellipse cx="960" cy="{560+8}" rx="{700+10}" ry="{700*0.40+4}" fill="none" stroke="{CLAY}" stroke-opacity=".12" stroke-width="1"/>'
    vig = f'<radialGradient id="vg2" cx="50%" cy="50%" r="75%"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient><rect width="{W}" height="{H}" fill="url(#vg2)"/>'
    left = f'<linearGradient id="lf2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#07090D" stop-opacity=".78"/><stop offset=".5" stop-color="#07090D" stop-opacity="0"/></linearGradient><rect width="{W*0.62}" height="{H}" fill="url(#lf2)"/>'
    return svg(W, H, bg + ring + b + vig + left + grain_rect(W, H), d, 'scene hero', 'Slowly turning flat disc seen at an angle, north pole at the centre and Antarctica as the rim')

if __name__ == '__main__':
    import sys
    out = os.environ.get('PX_TEST_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'test-out')) + '/'
    import os; os.makedirs(out, exist_ok=True)
    open(out + 'tg.svg', 'w').write(title_globe())
    open(out + 'td.svg', 'w').write(title_disc())
    print('ok')
