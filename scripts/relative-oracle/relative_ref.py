#!/usr/bin/env python3
"""Independent oracle for Parallax Demo 10, "Relative to..." (stdlib only; shares no code with src/core).

Everything here is derived from published formulas, not from the repo:
  obliquity ........ IAU 2006 (Capitaine et al. 2003) polynomial   [route A]  vs  Meeus ch.22 / Laskar polynomial [route B]
  Sun .............. Meeus ch.25 low-precision Sun                  [route A]  vs  JPL Earth-Moon barycentre Keplerian elements + precession [route B]
  equinox/solstice . Meeus ch.27 closed series                     [route A]  vs  solve "Sun longitude = k*90 deg" on route B
  Moon node ........ Meeus ch.47 mean ascending node (Omega)
  Moon vs equator .. cos I = cos i cos e - sin i sin e cos(Omega)  [route A]  vs  sample the orbit circle, take its max declination [route B]
  Moon axis ........ Cassini state identities (1.5424 deg to the ecliptic, 6.687 deg to the orbit)
  noon altitude .... 90 - |lat - dec|, with the bearing flag
  frame invariants . invariants(): rotation- and translation-invariant numbers, so every "Relative to" frame can be checked against one another.

  python3 relative_ref.py selftest
  python3 relative_ref.py export out.json          # reference tables for the test harness
  python3 relative_ref.py invariants x.json        # x.json: {"sun":[..],"earth":[..],"moon":[..],"axis":[..]} -> the invariants
Optional (network, cached): JPL Horizons Moon declination extremes to sanity check the standstills (cmd 'horizons').
"""
import json, math, sys, os, urllib.request, urllib.parse

DEG = math.pi / 180
J2000 = 2451545.0
EPS_J2000 = 84381.406 / 3600.0          # 23.4392794 deg (IAU 2006)
I_MOON = 5.145                          # mean inclination of the Moon's orbit to the ecliptic (deg), Meeus ch.47 / JPL
MOON_AXIS = 1.5424                      # Moon's equator to the ecliptic (deg), Seidelmann et al. 2007 / IAU WGCCRE
MOON_AXIS_TO_ORBIT = 6.687              # = 5.145 + 1.5424 (Cassini state 1)
NODE_RATE = 1934.136261                 # deg per Julian century, the node moves WEST (Omega decreases)
AU_KM = 149597870.7
R_EARTH_KM, R_SUN_KM = 6378.137, 695700.0


def jd_of(y, m, d, h=0.0):
    if m <= 2:
        y -= 1; m += 12
    A = y // 100; B = 2 - A + A // 4
    return int(365.25 * (y + 4716)) + int(30.6001 * (m + 1)) + d + B - 1524.5 + h / 24.0


def cal_of(jd):
    """Meeus ch.7, Gregorian calendar from JD -> (y, m, d, hh, mm)."""
    jd += 0.5; Z = int(jd); F = jd - Z
    A = Z if Z < 2299161 else Z + 1 + int((Z - 1867216.25) / 36524.25) - int(int((Z - 1867216.25) / 36524.25) / 4)
    B = A + 1524; C = int((B - 122.1) / 365.25); D = int(365.25 * C); E = int((B - D) / 30.6001)
    day = B - D - int(30.6001 * E)
    m = E - 1 if E < 14 else E - 13
    y = C - 4716 if m > 2 else C - 4715
    mins = round(F * 1440)
    return y, m, day, mins // 60, mins % 60


def T_of(jd): return (jd - J2000) / 36525.0
def n360(x): return x % 360.0
def n180(x): return (x + 180.0) % 360.0 - 180.0


# ---- obliquity ---------------------------------------------------------------------------------------
def obliquity_a(jd):
    """IAU 2006 mean obliquity (deg)."""
    T = T_of(jd)
    return (84381.406 - 46.836769 * T - 0.0001831 * T ** 2 + 0.00200340 * T ** 3 - 5.76e-7 * T ** 4 - 4.34e-8 * T ** 5) / 3600.0


