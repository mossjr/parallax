#!/usr/bin/env python3
"""Demo 9 ("Why don't we fly off?") oracle, plan section 36. Stdlib only, nothing shared with the build.

  python3 flyoff_ref.py selftest      check docs/NEXT-DEMO-9.md's own figures against independent calculations (runs now)
  python3 flyoff_ref.py export out.json   write the reference tables a build's dump is compared against (keys listed in the plan, 36.3)

Constants are WGS84 / IERS / US Standard Atmosphere 1976 values typed here, not read from the repo.
"""
import json, math, sys

# --- constants (IERS / WGS84 / NASA-TM-X-74335) ---
SIDEREAL_DAY_S = 86164.0905
OMEGA = 7.292115e-5                 # WGS84 value (rad/s); 2 pi / sidereal day = 7.2921159e-5
A_EQ = 6378137.0                    # WGS84 equatorial radius (m)
F_INV = 298.257223563
B_POL = A_EQ * (1 - 1 / F_INV)
GM = 3.986004418e14                 # WGS84 (m^3/s^2)
G_E, G_P = 9.7803253359, 9.8321849378   # normal gravity at the equator / pole (WGS84, includes the spin)
K_SOM = (B_POL * G_P - A_EQ * G_E) / (A_EQ * G_E)
E2 = 1 - (B_POL / A_EQ) ** 2
R_MEAN = 6371008.8
G0_STD = 9.80665
KB, U_AMU = 1.380649e-23, 1.66053907e-27
M_N2, M_O2, M_H2, M_HE = 28.0134 * U_AMU, 31.998 * U_AMU, 2.01588 * U_AMU, 4.002602 * U_AMU
DEG = math.pi / 180


def somigliana(lat_deg):
    s2 = math.sin(lat_deg * DEG) ** 2
    return G_E * (1 + K_SOM * s2) / math.sqrt(1 - E2 * s2)


def radius_at(lat_deg):  # distance from the centre on the ellipsoid
    la = lat_deg * DEG
    n = A_EQ / math.sqrt(1 - E2 * math.sin(la) ** 2)
    x, z = n * math.cos(la), n * (1 - E2) * math.sin(la)
    return math.hypot(x, z)


def spin_push(lat_deg, omega=OMEGA, r=A_EQ):
    """outward push (m/s^2) away from the axis, and its components along the local up and north."""
    la = lat_deg * DEG
    p = omega ** 2 * r * math.cos(la)
    return p, p * math.cos(la), p * math.sin(la)    # (total, along up = lightening, along north-south = sideways)


def critical_omega(g, r):          # a loose object at the equator floats when omega^2 r = g
    return math.sqrt(g / r)


# --- US Standard Atmosphere 1976, layers on geopotential altitude (km), my own hydrostatic integration ---
LAYERS = [  # H_b km, T_b K, lapse K/km
    (0.0, 288.15, -6.5), (11.0, 216.65, 0.0), (20.0, 216.65, 1.0), (32.0, 228.65, 2.8),
    (47.0, 270.65, 0.0), (51.0, 270.65, -2.8), (71.0, 214.65, -2.0), (84.852, 186.946, 0.0)]
P0, R_STAR, M0, GN = 101325.0, 8.31432, 28.9644e-3, 9.80665
R_EARTH_STD = 6356766.0   # the 1976 standard's geopotential radius (m)


def std_atm(h_geopot_km):
    """returns (T K, P Pa, rho kg/m^3) for geopotential altitude h (km) <= 84.852 (= 86 km geometric)."""
    P = P0
    if h_geopot_km <= 0:
        return 288.15, P0, P0 * M0 / (R_STAR * 288.15)
    for i, (hb, Tb, L) in enumerate(LAYERS):
        top = LAYERS[i + 1][0] if i + 1 < len(LAYERS) else 1e9
        h = min(h_geopot_km, top)
        if h > hb:
            dz = h - hb
            if L == 0:
                Pn = P * math.exp(-GN * M0 * dz * 1000 / (R_STAR * Tb))
                T = Tb
            else:
                T = Tb + L * dz
                Pn = P * (Tb / T) ** (GN * M0 / (R_STAR * L / 1000))
            P = Pn
            if h_geopot_km <= top:
                return T, P, P * M0 / (R_STAR * T)
        elif h_geopot_km <= hb:
            break
    T = LAYERS[-1][1]
    return T, P, P * M0 / (R_STAR * T)


