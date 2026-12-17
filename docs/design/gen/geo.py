"""Geometry helpers for the Parallax mock-up art: Natural Earth land (public domain) -> SVG paths
for an orthographic globe and a north-polar azimuthal-equidistant disc. Illustrative art only."""
import json, math
import numpy as np

D2R = math.pi / 180

def load_land(path):
    t = json.load(open(path))
    sc = t['transform']['scale']; tr = t['transform']['translate']
    arcs = []
    for a in t['arcs']:
        x = y = 0; pts = []
        for dx, dy in a:
            x += dx; y += dy
            pts.append((x * sc[0] + tr[0], y * sc[1] + tr[1]))
        arcs.append(pts)
    def ring(idx):
        out = []
        for i in idx:
            pts = arcs[i] if i >= 0 else arcs[~i][::-1]
            out.extend(pts if not out else pts[1:])
        return out
    polys = []
    def add(geom):
        if geom['type'] == 'Polygon':
            polys.append([ring(r) for r in geom['arcs']])
        elif geom['type'] == 'MultiPolygon':
            for p in geom['arcs']:
                polys.append([ring(r) for r in p])
        elif geom['type'] == 'GeometryCollection':
            for g in geom['geometries']: add(g)
    for obj in t['objects'].values(): add(obj)
    # drop thin antimeridian slivers (e.g. Fiji's split polygon) that would draw a ring around the whole map
    keep = []
    for p in polys:
        lons = [x for x, _ in p[0]]
        if len(p[0]) <= 20 and max(lons) - min(lons) > 340 and max(y for _, y in p[0]) - min(y for _, y in p[0]) < 3: continue
        keep.append(p)
    return keep

def densify(ring, step=1.5):
    """Interpolate each edge. An edge that jumps across the antimeridian (|dlon| > 180) is unwrapped first,
    otherwise it is interpolated the long way round the globe and draws a ring (the Arctic/Antarctic ring bug)."""
    def wrap(x):
        return (x + 180.0) % 360.0 - 180.0 if abs(x) > 180.0 else x
    out = []
    for (x0, y0), (x1, y1) in zip(ring, ring[1:]):
        if x1 - x0 > 180.0: x1 -= 360.0
        elif x1 - x0 < -180.0: x1 += 360.0
        n = max(1, int(max(abs(x1 - x0), abs(y1 - y0)) / step))
        for k in range(n):
            out.append((wrap(x0 + (x1 - x0) * k / n), y0 + (y1 - y0) * k / n))
    out.append(ring[-1])
    return out

def vec(lon, lat):
    lo, la = lon * D2R, lat * D2R
    return np.array([math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la)])

def fmt(p):
    return f'{p[0]:.1f},{p[1]:.1f}'

# ---------- orthographic globe ----------
class Ortho:
    """View from direction (lon0, lat0); 'north_up' rotation roll in degrees. R pixel radius."""
    def __init__(self, lon0, lat0, R, cx, cy, roll=0.0):
        self.R, self.cx, self.cy = R, cx, cy
        lo, la = lon0 * D2R, lat0 * D2R
        # camera basis: w = towards viewer, u = right, v = up
        w = np.array([math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la)])
        north = np.array([0, 0, 1.0])
        u = np.cross(north, w); u /= np.linalg.norm(u)
        v = np.cross(w, u)
        if roll:
            r = roll * D2R
            u, v = u * math.cos(r) + v * math.sin(r), -u * math.sin(r) + v * math.cos(r)
        self.u, self.v, self.w = u, v, w

    def proj(self, p):
        x = float(p @ self.u); y = float(p @ self.v); z = float(p @ self.w)
        return (self.cx + self.R * x, self.cy - self.R * y), z

    def ring_path(self, pts3):
        """Clip a ring of 3D unit vectors to the visible hemisphere (z>0) and return an svg path string, or ''."""
        n = len(pts3)
        zs = [float(p @ self.w) for p in pts3]
        if all(z <= 0 for z in zs): return ''
        if all(z > 0 for z in zs):
            return 'M' + 'L'.join(fmt(self.proj(p)[0]) for p in pts3) + 'Z'
        # walk the ring starting at a visible vertex
        start = next(i for i, z in enumerate(zs) if z > 0)
        order = [(start + i) % n for i in range(n)] + [start]
        poly = []
        prev = order[0]
        poly.append(('v', pts3[prev]))
        exit_pt = None
        for i in order[1:]:
            a, b = pts3[prev], pts3[i]
            za, zb = zs[prev], zs[i]
            if za > 0 and zb <= 0:      # leaving
                t = za / (za - zb)
                q = a + (b - a) * t; q /= np.linalg.norm(q)
                poly.append(('x', q))
            elif za <= 0 and zb > 0:    # entering
                t = za / (za - zb)
                q = a + (b - a) * t; q /= np.linalg.norm(q)
                poly.append(('e', q))
                poly.append(('v', b))
            elif zb > 0:
                poly.append(('v', b))
            prev = i
        # sequence starts on a visible vertex, so exits ('x') and entries ('e') strictly alternate x, e, x, e ...
        pts = []; last_x = None
        for kind, q in poly:
            s = self.proj(q)[0]
            if kind == 'x': last_x = s
            if kind == 'e' and last_x is not None: pts.extend(self._arc(last_x, s))
            pts.append(s)
        if len(pts) < 3: return ''
        return 'M' + 'L'.join(fmt(p) for p in pts) + 'Z'

    def _arc(self, a, b):
        a0 = math.atan2(a[1] - self.cy, a[0] - self.cx); b0 = math.atan2(b[1] - self.cy, b[0] - self.cx)
        d = b0 - a0
        while d > math.pi: d -= 2 * math.pi
        while d < -math.pi: d += 2 * math.pi
        n = max(2, int(abs(d) / 0.06))
        return [(self.cx + self.R * math.cos(a0 + d * k / n), self.cy + self.R * math.sin(a0 + d * k / n)) for k in range(1, n)]

    def line_paths(self, pts3):
        """Polyline of 3D vectors, split where hidden. Returns list of path strings."""
        segs = []; cur = []
        for p in pts3:
            s, z = self.proj(p)
            if z > 0: cur.append(s)
            else:
                if len(cur) > 1: segs.append(cur)
                cur = []
        if len(cur) > 1: segs.append(cur)
        return ['M' + 'L'.join(fmt(p) for p in s) for s in segs]

