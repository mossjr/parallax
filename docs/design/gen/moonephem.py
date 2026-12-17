"""Low-precision Moon position (Schlyter-style series, a couple of arcminutes in the Moon's own motion) so the mock-ups can use a real moment.
Mock-up use only: the app's core uses a published ephemeris with tests."""
import math, datetime as dt

D2R = math.pi / 180

def moon_subpoint(when_utc):
    """Return (dec_deg, lon_east_deg) of the point on Earth directly under the Moon, for a datetime in UTC."""
    d = (when_utc - dt.datetime(1999, 12, 31, 0, 0, 0)).total_seconds() / 86400.0
    N = (125.1228 - 0.0529538083 * d) % 360
    i = 5.1454
    w = (318.0634 + 0.1643573223 * d) % 360
    a = 60.2666
    e = 0.054900
    M = (115.3654 + 13.0649929509 * d) % 360
    ws = (282.9404 + 4.70935e-5 * d) % 360
    Ms = (356.0470 + 0.9856002585 * d) % 360
    Ls = (ws + Ms) % 360
    Lm = (N + w + M) % 360
    D = (Lm - Ls) % 360
    F = (Lm - N) % 360
    E = M + e / D2R * math.sin(M * D2R) * (1 + e * math.cos(M * D2R))
    for _ in range(4):
        E = E - (E - e / D2R * math.sin(E * D2R) - M) / (1 - e * math.cos(E * D2R))
    xv = a * (math.cos(E * D2R) - e); yv = a * math.sqrt(1 - e * e) * math.sin(E * D2R)
    v = math.atan2(yv, xv) / D2R; r = math.hypot(xv, yv)
    xh = r * (math.cos(N * D2R) * math.cos((v + w) * D2R) - math.sin(N * D2R) * math.sin((v + w) * D2R) * math.cos(i * D2R))
    yh = r * (math.sin(N * D2R) * math.cos((v + w) * D2R) + math.cos(N * D2R) * math.sin((v + w) * D2R) * math.cos(i * D2R))
    zh = r * math.sin((v + w) * D2R) * math.sin(i * D2R)
    lon = math.atan2(yh, xh) / D2R; lat = math.atan2(zh, math.hypot(xh, yh)) / D2R
    s = lambda x: math.sin(x * D2R)
    lon += (-1.274 * s(M - 2 * D) + 0.658 * s(2 * D) - 0.186 * s(Ms) - 0.059 * s(2 * M - 2 * D) - 0.057 * s(M - 2 * D + Ms)
            + 0.053 * s(M + 2 * D) + 0.046 * s(2 * D - Ms) + 0.041 * s(M - Ms) - 0.035 * s(D) - 0.031 * s(M + Ms) - 0.015 * s(2 * F - 2 * D) + 0.011 * s(M - 4 * D))
    lat += (-0.173 * s(F - 2 * D) - 0.055 * s(M - F - 2 * D) - 0.046 * s(M + F - 2 * D) + 0.033 * s(F + 2 * D) + 0.017 * s(2 * M + F))
    ecl = (23.4393 - 3.563e-7 * d) * D2R
    xe = math.cos(lon * D2R) * math.cos(lat * D2R)
    ye = math.sin(lon * D2R) * math.cos(lat * D2R) * math.cos(ecl) - math.sin(lat * D2R) * math.sin(ecl)
    ze = math.sin(lon * D2R) * math.cos(lat * D2R) * math.sin(ecl) + math.sin(lat * D2R) * math.cos(ecl)
    ra = math.atan2(ye, xe) / D2R % 360
    dec = math.asin(max(-1, min(1, ze))) / D2R
    # Greenwich mean sidereal time (degrees)
    jd = 2451543.5 + d
    T = (jd - 2451545.0) / 36525.0
    gmst = (280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * T * T) % 360
    lon_sub = (ra - gmst + 180) % 360 - 180
    return dec, lon_sub

if __name__ == '__main__':
    # sanity check: the full Moon of 2010-10-22 (Revera photo) was around 22 Oct 2010 ~ 09:00 UTC? print a few values
    for t in (dt.datetime(2026, 12, 17, 0, 0), dt.datetime(2026, 12, 17, 12, 0)):
        print(t, moon_subpoint(t))
