"""Sky maths + observer-view scenes for the Parallax mock-ups.
Mock-up level: a short list of real bright stars (RA in hours, Dec in degrees, magnitude) plus seeded random fill.
Globe and flat predictions both computed from simple geometry with the parameters printed in README."""
import math, random
import numpy as np
from art import svg, grain_rect, starfield, IVORY, STEEL, CLAY, SUN, GRAIN

D2R = math.pi / 180
R_KM = 20015.0           # disc radius = half the globe's circumference (azimuthal equidistant from the north pole)
H_DOME = 5000.0          # stated flat-model star/sun height, km (a parameter, adjustable in the app)

STARS = [  # name, RA h, Dec deg, mag
    ('Polaris', 2.530, 89.264, 2.0), ('Sigma Octantis', 21.147, -88.957, 5.4), ('Sirius', 6.752, -16.716, -1.46), ('Canopus', 6.399, -52.696, -0.74),
    ('Alpha Centauri', 14.660, -60.834, -0.27), ('Hadar', 14.064, -60.373, 0.6), ('Arcturus', 14.261, 19.182, -0.05), ('Vega', 18.616, 38.784, 0.03),
    ('Capella', 5.278, 45.998, 0.08), ('Rigel', 5.242, -8.202, 0.13), ('Procyon', 7.655, 5.225, 0.34), ('Achernar', 1.629, -57.237, 0.46),
    ('Betelgeuse', 5.919, 7.407, 0.5), ('Altair', 19.846, 8.868, 0.77), ('Aldebaran', 4.599, 16.509, 0.85), ('Acrux', 12.443, -63.099, 0.76),
    ('Mimosa', 12.795, -59.689, 1.25), ('Gacrux', 12.519, -57.113, 1.64), ('Delta Crucis', 12.252, -58.749, 2.8), ('Antares', 16.490, -26.432, 1.06),
    ('Spica', 13.420, -11.161, 0.97), ('Fomalhaut', 22.961, -29.622, 1.16), ('Deneb', 20.690, 45.280, 1.25), ('Regulus', 10.140, 11.967, 1.35),
    ('Shaula', 17.560, -37.104, 1.62), ('Miaplacidus', 9.220, -69.717, 1.68), ('Alnair', 22.137, -46.961, 1.74), ('Atria', 16.811, -69.028, 1.9),
    ('Peacock', 20.427, -56.735, 1.94), ('Avior', 8.375, -59.510, 1.86), ('Sargas', 17.622, -42.998, 1.86), ('Dubhe', 11.062, 61.751, 1.8),
    ('Alioth', 12.900, 55.960, 1.77), ('Mizar', 13.399, 54.925, 2.2), ('Alkaid', 13.792, 49.313, 1.86), ('Merak', 11.031, 56.382, 2.37),
    ('Phecda', 11.897, 53.695, 2.4), ('Megrez', 12.257, 57.03, 3.3), ('Kochab', 14.845, 74.156, 2.1), ('Beta Hydri', 0.426, -77.254, 2.8),
    ('Epsilon Crucis', 12.357, -60.401, 3.6), ('Beta Muscae', 12.771, -68.108, 3.0), ('Alpha Muscae', 12.620, -69.136, 2.7), ('Alpha Trianguli Australis', 16.811, -69.03, 1.9),
]

def fill_stars(n, seed=5):
    rnd = random.Random(seed); out = []
    while len(out) < n:
        z = rnd.uniform(-1, 1); ra = rnd.uniform(0, 24)
        dec = math.degrees(math.asin(z))
        mag = 2.5 + 3.6 * rnd.random() ** 0.55
        out.append(('', ra, dec, mag))
    return out

ALL = STARS + fill_stars(1400)

def altaz_globe(ra_h, dec, lat, lst_h):
    H = (lst_h - ra_h) * 15 * D2R; d = dec * D2R; ph = lat * D2R
    sa = math.sin(ph) * math.sin(d) + math.cos(ph) * math.cos(d) * math.cos(H)
    alt = math.asin(max(-1, min(1, sa)))
    x = math.sin(d) * math.cos(ph) - math.cos(d) * math.sin(ph) * math.cos(H)
    y = -math.cos(d) * math.sin(H)
    return alt, math.atan2(y, x)

