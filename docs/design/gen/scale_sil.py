"""Demo 7, A sense of scale: original silhouettes, in metres, y up, base at 0, centred on x = 0.
Every shape here is drawn for this project from plain geometry. Nothing is traced from a photograph, a logo or another artist's drawing.
`sil(key)` returns SVG path markup in a coordinate system of metres (the caller applies scale(s, -s))."""
import math

IVO = '#C9C3B6'      # object fill: ivory, a little dimmed, so it reads on the ink but is not a model colour
DARK = '#0B0F17'     # cut-outs (windows, doors, gaps)
SNOW = '#EFEAE0'


def P(pts, fill=IVO, extra=''):
    d = 'M' + 'L'.join(f'{x:.3f},{y:.3f}' for x, y in pts) + 'Z'
    return f'<path d="{d}" fill="{fill}" {extra}/>'


def R(x0, y0, x1, y1, fill=IVO, extra=''):
    return P([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], fill, extra)


def E(cx, cy, rx, ry, fill=IVO, extra=''):
    return f'<ellipse cx="{cx:.3f}" cy="{cy:.3f}" rx="{rx:.3f}" ry="{ry:.3f}" fill="{fill}" {extra}/>'


def PATH(d, fill=IVO, extra=''):
    return f'<path d="{d}" fill="{fill}" {extra}/>'


# ---- 1 person, 1.75 m
def person():
    o = []
    o.append(PATH('M-.20,.90 L-.185,.05 Q-.185,0 -.13,0 L-.05,0 Q-.03,0 -.03,.05 L-.02,.90 Z'))                         # legs
    o.append(PATH('M.20,.90 L.185,.05 Q.185,0 .13,0 L.05,0 Q.03,0 .03,.05 L.02,.90 Z'))
    o.append(E(-.12, .03, .095, .035, '#a9a396'))                                                                         # shoes
    o.append(E(.12, .03, .095, .035, '#a9a396'))
    o.append(PATH('M-.215,.86 Q-.255,1.05 -.24,1.34 Q-.23,1.46 -.14,1.50 Q0,1.54 .14,1.50 Q.23,1.46 .24,1.34 Q.255,1.05 .215,.86 Z'))   # torso, waist to shoulders
    o.append(PATH('M-.20,1.45 Q-.30,1.44 -.315,1.30 L-.345,.86 Q-.35,.77 -.295,.77 Q-.25,.78 -.25,.87 L-.205,1.22 Z'))     # arms
    o.append(PATH('M.20,1.45 Q.30,1.44 .315,1.30 L.345,.86 Q.35,.77 .295,.77 Q.25,.78 .25,.87 L.205,1.22 Z'))
    o.append(R(-.048, 1.49, .048, 1.58))                                                                                  # neck
    o.append(E(0, 1.665, .094, .118))                                                                                     # head
    return ''.join(o)


# ---- 2 car, 4.5 m long, 1.45 m high (a family saloon: our drawing, no make or model)
def car():
    o = []
    o.append(PATH('M-2.25,.38 L-2.22,.78 Q-2.2,.9 -1.9,.92 L-1.2,.96 Q-.85,1.43 -.4,1.45 L.55,1.45 Q1.0,1.43 1.4,.98 L2.0,.9 Q2.25,.85 2.26,.6 L2.25,.38 Z'))
    o.append(PATH('M-1.02,.99 Q-.78,1.33 -.42,1.34 L-.05,1.34 L-.05,.99 Z M.08,.99 L.08,1.34 L.52,1.34 Q.88,1.31 1.2,.99 Z', DARK, 'opacity=".62"'))
    for cx in (-1.38, 1.4):
        o.append(f'<circle cx="{cx}" cy=".34" r=".35" fill="{DARK}"/><circle cx="{cx}" cy=".34" r=".17" fill="{IVO}" opacity=".7"/>')
    return ''.join(o)