def obliquity_b(jd):
    """Meeus eq. 22.2 (Laskar), valid +-10000 years / quoted to 0.01" over +-1000 years."""
    U = T_of(jd) / 100.0
    c = [-4680.93, -1.55, 1999.25, -51.38, -249.67, -39.05, 7.12, 27.87, 5.79, 2.45]
    e = 23 + 26 / 60 + 21.448 / 3600
    for i, k in enumerate(c):
        e += k * U ** (i + 1) / 3600.0
    return e


# ---- Sun -----------------------------------------------------------------------------------------------
def sun_a(jd):
    """Meeus ch.25. Returns dict: geometric true longitude (mean equinox of date), apparent longitude, RA, dec, distance AU, eps(true)."""
    T = T_of(jd)
    L0 = n360(280.46646 + 36000.76983 * T + 0.0003032 * T * T)
    M = n360(357.52911 + 35999.05029 * T - 0.0001537 * T * T)
    e = 0.016708634 - 0.000042037 * T - 0.0000001267 * T * T
    Mr = M * DEG
    C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * math.sin(Mr) + (0.019993 - 0.000101 * T) * math.sin(2 * Mr) + 0.000289 * math.sin(3 * Mr)
    true_lon = n360(L0 + C)
    nu = M + C
    R = 1.000001018 * (1 - e * e) / (1 + e * math.cos(nu * DEG))
    om = 125.04 - 1934.136 * T
    lam = true_lon - 0.00569 - 0.00478 * math.sin(om * DEG)
    eps = obliquity_a(jd) + 0.00256 * math.cos(om * DEG)
    ra = n360(math.degrees(math.atan2(math.cos(eps * DEG) * math.sin(lam * DEG), math.cos(lam * DEG))))
    dec = math.degrees(math.asin(math.sin(eps * DEG) * math.sin(lam * DEG)))
    return dict(true_lon=true_lon, lam=n360(lam), ra=ra, dec=dec, R=R, eps=eps, M=M, e=e)


def kepler(M_deg, e):
    M = M_deg * DEG; E = M + e * math.sin(M)
    for _ in range(30):
        E -= (E - e * math.sin(E) - M) / (1 - e * math.cos(E))
    return E


def sun_b(jd):
    """JPL 'Keplerian elements for approximate positions' (Standish), Earth-Moon barycentre, J2000 ecliptic, plus general precession."""
    T = T_of(jd)
    a = 1.00000261 + 0.00000562 * T
    e = 0.01671123 - 0.00004392 * T
    L = 100.46457166 + 35999.37244981 * T
    varpi = 102.93768193 + 0.32327364 * T
    E = kepler(n180(L - varpi), e)
    nu = 2 * math.atan2(math.sqrt(1 + e) * math.sin(E / 2), math.sqrt(1 - e) * math.cos(E / 2))
    r = a * (1 - e * math.cos(E))
    helio_lon = n360(math.degrees(nu) + varpi)             # Earth's heliocentric longitude, J2000 ecliptic
    lon_date = n360(helio_lon + 180.0 + 1.3969713 * T)     # Sun's geocentric longitude, mean ecliptic of date (precession in longitude 50.29"/yr)
    eps = obliquity_b(jd)
    dec = math.degrees(math.asin(math.sin(eps * DEG) * math.sin(lon_date * DEG)))
    ra = n360(math.degrees(math.atan2(math.cos(eps * DEG) * math.sin(lon_date * DEG), math.cos(lon_date * DEG))))
    return dict(lon=lon_date, dec=dec, ra=ra, R=r, e=e, varpi=varpi, L=L)


# ---- seasons ---------------------------------------------------------------------------------------------
_SEASON0 = [
    (2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057),
    (2451716.56767, 365241.62603, 0.00325, 0.00888, -0.00030),
    (2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078),
    (2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032),
]
_SEASON_TERMS = [(485, 324.96, 1934.136), (203, 337.23, 32964.467), (199, 342.08, 20.186), (182, 27.85, 445267.112), (156, 73.14, 45036.886), (136, 171.52, 22518.443),
                 (77, 222.54, 65928.934), (74, 296.72, 3034.906), (70, 243.58, 9037.513), (58, 119.81, 33718.147), (52, 297.17, 150.678), (50, 21.02, 2281.226),
                 (45, 247.54, 29929.562), (44, 325.15, 31555.956), (29, 60.93, 4443.417), (18, 155.12, 67555.328), (17, 288.79, 4562.452), (16, 198.04, 62894.029),
                 (14, 199.76, 31436.921), (12, 95.39, 14577.848), (12, 287.11, 31931.756), (12, 320.81, 34777.259), (9, 227.73, 1222.114), (8, 15.45, 16859.074)]


