"""Outside-view scenes with sightlines from the pin toward Polaris and Sigma Octantis (Globe and Flat).
Mock-up geometry only. Karan's core supplies the real numbers."""
import math, random
import numpy as np
import geo, art, sky
from art import svg, globe_group, disc_group, starfield, IVORY, STEEL, CLAY
from geo import vec, fmt, D2R
from scenes2 import tag, pin, arrow, space_bg, tangent_patch, W, H

R_KM, H_DOME = sky.R_KM, sky.H_DOME

def halo_text(x, y, text, size=13, anchor='start', weight=500, fill=IVORY):
    return (f'<text x="{x:.1f}" y="{y:.1f}" text-anchor="{anchor}" font-size="{size}" font-weight="{weight}" fill="{fill}" '
            f'stroke="#07090D" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke" style="font-family:var(--font-ui)">{text}</text>')

def runs(points, hidden):
    """split a polyline into runs of equal hidden-ness -> [(hidden, [pts])]"""
    out = []; cur = []; flag = None
    for p, h in zip(points, hidden):
        if flag is None or h == flag:
            cur.append(p); flag = h
        else:
            cur.append(p); out.append((flag, cur)); cur = [p]; flag = h
    if len(cur) > 1:
        out.append((flag, cur))
    return out

def ray_paths(points, hidden, col, w, dash, op, hdash='2 5', hop=.42):
    s = ''
    for h, pts in runs(points, hidden):
        d = 'M' + 'L'.join(fmt(p) for p in pts)
        if h:
            s += f'<path d="{d}" fill="none" stroke="#07090D" stroke-width="3.4" stroke-opacity=".35" stroke-linecap="round"/>'
            s += f'<path d="{d}" fill="none" stroke="{IVORY}" stroke-width="1.7" stroke-opacity=".75" stroke-dasharray="{hdash}" stroke-linecap="round"/>'
        else:
            s += f'<path d="{d}" fill="none" stroke="#07090D" stroke-width="{w + 2.6}" stroke-opacity=".5" stroke-linecap="round"/>'
            s += f'<path d="{d}" fill="none" stroke="{col}" stroke-width="{w}" stroke-opacity="{op}" stroke-dasharray="{dash}" stroke-linecap="round"/>'
    return s

def label_at(E, text, col, W_=1084, avoid_right=1040, dy=0):
    """pill label next to the end of a ray, kept inside the canvas"""
    w = 7.6 * len(text) + 36
    x = E[0] + 16
    anchor = 'start'
    if x + w > avoid_right:
        x = E[0] - 16; anchor = 'end'
    y = min(max(E[1] + dy, 86), H - 86)
    return tag(x, y, text, col, anchor, dot=True)

