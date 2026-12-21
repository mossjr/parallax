#!/usr/bin/env python3
"""Demo 8 ("Spinning air") oracle for src/core/air.ts, plan section 35.

An independent integrator (numpy, classical RK4 on the 3-D equations of ARCHITECTURE 6.12.1, NOT the Strang/exact-rotation scheme of air.ts)
plus one formulation that shares nothing with the ground-frame equations: the INERTIAL frame (a free parcel on a frictionless sphere moves on a great circle).

  python3 air_ref.py gen  scen.json     write the scenarios
  (run the build:  npx tsx scripts/cyclone-oracle/dump_air.ts scen.json > out.json   from a checkout of the build)
  python3 air_ref.py check scen.json out.json

Units: R = 1, spin Omega = 1 rad per time unit (a day = 2 pi). Acceptance tests are those of ARCHITECTURE 6.12.8.
"""
import json, math, sys
import numpy as np

DEG = math.pi / 180
OM = np.array([0.0, 1.0, 0.0])


def unit(lat, lon):  # the stage's axes: x = cos la sin lo, y = sin la, z = cos la cos lo
    la, lo = lat * DEG, lon * DEG
    return np.array([math.cos(la) * math.sin(lo), math.sin(la), math.cos(la) * math.cos(lo)])


def east_north(p):
    up = np.array([0, 1.0, 0])
    e = np.cross(up, p)
    e /= np.linalg.norm(e)
    nrt = np.cross(p, e)
    return e, nrt


def life_spec(age_days, fratio):
    """Seed life 0..1 (6.12.5): smooth ramp over 0.5 d, hold, fill over 1 d scaled by min(1, |sin lat| / sin 10 deg). The hold length (2 d) is the build's; the doc gives none."""
    ramp, hold, fill, fc = 0.5, 2.0, 1.0, math.sin(10 * DEG)
    if age_days <= 0:
        return 0.0
    if age_days < ramp:
        x = age_days / ramp
        return x * x * (3 - 2 * x)
    tau = fill * min(1.0, abs(fratio) / fc)
    if age_days <= ramp + hold:
        return 1.0
    if tau <= 1e-9:
        return 0.0
    x = (age_days - ramp - hold) / tau
    return 0.0 if x >= 1 else 1 - x * x * (3 - 2 * x)


def accel(p, w, omega, gamma, seeds_c, seeds_r0, seeds_depth, balanced):
    """dw/dt for arrays p, w (N x 3): -f p x w - gamma w - |w|^2 p (stay on the sphere) + seed pull [+ tangential centrifugal if not balanced]."""
    f = 2 * (p @ omega)
    a = -f[:, None] * np.cross(p, w) - gamma * w - (w * w).sum(1)[:, None] * p
    if not balanced:
        cen = (omega @ omega) * p - (p @ omega)[:, None] * omega
        cen -= (cen * p).sum(1)[:, None] * p
        a += cen
    for c, r0, D in zip(seeds_c, seeds_r0, seeds_depth):
        cd = np.clip(p @ c, -1, 1)
        d = np.arccos(cd)
        t = c[None, :] - cd[:, None] * p
        tl = np.linalg.norm(t, axis=1)
        ok = (d > 1e-12) & (tl > 1e-12)
        mag = np.where(ok, D * (d / r0 ** 2) * np.exp(-d * d / (2 * r0 * r0)) / np.where(tl > 1e-12, tl, 1), 0.0)
        a += mag[:, None] * t
    return a


