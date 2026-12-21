"""Demo 9: recompute the figures in Python from the cited constants alone and write tests/fixtures/flyoff-golden.json.

Independent of src/core/flyoff*.ts: tests/flyoff-golden.test.ts compares the TypeScript to this file. Run: python3 scripts/flyoff_golden.py
Constants and their sources are in docs/FLYOFF-DATA.md section 5 (WGS 84 GM and a, NASA's volumetric mean radius, the sidereal day, CODATA k and N_A, the 1976 Standard Atmosphere's Tables 2 to 4).
"""
import json
import math
import os

GM = 3.986004418e14      # WGS 84 (NGA.STND.0036): claim flyoff.gm
a = 6378137.0            # WGS 84 semi-major axis: claim globe.earth.a
Rm = 6371008.8           # volumetric mean radius used for the sphere's gravity at height (6,371.0088 km: claim globe.earth.mean)
T_sid = 86164.0905       # sidereal day, s: claim globe.sidereal
g0 = 9.80665             # standard gravity (Standard Atmosphere Table 2)
k = 1.380649e-23         # CODATA exact: claim flyoff.k
NA = 6.02214076e23       # CODATA exact: claim flyoff.na
Rstar = k * NA
w = 2 * math.pi / T_sid
gN = GM / a ** 2

d = {}
d['_about'] = ("Recomputed in Python (scripts/flyoff_golden.py) from the cited constants alone, not from the TypeScript. "
               "tests/flyoff-golden.test.ts compares src/core/flyoff*.ts to this, and to the figures ARCHITECTURE 6.13.2 prints.")
d['inputs'] = dict(GM=GM, a=a, Rm=Rm, T_sid=T_sid, g0=g0, k=k, NA=NA, M0=0.0289644)
d['omega'] = w
d['gN'] = gN
lat = [0, 30, 45, 60, 90]
c = lambda l: math.cos(math.radians(l))
s_ = lambda l: math.sin(math.radians(l))
d['speed'] = {str(l): w * a * c(l) for l in lat}
d['push'] = {str(l): w * w * a * c(l) for l in lat}
d['up'] = {str(l): w * w * a * c(l) ** 2 for l in lat}
d['along'] = {str(l): w * w * a * c(l) * s_(l) for l in lat}
d['share_equator'] = w * w * a / gN
d['one_in'] = gN / (w * w * a)
d['lean45'] = math.degrees(math.atan2(w * w * a * c(45) * s_(45), gN - w * w * a * 0.5))
Tc = 2 * math.pi * math.sqrt(a ** 3 / GM)
d['Tc_s'] = Tc
d['Tc_over_day'] = T_sid / Tc
d['lift_deg'] = {str(m): math.degrees(math.acos(1 / m)) for m in (1.5, 2, 5)}
d['g_frac'] = {str(h): (Rm / (Rm + h)) ** 2 for h in (8848.86, 10700, 100000, 402300, 408000)}
d['escape'] = math.sqrt(2 * GM / Rm)
M = {'air': 28.9644e-3, 'N2': 28.0134e-3, 'O2': 31.9988e-3, 'H2': 2.01594e-3, 'He': 4.0026e-3}
d['mean_speed_288'] = {n: math.sqrt(8 * Rstar * 288.15 / (math.pi * m)) for n, m in M.items()}
d['rms_speed_288_air'] = math.sqrt(3 * Rstar * 288.15 / M['air'])
H = Rstar * 288.15 / (M['air'] * gN)
d['H'] = H
d['H_ln2'] = H * math.log(2)
d['lambda'] = a / H
d['log10_escape_chance'] = -(a / H) / math.log(10)


def throw(u, latd=0):
    gl = gN - w * w * a * c(latd) ** 2
    return dict(t=2 * u / gl, west_m=(4 / 3) * w * c(latd) * u ** 3 / gl ** 2)


d['throw'] = {str(u): throw(u) for u in (3, 10, 30)}
d['orbit'] = math.sqrt(GM / a)
d['sun_accel'] = 29780.0 ** 2 / 149.598e9
rim = math.pi * Rm
d['disc_rim_m'] = rim
d['disc_push_rim'] = w * w * rim
d['disc_grip_rim'] = w * w * rim / g0
d['slide_day_h'] = 2 * math.pi / math.sqrt(0.6 * g0 / rim) / 3600
d['grip_45_globe'] = w * w * a * c(45) * s_(45) / gN
d['car'] = 100 / 3.6 / 9.3

# The Standard Atmosphere, 0 to 86 km: Tables 2 to 4, coded here independently (geopotential layers)
r0 = 6356766.0
Rs = 8314.32
M0 = 28.9644
Tb = [288.15, 216.65, 216.65, 228.65, 270.65, 270.65, 214.65]
Hb = [0, 11000, 20000, 32000, 47000, 51000, 71000, 84852]
Lb = [-6.5e-3, 0, 1e-3, 2.8e-3, 0, -2.8e-3, -2e-3]
Pb = [101325.0]
for i in range(7):
    L = Lb[i]
    dH = Hb[i + 1] - Hb[i]
    Pb.append(Pb[i] * math.exp(-g0 * M0 * dH / (Rs * Tb[i])) if L == 0 else Pb[i] * (Tb[i] / (Tb[i] + L * dH)) ** (g0 * M0 / (Rs * L)))
d['base_pressure'] = dict(zip([str(x) for x in Hb], Pb))


def P(zg):
    Hh = r0 * zg / (r0 + zg)
    i = max(j for j in range(7) if Hb[j] <= Hh)
    L = Lb[i]
    Tm = Tb[i] + L * (Hh - Hb[i])
    p = Pb[i] * math.exp(-g0 * M0 * (Hh - Hb[i]) / (Rs * Tb[i])) if L == 0 else Pb[i] * (Tb[i] / Tm) ** (g0 * M0 / (Rs * L))
    return p, Tm


# 86 km itself is the first row of the document's Table I, so the layers are compared up to 80 km (the 86 km agreement is its own test)
d['standard'] = {str(z): dict(zip(('P', 'T'), P(z))) for z in (0, 1000, 5000, 10000, 11000, 20000, 32000, 47000, 50000, 60000, 71000, 80000)}
d['standard_rho'] = {z: v['P'] * M0 / (Rs * v['T']) for z, v in d['standard'].items()}


def find(f):
    lo, hi = 0.0, 86000.0
    for _ in range(200):
        mid = (lo + hi) / 2
        if P(mid)[0] / 101325 > f:
            lo = mid
        else:
            hi = mid
    return lo


d['halving_geometric'] = [find(f) for f in (.5, .25, .125, .0625)]
d['halving_geopotential'] = [r0 * z / (r0 + z) for z in d['halving_geometric']]

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tests', 'fixtures', 'flyoff-golden.json')
with open(out, 'w') as f:
    json.dump(d, f, indent=1, sort_keys=True)
print('wrote', out)
print('Tc_s', d['Tc_s'], 'x', d['Tc_over_day'], 'west10 mm', d['throw']['10']['west_m'] * 1000, 'west30 mm', d['throw']['30']['west_m'] * 1000)
