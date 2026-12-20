"""The share image (Open Graph / Twitter card), 1200 x 630: the name, one line of what it is, and the two models side by side, each drawn in its own colour (the globe in Steel, the flat disc in Clay, as everywhere in the app).
Neutral by design: the globe and the disc are the same size, with the same kind of label.
Writes ../og-image.html; open it at 1200 x 630 and export a PNG to public/og-image.png (see ../APP-ICONS.md)."""
import math
import os

import app_icon as ai

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'og-image.html')
f = ai.f


def globe(cx, cy, R):
    """a sphere seen from the side: Steel rim, an equator, two latitudes, two meridians, and two lands (the same abstract shapes as the disc, turned, clipped to the sphere)"""
    rim = 0.09 * R
    o = [f'<clipPath id="gclip"><circle cx="{f(cx)}" cy="{f(cy)}" r="{f(R - rim)}"/></clipPath>',
         f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(R)}" fill="{ai.DISC}"/>']
    g = []
    for lat in (-50, 0, 50):
        y = cy - R * math.sin(math.radians(lat))
        half = R * math.cos(math.radians(lat))
        g.append(f'<line x1="{f(cx - half)}" y1="{f(y)}" x2="{f(cx + half)}" y2="{f(y)}" stroke="{ai.IVORY}" stroke-opacity=".22" stroke-width="{f(.022 * R)}"/>')
    g.append(f'<line x1="{f(cx)}" y1="{f(cy - R)}" x2="{f(cx)}" y2="{f(cy + R)}" stroke="{ai.IVORY}" stroke-opacity=".22" stroke-width="{f(.022 * R)}"/>')
    for lon in (35, 70):
        rx = R * math.sin(math.radians(lon))
        g.append(f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(rx)}" ry="{f(R)}" fill="none" stroke="{ai.IVORY}" stroke-opacity=".22" stroke-width="{f(.022 * R)}"/>')
    lands = (f'<g transform="translate({f(cx - .18 * R)} {f(cy + .22 * R)}) rotate(-62) scale({f(R * .98)})" fill="{ai.IVORY}" stroke="{ai.IVORY}" stroke-width=".012" stroke-linejoin="round"><path d="{ai.LAND_A}"/></g>'
             f'<g transform="translate({f(cx + .30 * R)} {f(cy - .10 * R)}) rotate(118) scale({f(R * .74)})" fill="{ai.IVORY}" stroke="{ai.IVORY}" stroke-width=".014" stroke-linejoin="round"><path d="{ai.LAND_B}"/></g>')
    o.append(f'<g clip-path="url(#gclip)">{"".join(g)}{lands}</g>')
    o.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(R - rim / 2)}" fill="none" stroke="{ai.STEEL}" stroke-width="{f(rim)}"/>')
    return ''.join(o)


def page():
    R = 118
    gx, dx, cy = 762, 1024, 285
    hero = f'<svg class="hero" width="1200" height="630" viewBox="0 0 1200 630" aria-hidden="true">{globe(gx, cy, R)}{ai.disc(dx, cy, R, "L")}</svg>'
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Parallax share image (1200 x 630)</title>
<link rel="stylesheet" href="tokens.css">
<style>
html, body {{ margin: 0; background: #07090D; }}
.og {{ position: relative; width: 1200px; height: 630px; overflow: hidden; background: #07090D; color: #F3EEE2; font-family: "Geist", system-ui, sans-serif; }}
.og .hero {{ position: absolute; inset: 0; }}
.og h1 {{ position: absolute; left: 72px; top: 148px; margin: 0; font: 400 164px/1 "Instrument Serif", Georgia, serif; letter-spacing: -.01em; }}
.og p {{ position: absolute; left: 76px; top: 338px; width: 470px; margin: 0; font: 400 34px/1.32 "Geist", sans-serif; color: #C4BFB2; }}
.og .url {{ position: absolute; left: 76px; bottom: 54px; font: 500 24px/1 "Geist", sans-serif; color: #8F8B80; letter-spacing: .02em; }}
.og .lab {{ position: absolute; top: 442px; width: 236px; text-align: center; font: 500 28px/1 "Geist", sans-serif; color: #F3EEE2; }}
.og .lab i {{ display: inline-block; width: 14px; height: 14px; border-radius: 50%; margin-right: 12px; vertical-align: 1px; }}
</style></head>
<body><div class="og" id="og">
{hero}
<h1>Parallax</h1>
<p>See the sky from any place on Earth, and what the globe and the flat disc each predict.</p>
<div class="lab" style="left:{762 - 118}px"><i style="background:{ai.STEEL}"></i>Globe model</div>
<div class="lab" style="left:{1024 - 118}px"><i style="background:{ai.CLAY}"></i>Flat model</div>
<div class="url">parallaxskylab.com</div>
</div></body></html>
'''


if __name__ == '__main__':
    with open(OUT, 'w') as fh:
        fh.write(page())
    print('ok', OUT)
