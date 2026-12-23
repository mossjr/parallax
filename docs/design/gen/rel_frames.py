"""Demo 10, "Relative to...": one drawing function per frame (the engine is in rel_scene.py, the figures in rel.py).
Phone scenes live in the box y 110 to 258 (below the frame strip, above the caption), desktop scenes in x 0 to 744, y 112 to 520.
Everything is a LAYOUT SAMPLE; angles are true, sizes and distances are schematic unless the scale is TRUE SCALE.
"""
from rel_scene import *          # noqa: F401,F403  (the engine and the shared names)
import rel_scene as _e
import flat_states_page as fs


def ring_pt(cam, c, u, v, r, key):
    """the front point of a ring that maximises key(x, y): where a label can be hung on it"""
    best, bp = None, None
    for t in range(0, 360, 2):
        P = c + r * (math.cos(t * D2R) * u + math.sin(t * D2R) * v)
        if cam.z(P) < cam.z(c):
            continue
        xy = cam.xy(P)
        s = key(*xy)
        if best is None or s > best:
            best, bp = s, xy
    return bp


def head(x, y, ang, size=10, col=IVORY):
    return (f'<path d="M{f1(x)} {f1(y)}L{f1(x - size * math.cos(ang - .5))} {f1(y - size * math.sin(ang - .5))}L{f1(x - size * math.cos(ang + .5))} {f1(y - size * math.sin(ang + .5))}Z" fill="{col}"/>')


def leader(x0, y0, x1, y1, col=IVORY):
    return line(x0, y0, x1, y1, col, 1, "", .6)


def area(g):
    """the part of the stage a scene may use: (width, height); also keeps label chips inside it"""
    aw = g["w"] - (360 if not g["phone"] else 0)
    _e.XMAX = aw - 8
    return aw, (g["h"] if not g["phone"] else 258)


# ------------------------------------------------------------------ the Earth-Moon close-up (a card, desktop only): why the Moon's tilt matters
def moon_closeup(g, d, x0, y0, w, h):
    st = rel.moon_state(d)
    sv = rel.sun_vec(d)
    phi = math.degrees(math.atan2(st["a"][1], st["a"][0]))
    cx, cy, k = x0 + w / 2, y0 + h / 2 + 22, 112
    cam = Cam(phi - 90, 13, k, cx, cy)
    cid = uid("cc")
    o = [f'<defs><clipPath id="{cid}"><rect x="{x0}" y="{y0}" width="{w}" height="{h}" rx="14"/></clipPath></defs>',
         f'<rect x="{x0}" y="{y0}" width="{w}" height="{h}" rx="14" fill="{INK}" fill-opacity=".88" stroke="{IVORY}" stroke-opacity=".28"/>',
         f'<g clip-path="url(#{cid})">']
    o.append(txt(x0 + 12, y0 + h - 12, "Close up, side-on", 12, "start", IVORY, .85))
    o.append(poly_fill(cam, circ(Z0, EX, EY, .72), IVORY, .08))
    b1, f1_ = ring(cam, Z0, EX, EY, .72, IVORY, 1.2, "", .75, .35)
    b2, f2_ = ring(cam, Z0, st["a"], st["b"], .72, SILVER, 1.4, "3 3", .95, .4)
    o += [b1, b2]
    es, _ = ball(cam, Z0, .17, -sv, uid("cb"), "#6C8FB4", "#0A1A2E")
    o.append(es)
    o += [f1_, f2_]
    mp = .72 * st["dir"]
    mb, _ = moon_ball(cam, mp, .06, rel.moon_M(d), -sv, uid("cm"))
    o.append(mb)
    for v in (st["a"], -st["a"]):
        x, y = cam.xy(.72 * v)
        o.append(f'<path d="M{f1(x)} {f1(y - 6)}L{f1(x + 6)} {f1(y)}L{f1(x)} {f1(y + 6)}L{f1(x - 6)} {f1(y)}Z" fill="{INK}" stroke="{SILVER}" stroke-width="1.6"/>')
    # the two axes, and the angle between them
    L = .98
    o.append(line(*cam.xy(Z0), *cam.xy(EZ * L), IVORY, 1.2, "4 4", .75))
    o.append(line(*cam.xy(Z0), *cam.xy(st["n"] * L), SILVER, 1.2, "4 4", .9))
    a_svg, mid = arc(cam, Z0, EZ, st["n"], L, SILVER, 2.0)
    o.append(a_svg)
    o.append(tag(x0 + w - 12, y0 + 30, "Orbit tilt", "5.14°", SILVER, "end"))
    o.append(leader(x0 + w - 12 - 108, y0 + 30, mid[0], mid[1], SILVER))
    xa, ya = cam.xy(.72 * st["a"])
    xd, yd = cam.xy(-.72 * st["a"])
    o.append(txt(xa, ya + 24, "Node", 12, "middle", SILVER, .9))
    o.append(txt(xd, yd + 24, "Node", 12, "middle", SILVER, .9))
    o.append("</g>")
    return "".join(o)


