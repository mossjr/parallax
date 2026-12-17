"""Independent oracle for Parallax Demo 6, "The lunar eclipse" (stdlib only; shares no code with src/core).

Inputs it fetches itself (cached under $ECL_CACHE, default ./.cache next to this file; the cache is not committed):
  * JPL Horizons geocentric vectors of the Sun (10) and Moon (301), light-time and stellar-aberration corrected (VEC_CORR LT+S), 1-minute rows.
  * NASA's Five Millennium Catalog of Lunar Eclipses, decade table (eclipse.gsfc.nasa.gov/LEcat5/LE2001-2100.html): time of greatest eclipse
    (TD, Delta T), gamma, penumbral and umbral magnitude, and the penumbral, partial and total durations in minutes.
  * NASA's per-eclipse contact lists, typed into CONTACTS_NASA below from the chart PDFs read by me (LEplot/LEplot2001/LE<date>T.pdf), two eclipses.

Two shadow conventions, both computed from the same Horizons vectors:
  nasa : the angular rule on NASA's shadow page (LEcat5/shadow.html, eq. 1-5 and 1-6): Ru = 1.01 Pm - Ss + Ps and Rp = 1.01 Pm + Ss + Ps,
         with Pm the Moon's horizontal parallax, Ss the Sun's semi-diameter, Ps the Sun's parallax; the Moon is in contact when the angle between it
         and the anti-solar point equals Ru or Rp plus (or minus) the Moon's semi-diameter. This reproduces NASA's own published numbers.
  cone : the design in ARCHITECTURE 6.8.1: two cones about the Sun-Earth axis, half-angles sin(au) = (Rs - Re)/D and sin(ap) = (Rs + Re)/D, radii
         at axial distance a of  k (Re - a tan au)  and  k (Re + a tan ap),  k = 1 + enlargement;  contacts are rho = r +/- Rm, rho the Moon's
         distance from the axis.  Rs 695,700 km, Re 6,378.137 km, Rm 1,737.4 km.
Usage:  python3 oracle.py contacts       # contact times for the 11 catalogued eclipses, both conventions, against NASA
        python3 oracle.py altitude       # Horizons topocentric Moon and Sun altitudes for observers at the contacts (JSON to stdout)
        python3 oracle.py selenelion     # the Cape and Pacific clusters of 6.8.6 against Horizons refracted altitudes
"""
import hashlib, json, math, os, re, subprocess, sys, urllib.parse
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get("ECL_CACHE") or os.path.join(HERE, ".cache")
os.makedirs(CACHE, exist_ok=True)
D2R = math.pi / 180
RS_KM, RE_KM, RM_KM = 695_700.0, 6378.137, 1737.4
RE_NASA, RM_NASA_RATIO, RS_AU_ARCSEC, PS_AU_ARCSEC = 6378.14, 0.2725076, 959.63, 8.794
AU_KM = 149_597_870.7

ECLIPSES = ["2021-05-26", "2021-11-19", "2022-05-16", "2022-11-08", "2025-03-14", "2025-09-07", "2026-03-03", "2026-08-28", "2028-12-31", "2029-06-26", "2029-12-20"]
# NASA contact lists (UT, seconds resolution) read from the per-eclipse chart PDFs: P1 U1 U2 U3 U4 P4. None where the eclipse has no such phase.
CONTACTS_NASA = {
    "2025-09-07": ["15:28:21", "16:27:02", "17:30:41", "18:52:47", "19:56:26", "20:55:00"],
    "2026-03-03": ["08:44:22", "09:50:00", "11:04:26", "12:02:45", "13:17:10", "14:22:59"],
}
OBSERVERS = {"Hervey Bay": (-25.29, 152.84, 0), "London": (51.50722, -0.1275, 0), "Quito": (-0.22, -78.5125, 2850), "Calgary": (51.0475, -114.0625, 1045), "Perth": (-32.0, 115.9, 0), "Tokyo": (35.68972, 139.69222, 0)}


def fetch(url):
    """curl, not urllib: some Python builds on macOS cannot verify the JPL and NASA certificate chains."""
    r = subprocess.run(["curl", "-sL", "-m", "90", "-A", "Mozilla/5.0 (QA oracle)", url], capture_output=True)
    if r.returncode != 0 or not r.stdout:
        raise RuntimeError("curl failed for " + url[:80])
    return r.stdout


def stable(params):
    return hashlib.sha1(json.dumps(params, sort_keys=True).encode()).hexdigest()[:12]


