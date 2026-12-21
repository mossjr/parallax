"""Demo 9, "Why don't we fly off?": the figures behind the mock-ups.   python3 fly.py  prints them.

Every number on the design page is computed here (SAMPLE: Karan's src/core/flyoff.ts and Siddharth's oracle decide the real ones).
Formulas, all textbook:
  spin push (centrifugal acceleration) at latitude phi, away from the axis   a = w^2 R cos(phi)
  the part along the local vertical (what changes your weight)               a_up = w^2 R cos^2(phi)
  gravity (no spin)                                                          g = GM / R^2
  loose objects lift off where                                               w^2 R cos^2(phi) >= g
  critical day length at the equator                                         T = 2 pi sqrt(R / g)
  gravity at height h                                                        g(h) = g0 (R / (R + h))^2
  air: the US Standard Atmosphere 1976 layer formulas up to 86 km (geopotential height), a table value at 100 km
"""
import math

OMEGA = 7.2921159e-5          # rad/s, Earth's rotation rate (IERS)
SIDEREAL_S = 86164.0905       # s
R_EQ = 6378137.0              # m, WGS84 equatorial radius
GM = 3.986004418e14           # m^3/s^2, WGS84
G_STD = 9.80665               # m/s^2, standard gravity (the app's "g")
SPIN_MAX = 20.0               # the slider's top, times today's spin


# ---------------------------------------------------------------- the planet and its spin
def planet(spin=1.0, mass=1.0, size=1.0):
    """spin in multiples of today's rate; mass and size in multiples of Earth's"""
    R = R_EQ * size
    g = mass * GM / R ** 2
    w = spin * OMEGA
    return dict(spin=spin, mass=mass, size=size, R=R, g=g, w=w)


def push(p, lat):
    """spin push at latitude lat (deg), away from the axis, m/s^2"""
    return p["w"] ** 2 * p["R"] * math.cos(math.radians(lat))


def push_up(p, lat):
    """the part of the push along the local vertical, m/s^2"""
    return p["w"] ** 2 * p["R"] * math.cos(math.radians(lat)) ** 2


def speed(p, lat):
    """eastward speed of the ground at latitude lat, m/s"""
    return p["w"] * p["R"] * math.cos(math.radians(lat))


def day_s(p):
    return math.inf if p["w"] == 0 else 2 * math.pi / p["w"]


def lighter_pct(p, lat):
    """how much of your weight the spin cancels, per cent"""
    return 100.0 * push_up(p, lat) / p["g"]


def lighter_kg(p, lat, mass_kg=100.0):
    return mass_kg * push_up(p, lat) / p["g"]


def one_in(p, lat):
    f = push_up(p, lat) / p["g"]
    return math.inf if f == 0 else 1 / f


def critical_day_s(p):
    """the day length at which loose objects lift off at the equator"""
    return 2 * math.pi * math.sqrt(p["R"] / p["g"])


def critical_spin(p):
    """the same, as a multiple of today's spin"""
    return math.sqrt(p["g"] / p["R"]) / OMEGA


def lift_lat(p):
    """loose objects lift off between -lift_lat and +lift_lat (deg); None when nothing lifts"""
    x = p["g"] / (p["w"] ** 2 * p["R"]) if p["w"] else math.inf
    if x > 1:
        return None
    return math.degrees(math.acos(math.sqrt(x)))


