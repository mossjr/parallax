#!/usr/bin/env python3
"""Parallax sky-core oracle (QA). Compares src/core with INDEPENDENT references and prints PASS/FAIL per check.

References, in order of independence:
  * PyEphem 4.x (a full ephemeris; the core uses a low-precision Meeus series, so this is a genuinely different method)
  * NOAA solar-calculator equations, implemented here from the published formulas (same family as Meeus, so used for sunrise/sunset only)
  * plain trigonometry written out here, for the disc map and the flat-model numbers
  * timeanddate.com published times, from the fixture in src/core/fixtures (checked against the live site separately)

Setup (my own venv, nothing installed globally):
  python3 -m venv /tmp/oracle-venv && /tmp/oracle-venv/bin/pip install ephem
Run from the repo root, with node_modules available (esbuild is bundled with vite):
  /tmp/oracle-venv/bin/python scripts/sky-oracle/oracle.py [--json out.json]

No network, no secrets, no personal data. Exit code 1 if any check fails.
"""
import datetime as dt
import json
import math
import os
import statistics
import subprocess
import sys
import tempfile

import ephem

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
UTC = dt.timezone.utc
R_KM = 6371.0088  # geo.ts EARTH_RADIUS_KM; the flat model's scale
MS_DAY = 86400000

PLACES = {
    "Hervey Bay": (-25.2882, 152.8531),
    "Sydney": (-33.8688, 151.2093),
    "Reykjavik": (64.1466, -21.9426),
    "Quito": (-0.1807, -78.4678),
    "Cape Town": (-33.9249, 18.4241),
    "McMurdo": (-77.8419, 166.6863),
    "Tromso": (69.6492, 18.9553),
    "London": (51.5072, -0.1276),
    "Singapore": (1.3521, 103.8198),
    "Punta Arenas": (-53.1638, -70.9171),
}
DATES = ["2026-03-20", "2026-06-21", "2026-09-23", "2026-12-14", "2026-12-21"]

results = []  # (section, name, ok, detail)


def check(section, name, ok, detail=""):
    results.append((section, name, bool(ok), detail))


def ms(d: dt.datetime) -> int:
    return int(round(d.timestamp() * 1000))


def utc(y, m, d, h=0, mi=0, s=0):
    return dt.datetime(y, m, d, h, mi, s, tzinfo=UTC)


def from_ms(v):
    return dt.datetime.fromtimestamp(v / 1000, tz=UTC)


# ---------------------------------------------------------------- core runner
def core(ops):
    esbuild = os.path.join(ROOT, "node_modules", ".bin", "esbuild")
    with tempfile.TemporaryDirectory() as td:
        bundle = os.path.join(td, "run.mjs")
        subprocess.run([esbuild, os.path.join(ROOT, "scripts/sky-oracle/run.ts"), "--bundle", "--platform=node", "--format=esm", f"--outfile={bundle}", "--log-level=error"], check=True, cwd=ROOT)
        cases = os.path.join(td, "cases.json")
        with open(cases, "w") as f:
            json.dump(ops, f)
        out = subprocess.run(["node", bundle, cases], check=True, capture_output=True, text=True).stdout
    return json.loads(out)


# ---------------------------------------------------------------- references
def observer(lat, lon, when, pressure=0, horizon="0"):
    o = ephem.Observer()
    o.lat, o.lon = math.radians(lat), math.radians(lon)
    o.elevation = 0
    o.pressure = pressure
    o.horizon = horizon
    o.date = when.replace(tzinfo=None)
    return o


def ephem_sun_altaz(lat, lon, when):
    o = observer(lat, lon, when)
    s = ephem.Sun(o)
    return math.degrees(s.alt), math.degrees(s.az)


def ephem_star_altaz(ra_deg, dec_deg, lat, lon, when):
    b = ephem.FixedBody()
    b._ra, b._dec, b._epoch = math.radians(ra_deg), math.radians(dec_deg), ephem.J2000
    o = observer(lat, lon, when)
    b.compute(o)
    return math.degrees(b.alt), math.degrees(b.az)


def local_solar_day_start(epoch_ms, lon):
    off = lon / 15 * 3600000
    return math.floor((epoch_ms + off) / MS_DAY) * MS_DAY - off


