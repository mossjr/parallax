#!/usr/bin/env python3
"""Compare the dump of src/core/relative.ts (dump_relative.ts) with relative_ref.py. Usage: python3 check_relative.py .cache/dump.json"""
import json, sys, math, subprocess, os
import relative_ref as O

D = json.load(open(sys.argv[1] if len(sys.argv) > 1 else ".cache/dump.json"))
fails = 0
def ok(c, msg):
    global fails
    print(("  ok   " if c else "  FAIL ") + msg)
    if not c: fails += 1
jdms = lambda ms: ms / 86400000.0 + 2440587.5

print("obliquity")
ob = D["obliquity"]
ok(abs(ob["j2000Mean"] - O.obliquity_a(O.J2000)) < 1e-6, "J2000 %.7f vs %.7f" % (ob["j2000Mean"], O.obliquity_a(O.J2000)))
jd = O.jd_of(2026, 12, 23)
ok(abs(ob["now"] - O.obliquity_a(jd)) < 1e-6, "2026-12-23 mean %.5f vs %.5f; true (nutation added) %.5f" % (ob["now"], O.obliquity_a(jd), ob["nowTrue"]))
ok(abs(ob["nowTrue"] - ob["now"]) < 0.006, "true minus mean %.5f deg (nutation in obliquity, 0.005 max)" % (ob["nowTrue"] - ob["now"]))

print("Sun every 10 days of 2026 vs route B (Standish) and route A (Meeus 25)")
w = [0, 0, 0, 0]
for s in D["sun"]:
    j = jdms(s["t"]); a, b = O.sun_a(j), O.sun_b(j)
    w[0] = max(w[0], abs(s["dec"] - b["dec"])); w[1] = max(w[1], abs(s["R"] - b["R"])); w[2] = max(w[2], abs(O.n180(s["lon"] - a["lam"]))); w[3] = max(w[3], abs(s["dec"] - a["dec"]))
ok(w[0] < 0.015, "declination vs B worst %.4f deg" % w[0]); ok(w[3] < 0.01, "declination vs A worst %.4f deg" % w[3])
ok(w[1] < 2e-4, "distance vs B worst %.6f AU" % w[1]); ok(w[2] < 0.01, "apparent longitude vs A worst %.5f deg" % w[2])

print("equinoxes and solstices")
for y in (2024, 2025, 2026, 2027, 2028):
    for k, s in enumerate(D["seasons"][str(y)]):
        a = O.season_a(y, k) - 69.2 / 86400.0; c = O.season_c(y, k); b = O.season_b(y, k); t = jdms(s["t"])
        ok(abs(t - a) * 1440 < 0.5 and abs(t - c) * 1440 < 12 and abs(t - b) * 1440 < 12, "%d %-18s %s UT  vs ch.27 %.2f min, ch.25 solved %.1f min, Standish solved %.1f min" % (y, s["name"], "%04d-%02d-%02d %02d:%02d" % O.cal_of(t)[:5], (t - a) * 1440, (t - c) * 1440, (t - b) * 1440))

print("apsides")
for y in ("2024", "2025", "2026", "2027"):
    a = D["apsides"][y]; pa, pb = O.perihelion_a(int(y)), O.perihelion_b(int(y)); tp = jdms(a["peri"])
    ok(abs(tp - pa) < 1.0 and O.jd_of(int(y), 1, 2) < tp < O.jd_of(int(y), 1, 6), "%s perihelion %s vs mean-anomaly %s, B %s; %.5f AU" % (y, "%04d-%02d-%02d %02d:%02d" % O.cal_of(tp)[:5], "%02d-%02d %02d:%02d" % O.cal_of(pa)[1:5], "%02d-%02d %02d:%02d" % O.cal_of(pb)[1:5], a["periAu"]))
    ok(0.9832 < a["periAu"] < 0.9834 and 1.0166 < a["aphAu"] < 1.0168 and O.jd_of(int(y), 7, 2) < jdms(a["aph"]) < O.jd_of(int(y), 7, 8), "%s aphelion %s %.5f AU" % (y, "%04d-%02d-%02d %02d:%02d" % O.cal_of(jdms(a["aph"]))[:5], a["aphAu"]))