def globe_pin_scene(lat, lon, name, lon0=None, lat0=None, roll=0.0, R=255, cx=500, cy=440, uid='rg', rays=('polaris', 'sigma'), W_=W, H_=H, seed=31, show_horizon=True, angle=True):
    if lon0 is None:       # profile view: look at the pin side-on, so its meridian plane is edge-on
        lon0 = lon - 90; lat0 = 2.0 if lat >= 0 else -2.0
    view = geo.Ortho(lon0, lat0, R, cx, cy, roll=roll)
    d, b = globe_group(view, uid, sub=None, lit=(-0.55, -0.6))
    out = [space_bg(seed, avoid=(cx, cy, R + 10))]
    az = np.array([0, 0, 1.0])
    def P(q): return view.proj(q)
    def hidden(q):
        (x, y), z = P(q)
        if np.linalg.norm(q) < 0.999: return True
        return z < 0 and math.hypot(x - cx, y - cy) < R - 1
    # the Earth's axis (always labelled N at the north end so upside-down is obvious)
    n0, n1 = P(az * 1.0)[0], P(az * 1.34)[0]; s0, s1 = P(-az * 1.0)[0], P(-az * 1.34)[0]
    out.append(f'<path d="M{s1[0]:.1f},{s1[1]:.1f}L{n1[0]:.1f},{n1[1]:.1f}" stroke="{IVORY}" stroke-opacity=".30" stroke-width="1.2" stroke-dasharray="3 6"/>')
    out.append(b)
    out.append(f'<path d="M{n0[0]:.1f},{n0[1]:.1f}L{n1[0]:.1f},{n1[1]:.1f}M{s0[0]:.1f},{s0[1]:.1f}L{s1[0]:.1f},{s1[1]:.1f}" stroke="{IVORY}" stroke-opacity=".55" stroke-width="1.3"/>')
    out.append(halo_text(n1[0] + 9, n1[1] - 4, 'N', 14, weight=700) + halo_text(s1[0] + 9, s1[1] + 14, 'S', 14, weight=700))
    p = vec(lon, lat)
    (px, py), pz = P(p)
    out.append('<path d="' + tangent_patch(view, p) + '/>')
    sg = 1 if lat >= 0 else -1
    # horizon line toward the pole that is above the horizon (north for northern pins, south for southern)
    A = az * sg
    h = A - (A @ p) * p; h /= np.linalg.norm(h)
    if show_horizon and angle:
        e = P(p + h * 0.56)[0]
        out.append(f'<path d="M{px:.1f},{py:.1f}L{e[0]:.1f},{e[1]:.1f}" stroke="{IVORY}" stroke-opacity=".7" stroke-width="1.2" stroke-dasharray="4 4"/>')
        out.append(halo_text(e[0] + (10 if e[0] >= px else -10), e[1] + 4, ('North' if sg > 0 else 'South') + ' horizon', 12, 'start' if e[0] >= px else 'end', 500))
    ends = {}
    spec = {'polaris': (az, STEEL, 2.0, ''), 'sigma': (-az, STEEL, 1.7, '7 5')}
    for key in rays:
        dirv, col, w, dash = spec[key]
        zend = 1.4 * (1 if key == 'polaris' else -1)
        smax = abs(zend - p[2])
        pts = []; hid = []
        s = 0.07
        while s <= smax + 1e-9:
            q = p + dirv * s
            pts.append(P(q)[0]); hid.append(hidden(q)); s += 0.01
        out.append(ray_paths(pts, hid, col, w, dash, .95 if key == 'polaris' else .85))
        hp = [pt for pt, hh in zip(pts, hid) if hh]
        if len(hp) > 12:
            m = hp[len(hp) // 2]
            out.append(halo_text(m[0] - 12, m[1], 'Passes through the Earth', 12, 'end'))
        # arrow head at the end
        a, bpt = pts[-2], pts[-1]
        out.append(arrow(a[0], a[1], bpt[0], bpt[1], col, w, '', .95 if key == 'polaris' else .85))
        ends[key] = bpt
    out.append(pin(px, py))
    # elevation arc for the ray that is above the horizon
    el_deg = abs(lat)
    top = 'polaris' if sg > 0 else 'sigma'
    if top in rays and angle:
        r = 0.2
        arcp = []
        for t in np.linspace(0, math.radians(el_deg), 24):
            q = p + (h * math.cos(t) + p * math.sin(t)) * r
            arcp.append(P(q)[0])
        out.append('<path d="M' + 'L'.join(fmt(a) for a in arcp) + f'" fill="none" stroke="{IVORY}" stroke-width="1.4" stroke-opacity=".9"/>')
        m = arcp[len(arcp) // 2]
        out.append(halo_text(m[0] + 8, m[1] - 6, f'{el_deg:.0f}°', 15, weight=700))
    names = {'polaris': 'Polaris', 'sigma': 'Sigma Octantis'}
    for key in rays:
        up = (key == 'polaris') == (sg > 0)
        e = f'{el_deg:.0f}° {"above" if up else "below"} your {"north" if key == "polaris" else "south"} horizon'
        out.append(label_at(ends[key], f'{names[key]} · {e}', STEEL))
    out.append(tag(px + 22, py + 30 if lat < 0 else py + 34, f'{name} · {abs(lat):.1f}° {"N" if lat >= 0 else "S"}', IVORY))
    return svg(W_, H_, ''.join(out), d, 'scene', f'Globe from outside with sightlines from {name} toward Polaris and Sigma Octantis'), (px, py)

def flat_pin_scene(lat, lon, name, R=480, cx=530, cy=600, sq=0.46, rot=-120, uid='rf', rays=('polaris', 'sigma'), W_=W, H_=H, seed=22, sig_theta=None):
    D = geo.Disc(R, cx, cy, rot=rot, squash=sq)
    d, b = disc_group(D, uid, wall=18)
    k = R / R_KM; vk = k * math.sqrt(1 - sq * sq)
    def PX(xk, yk, zk): return (cx + xk * k, cy + yk * k * sq - zk * vk)
    def dome(rho): return H_DOME * math.sqrt(max(0.0, 1 - (rho / R_KM) ** 2))
    out = [space_bg(seed), b]
    rings = []
    lift = H_DOME * vk
    for dec in (60, 30, 0, -30, -60):
        rho = R * (90 - dec) / 180; hh = dome(R_KM * (90 - dec) / 180) * vk
        rings.append(f'<ellipse cx="{cx}" cy="{cy-hh:.1f}" rx="{rho:.1f}" ry="{rho*sq:.1f}" fill="none" stroke="{IVORY}" stroke-opacity=".24" stroke-width="1" stroke-dasharray="2 5"/>')
    limb = []
    for sgn in (-1, 1):
        pts = [(cx + sgn * R * math.cos(t), cy - lift * math.sin(t)) for t in [i * math.pi / 2 / 40 for i in range(41)]]
        limb.append('M' + 'L'.join(f'{x:.1f},{y:.1f}' for x, y in pts))
    rings.append(f'<path d="{" ".join(limb)}" fill="none" stroke="{IVORY}" stroke-opacity=".45" stroke-width="1.2"/>')
    out.append(''.join(rings))
    out.append(f'<path d="M{cx},{cy}L{cx},{cy-lift:.1f}" stroke="{IVORY}" stroke-opacity=".55" stroke-width="1.4"/>')
    out.append(f'<circle cx="{cx}" cy="{cy}" r="4" fill="{IVORY}"/><circle cx="{cx}" cy="{cy-lift:.1f}" r="4" fill="none" stroke="{IVORY}" stroke-width="1.5"/>')
    px_, py_ = D.proj(lon, lat)
    xk, yk = (px_ - cx) / k, (py_ - cy) / (k * sq)
    dist = math.hypot(xk, yk)
    ux, uy = (-xk / dist, -yk / dist)          # horizontal direction from the pin toward the pole (centre)
    info = {}
    # Polaris: the point on the dome above the pole
    if 'polaris' in rays:
        e = PX(0, 0, H_DOME)
        el = math.degrees(math.atan2(H_DOME, dist))
        out.append(f'<path d="M{px_:.1f},{py_:.1f}L{e[0]:.1f},{e[1]:.1f}" stroke="#07090D" stroke-width="4.6" stroke-opacity=".5" stroke-linecap="round"/><path d="M{px_:.1f},{py_:.1f}L{e[0]:.1f},{e[1]:.1f}" stroke="{CLAY}" stroke-width="2" stroke-opacity=".95" stroke-linecap="round"/>')
        a = PX(xk + (0 - xk) * .9, yk + (0 - yk) * .9, H_DOME * .9)
        out.append(arrow(a[0], a[1], e[0], e[1], CLAY, 2, '', .95))
        info['polaris'] = (e, el)
    if 'sigma' in rays:
        rho = R_KM * 179 / 180
        th = math.atan2(-xk, -yk) if sig_theta is None else sig_theta
        sx_k, sy_k = rho * math.sin(th), rho * math.cos(th)
        z = dome(rho)
        e = PX(sx_k, sy_k, z)
        dh = math.hypot(sx_k - xk, sy_k - yk)
        el = math.degrees(math.atan2(z, dh))
        out.append(f'<path d="M{px_:.1f},{py_:.1f}L{e[0]:.1f},{e[1]:.1f}" stroke="#07090D" stroke-width="4.3" stroke-opacity=".5" stroke-linecap="round"/><path d="M{px_:.1f},{py_:.1f}L{e[0]:.1f},{e[1]:.1f}" stroke="{CLAY}" stroke-width="1.7" stroke-opacity=".85" stroke-dasharray="7 5" stroke-linecap="round"/>')
        a = PX(xk + (sx_k - xk) * .94, yk + (sy_k - yk) * .94, z * .94)
        out.append(arrow(a[0], a[1], e[0], e[1], CLAY, 1.7, '', .85))
        info['sigma'] = (e, el)
    out.append(pin(px_, py_))
    # elevation arc for Polaris, in the vertical plane through the pin and the pole
    if 'polaris' in rays:
        e, el = info['polaris']
        rr = 2600.0; arcp = []
        for t in np.linspace(0, math.radians(el), 24):
            arcp.append(PX(xk + ux * rr * math.cos(t), yk + uy * rr * math.cos(t), rr * math.sin(t)))
        h_end = PX(xk + ux * 5200, yk + uy * 5200, 0)
        out.append(f'<path d="M{px_:.1f},{py_:.1f}L{h_end[0]:.1f},{h_end[1]:.1f}" stroke="{IVORY}" stroke-opacity=".7" stroke-width="1.2" stroke-dasharray="4 4"/>')
        out.append('<path d="M' + 'L'.join(fmt(a) for a in arcp) + f'" fill="none" stroke="{IVORY}" stroke-width="1.4" stroke-opacity=".9"/>')
        m = arcp[len(arcp) // 2]
        out.append(halo_text(m[0] + 10, m[1] + 4, f'{el:.0f}°', 15, weight=700))
        out.append(halo_text(h_end[0] + (10 if h_end[0] >= px_ else -10), h_end[1] + 17, 'Your horizon', 12, 'start' if h_end[0] >= px_ else 'end'))
    ys = {}
    if 'polaris' in info: ys['polaris'] = info['polaris'][0][1] - 30
    if 'sigma' in info: ys['sigma'] = info['sigma'][0][1] + 26
    if len(ys) == 2 and abs(ys['sigma'] - ys['polaris']) < 36:
        ys['sigma'] = ys['polaris'] + 38
    if 'polaris' in info:
        e, el = info['polaris']
        out.append(label_at((e[0], ys['polaris']), f'Polaris · {el:.0f}° up, at its point on the dome', CLAY))
    if 'sigma' in info:
        e, el = info['sigma']
        out.append(label_at((e[0], ys['sigma']), f'Sigma Octantis · about {max(el,1):.0f}° up, near the rim', CLAY))
    on_rim = lat <= -80
    out.append(tag(px_ + 22, py_ - 34 if on_rim else py_ + 30, f'{name} · {abs(lat):.1f}° {"N" if lat >= 0 else "S"}', IVORY))
    out.append(tag(cx - 22, cy - 24, 'North pole (centre)', IVORY, 'end'))
    return svg(W_, H_, ''.join(out), d, 'scene', f'Flat disc from outside with sightlines from {name} toward Polaris and Sigma Octantis'), info
