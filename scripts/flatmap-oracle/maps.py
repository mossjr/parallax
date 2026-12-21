#!/usr/bin/env python3
"""Flat-models oracle (plan section 32). Stdlib only; from ARCHITECTURE 6.11 and the maps' stated geometry, NOT from src/.
Maps (scene unit = km here):
  monopole / plane : azimuthal equidistant about the north pole, radius k R c  (c = colatitude, radians), k = sin(c0)/c0, c0 = 90 - matchLat.
                     the plane is the same map with no rim, so every distance equals the monopole's.
  periodic         : x = s R lon, z = R c, s = cos(matchLat); width W = 2 pi s R; east-west wraps; poles are hard edges (no wrap over the top/bottom).
                     shortest of the lines to the copies dx = -W, 0, +W.
  bipolar          : two azimuthal discs, one about each pole, radius k R pi/2 each, touching at one point on the equator.
                     a line inside one half is the monopole's; between the halves the model does not say (None).
usage: maps.py selftest | maps.py table | maps.py check DUMP.json
DUMP rows: {"kind":"dist","model":..,"ml":..,"a":[lat,lon],"b":[lat,lon],"km":number|null,"wraps":int?}
           {"kind":"plane","model":..,"ml":..,"p":[lat,lon],"x":..,"z":..,"sheet":0|1}   (px or km: say which with "unit":"km")"""
import json, math, sys
R = 6371.0088
D = math.pi / 180
def k_of(ml):
    c0 = (90 - max(-90, min(90, ml))) * D
    return 1.0 if c0 < 1e-9 else math.sin(c0) / c0
def s_of(ml): return math.cos(max(-90, min(90, ml)) * D)
def scale_of(model, ml): return s_of(ml) if model == "periodic" else k_of(ml)
def wrap180(d): return (d + 540) % 360 - 180
def to_plane(model, lat, lon, ml):
    """(x, z, sheet) in km. Bi-polar: north disc centred at x = -k R pi/2, south disc at +k R pi/2 (touching at x = 0); our layout, the distances do not depend on it."""
    s = scale_of(model, ml)
    if model in ("monopole", "plane"):
        rho = s * R * (90 - lat) * D; return rho * math.sin(lon * D), rho * math.cos(lon * D), 0
    if model == "periodic":
        return s * R * lon * D, R * (90 - lat) * D, 0
    if model == "bipolar":
        half = s * R * math.pi / 2
        if lat >= 0:
            rho = s * R * (90 - lat) * D; return -half + rho * math.sin(lon * D), rho * math.cos(lon * D), 0
        rho = s * R * (90 + lat) * D; return half - rho * math.sin(lon * D), rho * math.cos(lon * D), 1      # the build's layout, read from its baked vertex targets: the south disc is the north disc's reading turned over (angle round its centre = -lon)
    raise ValueError(model)
def haversine_km(a, b):
    p1, p2 = a[0] * D, b[0] * D; dl = (b[1] - a[1]) * D
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))
def distance_km(model, a, b, ml):
    """The straight line the model draws, km; None = the model does not say. Returns (km, wraps)."""
    if model == "bipolar":
        if (a[0] >= 0) != (b[0] >= 0): return None, 0
        ax, az, _ = to_plane(model, a[0], a[1], ml); bx, bz, _ = to_plane(model, b[0], b[1], ml); return math.hypot(ax - bx, az - bz), 0
    if model == "periodic":
        s = s_of(ml); W = 2 * math.pi * s * R
        ax, az, _ = to_plane(model, a[0], a[1], ml); bx, bz, _ = to_plane(model, b[0], b[1], ml)
        dx = bx - ax; best = None
        for off in (-W, 0.0, W):
            d = math.hypot(dx + off, bz - az)
            if best is None or d < best[0] - 1e-9: best = (d, off)
        travel = dx + best[1]                      # signed east-west travel of the shortest copy
        half = W / 2; start = ax
        if start >= half - 1e-9 and travel > 0: start = -half      # a place ON the seam is on both edges: leave from the edge the line goes into the map from
        elif start <= -half + 1e-9 and travel < 0: start = half
        wraps = 0 if abs(start + travel) <= half + 1e-9 else 1       # a line that ends ON the seam did not cross it; a tie (opposite longitudes) never wraps
        return best[0], wraps
    ax, az, _ = to_plane(model, a[0], a[1], ml); bx, bz, _ = to_plane(model, b[0], b[1], ml); return math.hypot(ax - bx, az - bz), 0