def noaa_events(day_utc: dt.date, lat, lon):
    """NOAA solar calculator. Returns (sunrise_ms, sunset_ms) for the UTC date or (None, None) in polar conditions. Standard -0.833 deg."""

    def at(jd):
        T = (jd - 2451545.0) / 36525.0
        L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360
        M = 357.52911 + T * (35999.05029 - 0.0001537 * T)
        e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T)
        Mr = math.radians(M)
        C = math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T)) + math.sin(2 * Mr) * (0.019993 - 0.000101 * T) + math.sin(3 * Mr) * 0.000289
        true_long = L0 + C
        omega = 125.04 - 1934.136 * T
        lam = true_long - 0.00569 - 0.00478 * math.sin(math.radians(omega))
        eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60
        eps = eps0 + 0.00256 * math.cos(math.radians(omega))
        dec = math.asin(math.sin(math.radians(eps)) * math.sin(math.radians(lam)))
        y = math.tan(math.radians(eps / 2)) ** 2
        l0r = math.radians(L0)
        eq = 4 * math.degrees(y * math.sin(2 * l0r) - 2 * e * math.sin(Mr) + 4 * e * y * math.sin(Mr) * math.cos(2 * l0r) - 0.5 * y * y * math.sin(4 * l0r) - 1.25 * e * e * math.sin(2 * Mr))
        return dec, eq

    def jd_of(minutes_utc):
        base = dt.datetime(day_utc.year, day_utc.month, day_utc.day, tzinfo=UTC)
        t = base + dt.timedelta(minutes=minutes_utc)
        return t.timestamp() / 86400 + 2440587.5

    phi = math.radians(lat)
    rise = sett = 720 - 4 * lon
    for _ in range(3):  # refine: re-evaluate the sun at the event time
        for which in ("rise", "set"):
            dec, eq = at(jd_of(rise if which == "rise" else sett))
            c = math.cos(math.radians(90.833)) / (math.cos(phi) * math.cos(dec)) - math.tan(phi) * math.tan(dec)
            if c < -1 or c > 1:
                return None, None
            ha = math.degrees(math.acos(c))
            if which == "rise":
                rise = 720 - 4 * (lon + ha) - eq
            else:
                sett = 720 - 4 * (lon - ha) - eq
    base_ms = ms(dt.datetime(day_utc.year, day_utc.month, day_utc.day, tzinfo=UTC))
    return base_ms + rise * 60000, base_ms + sett * 60000


# ---------------------------------------------------------------- 1. sunrise / sunset
def sun_events():
    sec = "sun events"
    cases = []
    ops = []
    for name, (lat, lon) in PLACES.items():
        for ds in DATES:
            d = dt.date.fromisoformat(ds)
            noon_local = ms(utc(d.year, d.month, d.day, 12)) - lon / 15 * 3600000
            cases.append((name, ds, lat, lon, noon_local))
            ops.append({"op": "sunEvents", "lat": lat, "lon": lon, "epochMs": noon_local})
    res = core(ops)
    worst_e, worst_n, worst_en, n_cmp, bad, states = 0, 0, 0, 0, [], 0
    for (name, ds, lat, lon, epoch), r in zip(cases, res):
        if "error" in r:
            bad.append(f"{name} {ds}: core error {r['error']}")
            continue
        start = local_solar_day_start(epoch, lon)
        end = start + MS_DAY
        # ephem: state by sampling, then rise and set
        samples = []
        for k in range(0, 145):
            t = from_ms(start + k * 600000)
            samples.append(ephem_sun_altaz(lat, lon, t)[0])
        thr = -0.833
        exp_state = "midnight-sun" if min(samples) > thr else "polar-night" if max(samples) < thr else "normal"
        margin = min(abs(a - thr) for a in samples)
        if r["state"] != exp_state:
            bad.append(f"{name} {ds}: state core={r['state']} ephem={exp_state} (closest approach to threshold {margin:.2f} deg)")
            continue
        states += 1
        if exp_state != "normal":
            continue
        o = observer(lat, lon, from_ms(start), pressure=0, horizon="-0:34")
        try:
            er = ephem.Sun()
            e_rise = o.next_rising(er).datetime().replace(tzinfo=UTC)
            e_set = o.next_setting(er).datetime().replace(tzinfo=UTC)
        except (ephem.AlwaysUpError, ephem.NeverUpError):
            bad.append(f"{name} {ds}: ephem has no rise/set but core has")
            continue
        n_r, n_s = noaa_events(dt.date.fromisoformat(ds), lat, lon)
        # NOAA is evaluated for a UTC date; pick the UTC dates around the window and take the event inside it
        def pick(kind):
            best = None
            for dd in (-1, 0, 1):
                a, b = noaa_events(dt.date.fromisoformat(ds) + dt.timedelta(days=dd), lat, lon)
                v = a if kind == "rise" else b
                if v is not None and start - 3600000 <= v < end + 3600000:
                    best = v if best is None or abs(v - (r["sunrise"] if kind == "rise" else r["sunset"])) < abs(best - (r["sunrise"] if kind == "rise" else r["sunset"])) else best
            return best
        for kind, c_ms, e_dt in (("sunrise", r["sunrise"], e_rise), ("sunset", r["sunset"], e_set)):
            if c_ms is None:
                bad.append(f"{name} {ds}: core {kind} missing")
                continue
            if not (start <= e_dt.timestamp() * 1000 < end):
                continue  # ephem's next event fell outside the same window: not comparable
            dm = abs(c_ms - e_dt.timestamp() * 1000) / 60000
            n_cmp += 1
            if kind == "sunrise":
                worst_e = max(worst_e, dm)
            else:
                worst_e = max(worst_e, dm)
            nv = pick("rise" if kind == "sunrise" else "set")
            if nv is not None:
                worst_n = max(worst_n, abs(c_ms - nv) / 60000)
                worst_en = max(worst_en, abs(e_dt.timestamp() * 1000 - nv) / 60000)
            if dm > 2:
                bad.append(f"{name} {ds} {kind}: core vs ephem {dm:.2f} min")
    check(sec, f"sunrise/sunset vs PyEphem, {len(PLACES)} places x {len(DATES)} dates ({n_cmp} events), tolerance 2 min", not bad and n_cmp > 0, f"worst {worst_e:.2f} min; NOAA vs core worst {worst_n:.2f} min, NOAA vs PyEphem worst {worst_en:.2f} min; states agreed on {states}/{len(cases)}. " + "; ".join(bad[:6]))
    # states we expect by physics
    idx = {(c[0], c[1]): r for c, r in zip(cases, res)}
    expect = [("Reykjavik", "2026-06-21", "normal"), ("Tromso", "2026-06-21", "midnight-sun"), ("Tromso", "2026-12-21", "polar-night"), ("McMurdo", "2026-12-21", "midnight-sun"), ("McMurdo", "2026-06-21", "polar-night"), ("Quito", "2026-03-20", "normal")]
    miss = [f"{p} {d}: got {idx[(p, d)].get('state')} want {w}" for p, d, w in expect if idx[(p, d)].get("state") != w]
    check(sec, "polar day and night states (Tromso, McMurdo, Reykjavik, Quito)", not miss, "; ".join(miss) or "all six as expected; the app must show words for the two polar states (UI check)")