def horizons(command, start, stop, step, **kw):
    """One Horizons request, cached by its parameters. Returns the text between $$SOE and $$EOE as a list of CSV rows."""
    params = {"format": "text", "COMMAND": "'%s'" % command, "OBJ_DATA": "'NO'", "MAKE_EPHEM": "'YES'", "START_TIME": "'%s'" % start, "STOP_TIME": "'%s'" % stop,
              "STEP_SIZE": "'%s'" % step, "CSV_FORMAT": "'YES'", "TIME_TYPE": "'UT'"}
    params.update(kw)
    path = os.path.join(CACHE, "hz_" + stable(params) + ".txt")
    if not os.path.exists(path):
        open(path, "w").write(fetch("https://ssd.jpl.nasa.gov/api/horizons.api?" + urllib.parse.urlencode(params)).decode())
    txt = open(path).read()
    if "$$SOE" not in txt:
        os.remove(path)
        raise RuntimeError("Horizons gave no table: " + txt[-400:])
    return [r for r in txt.split("$$SOE")[1].split("$$EOE")[0].strip().split("\n") if r.strip()]


def parse_time(s):
    s = s.strip().replace("A.D. ", "")
    return datetime.strptime(s[:20], "%Y-%b-%d %H:%M:%S").replace(tzinfo=timezone.utc).timestamp()


def vectors(body, t0, t1):
    rows = horizons(body, t0, t1, "1 min", EPHEM_TYPE="'VECTORS'", CENTER="'500@399'", VEC_TABLE="'1'", VEC_CORR="'LT+S'", OUT_UNITS="'KM-S'")
    out = []
    for r in rows:
        c = [x.strip() for x in r.split(",")]
        out.append((parse_time(c[1]), (float(c[2]), float(c[3]), float(c[4]))))
    return out


def lerp3(a, b, f):
    return tuple(a[i] + (b[i] - a[i]) * f for i in range(3))


class Track:
    """Linear interpolation of the 1-minute rows (the Moon's position error from this is under a metre)."""
    def __init__(self, rows):
        self.t = [r[0] for r in rows]; self.v = [r[1] for r in rows]; self.t0 = self.t[0]; self.dt = self.t[1] - self.t[0]
    def at(self, t):
        x = (t - self.t0) / self.dt; i = max(0, min(len(self.t) - 2, int(math.floor(x)))); return lerp3(self.v[i], self.v[i + 1], x - i)


norm = lambda v: math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2)
dot = lambda a, b: a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
sub = lambda a, b: (a[0] - b[0], a[1] - b[1], a[2] - b[2])
mul = lambda a, s: (a[0] * s, a[1] * s, a[2] * s)


def geom_nasa(S, M):
    """Angular separation theta between the Moon and the anti-solar point, and NASA's Ru, Rp, Sm (all radians)."""
    dS, dM = norm(S), norm(M)
    pm = math.asin(RE_NASA / dM); ss = RS_AU_ARCSEC / 3600 * D2R / (dS / AU_KM); ps = PS_AU_ARCSEC / 3600 * D2R / (dS / AU_KM)
    sm = RM_NASA_RATIO * pm
    theta = math.acos(max(-1, min(1, dot(M, mul(S, -1)) / (dM * dS))))
    return theta, 1.01 * pm - ss + ps, 1.01 * pm + ss + ps, sm, pm, dM


def geom_cone(S, M, enlargement=0.01, mode="doc"):
    """Axial distance a, offset rho, umbra and penumbra radii (km) at the Moon. mode "doc": ARCHITECTURE 6.8.1 as written, k applied to the whole radius k(Re -/+ a tan);
    mode "danjon": the enlargement on the Earth's radius only, k Re -/+ a tan (the form NASA's parallax rule has)."""
    D = norm(S); axis = mul(S, -1 / D)
    a = dot(M, axis); rho = norm(sub(M, mul(axis, a)))
    au = math.asin((RS_KM - RE_KM) / D); ap = math.asin((RS_KM + RE_KM) / D); k = 1 + enlargement
    if mode == "danjon":
        return a, rho, k * RE_KM - a * math.tan(au), k * RE_KM + a * math.tan(ap)
    return a, rho, k * (RE_KM - a * math.tan(au)), k * (RE_KM + a * math.tan(ap))


def bisect(f, lo, hi, n=60):
    flo = f(lo)
    for _ in range(n):
        mid = (lo + hi) / 2
        if (f(mid) > 0) == (flo > 0): lo, flo = mid, f(mid)
        else: hi = mid
    return (lo + hi) / 2


