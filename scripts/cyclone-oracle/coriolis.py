#!/usr/bin/env python3
"""Demo 8 ("Spinning air") oracle (plan section 35). Stdlib only; from the equations of motion in a rotating frame, NOT from src/.
Earth: OMEGA = 7.2921159e-5 rad/s (sidereal), R = 6371.0088 km. f = 2 OMEGA sin(lat).
Facts the module must obey (each is asserted by selftest against an exact solution or a numerical integration of the full 3D rotating-frame equation):
  * Coriolis parameter f = 2 OMEGA sin(phi); inertial period T = 2 pi / |f| = 11.9672 h / |sin phi| (sidereal half day over sin phi); inertial radius r = v / |f|.
  * A free parcel in the rotating frame is deflected to the RIGHT of its motion in the northern hemisphere and to the LEFT in the southern; none at the equator.
    A free parcel's inertial circle therefore runs clockwise in the north and counter-clockwise in the south (anticyclonic), seen from above the local vertical.
  * A converging flow round a low (a storm seed) acquires CYCLONIC spin: counter-clockwise in the north, clockwise in the south; none within a few degrees of the equator
    (f -> 0; the spin-up time 1/f exceeds any storm's life: at 5 degrees 1/f = 1.97 h x ... see spinup_hours).
  * Frame consistency: a point fixed to the ground at (lat, lon) has inertial longitude lon + OMEGA t; a parcel at rest in space (inertial) moves WESTWARD over the ground at OMEGA cos(lat) R,
    so the Space and Earth views must show the same tracer, related by a rotation of -OMEGA t about the polar axis (assert to 1e-9 rad).
usage: coriolis.py selftest | coriolis.py table | coriolis.py check DUMP.json
DUMP rows (to be fixed with Karan/Vikram's API): {kind:'inertial', lat, speed_ms, period_h, radius_km, sense:'cw'|'ccw'} | {kind:'spin', lat, sense} | {kind:'frame', lat, lon0, t_s, space:[lat,lon], earth:[lat,lon]}"""
import json, math, sys
OMEGA = 7.2921159e-5
R = 6371008.8
D = math.pi / 180
def f(lat): return 2 * OMEGA * math.sin(lat * D)
def inertial_period_h(lat): return 2 * math.pi / abs(f(lat)) / 3600
def inertial_radius_km(lat, v_ms): return v_ms / abs(f(lat)) / 1000
def spinup_hours(lat): return 1 / abs(f(lat)) / 3600       # e-folding time of the rotation a converging flow acquires
def deflection_sense(lat):
    """'right' (north), 'left' (south), None (equator: |lat| < 1e-9)"""
    s = math.sin(lat * D); return None if abs(s) < 1e-12 else ("right" if s > 0 else "left")
def inertial_sense(lat):
    """direction a free parcel circles, seen from above: north clockwise (turns right), south counter-clockwise"""
    d = deflection_sense(lat); return None if d is None else ("cw" if d == "right" else "ccw")
def cyclone_sense(lat):
    """direction a cyclone (low) spins, seen from above: north counter-clockwise, south clockwise"""
    d = deflection_sense(lat); return None if d is None else ("ccw" if d == "right" else "cw")
def forms(lat, min_lat=5.0): return abs(lat) >= min_lat
def integrate_inertial(lat, v, T_steps=4000, periods=1.0):
    """f-plane full equation du/dt = f v, dv/dt = -f u (RK4), parcel launched east at speed v; returns (xs, ys, dt). x east, y north."""
    ff = f(lat); T = 2 * math.pi / abs(ff); n = T_steps; dt = periods * T / n
    def F(u, v_): return ff * v_, -ff * u
    x = y = 0.0; u, w = v, 0.0; xs = [x]; ys = [y]
    for _ in range(n):
        k1 = F(u, w); k2 = F(u + 0.5 * dt * k1[0], w + 0.5 * dt * k1[1]); k3 = F(u + 0.5 * dt * k2[0], w + 0.5 * dt * k2[1]); k4 = F(u + dt * k3[0], w + dt * k3[1])
        du = dt / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]); dw = dt / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])
        x += dt * (u + 0.5 * du); y += dt * (w + 0.5 * dw); u += du; w += dw; xs.append(x); ys.append(y)
    return xs, ys, dt
def orientation(xs, ys):
    """signed area: > 0 counter-clockwise, < 0 clockwise"""
    a = 0.0
    for i in range(len(xs) - 1): a += xs[i] * ys[i + 1] - xs[i + 1] * ys[i]
    return a / 2
def space_to_earth(lat, lon_inertial_deg, t_s):
    """a point with inertial longitude L is over ground longitude L - OMEGA t"""
    return lat, ((lon_inertial_deg - math.degrees(OMEGA * t_s) + 180) % 360) - 180