def published_table():
    sec = "sun events"
    fx = json.load(open(os.path.join(ROOT, "src/core/fixtures/published-hervey-bay.json")))
    lat, lon = fx["place"]["lat"], fx["place"]["lon"]
    off = fx["place"]["utcOffsetHours"]
    ops = []
    for d in fx["days"]:
        y, m, dd = map(int, d["date"].split("-"))
        ops.append({"op": "sunEvents", "lat": lat, "lon": lon, "epochMs": ms(utc(y, m, dd, 12)) - off * 3600000})
    res = core(ops)
    worst, bad = 0, []
    for d, r in zip(fx["days"], res):
        for kind in ("sunrise", "sunset"):
            hh, mm = map(int, d[kind].split(":"))
            y, m, dd = map(int, d["date"].split("-"))
            pub = ms(utc(y, m, dd, hh, mm)) - off * 3600000
            diff = abs(r[kind] - pub) / 60000
            worst = max(worst, diff)
            if diff > 2:
                bad.append(f"{d['date']} {kind} {diff:.2f}")
    check(sec, f"Hervey Bay vs the timeanddate.com fixture, {len(fx['days'])} dates, tolerance 2 min", not bad, f"worst {worst:.2f} min (the site rounds to the minute). " + "; ".join(bad))


# ---------------------------------------------------------------- 2. sun position, subsolar, terminator, sidereal
def sun_position():
    sec = "sun position"
    cases, ops = [], []
    for name, (lat, lon) in PLACES.items():
        for ds in DATES:
            d = dt.date.fromisoformat(ds)
            for h in (0, 4, 8, 12, 16, 20):
                t = utc(d.year, d.month, d.day, h, 17)
                cases.append((name, t, lat, lon))
                ops.append({"op": "sunAltAz", "lat": lat, "lon": lon, "epochMs": ms(t)})
    res = core(ops)
    wa, wz, bad = 0, 0, []
    for (name, t, lat, lon), r in zip(cases, res):
        ea, ez = ephem_sun_altaz(lat, lon, t)
        da = abs(r["altDeg"] - ea)
        wa = max(wa, da)
        dz = abs((r["azDeg"] - ez + 180) % 360 - 180)
        if ea < 85 and ea > -85:
            wz = max(wz, dz)
            if dz > 0.1:
                bad.append(f"{name} {t:%m-%d %H:%M} az {dz:.3f}")
        if da > 0.03:
            bad.append(f"{name} {t:%m-%d %H:%M} alt {da:.3f}")
    check(sec, f"sun altitude and azimuth vs PyEphem, {len(cases)} instants (geometric, no refraction)", not bad, f"worst alt {wa:.4f} deg, worst az {wz:.4f} deg (az skipped within 5 deg of the zenith/nadir). " + "; ".join(bad[:5]))

    # subsolar point
    insts = [utc(2026, m, d, h) for (m, d) in ((3, 20), (6, 21), (9, 23), (12, 21)) for h in (0, 6, 12, 18)]
    res = core([{"op": "subsolar", "epochMs": ms(t)} for t in insts])
    wl, wo, bad = 0, 0, []
    for t, r in zip(insts, res):
        o = observer(0, 0, t)
        s = ephem.Sun(o)
        dec = math.degrees(s.g_dec)
        lon = (math.degrees(s.g_ra) - math.degrees(o.sidereal_time()) + 180) % 360 - 180
        wl = max(wl, abs(r["lat"] - dec))
        wo = max(wo, abs((r["lon"] - lon + 180) % 360 - 180))
    check(sec, "subsolar point vs PyEphem (declination and longitude), 16 instants", wl < 0.02 and wo < 0.05, f"worst lat {wl:.4f} deg, lon {wo:.4f} deg")
    sols = core([{"op": "subsolar", "epochMs": ms(utc(2026, 6, 21, 3, 25))}, {"op": "subsolar", "epochMs": ms(utc(2026, 12, 21, 15, 50))}, {"op": "subsolar", "epochMs": ms(utc(2026, 3, 20, 14, 46))}])
    check(sec, "solar declination at the solstices and equinox (about +23.44, -23.44, 0)", abs(sols[0]["lat"] - 23.44) < 0.05 and abs(sols[1]["lat"] + 23.44) < 0.05 and abs(sols[2]["lat"]) < 0.1, f"{sols[0]['lat']:.3f}, {sols[1]['lat']:.3f}, {sols[2]['lat']:.3f}")

    # terminator
    bad, worst = [], 0
    for t in (utc(2026, 3, 20, 12), utc(2026, 6, 21, 4), utc(2026, 9, 23, 20), utc(2026, 12, 21, 9)):
        pts = core([{"op": "terminator", "epochMs": ms(t), "n": 72}])[0]
        for p in pts[::2]:
            a, _ = ephem_sun_altaz(p["lat"], p["lon"], t)
            worst = max(worst, abs(a))
            if abs(a) > 0.05:
                bad.append(f"{t:%m-%d} ({p['lat']:.1f},{p['lon']:.1f}) alt {a:.3f}")
    check(sec, "terminator points have the sun on the horizon (PyEphem altitude), 4 dates x 37 points", not bad, f"worst |alt| {worst:.4f} deg. " + "; ".join(bad[:4]))
    # random day/night agreement away from the terminator
    import random

    rnd = random.Random(7)
    t = utc(2026, 12, 14, 7, 30)
    pts = [(rnd.uniform(-85, 85), rnd.uniform(-180, 180)) for _ in range(60)]
    res = core([{"op": "sunAltAz", "lat": la, "lon": lo, "epochMs": ms(t)} for la, lo in pts])
    mism = [p for p, r in zip(pts, res) if abs(r["altDeg"]) > 1 and (r["altDeg"] > 0) != (ephem_sun_altaz(p[0], p[1], t)[0] > 0)]
    check(sec, "lit or dark at 60 random points agrees with PyEphem (points within 1 deg of the horizon skipped)", not mism, f"{len(mism)} disagreements")


