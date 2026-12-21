#!/usr/bin/env python3
"""Flat models Round 2 oracle (plan section 33): where a body is seen from an observer on each map, in km on the plane, from ARCHITECTURE 6.11.9 (D68-D71),
NOT from src/. Reuses maps.py (to_plane) and the Disc scale oracle (disc.py dome). Rule: a body the globe puts overhead at (lat, lon) sits at the map point of (lat, lon) at its own height
in km (sub-point rule); the observer's frame is the map's own east and north at the observer (numerical derivatives of to_plane); the rectangle takes the nearest east-west copy.
Stars: monopole/plane = dome over the disc centre (apex*sqrt(1-(rho/rim)^2), rim = k pi R; plane: no rim means the same dome over the monopole's centre); bipolar = each hemisphere's own centre
(declination >= 0 north disc, < 0 south disc, same dome shape over its own centre, ours: height); periodic = flat ceiling at the apex.
usage: sky.py selftest | sky.py check DUMP.json   (rows: {kind: look, model, ml, obs:[lat,lon], ground:[lat,lon], height:km, body:'sun'|'star'|'moon', alt, az, ground_km, none:bool})"""
import json, math, sys
sys.path.insert(0, __file__.rsplit("/", 1)[0] if "/" in __file__ else ".")
import maps
R, D = maps.R, maps.D
def plane(model, lat, lon, ml, south=None):
    # to_plane picks the bi-polar half by the sign of lat; the star rule picks by declination, which is the same sign
    x, z, _ = maps.to_plane(model, lat, lon, ml); return x, z
def frame(model, obs, ml, h=1e-4):
    """unit east, unit north of the map at the observer (numerical), None at a pole where it is undefined"""
    if abs(obs[0]) > 89.999: return None
    px, pz = plane(model, obs[0], obs[1], ml)
    ex, ez = [(a - b) / (2 * h) for a, b in zip(plane(model, obs[0], obs[1] + h, ml), plane(model, obs[0], obs[1] - h, ml))]
    nx, nz = [(a - b) / (2 * h) for a, b in zip(plane(model, obs[0] + h, obs[1], ml), plane(model, obs[0] - h, obs[1], ml))]
    le, ln = math.hypot(ex, ez), math.hypot(nx, nz)
    return (px, pz), (ex / le, ez / le), (nx / ln, nz / ln)
def look(model, ml, obs, ground, height_km):
    f = frame(model, obs, ml)
    if f is None: return None
    (ox, oz), (ex, ez), (nx, nz) = f
    gx, gz = plane(model, ground[0], ground[1], ml)
    dx, dz = gx - ox, gz - oz
    if model == "periodic":
        W = 2 * math.pi * maps.s_of(ml) * R
        dx = (dx + W / 2) % W - W / 2                      # nearest east-west copy (D70)
    e = dx * ex + dz * ez; n = dx * nx + dz * nz; g = math.hypot(e, n)
    return {"alt": math.degrees(math.atan2(height_km, g)), "az": math.degrees(math.atan2(e, n)) % 360, "ground_km": g}
def star_height(model, ml, dec, apex_km):
    if model == "periodic": return apex_km
    k = maps.k_of(ml); c = (90 - dec) if (model != "bipolar" or dec >= 0) else (90 + dec)
    rho = k * R * c * D; rim = k * math.pi * R
    return apex_km * math.sqrt(max(0.0, 1 - (rho / rim) ** 2))
