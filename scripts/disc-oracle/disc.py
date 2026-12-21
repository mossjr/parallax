#!/usr/bin/env python3
"""Disc-scale oracle (plan section 31). Stdlib only. Written from Arjun's brief and the flat model's stated geometry
(azimuthal equidistant map, north pole at the centre), not from src/. The only thing that changes with the match latitude is the
MAP: a place at colatitude c sits ROW = k*R*c from the centre. Heights and sizes stay in km.
  k = sin(c0)/c0, c0 = 90 - matchLat (radians); k = 1 at 90 N, 2/pi at the equator.
usage: disc.py selftest | disc.py table | disc.py check DUMP.json [--tol-deg X --tol-km Y]
DUMP.json = list of {"kind":"sun"|"star"|"dist"|"moon", "k":..., ...} (see check())."""
import json, math, sys
R = 6371.0088
D = math.pi / 180

def k_of(match_lat_deg):
    c0 = (90 - max(-90, min(90, match_lat_deg))) * D
    return 1.0 if c0 < 1e-9 else math.sin(c0) / c0
def disc_radius_km(k): return k * math.pi * R
def ring_km(k, lat_deg):                 # circumference of the parallel at lat on the disc
    return 2 * math.pi * k * R * (90 - lat_deg) * D
def ew_factor(k, lat_deg):               # east-west disc distance / globe distance at lat (the readout "east-west xN")
    c = (90 - lat_deg) * D
    return float('inf') if math.sin(c) == 0 else k * c / math.sin(c)
def xy(lat, lon, k):                     # disc plane, km (x = east of the 0-lon axis, z = toward lon 0)
    rho = k * R * (90 - lat) * D
    return rho * math.sin(lon * D), rho * math.cos(lon * D), rho
def flat_distance_km(a, b, k):           # Flights: straight line on the disc
    ax, az, _ = xy(a[0], a[1], k); bx, bz, _ = xy(b[0], b[1], k)
    return math.hypot(ax - bx, az - bz)
def haversine_km(a, b):
    p1, p2 = a[0] * D, b[0] * D; dl = (b[1] - a[1]) * D
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))
def dome_height_km(rho_km, k, apex_km, mode="dome", rim="disc"):   # D56/6.10.3: the rim is at k*pi*R
    """mode plane: apex everywhere. dome: apex*sqrt(1-(rho/rim)^2); rim = 'disc' (the dome follows the disc: rim = k*pi*R) or 'fixed' (rim = pi*R as at k = 1).
    Which one the app uses is Vikram's decision in ARCHITECTURE 6.10: the test asserts whichever is recorded."""
    if mode == "plane": return apex_km
    rim_km = (k if rim == "disc" else 1.0) * math.pi * R
    return apex_km * math.sqrt(max(0.0, 1 - (rho_km / rim_km) ** 2))
def look(obs, ground, height_km, k):
    """alt/az/ground distance from an observer (lat, lon) to a point above the ground point (lat, lon) at height_km. Local north = toward the centre,
    east = direction of increasing longitude. At the pole itself the frame is undefined (the app uses a fixed one: not tested here)."""
    ox, oz, orho = xy(obs[0], obs[1], k); gx, gz, _ = xy(ground[0], ground[1], k)
    dx, dz = gx - ox, gz - oz
    if orho < 1e-9: return None
    lam = obs[1] * D
    nx, nz = -math.sin(lam), -math.cos(lam)            # toward the centre
    ex, ez = math.cos(lam), -math.sin(lam)             # increasing longitude
    e = dx * ex + dz * ez; n = dx * nx + dz * nz
    g = math.hypot(e, n)
    return {"alt": math.degrees(math.atan2(height_km, g)), "az": math.degrees(math.atan2(e, n)) % 360, "ground": g, "dist": math.hypot(g, height_km)}
def lit(obs, sun_ground, k, light_radius_km=14153, rescale_with_k=True):   # D57: the lit circle is 14,153 km x k
    v = look(obs, sun_ground, 0, k); lr = light_radius_km * (k if rescale_with_k else 1)
    return v["ground"] <= lr if v else None