def rk4(p0, w0, omega, gamma, dt, steps, record_every, seeds=None, balanced=True, alpha=None):
    seeds = seeds or []
    p, w = p0.copy(), w0.copy()
    day = 2 * math.pi / abs(omega[1] or 1)
    rec = [(0.0, p.copy(), w.copy())]
    cs = [np.array(s["c"]) for s in seeds]
    r0s = [s["r0"] for s in seeds]

    def depths(t):
        return [s["D"] * life_spec(t / day, s["fRatio"]) for s in seeds]

    def F(p, w, t):
        a = accel(p, w, omega, gamma, cs, r0s, depths(t), balanced)
        return w, a

    for k in range(steps):
        t = k * dt
        k1p, k1w = F(p, w, t)
        k2p, k2w = F(p + .5 * dt * k1p, w + .5 * dt * k1w, t + .5 * dt)
        k3p, k3w = F(p + .5 * dt * k2p, w + .5 * dt * k2w, t + .5 * dt)
        k4p, k4w = F(p + dt * k3p, w + dt * k3w, t + dt)
        p = p + dt / 6 * (k1p + 2 * k2p + 2 * k3p + k4p)
        w = w + dt / 6 * (k1w + 2 * k2w + 2 * k3w + k4w)
        p /= np.linalg.norm(p, axis=1)[:, None]
        w -= (w * p).sum(1)[:, None] * p
        if (k + 1) % record_every == 0:
            rec.append(((k + 1) * dt, p.copy(), w.copy()))
    return rec


def inertial_truth(p0, w0, omega, t):
    """Balance off, no friction, no forcing: the parcel is free in INERTIAL space, so it is on a great circle at constant speed.
    Inertial velocity v = w + Omega x p; P(t) = P0 cos(s t) + v_hat sin(s t); back to the ground by the inverse spin; w = v(t) rotated back - Omega x p(t)."""
    v = w0 + np.cross(omega, p0)
    s = np.linalg.norm(v)
    vh = v / s
    P = p0 * math.cos(s * t) + vh * math.sin(s * t)
    V = -p0 * s * math.sin(s * t) + vh * s * math.cos(s * t)
    th = np.linalg.norm(omega) * t  # ground turns by +th about omega, so the inverse is -th
    ax = omega / np.linalg.norm(omega)

    def rot(x, a):
        return x * math.cos(a) + np.cross(ax, x) * math.sin(a) + ax * (x @ ax) * (1 - math.cos(a))

    p = rot(P, -th)
    wv = rot(V, -th) - np.cross(omega, p)
    return p, wv


def heading_turn_period(rec, lat0):
    """Time for the heading (angle of w from local east, toward north) to turn by 2 pi; returns (T, sense) with sense 'clockwise'/'counter-clockwise' seen from above."""
    ang = []
    for t, p, w in rec:
        e, n = east_north(p[0])
        ang.append((t, math.atan2(w[0] @ n, w[0] @ e)))
    un = [ang[0][1]]
    for _, a in ang[1:]:
        d = (a - un[-1] + math.pi) % (2 * math.pi) - math.pi
        un.append(un[-1] + d)
    total = un[-1] - un[0]
    sense = "clockwise" if total < 0 else "counter-clockwise"
    for i in range(1, len(ang)):
        a0, a1 = abs(un[i - 1] - un[0]), abs(un[i] - un[0])
        if a1 >= 2 * math.pi:
            f = (2 * math.pi - a0) / (a1 - a0)  # linear refinement inside the sample interval
            return ang[i - 1][0] + f * (ang[i][0] - ang[i - 1][0]), sense
    return None, sense


def fibonacci_cap(c, ang, n):
    """n deterministic points inside a cap of angular radius ang about c."""
    e, nn = east_north(c)
    pts = []
    ga = math.pi * (3 - math.sqrt(5))
    for i in range(n):
        d = ang * math.sqrt((i + 0.5) / n)
        az = i * ga
        t = e * math.cos(az) + nn * math.sin(az)
        pts.append(c * math.cos(d) + t * math.sin(d))
    return np.array(pts)