def sidereal():
    sec = "sidereal time and stars"
    r = core([{"op": "gmst", "epochMs": ms(utc(2000, 1, 1, 12))}])[0]["deg"]
    check(sec, "GMST at J2000.0 = 280.46061837 deg (18h 41m 50.55s, the standard value)", abs(r - 280.46061837) < 0.001, f"{r:.6f}")
    import random

    rnd = random.Random(11)
    insts = [utc(2026, 1, 1) + dt.timedelta(minutes=rnd.randrange(0, 365 * 1440)) for _ in range(30)]
    res = core([{"op": "gmst", "epochMs": ms(t)} for t in insts])
    worst = 0
    for t, r in zip(insts, res):
        o = observer(0, 0, t)
        worst = max(worst, abs((r["deg"] - math.degrees(o.sidereal_time()) + 180) % 360 - 180))
    check(sec, "GMST vs PyEphem sidereal time, 30 random instants in 2026 (PyEphem's is the apparent time; nutation allows 0.005 deg)", worst < 0.01, f"worst {worst:.5f} deg ({worst*240:.2f} s of time)")


def stars():
    sec = "sidereal time and stars"
    cat = json.load(open(os.path.join(ROOT, "public/data/stars.json")))
    hr, ra, dec, mag = cat["hr"], cat["ra"], cat["dec"], cat["mag"]
    n = len(hr)
    check(sec, "catalogue has the stated size and is sorted brightest first", n == cat["count"] and all(mag[i] <= mag[i + 1] + 1e-9 for i in range(n - 1)), f"{n} stars, mag {min(mag):.2f} to {max(mag):.2f}")

    def sep(a1, d1, a2, d2):
        a1, d1, a2, d2 = map(math.radians, (a1, d1, a2, d2))
        c = math.sin(d1) * math.sin(d2) + math.cos(d1) * math.cos(d2) * math.cos(a1 - a2)
        return math.degrees(math.acos(max(-1, min(1, c))))

    names = ["Sirius", "Vega", "Betelgeuse", "Rigel", "Acrux", "Rigil Kentaurus", "Antares", "Arcturus", "Canopus", "Polaris", "Achernar", "Hadar"]
    picked, bad, notes = [], [], []
    for nm in names:
        s = ephem.star(nm)
        s.compute(epoch=ephem.J2000)
        er, ed, em = math.degrees(s._ra), math.degrees(s._dec), s.mag
        best = min(range(n), key=lambda i: sep(er, ed, ra[i], dec[i]))
        d = sep(er, ed, ra[best], dec[best])
        picked.append((nm, ra[best], dec[best]))
        # Acrux (alpha Crucis) is a double: PyEphem lists the combined light (0.77), the Bright Star Catalogue lists component A (1.33).
        # Position must still match, and the catalogue star may only be fainter than the combined light, by at most 0.8 mag.
        mag_ok = abs(mag[best] - em) <= 0.25 or (nm == "Acrux" and 0 <= mag[best] - em <= 0.8)
        if nm == "Acrux":
            notes.append(f"Acrux: catalogue lists component A, mag {mag[best]:.2f}, PyEphem combined {em:.2f}")
        if d > 0.06 or not mag_ok:
            bad.append(f"{nm}: {d:.3f} deg, mag {mag[best]:.2f} vs {em:.2f}")
    check(sec, "12 bright stars: catalogue position and magnitude match PyEphem's star list (0.06 deg for proper motion, 0.25 mag)", not bad, "; ".join(bad) or ("all 12 match. " + "; ".join(notes)))
    # Sigma Octantis
    i = min(range(n), key=lambda k: abs(dec[k] + 88.957) + abs(mag[k] - 5.42))
    check(sec, "Sigma Octantis is in the catalogue near dec -88.96 and mag 5.4", abs(dec[i] + 88.957) < 0.05 and abs(mag[i] - 5.42) < 0.1, f"dec {dec[i]:.3f}, mag {mag[i]:.2f}")
    picked.append(("Sigma Octantis", ra[i], dec[i]))

    insts = [utc(2026, 12, 14, 12, 0), utc(2026, 12, 15, 4, 40), utc(2026, 6, 21, 9, 5)]
    pls = ["Hervey Bay", "Reykjavik", "Quito", "Cape Town", "London", "Punta Arenas"]
    cases, ops = [], []
    for nm, r_, d_ in picked:
        for pl in pls:
            la, lo = PLACES[pl]
            for t in insts:
                cases.append((nm, pl, t, r_, d_, la, lo))
                ops.append({"op": "starAltAz", "ra": r_, "dec": d_, "lat": la, "lon": lo, "epochMs": ms(t)})
    res = core(ops)
    wa, wz, bad = 0, 0, []
    for (nm, pl, t, r_, d_, la, lo), r in zip(cases, res):
        ea, ez = ephem_star_altaz(r_, d_, la, lo, t)
        da = abs(r["altDeg"] - ea)
        wa = max(wa, da)
        if da > 0.03:
            bad.append(f"{nm}@{pl} alt {da:.3f}")
        if abs(ea) < 85:
            dz = abs((r["azDeg"] - ez + 180) % 360 - 180)
            wz = max(wz, dz)
            if dz > 0.1:
                bad.append(f"{nm}@{pl} az {dz:.3f}")
    check(sec, f"star altitude and azimuth vs PyEphem (incl. precession), {len(cases)} cases (13 stars x 6 places x 3 instants)", not bad, f"worst alt {wa:.4f} deg, az {wz:.4f} deg. " + "; ".join(bad[:5]))

    # sidereal day
    by = dict((p[0], p) for p in picked)
    nm, r_, d_ = by["Sirius"]
    t0 = utc(2026, 12, 14, 10)
    a = core([{"op": "starAltAz", "ra": r_, "dec": d_, "lat": -25.2882, "lon": 152.8531, "epochMs": ms(t0)}, {"op": "starAltAz", "ra": r_, "dec": d_, "lat": -25.2882, "lon": 152.8531, "epochMs": ms(t0) + 86164091}])
    dd = math.hypot(a[0]["altDeg"] - a[1]["altDeg"], (a[0]["azDeg"] - a[1]["azDeg"]) * math.cos(math.radians(a[0]["altDeg"])))
    check(sec, "a star returns to the same place after one sidereal day (86164.09 s)", dd < 0.1, f"{dd:.4f} deg")

    # pole altitudes by latitude
    sec2 = "pole stars"
    polaris = by["Polaris"]
    sig = by["Sigma Octantis"]
    day0 = utc(2026, 12, 14)
    for label, (nm, r_, d_), lats in (("Polaris", polaris, [10, 25, 40, 52, 64]), ("Sigma Octantis", sig, [-10, -25.2882, -40, -53.1638, -64])):
        ops, keys = [], []
        for la in lats:
            for k in range(0, 144):
                ops.append({"op": "starAltAz", "ra": r_, "dec": d_, "lat": la, "lon": 0, "epochMs": ms(day0) + k * 600000})
                keys.append(la)
        res = core(ops)
        bad = []
        for la in lats:
            alts = [r["altDeg"] for kk, r in zip(keys, res) if kk == la]
            mean = (max(alts) + min(alts)) / 2
            if abs(mean - abs(la)) > 1.3:
                bad.append(f"lat {la}: mean alt {mean:.2f}")
            if min(alts) <= 0:
                bad.append(f"lat {la}: dips below the horizon (min {min(alts):.2f})")
        check(sec2, f"{label} is circumpolar and its mean altitude equals |latitude| (within 1.3 deg) at 5 latitudes", not bad, "; ".join(bad) or "ok")
    # never visible from the wrong hemisphere
    res = core([{"op": "starAltAz", "ra": polaris[1], "dec": polaris[2], "lat": -25.2882, "lon": 152.8531, "epochMs": ms(day0) + k * 600000} for k in range(144)])
    mx = max(r["altDeg"] for r in res)
    check(sec2, "Polaris never rises at Hervey Bay (max altitude below the horizon)", mx < -23, f"max altitude {mx:.2f} deg")
    res = core([{"op": "starAltAz", "ra": sig[1], "dec": sig[2], "lat": 51.5072, "lon": -0.1276, "epochMs": ms(day0) + k * 600000} for k in range(144)])
    check(sec2, "Sigma Octantis never rises in London", max(r["altDeg"] for r in res) < -50, f"max altitude {max(r['altDeg'] for r in res):.2f}")
    # equator and the north pole
    res_p = core([{"op": "starAltAz", "ra": polaris[1], "dec": polaris[2], "lat": 0, "lon": 0, "epochMs": ms(day0) + k * 600000} for k in range(144)])
    res_s = core([{"op": "starAltAz", "ra": sig[1], "dec": sig[2], "lat": 0, "lon": 0, "epochMs": ms(day0) + k * 600000} for k in range(144)])
    pa = [r["altDeg"] for r in res_p]
    sa = [r["altDeg"] for r in res_s]
    check(sec2, "at the equator both poles sit on the horizon (Polaris within +-0.7 deg, Sigma Octantis within +-1.3: it is 1.16 deg from the pole in 2026 and drifting away)", max(map(abs, pa)) < 0.7 and max(map(abs, sa)) < 1.3, f"Polaris {min(pa):.2f}..{max(pa):.2f}, Sigma Octantis {min(sa):.2f}..{max(sa):.2f}")
    res_n = core([{"op": "starAltAz", "ra": polaris[1], "dec": polaris[2], "lat": 89.99, "lon": 0, "epochMs": ms(day0) + k * 600000} for k in range(144)])
    na = [r["altDeg"] for r in res_n]
    check(sec2, "at the north pole Polaris stays within 1 deg of the zenith", min(na) > 88.9, f"min altitude {min(na):.2f}")


