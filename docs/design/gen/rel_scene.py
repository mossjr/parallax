"""Demo 10, "Relative to...": the stage drawings.  A small orthographic 3D engine (camera, rings, arcs, shaded balls, Earth with land) and one
function per frame.  Everything is computed from rel.py (layout samples; Karan's core and Siddharth's oracle decide the real figures).

Rules the drawings follow (see the notes on the page):
  - angles are always true; sizes and distances are schematic unless the page says TRUE SCALE, and a chip says which
  - every arc has a name and a value in words (never colour alone); Earth angles are ivory, Moon angles silver, Sun and noon angles gold
  - the far side of a ring is drawn faint and under the ball, the near side crisp and over it
"""
import math
import os
import random

import numpy as np

import disc_scale_page as ds
import geo
import rel
import sunmath

HERE = os.path.dirname(os.path.abspath(__file__))
LAND = geo.load_land(os.path.join(HERE, "land110.json"))
D2R = math.pi / 180
IVORY, GOLD, STEEL, CLAY, INK, SILVER = "#F3EEE2", "#F2C56E", "#8DB6DD", "#E39A68", "#07090D", "#C3CBD8"
FONT = 'font-family="Geist, sans-serif"'
Z0 = np.zeros(3)
EX = np.array([1.0, 0, 0])
EY = np.array([0, 1.0, 0])
EZ = np.array([0, 0, 1.0])
uid = ds.uid
XMIN, XMAX = 8, 100000                # a label chip is kept inside the stage: rel_frames.area() sets XMAX per scene
K_EQ = 2 / math.pi                    # the shared Disc scale default (the Equator, D58)
R_DISC = K_EQ * 20015.0               # the disc's rim radius on that scale, km
LIT_KM = 14153.0 * K_EQ
SUN_H_FLAT = 4828.0                   # the flat Sun's stated height in the app (3,000 miles)
SUN_W_FLAT = 51.5


# ------------------------------------------------------------------ small svg helpers
def f1(x):
    return f"{x:.1f}"


def txt(x, y, s, size=12, anchor="start", col=IVORY, op=.92, weight=None):
    w = f' font-weight="{weight}"' if weight else ""
    return f'<text x="{f1(x)}" y="{f1(y)}" fill="{col}" fill-opacity="{op}" font-size="{size}" text-anchor="{anchor}"{w} {FONT}>{s}</text>'


def tag(x, y, name, val=None, col=IVORY, anchor="start", sub=None, size=12, dashed=False):
    """a label chip: name (regular) and value (semibold) on one line, an optional second line; x,y is the chip's anchor edge at mid-height"""
    n1 = len(name) + (len(val) + 1 if val else 0)
    n2 = len(sub) if sub else 0
    wd = 0.56 * size * max(n1, n2) + 22
    ht = (2 * size + 4) if not sub else (3 * size + 8)
    x0 = x if anchor == "start" else (x - wd if anchor == "end" else x - wd / 2)
    x0 = max(XMIN, min(x0, XMAX - wd))
    y0 = y - ht / 2
    da = ' stroke-dasharray="3 3"' if dashed else ""
    s = f'<rect x="{f1(x0)}" y="{f1(y0)}" width="{f1(wd)}" height="{f1(ht)}" rx="{min(ht / 2, 14):.0f}" fill="{INK}" fill-opacity=".84" stroke="{col}" stroke-opacity=".7"{da}/>'
    ty = y0 + (ht / 2 + size * .36 if not sub else 8 + size)
    t = f'<text x="{f1(x0 + 11)}" y="{f1(ty)}" fill="{IVORY}" font-size="{size}" {FONT}>{name}'
    if val:
        t += f'<tspan font-weight="600" dx="5" fill="{col}">{val}</tspan>'
    t += "</text>"
    if sub:
        t += f'<text x="{f1(x0 + 11)}" y="{f1(ty + size + 4)}" fill="{IVORY}" fill-opacity=".72" font-size="{size}" {FONT}>{sub}</text>'
    return s + t


def line(x1, y1, x2, y2, col=IVORY, w=1.2, dash="", op=.7):
    da = f' stroke-dasharray="{dash}"' if dash else ""
    return f'<path d="M{f1(x1)} {f1(y1)}L{f1(x2)} {f1(y2)}" stroke="{col}" stroke-width="{w}" stroke-opacity="{op}" fill="none"{da}/>'


def pathd(pts):
    return "M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in pts)


def dot(x, y, r, fill=IVORY, stroke=INK, sw=1, op=1):
    return f'<circle cx="{f1(x)}" cy="{f1(y)}" r="{r}" fill="{fill}" fill-opacity="{op}" stroke="{stroke}" stroke-width="{sw}"/>'