# ------------------------------------------------------------------ frame: the Sun (Sun and the orbit plane hold still)
def sun_scene(g, d, angles=("tilt",), moon=False, ecc=False):
    ph = g["phone"]
    aw, ah = area(g)
    if ph:
        cx, cy, k = 187, 190, 112
    elif moon:
        cx, cy, k = 290, 286, 160
    else:
        cx, cy, k = 372, 300, 224
    cam = Cam(165, 30, k, cx, cy)
    big = 1.35 if moon else 1.0
    er = (.10 if not ph else .115) * big
    mr = (.2 if not ph else .17) * big * (1.15 if moon else 1.0)
    lam = rel.earth_lon(d) * D2R
    E = np.array([math.cos(lam), math.sin(lam), 0.0])
    sv = rel.sun_vec(d)
    st = rel.moon_state(d)
    out = [backdrop(aw, ah, 60 if not ph else 26, 5)]
    out.append(poly_fill(cam, circ(Z0, EX, EY, 1.0), IVORY, .045))
    ob, of = ecl_ring(cam, 1.0, col=IVORY, w=1.4, op=.55, backop=.35)
    out += [ob, of]
    if ecc:
        e2 = rel.ECC * 20
        pts = []
        for t in np.linspace(0, 360, 181):
            th = (t - rel.PERI_LON) * D2R
            r = (1 - e2 * e2) / (1 + e2 * math.cos(th))
            pts.append(np.array([r * math.cos(t * D2R), r * math.sin(t * D2R), 0.0]))
        out.append(f'<path d="{pathd([cam.xy(P) for P in pts])}Z" fill="none" stroke="{CLAY}" stroke-width="1.6" stroke-dasharray="5 4" stroke-opacity=".9"/>')
    items = []
    sx, sy = cam.xy(Z0)
    items.append((0.0, sun_glyph(sx, sy, 15 if not ph else 10, uid("sg"))))
    seasons = [(0, "March equinox", "Mar"), (90, "June solstice", "Jun"), (180, "September equinox", "Sep"), (270, "December solstice", "Dec")]
    ghosts = []
    for lam_s, nm, short in seasons:
        Eg = np.array([math.cos((lam_s + 180) * D2R), math.sin((lam_s + 180) * D2R), 0.0])
        x, y = cam.xy(Eg)
        gr = .045 if not ph else .05
        gs = (f'<circle cx="{f1(x)}" cy="{f1(y)}" r="{f1(gr * k)}" fill="#14233A" stroke="{IVORY}" stroke-opacity=".6"/>'
              + line(*cam.xy(Eg - rel.N * gr * 1.9), *cam.xy(Eg + rel.N * gr * 1.9), IVORY, 1.3, "", .85))
        items.append((cam.z(Eg), gs))
        ghosts.append((x, y, nm if not (ph or moon) else short))
    ex, ey = cam.xy(E)
    ob_m, of_m = ring(cam, E, st["a"], st["b"], mr, SILVER, 1.3, "", .8, .35)
    ecl_plane = poly_fill(cam, circ(E, EX, EY, mr), IVORY, .07) if moon else ""
    es, _ = earth(cam, E, er, rel.body_M(d), -sv, uid("e"))
    axis = line(*cam.xy(E - rel.N * er * 1.7), *cam.xy(E + rel.N * er * 1.7), IVORY, 1.8, "", .95)
    mp = E + mr * st["dir"]
    mb, _ = moon_ball(cam, mp, (.032 if not ph else .036) * (1.5 if moon else 1), rel.moon_M(d), -sv, uid("m"))
    items.append((cam.z(E), ecl_plane + ob_m + es + axis + of_m))
    items.append((cam.z(mp), mb))
    for _z, s in sorted(items, key=lambda t: t[0]):
        out.append(s)
    for x, y, nm in ghosts:
        dx, dy = x - cx, y - cy
        n = math.hypot(dx, dy) or 1
        out.append(tag(x + dx / n * 20, y + dy / n * 16, nm, None, IVORY, "start" if dx >= 0 else "end"))
    out.append(tag(ex + er * k + 12, ey + 14, "Earth", None, IVORY, "start") if ph else tag(ex, ey + er * k + 22, "Earth", rel.date_text(d).rsplit(" ", 1)[0], IVORY, "middle"))
    out.append(tag(sx, sy - (15 if not ph else 10) - 24, "Sun", None, GOLD, "middle"))
    if "tilt" in angles:
        out.append(line(*cam.xy(E), *cam.xy(E + EZ * .36), IVORY, 1.3, "4 4", .8))
        out.append(line(*cam.xy(E + rel.N * er * 1.7), *cam.xy(E + rel.N * .42), IVORY, 1.3, "", .9))
        a_svg, mid = arc(cam, E, EZ, rel.N, .30)
        out.append(a_svg)
        tx, ty = (mid[0] + 40, mid[1] + 8) if not ph else (mid[0] + 22, mid[1] + 4)
        out.append(tag(tx, ty, "Axial tilt", "23.44°", IVORY, "start"))
        out.append(leader(tx, ty, mid[0] + 3, mid[1] + 3))
        pol = cam.xy(E + rel.N * .62)
        out.append(line(*cam.xy(E + rel.N * .42), *pol, IVORY, 1.2, "2 4", .7))
        out.append(star4(pol[0], pol[1], 6))
        out.append(tag(pol[0] - 12, pol[1] - 4, "Towards Polaris", None, IVORY, "end") if not ph else tag(pol[0], pol[1] - 22, "Polaris", None, IVORY, "middle"))
    if moon:
        for nm, v, sgn in (("Ascending node", st["a"], 1), ("Descending node", -st["a"], -1)):
            x, y = cam.xy(E + mr * v)
            out.append(f'<path d="M{f1(x)} {f1(y - 6)}L{f1(x + 6)} {f1(y)}L{f1(x)} {f1(y + 6)}L{f1(x - 6)} {f1(y)}Z" fill="{INK}" stroke="{SILVER}" stroke-width="1.6"/>')
            if not ph:
                out.append(txt(x + sgn * 10, y + 4, "Node", 12, "start" if sgn > 0 else "end", SILVER, .95))
        out.append(line(*cam.xy(E), *cam.xy(E + st["n"] * .36), SILVER, 1.3, "4 4", .9))
        out.append(line(*cam.xy(E), *cam.xy(E + EZ * .36), IVORY, 1.3, "4 4", .6))
        a_svg, mid = arc(cam, E, EZ, st["n"], .34, SILVER)
        out.append(a_svg)
        tx, ty = (mid[0] - 34, mid[1] - 46) if not ph else (mid[0] + 24, mid[1] - 20)
        out.append(tag(tx, ty, "Moon’s orbit tilt" if not ph else "Orbit tilt", "5.14°", SILVER, "end" if not ph else "start"))
        out.append(leader(tx, ty, mid[0], mid[1] - 3, SILVER))
    if moon and not ph:
        out.append(moon_closeup(g, d, 530, 116, 198, 190))
    if ecc:
        for nm, lon_p in (("Perihelion, early Jan", rel.PERI_LON), ("Aphelion, early Jul", rel.PERI_LON + 180)):
            e2 = rel.ECC * 20
            r = (1 - e2 * e2) / (1 + e2 * math.cos((lon_p - rel.PERI_LON) * D2R))
            P = np.array([r * math.cos(lon_p * D2R), r * math.sin(lon_p * D2R), 0.0])
            x, y = cam.xy(P)
            out.append(dot(x, y, 4.5, CLAY))
            if "Peri" in nm:
                out.append(tag(x + 6, y + 34, nm if not ph else nm.split(",")[0], None, CLAY, "start"))
            else:
                out.append(tag(x - 12, y - 16, nm if not ph else nm.split(",")[0], None, CLAY, "end"))
    return "".join(out)


