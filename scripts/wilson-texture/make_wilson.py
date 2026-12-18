"""Draws the "Wilson mode" Moon texture: an original equirectangular map of a generic cream volleyball with a smeared reddish-brown hand-painted face.

Everything here is our own drawing, made from code: the panel pattern, the scuffs, the paint. No brand mark, no lettering, nothing taken from a film.

Map conventions are the same as public/moon/moon-color.jpg: equirectangular, the middle of the image is longitude 0 (the sub-Earth point), east to the right, north up.
The face sits on the near side, centred on longitude 0, latitude 0, with the top of the head toward the north pole, so it turns exactly as the real near-side face does.

Run:  python3 scripts/wilson-texture/make_wilson.py   (needs numpy, scipy and Pillow). Writes public/moon/wilson-1024.jpg, 1024 x 512.
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

OUT = os.path.join(os.path.dirname(__file__), "..", "..", "public", "moon")
W, H = 4096, 2048  # drawn this big, then reduced, so the seams and the paint are smooth
rng = np.random.default_rng(20261218)  # fixed seed: the same picture every run


def noise(scale_px, seed_off=0, shape=(H, W), wrap=True):
    """Smooth random field in [-1, 1], features about scale_px wide."""
    r = np.random.default_rng(20261218 + seed_off)
    f = r.standard_normal(shape)
    f = gaussian_filter(f, scale_px, mode="wrap" if wrap else "reflect")
    return f / (np.abs(f).max() + 1e-9)


def fbm(base_px, octaves=4, seed_off=0):
    out = np.zeros((H, W))
    amp = 1.0
    for o in range(octaves):
        out += amp * noise(base_px / (2 ** o), seed_off + o)
        amp *= 0.55
    return out / np.abs(out).max()


# ---- the sphere
lon = (np.arange(W) + 0.5) / W * 2 * np.pi - np.pi  # -pi .. pi, the middle column is 0
lat = np.pi / 2 - (np.arange(H) + 0.5) / H * np.pi  # +pi/2 at the top
LON, LAT = np.meshgrid(lon, lat)
# x east, y north, z toward the viewer at longitude 0
X = np.cos(LAT) * np.sin(LON)
Y = np.sin(LAT)
Z = np.cos(LAT) * np.cos(LON)

# ---- the ball: six strips of three panels, one strip on each face of a cube, turned a quarter between neighbours
# A point is placed on its cube face, then on a 3-panel strip. Seams: the two lines that cut each strip into three, and the strip edges.
ax = np.stack([np.abs(X), np.abs(Y), np.abs(Z)])
face = np.argmax(ax, axis=0)  # 0: x face, 1: y face, 2: z face
m = np.max(ax, axis=0)
px, py, pz = X / m, Y / m, Z / m  # the point on the cube, each coordinate in [-1, 1]

# on each face the two in-face coordinates; the strip runs along `along`, the three panels are laid across `across`
# the pinwheel: x faces run along y, y faces along z, z faces along x
across = np.where(face == 0, pz, np.where(face == 1, px, py))
along = np.where(face == 0, py, np.where(face == 1, pz, px))
# a face is split into the sign of its own axis, so the two opposite faces turn the other way (a real ball has this handedness)
sgn = np.where(face == 0, np.sign(X), np.where(face == 1, np.sign(Y), np.sign(Z)))
across = across * sgn

# the strip is 3 panels wide across and 1 wide along its length. Each panel is 2/3 of the face width and the strip fills the face: seams at |across| = 1/3 and at the strip edge |along| = 1
# (the edge seam is where the strip meets the next one)
band = np.floor((across + 1.0) / (2.0 / 3.0)).clip(0, 2)  # 0, 1, 2
d_seam = np.minimum.reduce([np.abs(across - 1 / 3), np.abs(across + 1 / 3), 1.0 - np.abs(along)])
# distance on the sphere is roughly the cube distance times this (the cube-to-sphere stretch near the face middle is ~1, near the corners ~1.7)
stretch = 1.0 / np.maximum(1e-6, np.sqrt(1.0 + (px * 0 + py * py * 0)))  # kept simple: the seams are drawn in cube units below, with the width tuned by eye
SEAM_W = 0.0105  # half-width of a seam, in cube units (about 0.6 degree)

base = np.array([0.935, 0.905, 0.835])  # warm cream
panel_shade = rng.uniform(-0.018, 0.018, size=(3, 3, 2))  # a small tone difference per strip and band
shade = np.zeros((H, W))
fid = np.where(face == 0, 0, np.where(face == 1, 1, 2))
sid = (sgn > 0).astype(int)
for f in range(3):
    for s in range(2):
        for b in range(3):
            shade += ((fid == f) & (sid == s) & (band == b)) * (panel_shade[f, b, s] + 0.01 * (b - 1))

img = np.ones((H, W, 3)) * base
img += shade[..., None] * np.array([1.0, 1.0, 0.9])

# leather grain, fine and soft
grain = noise(1.1, 11) * 0.5 + noise(2.6, 12) * 0.5
img += (grain * 0.016)[..., None]

# soft shading of each panel: they are a little puffed, lighter in the middle, a touch darker at the seams
puff = np.clip(d_seam / 0.12, 0, 1)
img *= (0.955 + 0.045 * puff)[..., None]

# the seams: a darker tan groove with a lighter edge, and short stitches along it
seam_core = np.exp(-((d_seam / SEAM_W) ** 2) * 1.2)
seam_col = np.array([0.50, 0.42, 0.31])
img = img * (1 - 0.78 * seam_core[..., None]) + seam_col * (0.78 * seam_core[..., None])
# stitches: little darker dashes along each seam, spaced by the along-seam coordinate
t = np.where(d_seam == np.abs(across - 1 / 3), along, np.where(d_seam == np.abs(across + 1 / 3), along, across))
stitch = (np.sin(t * 95.0) > 0.55) & (d_seam < SEAM_W * 3.2) & (d_seam > SEAM_W * 1.5)
img[stitch] *= 0.86

# ---- the scuffs: dirt, scrapes and a few darker marks, none of them a pattern
dirt = fbm(120, 4, 20)
dirt2 = fbm(40, 3, 30)
scuff = np.clip(0.5 * (dirt - 0.15) + 0.35 * (dirt2 - 0.25), 0, 1)
img = img * (1 - 0.42 * scuff[..., None]) + np.array([0.52, 0.45, 0.34]) * (0.42 * scuff[..., None])
# dark rub marks: thin streaks, found where a high-frequency field crosses a threshold inside a low-frequency patch
streak = fbm(5, 3, 40) * (fbm(160, 2, 41) > 0.12)
mark = np.clip((streak - 0.38) * 4.0, 0, 1)
img = img * (1 - 0.35 * mark[..., None]) + np.array([0.35, 0.30, 0.24]) * (0.35 * mark[..., None])
# a few pale scratches
sc = np.clip((fbm(2.2, 2, 50) - 0.45) * 5, 0, 1) * (fbm(90, 2, 51) > 0.05)
img = img + 0.05 * sc[..., None]
# a slightly yellowed band on one side, as an old ball goes
yel = np.clip(0.5 + 0.5 * fbm(900, 2, 60), 0, 1)
img = img * (1 - 0.06 * yel[..., None]) + np.array([0.93, 0.84, 0.62]) * (0.06 * yel[..., None])

# ---- the face. A hand-painted handprint on the near side, drawn on the view from Earth (orthographic, x east to the right, y north up)
FS = 1.45  # the face is drawn in "face units" (the ball's radius divided by FS), so it fills about 28% of the map's width and still reads on a 160 px ball
ys, xs = Y / FS, X / FS
near = Z > 0.0


def ellipse(cx, cy, rx, ry, rot=0.0):
    c, s = np.cos(rot), np.sin(rot)
    dx, dy = xs - cx, ys - cy
    u = dx * c + dy * s
    v = -dx * s + dy * c
    return np.sqrt((u / rx) ** 2 + (v / ry) ** 2)


# the edge of every shape wobbles, like paint pressed by a hand
wob = fbm(26, 3, 70) * 0.06 + fbm(70, 2, 71) * 0.05


def blob(e, soft=0.05):
    return np.clip((1.0 - e + wob) / soft, 0, 1)


# the palm: a wide, slightly lopsided oval, tilted a few degrees; the heel is the wider, lower part
palm = blob(ellipse(0.01, -0.03, 0.50, 0.40, 0.05), 0.09)
heel = blob(ellipse(-0.01, -0.22, 0.38, 0.17, 0.02), 0.10)
hand = np.maximum(palm, heel)
# four fingers and a thumb, pressed above and to the side: short rounded smears
fingers = np.zeros((H, W))
fdefs = [(-0.34, 0.37, 0.095, 0.15, -0.22), (-0.115, 0.44, 0.100, 0.17, -0.07), (0.12, 0.45, 0.100, 0.17, 0.06), (0.34, 0.38, 0.090, 0.15, 0.24)]
for cx, cy, rx, ry, rot in fdefs:
    fingers = np.maximum(fingers, blob(ellipse(cx, cy, rx, ry, rot), 0.16))
thumb = blob(ellipse(-0.50, 0.02, 0.085, 0.17, -0.8), 0.15)
hand = np.maximum(hand, np.maximum(fingers, thumb))
hand = hand * near

# the paint dragged: the whole handprint is smeared a little along the way the hand was pulled (mostly down and slightly to the right), so the edges are not clean
hand = np.clip(0.55 * hand + 0.45 * gaussian_filter(hand, (16, 3.5), mode="wrap"), 0, 1) * near

# paint thickness: thicker toward the middle of the palm and in a few ridges, streaked along the drag direction (mostly up and down), with gaps where the paint ran out
drag = fbm(6, 3, 80)
streak_y = gaussian_filter(rng.standard_normal((H, W)), (26, 2.4), mode="wrap")
streak_y /= np.abs(streak_y).max()
inner = np.clip(1.0 - ellipse(0.0, -0.03, 0.50, 0.40), 0, 1)
thick = 0.50 + 0.28 * inner + 0.34 * streak_y + 0.14 * drag
thick = np.clip(thick, 0, 1)
# the fingertips and the very edge are thinner and patchy
edge_thin = np.clip(hand * 1.0, 0, 1) ** 0.7
cover = hand * np.clip(thick * 1.2 * edge_thin + 0.04, 0, 1)
# dry spots and bristle-like skips
dry = fbm(10, 3, 81)
cover *= np.clip(1.0 - np.clip((dry - 0.30) * 2.6, 0, 1), 0, 1)
skip = np.clip((streak_y - 0.45) * 3.0, 0, 1)
cover *= 1.0 - 0.55 * skip
# a smear trailing down and to the right from the heel, where the hand was pulled away
trail = blob(ellipse(0.12, -0.42, 0.22, 0.10, -0.5), 0.30) * 0.45 * near
cover = np.maximum(cover, trail * np.clip(0.6 + 0.5 * streak_y, 0, 1))
cover = np.clip(cover, 0, 0.90)

paint_light = np.array([0.62, 0.26, 0.17])  # reddish brown
paint_dark = np.array([0.40, 0.14, 0.10])
tone = np.clip(0.55 + 0.35 * (1 - thick) + 0.25 * drag, 0, 1)
paint = paint_dark[None, None, :] * (1 - tone[..., None]) + paint_light[None, None, :] * tone[..., None]
img = img * (1 - cover[..., None]) + paint * cover[..., None]

# the two eyes: finger dabs, pressed harder, so darker; the left one a little bigger and lower than the right
eye_dark = np.array([0.27, 0.08, 0.06])


def dab(cx, cy, rx, ry, rot, seed):
    e = ellipse(cx, cy, rx, ry, rot)
    w = fbm(18, 3, seed) * 0.12
    c = np.clip((1.0 - e + w) / 0.16, 0, 1) * near
    # a fingerprint swirl is not drawn; a light ring where the finger pad pressed gives the dab some depth
    return c


eyeL = dab(-0.21, 0.11, 0.080, 0.095, 0.15, 90)
eyeR = dab(0.19, 0.13, 0.074, 0.090, -0.2, 91)
eyes = np.clip(eyeL + eyeR, 0, 1)
eyes = np.clip(0.6 * eyes + 0.4 * gaussian_filter(eyes, (9, 2.5), mode="wrap"), 0, 1) * (1.0 - 0.35 * np.clip((fbm(8, 2, 93) - 0.2) * 2, 0, 1))  # smeared, with a skip or two where the finger lifted
img = img * (1 - 0.92 * eyes[..., None]) + eye_dark * (0.92 * eyes[..., None])

# a nose smudge: one short dab of a lighter reddish brown (enough to read as a face, not a drawing of one)
nose = np.clip((1.0 - ellipse(-0.01, -0.03, 0.05, 0.065, 0.1) + fbm(14, 2, 92) * 0.12) / 0.2, 0, 1) * near
img = img * (1 - 0.42 * nose[..., None]) + paint_dark * (0.42 * nose[..., None])

# the smile: one wide stroke of a finger, drawn as a curved band; thicker in the middle, ending in two small upturned ends
smile_c = (0.01, 0.07)  # the centre of the arc's circle (a little off to one side: a hand-drawn smile is not centred)
R = 0.27
ang = np.arctan2(ys - smile_c[1], xs - smile_c[0])  # the arc is the lower part of a circle
dist = np.sqrt((xs - smile_c[0]) ** 2 + (ys - smile_c[1]) ** 2)
a0, a1 = np.deg2rad(-152), np.deg2rad(-27)
inarc = (ang > a0) & (ang < a1)
phase = np.clip((ang - a0) / (a1 - a0), 0, 1)
thickness = 0.020 + 0.020 * np.sin(np.pi * phase) + 0.006 * fbm(20, 2, 94)  # fatter in the middle, uneven
mouth = np.clip(1.0 - np.abs(dist - R - 0.02 * np.sin(np.pi * phase) - 0.012 * fbm(60, 2, 95)) / (thickness + wob * 0.3), 0, 1) * inarc
mouth = np.clip(mouth * 1.6, 0, 1) * near
mouth = np.clip(0.65 * mouth + 0.35 * gaussian_filter(mouth, (4, 4), mode="wrap"), 0, 1)
# little end caps
for a in (a0, a1):
    cx, cy = smile_c[0] + R * np.cos(a), smile_c[1] + R * np.sin(a)
    mouth = np.maximum(mouth, np.clip((1.0 - ellipse(cx, cy, 0.03, 0.03) + wob * 0.5) / 0.4, 0, 1) * near)
img = img * (1 - 0.9 * mouth[..., None]) + eye_dark * (0.9 * mouth[..., None])

# a few drips under the heel and the mouth: thin runs that follow gravity (down the map)
drip = np.zeros((H, W))
for cx, y0, ln, wd in [(-0.12, -0.38, 0.10, 0.012), (0.03, -0.42, 0.14, 0.010), (0.20, -0.33, 0.08, 0.010), (-0.28, -0.30, 0.07, 0.009)]:
    d = np.clip(1 - np.abs(xs - cx) / (wd * (1 + 0.8 * fbm(8, 2, 100))), 0, 1) * ((ys < y0 + 0.02) & (ys > y0 - ln))
    drip = np.maximum(drip, d * near)
img = img * (1 - 0.55 * drip[..., None]) + paint * (0.55 * drip[..., None])

# the paint dulls the grain and the seams under it a little, and a light speckle where it has been dabbed
img += (noise(0.9, 120) * 0.02 * cover)[..., None]

img = np.clip(img, 0, 1)
im = Image.fromarray((img * 255 + 0.5).astype(np.uint8))

os.makedirs(OUT, exist_ok=True)
out = im.resize((1024, 512), Image.LANCZOS)  # the same size as moon-color.jpg
p = os.path.join(OUT, "wilson-1024.jpg")
out.save(p, quality=84, optimize=True, progressive=True)
print("wilson-1024.jpg", out.size, os.path.getsize(p), "bytes")
sys.exit(0)