def selftest():
    assert abs(inertial_period_h(90) - 11.9672) < 1e-3                                  # sidereal half day
    assert abs(inertial_period_h(30) - 2 * inertial_period_h(90)) < 1e-9                # 23.93 h at 30 degrees
    assert abs(inertial_period_h(14.9) * math.sin(14.9 * D) - 11.9672) < 1e-3
    for lat in (-75, -45, -10, 10, 26, 45, 80):
        assert abs(f(lat) + f(-lat)) < 1e-18                                            # odd in latitude
        for v in (5.0, 25.0, 60.0):
            xs, ys, dt = integrate_inertial(lat, v)
            r = inertial_radius_km(lat, v) * 1000
            # the exact solution is a circle of radius v/|f|: the path returns to the start after one period, and its diameter is 2 r
            assert abs(xs[-1]) < 1e-4 * r and abs(ys[-1]) < 1e-4 * r, (lat, v, xs[-1], ys[-1])
            assert abs((max(ys) - min(ys)) - 2 * r) < 1e-3 * r or abs((max(xs) - min(xs)) - 2 * r) < 1e-3 * r
            o = orientation(xs, ys)
            assert (o < 0) == (inertial_sense(lat) == "cw"), (lat, o)                   # north clockwise, south counter-clockwise
            assert abs(abs(o) - math.pi * r * r) < 2e-3 * math.pi * r * r               # area of the circle
    assert deflection_sense(0) is None and inertial_sense(0) is None and cyclone_sense(0) is None
    assert cyclone_sense(26) == "ccw" and cyclone_sense(-18) == "cw" and cyclone_sense(10.7) == "ccw" and cyclone_sense(-28) == "cw"
    assert not forms(0) and not forms(4.9) and not forms(-4.9) and forms(5) and forms(-10)
    assert abs(spinup_hours(5) - 1 / (2 * OMEGA * math.sin(5 * D)) / 3600) < 1e-12 and 1.9 < spinup_hours(5) * 1 < 2.0 * 1e3  # 1/f at 5 degrees = 21.9 h
    # frame: a parcel at rest in space moves west over the ground at OMEGA R cos(lat)
    lat, lon0 = 40.0, 20.0; t = 3600.0
    la, lo = space_to_earth(lat, lon0, t); shift = ((lo - lon0 + 540) % 360) - 180
    assert abs(shift + math.degrees(OMEGA * t)) < 1e-9 and shift < 0
    assert abs(math.radians(-shift) * R * math.cos(lat * D) - OMEGA * R * math.cos(lat * D) * t) < 1e-6
    print("selftest ok (f, inertial period/radius/sense by exact solution and RK4, cyclone spin sense, no spin at the equator, Space-Earth frame)")
def table():
    print("lat  f(1/s)       inertial period h  radius km at 20 m/s  free parcel  cyclone  forms(>=5 deg)")
    for lat in (-60, -28, -17.5, -5, 0, 5, 10.7, 26, 45, 80):
        print("%5.1f %+.3e %10s %12s %12s %8s %s" % (lat, f(lat), "-" if lat == 0 else "%.2f" % inertial_period_h(lat), "-" if lat == 0 else "%.0f" % inertial_radius_km(lat, 20), inertial_sense(lat), cyclone_sense(lat), forms(lat)))
def check(path, tol=0.01):
    bad = n = 0
    for r in json.load(open(path)):
        n += 1; k = r.get("kind")
        if k == "inertial":
            if abs(r["period_h"] - inertial_period_h(r["lat"])) > tol * inertial_period_h(r["lat"]) or abs(r["radius_km"] - inertial_radius_km(r["lat"], r["speed_ms"])) > tol * inertial_radius_km(r["lat"], r["speed_ms"]) or r["sense"] != inertial_sense(r["lat"]): bad += 1; print("FAIL", r)
        elif k == "spin":
            if r["sense"] != cyclone_sense(r["lat"]): bad += 1; print("FAIL spin", r)
        elif k == "frame":
            la, lo = space_to_earth(r["lat"], r["lon0"], r["t_s"]); e = r["earth"]
            if abs(e[0] - la) > 1e-6 or abs(((e[1] - lo + 540) % 360) - 180) > 1e-6: bad += 1; print("FAIL frame", r, la, lo)
    print("checked", n, "rows;", "FAIL" if bad else "PASS", bad, "failures"); return bad
if __name__ == "__main__":
    c = sys.argv[1] if len(sys.argv) > 1 else "selftest"
    if c == "selftest": selftest()
    elif c == "table": table()
    else: sys.exit(1 if check(sys.argv[2]) else 0)
