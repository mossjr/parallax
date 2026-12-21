import math, sys, json
sys.path.insert(0, ".")
import maps, sky
D = math.pi / 180
ms = 1797793525640
jd = ms / 86400000 + 2440587.5; T = (jd - 2451545.0) / 36525
gmst = (280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * T * T) % 360
def precess(ra, dec):
    z = 2306.2181 * T + 0.30188 * T * T; zz = 2306.2181 * T + 1.09468 * T * T; th = 2004.3109 * T - 0.42665 * T * T
    z, zz, th = [x / 3600 * D for x in (z, zz, th)]; a, d = ra * D, dec * D
    A = math.cos(d) * math.sin(a + z); B = math.cos(th) * math.cos(d) * math.cos(a + z) - math.sin(th) * math.sin(d); C = math.sin(th) * math.cos(d) * math.cos(a + z) + math.cos(th) * math.sin(d)
    return (math.degrees(math.atan2(A, B)) + math.degrees(zz)) % 360, math.degrees(math.asin(C))
def sun():
    L0 = (280.46646 + 36000.76983 * T) % 360; M = (357.52911 + 35999.05029 * T) * D
    C = (1.914602 - 0.004817 * T) * math.sin(M) + 0.019993 * math.sin(2 * M) + 0.000289 * math.sin(3 * M)
    lam = (L0 + C - 0.00569) * D; eps = (23.439291 - 0.0130042 * T) * D
    return math.degrees(math.atan2(math.cos(eps) * math.sin(lam), math.cos(lam))) % 360, math.degrees(math.asin(math.sin(eps) * math.sin(lam)))
obs = (-25.2876, 152.7694)
sra, sdec = sun(); sg = (sdec, ((sra - gmst + 180) % 360) - 180)
print("subsolar", [round(x, 3) for x in sg])
def star(name, ra, dec, model, ml):
    ra2, dec2 = precess(ra, dec); g = (dec2, ((ra2 - gmst + 180) % 360) - 180)
    v = sky.look(model, ml, obs, g, sky.star_height(model, ml, dec2, 5000)); return v
for model in ("monopole", "bipolar", "periodic", "plane"):
    ml = 0
    P = star("Polaris", 37.9546, 89.2641, model, ml); S = star("SigOct", 317.1951, -88.9564, model, ml)
    sv = sky.look(model, ml, obs, sg, 4828.032)
    ax = [] if model == "periodic" else ([("N", sky.look(model, ml, obs, (90, 0), 5000))] if model != "bipolar" else [("N", sky.look(model, ml, obs, (90, 0), 5000)), ("S", sky.look(model, ml, obs, (-90, 0), 5000))])
    dist = None
    print("%-9s Polaris alt %.1f az %.0f | SigmaOct alt %.1f az %.0f | pivots %s | sun alt %.1f az %.0f ground %.0f dist %.0f" % (model, P["alt"], P["az"], S["alt"], S["az"], [(n, round(v["alt"], 1), round(v["az"])) for n, v in ax], sv["alt"], sv["az"], sv["ground_km"], math.hypot(sv["ground_km"], 4828.032)))
