#!/usr/bin/env python3
"""Compare dump_flyoff.ts output with flyoff_ref.py (independent). python3 check_flyoff.py out.json"""
import json, sys, math
import flyoff_ref as R

d = json.load(open(sys.argv[1]))
fails = 0


def ok(c, m):
    global fails
    print(("ok   " if c else "FAIL ") + m); fails += (not c)


rel = lambda a, b: abs(a - b) / abs(b) if b else abs(a)
# spin push, both routes (the build uses omega = 2 pi / sidereal day and the equatorial radius)
for l, v in d["push"].items():
    tot, up, side = R.spin_push(float(l), omega=2 * math.pi / R.SIDEREAL_DAY_S, r=R.A_EQ)
    ok(abs(v["outward"] - tot) < 1e-9 and abs(v["up"] - up) < 1e-9, f"push at {l:>2} deg: outward {v['outward']:.6f}, up {v['up']:.6f} (oracle {tot:.6f} / {up:.6f})")
    # the along-ground part: omega^2 R cos(lat) sin(lat) = tot*sin(lat)
    ok(abs(v["towardEquator"] - tot * math.sin(math.radians(float(l)))) < 1e-9, f"   sideways part = omega^2 R cos sin: {v['towardEquator']:.6f}")
ok(abs(d["equatorSpeed"] - 2 * math.pi / R.SIDEREAL_DAY_S * R.A_EQ) < 1e-6, f"equator speed {d['equatorSpeed']:.3f} m/s = {d['equatorSpeed'] * 3.6:.1f} km/h (oracle 465.10 m/s)")
gmr2 = R.GM / R.A_EQ ** 2
ok(rel(d["g"], gmr2) < 1e-12, f"surface gravity GM/R^2 {d['g']:.5f}")
ok(abs(d["share"] - R.spin_push(0, omega=2 * math.pi / R.SIDEREAL_DAY_S)[1] / gmr2) < 1e-9, f"share of weight {d['share'] * 100:.4f}% = 1 in {d['oneIn']:.1f} (oracle 1/288.4 against the measured g 9.78; the build uses GM/R^2 so 1/288.9)")
ok(abs(d["lighter100"] - 0.3461) < 0.001, f"100 kg reads {d['lighter100']:.3f} kg lighter")
Tc = 2 * math.pi * math.sqrt(R.A_EQ ** 3 / R.GM)
ok(abs(d["critical"]["dayS"] - Tc) < 1e-6, f"critical day {d['critical']['dayS'] / 60:.3f} min = {d['critical']['multiple']:.3f}x (oracle {Tc / 60:.3f} min, {R.SIDEREAL_DAY_S / Tc:.3f}x)")
ok(abs(d["critical"]["multiple"] - R.SIDEREAL_DAY_S / Tc) < 1e-6, "critical multiple")
# lift-off band: cos(lat) = critical / omega
for m, hw in (("x17", 17), ("x20", 20), ("x30", 30)):
    wc = 2 * math.pi / Tc; w = hw * 2 * math.pi / R.SIDEREAL_DAY_S
    want = math.degrees(math.acos(wc / w))
    ok(abs(d["halfWidth"][m] - want) < 1e-9, f"lift-off half width at {hw}x: {d['halfWidth'][m]:.4f} deg (oracle {want:.4f})")
ok(d["halfWidth"]["x16"] is None, "no lift-off below the critical rate (16x)")
for m, row in d["lifts"].items():
    mm = float(m); w = mm * 2 * math.pi / R.SIDEREAL_DAY_S; g = gmr2
    want = [R.spin_push(l, omega=w, r=R.A_EQ)[1] >= g * (1 - 1e-12) for l in (0, 15, 30, 45, 60, 90)]
    ok(row == want, f"lifts off at {mm}x by latitude [0,15,30,45,60,90]: {row}")
# g(h)
for h, (g, f) in d["gAt"].items():
    want = R.g_of_h(float(h), g0=R.G0_STD, r=R.R_MEAN)
    ok(abs(g - want) < 2e-4, f"g at {int(float(h)) / 1000:g} km: {g:.4f} (oracle {want:.4f}; {f * 100:.3f}% )")
