"""Independent oracle for Parallax Demo 7, "A sense of scale" (stdlib only; exact spherical geometry, no small-angle shortcuts; shares no code with src/ or the other oracles).

Model: a smooth sphere of radius R = 6371.0088 km (the mean radius the rest of the app uses), no topography, k = 0 (a geometric cut). With refraction, the
usual effective-radius trick: Re = R / (1 - k).  A standing point at height h above the surface:
  horizon (tangent) distance   t   = sqrt(h (2 Re + h))
  horizon arc length           a   = Re * acos(Re / (Re + h))        (along the surface; this is also the sightline angle's arc)
  horizon dip                  dip = acos(Re / (Re + h))             (degrees below the horizontal at the eye)
  curve drop over a chord of width W (the sagitta):  s = Re - sqrt(Re^2 - (W/2)^2)        [W^2 / (8 Re) is the small-width check]
  arc length laid on the curve vs its chord:  chord = 2 Re sin(arc / (2 Re))
  the same drop measured from the level line TANGENT at the frame centre (the flat model's level surface): this is the sagitta; at the frame edge the
  curve is s below the line.
Below the line (Mariana Trench): the object stands DOWN from the level surface: its top is at sea level, h = 0, so the horizon from its top is 0 km and the
  dip is 0 deg; the card must say so, not print a number for a height it does not have. (Question Q3 in the test plan: eye at sea level or the surface's 1.75 m.)
The Moon beside the Earth: true size ratios, R_moon = 1737.4 km (mean), mean centre-to-centre distance 384,399 km.

  python3 oracle.py table                         every step: height, horizon distance and arc, dip, drop over the frame (a built-in typical frame width), k = 0 and 0.13
  python3 oracle.py ranges                        my own plausibility range for each step's size (typed here from the usual references, NOT read from the app)
  python3 oracle.py check DUMP.json [--k 0]       compare the app's per-step figures with this oracle. DUMP is a list of
        {id, label, heightM, horizonKm, horizonArcKm, dipDeg, frameWidthM, dropM}  (key names are my proposal; adapt KEYS when the branch lands)
        heightM must also lie inside my plausibility range for that step; horizonKm is checked against BOTH t and a (the card states one of them: they agree to
        well under a kilometre until h passes about 1,000 km; the check says which one the app printed)
  python3 oracle.py selftest                      the facts quoted in the brief: Everest's summit horizon ~336 km, an airliner at 10.7 km ~370 km and dip ~3.3 deg
Tolerances: distances 0.5 km (or 0.05 percent), dips 0.01 deg, drops 0.1 percent or 1 mm, one unit of the last printed digit."""
import json, math, sys

R_KM = 6371.0088
R_M = R_KM * 1000.0
MOON_R_KM = 1737.4
MOON_DIST_KM = 384399.0


def Re(k, R=R_KM): return R / (1.0 - k)


def horizon_tangent_km(h_m, k=0.0):
    r = Re(k); h = h_m / 1000.0
    return math.sqrt(h * (2 * r + h))


def horizon_arc_km(h_m, k=0.0):
    r = Re(k); h = h_m / 1000.0
    return r * math.acos(r / (r + h))


def dip_deg(h_m, k=0.0):
    r = Re(k); h = h_m / 1000.0
    return math.degrees(math.acos(r / (r + h)))


def sagitta_m(width_m, k=0.0):
    r = Re(k) * 1000.0; half = width_m / 2.0
    if half >= r: return float("nan")
    th = math.asin(half / r)            # half the central angle; R (1 - cos th) = 2 R sin^2(th / 2) has no cancellation at small widths
    return 2.0 * r * math.sin(th / 2.0) ** 2


def sagitta_small_m(width_m, k=0.0):
    return width_m ** 2 / (8.0 * Re(k) * 1000.0)


def chord_of_arc_km(arc_km, k=0.0):
    r = Re(k); return 2 * r * math.sin(arc_km / (2 * r))