def traced_km(model, a, b, ml, n=256):
    """Length on the map of the great circle a-b (the traced figure), as a polyline of n pieces; bi-polar: None if it crosses the equator."""
    def slerp(t):
        la, lo, lb, lp = a[0] * D, a[1] * D, b[0] * D, b[1] * D
        A = (math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la)); B = (math.cos(lb) * math.cos(lp), math.cos(lb) * math.sin(lp), math.sin(lb))
        w = math.acos(max(-1, min(1, sum(x * y for x, y in zip(A, B))))); sw = math.sin(w)
        if sw < 1e-12: return a
        f, g = math.sin((1 - t) * w) / sw, math.sin(t * w) / sw
        v = [f * A[i] + g * B[i] for i in range(3)]
        return math.degrees(math.asin(v[2])), math.degrees(math.atan2(v[1], v[0]))
    pts = [slerp(i / n) for i in range(n + 1)]
    if model == "bipolar" and len({p[0] >= 0 for p in pts}) > 1: return None
    tot = 0.0
    for p, q in zip(pts, pts[1:]):
        if model == "periodic":
            s = s_of(ml); dlon = wrap180(q[1] - p[1]); tot += math.hypot(s * R * dlon * D, R * (p[0] - q[0]) * D)   # a piece never takes the long way round
        else:
            x1, z1, _ = to_plane(model, p[0], p[1], ml); x2, z2, _ = to_plane(model, q[0], q[1], ml); tot += math.hypot(x1 - x2, z1 - z2)
    return tot

def selftest():
    import itertools
    P = {"SYD": (-33.9458, 151.1769), "SCL": (-33.3930, -70.7856), "LHR": (51.4700, -0.4543), "JFK": (40.6413, -73.7781), "SIN": (1.3644, 103.9915), "AKL": (-37.0081, 174.7917), "HNL": (21.3187, -157.9224), "NRT": (35.7647, 140.3864)}
    # monopole = azimuthal equidistant: at k = 1 distance from the centre = R * colatitude
    assert abs(distance_km("monopole", (90, 0), (0, 40), 90)[0] - R * math.pi / 2) < 1e-6
    # plane = monopole everywhere
    for a, b in itertools.combinations(P.values(), 2):
        for ml in (90, 45, 0, -45):
            assert distance_km("plane", a, b, ml)[0] == distance_km("monopole", a, b, ml)[0]
    # periodic: the east-west distance along the match parallel is the globe's; width = 2 pi cos(ml) R
    for ml in (0, 30, -45, 60):
        s = s_of(ml); a, b = (ml, 10), (ml, 50)
        assert abs(distance_km("periodic", a, b, ml)[0] - math.hypot(s * R * 40 * D, 0)) < 1e-9     # same latitude: pure east-west
        glob = R * math.cos(ml * D) * 40 * D
        assert abs(s * R * 40 * D - glob) < 1e-6                                                      # equals the globe's parallel length at the match latitude
        assert abs(2 * math.pi * s * R - 2 * math.pi * R * math.cos(ml * D)) < 1e-6
    # antimeridian: 179 E to 179 W is 2 degrees of longitude, one wrap
    d, w = distance_km("periodic", (0, 179), (0, -179), 0); assert abs(d - R * 2 * D) < 1e-6 and w == 1
    d, w = distance_km("periodic", (0, -179), (0, 179), 0); assert abs(d - R * 2 * D) < 1e-6 and w == 1
    d, w = distance_km("periodic", (0, 0), (0, 180), 0); assert abs(d - R * math.pi) < 1e-6 and w == 0   # exactly opposite: a tie, not a wrap
    d, w = distance_km("periodic", (10, 100), (-20, -120), 0); assert w == 1
    # no wrap over the top or bottom: north pole to south pole is the full height, pi R, at any longitude
    # the poles are the top and bottom EDGES of the rectangle (lines, not points): pole to pole depends on the longitudes, and never goes over the edge
    d, w = distance_km("periodic", (90, 123), (-90, -45), 0); assert abs(d - math.hypot(R * wrap180(-45 - 123) * D, R * math.pi)) < 1e-6
    d, w = distance_km("periodic", (90, 10), (-90, 10), 0); assert abs(d - R * math.pi) < 1e-9 and w == 0
    # symmetric
    for a, b in itertools.combinations(P.values(), 2):
        assert abs(distance_km("periodic", a, b, 0)[0] - distance_km("periodic", b, a, 0)[0]) < 1e-9
    # bipolar: within one half the monopole's number, across the equator the model does not say
    assert distance_km("bipolar", P["LHR"], P["JFK"], 0)[0] == distance_km("monopole", P["LHR"], P["JFK"], 0)[0]
    assert distance_km("bipolar", P["SYD"], P["LHR"], 0)[0] is None and distance_km("bipolar", P["SIN"], P["SYD"], 0)[0] is None
    # southern half is the azimuthal map about the south pole: distance from the south pole to a point = k R (90 + lat)
    k = k_of(0); x0, z0, sh = to_plane("bipolar", -90, 0, 0); x1, z1, _ = to_plane("bipolar", -30, 70, 0); assert sh == 1 and abs(math.hypot(x1 - x0, z1 - z0) - k * R * 60 * D) < 1e-6
    # the two discs touch at exactly one point: the equator points of the two halves meet at x = 0 only at one longitude pair; north disc east extreme = south disc west extreme
    xn, _, _ = to_plane("bipolar", 0, 90, 0); xs, _, _ = to_plane("bipolar", 0, -90, 0)
    # traced figure: great circle length on the map; at k = 1 along a meridian it is R * colatitude difference
    assert abs(traced_km("monopole", (80, 20), (10, 20), 90, 64) - R * 70 * D) < 1e-6
    assert abs(traced_km("periodic", (0, 10), (0, 40), 0, 64) - R * 30 * D) < 1e-6
    print("selftest ok")