def season_a(year, k):
    """Meeus ch.27: k=0 March equinox, 1 June solstice, 2 September equinox, 3 December solstice -> JDE (dynamical time)."""
    Y = (year - 2000) / 1000.0
    c = _SEASON0[k]
    jde0 = c[0] + c[1] * Y + c[2] * Y ** 2 + c[3] * Y ** 3 + c[4] * Y ** 4
    T = (jde0 - J2000) / 36525.0
    W = 35999.373 * T - 2.47
    dl = 1 + 0.0334 * math.cos(W * DEG) + 0.0007 * math.cos(2 * W * DEG)
    S = sum(A * math.cos((B + C * T) * DEG) for A, B, C in _SEASON_TERMS)
    return jde0 + 0.00001 * S / dl


def season_b(year, k):
    """Solve route-B geocentric longitude = 90*k  (apparent: minus aberration 0.00569 deg; ignoring nutation 0.005 deg ~ 7 min is NOT ok, so add it)."""
    target = 90.0 * k
    jd = jd_of(year, [3, 6, 9, 12][k], 21)
    for _ in range(40):
        T = T_of(jd); om = 125.04 - 1934.136 * T
        lam = sun_b(jd)['lon'] - 0.00569 - 0.00478 * math.sin(om * DEG)
        jd -= n180(lam - target) / 0.9856      # deg/day
    return jd


def season_c(year, k):
    """Solve the Meeus ch.25 apparent longitude = 90*k (a third, independent route to the same instant)."""
    jd = jd_of(year, [3, 6, 9, 12][k], 21)
    for _ in range(40):
        jd -= n180(sun_a(jd)['lam'] - 90.0 * k) / 0.9856
    return jd


# ---- Moon nodes and the angles -------------------------------------------------------------------------
def omega(jd):
    """Meeus ch.47 mean longitude of the Moon's ascending node (deg, 0..360)."""
    T = T_of(jd)
    return n360(125.0445479 - 1934.1362891 * T + 0.0020754 * T * T + T ** 3 / 467441.0 - T ** 4 / 60616000.0)


def moon_equator_a(om_deg, eps=EPS_J2000, i=I_MOON):
    """Angle between the Moon's orbit plane and the Earth's equator (deg)."""
    c = math.cos(i * DEG) * math.cos(eps * DEG) - math.sin(i * DEG) * math.sin(eps * DEG) * math.cos(om_deg * DEG)
    return math.degrees(math.acos(c))


def moon_equator_b(om_deg, eps=EPS_J2000, i=I_MOON, n=7200):
    """Sample the orbit circle in ecliptic coords (node at longitude Omega, inclination i), rotate to the equator, return the max |declination| = the plane's inclination to the equator."""
    best = 0.0
    for k in range(n):
        u = 2 * math.pi * k / n                       # argument of latitude
        # orbit point in ecliptic coordinates
        x0, y0, z0 = math.cos(u), math.sin(u) * math.cos(i * DEG), math.sin(u) * math.sin(i * DEG)
        co, so = math.cos(om_deg * DEG), math.sin(om_deg * DEG)
        x, y, z = x0 * co - y0 * so, x0 * so + y0 * co, z0
        # ecliptic -> equatorial: rotate about x by +eps
        ze = y * math.sin(eps * DEG) + z * math.cos(eps * DEG)
        best = max(best, abs(math.degrees(math.asin(max(-1.0, min(1.0, ze))))))
    return best


def nodal_period_years():
    return 360.0 / NODE_RATE * 100.0


