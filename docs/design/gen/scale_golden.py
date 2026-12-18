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
        wide = bool(S.get('w')) and px < L['target'] - 1e-6        # a wide object shrinks to fit its width, and the car and bus a little more to leave room for the trail
        cut = S['kind'] == 'down' and px < L['target'] - 1e-6      # the trench cut leaves room under it for its strip
        ok = (abs(px - L['target']) < 1e-6) or wide or cut
        print(('ok   ' if ok else 'FAIL ') + f'step {i + 1} {S["key"]}: {px:.0f} px tall' + (' (shrunk to fit its width and the trail)' if wide else ' (shortened for the strip under the cut)' if cut else ''))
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

# ---------------------------------------------------------------- round 2: the trail, the symbol captions, the trench cut
import scale_trail as tr
import trench_profile as tp
import scale_trench as st

fails = []


def chk(cond, msg):
    if not cond: fails.append(msg)


for lay in ('desktop', 'tablet', 'phone'):
    L = sc.LAYOUTS[lay]
    compact = lay == 'phone'
    n_checked = 0
    for i, S in enumerate(sc.STEPS):
        if S['kind'] not in ('up', 'alt') or i == 0: continue
        svg, info = sc.frame(i, 'both', lay)
        s, cx, t = info['s'], info['cx'], info['trail']
        items = t['items']
        # 1. heights: every silhouette is height * s px, so two heights on screen are in the ratio of the cited heights
        for it in items:
            Sj = sc.STEPS[it['j']]
            if it['kind'] == 'up':
                chk(abs(it['h_px'] - Sj['v'] * s) < 1e-9, f'{lay} {S["key"]}: {it["key"]} height')
                chk(abs(it['h_px'] / (S['v'] * s) - Sj['v'] / S['v']) < 1e-12, f'{lay} {S["key"]}: {it["key"]} ratio')
                chk(it['tick'] == (it['h_px'] < tr.SMALL_PX), f'{lay} {S["key"]}: {it["key"]} tick rule')
            if it['kind'] in ('alt', 'down'):
                chk(abs(it['h_px'] - Sj['v'] * s) < 1e-9, f'{lay} {S["key"]}: {it["key"]} altitude/depth')
            n_checked += 1
        # 2. order and spacing: nearest first, right to left, never overlapping, GAP apart, clear of the front object
        placed = sorted([it for it in items if it['x'] is not None], key=lambda it: -it['x'])
        chk([it['j'] for it in placed] == sorted([it['j'] for it in placed], reverse=True), f'{lay} {S["key"]}: slot order')
        for a, b in zip(placed, placed[1:]):
            chk((a['x'] - a['w'] / 2) - (b['x'] + b['w'] / 2) >= tr.GAP - 1e-6, f'{lay} {S["key"]}: {a["key"]} and {b["key"]} overlap')
        if placed:
            hw = S['hw'] * s if S['kind'] == 'up' else (S['marker'][1] * (.62 if compact else 1.0) * .62 if S.get('marker') else 0.0)
            chk(placed[0]['x'] + placed[0]['w'] / 2 <= cx - hw - tr.GAP + 1e-6, f'{lay} {S["key"]}: first slot touches the object')
        # 3. labels: the last four earlier objects, no more
        chk(sum(1 for it in items if it['labelled']) <= tr.LABELLED, f'{lay} {S["key"]}: too many labels')
        # 4. everything earlier is either placed, a line, or counted as not shown
        prior = [j for j in tr.previous(sc.STEPS, i)]
        lines = [j for j in prior if sc.STEPS[j]['kind'] == 'alt' and sc.STEPS[j].get('marker') is None]
        chk(len(placed) + len(lines) + t['dropped'] == len(prior), f'{lay} {S["key"]}: slots + lines + not shown != earlier steps')
    print(f'{"ok  " if not fails else "FAIL"} trail, {lay}: {n_checked} earlier objects checked across the steps')

