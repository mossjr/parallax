"""Flat-map selector: the four map icons.

Each map has two drawings:
  thumb(map, size)  a filled picture for the selector cards (64 px grid, shown at 40 to 128 px)
  icon(map)         a 24 px line icon in the app's icon style (stroke currentColor, 1.75, round), for the panel rail and the pill

The pictures are our own schematics of each layout, not copies of anyone's map: a graticule and two abstract land shapes, drawn the same way as the app icon.
What each map is called and what it says is Karan's research (his source matrix); these drawings only show the layout: where the centres are, where the edges are.

  monopole  one disc, centre = north pole, rim = south pole (azimuthal equidistant; the current map)
  bipolar   two discs side by side, one centred on each pole, touching at the equator
  periodic  a rectangle (equirectangular); a land shape that leaves the right edge comes back in at the left
  plane     the known region as a disc that fades into a grid with no rim
"""
import math

import app_icon as ai

f = ai.f
CLAY, IVORY, DISC = ai.CLAY, ai.IVORY, ai.DISC
MAPS = ["monopole", "bipolar", "periodic", "plane"]


def blob(pts, tension=1 / 6.0):
    """closed smooth curve through (x, y) points"""
    n = len(pts)
    d = f"M{f(pts[0][0])} {f(pts[0][1])}"
    for i in range(n):
        p0, p1, p2, p3 = pts[(i - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) * tension, p1[1] + (p2[1] - p0[1]) * tension)
        c2 = (p2[0] - (p3[0] - p1[0]) * tension, p2[1] - (p3[1] - p1[1]) * tension)
        d += f"C{f(c1[0])} {f(c1[1])} {f(c2[0])} {f(c2[1])} {f(p2[0])} {f(p2[1])}"
    return d + "Z"


def _disc(cx, cy, R, rings, spokes, land_paths, rim_w, uid, land_scale=1.0, dot=True):
    """a small flat disc: ground, spokes, rings, lands, clay rim"""
    o = [f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(R)}" fill="{DISC}"/>']
    for k in range(spokes):
        a = math.radians(k * 360.0 / spokes - 90)
        o.append(f'<line x1="{f(cx)}" y1="{f(cy)}" x2="{f(cx + (R - rim_w) * math.cos(a))}" y2="{f(cy + (R - rim_w) * math.sin(a))}" stroke="{IVORY}" stroke-opacity=".22" stroke-width="{f(max(.7, R * .03))}" stroke-linecap="round"/>')
    for r in rings:
        o.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r * R)}" fill="none" stroke="{IVORY}" stroke-opacity=".24" stroke-width="{f(max(.7, R * .03))}"/>')
    for d, rot in land_paths:
        o.append(f'<g transform="translate({f(cx)} {f(cy)}) rotate({rot}) scale({f(R * land_scale)})" fill="{IVORY}" stroke="{IVORY}" stroke-width=".02" stroke-linejoin="round"><path d="{d}"/></g>')
    if dot:
        o.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(max(1.1, R * .07))}" fill="{IVORY}"/>')
    o.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(R - rim_w / 2)}" fill="none" stroke="{CLAY}" stroke-width="{f(rim_w)}"/>')
    return "".join(o)