# ---------------------------------------------------------------- 3. disc map
def disc():
    sec = "disc map"
    lats = [90, 75, 60, 45, 30, 15, 0, -15, -30, -45, -60, -75, -90]
    lons = list(range(-180, 181, 30))
    pairs = [(la, lo) for la in lats for lo in lons]
    res = core([{"op": "disc", "lat": la, "lon": lo} for la, lo in pairs])
    bad, wl = [], 0
    for (la, lo), r in zip(pairs, res):
        b = r["back"]
        if b is None:
            bad.append(f"{la},{lo}: null")
            continue
        dl = abs(b["lat"] - la)
        wl = max(wl, dl)
        if abs(la) < 90 and abs((b["lon"] - lo + 180) % 360 - 180) > 1e-6:
            bad.append(f"{la},{lo}: lon back {b['lon']}")
        if dl > 1e-6:
            bad.append(f"{la},{lo}: lat back {b['lat']}")
    check(sec, f"lat/lon -> disc -> lat/lon round trip, {len(pairs)} points, tolerance 1e-6 deg", not bad, f"worst lat error {wl:.2e}. " + "; ".join(bad[:4]))
    m = {(la, lo): r["p"] for (la, lo), r in zip(pairs, res)}
    rho = lambda p: math.hypot(p[0], p[2])
    check(sec, "north pole at the centre, equator at half the rim radius, south pole on the rim (radius pi)", rho(m[(90, 0)]) < 1e-12 and abs(rho(m[(0, 0)]) - math.pi / 2) < 1e-9 and abs(rho(m[(-90, 0)]) - math.pi) < 1e-9, f"radii {rho(m[(90,0)]):.1e}, {rho(m[(0,0)]):.6f}, {rho(m[(-90,0)]):.6f}")
    # orientation: east is counter-clockwise seen from above the north pole (+Y looking down)
    p0, p90 = m[(0, 0)], m[(0, 90)]
    cross_y = p0[2] * p90[0] - p0[0] * p90[2]
    check(sec, "longitude increases counter-clockwise seen from above the north pole (the same sense as the globe)", cross_y > 0, f"cross.y {cross_y:.3f}")
    # equidistant: radius = true distance from the north pole
    pts = [(la, lo) for la in (60, 25, 0, -25, -60, -85) for lo in (0, 77, -150)]
    gc = core([{"op": "gc", "a": [90, 0], "b": [la, lo]} for la, lo in pts])
    bad = [f"{la},{lo}: {g['km']:.3f} vs {(90 - la) * math.pi / 180 * R_KM:.3f}" for (la, lo), g in zip(pts, gc) if abs(g["km"] - (90 - la) * math.pi / 180 * R_KM) > 0.05]
    check(sec, "disc radius x Earth radius equals the great-circle distance from the north pole (azimuthal equidistant)", not bad, "; ".join(bad) or "ok")
    gl = core([{"op": "globe", "lat": la, "lon": lo} for la, lo in pairs])
    bad = [f"{la},{lo}" for (la, lo), r in zip(pairs, gl) if abs(la) < 90 and (abs(r["back"]["lat"] - la) > 1e-6 or abs((r["back"]["lon"] - lo + 180) % 360 - 180) > 1e-6)]
    check(sec, "globe round trip (the same lat/lon feeds both models), 1e-6 deg", not bad, "; ".join(bad[:3]) or "ok")


