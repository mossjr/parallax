"""Sunrise/sunset numbers for the mock frame (simple geometry, mock-up only; the app uses Karan's core)."""
import math
D2R = math.pi / 180
R_KM = 20015.0
H_SUN = 5000.0
SUN_DIAM_KM_FLAT = 52.0        # assumed (about 32 miles), adjustable
LIT_RADIUS_KM = 14153.0        # the team's calibration (ARCHITECTURE D3): 12 h equinox day at the equator

def globe_sun(lat, lon, sub_lat, sub_lon):
    ph, d = lat * D2R, sub_lat * D2R
    Hh = (lon - sub_lon) * D2R * -1   # hour angle, west positive: sun west of observer when observer is east of the sub-solar point
    Hh = (sub_lon - lon) * D2R * -1
    H = (lon - sub_lon) * D2R
    sa = math.sin(ph) * math.sin(d) + math.cos(ph) * math.cos(d) * math.cos(H)
    alt = math.asin(sa)
    x = math.sin(d) * math.cos(ph) - math.cos(d) * math.sin(ph) * math.cos(H)
    y = -math.cos(d) * math.sin(-H) * -1
    # observer east of the sun (H>0 = afternoon): sun is in the west
    y = -math.cos(d) * math.sin(H)
    az = math.atan2(-y, x) if False else math.atan2(y, x)
    return alt / D2R, (az / D2R) % 360

def flat_sun(lat, lon, sub_lat, sub_lon, h=H_SUN, R=R_KM, diam=SUN_DIAM_KM_FLAT):
    r_s = R * (90 - sub_lat) / 180; r_o = R * (90 - lat) / 180
    ts, to = sub_lon * D2R, lon * D2R
    sx, sy = r_s * math.sin(ts), r_s * math.cos(ts); ox, oy = r_o * math.sin(to), r_o * math.cos(to)
    dx, dy = sx - ox, sy - oy
    d = math.hypot(dx, dy)
    east = (math.cos(to), -math.sin(to)); north = (-math.sin(to), -math.cos(to))
    az = math.atan2(dx * east[0] + dy * east[1], dx * north[0] + dy * north[1])
    slant = math.hypot(d, h)
    return dict(alt=math.atan2(h, d) / D2R, az=(az / D2R) % 360, dist_ground=d, slant=slant, size_deg=2 * math.atan(diam / 2 / slant) / D2R,
                lit=d <= LIT_RADIUS_KM, sun_xy=(sx, sy), r_s=r_s)

def day_curve(lat=-25.29, lon=152.85, sub_lat=-23.2, tz=10.0, step=0.25, diam=SUN_DIAM_KM_FLAT, h=H_SUN):
    """Flat-model sun angular size across one local day (mock-up numbers; the app uses Karan's core).
    Returns list of (local_hour, size_deg, lit). sub_lon is 55.05 at 18.35 h local (6:21 pm), then 15 deg per hour."""
    out = []; n = int(24 / step) + 1
    for i in range(n):
        t = i * step
        utc = t - tz
        sub_lon = ((12 - utc) * 15 + 0.3 + 180) % 360 - 180
        f = flat_sun(lat, lon, sub_lat, sub_lon, h=h, diam=diam)
        out.append((t, f['size_deg'], f['lit']))
    return out

if __name__ == '__main__':
    lat, lon = -25.29, 152.85
    sub_lat = -23.2
    best = None
    for sl in [x * 0.05 for x in range(0, 4000)]:
        sub_lon = sl
        a, z = globe_sun(lat, lon, sub_lat, sub_lon)
        if abs(a - 3.2) < 0.03 and 230 < z < 300: best = (sub_lon, a, z); break
    print('globe', best)
    sub_lon = best[0]
    f = flat_sun(lat, lon, sub_lat, sub_lon)
    print('flat', {k: (round(v, 2) if isinstance(v, float) else v) for k, v in f.items()})
    for dh in (0, 2):
        pass