def standstill_year(after_year, major=True):
    """First moment after Jan 1 of after_year when the mean node is at 0 deg (major: Moon-equator angle = eps+i) or 180 deg (minor: eps-i)."""
    target = 0.0 if major else 180.0
    jd = jd_of(after_year, 1, 1)
    for _ in range(60):
        jd += n180(omega(jd) - target) / (NODE_RATE / 36525.0)
        if abs(n180(omega(jd) - target)) < 1e-9: break
    y, m, d, hh, mm = cal_of(jd)
    if y < after_year:                                  # step to the next cycle
        return standstill_year_jd(jd + nodal_period_years() * 365.25 * 1.0, target)
    return jd


def standstill_year_jd(jd, target):
    for _ in range(60):
        jd += n180(omega(jd) - target) / (NODE_RATE / 36525.0)
    return jd


# ---- perihelion ---------------------------------------------------------------------------------------------
def perihelion_a(year):
    """Mean anomaly (Meeus ch.25) = 0 near 3 Jan, unperturbed."""
    jd = jd_of(year, 1, 3)
    for _ in range(30):
        jd -= n180(sun_a(jd)['M']) / 0.985600
    return jd


def perihelion_b(year):
    jd = jd_of(year, 1, 3)
    for _ in range(30):
        s = sun_b(jd); jd -= n180(s['L'] - s['varpi']) / 0.985600
    return jd


# ---- noon altitude ---------------------------------------------------------------------------------------------
def noon_alt(lat, dec):
    """Upper-culmination altitude (deg) and which way the Sun bears at noon.  'N' when the Sun is north of the zenith, 'S' south, 'overhead' at 90."""
    d = dec - lat
    alt = 90.0 - abs(d)
    return alt, ('overhead' if abs(d) < 1e-9 else ('N' if d > 0 else 'S'))


def sun_dec_at(jd): return sun_a(jd)['dec']


def solar_noon_jd(lat_unused, lon, y, m, d):
    """UTC JD of local apparent solar noon on a date (Meeus EoT via sun_a): 12:00 mean solar - EoT, at longitude lon (east +)."""
    jd0 = jd_of(y, m, d, 12.0) - lon / 360.0
    for _ in range(4):
        s = sun_a(jd0)
        E = n180(280.46646 + 36000.76983 * T_of(jd0) - s['ra']) * 4.0   # minutes, Sun ahead positive
        jd0 = jd_of(y, m, d, 12.0) - lon / 360.0 - E / 1440.0
    return jd0


# ---- the frames ------------------------------------------------------------------------------------------------------
def sub(a, b): return [x - y for x, y in zip(a, b)]
def dot(a, b): return sum(x * y for x, y in zip(a, b))
def norm(a): return math.sqrt(dot(a, a))
def ang(a, b): return math.degrees(math.acos(max(-1.0, min(1.0, dot(a, b) / (norm(a) * norm(b))))))


def invariants(sun, earth, moon, axis):
    """Numbers that do not change when the same instant is drawn from any frame (rotation, translation, and any scale applied equally):
    ratios of the distances, the Sun-Earth-Moon angle, and the angles the spin axis makes with the Earth->Sun and Earth->Moon lines."""
    es, em = sub(sun, earth), sub(moon, earth)
    return dict(moon_over_sun_dist=norm(em) / norm(es), elongation_deg=ang(es, em), axis_to_sun_deg=ang(axis, es), axis_to_moon_deg=ang(axis, em))


# ---- optional: Horizons Moon declination extremes ---------------------------------------------------------------------
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".cache")


def horizons_moon_dec(start, stop, step="6h"):
    os.makedirs(CACHE, exist_ok=True)
    key = os.path.join(CACHE, "dec_%s_%s_%s.json" % (start, stop, step))
    if os.path.exists(key): return json.load(open(key))
    q = dict(format="text", COMMAND="'301'", OBJ_DATA="'NO'", MAKE_EPHEM="'YES'", EPHEM_TYPE="'OBSERVER'", CENTER="'500@399'", START_TIME="'%s'" % start,
             STOP_TIME="'%s'" % stop, STEP_SIZE="'%s'" % step, QUANTITIES="'2'", ANG_FORMAT="'DEG'", CSV_FORMAT="'YES'")
    url = "https://ssd.jpl.nasa.gov/api/horizons.api?" + urllib.parse.urlencode(q)
    import subprocess
    txt = subprocess.run(['curl', '-s', '-m', '60', url], capture_output=True, text=True).stdout
    rows = []
    for ln in txt.split("$$SOE")[1].split("$$EOE")[0].strip().splitlines():
        p = [x.strip() for x in ln.split(",")]
        rows.append(float(p[-2]))
    json.dump(rows, open(key, "w"))
    return rows


