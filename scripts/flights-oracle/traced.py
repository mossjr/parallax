"""Oracle for Parallax Flights round 3: each path measured in each model (the 2 x 2). Stdlib only; shares no code with src/ or with the other oracles.

Model (the same one the app states): sphere R = 6371.0088 km; flat disc = azimuthal equidistant about the north pole, a point at colatitude c (radians) and longitude L sits at
  radius r = k R c, angle L,   x = r sin L, y = -r cos L   (the orientation does not matter for lengths),
with the matching ring at colatitude c0 (matching latitude 90 - c0) and k = sin(c0) / c0, so the ring has the same circumference on both models. Disc kilometres are r in km.

The four numbers for a route between P and Q:
                              measured on the globe                      measured on the flat disc
  globe route (great circle)  G_g = great-circle length                  G_d = length of the great circle traced onto the disc (sum of chords of the mapped samples)
  flat route (disc straight)  F_g = the straight line mapped back onto    F_d = straight-line length between the two mapped endpoints
                              the sphere (inverse of the projection),
                              length along the sphere (sum of great-circle steps)

Sampling: N equal steps (great circle: equal in angle; straight line: equal in the plane). Convergence is tested by doubling N until the change is under 0.001 % and reported.

  python3 traced.py table [--match-lat 0] [--n 4096] [--data DIR]     one row per route with the four numbers, the percentage differences and the sanity checks
  python3 traced.py check DUMP.json [--match-lat 0] [--data DIR]       compare the app's four numbers per route:
          DUMP is a list of {id, globeOnGlobeKm, flatOnGlobeKm, globeOnDiscKm, flatOnDiscKm} (key names are my proposal; adapt KEYS when the branch lands)
  python3 traced.py ring                                               self-test: on the matching ring the parallel has the same length on both models; round trip of the inverse
Tolerances for check: 0.1 % of the value or 0.5 km, whichever is larger (Arjun's convergence bar is 0.1 % on doubling).
"""
import json, math, os, sys

R = 6371.0088
HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "..", "public", "data")


def k_of(c0_deg): c0 = math.radians(c0_deg); return math.sin(c0) / c0


def to_disc(lat, lon, k):
    c = math.radians(90.0 - lat); r = k * R * c; L = math.radians(lon)
    return (r * math.sin(L), -r * math.cos(L))


def from_disc(x, y, k):
    r = math.hypot(x, y); c = r / (k * R)
    if c > math.pi + 1e-12: raise ValueError("off the disc (colatitude %.3f rad)" % c)
    L = math.atan2(x, -y) if r > 1e-9 else 0.0
    return (90.0 - math.degrees(c), math.degrees(L))


def vec(lat, lon):
    p, l = math.radians(lat), math.radians(lon); return (math.cos(p) * math.cos(l), math.cos(p) * math.sin(l), math.sin(p))


def unvec(v):
    return (math.degrees(math.atan2(v[2], math.hypot(v[0], v[1]))), math.degrees(math.atan2(v[1], v[0])))


def haversine(a, b):
    p1, p2 = math.radians(a[0]), math.radians(b[0]); dp = p2 - p1; dl = math.radians(b[1] - a[1])
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(min(1.0, math.sqrt(h)))


def great_circle_points(a, b, n):
    u, v = vec(*a), vec(*b); d = math.acos(max(-1.0, min(1.0, sum(x * y for x, y in zip(u, v)))))
    if d < 1e-12: return [a] * (n + 1)
    pts = []
    for i in range(n + 1):
        t = i / n; s0 = math.sin((1 - t) * d) / math.sin(d); s1 = math.sin(t * d) / math.sin(d)
        pts.append(unvec(tuple(s0 * x + s1 * y for x, y in zip(u, v))))
    return pts


def polyline(pts): return sum(math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1))


def four(P, Q, k, n):
    G_g = haversine(P, Q)
    gc = great_circle_points(P, Q, n)
    G_d = polyline([to_disc(la, lo, k) for la, lo in gc])
    A, B = to_disc(*P, k), to_disc(*Q, k)
    F_d = math.dist(A, B)
    line = [(A[0] + (B[0] - A[0]) * i / n, A[1] + (B[1] - A[1]) * i / n) for i in range(n + 1)]
    back = [from_disc(x, y, k) for x, y in line]
    F_g = sum(haversine(back[i], back[i + 1]) for i in range(n))
    return G_g, F_g, G_d, F_d


def converged(P, Q, k, n0=1024, tol=1e-5):
    """Doubles n until both traced numbers change by less than tol (relative). Returns (G_g, F_g, G_d, F_d, n, worst_change)."""
    prev = four(P, Q, k, n0); n = n0
    while n < 1 << 20:
        n *= 2; cur = four(P, Q, k, n)
        ch = max(abs(cur[i] - prev[i]) / max(prev[i], 1e-9) for i in (1, 2))
        if ch < tol: return cur + (n, ch)
        prev = cur
    return cur + (n, ch)


