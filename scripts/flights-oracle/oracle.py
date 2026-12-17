"""Independent flight-path oracle for Parallax Demo 4 (stdlib only).
Great circle: haversine (sphere R=6371.0088 km, mean radius) and Vincenty inverse (WGS-84).
Flat model: azimuthal equidistant about the NORTH pole, disc radius = k * R * colatitude (rad),
matching circle at colatitude c0: k = sin(c0)/c0  (circumference 2*pi*R*sin(c0) equal on both).
Airports from OurAirports (public domain), columns ident, iata_code, latitude_deg, longitude_deg."""
import csv, math, sys
R = 6371.0088
d2r = math.radians
def load(codes):
    out = {}
    for r in csv.DictReader(open("airports.csv", encoding="utf-8")):
        if r["iata_code"] in codes and r["type"] in ("large_airport", "medium_airport"):
            out[r["iata_code"]] = (float(r["latitude_deg"]), float(r["longitude_deg"]), r["name"], r["ident"])
    return out
def haversine(a, b):
    p1, p2 = d2r(a[0]), d2r(b[0]); dl = d2r(b[1] - a[1])
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(min(1, math.sqrt(h)))
def vincenty(a, b):
    A_, F = 6378.137, 1 / 298.257223563; B_ = A_ * (1 - F)
    U1 = math.atan((1 - F) * math.tan(d2r(a[0]))); U2 = math.atan((1 - F) * math.tan(d2r(b[0])))
    L = d2r(b[1] - a[1]); lam = L
    for _ in range(200):
        sS = math.hypot(math.cos(U2) * math.sin(lam), math.cos(U1) * math.sin(U2) - math.sin(U1) * math.cos(U2) * math.cos(lam))
        if sS == 0: return 0.0
        cS = math.sin(U1) * math.sin(U2) + math.cos(U1) * math.cos(U2) * math.cos(lam); s = math.atan2(sS, cS)
        sa = math.cos(U1) * math.cos(U2) * math.sin(lam) / sS; c2a = 1 - sa * sa
        c2m = cS - 2 * math.sin(U1) * math.sin(U2) / c2a if c2a else 0
        C = F / 16 * c2a * (4 + F * (4 - 3 * c2a)); lp = lam
        lam = L + (1 - C) * F * sa * (s + C * sS * (c2m + C * cS * (-1 + 2 * c2m * c2m)))
        if abs(lam - lp) < 1e-12: break
    else: return None
    u2 = c2a * (A_ ** 2 - B_ ** 2) / B_ ** 2
    A = 1 + u2 / 16384 * (4096 + u2 * (-768 + u2 * (320 - 175 * u2))); Bc = u2 / 1024 * (256 + u2 * (-128 + u2 * (74 - 47 * u2)))
    ds = Bc * sS * (c2m + Bc / 4 * (cS * (-1 + 2 * c2m ** 2) - Bc / 6 * c2m * (-3 + 4 * sS ** 2) * (-3 + 4 * c2m ** 2)))
    return B_ * A * (s - ds)
def k_of(c0_deg):
    c0 = d2r(c0_deg); return 1.0 if c0 == 0 else math.sin(c0) / c0
def disc_xy(p, k):
    c = d2r(90 - p[0]); r = k * R * c; th = d2r(p[1]); return (r * math.sin(th), -r * math.cos(th))
def flat_dist(a, b, k):
    (x1, y1), (x2, y2) = disc_xy(a, k), disc_xy(b, k); return math.hypot(x2 - x1, y2 - y1)
if __name__ == "__main__":
    routes = [("SYD","SCL"),("SYD","JNB"),("PER","JNB"),("MEL","SCL"),("JNB","GRU"),("LHR","JFK"),("LAX","NRT"),("SYD","LAX"),("SIN","LHR")]
    codes = {c for r in routes for c in r}; A = load(codes)
    print("missing:", sorted(codes - set(A)))
    print("matching circle at:  equator (k=%.4f)   45N (k=%.4f)   pole (k=1)   30S (k=%.4f)" % (k_of(90), k_of(45), k_of(120)))
    print("%-8s %9s %9s | %9s %9s %9s %9s" % ("route", "haversine", "vincenty", "flat@eq", "flat@45N", "flat@pole", "flat@30S"))
    for a, b in routes:
        if a in A and b in A:
            pa, pb = A[a][:2], A[b][:2]
            print("%-8s %9.0f %9.0f | %9.0f %9.0f %9.0f %9.0f" % (a + "-" + b, haversine(pa, pb), vincenty(pa, pb), flat_dist(pa, pb, k_of(90)), flat_dist(pa, pb, k_of(45)), flat_dist(pa, pb, 1.0), flat_dist(pa, pb, k_of(120))))