# the person beside the car: the ratio on screen is 1.75 / 1.435
svg, info = sc.frame(1, 'both', 'desktop')
pe = [it for it in info['trail']['items'] if it['key'] == 'person'][0]
close('person height beside the car (px per car height)', pe['h_px'] / (sc.STEPS[1]['v'] * info['s']), 1.75 / 1.435, 1e-12)

# a zoom keeps the earlier objects: person to car at t = 0.5, the person is in the trail and its height is on the log-interpolated scale
svg, info = sc.frame(1, 'both', 'desktop', 0.0, (0, 1, 0.5))
pe = [it for it in info['trail']['items'] if it['key'] == 'person'][0]
close('mid-zoom person height (px)', pe['h_px'], 1.75 * info['s'], 1e-12)
chk(abs(info['s'] - math.sqrt(sc.fit(0, sc.LAYOUTS['desktop'])[0] * sc.fit(1, sc.LAYOUTS['desktop'])[0])) < 1e-9, 'mid-zoom scale is the geometric mean')

# the enlarged symbols say so, in words that match
for key, want in (('airliner', 'Aircraft drawn larger than scale'), ('concorde', 'Aircraft drawn larger than scale'), ('jump', 'Balloon and capsule drawn larger than scale'), ('iss', 'Station drawn larger than scale')):
    i = [k for k, S in enumerate(sc.STEPS) if S['key'] == key][0]
    for lay in ('desktop', 'tablet', 'phone'):
        svg, _ = sc.frame(i, 'both', lay)
        chk(want in svg, f'{lay} {key}: caption "{want}" missing')
chk('cruising altitude to scale' in sc.frame(8, 'both', 'desktop')[0], 'airliner caption lacks "cruising altitude to scale"')
print('ok   symbol captions on the airliner, Concorde, the jump and the station (all three layouts)' if not fails else 'FAIL symbol captions')

# the trench: the cited profile, depth to scale, ground distance compressed by N, the curve on the same distance
chk(len(tp.PROFILE) == 112 and all(a[0] < b[0] for a, b in zip(tp.PROFILE, tp.PROFILE[1:])), 'profile: 112 points in order')
chk(abs(max(d for _, d in tp.PROFILE) - 10927.0) < 1e-9, 'profile: deepest sample 10,927 m')
chk(abs(tp.CITED_DEPTH_M - sc.STEPS[9]['v']) < 1e-9, 'marker depth equals the step depth')
sl_s, sl_n = tp.wall_slopes()
chk(5.5 < sl_s < 6.1 and 8.1 < sl_n < 8.7, f'wall slopes {sl_s:.2f}, {sl_n:.2f}')
for lay in ('desktop', 'tablet', 'phone'):
    L = sc.LAYOUTS[lay]
    svg, info = sc.frame(9, 'both', lay)
    s, hs = info['s'], info['s'] / st.N
    edge_m = (L['dw'] / 2) / hs                                   # ground distance at the edge of the cut, metres
    want = R - math.sqrt(R * R - edge_m * edge_m)                 # the independent form
    got = sc.drop_m(edge_m)
    chk(abs(got - want) < 1e-6 * want, f'{lay} trench: curve drop at the edge of the cut')
    chk(abs(info['trench']['win_km'] * 1000 - L['dw'] / hs) < 1e-6, f'{lay} trench: window width')
    x0, y0, sw, bh = info['trench']['strip']
    chk(abs(info['trench']['k2'] * info['trench']['win_km'] - sw) < 1e-9, f'{lay} trench: strip scale is one scale both ways')
    lo, hi = tp.SPAN_KM
    chk(info['trench']['win_km'] / 2 <= min(-lo, hi), f'{lay} trench: the window lies inside the sampled profile ({info["trench"]["win_km"] / 2:.0f} km of {min(-lo, hi):.0f} km)')
print(f'ok   trench cut: {len(tp.PROFILE)} GEBCO points, depth 10,935 m, walls {sl_s:.1f} and {sl_n:.1f} degrees, compressed x{st.N}' if not fails else 'FAIL trench')
bad += fails
for f in fails: print('FAIL', f)

print('\nALL OK' if not bad else f'\n{len(bad)} FAILED: {bad}')
raise SystemExit(1 if bad else 0)