def gen(path):
    runs = []
    # 1 inertial circles (balanced, the app's setting)
    for lat in (30, -30, 45, 10, 60):
        for U in (0.001, 0.002, 0.005, 0.02):
            p = unit(lat, 0)
            e, n = east_north(p)
            period = math.pi / abs(math.sin(lat * DEG))
            runs.append(dict(name=f"circle|{lat}|{U}", p=list(p), w=list(e * U), omega=list(OM), gamma=0, balanced=True,
                             steps=int(round(2.2 * period / 0.01)), dt=0.01, recordEvery=10))
    # 2 balance OFF, no friction: the inertial-frame truth (centrifugal + Coriolis, nothing else)
    for lat, we, wn in ((30, 0.3, 0.1), (-50, -0.2, 0.25), (5, 0.05, -0.1), (75, 0.4, 0.0)):
        p = unit(lat, 20)
        e, n = east_north(p)
        runs.append(dict(name=f"inertial|{lat}", p=list(p), w=list(e * we + n * wn), omega=list(OM), gamma=0, balanced=False, steps=1200, dt=0.005, recordEvery=100))
    # 3 balance: parcels at rest, any axis and rate, 10,000 steps
    rng = np.random.default_rng(7)
    for k in range(6):
        ax = rng.normal(size=3); ax /= np.linalg.norm(ax)
        rate = [0.3, 1, 2, 4, 6, 0.01][k]
        pts = np.array([unit(rng.uniform(-90, 90), rng.uniform(-180, 180)) for _ in range(20)])
        runs.append(dict(name=f"balance|{k}", p=list(pts.ravel()), w=[0.0] * 60, omega=list(ax * rate), gamma=0.9 * (k % 2), balanced=True, steps=10000, dt=1 / 120, recordEvery=10000))
    # 4 spin-up: the sudden spin about +X of 2 rad/s, air at rest in the old frame
    om = np.array([2.0, 0, 0])
    for name, p in (("equator", np.array([0, 0, 1.0])), ("tilt45", unit(45, 0)), ("pole", np.array([1.0, 0, 0]))):
        w0 = -(np.cross(om, p))
        w0 -= (w0 @ p) * p
        runs.append(dict(name=f"spinup|{name}", p=list(p), w=list(w0), omega=list(om), gamma=0.9, balanced=True, steps=600, dt=1 / 120, recordEvery=60))
    # 4b one impulse step of the Euler term: alpha = d omega / dt over one step of 1e-3 s
    for name, p in (("equator", np.array([0, 0, 1.0])), ("tilt45", unit(45, 0))):
        runs.append(dict(name=f"euler|{name}", p=list(p), w=[0, 0, 0], omega=list(om), alpha=list(om / 1e-5), gamma=0, balanced=True, steps=1, dt=1e-5, recordEvery=1))
    # 5 storm seeds, the same parcels for every latitude (a fixed cap of 600 about the seed), Karan's depth 0.0278, gamma = 0.25
    r0 = 0.1
    G = r0 and (0.1 * 0.1 / r0 + 2 * math.sin(20 * DEG) * 0.1)
    D = G * r0 * math.exp(0.5)
    for lat in (20, -20, 45, 10, 5, 1, 0, -1, 60):
        c = unit(lat, 0)
        pts = fibonacci_cap(c, 4 * r0, 600)
        runs.append(dict(name=f"seed|{lat}", p=list(pts.ravel()), w=[0.0] * (3 * 600), omega=list(OM), gamma=0.25, balanced=True,
                         seeds=[dict(c=list(c), r0=r0, D=D, fRatio=math.sin(lat * DEG))], steps=int(round(2 * math.pi * 1.0 / 0.01)), dt=0.01, recordEvery=25))
    # 6 the disc surface (D83 to D87): f = 2 Omega_y everywhere; stationary -> no spin; the centres near the middle, mid-radius, near the rim, far side
    for tag, om_y in (("ccw", 1.0), ("cw", -1.0), ("stat", 0.0)):
        for cx, cz in ((0.1, 0.1), (0.9, 0.0), (0.0, 1.6), (-1.2, -1.2)):
            c = np.array([cx, 0.0, cz])
            pts = []
            ga = math.pi * (3 - math.sqrt(5))
            for i in range(600):
                d = 4 * r0 * math.sqrt((i + 0.5) / 600)
                pts.append(c + np.array([d * math.cos(i * ga), 0.0, d * math.sin(i * ga)]))
            pts = np.array(pts)
            runs.append(dict(name=f"disc|{tag}|{cx}|{cz}", surface="disc", p=list(pts.ravel()), w=[0.0] * 1800, omega=[0.0, om_y, 0.0], gamma=0.25, balanced=True,
                             seeds=[dict(c=list(c), r0=r0, D=D, fRatio=1.0)], steps=int(round(2 * math.pi / 0.01)), dt=0.01, recordEvery=25))
    # 7 snow globe on the disc (D85): sudden spin about the centre, air at rest in the old frame: w = -(Omega x x) for x from the centre; one Euler impulse too
    for rr in (0.3, 1.0, 1.7):
        x = np.array([rr * math.cos(0.7), 0.0, rr * math.sin(0.7)])
        w0 = -np.cross(np.array([0, 2.0, 0]), x)
        runs.append(dict(name=f"discspin|{rr}", surface="disc", p=list(x), w=list(w0), omega=[0.0, 2.0, 0.0], gamma=0.9, balanced=True, steps=600, dt=1 / 120, recordEvery=60))
        runs.append(dict(name=f"discEuler|{rr}", surface="disc", p=list(x), w=[0, 0, 0], omega=[0.0, 2.0, 0.0], alpha=[0.0, 2.0 / 1e-5, 0.0], gamma=0, balanced=True, steps=1, dt=1e-5, recordEvery=1))
    # 8 disc inertial circle: period pi/Omega at every radius (11.97 h on the real clock)
    for rr in (0.0, 0.5, 1.0, 1.6):
        runs.append(dict(name=f"disccircle|{rr}", surface="disc", p=[rr, 0.0, 0.3], w=[0.002, 0.0, 0.0], omega=[0.0, 1.0, 0.0], gamma=0, balanced=True, steps=int(round(1.5 * math.pi / 0.01)), dt=0.01, recordEvery=1))
    sc = dict(discCen=[[7.2921159e-5, 20015.1], [7.2921159e-5, 12742.0], [7.2921159e-5, 6371.0088]], runs=runs,
              lifeGrid=[[a, f] for a in (-0.1, 0, 0.1, 0.25, 0.5, 0.75, 2.5, 2.6, 3.0, 3.4, 3.5, 4) for f in (1.0, 0.5, 0.17365, 0.087, 0.0, -0.5)],
              coriolisCases=[dict(omega=list(OM * 1.7), p=list(unit(l, 33))) for l in (10, 30, 60, -30, 0, 90, -90)] + [dict(omega=[0.4, -0.3, 0.8], p=list(unit(17, 50)))],
              periodCases=[[7.2921159e-5, l] for l in (30, 45, 60, 90, -30, 10, 5, 1)])
    json.dump(sc, open(path, "w"))
    print("wrote", path, len(runs), "runs")