def thumb(name, size=64, uid="t"):
    """filled picture on a 64 grid"""
    body = ""
    if name == "monopole":
        body = _disc(32, 32, 28, (.33, .66), 8, [(ai.LAND_A, 0), (ai.LAND_B, 0), (ai.LAND_C, 0)], 2.6, uid)
    elif name == "bipolar":
        # two discs touching at the equator; the north one has a dot at its centre, the south one too (both poles are centres)
        r = 15.2
        a = _disc(32 - r, 32, r, (.5,), 6, [(ai.LAND_A, 20)], 1.8, uid, .9)
        b = _disc(32 + r, 32, r, (.5,), 6, [(ai.LAND_B, 160)], 1.8, uid, .9)
        body = a + b
    elif name == "periodic":
        x0, y0, w, h = 5, 17, 54, 30
        cid = f"pc-{uid}"
        # a land shape crossing the right edge, repeated at the left (offset by one width): the wrap cue
        crossing = blob([(47, 23), (52, 20), (57, 22), (62, 20), (66, 24), (64, 29), (67, 34), (61, 38), (56, 36), (52, 39), (48, 34), (50, 29)])
        lone = blob([(13, 27), (18, 24), (23, 27), (28, 24), (32, 29), (30, 34), (27, 39), (21, 37), (17, 41), (12, 36), (15, 31)])
        lines = ""
        for i in range(1, 4):
            y = y0 + h * i / 4
            lines += f'<line x1="{x0}" y1="{f(y)}" x2="{x0 + w}" y2="{f(y)}" stroke="{IVORY}" stroke-opacity=".22" stroke-width="1"/>'
        for i in range(1, 6):
            x = x0 + w * i / 6
            lines += f'<line x1="{f(x)}" y1="{y0}" x2="{f(x)}" y2="{y0 + h}" stroke="{IVORY}" stroke-opacity=".22" stroke-width="1"/>'
        body = (f'<defs><clipPath id="{cid}"><rect x="{x0}" y="{y0}" width="{w}" height="{h}" rx="2"/></clipPath></defs>'
                f'<rect x="{x0}" y="{y0}" width="{w}" height="{h}" rx="2" fill="{DISC}"/>{lines}'
                f'<g clip-path="url(#{cid})" fill="{IVORY}"><path d="{crossing}"/><path d="{crossing}" transform="translate({-w} 0)"/><path d="{lone}"/></g>'
                # top and bottom edges solid, left and right dashed: the sides are where it wraps
                f'<path d="M{x0 + 2} {y0}H{x0 + w - 2}M{x0 + 2} {y0 + h}H{x0 + w - 2}" stroke="{CLAY}" stroke-width="2.4" stroke-linecap="round" fill="none"/>'
                f'<path d="M{x0} {y0 + 3}V{y0 + h - 3}M{x0 + w} {y0 + 3}V{y0 + h - 3}" stroke="{CLAY}" stroke-width="2.4" stroke-dasharray="3 3" fill="none"/>'
                f'<path d="M3 32l-0 0" stroke="none"/>')
    elif name == "plane":
        mid, gid = f"pm-{uid}", f"pg-{uid}"
        lines = ""
        for i in range(-4, 5):
            p = 32 + i * 8
            lines += f'<line x1="{p}" y1="0" x2="{p}" y2="64" stroke="{IVORY}" stroke-width="1"/><line x1="0" y1="{p}" x2="64" y2="{p}" stroke="{IVORY}" stroke-width="1"/>'
        body = (f'<defs><radialGradient id="{gid}"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset=".55" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'
                f'<mask id="{mid}"><rect width="64" height="64" fill="url(#{gid})"/></mask></defs>'
                f'<g mask="url(#{mid})" opacity=".42">{lines}</g>'
                + _disc(32, 32, 15, (.5,), 6, [(ai.LAND_A, 0), (ai.LAND_B, 0)], 1.8, uid, .85)
                # the rim of the known region is drawn as dashes, not a wall: the plane goes on
                + f'<circle cx="32" cy="32" r="15" fill="none" stroke="{DISC}" stroke-width="2.2"/><circle cx="32" cy="32" r="14.1" fill="none" stroke="{CLAY}" stroke-width="1.8" stroke-dasharray="2.4 2.4"/>')
    return f'<svg class="fm-thumb" width="{size}" height="{size}" viewBox="0 0 64 64" aria-hidden="true" focusable="false">{body}</svg>'


def icon(name, size=24):
    """24 px line icon, stroke currentColor (the app's icon style)"""
    a = 'fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"'
    body = ""
    if name == "monopole":
        body = '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r=".9" fill="currentColor" stroke="none"/>'
    elif name == "bipolar":
        body = '<circle cx="6.8" cy="12" r="5.2"/><circle cx="17.2" cy="12" r="5.2"/><circle cx="6.8" cy="12" r=".8" fill="currentColor" stroke="none"/><circle cx="17.2" cy="12" r=".8" fill="currentColor" stroke="none"/>'
    elif name == "periodic":
        body = ('<path d="M4 7.5h16M4 16.5h16"/><path d="M3 8.5v7M21 8.5v7" stroke-dasharray="1.6 2.2"/><path d="M9 7.5v9M15 7.5v9" stroke-opacity=".55" stroke-width="1.25"/>')
    elif name == "plane":
        body = ('<circle cx="12" cy="12" r="3.6" stroke-dasharray="2 2"/><path d="M9.5 2v5M14.5 2v5M9.5 17v5M14.5 17v5M2 9.5h5M2 14.5h5M17 9.5h5M17 14.5h5" stroke-opacity=".7"/>')
    return f'<svg class="fm-icon" viewBox="0 0 24 24" width="{size}" height="{size}" {a} aria-hidden="true" focusable="false">{body}</svg>'


if __name__ == "__main__":
    print(thumb("monopole")[:80])