def altaz_flat(ra_h, dec, lat, lon, lst_h, h=H_DOME, R=R_KM):
    """Observer on the disc (azimuthal equidistant, pole at centre), star on a dome at height h, rotating about the pole axis."""
    # star's sub-point longitude: east-positive, = (RA - LST)*15 + observer longitude
    s_lon = (ra_h - lst_h) * 15 + lon
    rho = R * (90 - dec) / 180
    h = h * math.sqrt(max(0.0, 1 - (rho / R) ** 2))   # half-ellipsoid dome: apex over the pole, 0 at the rim
    r_o = R * (90 - lat) / 180
    ts, to = s_lon * D2R, lon * D2R
    sx, sy = rho * math.sin(ts), rho * math.cos(ts)
    ox, oy = r_o * math.sin(to), r_o * math.cos(to)
    dx, dy, dz = sx - ox, sy - oy, h
    east = (math.cos(to), -math.sin(to)); north = (-math.sin(to), -math.cos(to))
    e = dx * east[0] + dy * east[1]; n = dx * north[0] + dy * north[1]
    return math.atan2(dz, math.hypot(dx, dy)), math.atan2(e, n)

class Lens:
    """Maps the angle from the view axis to a screen radius. hw = half the width of the view in px (542 in the mock-ups).
    fov = horizontal field of view, degrees, measured across the view (the window minus the panel).
    Rectilinear (r = f * tan theta) up to 110 degrees; equidistant fisheye (r = f * theta) from 125 degrees; blended between,
    so the picture never jumps when the slider crosses 110."""
    def __init__(self, fov, hw=542.0):
        self.fov = float(fov); h = math.radians(self.fov) / 2
        self.f1 = hw / math.tan(min(h, math.radians(80)))
        self.f2 = hw / h
        t = max(0.0, min(1.0, (self.fov - 110.0) / 15.0))
        self.w = t * t * (3 - 2 * t)

    def r(self, theta):
        r1 = self.f1 * math.tan(min(theta, 1.50))
        r2 = self.f2 * theta
        return (1 - self.w) * r1 + self.w * r2

    def ppd(self):
        """pixels per degree at the centre of the view"""
        return ((1 - self.w) * self.f1 + self.w * self.f2) * math.pi / 180


class Cam:
    def __init__(self, az0, pitch, f, cx, cy, lens=None):
        a, p = az0 * D2R, pitch * D2R
        self.f_ = np.array([math.cos(p) * math.sin(a), math.cos(p) * math.cos(a), math.sin(p)])
        self.r_ = np.array([math.cos(a), -math.sin(a), 0.0])
        self.u_ = np.cross(self.r_, self.f_)
        self.f, self.cx, self.cy = f, cx, cy
        self.az0 = az0
        self.lens = lens

    @classmethod
    def from_fov(cls, az0, pitch, fov, cx, cy, hw=542.0):
        ln = Lens(fov, hw)
        return cls(az0, pitch, ln.f1, cx, cy, ln)

    def proj(self, alt, az):
        d = np.array([math.cos(alt) * math.sin(az), math.cos(alt) * math.cos(az), math.sin(alt)])
        z = float(d @ self.f_)
        if self.lens is None:
            if z <= 0.02: return None
            return (self.cx + self.f * float(d @ self.r_) / z, self.cy - self.f * float(d @ self.u_) / z)
        if self.lens.w == 0.0 and z <= 0.02: return None
        theta = math.acos(max(-1.0, min(1.0, z)))
        ux, uy = float(d @ self.r_), float(d @ self.u_)
        n = math.hypot(ux, uy)
        if n < 1e-9: return (self.cx, self.cy)
        r = self.lens.r(theta)
        return (self.cx + r * ux / n, self.cy - r * uy / n)

def trails(model, cam, lat, lon, hours=3.0, steps=36, lst0=10.5, maxmag=5.2, W=1440, H=900):
    """polylines (screen) for stars; returns list of (mag, name, pts, first_point)."""
    out = []
    for name, ra, dec, mag in ALL:
        if mag > maxmag: continue
        segs = []; cur = []
        for k in range(steps + 1):
            lst = lst0 + hours * 1.00274 * k / steps
            alt, az = altaz_globe(ra, dec, lat, lst) if model == 'globe' else altaz_flat(ra, dec, lat, lon, lst)
            p = cam.proj(alt, az) if alt > 0.0 else None
            if p and -60 < p[0] < W + 60 and -60 < p[1] < H + 60: cur.append(p)
            else:
                if len(cur) > 1: segs.append(cur)
                cur = []
        if len(cur) > 1: segs.append(cur)
        if segs: out.append((mag, name, segs))
    return out