# ---- 3 house, two storeys with a pitched roof, 8.2 m to the ridge
def house():
    o = [R(-4.8, 0, 4.8, 5.1), P([(-5.7, 5.0), (0, 8.2), (5.7, 5.0)]), R(2.6, 6.4, 3.4, 8.2)]
    for x in (-3.4, -.9, 2.3):
        o.append(R(x, 3.0, x + 1.3, 4.3, DARK, 'opacity=".6"'))
    for x in (-3.4, 2.3):
        o.append(R(x, .9, x + 1.3, 2.2, DARK, 'opacity=".6"'))
    o.append(R(-.9, 0, .3, 2.3, DARK, 'opacity=".6"'))
    return ''.join(o)


# ---- 3 a double-decker bus, 4.42 m high, about 11 m long (a generic two-deck bus: our drawing, no operator, livery or model)
def bus():
    o = [PATH('M-5.5,.55 L-5.5,4.05 Q-5.5,4.42 -5.1,4.42 L4.7,4.42 Q5.5,4.42 5.55,3.9 L5.55,.7 Q5.55,.45 5.3,.45 L-5.25,.45 Q-5.5,.45 -5.5,.55 Z')]
    for x in (-4.6, -3.1, -1.6, -.1, 1.4, 2.9):                      # upper deck windows
        o.append(R(x, 3.05, x + 1.3, 3.95, DARK, 'opacity=".6"'))
    o.append(R(4.3, 3.05, 5.3, 3.95, DARK, 'opacity=".6"'))
    for x in (-4.6, -3.1, -1.6, -.1):                                # lower deck windows
        o.append(R(x, 1.45, x + 1.3, 2.35, DARK, 'opacity=".6"'))
    o.append(R(1.6, .65, 2.7, 2.35, DARK, 'opacity=".6"'))           # door
    o.append(R(4.1, 1.45, 5.3, 2.35, DARK, 'opacity=".6"'))          # driver's window
    o.append(R(-5.5, 2.6, 5.55, 2.72, DARK, 'opacity=".35"'))        # the band between the decks
    for cx in (-3.5, 3.4):
        o.append(f'<circle cx="{cx}" cy=".5" r=".5" fill="{DARK}"/><circle cx="{cx}" cy=".5" r=".24" fill="{IVO}" opacity=".7"/>')
    return ''.join(o)


# ---- 4 a tall conifer, 115.9 m (a coast redwood; our own outline, not a survey of any one tree)
def tree():
    o = [P([(-2.6, 0), (2.6, 0), (1.3, 70), (-1.3, 70)])]
    pts_l, pts_r = [], []
    n = 17
    for i in range(n):
        y0 = 22 + i * 5.6
        y1 = y0 + 5.6
        w = 15.5 * (1 - (y0 - 22) / 98) ** 1.15 + 1.2
        jag = 1.0 + .35 * math.sin(i * 2.3)
        pts_l += [(-w * jag, y0), (-w * .45, y1 - 1.4)]
        pts_r += [(w * (1.0 + .35 * math.sin(i * 1.7 + 1)), y0), (w * .45, y1 - 1.4)]
    pts = pts_l + [(0, 115.9)] + list(reversed(pts_r))
    o.append(P(pts))
    return ''.join(o)


# ---- 5 a colossal robed figure with a raised torch on a stepped pedestal, 93 m to the torch tip
def statue():
    o = []
    o.append(R(-19, 0, 19, 6))
    o.append(R(-14.5, 6, 14.5, 14))
    o.append(R(-11, 14, 11, 44))
    o.append(R(-13, 44, 13, 47))
    o.append(P([(-8, 47), (8.2, 47), (7.2, 58), (6.8, 70), (4.6, 76), (3.2, 79), (-3.2, 79), (-4.6, 74), (-6.4, 62)]))   # robe
    o.append(P([(-4.4, 69), (-6.9, 72), (-9.6, 86.4), (-8.3, 89.2), (-6.7, 89.2), (-6.2, 86), (-3.6, 75)]))            # raised arm
    o.append(R(-10.2, 87.4, -5.8, 89.6, DARK, 'opacity=".55"'))
    o.append(P([(-10.0, 89.4), (-6.0, 89.4), (-8.0, 93.0)]))                                                           # flame
    o.append(R(4.4, 65, 8.4, 72.5, DARK, 'opacity=".5"'))                                                             # tablet
    o.append(E(0, 82.3, 3.5, 3.9))                                                                                     # head
    for a in (20, 50, 80, 110, 140, 165):                                                                              # crown
        r = math.radians(a)
        bx, by = 3.4 * math.cos(r), 82.6 + 3.7 * math.sin(r)
        o.append(P([(bx - .7 * math.sin(r), by + .7 * math.cos(r)), (bx + .7 * math.sin(r), by - .7 * math.cos(r)), (bx + 4.6 * math.cos(r), by + 4.6 * math.sin(r))]))
    return ''.join(o)


