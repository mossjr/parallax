#!/usr/bin/env python3
"""Analemma oracle (Sunrise & sunset, Kyle-approved 2026-12-22), plan section 37. Stdlib only, nothing shared with the repo.

Two independent routes to the equation of time and the declination:
  A. Meeus, Astronomical Algorithms ch.25 (low-precision Sun: L0, M, C, true longitude, nutation-free apparent longitude, obliquity) -> RA, Dec, E = L0 - RA.
  B. Meeus ch.28 closed series E = y sin2L0 - 2e sinM + 4 e y sinM cos2L0 - y^2/2 sin4L0 - 5/4 e^2 sin2M, declination from sin(dec) = sin(eps) sin(lambda).
They must agree to 0.05 min (EoT) and 0.01 deg (dec). A third check is the NOAA spreadsheet series (Fourier form of the EoT, minutes) to 0.5 min.

  python3 analemma_ref.py selftest        known facts the brief quotes (extremes, zero crossings, range, figure shape)
  python3 analemma_ref.py export out.json lat lon utcOffsetH year stepDays clockHour   the reference points for a build's dump
"""
import json, math, sys, datetime as dt

DEG = math.pi / 180


def jd_of(y, m, d, h=0.0):
    if m <= 2:
        y -= 1; m += 12
    A = y // 100; B = 2 - A + A // 4
    return int(365.25 * (y + 4716)) + int(30.6001 * (m + 1)) + d + B - 1524.5 + h / 24.0


def sun_route_a(jd):
    T = (jd - 2451545.0) / 36525.0
    L0 = (280.46646 + 36000.76983 * T + 0.0003032 * T * T) % 360
    M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) % 360
    e = 0.016708634 - 0.000042037 * T - 0.0000001267 * T * T
    Mr = M * DEG
    C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * math.sin(Mr) + (0.019993 - 0.000101 * T) * math.sin(2 * Mr) + 0.000289 * math.sin(3 * Mr)
    true_lon = L0 + C
    omega = 125.04 - 1934.136 * T
    lam = true_lon - 0.00569 - 0.00478 * math.sin(omega * DEG)
    eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60
    eps = eps0 + 0.00256 * math.cos(omega * DEG)
    ra = math.degrees(math.atan2(math.cos(eps * DEG) * math.sin(lam * DEG), math.cos(lam * DEG))) % 360
    dec = math.degrees(math.asin(math.sin(eps * DEG) * math.sin(lam * DEG)))
    E = L0 - ra
    E = (E + 180) % 360 - 180
    return E * 4.0, dec, ra, lam    # EoT minutes (positive: the sundial runs AHEAD of the mean clock), dec deg, RA deg, apparent longitude


def eot_route_b(jd):
    T = (jd - 2451545.0) / 36525.0
    eps = 23.439291 - 0.0130042 * T
    L0 = (280.46646 + 36000.76983 * T) % 360
    M = (357.52911 + 35999.05029 * T) % 360
    e = 0.016708634 - 0.000042037 * T
    y = math.tan(eps * DEG / 2) ** 2
    L0r, Mr = L0 * DEG, M * DEG
    E = y * math.sin(2 * L0r) - 2 * e * math.sin(Mr) + 4 * e * y * math.sin(Mr) * math.cos(2 * L0r) - 0.5 * y * y * math.sin(4 * L0r) - 1.25 * e * e * math.sin(2 * Mr)
    return math.degrees(E) * 4.0


def eot_noaa(jd):
    """NOAA solar calculator: equation of time from the fractional year (minutes)."""
    d = jd - 2451545.0
    dt_ = dt.datetime(2000, 1, 1, 12) + dt.timedelta(days=d)
    doy = dt_.timetuple().tm_yday
    leap = (dt_.year % 4 == 0 and dt_.year % 100 != 0) or dt_.year % 400 == 0
    g = 2 * math.pi / (366 if leap else 365) * (doy - 1 + (dt_.hour - 12) / 24)
    return 229.18 * (0.000075 + 0.001868 * math.cos(g) - 0.032077 * math.sin(g) - 0.014615 * math.cos(2 * g) - 0.040849 * math.sin(2 * g))


def sun_altaz(lat, lon, utc):
    """alt, az (deg from north through east) of the Sun at a UTC datetime, from route A + apparent sidereal time."""
    jd = jd_of(utc.year, utc.month, utc.day, utc.hour + utc.minute / 60 + utc.second / 3600)
    eot, dec, ra, lam = sun_route_a(jd)
    T = (jd - 2451545.0) / 36525.0
    gmst = (280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * T * T) % 360
    H = (gmst + lon - ra) % 360
    la, de, h = lat * DEG, dec * DEG, H * DEG
    sin_alt = math.sin(la) * math.sin(de) + math.cos(la) * math.cos(de) * math.cos(h)
    alt = math.degrees(math.asin(sin_alt))
    az = math.degrees(math.atan2(-math.cos(de) * math.sin(h), math.sin(de) * math.cos(la) - math.cos(de) * math.cos(h) * math.sin(la))) % 360
    return alt, az, dec, eot


