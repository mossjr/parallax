"""Satellite texture renders for the Parallax mock-ups (mock-up art only; the app samples the texture in three.js).
Texture: NASA Visible Earth 'Blue Marble: Land Surface, Shallow Water and Shaded Topography' (public domain),
equirectangular, via Wikimedia Commons 'Land shallow topo 2048.jpg' (3840 px thumbnail)."""
import math, os
import numpy as np
from PIL import Image

D2R = math.pi / 180
_HERE = os.path.dirname(os.path.abspath(__file__))
TEX_PATH = os.environ.get('PX_BLUE_MARBLE', os.path.join(_HERE, '..', '..', '..', 'public', 'earth', 'blue-marble.jpg'))
SAT_DIR = os.environ.get('PX_SAT_OUT', os.path.join(_HERE, '..', 'assets', 'sat')) + '/'
_tex = None

def tex():
    global _tex
    if _tex is None:
        _tex = np.asarray(Image.open(TEX_PATH).convert('RGB'), dtype=np.float32) / 255.0
    return _tex

def sample(lon, lat):
    """Bilinear sample of the equirectangular texture. lon, lat in degrees (arrays)."""
    t = tex(); h, w, _ = t.shape
    x = ((lon + 180.0) / 360.0) * w - 0.5
    y = ((90.0 - lat) / 180.0) * h - 0.5
    x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int)
    fx = (x - x0)[..., None]; fy = (y - y0)[..., None]
    xa = x0 % w; xb = (x0 + 1) % w
    ya = np.clip(y0, 0, h - 1); yb = np.clip(y0 + 1, 0, h - 1)
    return (t[ya, xa] * (1 - fx) * (1 - fy) + t[ya, xb] * fx * (1 - fy) + t[yb, xa] * (1 - fx) * fy + t[yb, xb] * fx * fy)

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

NIGHT_TINT = np.array([0.020, 0.032, 0.062], dtype=np.float32)

def shade(rgb, day, k=0.13):
    """day: 0 (night) .. 1 (day). The night side keeps the continents readable at about k (13% globe, 20% disc), tinted blue-ink."""
    night = rgb * k + NIGHT_TINT
    out = night + (rgb - night) * day[..., None]
    # a faint warm twilight band where day crosses over to night
    tw = np.exp(-((day - 0.45) / 0.20) ** 2)[..., None] * np.array([0.10, 0.045, 0.01], dtype=np.float32)
    return np.clip(out + tw * (day[..., None] < 0.999), 0, 1)

def save_jpg(arr, name, q=82):
    os.makedirs(SAT_DIR, exist_ok=True)
    im = Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8))
    p = SAT_DIR + name + '.jpg'
    im.save(p, quality=q, optimize=True, progressive=True)
    return 'assets/sat/' + name + '.jpg'

def render_globe(view, name, sub=None, scale=1.4):
    """Orthographic globe. view: geo.Ortho. sub: (lon, lat) subsolar point or None (evenly lit from upper left)."""
    R = view.R; n = int(round(2 * R * scale))
    ys, xs = np.mgrid[0:n, 0:n].astype(np.float32)
    X = (xs + 0.5 - n / 2) / (n / 2); Y = -(ys + 0.5 - n / 2) / (n / 2)
    r2 = X * X + Y * Y
    Z = np.sqrt(np.clip(1 - r2, 0, 1))
    p = X[..., None] * view.u + Y[..., None] * view.v + Z[..., None] * view.w
    lat = np.degrees(np.arcsin(np.clip(p[..., 2], -1, 1))); lon = np.degrees(np.arctan2(p[..., 1], p[..., 0]))
    rgb = sample(lon, lat)
    if sub is not None:
        s = np.array([math.cos(sub[1] * D2R) * math.cos(sub[0] * D2R), math.cos(sub[1] * D2R) * math.sin(sub[0] * D2R), math.sin(sub[1] * D2R)])
        d = p @ s
        day = smooth(-0.10, 0.14, d)
    else:
        L = np.array([-0.45, 0.5, 0.74]); L = L / np.linalg.norm(L)
        d = X * L[0] + Y * L[1] + Z * L[2]
        day = 0.45 + 0.55 * smooth(-0.35, 0.65, d)
        day = np.clip(day, 0, 1)
    out = shade(rgb, day, 0.15)
    # limb: a little darker toward the edge, with a thin steel-blue fresnel at the very rim
    limb = (0.62 + 0.38 * Z ** 0.55)[..., None]
    out = out * limb
    fres = (np.clip(1 - Z, 0, 1) ** 4)[..., None] * np.array([0.25, 0.42, 0.70], dtype=np.float32) * (0.35 + 0.65 * day[..., None])
    out = np.clip(out + fres * 0.55, 0, 1)
    out[r2 > 1] = 0
    return save_jpg(out, name), n

def render_disc(D, name, spot=None, scale=1.4):
    """North-polar azimuthal-equidistant disc, viewed at squash. D: geo.Disc. spot=(sx, sy, Lpx): light circle in disc-plane pixels
    (the spotlight sun). Outside the circle the disc is dark but readable."""
    R, sq = D.R, D.squash
    w = int(round(2 * R * scale)); h = int(round(2 * R * sq * scale))
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    x = (xs + 0.5 - w / 2) / scale          # px from centre, disc plane
    y = (ys + 0.5 - h / 2) / scale / sq
    r = np.hypot(x, y)
    lat = 90.0 - 180.0 * r / R
    th = np.degrees(np.arctan2(x, y))
    lon = th - D.rot
    rgb = sample(((lon + 180) % 360) - 180, np.clip(lat, -90, 90))
    if spot is not None:
        sx, sy, Lpx = spot
        dd = np.hypot(x - (sx - D.cx), y - (sy - D.cy) / sq)
        day = 1 - smooth(Lpx * 0.985, Lpx * 1.015, dd)
        # the model's own edge is a sharp circle; keep a hairline of softness only
        day = np.clip(day * 0.995 + 0.0, 0, 1)
    else:
        day = np.ones_like(r) * 0.95
    out = shade(rgb, day, 0.22)
    out[r > R] = 0
    return save_jpg(out, name), (w, h)
