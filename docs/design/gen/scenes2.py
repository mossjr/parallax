import os
_HERE = os.path.dirname(os.path.abspath(__file__))
"""Outside-view and sunset scenes for the Parallax mock-ups."""
import math, random
import numpy as np
import geo, art, sky, sunmath
from art import svg, grain_rect, starfield, globe_group, disc_group, IVORY, STEEL, CLAY, SUN, HB
from geo import vec, fmt, D2R

W, H = 1440, 900

def tag(x, y, text, color=IVORY, anchor='start', dot=False):
    w = 7.6 * len(text) + 22 + (14 if dot else 0)
    x0 = x if anchor == 'start' else (x - w if anchor == 'end' else x - w / 2)
    dotsvg = f'<circle cx="{x0+14:.1f}" cy="{y:.1f}" r="4" fill="{color}"/>' if dot else ''
    tx = x0 + (28 if dot else 11)
    return (f'<g class="tag"><rect x="{x0:.1f}" y="{y-13:.1f}" width="{w:.1f}" height="26" rx="13" fill="rgba(12,15,22,.78)" stroke="rgba(243,238,226,.2)"/>{dotsvg}'
            f'<text x="{tx:.1f}" y="{y+5:.1f}" fill="{IVORY}">{text}</text></g>')

def pin(x, y, color=IVORY):
    return (f'<g><circle cx="{x:.1f}" cy="{y:.1f}" r="13" fill="none" stroke="{color}" stroke-opacity=".35"/>'
            f'<circle cx="{x:.1f}" cy="{y:.1f}" r="6.5" fill="{color}" stroke="#0C0F16" stroke-width="2"/></g>')

def arrow(x0, y0, x1, y1, color, w=1.2, dash='', op=.9):
    a = math.atan2(y1 - y0, x1 - x0); l = 9
    p1 = (x1 - l * math.cos(a - .45), y1 - l * math.sin(a - .45)); p2 = (x1 - l * math.cos(a + .45), y1 - l * math.sin(a + .45))
    return (f'<path d="M{x0:.1f},{y0:.1f}L{x1:.1f},{y1:.1f}" stroke="{color}" stroke-width="{w}" stroke-opacity="{op}" fill="none" stroke-dasharray="{dash}"/>'
            f'<path d="M{p1[0]:.1f},{p1[1]:.1f}L{x1:.1f},{y1:.1f}L{p2[0]:.1f},{p2[1]:.1f}" stroke="{color}" stroke-width="{w}" stroke-opacity="{op}" fill="none"/>')

def space_bg(seed, avoid=None):
    return (f'<rect width="{W}" height="{H}" fill="#07090D"/>' + starfield(W, H, 360, seed, avoid=avoid))

def tangent_patch(view, p, size=0.28, op=.10):
    e1 = np.cross(p, [0, 0, 1.0]); e1 /= np.linalg.norm(e1); e2 = np.cross(p, e1)
    ring = [p + (e1 * math.cos(t) + e2 * math.sin(t)) * size for t in np.linspace(0, 2 * math.pi, 73)]
    return 'M' + 'L'.join(fmt(view.proj(q)[0]) for q in ring) + f'Z" fill="{IVORY}" fill-opacity="{op}" stroke="{IVORY}" stroke-opacity=".55" stroke-width="1"'