def star4(x, y, r, col=IVORY):
    return f'<path d="M{f1(x)} {f1(y - r)}L{f1(x + r * .28)} {f1(y - r * .28)}L{f1(x + r)} {f1(y)}L{f1(x + r * .28)} {f1(y + r * .28)}L{f1(x)} {f1(y + r)}L{f1(x - r * .28)} {f1(y + r * .28)}L{f1(x - r)} {f1(y)}L{f1(x - r * .28)} {f1(y - r * .28)}Z" fill="{col}"/>'


def sun_glyph(x, y, r, i):
    return (f'<defs><radialGradient id="{i}"><stop offset="0" stop-color="{GOLD}" stop-opacity=".9"/><stop offset=".35" stop-color="{GOLD}" stop-opacity=".35"/><stop offset="1" stop-color="{GOLD}" stop-opacity="0"/></radialGradient></defs>'
            f'<circle cx="{f1(x)}" cy="{f1(y)}" r="{f1(r * 3)}" fill="url(#{i})"/><circle cx="{f1(x)}" cy="{f1(y)}" r="{f1(r)}" fill="{GOLD}" stroke="{INK}" stroke-width="1.2"/>')


def backdrop(W, H, n=70, seed=3, xmax=None):
    rnd = random.Random(seed)
    xmax = xmax or W
    return "".join(f'<circle cx="{rnd.uniform(8, xmax - 8):.0f}" cy="{rnd.uniform(8, H - 8):.0f}" r="{rnd.choice([.6, .8, 1.0, 1.3]):.1f}" fill="{IVORY}" fill-opacity="{rnd.uniform(.12, .42):.2f}"/>' for _ in range(n))


# ------------------------------------------------------------------ the engine
class Cam:
    """orthographic camera looking at the origin from azimuth yaw and elevation pitch (degrees); k pixels per world unit"""

    def __init__(s, yaw, pitch, k, cx, cy):
        a, p = yaw * D2R, pitch * D2R
        s.d = np.array([math.cos(p) * math.cos(a), math.cos(p) * math.sin(a), math.sin(p)])
        s.r = np.array([-math.sin(a), math.cos(a), 0.0])
        s.u = np.array([-math.sin(p) * math.cos(a), -math.sin(p) * math.sin(a), math.cos(p)])
        s.k, s.cx, s.cy = k, cx, cy

    def xy(s, P):
        return (s.cx + s.k * float(P @ s.r), s.cy - s.k * float(P @ s.u))

    def z(s, P):
        return float(P @ s.d)


def circ(c, u, v, r, a0=0.0, a1=360.0, n=120):
    ts = np.linspace(a0 * D2R, a1 * D2R, n)
    return [c + r * (math.cos(t) * u + math.sin(t) * v) for t in ts]


def runs(cam, pts, zref):
    back, front, cur, curf = [], [], [], None
    for P in pts:
        f = cam.z(P) >= zref
        if curf is None or f == curf:
            cur.append(cam.xy(P))
        else:
            cur.append(cam.xy(P))
            (front if curf else back).append(cur)
            cur = [cam.xy(P)]
        curf = f
    if cur:
        (front if curf else back).append(cur)
    return back, front


def ring(cam, c, u, v, r, col=IVORY, w=1.4, dash="", op=1.0, backop=.3, a0=0.0, a1=360.0, zref=None):
    """returns (back_svg, front_svg): draw back, then the ball, then front"""
    pts = circ(c, u, v, r, a0, a1)
    zr = cam.z(c) if zref is None else zref
    b, f = runs(cam, pts, zr)
    da = f' stroke-dasharray="{dash}"' if dash else ""

    def mk(rs, o):
        return "".join(f'<path d="{pathd(p)}" fill="none" stroke="{col}" stroke-width="{w}" stroke-opacity="{o}"{da}/>' for p in rs if len(p) > 1)
    return mk(b, op * backop), mk(f, op)


def poly_fill(cam, pts, fill, op=.05):
    return f'<path d="{pathd([cam.xy(P) for P in pts])}Z" fill="{fill}" fill-opacity="{op}"/>'


def arcpts(c, a, b, r, n=28):
    a, b = rel.norm(a), rel.norm(b)
    th = math.acos(max(-1.0, min(1.0, float(a @ b))))
    if th < 1e-6:
        return [c + r * a]
    return [c + r * (math.sin((1 - t) * th) / math.sin(th) * a + math.sin(t * th) / math.sin(th) * b) for t in np.linspace(0, 1, n)]


