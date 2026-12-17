"""Oracle for Parallax Flights round 2 (comparison table, both modes, grouping, chart data). Stdlib only; reuses the Round 1 maths in oracle.py.
Data: public/data/routes.json and airports.json of the checkout (or --data DIR). Sphere R = 6371.0088 km; flat model: azimuthal equidistant about the north pole,
disc radius k R colatitude, matching circle at colatitude c0 with k = sin(c0)/c0 (the matching latitude is 90 - c0, so 90 S is c0 = 180).

  python3 modes.py table  [--match-lat 0] [--time block|typical] [--cruise FILE.json | --cruise-kmh N] [--offset-min M] [--both 1] [--types 1] [--fallback 0]
        (--types 1 takes each route's cruise speed from its aircraft type (MACH table above); --fallback 0 turns off the app's fall-back to the other time basis.
         --offset-min is D45 "time not spent at cruise", subtracted from the airline time; --both 1 is D46 "both directions averaged", the mean of the two published times)
        one row per route: globe and flat distance, hemisphere group derived from the endpoint latitudes, mid-latitude by two definitions, and, when
        a cruise speed is given, both modes for both models.
          Mode A (airline time -> speed): v = distance / airline time; deviation = v - cruise (km/h) and (v - cruise) / cruise (%).
          Mode B (cruise speed -> time): t = distance / cruise; deviation = t - airline time (min) and (t - airline time) / airline time (%).
  python3 modes.py check DUMP.json [same options]
        compare a dump from the app with the oracle. DUMP is a list of objects, one per route:
          {id, globeKm, flatKm, group, midLat, airlineMin, cruiseKmh,
           modeA: {globe: {speedKmh, devKmh, devPct}, flat: {...}}, modeB: {globe: {timeMin, devMin, devPct}, flat: {...}}}
        (key names are my proposal; adapt the KEYS map below to the app's real names when the branch lands.)
Tolerances: distances 0.5 km, speeds 0.5 km/h, times 0.5 min, percentages 0.05 points, mid-latitude 0.05 deg (all one unit of the last printed digit)."""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import oracle as O

# Typical cruise Mach per aircraft type id, typed by me from the manufacturer pages Karan cites (not read from the app's code): 787 table and airport-planning chart, A380 and A350 Facts and Figures,
# 777 Design Highlights, A330 Facts and Figures (Airbus 0.82; SKYbrary reads 0.81), SKYbrary for the A340-300. Speed of sound: ISA at 11 km, 216.65 K, computed here.
MACH = {"b789": 0.85, "a388": 0.85, "a35k": 0.85, "b772": 0.84, "a332": 0.82, "a343": 0.82}
SOUND_11KM = math.sqrt(1.4 * 287.052874 * 216.65)
def type_kmh(t): return MACH[t] * SOUND_11KM * 3.6

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "..", "public", "data")


def args():
    a = {"match-lat": 0.0, "time": "typical", "cruise": None, "cruise-kmh": None, "data": DATA, "types": "0", "fallback": "1"}
    argv = sys.argv[2:]; pos = []
    i = 0
    while i < len(argv):
        if argv[i].startswith("--"): a[argv[i][2:]] = argv[i + 1]; i += 2
        else: pos.append(argv[i]); i += 1
    a["match-lat"] = float(a["match-lat"])
    return a, pos


def load(data):
    routes = json.load(open(os.path.join(data, "routes.json")))
    ap = json.load(open(os.path.join(data, "airports.json")))
    f = ap["fields"]; A = {r[f.index("iata")]: dict(zip(f, r)) for r in ap["airports"]}
    return routes, A


def gc_midlat(a, b):
    p1, l1, p2, l2 = map(math.radians, (a[0], a[1], b[0], b[1])); dl = l2 - l1
    bx = math.cos(p2) * math.cos(dl); by = math.cos(p2) * math.sin(dl)
    return math.degrees(math.atan2(math.sin(p1) + math.sin(p2), math.hypot(math.cos(p1) + bx, by)))


def group_of(la, lb):
    return "cross-equator" if la * lb < 0 else ("southern" if la < 0 else "northern")


