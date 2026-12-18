"""Parallax app icons: favicon, touch icon, PWA icons and the share image, all drawn from our flat-disc model icon.

The disc is the same drawing as the model bead's flat icon (gen/model_icons.py): a north-pole-centred azimuthal map, our own, with simple land shapes.
It is NOT the United Nations emblem: no olive branches, no wreath, nothing around the rim. The colours are the flat model's own: Clay rim, Ivory land, Ink ground.

Three levels of detail, so it stays legible at every size:
  L  (96 px and up): rim, two latitude rings, eight meridians, a pole dot, three land shapes.
  M  (24 to 64 px): a bolder rim, one ring, four meridians, two land shapes.
  S  (16 px): the boldest rim, no rings, two larger land shapes, a faint cross.

Writes: ../../../public/favicon.svg, and the source drawings in ../assets/app-icon/ (the PNGs and favicon.ico are exported from them in a browser; see ../APP-ICONS.md).
"""
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'assets', 'app-icon')
PUBLIC = os.path.join(HERE, '..', '..', '..', 'public')

INK950 = '#07090D'
INK900 = '#0C0F16'
DISC = '#131A27'
IVORY = '#F3EEE2'
IVORY3 = '#C4BFB2'
IVORY5 = '#8F8B80'
CLAY = '#E39A68'
STEEL = '#8DB6DD'


def f(x):
    return f'{x:.2f}'.rstrip('0').rstrip('.')


def smooth(pts):
    """a closed smooth curve through polar points (angle in degrees clockwise from up, radius as a fraction of the disc radius), as an SVG path in units of the disc radius (centre 0, 0).
    Catmull-Rom turned into cubic Beziers, so a land shape is rounded and organic, not a polygon."""
    xy = []
    for a, r in pts:
        t = math.radians(a - 90)
        xy.append((r * math.cos(t), r * math.sin(t)))
    n = len(xy)
    d = f'M{f(xy[0][0])} {f(xy[0][1])}'
    k = 1.0 / 7.0
    for i in range(n):
        p0, p1, p2, p3 = xy[(i - 1) % n], xy[i], xy[(i + 1) % n], xy[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k)
        c2 = (p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k)
        d += f'C{f(c1[0])} {f(c1[1])} {f(c2[0])} {f(c2[1])} {f(p2[0])} {f(p2[1])}'
    return d + 'Z'


# Three lands on a north-pole map, none of them copied from a real coastline and not spaced evenly (three equal blobs 120 degrees apart read as a hazard sign).
# A: a broad mass with a bay in its outer edge, top right. B: a long one sweeping round the lower left, with a tail. C: a small island near the pole, top left.
LAND_A = smooth([(16, .48), (24, .62), (32, .72), (40, .66), (48, .80), (57, .74), (64, .68), (72, .81), (82, .76), (90, .70), (100, .74), (110, .60), (116, .48), (104, .43), (88, .40), (70, .42), (52, .38), (34, .41)])
LAND_B = smooth([(194, .44), (202, .58), (210, .70), (218, .66), (226, .80), (236, .74), (246, .70), (254, .80), (264, .78), (274, .70), (284, .72), (294, .58), (298, .48), (284, .44), (266, .41), (246, .42), (226, .38), (208, .40)])
LAND_C = smooth([(336, .50), (342, .60), (350, .66), (358, .60), (360, .52), (354, .42), (346, .44), (340, .38)])
# for 16 px: two larger, simpler lands pushed toward the rim so each is at least 3 px thick
LAND_A_S = smooth([(14, .46), (36, .76), (66, .84), (96, .76), (118, .50), (90, .30), (60, .34), (34, .30)])
LAND_B_S = smooth([(196, .44), (220, .80), (250, .84), (284, .72), (294, .48), (264, .34), (234, .32)])

TIERS = {
    #       rim,  rings (radius, width, opacity), spokes (n, width, opacity), pole dot, lands, land grow stroke
    'L': dict(rim=.09, rings=[(.33, .022, .22), (.66, .022, .22)], spokes=(8, .02, .20), pole=.04, lands=[LAND_A, LAND_B, LAND_C], grow=.012),
    'M': dict(rim=.13, rings=[(.5, .05, .30)], spokes=(4, .05, .30), pole=0, lands=[LAND_A, LAND_B], grow=.025),
    'S': dict(rim=.26, rings=[], spokes=(4, .09, .26), pole=0, lands=[LAND_A_S, LAND_B_S], grow=.03),
}


