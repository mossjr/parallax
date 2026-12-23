"""Demo 10, "Relative to...": the figures behind the mock-up.   python3 rel.py   prints the checks.

LAYOUT SAMPLES. Every number the page shows is computed here from low-precision mean elements (good to a fraction of a degree), so the shapes and
orders of magnitude are right. Karan's core (src/core/relative.ts) and RELATIVE-DATA.md carry the cited values and Siddharth's oracle decides.
Constants and where they come from (to be re-cited by Karan; I did not look them up for this mock-up):
  obliquity 23.44 deg (IAU 2006 gives 23.4392794 at J2000), Moon orbit inclination 5.145 deg, Moon axis to the ecliptic 1.54 deg,
  node regression 18.61 years, eccentricity 0.0167, perihelion about 3 Jan (Earth's heliocentric longitude 103 deg),
  Sun and Moon longitudes: Meeus-style mean elements with the first correction term (Astronomical Algorithms ch. 25 and 47 give the full series).
Frames: the world is the ecliptic frame (x to the March equinox, z to the ecliptic north pole) unless a function says equatorial.
"""
import math
import datetime as dt

import numpy as np

D2R = math.pi / 180
EPS = 23.44
INC = 5.145
MOON_AXIS = 1.54
ECC = 0.0167
NODE_YEARS = 18.61
PERI_LON = 103.0                     # Earth's heliocentric longitude at perihelion (early January)
AU_KM = 149_597_870.7
SUN_R_KM = 695_700.0
EARTH_R_KM = 6371.0088
MOON_R_KM = 1737.4
MOON_DIST_KM = 384_400.0
SIDEREAL_DAY = "23 h 56 min"
LUNAR_DAY = "24 h 50 min"
SYNODIC = 29.53
SIDEREAL_MONTH = 27.32
SUN_ER = AU_KM / EARTH_R_KM          # about 23,481 Earth radii
SUN_WIDTH_ER = 2 * SUN_R_KM / (2 * EARTH_R_KM)   # about 109 Earths wide

PLACES = {"ldn": ("London", 51.51, -0.13, 0.0), "hb": ("Hervey Bay", -25.29, 152.85, 10.0)}
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def days(y, m, d, h=0.0):
    """days since J2000.0 (2000-01-01 12:00 UTC)"""
    return (dt.datetime(y, m, d) - dt.datetime(2000, 1, 1, 12)).total_seconds() / 86400 + h / 24


def date_text(d):
    t = dt.datetime(2000, 1, 1, 12) + dt.timedelta(days=d)
    return f"{t.day} {MONTHS[t.month - 1]} {t.year}"


def hhmm(d):
    t = dt.datetime(2000, 1, 1, 12) + dt.timedelta(days=d)
    return f"{t.hour:02d}:{t.minute:02d}"