def day_text(s):
    if math.isinf(s):
        return "no spin"
    if s >= 3 * 3600:
        h = int(s // 3600)
        m = int(round((s - 3600 * h) / 60))
        if m == 60:
            h, m = h + 1, 0
        return f"{h} h {m:02d} min"
    m = s / 60.0
    return f"{m:.1f} min" if m < 100 else f"{int(round(m))} min"


# the slider positions (t from 0 to 1) used on the page; the maths above is the oracle
def spin_of(t):
    return SPIN_MAX * t * t


def t_of_spin(n):
    return math.sqrt(n / SPIN_MAX)


def mass_of(t):
    return 4.0 ** (2 * t - 1)


def size_of(t):
    return 2.0 ** (2 * t - 1)


# ---------------------------------------------------------------- the air
R0 = 6356766.0                # m, USSA76 effective Earth radius for geopotential height
M_AIR = 0.0289644             # kg/mol
R_STAR = 8.31432              # J/(mol K)
P0 = 101325.0                 # Pa
LAYERS = [  # base geopotential height km, base temperature K, lapse K/km
    (0.0, 288.15, -6.5), (11.0, 216.65, 0.0), (20.0, 216.65, 1.0), (32.0, 228.65, 2.8),
    (47.0, 270.65, 0.0), (51.0, 270.65, -2.8), (71.0, 214.65, -2.0),
]
TOP_GEOP_KM = 84.852          # the layers end at 86 km geometric
P_100, RHO_100 = 0.032, 5.6e-7    # USSA76 table values at 100 km (Pa, kg/m^3): to be checked against the table by Karan


def geop(h_km):
    return R0 / 1000.0 * h_km / (R0 / 1000.0 + h_km)


def air(h_km):
    """(pressure Pa, density kg/m^3, temperature K) at geometric height h_km; layers to 86 km, a log-linear join to the table value at 100 km"""
    H = min(geop(h_km), TOP_GEOP_KM)
    if h_km <= 86.0:
        p, T, rho = P0, 288.15, None
        for i, (hb, Tb, L) in enumerate(LAYERS):
            ht = LAYERS[i + 1][0] if i + 1 < len(LAYERS) else TOP_GEOP_KM
            top = min(H, ht)
            if top <= hb:
                break
            if L == 0:
                p *= math.exp(-9.80665 * M_AIR * (top - hb) * 1000.0 / (R_STAR * Tb))
                T = Tb
            else:
                Tt = Tb + L * (top - hb)
                p *= (Tt / Tb) ** (-9.80665 * M_AIR / (R_STAR * L / 1000.0))
                T = Tt
        return p, p * M_AIR / (R_STAR * T), T
    p86, T86 = air(86.0)[0], air(86.0)[2]
    rho86 = p86 * M_AIR / (R_STAR * T86)
    f = (h_km - 86.0) / 14.0
    p = math.exp(math.log(p86) * (1 - f) + math.log(P_100) * f)
    rho = math.exp(math.log(rho86) * (1 - f) + math.log(RHO_100) * f)
    return p, rho, T86


def g_at(h_km, p=None):
    p = p or planet()
    return p["g"] * (p["R"] / (p["R"] + h_km * 1000.0)) ** 2


def g_pct(h_km):
    return 100.0 * (R_EQ / (R_EQ + h_km * 1000.0)) ** 2


def half_height_km():
    """the height at which the pressure is half of its sea-level value"""
    lo, hi = 0.0, 20.0
    for _ in range(60):
        mid = (lo + hi) / 2
        if air(mid)[0] > P0 / 2:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


K_B = 1.380649e-23
U = 1.66053906660e-27


def mean_speed(T=288.15, mass_u=28.9644):
    """mean thermal speed of an air molecule, m/s"""
    return math.sqrt(8 * K_B * T / (math.pi * mass_u * U))


def escape_speed(p=None):
    p = p or planet()
    return math.sqrt(2 * p["g"] * p["R"])


def fmt(x, n=3):
    if x == 0:
        return "0"
    if abs(x) >= 100:
        return f"{x:,.0f}"
    if abs(x) >= 10:
        return f"{x:.1f}"
    if abs(x) >= 1:
        return f"{x:.2f}"
    return f"{x:.{n}f}"


if __name__ == "__main__":
    e = planet()
    print("g (GM/R^2, equator radius)", round(e["g"], 4), "m/s2   standard g", G_STD)
    for lat in (0, 45, 90):
        print(f"lat {lat:>2}: speed {speed(e, lat):7.1f} m/s ({speed(e, lat) * 3.6:7.0f} km/h)  push {push(e, lat):.5f}  up {push_up(e, lat):.5f}  lighter {lighter_pct(e, lat):.3f}%  = {lighter_kg(e, lat):.3f} kg of 100  one in {one_in(e, lat):.0f}")
    print("day today", day_text(SIDEREAL_S), " critical day", round(critical_day_s(e) / 60, 2), "min", " = x", round(critical_spin(e), 2), "today")
    for n in (1, 5, 10, 17, 20):
        p = planet(n)
        print(f"spin x{n:>2}: day {day_text(day_s(p)):>10}  equator push {push(p, 0):7.3f} m/s2 = {100 * push(p, 0) / p['g']:6.1f}% of g   lift-off lat {lift_lat(p)}")
    p = planet(1, 0.25, 2.0)
    print("mass 0.25, size 2:  g", round(p["g"], 3), " critical day", day_text(critical_day_s(p)), " x", round(critical_spin(p), 2))
    p = planet(1, 4.0, 0.5)
    print("mass 4, size 0.5:   g", round(p["g"], 2), " critical day", day_text(critical_day_s(p)), " x", round(critical_spin(p), 2))
    print("half-height km", round(half_height_km(), 2))
    for h in (0, 5.5, 8.8, 11, 20, 30, 50, 86, 100):
        pr, rho, T = air(h)
        print(f"h {h:>5} km  p {pr:10.3f} Pa  {100 * pr / P0:7.3f}%  rho {rho:.3e}  T {T:.1f}  g {g_pct(h):.2f}%")
    print("g at ISS 408 km", round(g_pct(408), 1), "%")
    print("mean air molecule speed", round(mean_speed()), "m/s   escape speed", round(escape_speed() / 1000, 2), "km/s")
    print("a car pulling away ~3 m/s2 vs spin push", round(3 / push(e, 0)), "x")