print("Moon orbit vs equator, 40 Jan-1 dates 2000-2039")
wc = wv = wn = wt = 0
for r in D["moonEq"]:
    j = jdms(r["t"]); om = O.omega(j)
    ref = O.moon_equator_a(om, r["eps"], 5.145); refb = O.moon_equator_b(om, r["eps"], 5.145, 3600)
    wn = max(wn, abs(O.n180(r["node"] - om))); wc = max(wc, abs(r["closed"] - ref)); wv = max(wv, abs(r["vector"] - r["closed"])); wt = max(wt, abs(r["trueDeg"] - ref))
    assert abs(ref - refb) < 0.003
ok(wn < 0.02, "node vs Meeus 47 mean node: worst %.4f deg" % wn)
ok(wc < 0.002, "closed form vs mine (A and B agree): worst %.5f deg" % wc)
ok(wv < 1e-6, "vector vs closed form: worst %.2e deg" % wv)
ok(wt < 0.35, "instantaneous (true) angle vs the mean: worst %.3f deg (inclination wobble; the Moon is not on its mean plane)" % wt)
print("   (info) extremes in the table: closed form min %.3f max %.3f" % (min(r["closed"] for r in D["moonEq"]), max(r["closed"] for r in D["moonEq"])))

print("node cycle and now")
nc = D["nodeCycle"]; j = O.jd_of(2026, 12, 23)
ok(abs(O.n180(nc["nodeDeg"] - O.omega(j))) < 0.02, "node now %.3f vs %.3f" % (nc["nodeDeg"], O.omega(j)))
ok(abs(nc["degPerYear"] + 19.3414) < 0.001, "rate %.4f deg/year (retrograde)" % nc["degPerYear"])
rate = O.NODE_RATE / 36525.0
mn = j + O.n360(O.omega(j) - 180.0) / rate; mx = j + O.n360(O.omega(j) - 0.0) / rate      # the node falls: the next time it reaches the target is forward in time
ok(abs(jdms(nc["nextMinMs"]) - mn) < 1.0 and abs(jdms(nc["nextMaxMs"]) - mx) < 1.0, "next min %s (mine %s), next max %s (mine %s)" % ("%04d-%02d-%02d" % O.cal_of(jdms(nc["nextMinMs"]))[:3], "%04d-%02d-%02d" % O.cal_of(mn)[:3], "%04d-%02d-%02d" % O.cal_of(jdms(nc["nextMaxMs"]))[:3], "%04d-%02d-%02d" % O.cal_of(mx)[:3]))
mnow = O.moon_equator_a(O.omega(j), O.obliquity_a(j), 5.145)
ok(abs(D["moonNow"]["orbitToEquatorDeg"] - mnow) < 0.01, "angle now %.3f vs %.3f" % (D["moonNow"]["orbitToEquatorDeg"], mnow))

print("noon altitude at 10 places x 7 dates")
w = [0, 0, 0]; bearing_bad = []; n = 0; below = 0
for r in D["noon"]:
    j = O.solar_noon_jd(r["lat"], r["lon"], r["y"], r["m"], r["d"]); dec = O.sun_a(j)["dec"]
    alt, br = O.noon_alt(r["lat"], dec); n += 1
    w[0] = max(w[0], abs(r["dec"] - dec)); w[1] = max(w[1], abs(r["formula"] - alt)); w[2] = max(w[2], abs(r["alt"] - alt))
    want = "overhead" if br == "overhead" else ("north" if br == "N" else "south")
    if r["bearing"] != want and abs(dec - r["lat"]) > 0.01: bearing_bad.append((r["name"], r["m"], r["d"], r["bearing"], want, round(dec - r["lat"], 3)))
    if (alt < 0) != r["below"]: bearing_bad.append((r["name"], r["m"], r["d"], "below flag", r["below"], round(alt, 2)))
ok(w[0] < 0.005, "declination at solar noon vs mine: worst %.4f deg (%d cases)" % (w[0], n))
ok(w[1] < 0.01, "formula height 90 - |lat - dec| vs mine: worst %.4f deg" % w[1])
ok(w[2] < 0.6, "altDeg (sky code, may include refraction/parallax) vs the formula: worst %.3f deg" % w[2])
ok(not bearing_bad, "bearing words and below-horizon flags: %s" % (bearing_bad[:6] or "all match"))