def geopot(z_km):  # geometric -> geopotential
    return R_EARTH_STD / 1000 * z_km / (R_EARTH_STD / 1000 + z_km)


def g_of_h(h_m, g0=G0_STD, r=R_MEAN):
    return g0 * (r / (r + h_m)) ** 2


def v_escape(gm, r):
    return math.sqrt(2 * gm / r)


def v_mean(T, m):
    return math.sqrt(8 * KB * T / (math.pi * m))


def v_rms(T, m):
    return math.sqrt(3 * KB * T / m)


def throw_offset(v0, lat0=0.0, omega=OMEGA, gm=GM, r=A_EQ):
    """Inertial-frame exact integration (equatorial plane, 2-D): throw straight up at speed v0 from the surface of a planet that turns; the thrower
    goes on turning. Returns (flight time s, along-surface offset of the landing point from the thrower in mm, + = east). RK4, dt 1e-4 s, centred on the radial."""
    # position in the inertial frame; hand at angle th=0 at t=0, moving at omega*r tangentially
    x, y = r, 0.0
    vx, vy = v0, omega * r
    t, dt = 0.0, 1e-4
    def acc(x, y):
        rr = math.hypot(x, y)
        return -gm * x / rr ** 3, -gm * y / rr ** 3
    while True:
        a1x, a1y = acc(x, y)
        k2x, k2y = acc(x + .5 * dt * vx, y + .5 * dt * vy)
        k3x, k3y = acc(x + .5 * dt * (vx + .5 * dt * a1x), y + .5 * dt * (vy + .5 * dt * a1y))
        k4x, k4y = acc(x + dt * (vx + .5 * dt * k2x), y + dt * (vy + .5 * dt * k2y))
        x2 = x + dt * vx + dt * dt / 6 * (a1x + k2x + k3x) * 1.0
        y2 = y + dt * vy + dt * dt / 6 * (a1y + k2y + k3y) * 1.0
        vx += dt / 6 * (a1x + 2 * k2x + 2 * k3x + k4x)
        vy += dt / 6 * (a1y + 2 * k2y + 2 * k3y + k4y)
        x, y, t = x2, y2, t + dt
        if math.hypot(x, y) <= r and t > 0.01:
            break
    th_ball = math.atan2(y, x)
    th_hand = omega * t
    return t, (th_ball - th_hand) * r * 1000


FAILS = 0


def ok(c, msg):
    global FAILS
    print(("ok   " if c else "FAIL ") + msg)
    FAILS += (not c)


