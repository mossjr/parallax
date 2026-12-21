#!/usr/bin/env python3
"""Check of Vikram's ARCHITECTURE 6.13.2 table (origin/flyoff dc2b1d6) and his oracle items against flyoff_ref.py's independent numbers.
python3 check613.py"""
import math
import flyoff_ref as f

FAILS = 0
DEG = f.DEG


def ok(c, msg):
    global FAILS
    print(("ok   " if c else "FAIL ") + msg)
    FAILS += (not c)


Om = 2 * math.pi / f.SIDEREAL_DAY_S
R = 6378137.0
GM = f.GM
ok(abs(Om - 7.2921159e-5) < 1e-12, f"omega = 2 pi / 86,164.0905 s = {Om:.7e} (his 7.2921159e-5; WGS84's 7.292115e-5 differs by 9e-12)")
for lat, want in ((0, 465.1), (30, 402.8), (45, 328.9), (60, 232.6), (90, 0)):
    ok(abs(Om * R * math.cos(lat * DEG) - want) < 0.06, f"ground speed at {lat}: {Om * R * math.cos(lat * DEG):.2f} m/s (his {want})")
for lat, up, side in ((0, .03392, 0), (30, .02544, .01469), (45, .01696, .01696), (60, .00848, .01469), (90, 0, 0)):
    tt, u, s = f.spin_push(lat, omega=Om, r=R)
    ok(abs(u - up) < 6e-6 and abs(s - side) < 6e-6, f"push at {lat}: up {u:.5f} sideways {s:.5f} (his {up} / {side}); total {tt:.5f}")
gn = GM / R ** 2
share = Om ** 2 * R / gn * 100
ok(abs(share - 0.3461) < 5e-4 and abs(100 / share - 288.9) < 0.1, f"share omega^2 R / (GM/R^2) = {share:.4f} % = 1 in {100 / share:.1f} (g_N = {gn:.4f}); 100 kg -> {share:.3f} kg lighter")
Tc = 2 * math.pi * math.sqrt(R ** 3 / GM)
ok(abs(Tc - 5069.3) < 0.1 and abs(f.SIDEREAL_DAY_S / Tc - 16.997) < 0.001 and abs((Tc / f.SIDEREAL_DAY_S) ** 2 * 100 - share) < 1e-9,
   f"T_c {Tc:.2f} s = {Tc / 60:.2f} min = {f.SIDEREAL_DAY_S / Tc:.4f}x; (T_c/T)^2 = {(Tc / f.SIDEREAL_DAY_S) ** 2 * 100:.4f} % equals the share exactly")
for k, want in ((1.5, 48.19), (2, 60.00), (5, 78.46)):
    v = math.degrees(math.acos(1 / k))
    ok(abs(v - want) < 0.05, f"lift-off latitude at {k} x critical: {v:.2f} deg (his {want}); 0 at exactly 1.0; below 1.0 none (acos undefined: the core must return 'none', not NaN)")
best = max(range(0, 91), key=lambda l: math.atan2(Om ** 2 * R * math.cos(l * DEG) * math.sin(l * DEG), gn - Om ** 2 * R * math.cos(l * DEG) ** 2))
lean = math.degrees(math.atan2(Om ** 2 * R * math.cos(45 * DEG) * math.sin(45 * DEG), gn - Om ** 2 * R * math.cos(45 * DEG) ** 2))
ok(abs(lean - 0.0993) < 5e-4 and best in (44, 45), f"plumb line leans {lean:.4f} deg at 45, largest at {best} deg (his 0.0993 at 45)")
ok(abs(math.sqrt(GM / R) - 7905) < 1 and abs(2 * math.pi * R / Tc - math.sqrt(GM / R)) < 1e-6, f"orbit speed {math.sqrt(GM / R):.1f} m/s = the equator's speed at T_c ({2 * math.pi * R / Tc:.1f})")
m = f.M0 / 6.02214076e23
ok(abs(f.v_mean(288.15, m) - 459) < 1 and abs(f.v_rms(288.15, m) - 498) < 1, f"air at 288.15 K (M 0.0289644): mean {f.v_mean(288.15, m):.1f}, rms {f.v_rms(288.15, m):.1f} (his 459 / 498)")
for nm, M in (("N2", 0.0280134), ("O2", 0.031998), ("H2", 0.00201588), ("He", 0.004002602)):
    print(f"   {nm}: mean {f.v_mean(288.15, M / 6.02214076e23):.0f} m/s (his: N2 467, O2 437, H2 1,740, He 1,235)")
H = f.R_STAR * 288.15 / (f.M0 * 9.80665)
Rm = 6371008.8
ok(abs(H / 1000 - 8.43) < 0.01 and abs(H * math.log(2) / 1000 - 5.85) < 0.01, f"H = R* T / (M g) = {H / 1000:.3f} km, an isothermal toy halves every {H * math.log(2) / 1000:.3f} km")
H2 = 8.314462618 * 288.15 / (f.M0 * 9.80665)
ok(abs(Rm / H - 756) < 1.5 and abs((Rm / H) / math.log(10) - 328) < 1, f"lambda = R/H = {Rm / H:.1f} (R* 8.31432) or {Rm / H2:.1f} (R* 8.314463): exp(-lambda) = 10^-{(Rm / H) / math.log(10):.0f} or 10^-{(Rm / H2) / math.log(10):.0f}; 'about 10^328' is not a 3-digit constant, say 'about 10^-330'")
print("-- ball thrown up (inertial-frame integration, my own RK4) --")
for u, want in ((10, 1.0198), (3, 0.0275), (30, 27.534)):
    closed = (4 / 3) * Om * u ** 3 / (gn - Om ** 2 * R) ** 2 * 1000
    t, off = f.throw_offset(u, omega=Om)
    ok(abs(abs(off) - want) < max(0.0006, 0.002 * want) and abs(abs(off) - closed) / closed < 3e-3,
       f"u {u} m/s: flight {t:.4f} s, integration {off:+.4f} mm (negative = west), closed form {closed:.4f}, his {want}")
for h, pp in {11: 22632.06, 20: 5474.889, 32: 868.0187, 47: 110.9063, 51: 66.9389, 71: 3.9564}.items():
    ok(abs(f.std_atm(h)[1] / pp - 1) < 3e-6, f"US76 base pressure at {h} km: {f.std_atm(h)[1]:.4f} (his {pp})")
ok(abs(f.std_atm(84.852)[1] - 0.3734) < 5e-4, f"84.852 km geopotential (86 km geometric): {f.std_atm(84.852)[1]:.4f} Pa (his 0.3734)")
hs = []
for n in range(1, 5):
    lo, hi = 0.0, 84.8
    for _ in range(70):
        mid = (lo + hi) / 2
        (lo, hi) = (mid, hi) if f.std_atm(mid)[1] > f.P0 / 2 ** n else (lo, mid)
    hs.append(lo * 1000)
ok(all(abs(a - b) < 1.5 for a, b in zip(hs, (5477, 10278, 14681, 19077))), f"halving heights {[round(x) for x in hs]} m geopotential (his 5,477 / 10,278 / 14,681 / 19,077)")
for nm, a, want in (("Earth round the Sun", 29780.0 ** 2 / 1.495978707e11, 0.00593), ("car 0-100 km/h in 9 s", 100 / 3.6 / 9, 3.09)):
    ok(abs(a - want) / want < 3e-3, f"{nm}: {a:.5f} m/s^2 (his {want})")
print("everyday accelerations: lift about 1, gravity 9.80: no check needed beyond the above")
print("\nFAILURES:", FAILS)
raise SystemExit(1 if FAILS else 0)