print("frames: invariants equal across the five frames, and equal to the oracle's")
def inv(f): return O.invariants(f["sun"], f["earth"], f["moon"], f["axis"])
worst = [0, 0, 0, 0]
for row in D["frames"]:
    base = inv(row["stars"])
    for f in ("sun", "earth", "you", "moon"):
        o = inv(row[f])
        worst[0] = max(worst[0], abs(o["moon_over_sun_dist"] / base["moon_over_sun_dist"] - 1)); worst[1] = max(worst[1], abs(o["elongation_deg"] - base["elongation_deg"]))
        worst[2] = max(worst[2], abs(o["axis_to_sun_deg"] - base["axis_to_sun_deg"]), abs(o["axis_to_moon_deg"] - base["axis_to_moon_deg"]))
    ok_ = True
ok(worst[0] < 1e-9 and worst[1] < 1e-7 and worst[2] < 1e-7, "distance ratio %.1e, elongation %.1e deg, axis angles %.1e deg across 12 instants x 5 frames" % tuple(worst[:3]))
# the axis-to-Sun angle is 90 - dec; the earth-axis tilt to the ecliptic north is the true obliquity
w = [0, 0, 0]
for row in D["frames"]:
    j = jdms(row["t"]); st = row["stars"]; s = O.sun_a(j)
    w[0] = max(w[0], abs(inv(st)["axis_to_sun_deg"] - (90 - s["dec"])))
    w[1] = max(w[1], abs(O.ang(st["axis"], st["ecN"]) - (O.obliquity_a(j) + 0.0)))
    w[2] = max(w[2], abs(O.ang(st["mAxis"], st["ecN"]) - O.MOON_AXIS))
ok(w[0] < 0.01, "axis to the Sun = 90 - declination (oracle): worst %.4f deg" % w[0])
ok(w[1] < 0.006, "axis to the ecliptic north = obliquity (nutation 0.005): worst %.4f deg" % w[1])
ok(w[2] < 1e-6, "Moon axis to the ecliptic north 1.5424: worst %.2e deg" % w[2])
w = 0
for row in D["frames"]:
    st = row["stars"]; w = max(w, abs(O.ang(st["mAxis"], st["mNormal"]) - O.MOON_AXIS_TO_ORBIT))
ok(w < 0.005, "Moon axis to orbit normal 6.687 (Cassini): worst deviation %.4f deg" % w)
w = 0
for row in D["frames"]:
    j = jdms(row["t"]); s = O.sun_a(j); e = row["sun"]["earth"]; r_ = math.sqrt(sum(x * x for x in e)) / O.AU_KM
    w = max(w, abs(r_ - s["R"]))
ok(w < 2e-4, "Sun-Earth distance in the frames vs oracle: worst %.6f AU" % w)

print("frames vs JPL Horizons (geocentric Sun and Moon vectors, ecliptic J2000): elongation and distance ratio")
def horizons_tlist(body, jds):
    cache = os.path.join(O.CACHE, "tl2_%s_%d.json" % (body, hash(tuple(jds)) & 0xffffff)); os.makedirs(O.CACHE, exist_ok=True)
    if os.path.exists(cache): return json.load(open(cache))
    import urllib.parse
    q = dict(format="text", COMMAND="'%s'" % body, OBJ_DATA="'NO'", MAKE_EPHEM="'YES'", EPHEM_TYPE="'VECTORS'", CENTER="'500@399'", TLIST="'%s'" % " ".join("%.6f" % x for x in jds),
             REF_PLANE="'ECLIPTIC'", REF_SYSTEM="'ICRF'", VEC_TABLE="'1'", OUT_UNITS="'KM-S'", CSV_FORMAT="'YES'")
    txt = subprocess.run(["curl", "-s", "-m", "60", "https://ssd.jpl.nasa.gov/api/horizons.api?" + urllib.parse.urlencode(q)], capture_output=True, text=True).stdout
    rows = []
    for ln in txt.split("$$SOE")[1].split("$$EOE")[0].strip().splitlines():
        p = [x.strip() for x in ln.split(",")]; rows.append([float(p[0]), float(p[2]), float(p[3]), float(p[4])])
    json.dump(rows, open(cache, "w")); return rows