def outside_globe_stars(R=290, cx=540, cy=470, W_=None, H_=None, uid='os', compact=False, sat=False):
    W_ = W_ or W; H_ = H_ or H
    view = geo.Ortho(148, -12, R, cx, cy, roll=-8)
    d, b = globe_group(view, uid, sub=None, lit=(-0.55, -0.6), sat=sat)
    out = [space_bg(21, avoid=(cx, cy, R + 10))]
    ax = np.array([0, 0, 1.0])
    def ap(s):
        p = ax * s
        return (view.cx + view.R * float(p @ view.u), view.cy - view.R * float(p @ view.v))
    n0, n1 = ap(1.0), ap(1.38); s0, s1 = ap(-1.0), ap(-1.38)
    out.append(f'<path d="M{s1[0]:.1f},{s1[1]:.1f}L{n1[0]:.1f},{n1[1]:.1f}" stroke="{IVORY}" stroke-opacity=".35" stroke-width="1.2" stroke-dasharray="3 6"/>')
    out.append(b)
    out.append(f'<path d="M{n0[0]:.1f},{n0[1]:.1f}L{n1[0]:.1f},{n1[1]:.1f}M{s0[0]:.1f},{s0[1]:.1f}L{s1[0]:.1f},{s1[1]:.1f}" stroke="{IVORY}" stroke-opacity=".6" stroke-width="1.4"/>')
    out.append(arrow(n0[0], n0[1], n1[0], n1[1], IVORY, 1.4) + arrow(s0[0], s0[1], s1[0], s1[1], IVORY, 1.4))
    p = vec(*HB); (px, py), z = view.proj(p)
    out.append('<path d="' + tangent_patch(view, p) + '/>')
    q1 = p + np.array([0, 0, -1.0]) * 1.25
    (qx, qy), _ = view.proj(q1)
    out.append(arrow(px, py, qx, qy, STEEL, 1.8))
    (nx, ny), _ = view.proj(p * 1.55)
    out.append(f'<path d="M{px:.1f},{py:.1f}L{nx:.1f},{ny:.1f}" stroke="{IVORY}" stroke-opacity=".5" stroke-width="1" stroke-dasharray="2 4"/>')
    out.append(pin(px, py))
    out.append(tag(px + 22, py + 30, 'Hervey Bay · 25.3° S', IVORY))
    out.append(tag(qx - 18, qy + 26, 'Looking south, along the axis', STEEL, 'end', dot=True) if not compact else tag(qx + 16, qy + 6, 'Looking south', STEEL, dot=True))
    out.append(tag(n1[0] + 16, n1[1] - 6, 'North celestial pole' if compact else 'North celestial pole · Polaris', IVORY))
    out.append(tag(s1[0] + 16, s1[1] - 6, 'South celestial pole' if compact else 'South celestial pole · Sigma Octantis', IVORY))
    return svg(W_, H_, ''.join(out), d, 'scene', 'Globe seen from outside with the observer at Hervey Bay and the celestial axis'), (px, py)

def outside_flat_stars(sat=False):
    R, cx, cy, sq = 440, 540, 610, 0.46
    D = geo.Disc(R, cx, cy, rot=-120, squash=sq)
    d, b = disc_group(D, 'of', wall=18, sat=sat)
    lift = sky.H_DOME / sky.R_KM * R * math.sqrt(1 - sq * sq)
    out = [space_bg(22), b]
    rings = []
    def hpx(rho): return lift * math.sqrt(max(0.0, 1 - (rho / R) ** 2))
    for dec in (60, 30, 0, -30, -60):
        rho = R * (90 - dec) / 180; hh = hpx(rho)
        rings.append(f'<ellipse cx="{cx}" cy="{cy-hh:.1f}" rx="{rho:.1f}" ry="{rho*sq:.1f}" fill="none" stroke="{IVORY}" stroke-opacity=".28" stroke-width="1" stroke-dasharray="2 5"/>')
    limb = []
    for sgn in (-1, 1):
        pts = [(cx + sgn * R * math.cos(t), cy - lift * math.sin(t)) for t in [i * math.pi / 2 / 40 for i in range(41)]]
        limb.append('M' + 'L'.join(f'{x:.1f},{y:.1f}' for x, y in pts))
    rings.append(f'<path d="{" ".join(limb)}" fill="none" stroke="{IVORY}" stroke-opacity=".5" stroke-width="1.2"/>')
    out.append(''.join(rings))
    out.append(f'<path d="M{cx},{cy}L{cx},{cy-lift:.1f}" stroke="{IVORY}" stroke-opacity=".6" stroke-width="1.4"/>')
    out.append(f'<circle cx="{cx}" cy="{cy}" r="4" fill="{IVORY}"/><circle cx="{cx}" cy="{cy-lift:.1f}" r="4" fill="none" stroke="{IVORY}" stroke-width="1.5"/>')
    rnd = random.Random(4)
    for _ in range(55):
        dec = math.degrees(math.asin(rnd.uniform(-1, 1))); ra = rnd.uniform(0, 360)
        rho = R * (90 - dec) / 180; th = ra * D2R
        out.append(f'<circle cx="{cx+rho*math.sin(th):.1f}" cy="{cy-hpx(rho)+rho*math.cos(th)*sq:.1f}" r="{rnd.choice([1,1,1.3,1.6])}" fill="#F6F1E6" opacity=".7"/>')
    px, py = D.proj(*HB)
    out.append(f'<path d="M{px:.1f},{py:.1f}L{cx},{cy-lift:.1f}" stroke="{CLAY}" stroke-width="1.8" stroke-opacity=".95"/>' + arrow(px + (cx - px) * .86, py + (cy - lift - py) * .86, cx, cy - lift, CLAY, 1.8))
    out.append(pin(px, py))
    out.append(tag(px + 22, py + 28, 'Hervey Bay · 25.3° S', IVORY))
    out.append(tag(cx + 22, cy + 6, 'North pole (centre)', IVORY))
    out.append(tag(cx - R * 0.98, cy + R * sq * 0.35 + 84, 'Antarctica (the rim)', CLAY, dot=True))
    out.append(tag(cx + 22, cy - lift - 44, 'Star dome, apex 5,000 km (assumed)', IVORY))
    out.append(tag(px - 36, py - 12, 'Looking north: Polaris', CLAY, 'end', dot=True))
    return svg(W, H, ''.join(out), d, 'scene', 'Flat disc seen from outside with the observer at Hervey Bay and the star dome above'), (px, py)

