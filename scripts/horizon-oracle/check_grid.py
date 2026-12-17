"""Compare a dump of the Over the horizon card (window.__parallax['over-the-horizon'].rows() over a grid) with oracle.py, waves included.
Usage: python3 check_grid.py grid.json
Grid rows: [kChoice, waveHeightM, eyeHeightM, distanceKm, objectId, {key: [globe, flat]}].
Wave rule (design 6.6.1, as stated by the app): the eye is max(0, h - w/2) above the crest surface; the target stands in the water up to w/2, so hidden = min(H, beyond + w/2),
where beyond is the exact secant excess past the horizon (zero when nearer than the horizon)."""
import json, math, re, sys
sys.path.insert(0, __file__.rsplit("/", 1)[0])
import oracle as O

K = {"none": 0.0, "survey": 0.13, "standard": 1 / 7, "sealevel": 0.17, "strong": 0.25}
H = {"person": 1.75, "sailboat": 18.33, "container": 61.7, "turbine": 260.0, "cntower": 553.33}
UNIT = {"km": 1e3, "m": 1.0, "mm": 1e-3, "µm": 1e-6, "um": 1e-6}
ANG = {"′": 1 / 60, "°": 1.0, "″": 1 / 3600}


def num(s, table):
    m = re.match(r"^\s*([\d,]*\.?\d+)\s*(\S+)", s.replace("\u00a0", " "))
    return float(m.group(1).replace(",", "")) * table[m.group(2)] if m and m.group(2) in table else None


def digits(s):
    m = re.match(r"^\s*([\d,]*\.?\d+)", s.replace("\u00a0", " "))
    return len(m.group(1).split(".")[1]) if m and "." in m.group(1) else 0


rows = json.load(open(sys.argv[1]))
worst = {"horizon": 0.0, "dip": 0.0, "hidden": 0.0}; bad = []; n = 0; flat_bad = 0; skipped = 0
for kc, w, eye, dk, obj, g in rows:
    k = K[kc]; h = max(0.0, eye - w / 2); Hh = H[obj]
    horizon_km = O.horizon_arc_km(h, k); dip = O.dip_deg(h, k)
    beyond = O.hidden_m(h, dk * 1e3, 1e9, k) if dk * 1e3 / O.Re(k) > math.acos(O.Re(k) / (O.Re(k) + h)) else 0.0
    hidden = min(Hh, beyond + w / 2)
    n += 1
    for key, exp, tab, scale in (("horizon", horizon_km * 1e3, UNIT, 1), ("dip", dip, ANG, 1), ("hidden", hidden, UNIT, 1)):
        got_s = g[key][0]; got = num(got_s, tab)
        if got is None:
            skipped += 1; continue
        tol = 0.5 * 10 ** -digits(got_s) * (tab[re.match(r"^\s*[\d,]*\.?\d+\s*(\S+)", got_s.replace("\u00a0", " ")).group(1)]) * 1.0001 + 1e-9 * abs(exp)
        err = abs(got - exp)
        rel = err / tol
        worst[key] = max(worst[key], rel)
        if err > tol + 1e-12:
            bad.append((kc, w, eye, dk, obj, key, got_s, exp))
    if "no geometric hiding" not in g["hidden"][1] or g["horizon"][1] != "none" or g["dip"][1] != "0":
        flat_bad += 1
print("samples", n, "| fields beyond rounding:", len(bad), "| unparsed:", skipped, "| flat column not the stated no-hiding/none/0:", flat_bad)
print("worst error as a multiple of the printed rounding step (<= 1 means correct to the last printed digit):", {k: round(v, 3) for k, v in worst.items()})
for b in bad[:12]:
    print("  MISMATCH", b)