# ------------------------------------------------------------------ frame: the Sun, TRUE SCALE
def true_scene(g, d):
    ph = g["phone"]
    aw, ah = area(g)
    cx, cy, k = (372, 300, 224) if not ph else (187, 190, 112)
    cam = Cam(165, 30, k, cx, cy)
    km_px = rel.AU_KM / k
    lam = rel.earth_lon(d) * D2R
    E = np.array([math.cos(lam), math.sin(lam), 0.0])
    out = [backdrop(aw, ah, 60 if not ph else 26, 5)]
    ob, of = ecl_ring(cam, 1.0, col=IVORY, w=1.2, op=.5, backop=.3)
    out += [ob, of]
    sx, sy = cam.xy(Z0)
    rs = rel.SUN_R_KM / km_px
    out.append(f'<circle cx="{f1(sx)}" cy="{f1(sy)}" r="{rs:.2f}" fill="{GOLD}"/>')
    ex, ey = cam.xy(E)
    out.append(f'<circle cx="{f1(ex)}" cy="{f1(ey)}" r="7" fill="none" stroke="{IVORY}" stroke-width="1.4" stroke-dasharray="2 2"/><circle cx="{f1(ex)}" cy="{f1(ey)}" r=".7" fill="{IVORY}"/>')
    out.append(tag(ex + 14, ey - 20, f"Earth: {rel.EARTH_R_KM * 2 / km_px:.2f} px wide", None, IVORY, "start") if not ph else tag(ex + 14, ey - 6, "Earth", None, IVORY, "start"))
    out.append(tag(sx, sy + 28, f"Sun: {rs * 2:.1f} px wide", None, GOLD, "middle") if not ph else tag(sx, sy - 22, "Sun", None, GOLD, "middle"))
    bar = 100 if not ph else 60
    mkm = bar * km_px / 1e6
    y0 = 470 if not ph else 244
    x0 = 40 if not ph else 20
    out.append(line(x0, y0, x0 + bar, y0, IVORY, 2, "", .95) + line(x0, y0 - 5, x0, y0 + 5, IVORY, 2, "", .95) + line(x0 + bar, y0 - 5, x0 + bar, y0 + 5, IVORY, 2, "", .95))
    out.append(txt(x0, y0 - 12, f"{mkm:.0f} million km", 12, "start"))
    return "".join(out)