def outside_globe_sun(sub=(55.05, -23.2), sat=False):
    view = geo.Ortho(108, -14, 300, 560, 480, roll=-6)
    d, b = globe_group(view, 'sg', sub=sub, lit=(-0.9, -0.15), night_blur=22, ocean=('#2D5B94', '#0A1220'), land_fill=('#8FA6C0', '#26344A'), sat=sat)
    out = [space_bg(23, avoid=(560, 480, 310))]
    s = vec(*sub); su, sv = float(s @ view.u), float(s @ view.v)
    L = math.hypot(su, sv) or 1
    dx, dy = su / L, -sv / L
    rays = ''
    for k in range(-5, 6):
        off = k * 52; nx, ny = -dy, dx
        sx, sy = 560 + dx * 520 + nx * off, 480 + dy * 520 + ny * off
        ex, ey = sx - dx * 250, sy - dy * 250
        rays += f'<path d="M{sx:.1f},{sy:.1f}L{ex:.1f},{ey:.1f}" stroke="{SUN}" stroke-opacity=".5" stroke-width="1.2" stroke-dasharray="1 7" stroke-linecap="round"/>'
    out.append(rays)
    out.append(b)
    a = np.cross(s, [0, 0, 1.0]); a /= np.linalg.norm(a); bb = np.cross(s, a)
    ring = [a * math.cos(t) + bb * math.sin(t) for t in np.linspace(0, 2 * math.pi, 361)]
    out += [f'<path d="{dd}" fill="none" stroke="{IVORY}" stroke-opacity=".7" stroke-width="1.3" stroke-dasharray="6 5"/>' for dd in view.line_paths(ring)]
    sxm, sym = 560 + dx * 560, 480 + dy * 560
    out.append(f'<circle cx="{sxm:.1f}" cy="{sym:.1f}" r="18" fill="none" stroke="{SUN}" stroke-opacity=".5"/><circle cx="{sxm:.1f}" cy="{sym:.1f}" r="9" fill="{SUN}"/>')
    out.append(tag(36, 330, 'Sun, far away: rays arrive almost parallel', SUN, dot=True))
    p = vec(*HB); (px, py), z = view.proj(p)
    out.append('<path d="' + tangent_patch(view, p, .26) + '/>')
    out.append(arrow(px, py, px + dx * 120, py + dy * 120, SUN, 1.8))
    out.append(pin(px, py))
    out.append(tag(px + 22, py + 30, 'Hervey Bay', IVORY))
    return svg(W, H, ''.join(out), d, 'scene', 'Globe with day and night sides, the terminator and the observer at Hervey Bay'), (px, py)