# my own plausibility ranges (metres; the cited value in the app must lie inside, and carry its source)
# label: (low, high, what the range covers)
RANGES = {
    "person":        (1.5, 2.0, "an adult standing, 1.75 m is the brief's figure"),
    "car":           (1.35, 1.95, "a passenger car's roof height; an SUV tops 1.9 m"),
    "house":         (5.0, 12.0, "one to three storeys to the ridge"),
    "double-decker bus": (4.2, 4.5, "a London double-decker, about 4.4 m"),
    "tallest known tree": (114.0, 116.5, "the tallest known coast redwood, about 115.5 to 115.9 m (the park says the title changes)"),
    "tall tree or lighthouse": (20.0, 130.0, "a lighthouse (Cape Hatteras 63.7 m, Jeddah 133 m is the top end) or a tall tree (Hyperion 115.9 m)"),
    "statue of liberty": (46.0, 93.5, "the statue alone 46.05 m (heel to torch); with pedestal and foundation 93 m"),
    "eiffel tower":  (300.0, 331.0, "324 m before the 2022 antenna, 330 m after"),
    "burj khalifa":  (828.0, 829.9, "828 m architectural height"),
    "mount everest": (8848.0, 8849.5, "8,848.86 m (the 2020 China-Nepal figure); 8,848 m in the older survey"),
    "airliner at cruise": (10000.0, 12200.0, "about 33,000 to 40,000 ft; 10.7 km is 35,000 ft"),
    "mariana trench": (10900.0, 11000.0, "Challenger Deep depth, depending on the survey (10,9xx m), below the line"),
    "concorde": (15200.0, 18300.0, "50,000 to 60,000 ft; 18 km is the brief's figure"),
    "freefall jump": (38900.0, 41500.0, "Baumgartner's exit about 39 km, Eustace's about 41.4 km"),
    "karman line":   (100000.0, 100000.0, "100 km by definition (FAI)"),
    "international space station": (370000.0, 460000.0, "the ISS orbit, about 400 to 420 km, varies with reboosts"),
    "width of the contiguous united states": (4200000.0, 4700000.0, "coast to coast, about 4,500 km"),
    "whole earth":   (6371000.0, 6371100.0, "the mean radius, 6,371.0 km"),
    "the moon's distance": (392.3e6, 392.7e6, "the Earth's far edge to the Moon's near edge... at the mean distance 384,399 km: distance + R_earth + R_moon = 392,507 km"),
    "the earth and the moon": (2 * 6371000.0 + 2 * 1737000.0, 2 * 6371100.0 + 2 * 1738000.0, "the two bodies side by side at true size: 2 R_earth + 2 R_moon, about 16,217 km"),
}


def range_for(label):
    key = label.lower().strip(); hit = None
    for k, v in RANGES.items():
        if k in key or key in k:
            if hit is None or len(k) > len(hit[0]): hit = (k, v)
    return hit if hit else (None, None)


# a typical frame: the object fills 80 percent of the stage height, a 16:9 stage (the app states its own; check mode uses the app's frameWidthM)
FILL = 0.80
ASPECT = 16.0 / 9.0


def typical_frame_width_m(h_m, fill=FILL, aspect=ASPECT):
    return h_m / fill * aspect


KEYS = {"height": "heightM", "horizon": "horizonKm", "arc": "horizonArcKm", "dip": "dipDeg", "frame": "frameWidthM", "drop": "dropM"}


def cmd_table():
    print("R = %.4f km. Columns: height | horizon distance (tangent) | horizon arc | dip | drop over a typical frame (object fills %d%% of an %.2f:1 stage) | the same with k = 0.13" % (R_KM, FILL * 100, ASPECT))
    for label, (lo, hi, note) in RANGES.items():
        h = (lo + hi) / 2 if lo != hi else lo
        if label in ("mount everest",): h = 8849.0
        if label == "airliner at cruise": h = 10668.0
        if label == "karman line": h = 100000.0
        if label in ("whole earth", "width of the contiguous united states"): continue
        W = typical_frame_width_m(h)
        if label == "mariana trench":
            print("%-40s depth %.0f m BELOW the line: the top is at sea level, so horizon 0 km and dip 0 deg; frame width %.0f m, curve drop over it %.4g m" % (label, h, W, sagitta_m(W)))
            continue
        print("%-40s h=%11.2f m | t=%10.3f km | a=%10.3f km | dip=%8.4f deg | drop over %12.1f m = %.5g m (small-width %.5g) | k=.13: t=%10.3f km drop %.5g m" % (
            label, h, horizon_tangent_km(h), horizon_arc_km(h), dip_deg(h), W, sagitta_m(W), sagitta_small_m(W), horizon_tangent_km(h, .13), sagitta_m(W, .13)))
    us = 4500.0
    print("\ncontiguous US laid on the curve: an arc of %.0f km has a chord of %.1f km and a sagitta of %.1f km" % (us, chord_of_arc_km(us), sagitta_m(chord_of_arc_km(us) * 1000) / 1000))
    print("Moon beside Earth: R_moon / R_earth = %.5f; mean distance = %.2f Earth radii; the Moon's disc seen from the Earth subtends %.4f deg" % (MOON_R_KM / R_KM, MOON_DIST_KM / R_KM, math.degrees(2 * math.asin(MOON_R_KM / MOON_DIST_KM))))


def cmd_ranges():
    for k, (lo, hi, note) in RANGES.items(): print("%-42s %12.2f .. %12.2f m  %s" % (k, lo, hi, note))


