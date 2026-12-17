"""Measure star-trail arc length from a frame looking straight at the celestial pole (Parallax QA, item 16).

Usage: python3 trail-arc-angle.py <png> [expected_degrees]
Method: fit the arcs' common centre by maximising how peaky the histogram of distances from a candidate centre is
(concentric arcs give sharp peaks), unwrap the image to polar coordinates about that centre, and read the angular
length of every lit run along each ring (circular, with gaps under 1.5 degrees closed). Arcs that touch the frame
edge are dropped (rings are kept inside r < RMAX, where the frame is full). Prints the histogram of arc lengths.
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

path = sys.argv[1]
expected = float(sys.argv[2]) if len(sys.argv) > 2 else None
THR = int(sys.argv[3]) if len(sys.argv) > 3 else 30  # arcs are faint; background is about 8

im = np.asarray(Image.open(path).convert("L")).astype(float)
H, W = im.shape
bright = im > THR

# 1. centre fit (or take it from the command line: the pole position read from the camera matrix is exact)
CENTRE_ARGS = len(sys.argv) > 5
ys, xs = np.nonzero(bright)
sel = np.random.default_rng(1).choice(len(xs), min(len(xs), 60000), replace=False)
xs, ys = xs[sel].astype(float), ys[sel].astype(float)
best = None
cx0, cy0 = W / 2, H / 2
for it, (span, step) in enumerate([(60, 4), (6, 1), (1.5, 0.25)]):
    cand = [(cx0 + dx, cy0 + dy) for dx in np.arange(-span, span + 1e-9, step) for dy in np.arange(-span, span + 1e-9, step)]
    for cx, cy in cand:
        r = np.hypot(xs - cx, ys - cy)
        m = (r > 150) & (r < 520)
        h, _ = np.histogram(r[m], bins=np.arange(150, 521, 1.0))
        score = float((h.astype(float) ** 2).sum())
        if best is None or score > best[0]:
            best = (score, cx, cy)
    cx0, cy0 = best[1], best[2]
cx, cy = best[1], best[2]
if CENTRE_ARGS:
    cx, cy = float(sys.argv[4]), float(sys.argv[5])

# 2. polar unwrap
RMIN, RMAX = 150, 520
rs = np.arange(RMIN, RMAX, 1.0)
th = np.deg2rad(np.arange(0, 360, 0.1))
R, T = np.meshgrid(rs, th, indexing="ij")
X = cx + R * np.cos(T)
Y = cy + R * np.sin(T)
P = ndimage.map_coordinates(im, [Y, X], order=1, mode="constant", cval=0)
# the frame must contain the whole ring
inside = (X > 2) & (X < W - 3) & (Y > 2) & (Y < H - 3)
full_ring = inside.all(axis=1)
L = P > THR
L = ndimage.maximum_filter1d(L.astype(np.uint8), size=3, axis=0).astype(bool)  # tolerate +/-1 px in radius
N = L.shape[1]
runs = []
full_rings = 0
near_full = []
for i in range(len(rs)):
    if not full_ring[i]:
        continue
    row = L[i]
    if row.all():
        full_rings += 1
        continue
    if not row.any():
        continue
    if row.mean() > 0.97:
        near_full.append((float(rs[i]), round(float(row.mean()) * 360, 1)))
    row = ndimage.binary_closing(np.concatenate([row, row, row]), structure=np.ones(15))[N:2 * N]  # close 1.5 deg gaps
    # circular runs
    start = np.argmin(row)  # an unlit index to start from so no run wraps
    rolled = np.roll(row, -start)
    lab, n = ndimage.label(rolled)
    for k in range(1, n + 1):
        ln = (lab == k).sum() * 0.1
        if ln >= 3:
            runs.append((rs[i], ln))
vals = np.array([v for _, v in runs])
print(f"{path}: rings lit all the way round (360 deg, no gap): {full_rings}; rings lit 97-99.99 percent (a gap): {len(near_full)} {near_full[:5]}")
print(f"{path}: centre fitted at ({cx:.1f}, {cy:.1f}) of {W}x{H}; rings fully in frame to r={rs[full_ring].max():.0f}; arc runs found: {len(vals)}")
if len(vals):
    hist, edges = np.histogram(vals, bins=np.arange(0, 361, 5))
    top = np.argsort(hist)[::-1][:4]
    print("  most common arc lengths (5-degree bins):", [(f"{edges[i]:.0f}-{edges[i+1]:.0f}", int(hist[i])) for i in sorted(top)])
    print(f"  median {np.median(vals):.1f}  p75 {np.percentile(vals, 75):.1f}  p90 {np.percentile(vals, 90):.1f}  max {vals.max():.1f}")
    if expected is not None:
        near = vals[np.abs(vals - expected) <= 3]
        print(f"  runs within 3 degrees of {expected}: {len(near)} of {len(vals)} ({100*len(near)/len(vals):.0f} percent)")