def outside_flat_sun(sub=(55.05, -23.2), L_KM=14153.0, rot=-120, sat=False):
    R, cx, cy, sq = 440, 540, 610, 0.46
    D = geo.Disc(R, cx, cy, rot=rot, squash=sq)
    lift = sunmath.H_SUN / sky.R_KM * R * math.sqrt(1 - sq * sq)
    sx, sy = D.proj(*sub); Lpx = L_KM / sky.R_KM * R
    d, b = disc_group(D, 'fs', spot=(sx, sy, Lpx), wall=18, sat=sat)
    out = [space_bg(24), b]
    for lat, op in ((23.4, .25), (0, .25), (-23.4, .5)):
        rho = R * (90 - lat) / 180
        out.append(f'<ellipse cx="{cx}" cy="{cy-lift:.1f}" rx="{rho:.1f}" ry="{rho*sq:.1f}" fill="none" stroke="{SUN}" stroke-opacity="{op}" stroke-width="1.1" stroke-dasharray="2 5"/>')
    out.append(f'<path d="M{sx:.1f},{sy:.1f}L{sx:.1f},{sy-lift:.1f}" stroke="{SUN}" stroke-opacity=".6" stroke-width="1" stroke-dasharray="2 4"/>')
    out.append(f'<circle cx="{sx:.1f}" cy="{sy-lift:.1f}" r="15" fill="none" stroke="{SUN}" stroke-opacity=".5"/><circle cx="{sx:.1f}" cy="{sy-lift:.1f}" r="7.5" fill="{SUN}"/>')
    out.append(tag(sx + 24, sy - lift - 26, 'Sun, 5,000 km up (assumed) · marker not to scale', SUN, dot=True))
    out.append(tag(sx + 100, sy + Lpx * sq + 22, 'Light radius 14,153 km (assumed)', SUN))
    px, py = D.proj(*HB)
    out.append(f'<path d="M{px:.1f},{py:.1f}L{sx:.1f},{sy-lift:.1f}" stroke="{CLAY}" stroke-width="1.6" stroke-opacity=".9"/>')
    out.append(pin(px, py))
    out.append(tag(px + 22, py + 28, 'Hervey Bay', IVORY))
    out.append(tag(cx + 18, cy + 26, 'North pole (centre)', IVORY))
    return svg(W, H, ''.join(out), d, 'scene', 'Flat disc with the sun circling above it and its lit circle'), (px, py)

def sunset_scene(alt=3.2, az=245.8, uid='ss', fov=None):
    f, cx, cy = 1500, 542, 430
    if fov: f = 542.0 / math.tan(math.radians(fov) / 2)
    pitch = 6.0
    cam = sky.Cam(az, pitch, f, cx, cy)
    hy = cy + f * math.tan(pitch * D2R)
    sp = cam.proj(alt * D2R, az * D2R)
    defs = f'''<linearGradient id="sky{uid}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="{hy:.0f}"><stop offset="0" stop-color="#0A1426"/><stop offset=".42" stop-color="#16304F"/><stop offset=".72" stop-color="#3F5F80"/><stop offset=".9" stop-color="#B9946A"/><stop offset="1" stop-color="#F0BE80"/></linearGradient>
<linearGradient id="sea{uid}" x1="0" y1="{hy:.0f}" x2="0" y2="{H}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#5A4A44"/><stop offset=".08" stop-color="#26364B"/><stop offset="1" stop-color="#070B12"/></linearGradient>
<radialGradient id="glow{uid}" cx="{sp[0]:.0f}" cy="{sp[1]:.0f}" r="260" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFE7B0" stop-opacity=".62"/><stop offset=".25" stop-color="#F4C57F" stop-opacity=".28"/><stop offset="1" stop-color="#F4C57F" stop-opacity="0"/></radialGradient>'''
    body = [f'<rect width="{W}" height="{H}" fill="url(#sky{uid})"/>', f'<rect y="0" width="{W}" height="{hy:.0f}" fill="url(#glow{uid})"/>']
    rnd = random.Random(8)
    for i in range(7):
        y = hy - 40 - i * 46 - rnd.random() * 20; x = rnd.random() * 900 - 100; w = 380 + rnd.random() * 520
        body.append(f'<ellipse cx="{x+w/2:.0f}" cy="{y:.0f}" rx="{w/2:.0f}" ry="{4+rnd.random()*5:.1f}" fill="#0B1424" opacity="{0.10 + rnd.random()*0.14:.2f}"/>')
    body.append(f'<circle cx="{sp[0]:.1f}" cy="{sp[1]:.1f}" r="{f*math.tan(.265*D2R):.1f}" fill="#FFF3D6"/>')
    body.append(f'<rect y="{hy:.0f}" width="{W}" height="{max(0, H-hy):.0f}" fill="url(#sea{uid})"/>')
    for i in range(90):
        y = hy + 3 + i * 3.2 + rnd.random() * 2; w = 3 + i * 0.9 + rnd.random() * 10; x = sp[0] + rnd.uniform(-1, 1) * (8 + i * 1.7)
        body.append(f'<rect x="{x-w/2:.1f}" y="{y:.1f}" width="{w:.1f}" height="1.3" fill="#F6CE8E" opacity="{max(0.05, 0.6 - i*0.007):.2f}"/>')
    body.append(f'<path d="M0,{hy:.0f}L{W},{hy:.0f}" stroke="#F0BE80" stroke-opacity=".25"/>')
    return svg(W, H, ''.join(body) + grain_rect(W, H, .04), defs, 'scene', 'Sunset over the sea, the sun just above the horizon'), sp, hy