def land_paths_ortho(polys, view, step=1.5):
    ds = []
    for poly in polys:
        outer = [vec(lo, la) for lo, la in densify(poly[0], step)]
        d = view.ring_path(outer)
        for hole in poly[1:]:
            d += view.ring_path([vec(lo, la) for lo, la in densify(hole, step)])
        if d: ds.append(d)
    return ' '.join(ds)

def graticule_ortho(view, dlon=30, dlat=30):
    ds = []
    for lon in range(-180, 180, dlon):
        ds += view.line_paths([vec(lon, la) for la in np.linspace(-90, 90, 120)])
    for lat in range(-90 + dlat, 90, dlat):
        ds += view.line_paths([vec(lo, lat) for lo in np.linspace(-180, 180, 240)])
    return ' '.join(ds)

def cap_path(view, center_lonlat, radius_deg):
    """Spherical cap ring (e.g. night side) as an svg path in this view."""
    c = vec(*center_lonlat)
    # orthonormal basis around c
    a = np.cross(c, [0, 0, 1.0])
    if np.linalg.norm(a) < 1e-6: a = np.array([1.0, 0, 0])
    a /= np.linalg.norm(a); b = np.cross(c, a)
    r = radius_deg * D2R
    ring = [c * math.cos(r) + (a * math.cos(t) + b * math.sin(t)) * math.sin(r) for t in np.linspace(0, 2 * math.pi, 361)[:-1]]
    return view.ring_path(ring)

# ---------- north-polar azimuthal equidistant disc ----------
class Disc:
    """r = R * (90 - lat) / 180  (the pole at the centre, the south pole stretched to the rim).
    tilt squashes the y axis (view from above at an angle). rot rotates longitudes."""
    def __init__(self, R, cx, cy, rot=0.0, squash=1.0):
        self.R, self.cx, self.cy, self.rot, self.squash = R, cx, cy, rot, squash

    def proj(self, lon, lat):
        r = self.R * (90 - lat) / 180
        th = (lon + self.rot) * D2R
        # lon 0 points "down" the page like a standard north-polar azimuthal map
        x = r * math.sin(th); y = r * math.cos(th)
        return (self.cx + x, self.cy + y * self.squash)

    def ring_path(self, ring, step=1.5):
        pts = [self.proj(lo, la) for lo, la in densify(ring, step)]
        return 'M' + 'L'.join(fmt(p) for p in pts) + 'Z'

    def land(self, polys, step=1.5):
        ds = []
        for poly in polys:
            ds.append(''.join(self.ring_path(r, step) for r in poly))
        return ' '.join(ds)

    def graticule(self, dlon=30, dlat=15):
        ds = []
        for lon in range(-180, 180, dlon):
            ds.append('M' + 'L'.join(fmt(self.proj(lon, la)) for la in np.linspace(90, -90, 60)))
        for lat in range(90 - dlat, -90, -dlat):
            ds.append('M' + 'L'.join(fmt(self.proj(lo, lat)) for lo in np.linspace(-180, 180, 200)) + 'Z')
        return ' '.join(ds)
