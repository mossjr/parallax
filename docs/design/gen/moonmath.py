"""Moon geometry for the Parallax design mock-ups (mock-up numbers only; the app uses Karan's core).
Globe: the Moon's face is rotated relative to the observer's up by theta = q - P (clockwise), where q is the parallactic angle
and P the position angle of the Moon's axis (mock-up: P = 0).
Flat: a Moon of stated height and diameter above the disc, face pointing down at the disc, north axis pointing toward the disc centre (the north pole);
theta is the angle of the Moon's north in the observer's image plane, clockwise from the observer's up."""
import math
import numpy as np

D2R = math.pi / 180
R_KM = 20015.0
H_MOON = 5000.0
D_MOON = 52.0

CITIES = {
    'London': (51.5072, -0.1276), 'Sydney': (-33.8688, 151.2093), 'New York': (40.7128, -74.0060), 'Buenos Aires': (-34.6037, -58.3816),
    'Reykjavik': (64.1466, -21.9426), 'Cape Town': (-33.9249, 18.4241), 'Tokyo': (35.6762, 139.6503), 'Auckland': (-36.8485, 174.7633),
}

def vec(lat, lon):
    la, lo = lat * D2R, lon * D2R
    return np.array([math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la)])

def to_latlon(v):
    v = v / np.linalg.norm(v)
    return math.degrees(math.asin(max(-1, min(1, v[2])))), math.degrees(math.atan2(v[1], v[0]))

def great_circle(a, b, t):
    """a, b: (lat, lon). Point at fraction t along the great circle."""
    va, vb = vec(*a), vec(*b)
    om = math.acos(max(-1, min(1, float(va @ vb))))
    if om < 1e-9: return a
    p = (math.sin((1 - t) * om) * va + math.sin(t * om) * vb) / math.sin(om)
    return to_latlon(p)

def gc_km(a, b):
    va, vb = vec(*a), vec(*b)
    return 6371.0 * math.acos(max(-1, min(1, float(va @ vb))))

def globe_moon(lat, lon, sub, P=0.0):
    """Moon as seen by an observer at (lat, lon): altitude, azimuth, parallactic angle q, and the clockwise-from-up angle of the Moon's north.
    sub = (dec, lon) the sub-lunar point."""
    dec, lam = sub
    H = (lon - lam) * D2R            # hour angle, west positive
    ph, d = lat * D2R, dec * D2R
    sa = math.sin(ph) * math.sin(d) + math.cos(ph) * math.cos(d) * math.cos(H)
    alt = math.degrees(math.asin(sa))
    x = math.sin(d) * math.cos(ph) - math.cos(d) * math.sin(ph) * math.cos(H)
    y = -math.cos(d) * math.sin(H)
    az = math.degrees(math.atan2(y, x)) % 360
    q = math.degrees(math.atan2(math.sin(H), math.tan(ph) * math.cos(d) - math.sin(d) * math.cos(H)))
    theta = (q - P + 180) % 360 - 180
    return dict(alt=alt, az=az, q=q, theta=theta)

def disc_xy(lat, lon):
    """Right-handed disc coordinates seen from above the north pole: x = r sin(lon), y = -r cos(lon), so east runs counter-clockwise.
    (The drawn disc uses y down the page, which is the same thing mirrored back.)"""
    r = R_KM * (90 - lat) / 180
    return r * math.sin(lon * D2R), -r * math.cos(lon * D2R)

def flat_basis(lat, lon, sub, h=H_MOON, face='down'):
    """Observer camera basis (r, v, w) in disc world coords and the Moon's axes (F face, N north).
    face='down': the Moon's face points straight down at the disc (default assumption).
    face='observer': the face always turns toward the observer."""
    xo, yo = disc_xy(lat, lon); xm, ym = disc_xy(*sub)
    O = np.array([xo, yo, 0.0]); M = np.array([xm, ym, h])
    d = M - O; dist = float(np.linalg.norm(d))
    w = -d / dist
    z = np.array([0, 0, 1.0])
    v = z - (z @ w) * w; v /= np.linalg.norm(v)
    r = np.cross(v, w)
    F = np.array([0, 0, -1.0]) if face == 'down' else w.copy()
    n = np.array([-xm, -ym, 0.0]); nn = float(np.linalg.norm(n))
    N = n / nn if nn > 1e-6 else np.array([0, 1.0, 0])
    N = N - (N @ F) * F; N /= np.linalg.norm(N)
    return dict(O=O, M=M, dist=dist, r=r, v=v, w=w, F=F, N=N)

def flat_FN_cam(lat, lon, sub, h=H_MOON, face='down'):
    """The Moon's face axis and north axis in the observer's camera coordinates (x right, y up, z towards the observer)."""
    b = flat_basis(lat, lon, sub, h, face)
    c = lambda a: (float(a @ b['r']), float(a @ b['v']), float(a @ b['w']))
    return c(b['F']), c(b['N'])

def flat_moon(lat, lon, sub_dec_lon, h=H_MOON, diam=D_MOON, face='down'):
    """sub_dec_lon = (dec, lon) the point on the disc under the Moon (same lat/lon mapping as the sun)."""
    b = flat_basis(lat, lon, sub_dec_lon, h, face)
    d = -b['w'] * b['dist']
    ground = math.hypot(d[0], d[1])
    alt = math.degrees(math.atan2(h, ground))
    # azimuth from north (towards the pole): use the observer's local north/east
    to = lon * D2R
    east = np.array([math.cos(to), math.sin(to)]); north = np.array([-math.sin(to), math.cos(to)])
    az = math.degrees(math.atan2(d[:2] @ east, d[:2] @ north)) % 360
    Nr, Nv = float(b['N'] @ b['r']), float(b['N'] @ b['v'])
    theta = math.degrees(math.atan2(Nr, Nv))
    # how far the face centre is from the line of sight (the Moon's face points down; the observer looks from below at an angle)
    off = math.degrees(math.acos(max(-1, min(1, float(b['F'] @ b['w'])))))
    size = 2 * math.degrees(math.atan(diam / 2 / b['dist']))
    return dict(alt=alt, az=az, theta=theta, dist=b['dist'], size=size, face_off=off)

if __name__ == '__main__':
    A, B = CITIES['London'], CITIES['Sydney']
    print('distance km', round(gc_km(A, B)))
    for sub in [(12.0, 90.0)]:
        print('sub-lunar', sub)
        for t in (0, .1, .25, .4, .5, .6, .75, .9, 1):
            p = great_circle(A, B, t)
            g = globe_moon(p[0], p[1], sub); f = flat_moon(p[0], p[1], sub)
            print(f't={t:.2f} lat={p[0]:6.1f} lon={p[1]:7.1f} | globe alt={g["alt"]:5.1f} az={g["az"]:5.1f} q={g["q"]:7.1f} theta={g["theta"]:7.1f} | flat alt={f["alt"]:5.1f} az={f["az"]:5.1f} theta={f["theta"]:7.1f} faceoff={f["face_off"]:5.1f} size={f["size"]:.3f}')