def norm(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


def eq_to_ecl(v):
    c, s = math.cos(EPS * D2R), math.sin(EPS * D2R)
    x, y, z = v
    return np.array([x, y * c + z * s, -y * s + z * c])


def ecl_to_eq(v):
    c, s = math.cos(EPS * D2R), math.sin(EPS * D2R)
    x, y, z = v
    return np.array([x, y * c - z * s, y * s + z * c])


N = eq_to_ecl([0, 0, 1])             # Earth's axis, in the ecliptic frame: (0, sin eps, cos eps)
Z = np.array([0.0, 0.0, 1.0])        # the orbit's axis (ecliptic north pole)


def sun_lon(d):
    L0 = 280.460 + 0.9856474 * d
    g = (357.528 + 0.9856003 * d) * D2R
    return (L0 + 1.915 * math.sin(g) + 0.020 * math.sin(2 * g)) % 360


def sun_vec(d):
    lam = sun_lon(d) * D2R
    return np.array([math.cos(lam), math.sin(lam), 0.0])


def earth_lon(d):
    """Earth's heliocentric longitude (the Sun's apparent longitude + 180)"""
    return (sun_lon(d) + 180) % 360


def gmst(d):
    return (280.46061837 + 360.98564736629 * d) % 360


def moon_state(d):
    L = 218.316 + 13.176396 * d
    Mp = (134.963 + 13.064993 * d) * D2R
    lon = (L + 6.289 * math.sin(Mp)) % 360
    om = (125.04 - 0.052954 * d) % 360
    i = INC * D2R
    O = om * D2R
    a = np.array([math.cos(O), math.sin(O), 0.0])                                   # towards the ascending node
    b = np.array([-math.sin(O) * math.cos(i), math.cos(O) * math.cos(i), math.sin(i)])
    n = np.cross(a, b)                                                              # the Moon's orbit pole
    u = (lon - om) * D2R
    direction = math.cos(u) * a + math.sin(u) * b
    zt = Z - n
    axis = norm(Z + norm(zt) * math.sin(MOON_AXIS * D2R)) if np.linalg.norm(zt) > 1e-9 else Z   # Cassini state: on the far side of the ecliptic pole
    return dict(lon=lon, om=om, a=a, b=b, n=n, dir=direction, u=u, axis=axis, dec=math.degrees(math.asin(float(direction @ N))))


def moon_equator_angle(d):
    """angle between the Moon's orbit and Earth's equator (the angle between their poles)"""
    n = moon_state(d)["n"]
    return math.degrees(math.acos(max(-1, min(1, float(n @ N)))))


def body_M(d):
    """Earth's body frame -> ecliptic frame (columns: x to lon 0 on the equator, y to 90 E, z to the north pole)"""
    th = gmst(d) * D2R
    xb = eq_to_ecl([math.cos(th), math.sin(th), 0])
    yb = eq_to_ecl([-math.sin(th), math.cos(th), 0])
    return np.column_stack([xb, yb, N])


def ground_frame(v_ecl, d):
    """a direction in the ecliptic frame, as seen in Earth's body frame (the ground is still)"""
    return body_M(d).T @ np.asarray(v_ecl, float)


def moon_M(d):
    """the Moon's body frame -> ecliptic: x towards Earth (the near side), z the Moon's axis"""
    st = moon_state(d)
    x = norm(-st["dir"])
    z = st["axis"]
    z = norm(z - (z @ x) * x)
    y = np.cross(z, x)
    return np.column_stack([x, y, z])


def sun_dec(d):
    return math.degrees(math.asin(float(sun_vec(d) @ N)))


def subsolar(d):
    s = ecl_to_eq(sun_vec(d))
    ra = math.degrees(math.atan2(s[1], s[0]))
    lon = ((ra - gmst(d) + 180) % 360) - 180
    return lon, math.degrees(math.asin(s[2]))


def altaz(lat, dec, ha):
    ph, de, h = lat * D2R, dec * D2R, ha * D2R
    alt = math.asin(math.sin(ph) * math.sin(de) + math.cos(ph) * math.cos(de) * math.cos(h))
    az = math.atan2(math.sin(h), math.cos(h) * math.sin(ph) - math.tan(de) * math.cos(ph)) + math.pi
    return alt / D2R, (az / D2R) % 360


def noon_alt(lat, dec):
    """the Sun's height at local solar noon: 90 deg minus the gap between the latitude and the declination.
    (The brief's 90 - latitude + declination is the northern-hemisphere form; it overshoots 90 for a southern place with the Sun to its north.)"""
    return 90 - abs(lat - dec)


def noon_side(lat, dec):
    return "south" if lat > dec else "north"


def eot_minutes(d):
    """equation of time, minutes (NOAA series), from the day number"""
    t = dt.datetime(2000, 1, 1, 12) + dt.timedelta(days=d)
    doy = t.timetuple().tm_yday
    g = 2 * math.pi / 365 * (doy - 1 + (t.hour - 12) / 24)
    return 229.18 * (0.000075 + 0.001868 * math.cos(g) - 0.032077 * math.sin(g) - 0.014615 * math.cos(2 * g) - 0.040849 * math.sin(2 * g))


if __name__ == "__main__":
    d = days(2027, 2, 6, 15)
    print("sample date", date_text(d), hhmm(d), " sun lon", round(sun_lon(d), 1), " earth lon", round(earth_lon(d), 1), " dec", round(sun_dec(d), 2))
    st = moon_state(d)
    el = (st["lon"] - sun_lon(d)) % 360
    print("moon lon", round(st["lon"], 1), " elongation", round(el, 1), " node", round(st["om"], 1), " u", round(math.degrees(st["u"]) % 360, 1), " moon dec", round(st["dec"], 1))
    print("moon-equator angle", round(moon_equator_angle(d), 2))
    xs = [moon_equator_angle(days(2020, 1, 1) + k * 30) for k in range(0, 260)]
    print("moon-equator range over 21 years", round(min(xs), 2), round(max(xs), 2), "(expect 18.3 to 28.6)")
    print("moon axis angle to ecliptic pole", round(math.degrees(math.acos(float(st["axis"] @ Z))), 2), " to orbit pole", round(math.degrees(math.acos(float(st["axis"] @ st["n"]))), 2))
    print("N", np.round(N, 3), " axial tilt", round(math.degrees(math.acos(float(N @ Z))), 2))
    for p in ("ldn", "hb"):
        nm, lat, lon, off = PLACES[p]
        print(nm, "noon alt", round(noon_alt(lat, sun_dec(d)), 1), noon_side(lat, sun_dec(d)), " June", round(noon_alt(lat, EPS), 1), " Dec", round(noon_alt(lat, -EPS), 1))
    print("subsolar", [round(x, 1) for x in subsolar(d)])
    print("sun width in Earths", round(SUN_WIDTH_ER, 1), " distance in Earth radii", round(SUN_ER))
    print("perihelion/aphelion distance ratio", round((1 + ECC) / (1 - ECC), 4))