try:
    jds = [jdms(r["t"]) + 69.2 / 86400.0 for r in D["frames"]]     # TDB ~ UT + 69 s
    rs = {round(r[0], 4): r[1:] for r in horizons_tlist("10", jds)}; rm = {round(r[0], 4): r[1:] for r in horizons_tlist("301", jds)}
    we = wd = 0
    for row, jd_ in zip(D["frames"], jds):
        s, m = rs[round(jd_, 4)], rm[round(jd_, 4)]
        st = row["stars"]; b = inv(st)
        # Horizons: geocentric Sun and Moon; the build: Sun at origin, Earth and Moon positions (km)
        e = O.invariants([0, 0, 0], [-x for x in s], [mx - sx for mx, sx in zip(m, s)] and [-sx + mx for sx, mx in zip(s, m)], [0, 0, 1])
        we = max(we, abs(b["elongation_deg"] - e["elongation_deg"])); wd = max(wd, abs(b["moon_over_sun_dist"] / e["moon_over_sun_dist"] - 1))
    ok(we < 0.05 and wd < 3e-4, "elongation worst %.4f deg, Moon/Sun distance ratio worst %.2e (12 instants; apparent vs astrometric directions differ by 20 arcsec at most)" % (we, wd))
except Exception as ex:
    print("  (Horizons unavailable: %r)" % ex)

print("angles()")
for a in D["angles"]: print("   ", a["id"], round(a["degrees"], 4), a["at"])
mp = {a["id"]: a["degrees"] for a in D["angles"]}
ok(abs(mp["earth-axial-tilt"] - O.obliquity_a(j)) < 0.006 and abs(mp["ecliptic-equator"] - mp["earth-axial-tilt"]) < 1e-6, "axial tilt %.4f and ecliptic-equator %.4f (same angle)" % (mp["earth-axial-tilt"], mp["ecliptic-equator"]))
ok(abs(mp["moon-orbit-ecliptic"] - 5.145) < 1e-6 and abs(mp["moon-axis"] - 1.5424) < 1e-6, "Moon orbit to ecliptic %.4f, Moon axis %.4f" % (mp["moon-orbit-ecliptic"], mp["moon-axis"]))
ok(abs(mp["moon-orbit-equator"] - mnow) < 0.01, "Moon orbit to equator %.3f vs %.3f" % (mp["moon-orbit-equator"], mnow))
decnow = O.sun_a(O.jd_of(2026, 12, 23, 5))["dec"]
ok(abs(mp["sun-declination"] + abs(decnow)) < 0.2 or abs(mp["sun-declination"] - abs(decnow)) < 0.2, "sun-declination arc %.3f vs |dec| %.3f at the dump instant (the arc is at now)" % (mp["sun-declination"], abs(decnow)))
for x in D["anglesAt"]:
    j = jdms(x["t"]); m = {a["id"]: a["degrees"] for a in x["arcs"]}
    ok(abs(m["moon-orbit-equator"] - O.moon_equator_a(O.omega(j), O.obliquity_a(j), 5.145)) < 0.01 and abs(m["earth-axial-tilt"] - O.obliquity_a(j)) < 0.006, "%s: Moon-equator %.3f, tilt %.4f, sun-declination %.3f (oracle dec %.3f)" % ("%04d-%02d-%02d" % O.cal_of(j)[:3], m["moon-orbit-equator"], m["earth-axial-tilt"], m["sun-declination"], O.sun_a(j)["dec"]))

print("libration (Earth in the Moon's sky), Dec 2026")
lo = [r["lon"] for r in D["libration"]]; la = [r["lat"] for r in D["libration"]]
ok(max(abs(x) for x in lo) < 8.2 and max(abs(x) for x in la) < 7.0, "longitude %.2f to %.2f, latitude %.2f to %.2f (limits 7.9 and 6.7)" % (min(lo), max(lo), min(la), max(la)))

print("constants")
c = D["constants"]
ok(abs(c["sunEarthRadii"] - 109.08) < 0.01 and abs(c["au"] / 6378.137 - 23454.8) < 0.1 and abs(c["nodePeriod"] - 18.613) < 0.001, "Sun %.2f Earth radii, 1 AU = %.1f Earth radii, node period %.4f y" % (c["sunEarthRadii"], c["au"] / 6378.137, c["nodePeriod"]))
print("\ncheck: %d failure(s)" % fails)
sys.exit(1 if fails else 0)
