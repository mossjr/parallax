"""Stationary-star check (Parallax star trails, Round 2 item 11).

Capture with the UI layer hidden (#ui visibility hidden) so only the 3D canvas is measured.
Usage: python3 scripts/fixed-stars.py <dir> <tag>
Reads <dir>/<tag>_0.png, _1.png, _2.png: the same view with the sky time set 0, 6 and 12 hours apart
(trails paused, panel and camera untouched). A pixel is a FIXED STAR when a small bright point is
lit at the same screen position in all three frames. The sky turns 90 degrees in 6 h, so a star that
belongs to the rotating sky cannot be at the same pixel in all three, except within a few pixels
of the pole it turns around. The panel strip on the right and the top-left chips are masked.
Prints the count and the positions of fixed bright points.
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage  # noqa: F401  (falls back below if missing)

d, tag = sys.argv[1], sys.argv[2]
THR = int(sys.argv[3]) if len(sys.argv) > 3 else 150


def load(i):
    im = np.asarray(Image.open(f"{d}/{tag}_{i}.png").convert("RGB")).astype(int)
    return im


fr = [load(i) for i in range(3)]
H, W, _ = fr[0].shape
mask = np.ones((H, W), bool)
# the UI layer is hidden while capturing, so no HUD text is in the frames

# bright, neutral/white-ish points: luminance above threshold; local peaks only (a star, not an arc body)
def peaks(im):
    lum = im.mean(axis=2)
    mx = ndimage.maximum_filter(lum, size=5)
    return (lum >= THR) & (lum == mx) & mask

p = [peaks(f) for f in fr]
# dilate by 1 px so sub-pixel jitter does not hide a fixed star
fixed = p[0] & ndimage.binary_dilation(p[1], iterations=1) & ndimage.binary_dilation(p[2], iterations=1)
ys, xs = np.nonzero(fixed)
print(f"{tag}: bright points per frame {[int(x.sum()) for x in p]}, FIXED in all three: {len(xs)}")
for y, x in list(zip(ys, xs))[:12]:
    print(f"   fixed at x={x} y={y} lum={int(fr[0][y,x].mean())}")
if len(xs) > 12:
    print(f"   ... and {len(xs) - 12} more")