# ---- selftest --------------------------------------------------------------------------------------------------------------
_fail = 0
def ok(c, msg):
    global _fail
    print(("  ok   " if c else "  FAIL ") + msg)
    if not c: _fail += 1


def selftest():
    print("obliquity")
    ok(abs(obliquity_a(J2000) - 23.4392794) < 1e-6, "IAU 2006 at J2000 = %.7f" % obliquity_a(J2000))
    worst = max(abs(obliquity_a(jd_of(y, 6, 1)) - obliquity_b(jd_of(y, 6, 1))) for y in range(1900, 2101, 10))
    ok(worst < 2e-4, "route A vs B over 1900-2100: worst %.6f deg (IAU 2006 vs Laskar differ by the 2006 precession update)" % worst)
    e26 = obliquity_a(jd_of(2026, 12, 22))
    ok(abs(e26 - 23.4358) < 0.0005, "2026 mean obliquity %.4f (falls 0.0130 deg per century; the 23.44 headline is right to 0.01 deg, but 23.4358 shows if the build prints 4 places)" % e26)
    print("Sun, route A vs route B, every 10 days of 2026 (geometric mean-of-date longitude, declination, distance)")
    wl = wd = wr = 0
    for d in range(0, 365, 10):
        jd = jd_of(2026, 1, 1) + d
        a, b = sun_a(jd), sun_b(jd)
        wl = max(wl, abs(n180(a['true_lon'] - b['lon']))); wd = max(wd, abs(a['dec'] - b['dec'])); wr = max(wr, abs(a['R'] - b['R']))
    ok(wl < 0.01, "longitude worst %.4f deg (tolerance 0.01)" % wl)
    ok(wd < 0.015, "declination worst %.4f deg (tolerance 0.015: route A includes nutation and aberration)" % wd)
    ok(wr < 2e-4, "distance worst %.6f AU" % wr)
    print("declination range over 2026")
    ds = [sun_a(jd_of(2026, 1, 1) + d * 0.25)['dec'] for d in range(0, 365 * 4)]
    ok(abs(max(ds) - 23.437) < 0.01 and abs(min(ds) + 23.437) < 0.01, "max %.4f min %.4f" % (max(ds), min(ds)))
    print("equinoxes and solstices 2026 (route A Meeus ch.27 in TD, route B solved, in UT)")
    names = ["March equinox", "June solstice", "September equinox", "December solstice"]
    dT = 69.2 / 86400.0
    for k in range(4):
        a = season_a(2026, k) - dT; b = season_b(2026, k); c = season_c(2026, k)
        y, m, d, hh, mm = cal_of(a)
        ok(abs(a - c) * 1440 < 12 and abs(a - b) * 1440 < 12, "%s %04d-%02d-%02d %02d:%02d UT (Meeus ch.27, authoritative), ch.25 solved A-C = %.2f min, Standish solved A-B = %.2f min (B and C are loose routes: 0.01 deg = 14 min)" % (names[k], y, m, d, hh, mm, (a - c) * 1440, (a - b) * 1440))
    print("seasons lengths 2026 (days): the northern spring/summer half is longer")
    s = [season_a(2026, k) for k in range(4)] + [season_a(2027, 0)]
    L = [s[i + 1] - s[i] for i in range(4)]
    ok(abs(L[0] - 92.76) < 0.1 and abs(L[1] - 93.65) < 0.1 and abs(L[2] - 89.84) < 0.1 and abs(L[3] - 88.99) < 0.1, "lengths %s" % [round(x, 2) for x in L])
    print("perihelion and eccentricity")
    for y in (2024, 2025, 2026, 2027):
        a, b = perihelion_a(y), perihelion_b(y)
        ok(abs(a - b) < 1.5 and jd_of(y, 1, 2) < a < jd_of(y, 1, 6), "%d: A %04d-%02d-%02d %02d:%02d, B %04d-%02d-%02d %02d:%02d (unperturbed: the true date moves +-1 day)" % ((y,) + cal_of(a)[:5] + cal_of(b)[:5]))
    e = sun_a(J2000)['e']
    ok(abs(e - 0.0167086) < 1e-6, "e at J2000 = %.7f; perihelion %.5f AU, aphelion %.5f AU" % (e, 1 - e, 1 + e))
    ok(abs(sun_a(jd_of(2026, 1, 3, 17))['R'] - 0.98330) < 2e-4, "Earth-Sun at perihelion %.5f AU = %.0f km" % (sun_a(jd_of(2026, 1, 3, 17))['R'], sun_a(jd_of(2026, 1, 3, 17))['R'] * AU_KM))
    print("seasons are not distance: 2026 Dec solstice Earth-Sun %.4f AU, June solstice %.4f AU" % (sun_a(season_a(2026, 3))['R'], sun_a(season_a(2026, 1))['R']))
    print("Moon node, Moon vs equator")
    ok(abs(nodal_period_years() - 18.6126) < 1e-3, "nodal period %.4f years" % nodal_period_years())
    ok(abs(omega(J2000) - 125.0445) < 1e-3, "Omega(J2000) %.4f" % omega(J2000))
    for om in (0, 45, 90, 135, 180, 270):
        a, b = moon_equator_a(om), moon_equator_b(om)
        ok(abs(a - b) < 0.002, "Omega %3d: cos formula %.4f, sampled orbit %.4f" % (om, a, b))
    ok(abs(moon_equator_a(0) - (EPS_J2000 + I_MOON)) < 1e-9 and abs(moon_equator_a(180) - (EPS_J2000 - I_MOON)) < 1e-9, "extremes %.3f and %.3f (= eps + i, eps - i; the brief's 28.6 and 18.3)" % (moon_equator_a(0), moon_equator_a(180)))
    mj, mn = standstill_year_jd(jd_of(2005, 1, 1), 0.0), standstill_year_jd(jd_of(2014, 1, 1), 180.0)
    ok(2006 <= cal_of(mj)[0] <= 2007 and cal_of(mn)[0] in (2015, 2016), "mean-node standstills: major %04d-%02d (real major standstill 2006), minor %04d-%02d (real 2015-16)" % (cal_of(mj)[0], cal_of(mj)[1], cal_of(mn)[0], cal_of(mn)[1]))
    nxt = standstill_year_jd(jd_of(2024, 1, 1), 0.0)
    ok(2024 <= cal_of(nxt)[0] <= 2026, "next major standstill by the mean node: %04d-%02d (the Moon's real peak declination was 2024-25)" % cal_of(nxt)[:2])
    print("Moon axis identities")
    ok(abs((I_MOON + MOON_AXIS) - MOON_AXIS_TO_ORBIT) < 0.005, "axis to the orbit normal %.3f = %.3f + %.4f" % (MOON_AXIS_TO_ORBIT, I_MOON, MOON_AXIS))
    print("noon altitude")
    ok(noon_alt(-25.29, -23.44)[0] > 88 and noon_alt(-25.29, -23.44)[1] == 'N', "Hervey Bay Dec: %.2f deg, Sun to the NORTH of the zenith (the sign trap)" % noon_alt(-25.29, -23.44)[0])
    ok(abs(noon_alt(51.5, -23.44)[0] - 15.06) < 0.01 and noon_alt(51.5, -23.44)[1] == 'S', "London Dec solstice %.2f" % noon_alt(51.5, -23.44)[0])
    ok(abs(noon_alt(80, -23.44)[0] + 13.44) < 1e-9, "80 N in December: %.2f (negative = Sun below the horizon at noon: 90 - lat + dec still holds)" % noon_alt(80, -23.44)[0])
    ok(noon_alt(23.44, 23.44)[1] == 'overhead' and abs(noon_alt(23.44, 23.44)[0] - 90) < 1e-9, "Tropic of Cancer at the June solstice: overhead, no bearing")
    print("the decl-at-noon trap: dec at the clock instant vs at local solar noon")
    for lat, lon, off in ((-25.29, 152.84, 10), (51.5, -0.13, 0)):
        jdn = jd_of(2026, 3, 20, 12.0 - off)
        dn = sun_dec_at(jdn); dsn = sun_dec_at(solar_noon_jd(lat, lon, 2026, 3, 20))
        print("    lat %.2f, 20 Mar 2026 12:00 standard time: dec %.4f; at local solar noon %.4f; difference %.4f deg" % (lat, dn, dsn, dsn - dn))
    print("frame invariants: a rotated, translated, scaled copy gives the same numbers")
    S, E, M, A = [0, 0, 0], [1.0, 0.2, -0.1], [1.0 + 0.00257 * 0.8, 0.2 + 0.00257 * 0.5, -0.1 + 0.00257 * 0.2], [0.0, math.sin(EPS_J2000 * DEG), math.cos(EPS_J2000 * DEG)]
    base = invariants(S, E, M, A)
    c, s_ = math.cos(1.1), math.sin(1.1)
    rot = lambda v: [c * v[0] - s_ * v[1], s_ * v[0] + c * v[1], v[2]]
    tr = lambda v: [3 * v[0] + 7, 3 * v[1] - 2, 3 * v[2] + 1]
    mov = invariants(tr(rot(S)), tr(rot(E)), tr(rot(M)), rot(A))
    ok(all(abs(base[k] - mov[k]) < 1e-9 for k in base), "invariants equal after rotation + translation + uniform scale: %s" % {k: round(v, 5) for k, v in base.items()})
    print("\nselftest: %d failure(s)" % _fail)
    return _fail


