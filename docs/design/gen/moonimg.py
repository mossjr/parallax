import os
_HERE = os.path.dirname(os.path.abspath(__file__))
"""Moon rendering for the Parallax mock-ups (mock-up art only; the app samples the texture in three.js).
Texture: NASA Scientific Visualization Studio, CGI Moon Kit, LROC colour map (lroc_color_2k.jpg, 2048x1024, centred on 0 deg longitude, public domain)."""
import math, os
import numpy as np
from PIL import Image

TEX_PATH = os.path.join(_HERE, 'moon2k.jpg')
OUT_DIR = os.path.join(_HERE, '..', 'assets/moon/')
_tex = None

def tex():
    global _tex
    if _tex is None:
        t = np.asarray(Image.open(TEX_PATH).convert('RGB'), dtype=np.float32) / 255.0
        _tex = t
    return _tex

def sample(lon, lat):
    t = tex(); h, w, _ = t.shape
    x = ((lon + math.pi) / (2 * math.pi)) * w - 0.5
    y = ((math.pi / 2 - lat) / math.pi) * h - 0.5
    x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int)
    fx = (x - x0)[..., None]; fy = (y - y0)[..., None]
    xa = x0 % w; xb = (x0 + 1) % w
    ya = np.clip(y0, 0, h - 1); yb = np.clip(y0 + 1, 0, h - 1)
    return t[ya, xa] * (1 - fx) * (1 - fy) + t[ya, xb] * fx * (1 - fy) + t[yb, xa] * (1 - fx) * fy + t[yb, xb] * fx * fy

def render(name, F, N, size=360, ss=2, shade=True, gain=1.5):
    """Orthographic render of the Moon. F = body face axis (lon 0, lat 0) and N = body north axis, both given in camera coordinates
    (x right, y up, z towards the viewer). Returns the asset path relative to docs/design."""
    n = size * ss
    ys, xs = np.mgrid[0:n, 0:n].astype(np.float32)
    x = (xs + 0.5 - n / 2) / (n / 2); y = -(ys + 0.5 - n / 2) / (n / 2)
    r2 = x * x + y * y
    z = np.sqrt(np.clip(1 - r2, 0, 1))
    F = np.asarray(F, dtype=np.float64); F = F / np.linalg.norm(F)
    N = np.asarray(N, dtype=np.float64); N = N - (N @ F) * F; N = N / np.linalg.norm(N)
    E = np.cross(N, F)
    p = np.stack([x, y, z], axis=-1)
    bx, by, bz = p @ F, p @ E, p @ N
    lon = np.arctan2(by, bx); lat = np.arcsin(np.clip(bz, -1, 1))
    rgb = np.clip((sample(lon, lat) ** 2.1) * gain, 0, 1)
    lum = rgb.mean(axis=-1, keepdims=True)
    rgb = np.clip(lum + (rgb - lum) * 0.38, 0, 1)      # the colour map is vivid; a photograph is nearly grey
    if shade:
        limb = (0.55 + 0.45 * z ** 0.5)[..., None]
        rgb = rgb * limb
    alpha = np.clip((1.0 - np.sqrt(r2)) * (n / 2) / 1.5 + 0.5, 0, 1)[..., None]
    rgba = np.concatenate([rgb, alpha], axis=-1)
    im = Image.fromarray((np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
    if ss > 1: im = im.resize((size, size), Image.LANCZOS)
    os.makedirs(OUT_DIR, exist_ok=True)
    im.save(OUT_DIR + name + '.webp', quality=86, method=6)
    return 'assets/moon/' + name + '.webp'

def render_globe(name, theta_deg, size=360, **kw):
    """Face-on Moon seen from the observer, north rotated theta degrees clockwise from the observer's up."""
    t = math.radians(theta_deg)
    return render(name, (0, 0, 1), (math.sin(t), math.cos(t), 0), size, **kw)