# the standard atmosphere vs my own hydrostatic integration
worst_p = worst_r = 0
for km, s in d["atm"].items():
    km = float(km)
    if km > 86:
        continue
    zg = R.geopot(km)
    T, P, rho = R.std_atm(zg)
    worst_p = max(worst_p, rel(s["pressurePa"], P)); worst_r = max(worst_r, rel(s["densityKgM3"], rho))
ok(worst_p < 2e-4 and worst_r < 2e-4, f"US76 pressure and density to 86 km vs my hydrostatic integration: worst {worst_p:.2e} (P), {worst_r:.2e} (rho)")
ok(abs(d["atm"]["100"]["pressurePa"] - 3.201e-2) / 3.201e-2 < 2e-3 and abs(d["atm"]["100"]["densityKgM3"] - 5.604e-7) / 5.604e-7 < 2e-3, f"100 km: {d['atm']['100']['pressurePa']:.5f} Pa, {d['atm']['100']['densityKgM3']:.4e} kg/m3 (published 3.201E-02, 5.604E-07)")
print("halving heights (geometric m):", [round(x) for x in d["halving"]], "-> intervals km:", [round((b - a) / 1000, 2) for a, b in zip([0] + d["halving"][:-1], d["halving"])])
ok(abs(d["halving"][0] - 5482) < 20 and abs(d["halving"][1] - d["halving"][0] - 4812) < 40, "first halving about 5.48 km, then 4.8, 4.4, 4.4 km (the standard atmosphere cools to 216.65 K): my own finding")
ok(abs(d["vesc"] - R.v_escape(R.GM, R.A_EQ)) < 1e-6, f"escape speed {d['vesc']:.1f} m/s")
ok(abs(d["speeds"]["N2mean"] - R.v_mean(288.15, R.M_N2)) < 1e-6 and abs(d["speeds"]["N2rms"] - R.v_rms(288.15, R.M_N2)) < 1e-6, f"N2 mean {d['speeds']['N2mean']:.1f} and rms {d['speeds']['N2rms']:.1f} m/s at 288.15 K")
for g, row in d["leak"]:
    m = {"N2": R.M_N2, "O2": R.M_O2, "H2": R.M_H2, "He": R.M_HE}[g]
    lam = R.GM * m / (R.KB * 288.15 * R.A_EQ)
    ok(abs(row["jeansLambda"] - lam) / lam < 2e-3, f"Jeans parameter {g}: {row['jeansLambda']:.1f} (oracle {lam:.1f})")
# throws: oracle = exact inertial integration for v0, gravity GM/r^2 (point mass)
for v0, east, byL, T in d["throws"]:
    t, off_mm = R.throw_offset(float(v0), omega=2 * math.pi / R.SIDEREAL_DAY_S)
    ok(abs(east * 1000 - off_mm) / abs(off_mm) < 0.01 and abs(byL * 1000 - off_mm) / abs(off_mm) < 0.01, f"ball thrown up at {v0} m/s: formula {east * 1000:.4f} mm, angular momentum route {byL * 1000:.4f} mm, my RK4 inertial integration {off_mm:.4f} mm (flight {t:.3f} s)")
# plumb lean, slide day, disc push
ok(abs(max(p[1] for p in d["plumb"]) - 0.0993) < 0.005, f"plumb lean {[round(p[1], 4) for p in d['plumb']]} (max about 0.099 deg)")
w = 2 * math.pi / R.SIDEREAL_DAY_S
for name, r in (("equatorRing", 12742000), ("rim", 20015000)):
    want = 2 * math.pi / math.sqrt(0.6 * gmr2 / r)
    ok(abs(d["slide"][name] - want) < 1e-6, f"slide day at {name}: {d['slide'][name] / 3600:.3f} h = {R.SIDEREAL_DAY_S / d['slide'][name]:.2f}x the real rate (with GM/R^2 as g; mine used 9.78 -> 13.18x)")
ok(abs(d["discPush"][0] - w * w * 12742000) < 1e-9 and abs(d["discPush"][1] - w * w * 20015000) < 1e-9, f"disc push {d['discPush'][0]:.4f} / {d['discPush'][1]:.4f} m/s2 (0.068 / 0.106)")
ok(abs(d["arrows"]["pushPx"] - 180 * d["share"]) < 1e-9, f"arrows to one scale: 180 px gravity, push {d['arrows']['pushPx']:.3f} px (ratio {d['arrows']['ratio']:.6f})")
print("\nFAILURES:", fails)
sys.exit(1 if fails else 0)