# ---------------------------------------------------------------- 4. flat model arithmetic
def flat_expected(olat, olon, glat, glon, p):
    def xz(lat, lon):
        c = math.radians(90 - lat) * R_KM
        return c * math.sin(math.radians(lon)), c * math.cos(math.radians(lon))

    ox, oz = xz(olat, olon)
    gx, gz = xz(glat, glon)
    dx, dz = gx - ox, gz - oz
    rho = math.hypot(ox, oz)
    th = math.radians(olon)
    # local frame on the disc: north = toward the centre, east = direction of increasing longitude
    n = -(dx * math.sin(th) + dz * math.cos(th)) if rho > 0 else None
    e = dx * math.cos(th) - dz * math.sin(th)
    h = p["sunHeightKm"]
    ground = math.hypot(dx, dz)
    dist = math.hypot(ground, h)
    return {"altDeg": math.degrees(math.atan2(h, ground)), "azDeg": math.degrees(math.atan2(e, n)) % 360 if n is not None else None, "distanceKm": dist, "angularDiameterDeg": math.degrees(2 * math.atan(p["sunDiameterKm"] / 2 / dist)), "groundDistanceKm": ground, "inLight": ground <= p["lightRadiusKm"]}


def flat():
    sec = "flat model arithmetic (arithmetic only, no judgement of the model)"
    defaults = {"sunHeightKm": 5000, "sunDiameterKm": 52, "lightRadiusKm": 14153}
    variants = [{}, {"sunHeightKm": 3000}, {"sunHeightKm": 9000, "sunDiameterKm": 100}, {"lightRadiusKm": 10000}]
    obs = [(-25.2882, 152.8531), (51.5072, -0.1276), (0, 90), (-53.1638, -70.9171), (64.1466, -21.9426), (-77.84, 166.69)]
    grounds = [(0, 0), (23.44, 120), (-23.44, -60), (10, 175)]
    cases, ops = [], []
    for v in variants:
        pr = {**defaults, **v}
        for (ol, oo) in obs:
            for (gl, go) in grounds:
                cases.append((pr, ol, oo, gl, go))
                ops.append({"op": "flatSunViewFor", "lat": ol, "lon": oo, "sunLat": gl, "sunLon": go, "params": v})
    res = core(ops)
    bad, worst = [], 0
    for (pr, ol, oo, gl, go), r in zip(cases, res):
        ex = flat_expected(ol, oo, gl, go, pr)
        for k in ("altDeg", "distanceKm", "angularDiameterDeg", "groundDistanceKm"):
            rel = abs(r[k] - ex[k]) / max(1e-9, abs(ex[k]))
            worst = max(worst, rel)
            if rel > 1e-6:
                bad.append(f"{k} at ({ol},{oo}) sun ({gl},{go}) {pr}: core {r[k]} vs {ex[k]}")
        if ex["azDeg"] is not None and abs((r["azDeg"] - ex["azDeg"] + 180) % 360 - 180) > 1e-4:
            bad.append(f"azDeg at ({ol},{oo}) sun ({gl},{go}): core {r['azDeg']} vs {ex['azDeg']}")
        if r["inLight"] != ex["inLight"] and abs(r["groundDistanceKm"] - pr["lightRadiusKm"]) > 1:
            bad.append(f"inLight at ({ol},{oo}) sun ({gl},{go})")
    check(sec, f"sun elevation, bearing, distance, angular size, ground distance, lit or not: core vs hand trigonometry, {len(cases)} cases, 4 parameter sets", not bad, f"worst relative error {worst:.1e}. " + "; ".join(bad[:4]))
    # ARCHITECTURE.md 4.6 golden rows. The doc's Hervey Bay row uses lat -25.2876, lon 152.7694 (as does flat.test.ts), not the app's place (-25.2882, 152.8531).
    rows = [("London", 51.5, -0.12, (41.12, 179.79, 7602, 0.392, 5727)), ("Equator 90E", 0, 90, (19.46, 315.0, 15010, 0.198, 14153)), ("Hervey Bay (doc coordinate)", -25.2876, 152.7694, (12.70, 348.09, 22752, 0.131, 22195))]
    r0 = core([{"op": "flatSunViewFor", "lat": la, "lon": lo, "sunLat": 0, "sunLon": 0} for _, la, lo, _ in rows])
    bad = []
    for (nm, la, lo, doc), r in zip(rows, r0):
        got = (r["altDeg"], r["azDeg"], r["distanceKm"], r["angularDiameterDeg"], r["groundDistanceKm"])
        if not (abs(got[0] - doc[0]) < 0.01 and abs(got[1] - doc[1]) < 0.05 and abs(got[2] - doc[2]) < 5 and abs(got[3] - doc[3]) < 0.001 and abs(got[4] - doc[4]) < 5):
            bad.append(f"{nm}: core {tuple(round(x, 3) for x in got)} vs doc {doc}")
    check(sec, "ARCHITECTURE.md 4.6 example rows (London, Equator 90E, Hervey Bay at the doc's coordinate) with the sun under 0N 0E", not bad, "; ".join(bad) or "all three match")
    hb = core([{"op": "flatSunViewFor", "lat": -25.2882, "lon": 152.8531, "sunLat": 0, "sunLon": 0}])[0]
    check(sec, "info: Hervey Bay at the APP's coordinate differs from the doc row by under 0.05 deg and 5 km", abs(hb["altDeg"] - 12.70) < 0.05 and abs(hb["groundDistanceKm"] - 22195) < 5, f"app coordinate: alt {hb['altDeg']:.3f}, bearing {hb['azDeg']:.2f}, distance {hb['distanceKm']:.0f} km, ground {hb['groundDistanceKm']:.0f} km (doc: 12.70, 348.09, 22,752, 22,195)")
    r0 = core([{"op": "flatSunViewFor", "lat": 0, "lon": 90, "sunLat": 0, "sunLon": 0}])
    check(sec, "equator 90E sits on the edge of the 14,153 km lit circle when the sun is under 0N 0E", abs(r0[0]["groundDistanceKm"] - 14153) < 1, f"ground distance {r0[0]['groundDistanceKm']:.1f} km")


