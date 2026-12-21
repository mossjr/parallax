"""Spinning air (Demo 8) mock-up: the figures and the flow sketches in one place.

Every number the page prints comes from here and is marked SAMPLE / "computed here, oracle to confirm":
Karan's core is the source of truth for Coriolis f, the inertial period and the storm tables; Vikram's note (ARCHITECTURE 6.12) decides the solver.

  OMEGA   Earth's rotation rate, 7.2921159e-5 rad/s (one sidereal day, 86,164.1 s). Standard value (IERS); Karan cites it.
  f       Coriolis parameter, 2 * OMEGA * sin(latitude).
  T       inertial-circle period, 2 * pi / |f| = (one sidereal day / 2) / |sin(latitude)|, about 12 h / sin(latitude).

The flow sketches (streak paths) are DRAWINGS of the idea, not a solver: a storm is an inflow plus a turn whose sign follows the hemisphere,
a snow globe is a solid-body lag. They exist so the layout can be judged; the rate, speed and the strength of the curve are layout only.

    python3 air.py     prints the check values
"""
import math

import numpy as np

R = 6371.0088          # km, the app's Earth radius
OMEGA = 7.2921159e-5   # rad/s
SIDEREAL_S = 2 * math.pi / OMEGA
NO_SPIN_DEG = 5.0      # Arjun's brief: nothing forms within ~5 degrees of the equator


def f_of(lat_deg):
    return 2 * OMEGA * math.sin(math.radians(lat_deg))


def inertial_h(lat_deg):
    s = abs(math.sin(math.radians(lat_deg)))
    return None if s < 1e-9 else (SIDEREAL_S / 2 / 3600.0) / s


def sci(x):
    """6.4e-5 -> '6.4 × 10⁻⁵'"""
    m, e = f"{x:.1e}".split("e")
    sup = str(int(e)).replace("-", "⁻").translate(str.maketrans("0123456789", "⁰¹²³⁴⁵⁶⁷⁸⁹"))
    return f"{m} × 10{sup}"


def spin_word(lat_deg):
    if abs(lat_deg) < NO_SPIN_DEG:
        return "none"
    return "counter-clockwise" if lat_deg > 0 else "clockwise"


# ---------------------------------------------------------------- the flat disc (what if: the disc turns about its centre)
G = 9.80665                      # m/s^2, standard gravity
K_DEFAULT = 2 / math.pi          # the shared Disc scale default (D58, Equator): the disc's radius is k * pi * R


def f_disc():
    """Coriolis parameter on a disc turning at Omega about the vertical through its centre: 2 * Omega, the same everywhere and the same sign"""
    return 2 * OMEGA


def disc_r_km(lat_deg, k=K_DEFAULT):
    """distance from the disc's centre (the north pole) to a place, on the disc at scale k: k * R * colatitude"""
    return k * R * math.radians(90.0 - lat_deg)


def rim_km(k=K_DEFAULT):
    return k * math.pi * R


def centrifugal(r_km):
    """outward acceleration omega^2 * r, in m/s^2"""
    return OMEGA ** 2 * r_km * 1000.0


def rim_speed_ms(r_km):
    """speed of a point on the disc at distance r from the centre, at one turn per sidereal day"""
    return OMEGA * r_km * 1000.0


def globe_equator_km():
    return R


def centrifugal_pct(r_km):
    return 100.0 * centrifugal(r_km) / G


# the four presets. NAMES and years are from memory, hemisphere is fixed by the sign of the latitude; the latitude/longitude are
# DRAWING positions only (roughly where the sheet shows the seed). Karan's cited table (tracks, dates, spin) replaces every value here.
PRESETS = [
    dict(id="katrina", name="Hurricane Katrina", where="Gulf of Mexico", year="2005", lat=26.0, lon=-89.0),
    dict(id="haiyan", name="Typhoon Haiyan", where="Western Pacific", year="2013", lat=10.0, lon=130.0),
    dict(id="yasi", name="Cyclone Yasi", where="Coral Sea, Queensland", year="2011", lat=-17.0, lon=153.0),
    dict(id="catarina", name="Hurricane Catarina", where="South Atlantic", year="2004", lat=-28.5, lon=-46.0),
]