# ------------------------------------------------------------------ frame: the stars (the sky holds still, Earth at the centre)
def stars_scene(g, d, angles=("tilt", "eqecl"), moon=False):
    ph = g["phone"]
    cx, cy, k = (372, 304, 176) if not ph else (187, 188, 70)
    cam = Cam(32, 22, k, cx, cy)
    area(g)
    sv = rel.sun_vec(d)
    st = rel.moon_state(d)
    out = []
    sb, sf = sphere_stars(cam, 1.0, 230 if not ph else 120, 11)
    out.append(sb)
    eb, ef = eq_ring(cam, 1.0, col=IVORY, w=1.4, dash="6 5", op=.75, backop=.3)
    cb, cf = ecl_ring(cam, 1.0, col=GOLD, w=2.0, op=.95, backop=.32)
    mb_, mf_ = ring(cam, Z0, st["a"], st["b"], 1.0, SILVER, 1.4, "3 4", .9, .3)
    out += [eb, cb, mb_]
    sun_back = cam.z(sv) < 0
    gl = sun_glyph(*cam.xy(sv), 9 if not ph else 7, uid("sg"))
    if sun_back:
        out.append(gl)
    es, _ = earth(cam, Z0, .17 if not ph else .2, rel.body_M(d), -sv, uid("e"))
    out.append(es)
    out.append(line(*cam.xy(-rel.N * .26), *cam.xy(rel.N * .26), IVORY, 1.8, "", .95))
    out += [ef, cf, mf_]
    if not sun_back:
        out.append(gl)
    mp = st["dir"]
    mbl, _ = moon_ball(cam, mp, .05 if not ph else .06, rel.moon_M(d), sv, uid("m"))
    out.append(mbl)
    out.append(sf)
    sxy, mxy = cam.xy(sv), cam.xy(mp)
    ncp, ecp = cam.xy(rel.N), cam.xy(EZ)
    out.append(line(*cam.xy(Z0), *ncp, IVORY, 1.2, "2 4", .6))
    out.append(star4(ncp[0], ncp[1], 6.5))
    out.append(dot(ecp[0], ecp[1], 3.5, GOLD))
    labs = []
    if "tilt" in angles:
        a_svg, mid = arc(cam, Z0, EZ, rel.N, 1.0, IVORY)
        out.append(a_svg)
        out.append(line(*cam.xy(Z0), *ecp, GOLD, 1.1, "2 4", .55))
        tx, ty = (mid[0] + 38, mid[1] - 34) if not ph else (12, 136)
        labs += [tag(tx, ty, "Axial tilt", "23.44°", IVORY, "start"), leader(tx + (0 if not ph else 90), ty + (0 if not ph else 12), mid[0], mid[1] - 2)]
    if "eqecl" in angles:
        a_svg, mid = arc(cam, Z0, EY, rel.eq_to_ecl([0, 1, 0]), 1.0, IVORY)
        out.append(a_svg)
        tx, ty = (mid[0] - 10, mid[1] + 64) if not ph else (363, 196)
        labs += [tag(tx, ty, "Ecliptic to celestial equator" if not ph else "Ecliptic vs equator", "23.44°", IVORY, "end"), leader(tx - (0 if not ph else 40), ty - 14, mid[0], mid[1] + 3)]
    if "moon_eq" in angles:
        a_svg, mid = arc(cam, Z0, rel.N, st["n"], 1.0, SILVER)
        out.append(a_svg)
        out.append(line(*cam.xy(Z0), *cam.xy(st["n"]), SILVER, 1.1, "2 4", .7))
        ang = rel.moon_equator_angle(d)
        tx, ty = mid[0] - 30, mid[1] + 44
        labs += [tag(tx, ty, "Moon’s orbit to the equator" if not ph else "Moon to equator", f"{ang:.1f}°", SILVER, "end", sub=None if ph else "Between 18.3° and 28.6° over 18.6 years"), leader(tx, ty - 8, mid[0], mid[1] + 2, SILVER)]
    if "moon" in angles:
        for nm, v in (("Ascending node", st["a"]), ("Descending node", -st["a"])):
            x, y = cam.xy(v)
            out.append(f'<path d="M{f1(x)} {f1(y - 6)}L{f1(x + 6)} {f1(y)}L{f1(x)} {f1(y + 6)}L{f1(x - 6)} {f1(y)}Z" fill="{INK}" stroke="{SILVER}" stroke-width="1.6"/>')
            if not ph:
                out.append(txt(x + 10, y + 4, "Node", 12, "start", SILVER, .95))
    out += labs
    out.append(tag(sxy[0] - 14, sxy[1] + 24, "Sun" if ph else f"Sun, {rel.date_text(d).rsplit(' ', 1)[0]}", None, GOLD, "end"))
    out.append(tag(mxy[0] + 14, mxy[1] + 22, "Moon", None, SILVER, "start"))
    out.append(tag(ncp[0] + 12, ncp[1] - 2, "North celestial pole" if not ph else "Pole", None, IVORY, "start"))
    if not ph:
        pe = ring_pt(cam, Z0, EX, rel.eq_to_ecl([0, 1, 0]), 1.0, lambda x, y: -x)
        out += [tag(pe[0] - 16, pe[1] + 6, "Celestial equator", None, IVORY, "end"), leader(pe[0] - 16, pe[1] + 6, pe[0], pe[1])]
        pc = ring_pt(cam, Z0, EX, EY, 1.0, lambda x, y: x)
        out += [tag(pc[0] - 8, pc[1] + 40, "Ecliptic: the Sun’s path", None, GOLD, "end"), leader(pc[0] - 8, pc[1] + 28, pc[0], pc[1], GOLD)]
    return "".join(out)