def day_scene(alt, az, size_deg, mag=1, uid='dy', pitch=22.0, f=900, lit=True, fov=None):
    """Observer view for the sun-size frames. The sun disc is drawn at its true angular size from the model
    (radius = f * tan(size / 2)), times the optional display magnification. Sky and sea colours are decoration, not modelled.
    lit=False: the model says the sun's light does not reach this place (outside the light radius): dark sky, sun drawn as an outline."""
    cx, cy = 542, 430
    if fov: f = 542.0 / math.tan(math.radians(min(fov, 110)) / 2)   # rectilinear only; fisheye is not needed for the Sun frames
    cam = sky.Cam(az, pitch, f, cx, cy)
    hy = cy + f * math.tan(pitch * D2R)
    sp = cam.proj(alt * D2R, az * D2R)
    rad = f * math.tan(size_deg / 2 * D2R) * mag
    t0, t1, t2 = ('#26548A', '#4F82B4', '#B5D0E2') if lit else ('#04070D', '#0A1220', '#16243A')
    s0, s1, s2 = ('#7FA3BE', '#2F5A7C', '#0B2236') if lit else ('#1B2A3E', '#0B1626', '#04070C')
    defs = f'''<linearGradient id="sky{uid}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="{hy:.0f}"><stop offset="0" stop-color="{t0}"/><stop offset=".55" stop-color="{t1}"/><stop offset="1" stop-color="{t2}"/></linearGradient>
<linearGradient id="sea{uid}" x1="0" y1="{hy:.0f}" x2="0" y2="{H}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="{s0}"/><stop offset=".06" stop-color="{s1}"/><stop offset="1" stop-color="{s2}"/></linearGradient>
<radialGradient id="glow{uid}" cx="{sp[0]:.0f}" cy="{sp[1]:.0f}" r="150" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".55"/><stop offset=".3" stop-color="#FFF3D0" stop-opacity=".22"/><stop offset="1" stop-color="#FFF3D0" stop-opacity="0"/></radialGradient>'''
    body = [f'<rect width="{W}" height="{H}" fill="url(#sky{uid})"/>']
    rnd = random.Random(21)
    if lit:
        for i in range(9):
            y = 70 + rnd.random() * (hy - 220); x = rnd.random() * 1000 - 60; w = 220 + rnd.random() * 420
            body.append(f'<ellipse cx="{x+w/2:.0f}" cy="{y:.0f}" rx="{w/2:.0f}" ry="{10+rnd.random()*14:.1f}" fill="#FFFFFF" opacity="{0.05 + rnd.random()*0.09:.2f}"/>')
        body.append(f'<rect width="{W}" height="{hy:.0f}" fill="url(#glow{uid})"/>')
        body.append(f'<circle cx="{sp[0]:.1f}" cy="{sp[1]:.1f}" r="{max(rad, 0.8):.2f}" fill="#FFFBEA"/>')
    else:
        body.append(starfield(W, int(hy), 300, 31, maxr=1.1))
        body.append(f'<circle cx="{sp[0]:.1f}" cy="{sp[1]:.1f}" r="{max(rad, 3):.2f}" fill="none" stroke="{SUN}" stroke-width="1.6" stroke-opacity=".9"/>')
    body.append(f'<rect y="{hy:.0f}" width="{W}" height="{max(0, H-hy):.0f}" fill="url(#sea{uid})"/>')
    for i in range(70):
        y = hy + 4 + i * 3.6 + rnd.random() * 2; w = 8 + i * 1.4 + rnd.random() * 18; x = rnd.uniform(0, 1100)
        body.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="1.2" fill="#CFE3F0" opacity="{(max(0.04, 0.22 - i*0.003) if lit else 0.04):.2f}"/>')
    body.append(f'<path d="M0,{hy:.0f}L{W},{hy:.0f}" stroke="#DCEBF5" stroke-opacity="{.35 if lit else .15}"/>')
    return svg(W, H, ''.join(body) + grain_rect(W, H, .04), defs, 'scene', 'Observer view of the sky over the sea with the sun at the size the selected model predicts'), sp, hy

if __name__ == '__main__':
    out = os.path.join(_HERE, 'test/')
    for name, fn in [('o-gs', outside_globe_stars), ('o-fs', outside_flat_stars), ('o-gsun', outside_globe_sun), ('o-fsun', outside_flat_sun), ('o-sunset', sunset_scene)]:
        r = fn(); open(out + name + '.svg', 'w').write(r[0]); print(name, r[1:])