def selftest():
    import importlib.util, os
    here = os.path.dirname(os.path.abspath(__file__))
    spec = importlib.util.spec_from_file_location("disc", os.path.join(here, "..", "disc-oracle", "disc.py")); disc = importlib.util.module_from_spec(spec); spec.loader.exec_module(disc)
    for ml in (90, 45, 0, -45, -75):
        k = maps.k_of(ml)
        for obs in ((-25.3, 152.8), (51.5, -0.1), (10, -120), (-60, 30)):
            for g, h in (((20, 10), 3100 * 1.609344), ((-30, 170), 5000), ((70, -100), 51.5)):
                a = disc.look(obs, g, h, k); b = look("monopole", ml, obs, g, h); c = look("plane", ml, obs, g, h)
                assert abs(a["alt"] - b["alt"]) < 1e-3 and abs((a["az"] - b["az"] + 180) % 360 - 180) < 1e-3, (ml, obs, g, a, b)
                assert b == c
    # periodic: nearest copy. An observer at lon 170 and a body at lon -170 (20 deg east across the seam) is due east, not 340 deg west
    v = look("periodic", 0, (0, 170), (0, -170), 1000); assert abs(v["az"] - 90) < 1e-6 and abs(v["ground_km"] - R * 20 * D) < 1e-6
    v = look("periodic", 0, (0, -170), (0, 170), 1000); assert abs(v["az"] - 270) < 1e-6
    # periodic: stars drift west along a parallel; the sky has no pivot (a body at the same latitude is on the east-west line)
    v = look("periodic", 45, (30, 10), (30, 40), 5000); assert abs(v["az"] - 90) < 1e-6
    # bipolar: a northern observer sees a northern star exactly as on the monopole (translated); the dome shape is the monopole's over its own centre
    for ml in (90, 0, -45):
        for obs in ((50, 10), (20, -150)):
            for g in ((30, 80), (70, -20)):
                h = star_height("bipolar", ml, g[0], 5000); assert abs(h - star_height("monopole", ml, g[0], 5000)) < 1e-9
                a = look("monopole", ml, obs, g, h); b = look("bipolar", ml, obs, g, h); assert abs(a["alt"] - b["alt"]) < 1e-3 and abs((a["az"] - b["az"] + 180) % 360 - 180) < 1e-3, (ml, obs, g, a, b)
    # bipolar: a southern star seen from the north is farther and lower than a northern star at the same angular distance
    hN = star_height("bipolar", 0, 20, 5000); hS = star_height("bipolar", 0, -20, 5000); assert abs(hN - hS) < 1e-9     # same dome over its own centre
    vN = look("bipolar", 0, (40, 0), (20, 0), hN); vS = look("bipolar", 0, (40, 0), (-20, 0), hS); assert vS["alt"] < vN["alt"]
    assert star_height("periodic", 0, 10, 5000) == 5000
    print("selftest ok (monopole = plane = the Disc scale oracle at 5 scales; periodic nearest copy; bipolar translation and the farther southern sky)")
def check(path, tol_deg=0.01):
    bad = n = 0; axes = 0
    for r in json.load(open(path)):
        if r.get("kind") == "axes":
            m, ml, obs = r["model"], r["ml"], r["obs"]; axes += 1
            exp = [] if m == "periodic" else ([("north", (90, 0))] if m in ("monopole", "plane") else [("north", (90, 0)), ("south", (-90, 0))])
            if [a["pole"] for a in r["axes"]] != [e[0] for e in exp]: bad += 1; print("FAIL pivots", m, ml, obs, r["axes"]); continue
            for a, (pole, g) in zip(r["axes"], exp):
                if m == "bipolar" and pole == "south": v = look(m, ml, obs, g, 5000)
                else: v = look(m, ml, obs, g, 5000)
                if v is None: continue
                da = abs(a["alt"] - v["alt"]); dz = abs((a["az"] - v["az"] + 180) % 360 - 180)
                if da > tol_deg or dz > tol_deg: bad += 1; print("FAIL pivot", m, ml, obs, pole, "app", round(a["alt"], 3), round(a["az"], 3), "oracle", round(v["alt"], 3), round(v["az"], 3))
            continue
        if r.get("kind") != "look": continue
        n += 1; h = star_height(r["model"], r["ml"], r["dec"], r["apex"]) if r["body"] == "star" else r["height"]
        v = look(r["model"], r["ml"], r["obs"], r["ground"], h)
        if v is None: continue
        da = abs(r["alt"] - v["alt"]); dz = abs((r["az"] - v["az"] + 180) % 360 - 180)
        if da > tol_deg or dz > tol_deg: bad += 1; print("FAIL", r["body"], r["model"], r["ml"], r["obs"], r["ground"], "app", round(r["alt"], 3), round(r["az"], 3), "oracle", round(v["alt"], 3), round(v["az"], 3))
    print("checked", n, "views and", axes, "pivot sets;", "FAIL" if bad else "PASS", bad, "failures"); return bad
if __name__ == "__main__":
    c = sys.argv[1] if len(sys.argv) > 1 else "selftest"
    if c == "selftest": selftest()
    else: sys.exit(1 if check(sys.argv[2]) else 0)