def golden_min(f, lo, hi):
    g = (math.sqrt(5) - 1) / 2; a, b = lo, hi
    for _ in range(80):
        c, d = b - g * (b - a), a + g * (b - a)
        if f(c) < f(d): b = d
        else: a = c
    return (a + b) / 2


def compute(eid, enlargement=0.01):
    d = datetime.strptime(eid, "%Y-%m-%d").replace(tzinfo=timezone.utc)
    t0 = (d - timedelta(hours=1)).strftime("%Y-%m-%d %H:%M"); t1 = (d + timedelta(days=1, hours=1)).strftime("%Y-%m-%d %H:%M")
    # one request spanning the UT day plus margins; the eclipse is found inside it
    S, M = Track(vectors("10", t0, t1)), Track(vectors("301", t0, t1))
    ts = [S.t0 + 60 * i for i in range(0, len(S.t) - 1)]
    theta = lambda t: geom_nasa(S.at(t), M.at(t))[0]
    tmin = min(ts, key=theta); tg = golden_min(theta, tmin - 120, tmin + 120)
    res = {"greatest_ut": tg}
    for conv in ("nasa", "cone", "danjon"):
        if conv == "nasa":
            def gap(kind, sgn):
                def f(t):
                    th, ru, rp, sm, pm, dm = geom_nasa(S.at(t), M.at(t)); return th - ({"P": rp + sm, "U": ru + sm, "T": ru - sm}[kind])
                return f
        else:
            def gap(kind, sgn, conv=conv):
                def f(t):
                    a, rho, ru, rp = geom_cone(S.at(t), M.at(t), enlargement, conv); return rho - ({"P": rp + RM_KM, "U": ru + RM_KM, "T": ru - RM_KM}[kind])
                return f
        out = {}
        for kind, names in (("P", ("P1", "P4")), ("U", ("U1", "U4")), ("T", ("U2", "U3"))):
            f = gap(kind, 0)
            if f(tg) > 0: out[names[0]] = out[names[1]] = None; continue
            out[names[0]] = bisect(f, tg - 5 * 3600, tg); out[names[1]] = bisect(f, tg, tg + 5 * 3600)
        if conv == "nasa":
            th, ru, rp, sm, pm, dm = geom_nasa(S.at(tg), M.at(tg))
            out["gamma_abs"] = th * dm / RE_NASA; out["umag"] = (ru + sm - th) / (2 * sm); out["pmag"] = (rp + sm - th) / (2 * sm)
        else:
            a, rho, ru, rp = geom_cone(S.at(tg), M.at(tg), enlargement, conv)
            out["umag"] = (ru + RM_KM - rho) / (2 * RM_KM); out["pmag"] = (rp + RM_KM - rho) / (2 * RM_KM); out["umbra_moon_radii"] = ru / RM_KM
        res[conv] = out
    return res


def fmt(t): return datetime.fromtimestamp(t, timezone.utc).strftime("%H:%M:%S") if t else "   -    "