# ---- 6 a wrought-iron lattice tower, 330 m (an outline: the lattice is shown as three platforms and a cut-away arch)
def lattice_tower():
    cp = [(0, 62), (30, 47), (57, 37), (90, 28.5), (115, 22.5), (160, 15.5), (200, 11.5), (276, 7.0), (300, 3.4), (330, .3)]

    def w(y):
        for (y0, w0), (y1, w1) in zip(cp, cp[1:]):
            if y0 <= y <= y1:
                t = (y - y0) / (y1 - y0)
                t = t * t * (3 - 2 * t) * .5 + t * .5
                return w0 + (w1 - w0) * t
        return .3
    ys = [i * 5 for i in range(0, 67)]
    L = [(-w(y), y) for y in ys]
    Rr = [(w(y), y) for y in reversed(ys)]
    o = [P(L + Rr)]
    o.append(PATH('M-27,0 Q-27,40 0,44 Q27,40 27,0 Z', DARK, 'opacity=".85"'))
    for y in range(62, 270, 22):                                   # cross-bracing, hinted as thin dark bands
        o.append(R(-w(y) + 1.6, y, w(y) - 1.6, y + 1.5, DARK, 'opacity=".32"'))
    for y, half, t in ((57, 41, 6), (115, 27, 4.5), (276, 10.5, 4)):
        o.append(R(-half, y - t / 2, half, y + t / 2, IVO))
    return ''.join(o)


# ---- 7 a tall stepped tower with a needle, 828 m: tiers that set back as it rises (our own simplified outline)
def tower():
    tiers = [(0, 38), (150, 31), (260, 26), (370, 21), (470, 16.5), (560, 12.5), (610, 8)]
    pts_r = []
    for i, (y, hw) in enumerate(tiers):
        y_next = tiers[i + 1][0] if i + 1 < len(tiers) else 828
        if i + 1 < len(tiers):
            pts_r += [(hw, y), (hw, y_next)]
        else:
            pts_r += [(hw, y)]
    right = pts_r
    left = [(-x, y) for x, y in reversed(right)]
    needle = [(3.4, 610), (.35, 828), (-.35, 828), (-3.4, 610)]
    o = [P(right + [(0, 610)] + left)]
    o.append(P(needle))
    # shaded face: the left half a little darker, to show the three-lobed plan
    o.append(P([(0, 0), (0, 610), (-38, 150 * 0), ], DARK, 'opacity="0"'))
    return ''.join(o)


# ---- 8 a mountain, 8,849 m (a schematic outline on a no-topography Earth; not a survey)
EVEREST = [(-12.5, 0), (-10.0, .8), (-8.0, 1.9), (-6.3, 3.0), (-5.0, 4.4), (-4.0, 5.3), (-3.0, 6.4), (-2.1, 7.3), (-1.3, 7.9), (-.6, 8.4), (-.15, 8.65), (.1, 8.849),
           (.45, 8.55), (1.0, 8.2), (1.7, 8.1), (2.3, 7.5), (3.0, 6.8), (4.0, 6.3), (4.9, 5.2), (6.0, 4.2), (7.4, 3.0), (9.0, 1.7), (11.0, .5), (12.8, 0)]


