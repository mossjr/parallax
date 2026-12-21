#!/usr/bin/env python3
"""Compare dump_analemma.ts output with analemma_ref.py. python3 check_analemma.py out.json"""
import json, sys, math, datetime as dt
import analemma_ref as R

out = json.load(open(sys.argv[1]))
fails = 0


def ok(c, m):
    global fails
    print(("ok   " if c else "FAIL ") + m); fails += (not c)


wrap = lambda a: (a + 180) % 360 - 180
for c in out["cases"]:
    ref = R.analemma(c["lat"], c["lon"], c["off"], c["year"], c["step"], c["clock"])
    n = len(c["pts"])
    if n != len(ref):
        ok(False, f"{c['name']}: {n} points vs oracle {len(ref)}"); continue
    d_alt = max(abs(a["alt"] - b["alt"]) for a, b in zip(c["pts"], ref))
    # azimuth compared only where the Sun is not within 5 deg of the zenith (azimuth is ill-conditioned there)
    d_az = max([abs(wrap(a["az"] - b["az"])) for a, b in zip(c["pts"], ref) if abs(b["alt"]) < 85] or [0])
    d_dec = max(abs(a["dec"] - b["dec"]) for a, b in zip(c["pts"], ref))
    d_eot = max(abs(a["eot"] - b["eot"]) for a, b in zip(c["pts"], ref))
    ok(d_alt < 0.05 and d_az < 0.05 and d_dec < 0.01 and d_eot < 0.1, f"{c['name']}: {n} points; max diff alt {d_alt:.4f}, az {d_az:.4f}, dec {d_dec:.4f} deg, EoT {d_eot:.4f} min; span {c['summary']['spanDeg']:.2f} (alt {c['summary']['minAltDeg']:.2f} to {c['summary']['maxAltDeg']:.2f})")
    s_ref = max(p["alt"] for p in ref) - min(p["alt"] for p in ref)
    ok(abs(c["summary"]["spanDeg"] - s_ref) < 0.05, f"   height range {c['summary']['spanDeg']:.3f} vs oracle {s_ref:.3f}")
    ok(abs(c["summary"]["maxDeclDeg"] - 23.44) < 0.03 or c["step"] == 4, "   declination bounds")
em = max(out["cases"][2]["pts"], key=lambda p: p["eot"]); en = min(out["cases"][2]["pts"], key=lambda p: p["eot"])
d0 = dt.date(2026, 1, 1)
ok(abs(em["eot"] - 16.4) < 0.4 and abs(en["eot"] + 14.2) < 0.4, f"EoT extremes in the 4-day sample {em['eot']:+.2f} on {d0 + dt.timedelta(em['doy'])}, {en['eot']:+.2f} on {d0 + dt.timedelta(en['doy'])}")
print("key dates (14:30 UTC+10):", [(k["name"], str(d0 + dt.timedelta(k["doy"]))) for k in out["key"]])
exp = {"March equinox": (3, 19, 21), "June solstice": (6, 20, 22), "September equinox": (9, 22, 24), "December solstice": (12, 20, 23)}
for k in out["key"]:
    day = d0 + dt.timedelta(k["doy"]); lo = exp[k["name"]]
    ok(day.month == lo[0] and lo[1] <= day.day <= lo[2], f"   {k['name']} falls on {day}")
ok(len(out["key"]) == 4, "four key dates")
print("standard offsets:", out["std"])
ok(out["std"]["sydney"] == 10 and out["std"]["brisbane"] == 10 and out["std"]["london"] == 0 and out["std"]["nyc"] == -5 and out["std"]["kolkata"] == 5.5 and out["std"]["chatham"] == 12.75, "standard offsets (Sydney 10, Brisbane 10, London 0, New York -5, Kolkata 5.5, Chatham 12.75)")
print("Dublin (Irish Standard Time is the 'summer' offset; winter is the negative-DST one):", out["std"]["dublin"], "(true standard time is UTC+0; a build that takes min(Jan, Jul) gets 0 here, a build that takes the zone's 'standard' label would differ)")
print("sentences:", out["sentences"])
for x, s in out["sentences"]:
    r = math.floor(abs(x) + 0.5)   # JavaScript Math.round, not Python banker's rounding
    want = "Sun on the clock" if r == 0 else f"Sun {r} min {'ahead of' if x > 0 else 'behind'} the clock"
    ok(s == want, f"   eotSentence({x}) = {s!r}")
print("\nFAILURES:", fails)
sys.exit(1 if fails else 0)