def disc(cx, cy, R, tier, fill=DISC, extra=''):
    """the flat disc, outer radius R (rim included), centre (cx, cy)"""
    t = TIERS[tier]
    rim = t['rim'] * R
    o = [f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(R)}" fill="{fill}"{extra}/>']
    n, sw, so = t['spokes']
    for k in range(n):
        a = math.radians(k * 360.0 / n - 90)
        r1 = R - rim
        o.append(f'<line x1="{f(cx)}" y1="{f(cy)}" x2="{f(cx + r1 * math.cos(a))}" y2="{f(cy + r1 * math.sin(a))}" stroke="{IVORY}" stroke-opacity="{so}" stroke-width="{f(sw * R)}" stroke-linecap="round"/>')
    for rr, w, op in t['rings']:
        o.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(rr * R)}" fill="none" stroke="{IVORY}" stroke-opacity="{op}" stroke-width="{f(w * R)}"/>')
    lands = ''.join(f'<path d="{d}"/>' for d in t['lands'])
    o.append(f'<g transform="translate({f(cx)} {f(cy)}) scale({f(R)})" fill="{IVORY}" stroke="{IVORY}" stroke-width="{t["grow"]}" stroke-linejoin="round">{lands}</g>')
    if t['pole']:
        o.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(t["pole"] * R)}" fill="{IVORY}"/>')
    o.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(R - rim / 2)}" fill="none" stroke="{CLAY}" stroke-width="{f(rim)}"/>')
    return ''.join(o)


def svg(size, body, extra=''):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}" {extra}>{body}</svg>\n'


# ---- the drawings -----------------------------------------------------------------------------------------------------
def icon_any(size=512):
    """purpose 'any': a rounded tile, transparent corners"""
    r = size * 0.2
    return svg(size, f'<rect width="{size}" height="{size}" rx="{f(r)}" fill="{INK900}"/>' + disc(size / 2, size / 2, size * 0.385, 'L'), 'role="img" aria-label="Parallax"')


def icon_square(size=512):
    """apple-touch-icon: full bleed, no transparency (iOS rounds the corners itself)"""
    return svg(size, f'<rect width="{size}" height="{size}" fill="{INK900}"/>' + disc(size / 2, size / 2, size * 0.385, 'L'), 'role="img" aria-label="Parallax"')


def icon_maskable(size=512):
    """full bleed; the whole disc, rim included, sits inside the safe zone (a circle of 40% of the width in radius)"""
    return svg(size, f'<rect width="{size}" height="{size}" fill="{INK900}"/>' + disc(size / 2, size / 2, size * 0.385, 'L'), 'role="img" aria-label="Parallax"')


def icon_small(px, tier):
    """a favicon size: the disc alone on a transparent ground, filling the canvas"""
    c = px / 2.0
    return svg(px, disc(c, c, c - 0.25, tier, INK900))


def favicon_svg():
    """one scalable favicon: the small drawing on a 32 grid. Dark ground disc; in a dark browser theme a thin pale line round the edge separates it from a dark tab strip."""
    body = ('<style>.edge{fill:none;stroke:none}@media (prefers-color-scheme:dark){.edge{stroke:' + IVORY3 + ';stroke-opacity:.35;stroke-width:.6}}</style>'
            + disc(16, 16, 15.5, 'S', INK900) + '<circle class="edge" cx="16" cy="16" r="15.8"/>')
    return svg(32, body, 'role="img" aria-label="Parallax"')


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as fh:
        fh.write(text)


def write_all():
    write(os.path.join(SRC, 'icon-any.svg'), icon_any())
    write(os.path.join(SRC, 'icon-apple.svg'), icon_square())
    write(os.path.join(SRC, 'icon-maskable.svg'), icon_maskable())
    for px, tier in ((16, 'S'), (32, 'M'), (48, 'M')):
        write(os.path.join(SRC, f'favicon-{px}.svg'), icon_small(px, tier))
    write(os.path.join(PUBLIC, 'favicon.svg'), favicon_svg())


if __name__ == '__main__':
    write_all()
    print('ok')