def horizon_path(cam, W, H, seed=3, amp=0.9, az_span=(-110, 110), az0=180):
    pts = []
    rnd = random.Random(seed); n = int(160 * (az_span[1] - az_span[0]) / 220) + 1
    # smooth noise
    ph = [rnd.random() * 6.28 for _ in range(4)]
    for i in range(n + 1):
        az = (az0 + az_span[0] + (az_span[1] - az_span[0]) * i / n) * D2R
        a = (amp * (0.5 * math.sin(az * 5 + ph[0]) + 0.3 * math.sin(az * 13 + ph[1]) + 0.2 * math.sin(az * 31 + ph[2])) + amp * 0.6) * D2R
        p = cam.proj(a, az)
        if p: pts.append(p)
    return pts

def observer_scene(model, lat, lon, az0, pitch, W=1440, H=900, f=640, cx=542, cy=430, hours=3.0, maxmag=5.0, labels=True, uid='o', lst0=10.5, sky_top='#04060B', sky_bot='#0B1626', width=1.0, fov=None):
    cam = Cam.from_fov(az0, pitch, fov, cx, cy, hw=cx) if fov else Cam(az0, pitch, f, cx, cy)
    tr = trails(model, cam, lat, lon, hours=hours, lst0=lst0, maxmag=maxmag)
    body = [f'<defs><linearGradient id="sk{uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{sky_top}"/><stop offset="1" stop-color="{sky_bot}"/></linearGradient>'
            f'<linearGradient id="gd{uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05070A"/><stop offset="1" stop-color="#020305"/></linearGradient></defs>',
            f'<rect width="{W}" height="{H}" fill="url(#sk{uid})"/>']
    star_paths = []
    for mag, name, segs in tr:
        sw = (0.6 + max(0, 4.6 - mag) * 0.38) * width
        op = min(0.95, 0.25 + max(0, 5.4 - mag) * 0.16)
        for s in segs:
            d = 'M' + 'L'.join(f'{x:.1f},{y:.1f}' for x, y in s)
            star_paths.append(f'<path d="{d}" fill="none" stroke="#F6F1E6" stroke-opacity="{op:.2f}" stroke-width="{sw:.2f}" stroke-linecap="round"/>')
    body.append(''.join(star_paths))
    wide = bool(cam.lens and cam.lens.w > 0)
    hz = horizon_path(cam, W, H, az0=cam.az0, az_span=(-180, 180) if wide else (-110, 110))
    if hz and wide:
        # in a fisheye the horizon is a closed loop around the view axis: the ground is everything outside it
        loop = 'M' + 'L'.join(f'{x:.1f},{y:.1f}' for x, y in hz) + 'Z'
        body.append(f'<path d="M-4000,-4000H5000V5000H-4000Z{loop}" fill="url(#gd{uid})" fill-rule="evenodd"/><path d="{loop}" fill="none" stroke="#1A2638" stroke-width="1"/>')
    elif hz:
        d = 'M' + 'L'.join(f'{x:.1f},{y:.1f}' for x, y in hz) + f'L{hz[-1][0]:.1f},{H}L{hz[0][0]:.1f},{H}Z'
        body.append(f'<path d="{d}" fill="url(#gd{uid})"/><path d="M' + 'L'.join(f'{x:.1f},{y:.1f}' for x, y in hz) + f'" fill="none" stroke="#1A2638" stroke-width="1"/>')
    anchors = {}
    for name in ('Polaris', 'Sigma Octantis', 'Acrux', 'Gacrux', 'Mimosa', 'Delta Crucis', 'Alpha Centauri', 'Hadar'):
        s = next((x for x in STARS if x[0] == name), None)
        lst = lst0 + hours * 1.00274 / 2
        alt, az = altaz_globe(s[1], s[2], lat, lst) if model == 'globe' else altaz_flat(s[1], s[2], lat, lon, lst)
        p = cam.proj(alt, az) if alt > 0 else None
        if p: anchors[name] = (p, alt / D2R, az / D2R % 360)
    # pole positions (celestial pole direction) for HUD ticks
    return cam, ''.join(body), anchors

def observer_svg(model, lat, lon, az0, pitch, uid, **kw):
    W, H = 1440, 900
    cam, body, anchors = observer_scene(model, lat, lon, az0, pitch, uid=uid, **kw)
    return svg(W, H, body + grain_rect(W, H, .04), '', 'scene', f'{model} model star trails'), cam, anchors