def nasa_catalogue():
    path = os.path.join(CACHE, "LE2001-2100.html")
    if not os.path.exists(path):
        open(path, "wb").write(fetch("https://eclipse.gsfc.nasa.gov/LEcat5/LE2001-2100.html"))
    out = {}
    mon = {m: i + 1 for i, m in enumerate("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split())}
    for line in open(path, encoding="latin-1").read().split("\n"):
        txt = re.sub(r"<[^>]+>", " ", line)
        m = re.search(r"(\d{4}) ([A-Z][a-z]{2}) (\d\d)\s+(\d\d):(\d\d):(\d\d)\s+(\d+)\s+(\d+)\s+(\d+)\s+([TPN][-+]?)\s+\S+\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)(?:\s+(-?[\d.]+))?", txt)
        if not m or m.group(2) not in mon: continue
        y, mo, dd = int(m.group(1)), mon[m.group(2)], int(m.group(3))
        out["%04d-%02d-%02d" % (y, mo, dd)] = dict(td=(int(m.group(4)), int(m.group(5)), int(m.group(6))), dT=int(m.group(7)), type=m.group(10)[0], gamma=float(m.group(11)), pmag=float(m.group(12)), umag=float(m.group(13)),
                                                     pen_min=float(m.group(14)), par_min=float(m.group(15)), tot_min=float(m.group(16)) if m.group(16) else 0.0)
    return out


def cmd_contacts():
    cat = nasa_catalogue(); worst_cat = {"greatest": 0, "pen": 0, "par": 0, "tot": 0, "umag": 0, "pmag": 0, "gamma": 0}; worst_cone = 0; worst_pub = 0
    print("%-11s %-6s | NASA catalogue greatest UT, then ours (nasa rule) | durations pen/par/tot min: NASA vs ours | umbral mag NASA vs ours (nasa rule, cone)" % ("eclipse", "type"))
    for e in ECLIPSES:
        c = cat[e]; r = compute(e); n = r["nasa"]; k = r["cone"]
        h, mi, s = c["td"]; greatest_ut = datetime.strptime(e, "%Y-%m-%d").replace(tzinfo=timezone.utc).timestamp() + h * 3600 + mi * 60 + s - c["dT"]
        dg = r["greatest_ut"] - greatest_ut
        dur = lambda a, b: (n[b] - n[a]) / 60 if n.get(a) else 0.0
        pen, par, tot = dur("P1", "P4"), dur("U1", "U4"), dur("U2", "U3")
        worst_cat["greatest"] = max(worst_cat["greatest"], abs(dg)); worst_cat["pen"] = max(worst_cat["pen"], abs(pen - c["pen_min"])); worst_cat["par"] = max(worst_cat["par"], abs(par - c["par_min"])); worst_cat["tot"] = max(worst_cat["tot"], abs(tot - c["tot_min"]))
        worst_cat["umag"] = max(worst_cat["umag"], abs(n["umag"] - c["umag"])); worst_cat["pmag"] = max(worst_cat["pmag"], abs(n["pmag"] - c["pmag"])); worst_cat["gamma"] = max(worst_cat["gamma"], abs(n["gamma_abs"] - abs(c["gamma"])))
        print("%-11s %-6s | greatest %s (diff %+5.1f s) | pen %6.1f/%6.1f par %6.1f/%6.1f tot %5.1f/%5.1f | umag %.4f vs %.4f (cone %.4f) | umbra %.3f Moon radii" % (e, c["type"], fmt(r["greatest_ut"]), dg, c["pen_min"], pen, c["par_min"], par, c["tot_min"], tot, c["umag"], n["umag"], k["umag"], k["umbra_moon_radii"]))
        # cone model against the nasa-rule times: the app should land inside one minute at k = 1.01
        for nm in ("P1", "U1", "U2", "U3", "U4", "P4"):
            if n.get(nm) and k.get(nm): worst_cone = max(worst_cone, abs(k[nm] - n[nm]))
        if e in CONTACTS_NASA:
            names = ["P1", "U1", "U2", "U3", "U4", "P4"]; base = datetime.strptime(e, "%Y-%m-%d").replace(tzinfo=timezone.utc).timestamp()
            line = []
            for nm, hhmmss in zip(names, CONTACTS_NASA[e]):
                hh, mm, ss = [int(x) for x in hhmmss.split(":")]; pub = base + hh * 3600 + mm * 60 + ss
                line.append("%s nasa-rule %+4.0f s, cone k=1.01 %+4.0f s" % (nm, n[nm] - pub, k[nm] - pub)); worst_pub = max(worst_pub, abs(n[nm] - pub), abs(k[nm] - pub))
            print("   vs published contact list:", " | ".join(line))
    print("\nworst differences from the NASA catalogue over 11 eclipses (nasa rule): greatest %.1f s, durations pen %.2f par %.2f tot %.2f min, umbral mag %.4f, penumbral mag %.4f, gamma %.4f" % tuple(worst_cat[k] for k in ("greatest", "pen", "par", "tot", "umag", "pmag", "gamma")))
    print("worst difference, cone model k=1.01 against nasa-rule contacts (all 11): %.1f s; against the two published lists: %.1f s" % (worst_cone, worst_pub))


def observer_table(body, lat, lon, alt_m, times, refract):
    """Horizons observer table, apparent azimuth and elevation, at explicit UT instants."""
    tl = " ".join("'%.6f'" % (2440587.5 + t / 86400) for t in times)
    params = {"format": "text", "COMMAND": "'%s'" % body, "OBJ_DATA": "'NO'", "MAKE_EPHEM": "'YES'", "EPHEM_TYPE": "'OBSERVER'", "CENTER": "'coord@399'", "COORD_TYPE": "'GEODETIC'",
              "SITE_COORD": "'%.6f,%.6f,%.4f'" % (lon, lat, alt_m / 1000), "TLIST": tl, "TLIST_TYPE": "'JD'", "QUANTITIES": "'4,13'", "ANG_FORMAT": "'DEG'", "CSV_FORMAT": "'YES'",
              "APPARENT": "'REFRACTED'" if refract else "'AIRLESS'", "TIME_TYPE": "'UT'"}
    path = os.path.join(CACHE, "ob_" + stable(params) + ".txt")
    if not os.path.exists(path):
        open(path, "w").write(fetch("https://ssd.jpl.nasa.gov/api/horizons.api?" + urllib.parse.urlencode(params)).decode())
    txt = open(path).read()
    if "$$SOE" not in txt: os.remove(path); raise RuntimeError(txt[-300:])
    out = []
    for r in txt.split("$$SOE")[1].split("$$EOE")[0].strip().split("\n"):
        c = [x.strip() for x in r.split(",")]
        nums = [x for x in c[2:] if re.fullmatch(r"-?[\d.]+", x)]
        out.append({"az": float(nums[0]), "el": float(nums[1]), "diam_arcsec": float(nums[2]) if len(nums) > 2 else None})
    return out


def cmd_altitude():
    res = {}
    for e in ("2025-09-07", "2026-03-03"):
        r = compute(e); n = r["nasa"]; times = [n[k] for k in ("P1", "U1", "U2") ] + [r["greatest_ut"]] + [n[k] for k in ("U3", "U4", "P4")]
        for name, (lat, lon, alt) in OBSERVERS.items():
            moon = observer_table("301", lat, lon, alt, times, False); mref = observer_table("301", lat, lon, alt, times, True)
            res.setdefault(e, {})[name] = [{"utc": datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "contact": c, "moon_alt_airless": m["el"], "moon_az": m["az"], "moon_alt_refracted": mr["el"]}
                                           for t, c, m, mr in zip(times, ["P1", "U1", "U2", "Greatest", "U3", "U4", "P4"], moon, mref)]
    print(json.dumps(res, indent=1))


def cmd_selenelion():
    """Does the stored preset hold? Both upper limbs above the refracted horizon, with Horizons' own refraction and apparent diameters."""
    cases = [("Cape coast cluster, U1 2025-09-07", -38.0, 18.0, "2025-09-07", "16:20:00", "16:36:00"), ("Pacific cluster, U4 2025-09-07", 8.0, 150.0, "2025-09-07", "19:48:00", "20:00:00")]
    for name, lat, lon, day, a, b in cases:
        d0 = datetime.strptime(day + " " + a, "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc).timestamp(); d1 = datetime.strptime(day + " " + b, "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc).timestamp()
        times = [d0 + 60 * i for i in range(int((d1 - d0) / 60) + 1)]
        sun = observer_table("10", lat, lon, 0, times, True); moon = observer_table("301", lat, lon, 0, times, True)
        print(name, "(lat %.1f lon %.1f)" % (lat, lon))
        for t, s, m in zip(times, sun, moon):
            sl = s["el"] + (s["diam_arcsec"] or 0) / 7200; ml = m["el"] + (m["diam_arcsec"] or 0) / 7200
            print("  %s  Sun centre %+6.2f upper limb %+6.2f | Moon centre %+6.2f upper limb %+6.2f | both limbs up: %s" % (fmt(t), s["el"], sl, m["el"], ml, sl > 0 and ml > 0))


def cmd_presets():
    """Check the app's stored selenelion presets (a JSON list dumped from selenelionAt, path in $SEL_JSON) against Horizons' refracted altitudes."""
    sel = json.load(open(os.environ["SEL_JSON"]))["sel"]; worst = 0; bad = 0
    print("%-11s %-8s | Horizons upper limb Sun, Moon | smaller (Horizons) | app stored / app recomputed | diff" % ("eclipse", "kind"))
    for p in sel:
        t = datetime.strptime(p["utc"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).timestamp()
        s_ = observer_table("10", p["lat"], p["lon"], 0, [t], True)[0]; m_ = observer_table("301", p["lat"], p["lon"], 0, [t], True)[0]
        sl = s_["el"] + s_["diam_arcsec"] / 7200; ml = m_["el"] + m_["diam_arcsec"] / 7200; hz = min(sl, ml); d = p["stored"] - hz; worst = max(worst, abs(d)); bad += hz <= 0
        print("%-11s %-8s | %+7.3f %+7.3f | %+7.3f | %+7.3f / %+7.3f | %+.3f" % (p["id"], p["kind"], sl, ml, hz, p["stored"], p["coreMargin"], d))
    print("worst |stored margin - Horizons| = %.3f deg; presets where Horizons says a limb is below the horizon: %d of %d" % (worst, bad, len(sel)))


if __name__ == "__main__":
    {"contacts": cmd_contacts, "altitude": cmd_altitude, "selenelion": cmd_selenelion, "presets": cmd_presets}[sys.argv[1] if len(sys.argv) > 1 else "contacts"]()