# ---------------------------------------------------------------- 5. fuzz
def fuzz():
    sec = "edge cases"
    lats = [90, -90, 89.9999, -89.9999, 0, 45.5]
    lons = [180, -180, 0, 179.9999, -179.9999]
    times = [utc(1900, 1, 1), utc(1970, 1, 1), utc(2000, 1, 1, 12), utc(2028, 2, 29, 12), utc(2026, 12, 31, 23, 59, 59), utc(2100, 12, 31, 12)]
    ops = []
    for la in lats:
        for lo in lons:
            for t in times:
                ops += [{"op": "sunEvents", "lat": la, "lon": lo, "epochMs": ms(t)}, {"op": "sunAltAz", "lat": la, "lon": lo, "epochMs": ms(t)}, {"op": "starAltAz", "ra": 37.95, "dec": 89.26, "lat": la, "lon": lo, "epochMs": ms(t)}]
    for t in times:
        ops += [{"op": "gmst", "epochMs": ms(t)}, {"op": "terminator", "epochMs": ms(t), "n": 36}, {"op": "subsolar", "epochMs": ms(t)}]
    res = core(ops)

    def flat(v):
        if isinstance(v, dict):
            for x in v.values():
                yield from flat(x)
        elif isinstance(v, list):
            for x in v:
                yield from flat(x)
        else:
            yield v

    errs = [i for i, r in enumerate(res) if isinstance(r, dict) and "error" in r]
    nans = [i for i, r in enumerate(res) if any(isinstance(x, float) and (x != x or abs(x) == float("inf")) for x in flat(r))]
    nones = [i for i, r in enumerate(res) if r is None]
    check(sec, f"poles, +-180 longitude, 1900/1970/2000/leap day/2100: {len(ops)} calls never throw and never return NaN", not errs and not nans and not nones, f"{len(errs)} errors, {len(nans)} NaN/Infinity results. First error: {res[errs[0]]['error'] if errs else '-'}")
    # JSON turns NaN into null; count null leaves in sun events (rise/set null is legal in polar states only)
    bad = []
    for o, r in zip(ops, res):
        if o["op"] == "sunEvents" and isinstance(r, dict) and r.get("state") == "normal" and (r["sunrise"] is None or r["sunset"] is None):
            bad.append((o["lat"], o["lon"], o["epochMs"]))
    check(sec, "a 'normal' day always has both a sunrise and a sunset", not bad, f"{len(bad)} cases" + (f", e.g. {bad[0]}" if bad else ""))


def main():
    for fn in (sun_events, published_table, sun_position, sidereal, stars, disc, flat, fuzz):
        try:
            fn()
        except Exception as e:  # a crash in the oracle is itself a result: say so, don't hide it
            check(fn.__name__, "oracle step crashed", False, repr(e))
    section = None
    fails = 0
    for sec, name, ok, detail in results:
        if sec != section:
            print(f"\n== {sec}")
            section = sec
        print(f"{'PASS' if ok else 'FAIL'}  {name}\n      {detail}")
        fails += not ok
    print(f"\n{len(results) - fails} of {len(results)} checks passed")
    if "--json" in sys.argv:
        with open(sys.argv[sys.argv.index("--json") + 1], "w") as f:
            json.dump([{"section": s, "name": n, "ok": o, "detail": d} for s, n, o, d in results], f, indent=1)
    sys.exit(1 if fails else 0)


main()