def rows(a):
    routes, A = load(a["data"]); c0 = 90.0 - a["match-lat"]; k = O.k_of(c0)
    cruise = None
    if a["cruise"]: cruise = json.load(open(a["cruise"]))
    out = []
    pair = {(r["airline"], r["from"], r["to"]): r for r in routes}
    byap = {}
    for r in routes: byap.setdefault((r["from"], r["to"]), []).append(r)
    off = float(a.get("offset-min", 0)); both = str(a.get("both", "0")) not in ("0", "false", "no")
    for r in routes:
        p, q = A[r["from"]], A[r["to"]]; P, Q = (p["lat"], p["lon"]), (q["lat"], q["lon"])
        g = O.haversine(P, Q); f = O.flat_dist(P, Q, k)
        want = "block" if a["time"] in ("block", "scheduled") else "typical"; other = "typical" if want == "block" else "block"
        tm = lambda rec, kind: rec.get(kind + "Min")
        t = tm(r, want)
        if t is None and str(a.get("fallback", "1")) not in ("0", "no"): t = tm(r, other)   # the app falls back to the other basis rather than leave a row empty
        row_basis = want if tm(r, want) is not None else (other if t is not None else None)
        if both:
            # return flight: the same airline's flight on the reversed pair if there is one, else the only flight on the reversed pair (a pairing rule I assume; Q6)
            rev = pair.get((r["airline"], r["to"], r["from"]))
            if rev is None:
                c = byap.get((r["to"], r["from"]), []); rev = c[0] if len(c) == 1 else None
            tr = tm(rev, want) if rev else None
            t = (t + tr) / 2 if (t and tr) else None   # D46: the mean of the two published times; none where there is no return flight with a time
        if t: t = t - off                                # D45: time not spent at cruise, subtracted from the airline time
        if str(a.get("types", "0")) not in ("0", "no") and r.get("aircraft"): cr = type_kmh(r["aircraft"]["typeId"])
        else: cr = (cruise or {}).get(r["id"]) if cruise else (float(a["cruise-kmh"]) if a["cruise-kmh"] else None)
        row = {"id": r["id"], "flightNumber": r["flightNumber"], "globeKm": g, "flatKm": f, "k": k, "group": group_of(P[0], Q[0]), "storedGroup": r["group"],
               "midLatMean": (P[0] + Q[0]) / 2, "midLatGC": gc_midlat(P, Q), "airlineMin": t, "basis": row_basis, "cruiseKmh": cr}
        if t and cr:
            hrs = t / 60
            row["modeA"] = {m: {"speedKmh": d / hrs, "devKmh": d / hrs - cr, "devPct": (d / hrs - cr) / cr * 100} for m, d in (("globe", g), ("flat", f))}
            row["modeB"] = {m: {"timeMin": d / cr * 60, "devMin": d / cr * 60 - t, "devPct": (d / cr * 60 - t) / t * 100} for m, d in (("globe", g), ("flat", f))}
        out.append(row)
    return out


def cmd_table(a):
    R = rows(a)
    print("matching latitude %.1f (k = %.4f), airline time = %s time" % (a["match-lat"], R[0]["k"], a["time"]))
    print("%-18s %-13s %8s %8s %7s %7s %5s | %6s | %s" % ("route", "group", "globe km", "flat km", "midMean", "midGC", "min", "stored", "mode A speed globe / flat km/h  |  mode B time globe / flat min"))
    for r in R:
        s = ""
        if "modeA" in r:
            s = "%6.0f / %6.0f  |  %6.0f / %6.0f" % (r["modeA"]["globe"]["speedKmh"], r["modeA"]["flat"]["speedKmh"], r["modeB"]["globe"]["timeMin"], r["modeB"]["flat"]["timeMin"])
        print("%-18s %-13s %8.0f %8.0f %7.1f %7.1f %5s | %6s | %s" % (r["id"], r["group"], r["globeKm"], r["flatKm"], r["midLatMean"], r["midLatGC"], r["airlineMin"] or "-", "" if r["storedGroup"] == r["group"] else "STORED=" + r["storedGroup"], s))
    print("stored group differs from the endpoint-derived group on %d of %d routes; routes with no %s time: %d" % (sum(r["storedGroup"] != r["group"] for r in R), len(R), a["time"], sum(not r["airlineMin"] for r in R)))


def get(d, path):
    for p in path.split("."):
        d = d[p]
    return d


KEYS = [("globeKm", "globeKm", 0.5), ("flatKm", "flatKm", 0.5), ("midLatGC", "midLat", 0.01), ("airlineMin", "airlineMin", 0.001), ("cruiseKmh", "cruiseKmh", 0.05)]
MODE_KEYS = [("modeA.%s.speedKmh", 0.5), ("modeA.%s.devKmh", 0.5), ("modeA.%s.devPct", 0.05), ("modeB.%s.timeMin", 0.5), ("modeB.%s.devMin", 0.5), ("modeB.%s.devPct", 0.05)]


def cmd_check(a, pos):
    dump = json.load(open(pos[0])); mine = {r["id"]: r for r in rows(a)}
    bad = 0; n = 0; worst = {}
    for d in dump:
        o = mine.get(d["id"])
        if not o: print("app route not in data:", d["id"]); bad += 1; continue
        g = {"cross": "cross-equator"}.get(d.get("group"), d.get("group"))
        if g != o["group"]: print("GROUP", d["id"], "app", d.get("group"), "oracle", o["group"]); bad += 1
        for ok, ak, tol in KEYS:
            if ak in d:
                n += 1; e = abs(d[ak] - o[ok]); worst[ak] = max(worst.get(ak, 0), e)
                if e > tol: print("MISMATCH", d["id"], ak, d[ak], "oracle", round(o[ok], 3)); bad += 1
        if "modeA" in o:
            for tmpl, tol in MODE_KEYS:
                for m in ("globe", "flat"):
                    key = tmpl % m
                    try: av = get(d, key)
                    except KeyError: print("MISSING", d["id"], key); bad += 1; continue
                    n += 1; e = abs(av - get(o, key)); worst[key] = max(worst.get(key, 0), e)
                    if e > tol: print("MISMATCH", d["id"], key, av, "oracle", round(get(o, key), 3)); bad += 1
    print("routes in dump %d, values compared %d, mismatches %d" % (len(dump), n, bad))
    print("worst differences:", {k: round(v, 4) for k, v in worst.items()})


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "table"; a, pos = args()
    cmd_table(a) if cmd == "table" else cmd_check(a, pos)