def arc(cam, c, a, b, r, col=IVORY, w=2.2):
    """an angle arc between directions a and b about c; returns (svg, (x, y) of its middle)"""
    pts = arcpts(c, a, b, r)
    xy = [cam.xy(P) for P in pts]
    mid = xy[len(xy) // 2]
    return f'<path d="{pathd(xy)}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linecap="round"/>', mid


def ball(cam, c, r, light, i, lit="#DDE6F0", dark="#0B1320"):
    x, y = cam.xy(c)
    rp = r * cam.k
    lx, ly, lz = float(light @ cam.r), -float(light @ cam.u), float(light @ cam.d)
    fx, fy = .5 + .30 * lx, .5 + .30 * ly
    lit2 = lit if lz > -.2 else dark
    return (f'<defs><radialGradient id="{i}" cx=".5" cy=".5" r=".72" fx="{fx:.2f}" fy="{fy:.2f}"><stop offset="0" stop-color="{lit2}"/><stop offset="1" stop-color="{dark}"/></radialGradient></defs>'
            f'<circle cx="{f1(x)}" cy="{f1(y)}" r="{f1(rp)}" fill="url(#{i})" stroke="{IVORY}" stroke-opacity=".3" stroke-width="1"/>'), (x, y, rp)


def earth(cam, c, r, M, light, i, grat=True, land=True):
    """Earth with land (coastlines and shading), oriented by M (body -> world)"""
    x, y = cam.xy(c)
    rp = r * cam.k
    o = geo.Ortho(0, 0, rp, x, y)
    o.u, o.v, o.w = M.T @ cam.r, M.T @ cam.u, M.T @ cam.d
    lx, ly, lz = float(light @ cam.r), -float(light @ cam.u), float(light @ cam.d)
    s = (f'<defs><radialGradient id="{i}o" cx=".5" cy=".5" r=".72" fx="{.5 + .3 * lx:.2f}" fy="{.5 + .3 * ly:.2f}"><stop offset="0" stop-color="#2F6AA3"/><stop offset="1" stop-color="#0A1A2E"/></radialGradient>'
         f'<radialGradient id="{i}s" cx=".5" cy=".5" r=".75" fx="{.5 + .32 * lx:.2f}" fy="{.5 + .32 * ly:.2f}"><stop offset=".35" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="{.72 if lz > 0 else .85}"/></radialGradient></defs>'
         f'<circle cx="{f1(x)}" cy="{f1(y)}" r="{f1(rp)}" fill="url(#{i}o)"/>')
    if land:
        s += f'<path d="{geo.land_paths_ortho(LAND, o, 3 if rp > 40 else 6)}" fill="#6C8FB4" fill-opacity=".95"/>'
    if grat and rp > 30:
        s += f'<path d="{geo.graticule_ortho(o, 30, 30)}" fill="none" stroke="{IVORY}" stroke-opacity=".14" stroke-width=".8"/>'
    s += f'<circle cx="{f1(x)}" cy="{f1(y)}" r="{f1(rp)}" fill="url(#{i}s)"/><circle cx="{f1(x)}" cy="{f1(y)}" r="{f1(rp)}" fill="none" stroke="{IVORY}" stroke-opacity=".35" stroke-width="1"/>'
    return s, o


MARIA = [(-16, 35, 12), (18, 28, 9), (31, 9, 9), (59, 17, 5), (-55, 15, 16), (-23, -21, 6)]    # drawing positions only (original art): lon, lat, size in px per 100 px


def moon_ball(cam, c, r, Mm, light, i):
    s, (x, y, rp) = ball(cam, c, r, light, i, "#E4E1D8", "#25272C")
    for lo, la, sz in MARIA:
        p = np.array([math.cos(la * D2R) * math.cos(lo * D2R), math.cos(la * D2R) * math.sin(lo * D2R), math.sin(la * D2R)])
        w = Mm @ p
        zz = float(w @ cam.d)
        if zz > .12:
            px, py = cam.xy(c + r * w)
            rr = rp * sz / 100 * 2.2
            s += f'<ellipse cx="{f1(px)}" cy="{f1(py)}" rx="{f1(rr * max(.3, zz))}" ry="{f1(rr)}" transform="rotate({math.degrees(math.atan2(py - y, px - x)) + 90:.0f} {f1(px)} {f1(py)})" fill="#4A4C52" fill-opacity=".6"/>'
    return s, (x, y, rp)


def sphere_stars(cam, R, n, seed, op_front=.85, op_back=.3):
    rnd = random.Random(seed)
    out = []
    for _ in range(n):
        v = np.array([rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)])
        v = R * v / np.linalg.norm(v)
        x, y = cam.xy(v)
        f = cam.z(v) >= 0
        r = rnd.choice([.8, 1.0, 1.2, 1.6])
        out.append((f, f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{IVORY}" fill-opacity="{(op_front if f else op_back) * rnd.uniform(.5, 1):.2f}"/>'))
    return "".join(s for f, s in out if not f), "".join(s for f, s in out if f)


def ecl_ring(cam, R, **kw):
    return ring(cam, Z0, EX, EY, R, **kw)


def eq_ring(cam, R, **kw):
    return ring(cam, Z0, EX, rel.eq_to_ecl([0, 1, 0]), R, **kw)