def load(data):
    routes = json.load(open(os.path.join(data, "routes.json")))
    ap = json.load(open(os.path.join(data, "airports.json")))
    f = ap["fields"]; A = {r[f.index("iata")]: dict(zip(f, r)) for r in ap["airports"]}
    return routes, A


def opts():
    a = {"match-lat": 0.0, "n": 4096, "data": DATA}; argv = sys.argv[2:]; pos = []; i = 0
    while i < len(argv):
        if argv[i].startswith("--"): a[argv[i][2:]] = argv[i + 1]; i += 2
        else: pos.append(argv[i]); i += 1
    a["match-lat"] = float(a["match-lat"]); a["n"] = int(a["n"]); return a, pos


def rows(a):
    routes, A = load(a["data"]); k = k_of(90.0 - a["match-lat"]); out = []
    for r in routes:
        P = (A[r["from"]]["lat"], A[r["from"]]["lon"]); Q = (A[r["to"]]["lat"], A[r["to"]]["lon"])
        Gg, Fg, Gd, Fd, n, ch = converged(P, Q, k)
        out.append({"id": r["id"], "from": r["from"], "to": r["to"], "k": k, "globeOnGlobeKm": Gg, "flatOnGlobeKm": Fg, "globeOnDiscKm": Gd, "flatOnDiscKm": Fd,
                    "n": n, "change": ch, "ok1": Fg >= Gg - 1e-6, "ok2": Gd >= Fd - 1e-6})
    return out


def cmd_table(a):
    R_ = rows(a)
    print("matching latitude %.1f (k = %.4f). Columns: globe route on globe | flat route on globe (+%% over the great circle) | globe route on disc (+%% over the straight line) | flat route on disc" % (a["match-lat"], R_[0]["k"]))
    for r in R_:
        print("%-16s %9.0f | %9.0f (%+7.2f%%) | %9.0f (%+8.2f%%) | %9.0f | n=%d d=%.1e %s" % (r["id"], r["globeOnGlobeKm"], r["flatOnGlobeKm"], (r["flatOnGlobeKm"] / r["globeOnGlobeKm"] - 1) * 100,
              r["globeOnDiscKm"], (r["globeOnDiscKm"] / r["flatOnDiscKm"] - 1) * 100, r["flatOnDiscKm"], r["n"], r["change"], "" if r["ok1"] and r["ok2"] else "SANITY FAIL"))


KEYS = ["globeOnGlobeKm", "flatOnGlobeKm", "globeOnDiscKm", "flatOnDiscKm"]


def cmd_check(a, pos):
    dump = {d["id"]: d for d in json.load(open(pos[0]))}; bad = 0; worst = 0.0; seen = 0
    for r in rows(a):
        d = dump.get(r["id"])
        if d is None: print("MISSING", r["id"]); bad += 1; continue
        for key in KEYS:
            seen += 1; tol = max(0.5, 0.001 * r[key]); diff = abs(d[key] - r[key]); worst = max(worst, diff / tol)
            if diff > tol: print("MISMATCH", r["id"], key, "app", round(d[key], 2), "oracle", round(r[key], 2), "diff", round(diff, 3), "tol", round(tol, 3)); bad += 1
    print("routes in the dump:", len(dump), "| values checked:", seen, "| failures:", bad, "| worst error as a multiple of the tolerance: %.2f" % worst)
    sys.exit(1 if bad else 0)


def cmd_ring():
    ok = True
    for lat0 in (0.0, 30.0, -26.3, -45.0, 60.0):
        k = k_of(90.0 - lat0); a = to_disc(lat0, 0, k); b = to_disc(lat0, 90, k)
        n = 2000; ring = polyline([to_disc(lat0, 360.0 * i / n, k) for i in range(n + 1)]); true = 2 * math.pi * R * math.cos(math.radians(lat0))
        print("matching latitude %6.1f: parallel traced on the disc %.3f km, true parallel %.3f km, diff %.2e %%" % (lat0, ring, true, abs(ring / true - 1) * 100)); ok = ok and abs(ring / true - 1) < 1e-5
    worst = 0
    for lat in range(-89, 90, 7):
        for lon in range(-180, 181, 30):
            la, lo = from_disc(*to_disc(lat, lon, 0.6366), 0.6366); d = haversine((lat, lon), (la, lo)); worst = max(worst, d)
    print("round trip of the projection and its inverse, worst error %.2e km" % worst); ok = ok and worst < 1e-6
    print("RING SELF-TEST", "OK" if ok else "FAILED")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "table"; a, pos = opts()
    {"table": lambda: cmd_table(a), "check": lambda: cmd_check(a, pos), "ring": cmd_ring}[cmd]()