def export(path):
    out = {"obliquity": {str(y): obliquity_a(jd_of(y, 7, 1)) for y in (1900, 2000, 2026, 2050, 2100)},
           "sun": [], "seasons2026": {}, "perihelion": {}, "omega": [], "moonEquator": {str(o): moon_equator_a(o) for o in range(0, 361, 15)}}
    for d in range(0, 366, 5):
        jd = jd_of(2026, 1, 1, 12.0) + d
        s = sun_a(jd); out["sun"].append(dict(jd=jd, dec=s['dec'], lam=s['lam'], ra=s['ra'], R=s['R'], eps=s['eps']))
    for k, n in enumerate(["march", "june", "september", "december"]):
        out["seasons2026"][n] = season_a(2026, k) - 69.2 / 86400.0
    for y in (2024, 2025, 2026, 2027): out["perihelion"][str(y)] = perihelion_a(y)
    for y in range(2000, 2040): out["omega"].append(dict(jd=jd_of(y, 1, 1), omega=omega(jd_of(y, 1, 1)), moonEquator=moon_equator_a(omega(jd_of(y, 1, 1)))))
    json.dump(out, open(path, "w"), indent=1)
    print("wrote", path)


def horizons_check():
    print("Horizons apparent Moon declination of date: monthly extremes (network)")
    for y0 in (2015, 2020, 2025, 2030, 2034):
        rows = horizons_moon_dec("%d-Jan-01" % y0, "%d-Dec-31" % y0, "6h")
        mx, mn = max(rows), min(rows)
        om = omega(jd_of(y0, 7, 1))
        print("  %d: max dec %.2f, min dec %.2f, the monthly-extreme angle (max |dec|) vs build formula %.2f at Omega %.0f" % (y0, mx, mn, moon_equator_a(om, obliquity_a(jd_of(y0, 7, 1))), om))


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "selftest"
    if cmd == "selftest": sys.exit(1 if selftest() else 0)
    elif cmd == "export": export(sys.argv[2])
    elif cmd == "horizons": horizons_check()
    elif cmd == "invariants":
        x = json.load(open(sys.argv[2])); print(json.dumps(invariants(x['sun'], x['earth'], x['moon'], x['axis']), indent=1))