def mountain():
    pts = [(x * 1000, y * 1000) for x, y in EVEREST]
    zig = ' '.join(f'{20000 - i * 1700:.0f},{5350 + 380 * math.sin(i * 1.9) + 190 * (i % 2):.0f}' for i in range(0, 25))
    clip = f'<defs><clipPath id="snowclip"><polygon points="-20000,9600 20000,9600 {zig} -20000,5500"/></clipPath></defs>'
    right = [(x * 1000, y * 1000) for x, y in EVEREST if x >= 0.1]
    shade = P([(100, 8849)] + right[1:] + [(12800, 0), (-2600, 0)], '#000', 'opacity=".17"')
    return clip + P(pts, '#8F8B80') + P(pts, SNOW, 'clip-path="url(#snowclip)" opacity=".95"') + shade


# ---- markers: drawn at the size given (the caller scales them to a readable size and says so)
def airliner():
    """twin-aisle airliner, side view, 66 m long, nose to the right"""
    o = [PATH('M-33,3.2 L-27,-.2 L22,-3.2 Q31,-2.8 33.6,-.6 Q32,2.4 26,3.5 L-26,3.5 Z'),
         P([(-34, 3.1), (-27.5, 3.4), (-30.5, 16.4), (-34.2, 16.4)]),
         P([(-33, 2.6), (-21, 2.4), (-23, 3.7), (-33.5, 3.8)]),
         P([(-4, -1.2), (13, -2.4), (5, -3.2), (-6, -2.2)], '#a9a396'),
         E(6, -4.2, 4.6, 1.6, '#a9a396'),
         PATH('M20,.9 L29,.9', 'none', f'stroke="{DARK}" stroke-width=".7" stroke-dasharray="1.2 1"'),
         PATH('M-22,.5 L20,.5', 'none', f'stroke="{DARK}" stroke-width=".7" stroke-dasharray="1 1.2" opacity=".6"')]
    return ''.join(o)


def concorde():
    """a slim delta-wing supersonic airliner, side view, 61.7 m, nose to the right, nose drooped"""
    o = [PATH('M-30.8,1.8 L-26,-.8 L8,-1.9 L22,-1.7 Q29.5,-1.4 31,-.8 L27,-.2 L18,1.1 L-26,2.2 Z'),
         P([(-31, 2.0), (-24, 2.2), (-27, 12.2), (-31.2, 12.2)]),
         P([(-14, -1.5), (14, -2.6), (7, -3.3), (-17, -2.4)], '#a9a396'),
         P([(-20, -2.1), (-6, -2.2), (-8, -4.4), (-18, -3.6)], '#a9a396')]
    return ''.join(o)


def balloon():
    """a high-altitude balloon over a small capsule (drawn at marker size)"""
    o = [PATH('M0,30 Q-24,24 -26,-8 Q-27,-36 0,-44 Q27,-36 26,-8 Q24,24 0,30 Z', '#B9B3A5'),
         PATH('M0,30 L0,-44', 'none', f'stroke="{DARK}" stroke-width=".6" opacity=".35"'),
         R(-3, 31, 3, 36.5, '#9c968a'), R(-4.2, 36.5, 4.2, 44, IVO), R(-1.5, 41, 1.5, 42.5, DARK, 'opacity=".55"')]
    return ''.join(o)


def station():
    """a modular orbital station seen face-on: a long truss, four pairs of arrays and a cluster of modules (our schematic, not to scale)"""
    o = [R(-54, -.9, 54, .9)]
    for x in (-52, -38, 38, 52):
        o.append(R(x - 5.5, -18, x + 5.5, 18, '#7d93ab', 'opacity=".95"'))
        o.append(R(x - .5, -18, x + .5, 18, DARK, 'opacity=".4"'))
    o.append(R(-11, -4, 11, 4, IVO))
    o.append(R(-2.4, -7, 2.4, 7, '#a9a396'))
    o.append(R(-14, -2, -11, 2, '#a9a396'))
    o.append(R(11, -2, 14, 2, '#a9a396'))
    return ''.join(o)


FUNCS = dict(person=person, car=car, house=house, bus=bus, tree=tree, statue=statue, lattice=lattice_tower, tower=tower, mountain=mountain,
             airliner=airliner, concorde=concorde, balloon=balloon, station=station)


def sil(key):
    return FUNCS[key]()