# ---------------------------------------------------------------- sphere helpers
def vec(lon, lat):
    lo, la = math.radians(lon), math.radians(lat)
    return np.array([math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la)])


def lonlat(p):
    return math.degrees(math.atan2(p[1], p[0])), math.degrees(math.asin(max(-1, min(1, p[2]))))


def enu(p):
    """east and north unit vectors at p"""
    z = np.array([0, 0, 1.0])
    e = np.cross(z, p)
    n = np.linalg.norm(e)
    e = e / n if n > 1e-9 else np.array([0, 1.0, 0])
    return e, np.cross(p, e)


def trace(p0, vfun, n=14, h=0.012):
    """follow a velocity field on the unit sphere; returns n+1 points"""
    pts = [p0]
    p = p0
    for _ in range(n):
        v = vfun(p)
        p = p + v * h
        p = p / np.linalg.norm(p)
        pts.append(p)
    return pts


def storm_field(lat, lon, hemi, inflow=1.0, turn=1.0, r0_km=900.0, reach_km=2600.0):
    """inflow toward the seed plus a turn whose sign follows the hemisphere (CCW north, CW south seen from above); both fade with distance"""
    c = vec(lon, lat)
    e0, n0 = enu(c)
    s = 1.0 if hemi >= 0 else -1.0

    def fn(p):
        x = R * float(p @ e0)
        y = R * float(p @ n0)
        r = math.hypot(x, y)
        if r < 1e-6 or float(p @ c) < 0:
            return np.zeros(3)
        rr = r / r0_km
        g = rr / (1 + rr * rr) ** 1.0 * math.exp(-(r / reach_km) ** 2)
        ur = -inflow * g
        ut = s * turn * g * 1.25
        vx = (ur * x / r) + (ut * -y / r)
        vy = (ur * y / r) + (ut * x / r)
        v = vx * e0 + vy * n0
        return v - float(v @ p) * p
    return fn


def solid_field(axis, rate, wobble=0.0, axis2=None):
    """snow globe, in the ground's frame: the air lags, so it runs against the spin around the axis; a second slow term adds the slosh"""
    a = np.array(axis, float)
    a /= np.linalg.norm(a)
    b = np.array(axis2 if axis2 is not None else [0.3, -0.8, 0.5], float)
    b /= np.linalg.norm(b)

    def fn(p):
        v = -rate * np.cross(a, p) + wobble * rate * np.cross(b, p) * math.sin(3.1 * float(p @ b))
        return v - float(v @ p) * p
    return fn


if __name__ == "__main__":
    for lat in (5, 10, 17, 26, 28.5, 45, 60, 90):
        print(f"{lat:>5}°  f = {sci(f_of(lat))} per s   inertial period = {inertial_h(lat):.1f} h")
    print("sidereal day", round(SIDEREAL_S, 1), "s;  12 h / sin(30°) =", round(12 / 0.5, 1), "h (vs", round(inertial_h(30), 2), ")")
    print("disc: f = 2 Omega =", sci(f_disc()), "per s everywhere; inertial circle", round(SIDEREAL_S / 2 / 3600.0, 2), "h")
    print("globe equator", round(centrifugal(R), 4), "m/s2", round(centrifugal_pct(R), 2), "% of g", round(rim_speed_ms(R)), "m/s")
    for k, name in ((1.0, "k = 1 (North Pole scale)"), (K_DEFAULT, "k = 2/pi (Equator, the default)")):
        print(name, " rim", round(rim_km(k)), "km", round(centrifugal(rim_km(k)), 4), "m/s2", round(centrifugal_pct(rim_km(k)), 2), "% of g", round(rim_speed_ms(rim_km(k))), "m/s rim speed")
        for p in PRESETS:
            r = disc_r_km(p["lat"], k)
            print("   ", p["name"], round(r), "km from the centre", round(centrifugal(r), 4), "m/s2", round(centrifugal_pct(r), 2), "% of g")
