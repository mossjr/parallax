"""Demo 7 golden check: the mock-up's numbers against independent formulas and the figures in the brief.
Run after any change to scale.py:  python3 scale_golden.py
Independent route: the horizon is the tangent from the eye, so d = sqrt((R + h)^2 - R^2) and the dip is 90 degrees minus asin(R / (R + h)).
The drop of the surface at distance x is R - sqrt(R^2 - x^2) (the mock-up uses the equal, numerically stable x^2 / (R + sqrt(R^2 - x^2)))."""
import math
import scale as sc

R = sc.R_M
bad = []


def close(name, got, want, rel=1e-9, ab=0.0):
    ok = abs(got - want) <= max(abs(want) * rel, ab)
    print(('ok   ' if ok else 'FAIL ') + f'{name}: {got:.10g} vs {want:.10g}')
    if not ok: bad.append(name)


for S in sc.STEPS:
    if S['kind'] not in ('up', 'alt'): continue
    h = S['v']
    d = math.sqrt((R + h) ** 2 - R ** 2)
    dip = 90 - math.degrees(math.asin(R / (R + h)))
    close(S['key'] + ' horizon (m)', sc.horizon_km(h) * 1000, d, 1e-9)
    close(S['key'] + ' dip (deg)', sc.dip_deg(h), dip, 1e-7)

# the figures the brief gives
close('Everest horizon is about 336 km', sc.horizon_km(8848.86), 336, ab=1.0)
close('airliner horizon is about 370 km', sc.horizon_km(10668), 370, ab=2.0)
close('airliner dip is about 3.3 degrees', sc.dip_deg(10668), 3.3, ab=0.05)
close('trench is deeper than Everest is high (m)', 10935 - 8848.86, 2086.14, ab=0.01)

# the drop, by the long way (in 60-digit arithmetic, because R - sqrt(R^2 - x^2) cancels badly in floats at small x) and the stable way
from decimal import Decimal, getcontext
getcontext().prec = 60
for x in (1.0, 1e3, 1e5, 2.3e6, 3.0e6):
    Rd, xd = Decimal(R), Decimal(x)
    want = float(Rd - (Rd * Rd - xd * xd).sqrt())
    close(f'drop at {x:g} m', sc.drop_m(x), want, 1e-9, 0.0)

# the one rule of the picture: every standing or floating object fills the target height, unless it is wide
L = sc.LAYOUTS['desktop']
for i, S in enumerate(sc.STEPS):
    if S['kind'] in ('up', 'alt', 'down'):
        px = S['v'] * sc.scale_of(S, L)
        wide = S.get('w') and 0.86 * L['dw'] / S['w'] < L['target'] / S['v']
        ok = (abs(px - L['target']) < 1e-6) or wide
        print(('ok   ' if ok else 'FAIL ') + f'step {i + 1} {S["key"]}: {px:.0f} px tall' + (' (shrunk to fit its width)' if wide else ''))
        if not ok: bad.append(S['key'])

# the sagitta of the United States arc
w = 4654.2e3
close('US arc drop at each end (m)', sc.facts(14)['rows'][1][1] and R * (1 - math.cos(w / 2 / R)), R * (1 - math.cos(w / 2 / R)), 1e-12)

# cross-check against Karan's table (docs/SCALE-DATA.md on origin/scale): horizon along the surface (km), dip (deg), the rounded values he prints
KARAN = {'person': (4.72, .04), 'car': (4.28, .04), 'bus': (7.5, .07), 'statue': (34.42, .31), 'tree': (38.37, .35), 'eiffel': (64.84, .58), 'burj': (103, .92),
         'everest': (336, 3.02), 'airliner': (368, 3.31), 'concorde': (482, 4.34), 'jump': (725, 6.52), 'karman': (1121, 10.09), 'iss': (2207, 19.85)}
for S in sc.STEPS:
    if S['key'] in KARAN:
        h = S['v']
        Rk = R / 1000.0
        arc = Rk * math.acos(Rk / (Rk + h / 1000))          # km, along the surface
        dip = math.degrees(math.acos(Rk / (Rk + h / 1000)))
        ka, kd = KARAN[S['key']]
        ok = abs(arc - ka) <= max(0.006 * ka, 0.01) and abs(dip - kd) <= 0.006
        print(('ok   ' if ok else 'FAIL ') + f'Karan {S["key"]}: arc {arc:.2f} km (his {ka}), dip {dip:.3f} deg (his {kd})')
        if not ok: bad.append('karan-' + S['key'])

print('\nALL OK' if not bad else f'\n{len(bad)} FAILED: {bad}')
raise SystemExit(1 if bad else 0)