# ------------------------------------------------------------------ frame: the Earth (the ground holds still; the sky goes round)
def earth_scene(g, d, place="ldn"):
    ph = g["phone"]
    aw, ah = area(g)
    nm, lat, lon, off = rel.PLACES[place]
    cx, cy, k = (372, 300, 205) if not ph else (187, 188, 70)
    cam = Cam(lon, 14, k, cx, cy)
    R = .92
    sv = rel.ground_frame(rel.sun_vec(d), d)
    mv = rel.ground_frame(rel.moon_state(d)["dir"], d)
    dec = rel.sun_dec(d)
    out = []
    sb, sf = sphere_stars(cam, R, 200 if not ph else 110, 21)
    out.append(sb)
    rr = []
    for dd, col, w, dash, op in ((rel.EPS, IVORY, 1.2, "3 5", .6), (-rel.EPS, IVORY, 1.2, "3 5", .6), (dec, GOLD, 2.2, "", .95)):
        z = R * math.sin(dd * D2R)
        rr.append(ring(cam, np.array([0, 0, z]), EX, EY, R * math.cos(dd * D2R), col, w, dash, op, .3))
    ml = ring(cam, np.array([0, 0, R * mv[2]]), EX, EY, R * math.sqrt(max(0, 1 - mv[2] ** 2)), SILVER, 1.4, "2 4", .9, .3)
    for b_, _f in rr + [ml]:
        out.append(b_)
    es, _ = earth(cam, Z0, .46, np.eye(3), sv, uid("e"))
    out.append(es)
    out.append(line(*cam.xy(np.array([0, 0, -.62])), *cam.xy(np.array([0, 0, .62])), IVORY, 1.6, "", .9))
    for _b, f_ in rr + [ml]:
        out.append(f_)
    pv = geo.vec(lon, lat) * .46
    px, py = cam.xy(pv)
    out.append(dot(px, py, 5, CLAY, INK, 1.4))
    out.append(tag(px - 12, py + 4, nm, None, CLAY, "end") if not ph else tag(px - 10, py - 2, nm, None, CLAY, "end"))
    sx, sy = cam.xy(sv * R)
    out.append(sun_glyph(sx, sy, 8 if not ph else 7, uid("sg")))
    mp = mv * R
    mbl, _ = moon_ball(cam, mp, .05 if not ph else .06, np.eye(3), sv, uid("m"))
    out.append(mbl)
    out.append(sf)
    mx, my = cam.xy(mp)
    out.append(tag(sx + 16, sy + 26, "Sun", None, GOLD, "start") if not ph else tag(sx - 10, sy + 20, "Sun", None, GOLD, "end"))
    out.append(tag(mx + 14, my - 18, "Moon", None, SILVER, "start") if not ph else tag(mx + 10, my - 16, "Moon", None, SILVER, "start"))
    # the declination arc, in the Sun's meridian plane
    lam_s = math.atan2(sv[1], sv[0])
    q = np.array([math.cos(lam_s), math.sin(lam_s), 0.0])
    a_svg, mid = arc(cam, Z0, q, rel.norm(sv), R, GOLD)
    out.append(a_svg)
    out.append(dot(*cam.xy(q * R), 3, GOLD))
    if not ph:
        out.append(tag(mid[0] - 16, mid[1] + 2, "Declination", f"{dec:+.1f}°".replace("-", "−"), GOLD, "end"))
    else:
        out += [tag(363, 234, "Declination", f"{dec:+.1f}°".replace("-", "−"), GOLD, "end"), leader(300, 228, mid[0], mid[1], GOLD)]
    # the Sun's direction of travel, on its circle (westward)
    cd, sd = math.cos(dec * D2R), math.sin(dec * D2R)

    def rp(phi):
        return np.array([R * cd * math.cos(phi), R * cd * math.sin(phi), R * sd])
    p0, p1 = rp(lam_s - 38 * D2R), rp(lam_s - 50 * D2R)
    if cam.z(p1) > 0.05:
        a0, a1 = cam.xy(p0), cam.xy(p1)
        out.append(head(a1[0], a1[1], math.atan2(a1[1] - a0[1], a1[0] - a0[0]), 11, GOLD))
    if not ph:
        pe = ring_pt(cam, np.array([0, 0, R * math.sin(rel.EPS * D2R)]), EX, EY, R * math.cos(rel.EPS * D2R), lambda x, y: x)
        out += [tag(pe[0] + 12, pe[1] - 22, "Yearly range", "±23.44°", IVORY, "start"), leader(pe[0] + 12, pe[1] - 22, pe[0], pe[1])]
        out.append(tag(24, 440, "Sun, Moon and stars sweep round once a day", None, IVORY, "start"))
        out.append(tag(*cam.xy(np.array([0, 0, .62])), "North pole", None, IVORY, "start"))
    return "".join(out)


# ------------------------------------------------------------------ frame: you (your horizon at a place): an all-sky chart, looking up
def polar_path(pt, lat, dec, col, w, dash, op, step=3):
    pts, segs = [], []
    for ha in range(-180, 181, step):
        alt, az = rel.altaz(lat, dec, ha)
        if alt >= -0.01:
            pts.append(pt(max(alt, 0), az))
        else:
            if len(pts) > 1:
                segs.append(pts)
            pts = []
    if len(pts) > 1:
        segs.append(pts)
    da = f' stroke-dasharray="{dash}"' if dash else ""
    return "".join(f'<path d="{pathd(s)}" fill="none" stroke="{col}" stroke-width="{w}" stroke-opacity="{op}"{da}/>' for s in segs)