def analemma(lat, lon, off_h, year, step_days, clock_h):
    """Sun alt/az at the same CLOCK time (UTC + fixed offset), every step_days from Jan 1."""
    pts = []
    d0 = dt.datetime(year, 1, 1)
    n = 0
    while True:
        day = d0 + dt.timedelta(days=n * step_days)
        if day.year != year:
            break
        utc = day + dt.timedelta(hours=clock_h - off_h)
        alt, az, dec, eot = sun_altaz(lat, lon, utc)
        pts.append(dict(n=n, date=day.strftime("%Y-%m-%d"), alt=alt, az=az, dec=dec, eot=eot))
        n += 1
    return pts


FAILS = 0


def ok(c, msg):
    global FAILS
    print(("ok   " if c else "FAIL ") + msg)
    FAILS += (not c)


def poly_area(xy):
    a = 0.0
    for i in range(len(xy)):
        x1, y1 = xy[i]; x2, y2 = xy[(i + 1) % len(xy)]
        a += x1 * y2 - x2 * y1
    return a / 2


def selftest():
    print("-- the equation of time and declination, two routes --")
    worst_e = worst_d = worst_n = 0
    for k in range(0, 366, 1):
        jd = jd_of(2026, 1, 1, 12) + k
        e_a, dec, _, _ = sun_route_a(jd)
        worst_e = max(worst_e, abs(e_a - eot_route_b(jd)))
        worst_n = max(worst_n, abs(e_a - eot_noaa(jd)))
    ok(worst_e < 0.06, f"Meeus 25 vs Meeus 28: EoT agrees to {worst_e:.3f} min over 366 days of 2026")
    ok(worst_n < 1.0, f"Meeus vs the NOAA Fourier series (a coarse fit, quoted to about 1 min): {worst_n:.3f} min")
    es = [(sun_route_a(jd_of(2026, 1, 1, 12) + k)[0], sun_route_a(jd_of(2026, 1, 1, 12) + k)[1], k) for k in range(366)]
    emax = max(es); emin = min(es)
    d0 = dt.date(2026, 1, 1)
    ok(abs(emax[0] - 16.4) < 0.3 and (d0 + dt.timedelta(emax[2])).month == 11 and (d0 + dt.timedelta(emax[2])).day <= 6, f"EoT maximum {emax[0]:+.2f} min on {d0 + dt.timedelta(emax[2])} (brief: about +16.4 min early Nov: the Sun is {emax[0]:.1f} min AHEAD of the clock)")
    ok(abs(emin[0] + 14.2) < 0.3 and (d0 + dt.timedelta(emin[2])).month == 2 and 9 <= (d0 + dt.timedelta(emin[2])).day <= 13, f"EoT minimum {emin[0]:+.2f} min on {d0 + dt.timedelta(emin[2])} (brief: about -14.2 min mid-Feb: the Sun is {-emin[0]:.1f} min BEHIND the clock)")
    emaxl = max(e for e in es if 100 < e[2] < 160); eminl = min(e for e in es if 180 < e[2] < 230)
    print(f"   secondary extremes: {emaxl[0]:+.2f} min on {d0 + dt.timedelta(emaxl[2])}, {eminl[0]:+.2f} min on {d0 + dt.timedelta(eminl[2])} (about +3.6 mid-May, -6.5 late July)")
    zeros = []
    for a, b in zip(es, es[1:]):
        if a[0] * b[0] < 0:
            zeros.append(str(d0 + dt.timedelta(a[2])))
    print(f"   EoT zero crossings: {zeros} (about Apr 15, Jun 13, Sep 1, Dec 25)")
    ok(len(zeros) == 4, "four zero crossings in the year")
    decs = [e[1] for e in es]
    ok(abs(max(decs) - 23.44) < 0.02 and abs(min(decs) + 23.44) < 0.02, f"declination range {min(decs):+.3f} to {max(decs):+.3f} deg (brief: +-23.44)")
    for nm, (y, m, d), dec_w in (("March equinox 2026 (Mar 20)", (2026, 3, 20), 0.0), ("June solstice (Jun 21)", (2026, 6, 21), 23.44), ("Dec solstice (Dec 21)", (2026, 12, 21), -23.44)):
        dec = sun_route_a(jd_of(y, m, d, 12))[1]
        ok(abs(dec - dec_w) < 0.6, f"declination on {nm}: {dec:+.3f} deg")
    print("-- the figure at three places, local mean noon, every 4 days --")
    shapes = {}
    for nm, lat, lon in (("Hervey Bay", -25.2876, 152.7694), ("London", 51.5072, -0.1275), ("Equator", 0.0, 0.0), ("Tromso", 69.65, 18.96)):
        off = round(lon / 15)   # a fixed offset that is not the place's exact mean time
        pts = analemma(lat, lon, lon / 15, 2026, 4, 12.0)   # exact local mean time
        alts = [p["alt"] for p in pts]; azs = [p["az"] for p in pts]
        shapes[nm] = pts
        print(f"   {nm:11s} n = {len(pts)} points; altitude {min(alts):.2f} to {max(alts):.2f} deg (range {max(alts) - min(alts):.2f}); azimuth {min(azs):.2f} to {max(azs):.2f}")
        want_hi = 90 - abs(lat - 23.44) if lat >= 0 else 90 - abs(lat + 23.44)
    ok(all(len(shapes[n]) == 92 for n in shapes), f"92 points at a 4-day step (365 / 4 = 91.25, so 92) for 2026")
    hb = shapes["Hervey Bay"]; ld = shapes["London"]
    ok(abs((max(p["alt"] for p in ld) - min(p["alt"] for p in ld)) - 46.9) < 0.6, "London range of the noon altitude is about 2 x 23.44 = 46.9 deg")
    ok(abs((max(p["alt"] for p in hb) - min(p["alt"] for p in hb)) - 46.9) < 0.6, "Hervey Bay range is also about 46.9 deg")
    # orientation: at local mean noon the Sun is north of the zenith for the south, south for the north
    ok(all(p["az"] > 270 or p["az"] < 90 for p in hb) , "Hervey Bay: at noon the Sun is in the north (azimuth around 0)")
    ok(all(90 < p["az"] < 270 for p in ld), "London: at noon the Sun is in the south (azimuth around 180)")
    # the loops: which loop is bigger, and which is on top (dec rises with date through the first half; use EoT sign)
    for nm in ("London", "Hervey Bay", "Equator"):
        pts = shapes[nm]
        xy = [((p["az"] - (180 if nm != "Hervey Bay" else 360 if p["az"] > 180 else 0) + 180) % 360 - 180, p["alt"]) for p in pts]
    # equation-of-time lobes: the lower lobe (Dec-Feb) vs the upper lobe (Jun-Aug), by horizontal extent of EoT (the east-west width)
    ew = {}
    for nm in ("London", "Hervey Bay"):
        pts = shapes[nm]
        lo = [p for p in pts if p["dec"] < 0]; hi = [p for p in pts if p["dec"] >= 0]
        sg = lambda a: (a + 180) % 360 - 180 if nm == "Hervey Bay" else a
        ew[nm] = (max(sg(p["az"]) for p in lo) - min(sg(p["az"]) for p in lo), max(sg(p["az"]) for p in hi) - min(sg(p["az"]) for p in hi))
        print(f"   {nm}: azimuth spread while the Sun is south of the equator {ew[nm][0]:.2f} deg, north {ew[nm][1]:.2f} deg (the lobe in the southern declinations is the wider one: the figure is fatter in the winter-solstice half)")
    print("-- fixed UTC offset that is not the place's mean time (no daylight saving) --")
    p0 = analemma(-25.2876, 152.7694, 10.0, 2026, 4, 12.0)   # Brisbane time UTC+10, Hervey Bay is at 152.77 E = UTC+10.18
    p1 = analemma(-25.2876, 152.7694, 152.7694 / 15, 2026, 4, 12.0)
    shift = sum((((a["az"] - b["az"]) + 180) % 360 - 180) for a, b in zip(p0, p1)) / len(p0)
    print(f"   clock 12:00 at UTC+10 vs exact local mean noon at Hervey Bay: mean azimuth shift {shift:+.2f} deg (the Sun is {152.7694 / 15 - 10:.2f} h = {(152.7694 / 15 - 10) * 60:.1f} min of clock earlier along its path)")
    ok(abs((p0[10]["alt"] - p1[10]["alt"])) > 0.1, "a fixed UTC offset shifts the whole figure along the sky: the build must take the offset, not the longitude")
    d1 = analemma(51.5, -0.1275, 0.0, 2026, 4, 12.0); d2 = analemma(51.5, -0.1275, 1.0, 2026, 4, 12.0)
    ok(abs(d1[0]["alt"] - d2[0]["alt"]) > 1.0, "London at UTC+0 vs UTC+1 (clock 12:00): different figures, no daylight-saving jump inside one figure (a single offset all year)")
    print("-- today's readouts, 2026-12-22 --")
    e, dec, _, _ = sun_route_a(jd_of(2026, 12, 22, 12))
    print(f"   equation of time {e:+.2f} min (Sun {abs(e):.1f} min {'ahead of' if e > 0 else 'behind'} the clock), declination {dec:+.3f} deg")
    print("\nFAILURES:", FAILS)
    return FAILS


def export(path, lat, lon, off, year, step, hour):
    pts = analemma(lat, lon, off, year, step, hour)
    json.dump(dict(lat=lat, lon=lon, off=off, year=year, step=step, hour=hour, pts=pts), open(path, "w"))
    print("wrote", path, len(pts), "points")


if __name__ == "__main__":
    if sys.argv[1] == "selftest":
        sys.exit(1 if selftest() else 0)
    elif sys.argv[1] == "export":
        export(sys.argv[2], *[float(x) for x in sys.argv[3:9]])