def check(scen_path, out_path):
    sc = json.load(open(scen_path))
    out = json.load(open(out_path))
    res = {r["name"]: r for r in out["runs"]}
    fails = 0

    def ok(cond, msg):
        nonlocal fails
        print(("ok   " if cond else "FAIL ") + msg)
        if not cond:
            fails += 1

    # f and period helpers
    for c, f in zip(sc["coriolisCases"], out["coriolis"]):
        om, p = np.array(c["omega"]), np.array(c["p"])
        want = 2 * (om @ p)
        assert abs(f - want) < 1e-12, (c, f, want)
    ok(True, "f = 2 Omega . p on 8 cases (incl. exact 0 at the equator, sign by hemisphere, a tilted axis) to 1e-12")
    OME = 7.2921159e-5
    bad = 0
    for (om, lat), T in zip(sc["periodCases"], out["periodS"]):
        want = math.pi / (om * abs(math.sin(lat * DEG)))
        bad += abs(T - want) / want > 1e-12
    ok(bad == 0, "inertialCirclePeriodS = pi/(Omega sin lat) on 8 latitudes (11.967 h at a pole)")
    # life
    worst = 0
    for (a, fr), v in zip(sc["lifeGrid"], out["life"]):
        worst = max(worst, abs(v - life_spec(a, fr)))
    ok(worst < 1e-12, f"seedLife = my transcription of the 6.12.5 shape on {len(sc['lifeGrid'])} points, max diff {worst:.1e}")

    # 1 circles
    print("\n-- test 2: inertial circle (balanced, no friction) vs independent RK4 --")
    worst_p = worst_w = 0
    for r in sc["runs"]:
        if not r["name"].startswith("circle|"):
            continue
        _, lat, U = r["name"].split("|")
        lat, U = float(lat), float(U)
        rk = rk4(np.array(r["p"]).reshape(-1, 3), np.array(r["w"]).reshape(-1, 3), np.array(r["omega"]), 0, 0.0025, int(r["steps"] * r["dt"] / 0.0025), 4)
        mine = res[r["name"]]["rec"]
        # rk records every 0.1 time units, build every 0.1 too (dt 0.01 x 10)
        n = len(mine)
        dp = max(np.abs(np.array(mine[i]["p"]) - rk[10 * i][1].ravel()).max() for i in range(n) if 10 * i < len(rk))
        dw = max(np.abs(np.array(mine[i]["w"]) - rk[10 * i][2].ravel()).max() for i in range(n) if 10 * i < len(rk))
        worst_p, worst_w = max(worst_p, dp), max(worst_w, dw)
        # period from my RK4 (fine) and from the build's own samples
        T, sense = heading_turn_period([(t, p, w) for t, p, w in rk], lat)
        T0 = math.pi / abs(math.sin(lat * DEG))
        want_sense = "clockwise" if lat > 0 else "counter-clockwise"
        # the build's samples
        brec = [(m["t"], np.array(m["p"]).reshape(-1, 3), np.array(m["w"]).reshape(-1, 3)) for m in mine]
        Tb, senseb = heading_turn_period(brec, lat)
        if T is None or Tb is None:
            print(f"   lat {lat:5.0f} U {U:<6} no full turn inside 2.2 periods (info, outside the spec: a 10 deg circle at 0.02 Omega R is a large part of the sphere)"); continue
        print(f"   lat {lat:5.0f} U {U:<6} T/T0 (RK4) {T / T0:.4f}  T/T0 (build samples, 0.1 grid) {Tb / T0:.4f}  sense {sense}/{senseb}  |dp|max {dp:.1e}  |dw|max {dw:.1e}")
        if U <= 0.002 and abs(lat) >= 30:
            ok(abs(T / T0 - 1) < 0.01 and abs(Tb / T0 - 1) < 0.012 and sense == want_sense == senseb, f"   lat {lat} U {U}: within 1 % of pi/(Omega sin lat), sense {want_sense}")
    ok(worst_p < 2e-4 and worst_w < 2e-4 * 1, f"circle trajectories: build vs RK4 over 20 runs: max |dp| {worst_p:.1e}, max |dw| {worst_w:.1e} (|w| is up to 0.02)")

    # 2 inertial truth
    print("\n-- the equations themselves: balance OFF, no friction, vs the INERTIAL-frame great circle --")
    for r in sc["runs"]:
        if not r["name"].startswith("inertial|"):
            continue
        p0, w0 = np.array(r["p"]), np.array(r["w"])
        worst = 0
        worst_w = 0
        for m in res[r["name"]]["rec"]:
            pt, wt = inertial_truth(p0, w0, np.array(r["omega"]), m["t"])
            worst = max(worst, np.abs(np.array(m["p"]) - pt).max())
            worst_w = max(worst_w, np.abs(np.array(m["w"]) - wt).max())
        errs = []
        for m in res[r["name"]]["rec"][:2]:
            pt, wt = inertial_truth(p0, w0, np.array(r["omega"]), m["t"]); errs.append((m["t"], float(np.abs(np.array(m["p"]) - pt).max())))
        print(f"      error growth at the first sample: t={errs[1][0]:.2f} |dp| {errs[1][1]:.1e}")
        ok(worst < 2e-4 and worst_w < 5e-4, f"{r['name']}: build vs inertial great circle over {len(res[r['name']]['rec'])} samples (t up to {r['steps'] * r['dt']}): |dp| {worst:.1e}, |dw| {worst_w:.1e}")

    # 3 balance
    print("\n-- test 3: balance --")
    for r in sc["runs"]:
        if not r["name"].startswith("balance|"):
            continue
        rec = res[r["name"]]["rec"]
        w = np.abs(np.array(rec[-1]["w"])).max()
        dp = np.abs(np.array(rec[-1]["p"]) - np.array(r["p"])).max()
        om = np.linalg.norm(r["omega"])
        ok(w < 1e-12 and dp < 1e-12, f"{r['name']}: Omega {om:.2f} gamma {r['gamma']}: 10,000 steps, max |w| {w:.1e}, max |dp| {dp:.1e}")

    # 4 spin-up
    print("\n-- test 6: spin-up --")
    for r in sc["runs"]:
        if r["name"].startswith("spinup|"):
            rk = rk4(np.array(r["p"]).reshape(-1, 3), np.array(r["w"]).reshape(-1, 3), np.array(r["omega"]), r["gamma"], 1 / 480, r["steps"] * 4, 240)
            mine = res[r["name"]]["rec"]
            dw = max(np.abs(np.array(mine[i]["w"]) - rk[i][2].ravel()).max() for i in range(min(len(rk), len(mine))))
            msg = ""
            if r["name"].endswith("equator"):  # f = 0 the whole way: pure exponential decay
                dec = max(abs(np.linalg.norm(m["w"]) - 2 * math.exp(-0.9 * m["t"])) / (2 * math.exp(-0.9 * m["t"])) for m in mine)
                ok(dec < 0.01, f"{r['name']}: |w| = 2 exp(-gamma t) within {dec * 100:.3f} % over {mine[-1]['t']:.0f} s")
                msg = ""
            ok(dw < 5e-4, f"{r['name']}: build vs RK4 {dw:.1e}")
        if r["name"].startswith("euler|"):
            p = np.array(r["p"]); om = np.array(r["omega"])
            want = -np.cross(om, p); want -= (want @ p) * p
            got = np.array(res[r["name"]]["rec"][-1]["w"])
            ok(np.abs(got - want).max() < 1e-4, f"{r['name']}: one Euler impulse gives w = -(Omega x p) tangent, diff {np.abs(got - want).max():.1e}  (w = {np.round(got, 4)})")

    # 5 seeds
    print("\n-- test 4: storm seeds (Omega = 1, gamma 0.25 Omega, r0 0.10, D = 0.0278), mean angular momentum inside 3 r0, + counter-clockwise --")
    L = {}
    for r in sc["runs"]:
        if not r["name"].startswith("seed|"):
            continue
        lat = float(r["name"].split("|")[1])
        pts = np.array(r["p"]).reshape(-1, 3)
        sd = r["seeds"][0]
        rk = rk4(pts, np.zeros_like(pts), np.array(r["omega"]), r["gamma"], 0.0025, r["steps"] * 4, 100, seeds=r["seeds"])
        mine = res[r["name"]]
        c = np.array(sd["c"])
        win = math.cos(3 * sd["r0"])
        rkL = []
        for t, p, w in rk:
            m = (p @ c) >= win
            rkL.append((t, float((c @ np.cross(p[m], w[m]).T).mean()) if m.any() else 0.0))
        bl = [(s["t"], s["meanL"]) for s in mine["spin"]]
        n = min(len(rkL), len(bl))
        worst = max(abs(rkL[i][1] - bl[i][1]) for i in range(n))
        scale = max(abs(x[1]) for x in rkL) or 1e-12
        L[lat] = (rkL, bl)
        i1 = min(n - 1, int(round(1.0 * 2 * math.pi / (0.01 * 25))))
        print(f"   lat {lat:5.0f}: L(day 1) RK4 {rkL[i1][1]:+.5f} build {bl[i1][1]:+.5f}   peak |L| {scale:.5f}   max |build - RK4| {worst:.1e} ({worst / scale * 100:.2f} % of peak)")
        ok(worst / scale < 0.02 or worst < 2e-6, f"   lat {lat}: build matches the independent RK4 trajectory of the mean angular momentum")
    i1 = int(round(2 * math.pi / (0.01 * 25)))
    ref = L[20][1][i1][1]
    ok(ref > 0 and L[-20][1][i1][1] < 0, f"sign: +{ref:.5f} at 20 N, {L[-20][1][i1][1]:+.5f} at 20 S (day 1)")
    ok(abs(abs(L[-20][1][i1][1]) / ref - 1) < 0.05, f"20 S equal in size to 20 N within 5 %: ratio {abs(L[-20][1][i1][1]) / ref:.4f}")
    for lat, lim in ((1, 0.15), (-1, 0.15), (0, 0.05)):
        v = L[lat][1][i1][1]
        ok(abs(v) / ref < lim, f"|L| at {lat} deg is {abs(v) / ref * 100:.2f} % of the 20 N value (limit {lim * 100:.0f} %)")
    for lat in (10, 5, 45, 60):
        print(f"   (info) L at {lat} N / L at 20 N = {L[lat][1][i1][1] / ref:+.3f}")
    # time series at the equator: the sign of L never goes meaningfully
    eq = max(abs(x[1]) for x in L[0][1])
    ok(eq / max(abs(x[1]) for x in L[20][1]) < 0.05, f"equator: peak |L| over the whole first day {eq / max(abs(x[1]) for x in L[20][1]) * 100:.2f} % of 20 N's")

    # 6 disc
    print("\n-- disc surface (6.12.7): same integrator on the plane, independent RK4 on the plane --")
    def rk4_disc(pts, om_y, gamma, seed, dt, steps, rec):
        c = np.array(seed["c"]); r0 = seed["r0"]; D = seed["D"]; day = 2 * math.pi / abs(om_y or 1.0)
        p, w = pts.copy(), np.zeros_like(pts)
        f = 2 * om_y

        def A(p, w, t):
            a = np.zeros_like(w)
            a[:, 0] = f * (-w[:, 2]) * -1 * 0  # placeholder replaced below
            # -f (y x w): y x w = (w_z, 0, -w_x) for y = (0,1,0) -> (y x w)_x = w_z, (y x w)_z = -w_x
            a[:, 0] = -f * w[:, 2]
            a[:, 2] = f * w[:, 0]
            a -= gamma * w
            dx, dz = c[0] - p[:, 0], c[2] - p[:, 2]
            d = np.hypot(dx, dz)
            life = life_spec(t / day, 1.0)
            mag = np.where(d > 1e-12, D * life * (d / r0 ** 2) * np.exp(-d * d / (2 * r0 * r0)) / np.where(d > 1e-12, d, 1), 0.0)
            a[:, 0] += dx * mag; a[:, 2] += dz * mag
            return a
        out = []
        for k in range(steps):
            t = k * dt
            k1p, k1w = w, A(p, w, t)
            k2p, k2w = w + .5 * dt * k1w, A(p + .5 * dt * k1p, w + .5 * dt * k1w, t + .5 * dt)
            k3p, k3w = w + .5 * dt * k2w, A(p + .5 * dt * k2p, w + .5 * dt * k2w, t + .5 * dt)
            k4p, k4w = w + dt * k3w, A(p + dt * k3p, w + dt * k3w, t + dt)
            p = p + dt / 6 * (k1p + 2 * k2p + 2 * k3p + k4p); w = w + dt / 6 * (k1w + 2 * k2w + 2 * k3w + k4w)
            if (k + 1) % rec == 0:
                m = np.hypot(p[:, 0] - c[0], p[:, 2] - c[2]) <= 3 * r0
                out.append(((k + 1) * dt, float(((p[m, 2] - c[2]) * w[m, 0] - (p[m, 0] - c[0]) * w[m, 2]).mean()) if m.any() else 0.0))
        return out
    byring = {}
    for r in sc["runs"]:
        if not r["name"].startswith("disc|"):
            continue
        _, tag, cx, cz = r["name"].split("|")
        pts = np.array(r["p"]).reshape(-1, 3)
        rkL = rk4_disc(pts, r["omega"][1], r["gamma"], r["seeds"][0], 0.0025, r["steps"] * 4, 100)
        bl = [s["meanL"] for s in res[r["name"]]["spin"]][1:]
        n = min(len(rkL), len(bl))
        worst = max(abs(rkL[i][1] - bl[i]) for i in range(n))
        i1 = n - 1
        byring[(tag, cx, cz)] = bl[i1]
        ok(worst < 2e-6, f"{r['name']}: day-1 L build {bl[i1]:+.5f}, RK4 {rkL[i1][1]:+.5f}, max |diff| {worst:.1e}")
    for tag in ("ccw", "cw"):
        vs = [v for (t, _, _), v in byring.items() if t == tag]
        sgn = 1 if tag == "ccw" else -1
        ok(all(v * sgn > 0 for v in vs) and (max(vs) - min(vs)) / abs(np.mean(vs)) < 0.01, f"disc {tag}: one sign at all four places ({sgn:+d}), spread {(max(vs) - min(vs)) / abs(np.mean(vs)) * 100:.3f} % of the mean")
    glob20 = L[20][1][int(round(2 * math.pi / (0.01 * 25)))][1]
    st = [abs(v) for (t, _, _), v in byring.items() if t == "stat"]
    ok(max(st) < 0.05 * abs(glob20), f"stationary disc: max |L| {max(st):.1e} is {max(st) / abs(glob20) * 100:.3f} % of the globe's 20 N value (limit 5 %)")
    for (om, km), d in zip(sc["discCen"], out["discCen"]):
        a = om * om * km * 1000
        ok(abs(d["accelMs2"] - a) < 1e-9 and abs(d["speedMs"] - om * km * 1000) < 1e-6 and abs(d["shareOfG"] - a / 9.80665) < 1e-12, f"disc centrifugal at {km} km: {d['accelMs2']:.4f} m/s^2, {d['speedMs']:.1f} m/s, {d['shareOfG'] * 100:.2f} % of g")

    print("\n-- snow globe on the disc: Euler term alpha x x, x from the centre --")
    for r in sc["runs"]:
        if r["name"].startswith("discEuler|"):
            x = np.array(r["p"]); want = -np.cross(np.array([0, 2.0, 0]), x)
            got = np.array(res[r["name"]]["rec"][-1]["w"])
            ok(np.abs(got - want).max() < 1e-4, f"{r['name']}: one impulse gives w = -(Omega x x) = {np.round(want, 4)}, build {np.round(got, 4)}; grows with the radius")
        if r["name"].startswith("discspin|"):
            x = np.array(r["p"]); w = np.array(r["w"]); f = 2 * 2.0; g = r["gamma"]; dt = 1 / 480; worst = 0
            p = x.copy(); wv = w.copy()
            def A(wv):
                return np.array([-f * wv[2], 0, f * wv[0]]) - g * wv
            recs = []
            for k in range(r["steps"] * 4):
                k1 = A(wv); k2 = A(wv + .5 * dt * k1); k3 = A(wv + .5 * dt * k2); k4 = A(wv + dt * k3)
                p = p + dt * (wv + .5 * dt * k1 / 1 * 0) ; wv = wv + dt / 6 * (k1 + 2 * k2 + 2 * k3 + k4)
            # speed decays as exp(-gamma t) whatever the Coriolis turn does
            mine = res[r["name"]]["rec"][-1]
            sp = np.linalg.norm(mine["w"]); want = np.linalg.norm(w) * math.exp(-g * mine["t"])
            ok(abs(sp - want) / want < 5e-3, f"{r['name']}: |w| after {mine['t']:.0f} s = {sp:.5f}, exp(-gamma t) gives {want:.5f}")

    print("\n-- disc inertial circle: period pi/Omega at every radius --")
    for r in sc["runs"]:
        if r["name"].startswith("disccircle|"):
            rec = res[r["name"]]["rec"]
            ang = [math.atan2(m["w"][2], m["w"][0]) for m in rec]
            un = [ang[0]]
            for v in ang[1:]:
                un.append(un[-1] + ((v - un[-1] + math.pi) % (2 * math.pi) - math.pi))
            T = None
            for i in range(1, len(un)):
                if abs(un[i] - un[0]) >= 2 * math.pi:
                    f = (2 * math.pi - abs(un[i - 1] - un[0])) / (abs(un[i] - un[0]) - abs(un[i - 1] - un[0])); T = rec[i - 1]["t"] + f * (rec[i]["t"] - rec[i - 1]["t"]); break
            sp = [math.hypot(m["w"][0], m["w"][2]) for m in rec]
            real_h = T / math.pi * 11.9672 if T else None
            ok(T is not None and abs(T / math.pi - 1) < 1e-4 and max(sp) - min(sp) < 1e-12, f"{r['name']}: full heading turn after {T:.5f} (pi = {math.pi:.5f}), = {real_h:.3f} h on the real clock, speed constant to {max(sp) - min(sp):.0e}; sense {'counter-clockwise' if un[-1] > un[0] else 'clockwise'} in (x, z)")

    print("\nFAILURES:", fails)
    return fails


if __name__ == "__main__":
    if sys.argv[1] == "gen":
        gen(sys.argv[2])
    elif sys.argv[1] == "check":
        sys.exit(1 if check(sys.argv[2], sys.argv[3]) else 0)