def you_scene(g, d, place="ldn"):
    """Looking straight up from the place: the zenith is the centre, the horizon is the ring, north is at the top and east on the left (as you see it lying on your back).
    A height in degrees is a straight distance from the rim along a line to the centre, so the noon height and the declination are true lengths of arc."""
    ph = g["phone"]
    nm, lat, lon, off = rel.PLACES[place]
    dec = rel.sun_dec(d)
    side = rel.noon_side(lat, dec)
    az0 = 180 if side == "south" else 0
    hn = rel.noon_alt(lat, dec)
    aw, ah = area(g)
    R = 168 if not ph else 58
    cx, cy = (372, 304) if not ph else (187, 176)

    def pt(alt, az):
        r = (90 - alt) / 90 * R
        a = az * D2R
        return cx - r * math.sin(a), cy - r * math.cos(a)
    gid = uid("yd")
    out = [backdrop(aw, ah, 40 if not ph else 16, 8)]
    out.append(f'<defs><radialGradient id="{gid}"><stop offset="0" stop-color="#1B3A66"/><stop offset="1" stop-color="#0A1424"/></radialGradient></defs>'
               f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="url(#{gid})" stroke="{IVORY}" stroke-opacity=".75" stroke-width="1.8"/>')
    for a_ in (30, 60):
        out.append(f'<circle cx="{cx}" cy="{cy}" r="{(90 - a_) / 90 * R:.1f}" fill="none" stroke="{IVORY}" stroke-opacity=".12"/>')
    out.append(line(cx, cy - R, cx, cy + R, IVORY, 1, "", .12) + line(cx - R, cy, cx + R, cy, IVORY, 1, "", .12))
    for n_, az in (("N", 0), ("E", 90), ("S", 180), ("W", 270)):
        x, y = pt(0, az)
        if not ph:
            out.append(txt(x + (-math.sin(az * D2R)) * 16, y + (-math.cos(az * D2R)) * 16 + 4, n_, 13, "middle", IVORY, .9, 600))
        else:
            out.append(txt(x + math.sin(az * D2R) * 10, y + math.cos(az * D2R) * 10 + 4, n_, 12, "middle", IVORY, .9, 600))
    out.append(polar_path(pt, lat, 0, IVORY, 1.4, "6 5", .6))
    out.append(polar_path(pt, lat, rel.EPS, IVORY, 1.4, "2 5", .75))
    out.append(polar_path(pt, lat, -rel.EPS, IVORY, 1.4, "2 5", .75))
    out.append(polar_path(pt, lat, dec, GOLD, 2.6, "", .98))
    out.append(dot(cx, cy, 2.4, IVORY, INK, .5, .9))
    # the noon Sun: a straight line from the rim to the Sun is its height; the bracket beside it is the declination
    p_h, p_n, p_e = pt(0, az0), pt(hn, az0), pt(90 - abs(lat), az0)
    out.append(line(p_h[0], p_h[1], p_n[0], p_n[1], GOLD, 2.6, "", .95))
    out.append(line(p_h[0] - 6, p_h[1], p_h[0] + 6, p_h[1], GOLD, 2.2, "", .95))
    out.append(sun_glyph(p_n[0], p_n[1], 8 if not ph else 6, uid("sg")))
    bx = cx + (16 if not ph else 9)
    out.append(line(bx, p_e[1], bx, p_n[1], GOLD, 1.8, "", .95) + line(bx - 5, p_e[1], bx + 5, p_e[1], GOLD, 1.8, "", .95) + line(bx - 5, p_n[1], bx + 5, p_n[1], GOLD, 1.8, "", .95))
    out.append(line(cx - 8 if not ph else cx - 5, p_e[1], bx - 5, p_e[1], IVORY, 1.2, "", .7))
    mid_h = (p_h[1] + p_n[1]) / 2
    mid_d = (p_e[1] + p_n[1]) / 2
    if not ph:
        out.append(tag(cx - 18, mid_h, "Noon height", f"{hn:.1f}°", GOLD, "end"))
        out.append(tag(cx + 34, mid_d + (0 if abs(mid_d - mid_h) > 30 else 22), "Declination", f"{dec:+.1f}°".replace("-", "−"), GOLD, "start"))
        # names on the paths, hung outside the dome on the side nearest each
        for dd, nm_, ha, col in ((rel.EPS, "21 June", -65, IVORY), (0, "Celestial equator", -72, IVORY), (-rel.EPS, "21 December", 45, IVORY), (dec, "Today’s path", 78, GOLD)):
            alt, az = rel.altaz(lat, dd, ha if side == "south" else -ha)
            if alt <= 0:
                continue
            x, y = pt(alt, az)
            right = x >= cx
            tx = cx + (R + 34) * (1 if right else -1)
            out.append(tag(tx, y + (30 if "December" in nm_ else 0), nm_, None, col, "start" if right else "end"))
            out.append(leader(x, y, tx + (-1 if not right else 1) * 0, y + (30 if "December" in nm_ else 0), col))
        out.append(tag(24, 134, "Looking up: east is on the left", None, IVORY, "start"))
    else:
        dtxt = f"{dec:+.1f}°".replace("-", "−")
        out += [tag(8, 236, "Noon height", f"{hn:.1f}°", GOLD, "start"), leader(144, 236, cx, mid_h, GOLD),
                tag(367, 236, "Declination", dtxt, GOLD, "end"), leader(224, 236, bx + 4, mid_d, GOLD)]
    return "".join(out), dict(noon=hn, dec=dec, side=side, eq_alt=90 - abs(lat))


# ------------------------------------------------------------------ frame: the Moon (the Moon holds still)
def moon_scene(g, d):
    ph = g["phone"]
    aw, ah = area(g)
    st = rel.moon_state(d)
    sv = rel.sun_vec(d)
    toE = -st["dir"]
    phi = math.degrees(math.atan2(toE[1], toE[0]))
    k = 200 if not ph else 112
    cx, cy = (210, 310) if not ph else (86, 182)
    cam = Cam(phi - 90, 18, k, cx, cy)
    out = [backdrop(aw, ah, 70 if not ph else 24, 13)]
    ed = 1.62 if not ph else 1.38
    ring_r = .8 if not ph else .55
    out.append(poly_fill(cam, circ(Z0, EX, EY, ring_r), IVORY, .05))
    out.append(poly_fill(cam, circ(Z0, st["a"], st["b"], ring_r), SILVER, .07))
    b1, f1_ = ring(cam, Z0, EX, EY, ring_r, IVORY, 1.0, "", .5, .3)
    b2, f2_ = ring(cam, Z0, st["a"], st["b"], ring_r, SILVER, 1.0, "3 4", .7, .3)
    out += [b1, b2]
    Ep = toE * ed
    er = .46 if not ph else .3
    es, _ = earth(cam, Ep, er, rel.body_M(d), sv, uid("e"))
    out.append(line(*cam.xy(Z0), *cam.xy(Ep), SILVER, 1.1, "3 5", .6))
    mm = rel.moon_M(d)
    mr = .125 if not ph else .085
    mb, (mxp, myp, mrp) = moon_ball(cam, Z0, mr, mm, rel.norm(sv * .7 + cam.d * .8), uid("m"))
    sd = cam.xy(sv * ring_r)
    out += [es, mb, f1_, f2_]
    ax = st["axis"]
    out.append(line(*cam.xy(-ax * mr * 1.4), *cam.xy(ax * mr * 1.5), IVORY, 1.7, "", .95))
    out.append(sun_glyph(*sd, 9 if not ph else 7, uid("sg")))
    out.append(tag(sd[0] + 14, sd[1] - 18, "Sun", None, GOLD, "start") if not ph else tag(sd[0] + 6, sd[1] - 22, "Sun", None, GOLD, "start"))
    ex_, ey_ = cam.xy(Ep)
    out.append(tag(ex_, ey_ + er * k + 24, "Earth: hardly moves in the Moon’s sky", None, IVORY, "middle") if not ph else tag(ex_ + er * k + 10, ey_ + 8, "Earth", None, IVORY, "start"))
    out.append(tag(mxp, myp + mrp + 26, "Moon", None, SILVER, "middle") if not ph else tag(mxp + 8, myp + mrp + 22, "Moon", None, SILVER, "start"))
    L = .62 if not ph else .42
    out.append(line(*cam.xy(Z0), *cam.xy(EZ * L), IVORY, 1.2, "4 4", .75))
    out.append(line(*cam.xy(Z0), *cam.xy(st["n"] * L), SILVER, 1.2, "4 4", .85))
    out.append(line(*cam.xy(mr * 1.5 * ax), *cam.xy(ax * L), IVORY, 1.2, "", .95))
    a1, m1 = arc(cam, Z0, EZ, ax, L * .98, IVORY)
    a2, m2 = arc(cam, Z0, EZ, st["n"], L * .98, SILVER)
    out += [a1, a2]
    if not ph:
        out += [tag(m1[0] + 36, m1[1] - 42, "Moon’s axis to the ecliptic", "1.54°", IVORY, "start"), leader(m1[0] + 36, m1[1] - 42, m1[0], m1[1] - 2),
                tag(m2[0] + 36, m2[1] - 8, "Moon’s orbit tilt", "5.14°", SILVER, "start"), leader(m2[0] + 36, m2[1] - 8, m2[0], m2[1] - 2, SILVER),
                tag(24, 452, "Rings: the directions of the Sun and the stars", None, IVORY, "start")]
    else:
        out += [tag(363, 132, "Axis", "1.54°", IVORY, "end"), leader(310, 132, m1[0], m1[1] - 2),
                tag(363, 160, "Orbit", "5.14°", SILVER, "end"), leader(312, 160, m2[0], m2[1] - 2, SILVER)]
    return "".join(out)


# ------------------------------------------------------------------ flat frames
def flat_geometry(d, place):
    nm, lat, lon, off = rel.PLACES[place]
    sub_lon, dec = rel.subsolar(d)
    st = rel.moon_state(d)
    eq = rel.ecl_to_eq(st["dir"])
    ra = math.degrees(math.atan2(eq[1], eq[0]))
    mlon = ((ra - rel.gmst(d) + 180) % 360) - 180
    mdec = math.degrees(math.asin(eq[2]))
    return dict(name=nm, lat=lat, lon=lon, sub_lon=sub_lon, dec=dec, mlon=mlon, mdec=mdec)


def flat_disc_scene(g, d, place="ldn", frame="disc"):
    ph = g["phone"]
    aw, ah = area(g)
    f = flat_geometry(d, place)
    R = 168 if not ph else 66
    cx, cy = (372, 308) if not ph else (187, 188)
    rot = 0.0 if frame == "disc" else 180 - f["sub_lon"]
    dsc = geo.Disc(R, cx, cy, rot=rot)
    up = uid("fd")
    out = [f'<defs><clipPath id="{up}"><circle cx="{cx}" cy="{cy}" r="{R}"/></clipPath></defs>']
    out.append(backdrop(aw, ah, 40 if not ph else 16, 17))
    out.append(f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="#131A27" stroke="{CLAY}" stroke-width="{2.6 if not ph else 2}"/>')
    out.append(f'<g clip-path="url(#{up})"><path d="{dsc.land(LAND, 2.2)}" fill="#26364F" fill-opacity=".95"/><path d="{dsc.graticule(30, 30)}" fill="none" stroke="{IVORY}" stroke-opacity=".09"/></g>')
    for dd, a in ((rel.EPS, .5), (0, .4), (-rel.EPS, .5)):
        out.append(f'<circle cx="{cx}" cy="{cy}" r="{R * (90 - dd) / 180:.1f}" fill="none" stroke="{IVORY}" stroke-opacity="{a}" stroke-dasharray="3 5"/>')
    rs = R * (90 - f["dec"]) / 180
    out.append(f'<circle cx="{cx}" cy="{cy}" r="{rs:.1f}" fill="none" stroke="{GOLD}" stroke-width="2" stroke-opacity=".9"/>')
    sx, sy = dsc.proj(f["sub_lon"], f["dec"])
    lr = LIT_KM * R / R_DISC
    out.append(f'<g clip-path="url(#{up})"><circle cx="{sx:.1f}" cy="{sy:.1f}" r="{lr:.1f}" fill="{GOLD}" fill-opacity=".06" stroke="{GOLD}" stroke-opacity=".55" stroke-dasharray="6 5"/></g>')
    out.append(sun_glyph(sx, sy, 8 if not ph else 6, uid("sg")))
    mx, my = dsc.proj(f["mlon"], f["mdec"])
    rm = R * (90 - f["mdec"]) / 180
    out.append(f'<circle cx="{cx}" cy="{cy}" r="{rm:.1f}" fill="none" stroke="{SILVER}" stroke-width="1.4" stroke-dasharray="2 4" stroke-opacity=".85"/>')
    out.append(f'<circle cx="{mx:.1f}" cy="{my:.1f}" r="{6 if not ph else 4.5}" fill="#D8D6CE" stroke="{INK}" stroke-width="1.2"/>')
    ox, oy = dsc.proj(f["lon"], f["lat"])
    out.append(dot(ox, oy, 4.5 if not ph else 3.5, IVORY))
    out.append(dot(cx, cy, 2.6, IVORY))
    if not ph:
        sr = sx >= cx
        out.append(tag(sx + (14 if sr else -14), sy + 24, "Sun’s circuit today", None, GOLD, "start" if sr else "end"))
        mr_ = mx >= cx
        out.append(tag(mx + (12 if mr_ else -12), my + 22, "Moon’s circuit", None, SILVER, "start" if mr_ else "end"))
        out.append(tag(ox + 12, oy - 6, f["name"], None, IVORY, "start"))
        out.append(tag(cx + 10, cy - 22, "North Pole", None, IVORY, "start") if frame == "disc" else "")
        r2 = R + 22
        if frame == "sun":
            pts = [(cx + r2 * math.cos(t * D2R), cy - r2 * math.sin(t * D2R)) for t in range(205, 296, 4)]
            col = IVORY
            word = "Disc: once a day"
        else:
            pts = [(cx + r2 * math.cos(t * D2R), cy - r2 * math.sin(t * D2R)) for t in range(295, 204, -4)]
            col = GOLD
            word = "Sun: once a day"
        out.append(f'<path d="{pathd(pts)}" fill="none" stroke="{col}" stroke-width="2.2" stroke-linecap="round"/>')
        e, pv = pts[-1], pts[-2]
        out.append(head(e[0], e[1], math.atan2(e[1] - pv[1], e[0] - pv[0]), 11, col))
        out.append(tag(cx + R + 36, cy + 120, word, None, col, "start"))
    else:
        out.append(tag(sx + (10 if sx >= cx else -10), sy + 20, "Sun", None, GOLD, "start" if sx >= cx else "end"))
        out.append(tag(ox + 10, oy - 6, f["name"], None, IVORY, "start"))
    return "".join(out), f


def flat_you_scene(g, d, place="ldn"):
    ph = g["phone"]
    nm, lat, lon, off = rel.PLACES[place]
    sub_lon, dec = rel.subsolar(d)
    fl = sunmath.flat_sun(lat, lon, dec, lon, h=SUN_H_FLAT, R=R_DISC, diam=SUN_W_FLAT)
    dg = fl["dist_ground"]
    aw, ah = area(g)
    gy = 412 if not ph else 214
    left, right = (60, aw - 70) if not ph else (30, aw - 30)
    pxkm = min((right - left - 60) / max(dg, 1), (gy - (150 if not ph else 134)) / SUN_H_FLAT)
    ox = left + 30
    sxp = ox + dg * pxkm
    sy = gy - SUN_H_FLAT * pxkm
    out = [backdrop(aw, gy, 40 if not ph else 16, 19)]
    out.append(f'<path d="M0 {gy}H{aw}V{g["h"]}H0Z" fill="#131A27"/>' + line(0, gy, aw, gy, CLAY, 2.4, "", .9))
    out.append(dot(ox, gy, 5, IVORY))
    out.append(tag(ox, gy + 26, nm, None, IVORY, "middle") if not ph else tag(ox + 10, gy + 24, nm, None, IVORY, "start"))
    out.append(line(ox, gy, sxp, sy, GOLD, 1.8, "", .9))
    out.append(line(sxp, sy, sxp, gy, IVORY, 1.2, "4 4", .6))
    out.append(sun_glyph(sxp, sy, 7, uid("sg")))
    out.append(tag(sxp + 14, sy - 6, "Sun", None, GOLD, "start") if not ph else tag(sxp - 14, sy - 2, "Sun", None, GOLD, "end"))
    r = 56 if not ph else 34
    a_end = math.atan2(gy - sy, sxp - ox)
    pts = [(ox + r * math.cos(t), gy - r * math.sin(t)) for t in np.linspace(0, a_end, 20)]
    out.append(f'<path d="{pathd(pts)}" fill="none" stroke="{GOLD}" stroke-width="2.4"/>')
    mid = pts[len(pts) // 2]
    if not ph:
        out.append(tag(mid[0] + 22, mid[1] - 22, "Sun’s angle", f"{fl['alt']:.1f}°", GOLD, "start"))
        out.append(tag(sxp + 12, (sy + gy) / 2, "Height", f"{SUN_H_FLAT:,.0f} km", IVORY, "start", sub="stated"))
    else:
        out.append(tag(ox + 54, gy - 14, "Angle", f"{fl['alt']:.1f}°", GOLD, "start"))
        out.append(tag(sxp + 10, (sy + gy) / 2 + 6, "Height", f"{SUN_H_FLAT:,.0f} km", IVORY, "start"))
    if not ph:
        out.append(line(ox, gy + 14, sxp, gy + 14, IVORY, 1.2, "", .7) + line(ox, gy + 9, ox, gy + 19, IVORY, 1.2, "", .7) + line(sxp, gy + 9, sxp, gy + 19, IVORY, 1.2, "", .7))
        out.append(tag((ox + sxp) / 2, gy + 40, "Along the ground", f"{dg:,.0f} km", IVORY, "middle"))
    out.append(txt(left - 20 if not ph else 12, gy - 12, "North", 12, "start", IVORY, .75))
    out.append(txt(aw - 30, gy - 12, "South", 12, "end", IVORY, .75))
    return "".join(out), dict(alt=fl["alt"], dist=dg, noon_globe=rel.noon_alt(lat, dec))


def flat_none_scene(g):
    s = fs.map_svg("bipolar", uid("bp"))
    if g["phone"]:
        return f'<g transform="translate(-58 22) scale(.94)">{s}</g>'
    return f'<g transform="translate(76 96) scale(.98)">{s}</g>'