def cmd_selftest():
    ok = True
    def chk(name, got, want, tol):
        nonlocal ok
        good = abs(got - want) <= tol; ok &= good
        print("%-60s got %10.4f want %10.4f tol %.3f  %s" % (name, got, want, tol, "ok" if good else "FAIL"))
    chk("Everest summit horizon (km), brief says about 336", horizon_tangent_km(8849.0), 336.0, 1.0)
    chk("airliner at 10.7 km horizon (km), brief says about 370", horizon_tangent_km(10700.0), 370.0, 1.5)
    chk("airliner at 10.7 km dip (deg), brief says about 3.3", dip_deg(10700.0), 3.3, 0.05)
    chk("tangent vs arc at 100 m eye (km), agree to 5 m", horizon_tangent_km(100.0), horizon_arc_km(100.0), 0.005)
    chk("rule of thumb 3.57 sqrt(h): 1.7 m eye (km)", horizon_tangent_km(1.7), 3.57 * math.sqrt(1.7), 0.02)
    chk("sagitta over 1 km (m) = 1000^2 / (2 * 6371008.8 * 4)", sagitta_m(1000.0), 1000.0 ** 2 / (8 * R_M), 1e-6)
    th = math.asin(2250.0 / R_KM)   # half the central angle of a 4,500 km chord; the sagitta is R (1 - cos th): a different route to the same number
    chk("sagitta over a 4,500 km chord (km), R(1 - cos th)", sagitta_m(4.5e6) / 1000.0, R_KM * (1.0 - math.cos(th)), 1e-6)
    chk("the small-width formula is within 4 percent at 4,500 km (km)", sagitta_small_m(4.5e6) / 1000.0, sagitta_m(4.5e6) / 1000.0, 0.04 * 410.0)
    chk("round trip: the arc of a 4,500 km chord, back to its chord (km)", chord_of_arc_km(2 * R_KM * math.asin(4500.0 / (2 * R_KM))), 4500.0, 1e-6)
    print("SELF-TEST", "OK" if ok else "FAILED")
    return ok


def cmd_check(path, k=0.0):
    data = json.load(open(path)); bad = 0; n = 0; worst = 0.0
    for d in data:
        lab = d.get("label", d.get("id", "?")); h = d[KEYS["height"]]
        rk, rv = range_for(lab)
        if rv is None: print("  NOTE: no plausibility range for step %r (add one, or the label differs)" % lab)
        elif not (rv[0] <= h <= rv[1]): print("  FAIL %-34s height %.2f m outside my range %.2f..%.2f (%s)" % (lab, h, rv[0], rv[1], rv[2])); bad += 1
        kind = d.get("kind", "depth" if "trench" in lab.lower() else "height")
        below = kind in ("depth", "span", "bodies")
        want = {}
        if not below:
            want["horizonKm"] = horizon_tangent_km(h, k); want["horizonArcKm"] = horizon_arc_km(h, k); want["dipDeg"] = dip_deg(h, k)
        else:
            want["horizonKm"] = 0.0; want["horizonArcKm"] = 0.0; want["dipDeg"] = 0.0
        W = d.get(KEYS["frame"])
        if W: want["dropM"] = sagitta_m(W, k)
        # the frame itself, from the app's own stated fill and aspect: the object fills `fill` of the frame height (of the width for a span or the bodies)
        if W and d.get("extentM") and d.get("fill") and d.get("aspect"):
            ext, fill, asp = d["extentM"], d["fill"], d["aspect"]
            if kind == "span": exp_w = chord_of_arc_km(ext / 1000.0) * 1000.0 / fill
            elif kind == "bodies": exp_w = ext / fill
            else: exp_w = ext / fill * asp
            n += 1; worst = max(worst, abs(W - exp_w) / max(1.0, 1e-6 * exp_w))
            if abs(W - exp_w) > max(1e-3, 1e-6 * exp_w): print("  MISMATCH %-34s frameWidthM app %.6g oracle %.6g" % (lab, W, exp_w)); bad += 1
        for key, w in want.items():
            if key not in d or d[key] is None: continue
            got = d[key]; n += 1
            if key == "horizonKm":
                err = min(abs(got - want["horizonKm"]), abs(got - want["horizonArcKm"])); tol = max(0.5, 5e-4 * want["horizonKm"])
                which = "tangent" if abs(got - want["horizonKm"]) <= abs(got - want["horizonArcKm"]) else "arc"
            elif key == "dipDeg": err = abs(got - w); tol = 0.01
            elif key == "dropM": err = abs(got - w); tol = max(1e-3, 1e-3 * abs(w))
            else: err = abs(got - w); tol = max(0.5, 5e-4 * abs(w))
            worst = max(worst, err / tol)
            if err > tol: print("  MISMATCH %-34s %-12s app %.6g oracle %.6g (tol %.3g)" % (lab, key, got, w, tol)); bad += 1
    print("steps in the dump: %d | values checked: %d | failures: %d | worst error as a multiple of the tolerance: %.2f" % (len(data), n, bad, worst))
    return bad == 0


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "table"
    if cmd == "table": cmd_table()
    elif cmd == "ranges": cmd_ranges()
    elif cmd == "selftest": sys.exit(0 if cmd_selftest() else 1)
    elif cmd == "check":
        k = float(sys.argv[sys.argv.index("--k") + 1]) if "--k" in sys.argv else 0.0
        sys.exit(0 if cmd_check(sys.argv[2], k) else 1)
    else: print(__doc__)