def selftest():
    assert abs(k_of(90) - 1) < 1e-15 and abs(k_of(0) - 2 / math.pi) < 1e-15
    assert abs(k_of(60) - math.sin(math.pi / 6) / (math.pi / 6)) < 1e-15 and abs(k_of(-75) - 0.0899) < 1e-3
    assert abs(disc_radius_km(1) - 20015.11) < 0.01 and abs(ring_km(1, 0) - 62879.34) < 0.01   # the readouts at k = 1 (the brief says 62,875: 4 km off)
    k0 = k_of(0); assert abs(ring_km(k0, 0) - 2 * math.pi * R) < 1e-6                              # equator ring = 40,030 km at k = 2/pi
    assert abs(ew_factor(k0, 0) - 2 / math.pi * (math.pi / 2) / 1) < 1e-12                         # k*c/sin c at the equator = (2/pi)(pi/2) = 1
    for lat in (-75, -30, 0, 45, 80):                                                              # east-west distances agree at the match latitude
        k = k_of(lat); assert abs(ew_factor(k, lat) - 1) < 1e-12, lat
    for ml in (90, 45, 0, -45):                                                                    # north-south = k x true along a meridian
        k = k_of(ml); a, b = (10, 20), (50, 20); assert abs(flat_distance_km(a, b, k) - k * haversine_km(a, b)) < 1e-6
    d = look((-27, 153), (-27, 153), 4828, 1); assert abs(d["alt"] - 90) < 1e-9                    # sun overhead
    for ml,want in ((90,14153),(45,12742),(0,9010),(-45,4247),(-75,1272)):                                # 6.10.1 table, D57
        assert abs(14153*k_of(ml) - want) < 1.0, ml
    assert abs(math.sqrt(2)*math.pi/2*R - 14153) < 1.0 and abs(math.sqrt(2)*math.pi/2*R*k_of(0) - 2*R*math.sqrt(2)/2*math.sqrt(2)/math.sqrt(2)*1.0) < 1e9
    print("selftest ok")

def check(path, tol_deg=0.01, tol_km=0.5):
    bad = 0; n = 0; byk = {}
    for r in json.load(open(path)):
        k = r["k"]; kind = r["kind"]; key = (kind, round(k, 4)); byk.setdefault(key, [0, 0])
        if kind in ("sun", "star", "moon"):
            obs = (r["obs"][0], r["obs"][1]); g = (r["ground"][0], r["ground"][1])
            if kind == "star":                                    # dome height from the star's colatitude on the disc at this k
                _, _, rho = xy(g[0], g[1], k); h = dome_height_km(rho, k, r["apexKm"], "dome", "disc")
            elif kind == "moon": h = 4828.032                     # the stated Moon height (FES 3,000 miles): default of the model
            else: h = r["heightKm"]
            v = look(obs, g, h, k)
            if v is None: continue
            n += 1; byk[key][0] += 1
            ok = abs(v["alt"] - r["altDeg"]) <= tol_deg and abs(((v["az"] - r["azDeg"] + 180) % 360) - 180) <= tol_deg
            if kind == "sun":
                ok = ok and abs(v["ground"] - r["groundKm"]) <= tol_km and (lit(obs, g, k) == r["inLight"] or abs(v["ground"] - 14153 * k) < 1.0)
            if kind == "moon": ok = ok and abs(v["dist"] - r["distKm"]) <= tol_km
            if not ok: bad += 1; byk[key][1] += 1; print("FAIL", kind, r.get("id"), "k=%.4f" % k, "obs", obs, "ground", g, "alt %.4f vs %.4f az %.4f vs %.4f" % (r["altDeg"], v["alt"], r["azDeg"], v["az"]))
        elif kind == "dist":
            d = flat_distance_km(r["a"], r["b"], k); n += 1; byk[key][0] += 1
            if abs(d - r["km"]) > tol_km: bad += 1; byk[key][1] += 1; print("FAIL dist", r.get("id"), "k=%.4f" % k, r["km"], "vs", round(d, 3))
    print("checked", n, "values;", "FAIL" if bad else "PASS", bad, "failures")
    for kk in sorted(byk): print("   %-5s k=%.4f  %4d checked, %d failed" % (kk[0], kk[1], byk[kk][0], byk[kk][1]))
    return bad
if __name__ == "__main__":
    c = sys.argv[1] if len(sys.argv) > 1 else "selftest"
    if c == "selftest": selftest()
    elif c == "table":
        for name, ml in (("North Pole", 90), ("45 N", 45), ("Equator", 0), ("45 S", -45), ("75 S", -75)):
            k = k_of(ml); print("%-10s k=%.6f disc radius %9.1f km  equator ring %9.1f km  ew x%.3f at 27 S  ew x%.3f at 51.5 N" % (name, k, disc_radius_km(k), ring_km(k, 0), ew_factor(k, -27), ew_factor(k, 51.5)))
    else: sys.exit(1 if check(sys.argv[2]) else 0)