def check(path, tol=0.5):
    bad = n = 0
    for r in json.load(open(path)):
        if r["kind"] != "dist": continue
        d, w = distance_km(r["model"], r["a"], r["b"], r["ml"]); n += 1
        if d is None:
            if r["km"] is not None: bad += 1; print("FAIL", r.get("id"), r["model"], "expected: the model does not say; app gave", r["km"])
        elif r["km"] is None or abs(d - r["km"]) > tol: bad += 1; print("FAIL", r.get("id"), r["model"], r["ml"], r["a"], r["b"], "app", r["km"], "oracle", round(d, 3))
        elif "wraps" in r and r["wraps"] != w: bad += 1; print("FAIL wraps", r.get("id"), r["model"], r["a"], r["b"], "app", r["wraps"], "oracle", w)
    print("checked", n, "distances;", "FAIL" if bad else "PASS", bad, "failures"); return bad
def flat_on_globe_km(model, a, b, ml, n=4096):
    """The flat model's straight line a-b drawn back onto the globe and summed along (the Flights 'flat route on the globe'); None if the model does not say."""
    if distance_km(model, a, b, ml)[0] is None: return None
    s = scale_of(model, ml); pts = []
    if model == "periodic":
        dlon = wrap180(b[1] - a[1])
        for i in range(n + 1):
            u = i / n; pts.append((a[0] + (b[0] - a[0]) * u, a[1] + dlon * u))
    else:
        ax, az, sa = to_plane(model, a[0], a[1], ml); bx, bz, sb = to_plane(model, b[0], b[1], ml)
        for i in range(n + 1):
            u = i / n; x, z = ax + (bx - ax) * u, az + (bz - az) * u
            if model == "bipolar":
                half = s * R * math.pi / 2; cx = -half if sa == 0 else half; x -= cx
                rho = math.hypot(x, z); c = rho / (s * R); lon = math.degrees(math.atan2(x, z if sa == 0 else -z))
                pts.append((90 - math.degrees(c) if sa == 0 else -90 + math.degrees(c), lon))
            else:
                rho = math.hypot(x, z); c = rho / (s * R); pts.append((90 - math.degrees(c), math.degrees(math.atan2(x, z))))
    tot = 0.0
    for p, q in zip(pts, pts[1:]): tot += haversine_km(p, (q[0], p[1] + wrap180(q[1] - p[1])))
    return tot
def check_measures(path, tol=0.01):
    """DUMP rows kind 'm': {model, ml, a, b, flatOnMapKm, globeOnMapKm, flatOnGlobeKm, globeOnGlobeKm} (null where the model does not say); tolerance 1 percent for the traced sums (my polyline vs the app's converged sum)."""
    bad = n = 0
    for r in json.load(open(path)):
        if r.get("kind") != "m": continue
        n += 1; m, ml, a, b = r["model"], r["ml"], r["a"], r["b"]
        exp = {"globeOnGlobeKm": haversine_km(a, b), "flatOnMapKm": distance_km(m, a, b, ml)[0], "globeOnMapKm": traced_km(m, a, b, ml, 2048), "flatOnGlobeKm": flat_on_globe_km(m, a, b, ml, 4096)}
        for k, v in exp.items():
            g = r[k]
            if v is None: ok = g is None
            else: ok = g is not None and abs(g - v) <= max(0.5, tol * v) if k in ("globeOnMapKm", "flatOnGlobeKm") else (g is not None and abs(g - v) <= 0.5)
            if not ok: bad += 1; print("FAIL", m, ml, a, b, k, "app", g, "oracle", None if v is None else round(v, 2))
    print("checked", n, "route measure sets;", "FAIL" if bad else "PASS", bad, "failures"); return bad

if __name__ == "__main__":
    c = sys.argv[1] if len(sys.argv) > 1 else "selftest"
    if c == "selftest": selftest()
    elif c == "table":
        P = {"SYD-SCL": ((-33.9458, 151.1769), (-33.3930, -70.7856)), "LHR-JFK": ((51.47, -0.4543), (40.6413, -73.7781)), "SYD-LHR": ((-33.9458, 151.1769), (51.47, -0.4543)), "AKL-HNL": ((-37.0081, 174.7917), (21.3187, -157.9224))}
        for name, (a, b) in P.items():
            print(name, "globe %.0f" % haversine_km(a, b), " ".join("%s=%s" % (m, ("%.0f/w%d" % distance_km(m, a, b, 0)) if distance_km(m, a, b, 0)[0] is not None else "doesn't say") for m in ("monopole", "plane", "bipolar", "periodic")))
    elif c == "measures": sys.exit(1 if check_measures(sys.argv[2]) else 0)
    else: sys.exit(1 if check(sys.argv[2]) else 0)