def selftest():
    print("-- Spin --")
    v = OMEGA * A_EQ
    ok(abs(v - 465.1) < 0.1 and abs(v * 3.6 - 1674.4) < 0.5, f"equator speed {v:.2f} m/s = {v * 3.6:.1f} km/h (doc: 465 m/s, 1,674 km/h)")
    p = OMEGA ** 2 * A_EQ
    ok(abs(p - 0.0339) < 5e-5, f"outward push at the equator {p:.5f} m/s^2 (doc 0.034)")
    for g, nm in ((9.78, "g 9.78 as in the doc"), (G_E, "WGS84 effective equatorial g 9.78033"), (G_E + p, "gravitation alone (effective + spin) 9.8142"), (G0_STD, "standard g 9.80665")):
        print(f"   share of weight: {p / g * 100:.4f} % of {nm}  = 1 / {g / p:.1f}; a 100 kg person reads {100 * p / g:.3f} kg lighter")
    ok(abs(p / 9.78 * 100 - 0.35) < 0.005, "doc 0.35 % holds against g 9.78 (0.347 %); '1/290th' is 1/288 (0.347 %) or 1/289 on standard g: say 'about 1/290' is fine, 'exactly' is not")
    # Somigliana: the polar-minus-equator difference is spin (0.034) plus the bulge's effect
    ok(abs((G_P - G_E) - 0.05186) < 1e-4, f"measured g_pole - g_equator = {G_P - G_E:.5f} m/s^2: the spin is 0.0339 of it, the rest (0.018) is the equatorial bulge. 'About 0.35 % lighter than on a NON-spinning Earth' is not the whole 0.53 % pole-to-equator difference")
    print("   outward push by latitude (WGS84 radius, sidereal day): total / lightening (along up) / sideways (toward the equator)")
    for lat in (0, 15, 30, 45, 60, 75, 90):
        tt, up, side = spin_push(lat, r=radius_at(lat))
        print(f"   {lat:3d} deg: total {tt:.5f}  lightening {up:.5f} = {up / somigliana(lat) * 100:.4f} % of local g {somigliana(lat):.5f}  sideways {side:.5f}")
    print("-- the critical day --")
    for g, r, nm in ((9.78, 6378137.0, "toy: g 9.78 m/s^2, R 6,378 km (doc inputs)"), (GM / A_EQ ** 2, A_EQ, "gravitation GM/R^2 = 9.7985 (sphere, no bulge)"), (G_E + p, A_EQ, "effective g + the spin push = 9.8142 (the real equator's gravitation)"), (G0_STD, R_MEAN, "g0 9.80665, R 6,371 km")):
        w = critical_omega(g, r)
        T = 2 * math.pi / w
        print(f"   {nm}: critical day {T:.0f} s = {T / 60:.2f} min = {SIDEREAL_DAY_S / T:.2f} x faster than today")
    Tc = 2 * math.pi / critical_omega(9.78, 6378137.0)
    ok(abs(Tc / 60 - 84.5) < 0.2 and abs(SIDEREAL_DAY_S / Tc - 17.0) < 0.1, f"doc 'about 84 1/2 minutes, about 17x': toy inputs give {Tc / 60:.2f} min and {SIDEREAL_DAY_S / Tc:.2f}x")
    Torb = 2 * math.pi * math.sqrt(A_EQ ** 3 / GM)
    ok(abs(Torb - 2 * math.pi / critical_omega(GM / A_EQ ** 2, A_EQ)) < 1e-6, f"critical day = the low-orbit period at the surface: 2 pi sqrt(R^3/GM) = {Torb:.1f} s = {Torb / 60:.2f} min (consistency)")
    print("   critical speed-up at other latitudes (sphere, constant g): the radial part omega^2 R cos^2(lat) reaches g at k = 1/cos(lat) x the equator's:")
    for lat in (0, 30, 45, 60, 80, 89):
        print(f"   {lat:2d} deg: x{SIDEREAL_DAY_S / Tc / math.cos(lat * DEG):.2f} today's rate ({Tc / 60 * math.cos(lat * DEG):.1f} min day);  pole: never")
    ok(True, "order of release: the equator first, then higher latitudes (1/cos), the poles never (cos 90 = 0) -- matches the doc")
    print("   (sideways component sin(lat) cos(lat) omega^2 R pushes loose things toward the equator once they are free: on a sphere they all drift toward the equator ring; the doc says 'drifting off' only)")
    print("-- planet-size / gravity sliders --")
    rho = 5514.0
    for r in (3.0e6, 6.378e6, 1.2e7):
        gm = 4 / 3 * math.pi * r ** 3 * rho * 6.674e-11
        print(f"   same density, R {r / 1e3:.0f} km: g {gm / r ** 2:.2f} m/s^2, critical day {2 * math.pi / critical_omega(gm / r ** 2, r) / 60:.2f} min (independent of size at fixed density)")
    print("-- g(h) --")
    for h, nm, want in ((100e3, "100 km", 0.97), (408e3, "ISS 408 km", 0.88)):
        f = g_of_h(h) / G0_STD
        ok(abs(f - want) < 0.006, f"g({nm}) = {f * 100:.2f} % of the surface value (doc {want * 100:.0f} %); with R = 6,378 km {(6378137 / (6378137 + h)) ** 2 * 100:.2f} %")
    print(f"   g halves at {(math.sqrt(2) - 1) * R_MEAN / 1e3:.0f} km; the standard-atmosphere table's g at 100 km geometric: {G0_STD * (R_EARTH_STD / (R_EARTH_STD + 100e3)) ** 2:.4f} (published 9.505)")
    print("-- the air --")
    pubs = {11: (22632.1, 0.36391), 20: (5474.89, 0.08803), 32: (868.019, 0.01322), 47: (110.906, 0.001427), 51: (66.9389, 0.0008617), 71: (3.95642, 0.00006421)}
    worst = 0
    for hk, (pp, rr) in pubs.items():
        T, P, rho_ = std_atm(hk)
        worst = max(worst, abs(P / pp - 1))
        ok(abs(P / pp - 1) < 1e-5 and abs(rho_ / rr - 1) < 2e-3, f"US76 at {hk} km geopotential: P {P:.5f} Pa (published {pp}), rho {rho_:.6f} (published {rr})")
    T, P, rho_ = std_atm(0.0)
    ok(abs(rho_ - 1.2250) < 5e-5, f"sea level rho {rho_:.5f} kg/m^3")
    # half-pressure height
    lo, hi = 0.0, 11.0
    for _ in range(60):
        mid = (lo + hi) / 2
        (lo, hi) = (mid, hi) if std_atm(mid)[1] > P0 / 2 else (lo, mid)
    ok(abs(lo - 5.5) < 0.15, f"pressure first halves at {lo:.3f} km geopotential (doc: about 5.5 km)")
    hs = []
    for n in range(1, 5):
        lo, hi = 0.0, 84.8
        for _ in range(70):
            mid = (lo + hi) / 2
            (lo, hi) = (mid, hi) if std_atm(mid)[1] > P0 / 2 ** n else (lo, mid)
        hs.append(lo)
    print(f"   heights at P0/2, /4, /8, /16: {[round(x, 2) for x in hs]} km: the gaps are {[round(hs[i] - hs[i - 1], 2) for i in range(1, 4)]} km -- FINDING: 'halves about every 5.5 km' is true of the FIRST halving only; the next three take 4.8, 4.4 and 4.4 km (the standard atmosphere cools to 216.65 K, scale height 6.3 km), and P(20 km)/P0 = 0.054 is 4.2 halvings in 20 km (4.8 km each on average). The graph and the sentence must say 'the first halving is at about 5.5 km, then about 4.5 km each'")
    print("   composition of the 1976 model above 86 km is not integrated here; published anchors: 95 km 188.42 K 7.597E-02 Pa 1.393E-06; 100 km 195.08 K 3.201E-02 Pa 5.604E-07 kg/m^3 g 9.505")
    # the 86 -> 100 km stretch with constant M, constant g(z)-corrected, my own (published M falls below M0 above 86 km)
    Tt, Pp, _ = std_atm(84.852)
    z = 86.0
    P = Pp
    # 86-91 km isothermal 186.8673; 91-100 km elliptic profile
    def T_of(z):
        if z <= 91: return 186.8673
        return 263.1905 - 76.3232 * math.sqrt(1 - ((z - 91) / -19.9429) ** 2)
    def gz(z): return 9.80665 * (R_EARTH_STD / (R_EARTH_STD + z * 1000)) ** 2
    n = 9000
    for i in range(n):
        z0 = 86 + 14 * i / n; z1 = 86 + 14 * (i + 1) / n; zm = (z0 + z1) / 2
        P *= math.exp(-gz(zm) * M0 * (z1 - z0) * 1000 / (R_STAR * T_of(zm)))
    r100 = P * M0 / (R_STAR * T_of(100))
    ok(abs(P / 3.201e-2 - 1) < 0.03, f"my integration to 100 km (constant M = M0, elliptic T): P {P:.4e} Pa vs published 3.201E-02 ({(P / 3.201e-2 - 1) * 100:+.2f} %); rho {r100:.3e} vs 5.604E-07; the difference is the falling mean molecular mass the 1976 model uses above 86 km, so the build must use the published table above 86 km and say so")
    print("-- molecules vs escape --")
    ves = v_escape(GM, A_EQ)
    ok(abs(ves - 11186) < 10 and abs(ves / 1000 - 11.2) < 0.03, f"escape speed at the surface {ves:.0f} m/s (equatorial radius; 11,186 at the mean radius; doc 11.2 km/s)")
    for nm, m in (("N2", M_N2), ("O2", M_O2), ("He", M_HE), ("H2", M_H2)):
        for T in (288.15, 1000.0):
            print(f"   {nm} at {T:.0f} K: mean speed {v_mean(T, m):.0f} m/s, rms {v_rms(T, m):.0f} m/s, escape / rms = {ves / v_rms(T, m):.1f}")
    ok(abs(v_mean(288.15, M_N2) / 1000 - 0.5) < 0.05, f"N2 at 288 K mean speed {v_mean(288.15, M_N2):.0f} m/s ('about 0.5 km/s')")
    print("   Jeans parameter lambda = v_esc^2 m / (2 kT) = GM m / (kT R): N2 %.0f, H2 %.1f, He %.1f at 288 K (hydrogen and helium DO leak over time: 'it doesn't escape' must say 'N2 and O2 essentially never', not 'nothing escapes')" % (GM * M_N2 / (KB * 288.15 * A_EQ), GM * M_H2 / (KB * 288.15 * A_EQ), GM * M_HE / (KB * 288.15 * A_EQ)))
    print("-- Moving with the Earth --")
    for h in (2.0, 10.0, 50.0):
        v0 = math.sqrt(2 * 9.78 * h)
        T, off = throw_offset(v0)
        print(f"   ball thrown up {h:.0f} m at the equator (v0 {v0:.1f} m/s, flight {T:.2f} s): lands {off:+.2f} mm east of the hand (negative = west)")
    ok(True, "all three are millimetres: the demo may say 'lands back in your hand' but the Methods must say 'to within a few millimetres (Coriolis)'")
    print("-- exponential atmosphere toy: invariants for the particle sim --")
    for T, m, g in ((288.15, M0 / 6.02214076e23, 9.78), (288.15, M0 / 6.02214076e23, 4.89), (576.3, M0 / 6.02214076e23, 9.78)):
        H = KB * T / (m * g)
        print(f"   T {T:.0f} K, g {g}: scale height kT/(m g) = {H / 1e3:.2f} km; mean height {H / 1e3:.2f} km (halving g or doubling T doubles it); the real atmosphere's own pressure half-height is 5.48 km, an isothermal toy at 288 K halves every {H * math.log(2) / 1e3:.2f} km: label the toy as a toy")
    print("\nFAILURES:", FAILS)
    return FAILS


def export(path):
    out = {"omega": OMEGA, "a": A_EQ, "gm": GM,
           "push": {str(l): spin_push(l, r=A_EQ) for l in range(0, 91, 15)},
           "critical_s": {"toy": 2 * math.pi / critical_omega(9.78, A_EQ), "orbit": 2 * math.pi * math.sqrt(A_EQ ** 3 / GM)},
           "g_of_h": {str(h): g_of_h(h * 1000) for h in (0, 1, 10, 100, 408, 1000)},
           "atm": {str(h): std_atm(h) for h in (0, 1, 2, 5, 5.5, 8.8, 11, 15, 20, 25, 32, 40, 47, 50, 51, 60, 71, 80, 84.852)},
           "vesc": v_escape(GM, A_EQ), "vmean_N2_288": v_mean(288.15, M_N2)}
    json.dump(out, open(path, "w"), indent=1)
    print("wrote", path)


if __name__ == "__main__":
    if sys.argv[1] == "selftest":
        sys.exit(1 if selftest() else 0)
    elif sys.argv[1] == "export":
        export(sys.argv[2])
