#!/usr/bin/env python3
"""Cross-check of the exact-rotation Coriolis integrator (air.ts) by a plain Euler-Cromer form, and the 12 h / sin(lat) figure from my own constants.
Euler-Cromer: w += (-f p x w) dt (kick), then p += w dt and renormalise (drift), w made tangent again. Nothing shared with air.ts's Strang/exact-rotation/great-circle advance.
usage: python3 ec_check.py scen.json out.json   (the files air_ref.py gen / dump_air.ts make)"""
import json, math, sys
import numpy as np
sc = json.load(open(sys.argv[1])); out = json.load(open(sys.argv[2]))
res = {r["name"]: r for r in out["runs"]}
fails = 0
def ok(c, m):
    global fails
    print(("ok   " if c else "FAIL ") + m); fails += (not c)
OM = np.array([0, 1.0, 0])
for r in sc["runs"]:
    if not r["name"].startswith("circle|"): continue
    _, lat, U = r["name"].split("|"); lat = float(lat); U = float(U)
    if abs(lat) not in (30, 60) or U not in (0.002, 0.02): continue
    p = np.array(r["p"]); w = np.array(r["w"]); dt = 2e-4
    mine = res[r["name"]]["rec"]
    k_per = int(round(0.1 / dt)); worst = 0; n = 0
    for k in range(int(round(r["steps"] * r["dt"] / dt))):
        f = 2 * (p @ OM)
        w = w + (-f * np.cross(p, w)) * dt          # Coriolis kick (explicit)
        p = p + w * dt; p /= np.linalg.norm(p)      # drift, back on the sphere
        w -= (w @ p) * p                             # keep tangent
        if (k + 1) % k_per == 0:
            i = (k + 1) // k_per
            if i < len(mine):
                worst = max(worst, np.abs(np.array(mine[i]["p"]) - p).max()); n += 1
    ok(worst < 5e-4 * max(1, U / 0.002), f"{r['name']}: build vs plain Euler-Cromer (dt 2e-4) over {n} samples, max |dp| {worst:.1e}")
# own constant: sidereal day 86,164.0905 s -> Omega; inertial period pi/(Omega sin lat)
Om = 2 * math.pi / 86164.0905
for lat, want in ((90, 11.967), (30, 23.934), (45, 16.923), (60, 13.818), (10, 68.9)):
    T = math.pi / (Om * math.sin(math.radians(lat))) / 3600
    ok(abs(T - want) / want < 5e-3, f"real Earth, Omega = 2 pi / 86,164.0905 s = {Om:.7e}: period at {lat} deg = {T:.3f} h (expected about {want})")
print("FAILURES:", fails)
