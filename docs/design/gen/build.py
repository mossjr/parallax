import os
_HERE = os.path.dirname(os.path.abspath(__file__))
"""Build the Parallax design mock-ups into docs/design/ (HTML). Illustrative mock-ups: see README for what is real and what is placeholder."""
import os, math
import art, sky, sunmath, scenes2 as sc, moon_scene as ms, moonmath, rays as rz, flights as fl
from ui_parts import *

OUT = os.path.join(_HERE, '..', '')
LAT, LON = -25.29, 152.85
km = fl.km
PAGES = [('index.html', 'Overview'), ('title.html', 'Title and settings'), ('menu.html', 'Demo menu'), ('demo-stars.html', 'Star trails'), ('outside-camera.html', 'Outside camera'), ('places.html', 'Quick picks'), ('mute.html', 'Mute'), ('fov.html', 'Field of view'), ('demo-sun.html', 'Sunrise and sunset'), ('map-style.html', 'Map style'), ('demo-moon.html', 'The Moon\'s face'), ('demo-flights.html', 'Flight paths'), ('components.html', 'Components'), ('motion.html', 'Motion and morph'), ('responsive.html', 'Tablet and phone'), ('pages.html', '404 and legal')]

SCRIPT = '<script>document.querySelectorAll("[data-scroll]").forEach(function(e){e.scrollTop=e.scrollHeight});document.querySelectorAll(".panel-body").forEach(function(e){if(e.scrollHeight>e.clientHeight+4&&e.scrollTop+e.clientHeight<e.scrollHeight-4)e.setAttribute("data-more","")})</script>'

def page(title, active, intro, body):
    nav = '<nav class="pagenav">' + ''.join(f'<a href="{h}"{" class=on" if h == active else ""}>{n}</a>' for h, n in PAGES) + '</nav>'
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=1520"><title>{title} · Parallax design</title>'
            f'<link rel="stylesheet" href="tokens.css"><link rel="stylesheet" href="ui.css"></head><body><div class="sheetpage"><h1 class="pg">{title}</h1>{nav}<p>{intro}</p>{body}</div>{SCRIPT}</body></html>')

def stage(scene, inner='', cls='', label='', muted=False, nomute=False):
    mb = '' if nomute else mute_bead(muted)
    return f'<div class="row-item"><div class="stage {cls}" role="group" aria-label="{label}">{scene}{inner}{mb}</div></div>'

def cap(t, sub=''):
    return f'<div class="cap">{t}<small>{sub}</small></div>'

def spec(title, rows):
    tr = ''.join(f'<tr><td>{a}</td><td>{b}</td></tr>' for a, b in rows)
    return f'<section class="spec"><h3>{title}</h3><table><tr><th>Item</th><th>Decision</th></tr>{tr}</table></section>'

def lab(t, frame): return f'<div class="dev"><div class="caption" style="margin-bottom:8px;color:var(--ivory-100);font-weight:600">{t}</div>{frame}</div>'

# ---------------------------------------------------------------- shared: photos
GEMINI = dict(src='assets/photo-gemini-north.jpg', kind='Observed', title='Maunakea, Hawaii (19.8° N), looking north',
              credit='Gemini Observatory / NOIRLab / NSF / AURA / T. Matsopoulos · CC BY 4.0 · <a href="https://commons.wikimedia.org/wiki/File:Star_Trails_Above_Gemini_North_(iotw2506a).jpg">Source</a>',
              alt='Long-exposure photograph of circular star trails above an observatory dome, centred near the north celestial pole')
ESO = dict(src='assets/photo-eso-sunset.jpg', kind='Observed', title='La Silla, Chile (29.3° S), sunset over the Pacific',
           credit='P. Horálek / ESO · CC BY 4.0 · <a href="https://commons.wikimedia.org/wiki/File:Curious_distortion_of_the_Sun_light_over_the_Pacific_Ocean_(sunset_3-cc).jpg">Source</a>',
           alt='The last slice of the setting sun on the sea horizon, flattened by the atmosphere, under red and orange bands of sky')

def photo(p, n='1 of 6'):
    return photo_card(p['src'], p['kind'], p['title'], p['credit'], n, p['alt'])

# ---------------------------------------------------------------- star trails panel
def stars_panel(model='globe', view='outside', running=False, search_val='', results_=None, three=False, photo_open=True, look='S', exposure='1 h 40 m', mapstyle='line', open_params=False, reset='quiet', place='Hervey Bay, Australia', qp='closed', qsel='Hervey Bay', fov=40.0, fov_info=False, fov_focus=False):
    s = search(search_val, focus=True) if results_ else search(place)
    s += results(results_) if results_ else quick_picks(qsel, qp == 'open', model)
    start = (f'<button class="btn ghost wide" style="height:48px">{ico("square")}Stop trails<span class="num" style="margin-left:auto;font-weight:500;color:var(--ivory-300)">{exposure}</span></button>' if running
             else f'<button class="btn ghost wide" style="height:48px">{ico("play")}Start trails</button>')
    speed = f'<div>{field_label("Speed", "1 hour per second")}{slider(46, ticks=(0,25,50,75,100))}</div>'
    stars = f'<div>{field_label("Stars shown", "about 1,400")}{slider(62)}</div>'
    marks = labels_chips([('Polaris', True), ('Sigma Octantis', True), ('Southern Cross', True)], 'Names on the sky. In the Outside view, Polaris and Sigma Octantis also draw a line from your pin toward each star. Remembered on this device.')
    demo = f'<div class="section">{start}{speed}{stars}{marks}</div>'
    par = params_acc('stars', model, open_params)
    ph = accordion('What cameras record', photo(GEMINI), open_=photo_open, right='<span class="caption">1 of 6</span>')
    body = f'<div>{s}</div>{model_view(model, view, three, mapstyle, reset, fov, fov_info, fov_focus)}{demo}{par}{ph}'
    return f'<aside class="panel" aria-label="Controls">{head("Star trails")}<div class="panel-body">{body}</div><div class="panel-foot">{sound_card()}</div></aside>'

def model_chip(model, text, top=24, left=24):
    name = 'Globe model' if model == 'globe' else 'Flat model'
    return f'<div class="chip-glass" style="top:{top}px;left:{left}px"><span class="key {model}"></span>{name}<small>· {text}</small></div>'

def vtag(x, y, title, sub='', ring=True, side='r'):
    r = '<span class="ring"></span>' if ring else ''
    lbl = f'<span class="lbl">{title}{f"<small>{sub}</small>" if sub else ""}</span>'
    # position so the ring is centred on (x, y)
    return f'<div class="vtag" style="left:{x-14:.0f}px;top:{y-14:.0f}px">{r}{lbl}</div>'

def overlay_cross(anc):
    names = ['Gacrux', 'Acrux', 'Mimosa', 'Delta Crucis']
    if not all(n in anc for n in names): return ''
    p = {n: anc[n][0] for n in names}
    lines = (f'<path d="M{p["Gacrux"][0]:.0f},{p["Gacrux"][1]:.0f}L{p["Acrux"][0]:.0f},{p["Acrux"][1]:.0f}M{p["Mimosa"][0]:.0f},{p["Mimosa"][1]:.0f}L{p["Delta Crucis"][0]:.0f},{p["Delta Crucis"][1]:.0f}" stroke="rgba(243,238,226,.55)" stroke-width="1" stroke-dasharray="3 4" fill="none"/>')
    rings = ''.join(f'<circle cx="{q[0]:.0f}" cy="{q[1]:.0f}" r="9" fill="none" stroke="rgba(243,238,226,.8)" stroke-width="1.2"/>' for q in p.values())
    return f'<svg style="position:absolute;inset:0;z-index:3;pointer-events:none" width="1440" height="900" viewBox="0 0 1440 900" aria-hidden="true">{lines}{rings}</svg>'

def alt_ruler(cam, az0, items, flat=False, y0=None):
    """vertical altitude ruler along the view's centre line; ticks come from the same lens as the scene (a ruler of angle, not pixels)."""
    az = az0 * math.pi / 180
    def y_of(a):
        p = cam.proj(a * math.pi / 180, az)
        return p[1] if p else None
    y1, y2 = y_of(20.0), y_of(21.0)
    ppd = abs(y2 - y1) if (y1 is not None and y2 is not None) else 10.0
    step = next(s for s in (1, 2, 5, 10, 15, 30) if ppd * s >= 60)
    ys = {}
    for a in range(0, 91, step):
        y = y_of(a)
        if y is not None and 92 <= y <= 836: ys[a] = y
    mk_items = []
    for a, label in items:
        y = y_of(a)
        if y is not None and 92 <= y <= 836: mk_items.append((y, label))
    allys = list(ys.values()) + [y for y, _ in mk_items]
    if not allys: return ''
    top, bottom = min(allys), max(allys)
    my = [y for y, _ in mk_items]
    t = ''.join(f'<span class="t" style="top:{y-top:.0f}px"></span>' + ('' if any(abs(y - q) < 16 for q in my) else f'<span class="l" style="top:{y-top:.0f}px">{a}°</span>') for a, y in ys.items())
    mk = ''.join(f'<span class="pole" style="top:{y-top:.0f}px"></span><span class="pl" style="top:{y-top:.0f}px">{label}</span>' for y, label in mk_items)
    return f'<div class="ruler{" flatm" if flat else ""}" style="top:{top:.0f}px;height:{bottom-top:.0f}px" aria-hidden="true"><span class="line"></span>{t}{mk}</div>'

def compass_az(az): return hud_compass(az, f'{az:.0f}°')

def observer_stars(model='globe', az0=180, pitch=22, running=True, look='S', results_=None, search_val='', photo_open=True, three=False, fov=40.0, fov_info=False, fov_focus=False, toast=False, name=None):
    sv, cam, anc = sky.observer_svg(model, LAT, LON, az0, pitch, f'ob{model[0]}{int(az0)}{int(fov)}', fov=fov)
    ov = ''
    if az0 == 180 and model == 'globe' and 'Sigma Octantis' in anc:
        so = anc['Sigma Octantis']
        ov += overlay_cross(anc)
        ov += f'<div class="vtag" style="left:{so[0][0]-14:.0f}px;top:{so[0][1]-14:.0f}px"><span class="ring" style="border-color:var(--model-globe)"></span><span class="lbl">Sigma Octantis, the South Star<small>{so[1]:.1f}° above the horizon · about 1° from the pole</small></span></div>'
        cx = overlay_cross(anc)
        ac = anc.get('Acrux')
        if ac: ov += f'<div class="vtag" style="left:{ac[0][0]+64:.0f}px;top:{ac[0][1]-10:.0f}px"><span class="lbl">Southern Cross<small>points toward the pole</small></span></div>'
        ov += alt_ruler(cam, az0, [(25.3, 'Pole = your latitude, 25.3°')])
        facing = '180° S'; chip = 'looking south'
        rd = [('Place', 'Hervey Bay <small>25.3° S</small>'), ('Facing', '181° <small>S</small>'), ('Altitude', '28°'), ('Exposure', '1 h 40 m')]
    else:
        po = anc.get('Polaris')
        if po:
            ov += f'<div class="vtag" style="left:{po[0][0]-14:.0f}px;top:{po[0][1]-14:.0f}px"><span class="ring" style="border-color:var(--model-flat)"></span><span class="lbl">Polaris<small>{po[1]:.1f}° above the horizon (this model)</small></span></div>'
            ov += alt_ruler(cam, az0, [(po[1], f'Polaris {po[1]:.0f}°')], flat=True)
        else:
            ov += alt_ruler(cam, az0, [])
            ov += '<div class="hud-card" style="left:96px;top:96px;width:300px"><h3>Polaris</h3><div style="font-size:15px;line-height:1.45">Below the horizon from here: <b class="num">26° under it</b>. Polaris is not visible from Hervey Bay.</div></div>'
        facing = '0° N'; chip = 'looking north'
        rd = [('Place', 'Hervey Bay <small>25.3° S</small>'), ('Facing', '0° <small>N</small>'), ('Altitude', '18°'), ('Exposure', '1 h 40 m')]
    hud = f'<div class="hud-card" style="left:24px;bottom:84px;width:292px">{readout(rd)}</div>'
    hint = f'<div class="hint" style="max-width:270px">{ico("crosshair","sm")}Drag to look around · Scroll to change the field of view</div>'
    tst = lens_chip(fov) if toast else ''
    inner = ov + model_chip(model, chip) + hud_compass(az0, facing, fov) + hud + look_bar(look) + hint + tst + stars_panel(model, 'observer', running, search_val, results_, three, photo_open, look, fov=fov, fov_info=fov_info, fov_focus=fov_focus)
    return stage(sv, inner, label=f'Star trails, observer view, {model} model')

def outside_stars(model='globe', results_=None, search_val='', collapsed=False, running=False, mapstyle='line'):
    sat = mapstyle == 'sat'
    sv, pin = (sc.outside_globe_stars(sat=sat) if model == 'globe' else sc.outside_flat_stars(sat=sat))
    hint = f'<div class="hint">{ico("orbit","sm")}<span>Drag to orbit · Scroll to zoom · <kbd>Shift</kbd> + drag to roll · <kbd>R</kbd> resets the view · Click the model to move the observer</span></div>'
    chipx = model_chip(model, 'what it predicts')
    panel = rail() if collapsed else stars_panel(model, 'outside', running, search_val, results_, mapstyle=mapstyle)
    return stage(sv, chipx + hint + panel, label=f'Star trails, outside view, {model} model')

def build_stars():
    b = cap('1 · Outside view', 'The default when a demo opens. Observer pin at Hervey Bay. Same layout in both models.') + '<div class="row-of">'
    b += outside_stars('globe') + outside_stars('flat') + '</div>'
    b += cap('2 · Observer view with the HUD', 'Looking south (Globe) and looking north (Flat). Star positions are computed from each model\'s geometry with the parameters on the Components page.') + '<div class="row-of">'
    b += observer_stars('globe', 180, 28, True, 'S') + observer_stars('flat', 0, 18, True, 'N') + '</div>'
    b += cap('3 · Place search', 'Type, pick, and the camera eases out, flies, and eases in. Results appear under the field and show the place and its latitude.') + '<div class="row-of">'
    res = [('Hervey Bay', 'Queensland, Australia', '25.3° S'), ('Hervey Bay', 'Fraser Coast, Queensland', '25.3° S'), ('Hervey', 'Victoria, Australia', '37.6° S'), ('Hervey', 'Ontario, Canada', '45.1° N')]
    b += outside_stars('globe', results_=res, search_val='Hervey') + outside_stars('globe', collapsed=True) + '</div>'
    b += cap('4 · Compare: Globe and Flat side by side', 'The model switch has a third option, Both. Two views, one camera direction, the photo in the panel.') + '<div class="row-of">'
    b += compare_frame() + '</div>'
    b += cap('5 · Enlarged photo') + '<div class="row-of">' + photo_lightbox() + '</div>'
    return b

def compare_frame():
    c1, s1, a1 = sky.observer_scene('globe', LAT, LON, 0, 18, uid='cg', W=542, H=900, cx=271, cy=430, fov=40)
    c2, s2, a2 = sky.observer_scene('flat', LAT, LON, 0, 18, uid='cf', W=542, H=900, cx=271, cy=430, fov=40)
    L = art.svg(542, 900, s1 + art.grain_rect(542, 900, .04), '', 'scene', 'Globe model, looking north')
    R = art.svg(542, 900, s2 + art.grain_rect(542, 900, .04), '', 'scene', 'Flat model, looking north')
    po = a2.get('Polaris')
    halves = (f'<div style="position:absolute;left:0;top:0;width:542px;height:900px;overflow:hidden">{L}</div><div style="position:absolute;left:542px;top:0;width:542px;height:900px;overflow:hidden">{R}</div>'
              f'<div style="position:absolute;left:542px;top:0;bottom:0;width:1px;background:var(--line-3);z-index:3"></div>')
    chips = (f'<div class="chip-glass" style="top:24px;left:24px"><span class="key globe"></span>Globe model<small>· looking north</small></div>'
             f'<div class="chip-glass" style="top:24px;left:566px"><span class="key flat"></span>Flat model<small>· looking north</small></div>')
    note_l = '<div class="hud-card" style="left:24px;top:80px;width:260px"><h3>Polaris</h3><div style="font-size:14px;line-height:1.45">26° below the horizon from Hervey Bay. Not visible.</div></div>'
    note_r = (f'<div class="hud-card" style="left:566px;top:80px;width:260px"><h3>Polaris</h3><div style="font-size:14px;line-height:1.45"><span class="num">{po[1]:.0f}°</span> above the horizon in this model.</div></div>' if po else '')
    hint = f'<div class="hint" style="left:80px;max-width:280px">{ico("crosshair","sm")}Both views share one camera. Drag either to look around.</div>'
    return stage(halves, chips + note_l + note_r + hint + stars_panel('both', 'observer', True, '', None, True, False, 'N') + look_bar('N'), label='Compare view')

def photo_lightbox():
    sv, pin = sc.outside_globe_stars()
    box = (f'<div style="position:absolute;z-index:6;inset:0;background:rgba(7,9,13,.55)"></div>'
           f'<figure class="card" style="position:absolute;z-index:7;left:96px;top:96px;width:900px;margin:0;background:var(--glass-fill);border:var(--glass-rim);box-shadow:var(--glass-shadow);backdrop-filter:var(--glass-blur);padding:16px;display:flex;flex-direction:column;gap:12px">'
           f'<div style="position:relative"><img src="{GEMINI["src"]}" alt="{GEMINI["alt"]}" style="width:100%;height:auto;display:block;border-radius:12px"><button class="bead" style="position:absolute;right:12px;top:12px;background:rgba(12,15,22,.85)" aria-label="Close">{ico("x")}</button></div>'
           f'<figcaption style="display:flex;align-items:flex-end;justify-content:space-between;gap:24px"><div><b style="font:600 18px/1.3 var(--font-ui)">{GEMINI["title"]}</b><div class="caption" style="margin-top:4px;max-width:64ch">{GEMINI["credit"]}</div></div>'
           f'<div style="display:flex;gap:8px;align-items:center"><button class="bead" aria-label="Previous">{ico("chevron-left")}</button><span class="num caption">1 of 6</span><button class="bead" aria-label="Next">{ico("chevron-right")}</button></div></figcaption></figure>')
    return stage(sv, box, label='Enlarged photo')

# ---------------------------------------------------------------- sun panel
SUN_H_NOW = 18.35   # 6:21 pm

def compass_name(az):
    names = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
    return names[int((az % 360) / 22.5 + 0.5) % 16]

def clock(h):
    m = int(round(h * 60)); hh, mm = divmod(m, 60)
    return f'{hh % 12 or 12}:{mm:02d} {"am" if hh % 24 < 12 else "pm"}'

def sub_lon_at(h):
    """Longitude under the sun at local time h (AEST), 14 Dec. 55.05 at 6:21 pm to match the earlier frames."""
    return ((12 - (h - 10.0)) * 15 + 0.3 + 180) % 360 - 180

def sun_state(model, h):
    sl = sub_lon_at(h)
    if model == 'globe':
        alt, az = sunmath.globe_sun(LAT, LON, -23.2, sl)
        return dict(alt=alt, az=az, size=0.53, lit=alt > 0, slant=149.6e6)
    f = sunmath.flat_sun(LAT, LON, -23.2, sl)
    return dict(alt=f['alt'], az=f['az'], size=f['size_deg'], lit=f['lit'], slant=f['slant'])

def sun_times_card():
    rows = [('Sunrise', '4:52 am', '7:12 am'), ('Sunset', '6:34 pm', '4:14 pm')]
    tr = ''.join(f'<div class="row" style="min-height:36px"><span class="k">{a}</span><span class="v" style="display:grid;grid-template-columns:84px 84px;gap:8px;text-align:right"><span>{b}</span><span>{c}</span></span></div>' for a, b, c in rows)
    head_ = ('<div class="row" style="min-height:28px;border-bottom:0"><span class="k"></span><span style="display:grid;grid-template-columns:84px 84px;gap:8px;text-align:right;font-size:13px;font-weight:600">'
             '<span style="display:inline-flex;gap:6px;align-items:center;justify-content:flex-end"><i class="key globe" style="width:8px;height:8px;border-radius:50%;background:var(--model-globe);display:inline-block"></i>Globe</span>'
             '<span style="display:inline-flex;gap:6px;align-items:center;justify-content:flex-end"><i style="width:8px;height:8px;border-radius:50%;background:var(--model-flat);display:inline-block"></i>Flat</span></span></div>')
    return f'<div class="hud-card" style="left:24px;top:80px;width:320px"><h3>What each model predicts, Hervey Bay, 14 Dec</h3><div class="rows">{head_}{tr}</div><div class="caption" style="margin-top:6px">Flat uses the assumed parameters in the panel.</div></div>'

def sun_size_card(model, h):
    """The sun's angular size: now, the observed value, and the range across the day, with a small chart."""
    st = sun_state(model, h)
    col = 'var(--model-flat)' if model == 'flat' else 'var(--model-globe)'
    X0, X1, Y0, Y1 = 8, 280, 12, 56
    xx = lambda t: X0 + t / 24 * (X1 - X0)
    yy = lambda s: Y1 - s / 0.7 * (Y1 - Y0)
    curve = sunmath.day_curve() if model == 'flat' else [(i / 4, 0.53, 4.87 <= i / 4 <= 18.57) for i in range(97)]
    segs = []; cur = [curve[0][2], [curve[0][:2]]]
    for p in curve[1:]:
        if p[2] != cur[0]:
            cur[1].append(p[:2]); segs.append(cur); cur = [p[2], [p[:2]]]
        else:
            cur[1].append(p[:2])
    segs.append(cur)
    paths = ''
    for lit, pts in segs:
        d = 'M' + 'L'.join(f'{xx(t):.1f},{yy(s):.1f}' for t, s in pts)
        paths += (f'<path d="{d}" fill="none" stroke="{col}" stroke-width="2.4" stroke-linecap="round"/>' if lit
                  else f'<path d="{d}" fill="none" stroke="{col}" stroke-opacity=".45" stroke-width="1.6" stroke-dasharray="1 4" stroke-linecap="round"/>')
    litpts = [c[1] for c in curve if c[2]]
    lo, hi = min(litpts), max(litpts)
    yr = yy(0.53)
    axis = (f'<path d="M{X0},{Y1}L{X1},{Y1}" stroke="#F3EEE2" stroke-opacity=".22"/>'
            f'<path d="M{X0},{yr:.1f}L{X1},{yr:.1f}" stroke="#F3EEE2" stroke-opacity=".55" stroke-dasharray="4 4"/>'
            f'<text x="{X1}" y="{yr-5:.1f}" text-anchor="end">Observed 0.53°</text>')
    nowx, nowy = xx(h), yy(st['size'])
    now = (f'<path d="M{nowx:.1f},{Y0-6}L{nowx:.1f},{Y1}" stroke="#F3EEE2" stroke-opacity=".3"/>'
           f'<circle cx="{nowx:.1f}" cy="{nowy:.1f}" r="5" fill="{col}" stroke="#0C0F16" stroke-width="2"/>')
    ticks = (f'<text x="{X0}" y="76" text-anchor="start">12 am</text><text x="{xx(6):.1f}" y="76" text-anchor="middle">6 am</text><text x="{xx(12):.1f}" y="76" text-anchor="middle">12 pm</text>'
             f'<text x="{xx(18):.1f}" y="76" text-anchor="middle">6 pm</text><text x="{X1}" y="76" text-anchor="end">12 am</text>')
    chart = f'<svg class="spark" viewBox="0 0 288 82" width="288" height="82" role="img" aria-label="Angular size of the sun across the day, {model} model">{axis}{paths}{now}{ticks}</svg>'
    if model == 'flat':
        rows = [('Angular size now', f'{st["size"]:.2f}°'), ('Observed', '≈ 0.53°'), ('While lit today', f'{lo:.2f}° to {hi:.2f}°')]
        cap_ = 'Observed value: NASA Sun Fact Sheet. In this model the size is 2·atan(diameter ÷ 2 ÷ distance), from the assumed height and diameter. Dotted: the sun is outside the light radius.'
    else:
        rows = [('Angular size now', f'{st["size"]:.2f}°'), ('Observed', '≈ 0.53°'), ('Change over the day', 'under 0.01°')]
        cap_ = 'Observed value: NASA Sun Fact Sheet. In this model the sun is 149.6 million km away and that does not change in a day. Dotted: the sun is below the horizon.'
    return f'<div class="hud-card" style="width:320px"><h3>Sun\'s angular size, {model} model</h3><div class="readout">' + ''.join(f'<span class="k">{k}</span><span class="v">{v}</span>' for k, v in rows) + f'</div><div style="margin-top:10px">{chart}</div><div class="caption" style="margin-top:4px;font-size:12px">{cap_}</div></div>'

def sun_facts(model, h=SUN_H_NOW, observer=False):
    st = sun_state(model, h)
    az = f'{st["az"]:.0f}° <small>{compass_name(st["az"])}</small>'
    if model == 'globe':
        rows = [('Sun elevation', f'{st["alt"]:.1f}°'), ('Sun direction', az)]
        title = 'The sun now, globe model'
    else:
        rows = [('Sun elevation', f'{st["alt"]:.1f}°'), ('Sun direction', az), ('Distance to the sun', f'{st["slant"]:,.0f} <small>km</small>'),
                ('Inside the light', 'Yes' if st['lit'] else 'No <small>· night here</small>')]
        title = 'The sun now, flat model'
    if not observer:
        rows.append(('Angular size now', f'{st["size"]:.2f}°'))
        return sun_times_card() + f'<div class="hud-card" style="left:24px;bottom:84px;width:320px">{readout(rows, title)}</div>'
    return f'<div class="hud-col">{sun_times_card()}{sun_size_card(model, h)}<div class="hud-card push" style="width:320px">{readout(rows, title)}</div></div>'

def sun_panel(model='globe', view='outside', open_params=False, photo_open=True, hour=SUN_H_NOW, playing=False, scrolled=False, mapstyle='line', mag=1, labels=None, qp='closed', qsel='Hervey Bay', fov=40.0, fov_info=False, fov_focus=False):
    s = search('Hervey Bay, Australia') + quick_picks(qsel, qp == 'open', model)
    date = (f'<div>{field_label("Date")}<div style="display:flex;gap:8px;align-items:center"><button class="bead" style="width:40px;height:40px" aria-label="Previous day">{ico("chevron-left")}</button>'
            f'<div class="field" style="flex:1;height:44px;font-size:15px"><span style="display:flex;gap:8px;align-items:center">{ico("calendar","sm")}Mon 14 Dec 2026</span></div><button class="bead" style="width:40px;height:40px" aria-label="Next day">{ico("chevron-right")}</button></div></div>')
    sr, ss = (20.3, 77.4) if model == 'globe' else (30.0, 67.6)
    time_ = (f'<div>{field_label("Time of day", clock(hour))}<div style="position:relative;padding-top:16px">'
             f'<div class="slider day" style="--v:{hour/24*100:.1f}%;--sr:{sr}%;--ss:{ss}%"><span class="track"></span><span class="knob"></span></div>'
             f'<span class="mark" style="left:{sr}%;top:-2px">{ico("sunrise","sm")}</span><span class="mark" style="left:{ss}%;top:-2px">{ico("sunset","sm")}</span></div>'
             f'<div style="display:flex;justify-content:space-between;margin-top:2px" class="caption"><span>12 am</span><span>6 am</span><span>12 pm</span><span>6 pm</span><span>12 am</span></div></div>')
    play = (f'<div style="display:flex;gap:8px"><button class="btn ghost" style="flex:1;height:48px">{ico("pause" if playing else "play")}{"Pause" if playing else "Play the day"}</button><button class="btn quiet" style="height:48px">Now</button></div>')
    if labels is None:
        labels = [('Sun', True), ('Place', True), ('Terminator' if model == 'globe' else 'Light radius', True)]
    lab = labels_chips(labels)
    mg = ''
    if view == 'observer':
        mg = (f'<div>{field_label("Magnify sun", f"×{mag}")}{slider(max(0, (mag - 1) / 19 * 100), ticks=(0,))}'
              f'<div class="note" style="margin-top:6px">Display only. The readouts stay true to the model. At ×1 the sun is drawn at its true angular size.</div></div>')
    par = params_acc('sun', model, open_params)
    ph = accordion('What cameras record', photo(ESO, '1 of 4'), open_=photo_open, right='<span class="caption">1 of 4</span>')
    body = f'<div>{s}</div>{model_view(model, view, False, mapstyle, 'quiet', fov, fov_info, fov_focus)}{date}{time_}{play}{lab}{mg}{par}{ph}'
    return f'<aside class="panel" aria-label="Controls">{head("Sunrise and sunset")}<div class="panel-body"{" data-scroll" if scrolled else ""}>{body}</div><div class="panel-foot">{sound_card()}</div></aside>'

def sun_observer(model, h, mag=1, photo_open=False, fov=40.0):
    st = sun_state(model, h)
    if model == 'globe' and abs(h - SUN_H_NOW) < 1e-6 and mag == 1:
        ss, sp, hy = sc.sunset_scene(fov=fov)
    else:
        ss, sp, hy = sc.day_scene(st['alt'], st['az'], st['size'], mag, uid=f'o{model[0]}{int(h*10)}{int(fov)}', lit=st['lit'], pitch=max(6.0, min(st['alt'] - 3.0, 60.0)), fov=fov)
    sub = f'{st["alt"]:.1f}° above the horizon · {st["size"]:.2f}° wide'
    if not st['lit']:
        sub = f'{st["alt"]:.1f}° above the horizon · outside the light radius, so no daylight here (this model)'
    if mag > 1:
        sub += f' · drawn ×{mag}'
    sunmk = f'<div class="vtag" style="left:{sp[0]-14:.0f}px;top:{sp[1]-14:.0f}px"><span class="ring"></span><span class="lbl">Sun<small>{sub}</small></span></div>'
    hud = sun_facts(model, h, observer=True)
    note = (f'<div class="hint" style="left:80px;bottom:28px;max-width:420px">{ico("info","sm")}Sun drawn ×{mag} larger than true size. Display only.</div>' if mag > 1
            else f'<div class="hint" style="left:80px;bottom:28px;max-width:420px">{ico("info","sm")}A fingernail at arm\'s length is about 1° wide. The sun is about half that.</div>')
    compass = hud_compass(st['az'], f'{st["az"]:.0f}° {compass_name(st["az"])}', fov)
    inner = sunmk + model_chip(model, f'looking {compass_name(st["az"])}') + compass + hud + note + sun_panel(model, 'observer', False, photo_open, h, mag=mag, fov=fov)
    return stage(ss, inner, label=f'Sunrise and sunset, observer, {model} model, {clock(h)}')

def build_sun():
    b = cap('1 · Outside view', 'Globe: terminator and sun direction. Flat: the sun circling above the disc and its light radius. Both at 6:21 pm on 14 Dec 2026. The sun is a marker here, not to scale.') + '<div class="row-of">'
    sg, pg = sc.outside_globe_sun(); sf, pf = sc.outside_flat_sun()
    day = '<div class="chip-glass" style="top:24px;left:24px"><span class="key globe"></span>Globe model<small>· what it predicts</small></div>'
    nightday = '<div class="chip-glass" style="top:24px;left:24px"><span class="key flat"></span>Flat model<small>· what it predicts</small></div>'
    hint = f'<div class="hint">{ico("orbit","sm")}<span>Drag to orbit · Scroll to zoom · <kbd>Shift</kbd> + drag to roll · <kbd>R</kbd> resets the view</span></div>'
    b += stage(sg, day + sun_facts('globe') + hint + sun_panel('globe', 'outside', False, False), label='Sunrise and sunset, outside, globe')
    b += stage(sf, nightday + sun_facts('flat') + hint + sun_panel('flat', 'outside', False, False), label='Sunrise and sunset, outside, flat') + '</div>'
    b += cap('2 · Observer view, same moment (6:21 pm)', 'Standing at the pin and looking at the sun. Globe: the sun is 3.2° up and about to set. Flat: the sun is 14.6° up but outside the light radius, so it is dark here. The sun is drawn as an outline.') + '<div class="row-of">'
    b += sun_observer('globe', SUN_H_NOW) + sun_observer('flat', SUN_H_NOW) + '</div>'
    b += cap('3 · Seeing the size change: observer view at 8:00 am, Magnify ×10', 'Each sun is drawn at the angular size its model predicts, then both are magnified ×10 so the difference can be seen. The numbers on the left are true. Slide the time and the flat sun grows toward noon (0.59°) and shrinks toward the edge of the light (0.20°).') + '<div class="row-of">'
    b += sun_observer('globe', 8.0, 10) + sun_observer('flat', 8.0, 10) + '</div>'
    b += cap('4 · Model parameters open (Sunrise and sunset)', 'Only the values that matter in this demo: sun height, sun diameter and light radius. Star trails has its own (dome apex only). Editing one updates the scene live.') + '<div class="row-of">'
    b += stage(sf, nightday + sun_facts('flat') + hint + sun_panel('flat', 'outside', True, False, scrolled=True), label='Parameters open') + '</div>'
    return b

# ---------------------------------------------------------------- title, settings
def title_block(alt):
    return (f'<div class="title-block" style="bottom:140px"><span class="eyebrow fade-in" style="animation-delay:600ms">Two models · One sky</span>'
            f'<h1 class="fade-in" style="animation-delay:0ms">Parallax</h1>'
            f'<p class="fade-in" style="animation-delay:900ms">See what the stars and the sun do from anywhere on Earth, and what each model of the Earth predicts you would see.</p>'
            f'<div class="menu-list fade-in" style="animation-delay:1200ms"><button class="btn primary">Explore the demos</button><button class="btn ghost">Settings</button><button class="btn quiet">Sources and credits</button></div></div>')

def title_frame(which='globe', settings=False, muted=False, support=False, bubble=False):
    sv = art.title_globe() if which == 'globe' else art.title_disc()
    nm = ('Globe model', 'globe') if which == 'globe' else ('Flat model', 'flat')
    snd = ''
    cap_ = f'<div class="alt-dots"><span class="key" style="width:10px;height:10px;border-radius:50%;background:var(--model-{nm[1]})"></span>Showing the {nm[0].lower()}. The view alternates.</div>'
    dlg = settings_dialog(muted) if settings else ''
    credit = title_foot(support)
    out = stage(sv, title_block(which) + snd + cap_ + credit + dlg, label=f'Title screen, {nm[0]}', muted=muted)
    return add_bubble(out, 'above') if bubble else out

def project_credit():
    return '<p class="studio-credit project-credit"><i>A project by</i><b>Kyle Davis</b></p>'

def studio_credit(extra=''):
    return f'<p class="studio-credit{extra}"><i>A</i><b>Serious Goose Media</b><i>app</i></p>'

def support_slot(on=False):
    """Reserved link for a future 'Support the project' page. Hidden until Kyle confirms the platform; takes no space while hidden."""
    return f'<a class="support-link" href="#"{"" if on else " hidden"}>Support the project</a>'

def title_foot(support=False):
    return (f'<div class="title-foot fade-in" style="animation-delay:1800ms"><div class="credit-stack">{project_credit()}{studio_credit()}</div>{support_slot(support)}</div>')

def settings_dialog(muted=False):
    def row(icon, label, v, val):
        return f'<div style="{"opacity:.5" if muted else ""}"><div class="field-label"><span class="eyebrow" style="display:flex;gap:8px;align-items:center">{ico(icon,"sm")}{label}</span><span class="num">{val}</span></div>{slider(v)}</div>'
    off_note = ('<div class="note" style="margin-top:-12px">Sound is off. Your levels are kept. Press <kbd>M</kbd> or the speaker, bottom left, to turn it back on.</div>' if muted else '')
    body = (row('music', 'Music', 40, '40') + row('volume-2', 'Effects', 65, '65') + off_note +
            f'<div>{field_label("Motion")}{seg([("full","Full",None,""),("red","Reduced",None,"")], "full", "Motion")}<div class="note" style="margin-top:6px">Reduced replaces camera flights and morphs with short fades. It follows your system setting by default.</div></div>'
            f'<div>{field_label("Quality")}{seg([("auto","Auto",None,""),("hi","High",None,""),("bal","Balanced",None,""),("lo","Low",None,"")], "auto", "Quality")}<div class="note" style="margin-top:6px">Auto lowers the star count and detail if the view gets choppy.</div></div>')
    return (f'<div style="position:absolute;z-index:6;inset:0;background:rgba(7,9,13,.5)"></div><section class="panel" style="position:absolute;z-index:7;left:50%;top:50%;transform:translate(-50%,-50%);right:auto;bottom:auto;width:480px;height:auto" aria-label="Settings">'
            f'<div class="panel-head"><h1 style="font-size:32px">Settings</h1><button class="bead" aria-label="Close">{ico("x")}</button></div><div class="panel-body" style="gap:24px;padding-bottom:16px">{body}</div>'
            f'<div class="panel-foot" style="display:flex;justify-content:space-between;align-items:center"><button class="btn quiet">Reset</button><button class="btn primary">Done</button></div></section>')

def build_title():
    b = cap('1 · Title screen, Globe hero', 'A slow orbit. Wordmark first, then the line, then the menu (staggered fade-in below). First visit: the sound bead shows muted from the first frame.') + '<div class="row-of">' + title_frame('globe', muted=True) + '</div>'
    b += cap('2 · Title screen, Flat hero', 'The hero alternates between the two models, with a plain caption naming which one is showing. Same layout.') + '<div class="row-of">' + title_frame('disc', muted=True) + '</div>'
    b += cap('3 · Settings', 'Music, effects, motion, quality. Opens over any screen.') + '<div class="row-of">' + title_frame('globe', settings=True) + '</div>'
    b += cap('4 · The "Support the project" slot, switched on', 'Not part of the live design. This is how the title screen looks once Kyle confirms a platform and the link is switched on. Until then the link is hidden and the screen is exactly frame 1: nothing shifts when it appears.') + '<div class="row-of">' + title_frame('globe', support=True, muted=True) + '</div>'
    tl = [('0 ms', 'Hero already orbiting (camera drifts 4° per second, never stops)'), ('0 ms', 'Wordmark fades up (900 ms, ease-out)'), ('600 ms', 'Eyebrow line'), ('900 ms', 'Supporting line'), ('1,200 ms', 'Menu buttons (primary, then ghost, then quiet, 90 ms apart)'), ('4,000 ms', 'Hero swaps to the other model: 1.2 s cross-fade, then continues orbiting (first load picks at random)')]
    b += spec('Title screen: build notes', [(t, d) for t, d in tl] + [
        ('One primary action', '"Explore the demos". Settings is ghost, "Sources and credits" is quiet. No other filled button on this screen.'),
        ('Why a serif wordmark', 'Instrument Serif at 144 px, tracking -0.03em, line-height 0.92. The only place the display size is used.'),
        ('Reduced motion', 'No orbit drift (static hero), no fade-up translation: all items fade in over 120 ms, no stagger.'),
        ('Score', 'Sound is off until the visitor turns it on with the speaker bead (bottom left, every screen). "Explore the demos" does nothing to sound. Unmuting plays the Main Title on the title and menu; see Mute for every case.'),
        ('Hero caption', 'Bottom right: "Showing the globe model. The view alternates." It names the model without picking one.'),
        ('Safe area', 'Text block sits on a 96 px margin and a left-to-right dark wash (78% to 0%) so ivory text stays above 10:1 against the globe. With the two-line credit the block\'s bottom edge is 140 px from the bottom (was 96), which leaves about 58 px between the buttons and the credit, room for the first-visit sound prompt (see Mute).')])
    return b

def build_menu():
    def frame(hover=None):
        sv, cam, anc = sky.observer_svg('globe', LAT, LON, 180, 22, 'mn')
        ss, sp, hy = sc.sunset_scene(uid='mn2')
        mv, _ = ms.lockon_scene('globe', 1.0, labels=(), fov=40, mag=9, cx=720)
        fs_ = fl.menu_scene()
        w = {None: (360, 360, 360, 360), 0: (480, 320, 320, 320), 1: (320, 480, 320, 320), 2: (320, 320, 480, 320), 3: (320, 320, 320, 480)}[hover]
        data = [(sv, 'Demo 1', 'Star trails', 'Watch the sky turn above any place on Earth. Compare what each model predicts with what cameras record.', 'Open star trails'),
                (ss, 'Demo 2', 'Sunrise and sunset', 'Scrub through the day. See the sun\'s height, direction and size from where you stand.', 'Open sunrise and sunset'),
                (mv, 'Demo 3', 'The Moon\'s face', 'Travel between two cities and keep your eye on the Moon. Watch its face turn.', 'Open the Moon\'s face'),
                (fs_, 'Demo 4', 'Flight paths', 'Pick a flight and see its route on the globe and on the flat disc. Compare distance and time.', 'Open flight paths')]
        halves = ''; x = 0
        for i, ((svg_, eb, h2, p_, btn), wi) in enumerate(zip(data, w)):
            prim = (hover == i) or (hover is None and i == 0)
            halves += f'<div class="half" style="left:{x}px;width:{wi}px">{svg_}<div class="shade"></div><div class="copy" style="left:{32 if wi < 400 else 48}px;right:{32 if wi < 400 else 48}px"><span class="eyebrow">{eb}</span><h2>{h2}</h2><p>{p_}</p><button class="btn {"primary" if prim else "ghost"}">{btn}</button></div></div>'
            x += wi
        dividers = ''.join(f'<div class="divider-v" style="left:{sum(w[:i+1])}px"></div>' for i in range(3))
        top = (f'<div class="upnext"><button class="btn quiet over-art">{ico("arrow-left")}Title</button><ul class="later" aria-label="Planned demos"><li>Polaris and latitude</li><li>Midnight sun</li><li>Horizon drop</li></ul></div>')
        return stage(halves + dividers + top, label='Demo menu')
    b = cap('1 · Demo menu, four demos', 'Four full-height panels instead of a card grid, each 360 px wide. The one primary button sits on the demo the cursor is over (or the first one by default).') + '<div class="row-of">' + frame() + '</div>'
    b += cap('2 · Hover on the fourth demo', 'The hovered panel widens to 480 px over 320 ms and the others narrow to 320 px; its button becomes primary and the others go ghost.') + '<div class="row-of">' + frame(3) + '</div>'
    b += spec('Demo menu: build notes', [
        ('Registry', 'Panels are generated from the module registry (title, one-line description, preview scene). Adding a demo adds a panel. Up to four demos fit as a horizontal strip of tall panels with the same hover widening; past four, the strip scrolls sideways.'),
        ('"Planned demos"', 'A quiet text list top right: sets expectation without fake cards. Remove when the registry has more entries.'),
        ('Preview art', 'In the app each panel shows that demo\'s own live scene (low-res, paused) behind the shade. The mock-ups use the same frames as the demos: the Moon panel uses the observer lock-on view at Sydney.'),
        ('Copy', 'Plain verbs, no hype. Each description says what you can do, in one sentence of 12 words or fewer plus one more.'),
        ('Keyboard', 'Tab moves between the three buttons and the back button; Enter opens. Visible solid focus ring.'),
        ('Narrow screens', 'Below 900 px the panels stack as three full-width rows, each 33% of the height, with the same copy.')])
    return b

# ---------------------------------------------------------------- components page
def swatch(name, var, note, dark=False):
    return f'<div style="width:150px"><div style="height:64px;border-radius:12px;background:var({var});border:1px solid var(--line-2)"></div><div style="font-weight:600;font-size:14px;margin-top:6px">{name}</div><div class="caption">{note}</div></div>'

def build_components():
    sw = ''.join([swatch('Ink 950', '--ink-950', '#07090D · space'), swatch('Ink 900', '--ink-900', '#0C0F16 · panel base'), swatch('Ink 800', '--ink-800', '#131824'), swatch('Ivory 100', '--ivory-100', '#F3EEE2 · text, primary'),
                  swatch('Ivory 300', '--ivory-300', '#C4BFB2 · secondary text'), swatch('Ivory 500', '--ivory-500', '#9A9689 · decorative only'), swatch('Steel', '--model-globe', '#8DB6DD · Globe'), swatch('Clay', '--model-flat', '#E39A68 · Flat'), swatch('Sun', '--sun', '#F2C56E · the sun')])
    b = cap('Colour: ivory on ink, colour only for meaning') + f'<div class="row-of">{sw}</div>'
    contrast = [('Ivory 100 on the glass panel', 'space 16.7 · noon sky 10.5 · pure white 8.4'), ('Ivory 300 on the glass panel', 'space 10.5 · noon sky 6.6 · pure white 5.3'), ('Steel on the glass panel (markers, never body text)', 'space 9.1 · pure white 4.6'), ('Clay on the glass panel (markers, never body text)', 'space 8.4 · pure white 4.2'), ('Sun on the glass panel', 'space 12.0 · pure white 6.0'), ('Ink on ivory (primary button)', '16.6'), ('Ivory 100 on title screen', '17.2'), ('Ivory 300 on title screen', '10.9'), ('Ivory 500 on the glass panel (decorative only)', 'space 6.5 · noon sky 4.1 · pure white 3.3')]
    b += cap('Contrast, measured', 'Panel fill is rgba(12,15,22,0.78). "Pure white" is the worst case: a plain white scene behind the glass, which no scene actually produces.')
    b += '<div class="spec" style="margin-top:0"><table><tr><th>Pair</th><th>Ratio (WCAG, need 4.5 for text, 3 for controls)</th></tr>' + ''.join(f'<tr><td style="width:340px">{a}</td><td>{c}</td></tr>' for a, c in contrast) + '</table></div>'
    typ = ''.join(f'<div style="display:flex;align-items:baseline;gap:24px;padding:12px 0;border-top:1px solid var(--line-1)"><div style="width:260px" class="caption">{n}</div><div style="{s}">{t}</div></div>' for n, s, t in [
        ('Display · Instrument Serif 144/0.92, -0.03em', 'font:400 96px/0.95 var(--font-display);letter-spacing:-0.03em', 'Parallax'), ('H1 · 56/1.05', 'font:400 56px/1.05 var(--font-display);letter-spacing:-0.02em', 'Sunrise and sunset'),
        ('H2 · 32/1.15 (panel titles use 26)', 'font:var(--t-h2)', 'What cameras record'), ('H3 · Geist 600 18/1.3', 'font:var(--t-h3)', 'Model parameters'),
        ('Body · Geist 400 16/1.55', 'font:var(--t-body);max-width:60ch', 'Stars appear to circle a point in the sky. Where that point sits depends on where you stand.'), ('Label · Geist 500 14', 'font:var(--t-label)', 'Start trails'),
        ('Eyebrow · 13, +0.12em, caps', 'font:var(--t-eyebrow);letter-spacing:.12em;text-transform:uppercase;color:var(--ivory-300)', 'Model'), ('Readout · Geist 600 20, tabular', 'font:600 20px/1.15 var(--font-ui);font-variant-numeric:tabular-nums', '24.5° · 181° S · 1 h 40 m'), ('Caption · 13/1.45', 'font:var(--t-caption);color:var(--ivory-300)', 'Gemini Observatory / NOIRLab · CC BY 4.0')])
    b += cap('Type', 'Two families only: Instrument Serif for display and titles, Geist for everything else (tabular numbers for every readout).') + f'<div class="spec" style="margin-top:0;padding-top:8px">{typ}</div>'
    # component states on a plausible backdrop
    sv = f'<svg class="scene" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice"><rect width="1440" height="900" fill="#0B1626"/><circle cx="260" cy="260" r="300" fill="#1F3A63"/><circle cx="900" cy="560" r="360" fill="#5E7694"/></svg>'
    def st(inner, w=340): return f'<div style="width:{w}px;padding:16px;border-radius:24px;background:var(--glass-fill);border:var(--glass-rim);box-shadow:var(--glass-shadow);display:flex;flex-direction:column;gap:16px">{inner}</div>'
    comp = ''
    comp += lab('Buttons', st('<button class="btn primary wide">Explore the demos</button><button class="btn ghost wide">Start trails</button><button class="btn quiet">Reset</button><div style="display:flex;gap:8px;align-items:center"><button class="bead">' + ico('search') + '</button><button class="bead on">' + ico('eye') + '</button><button class="bead">' + ico('volume-2') + '</button></div>'))
    comp += lab('Segmented, sliding pill', st(f'{field_label("Model")}{seg([("globe","Globe",None,"globe"),("flat","Flat",None,"flat")],"globe","m")}{seg([("globe","Globe",None,"globe"),("flat","Flat",None,"flat")],"flat","m")}{field_label("View")}{seg([("o","Outside","orbit",""),("b","Observer","eye","")],"b","v")}{field_label("Model, compare")}{seg([("globe","Globe",None,"globe"),("flat","Flat",None,"flat"),("both","Both","columns-2","")],"both","m")}'))
    comp += lab('Sliders and chips', st(f'{field_label("Speed","1 hour per second")}{slider(46,ticks=(0,25,50,75,100))}{field_label("Stars shown","about 1,400")}{slider(62)}{chips([("Polaris",True),("Sigma Octantis",False),("Southern Cross",True)])}'))
    comp += lab('Search states', st(f'{search()}{search("Hervey", focus=True)}{results([("Hervey Bay","Queensland, Australia","25.3° S"),("Hervey","Victoria, Australia","37.6° S")])}'))
    comp += lab('Look bar (observer view, bottom centre of the scene)', '<div style="position:relative;height:72px;width:420px">' + look_bar('S').replace('left:542px', 'left:50%') + '</div>')
    comp += lab('Readout card', f'<div class="hud-card" style="position:static;width:300px">{readout([("Facing", "181° <small>S</small>"), ("Altitude", "22°"), ("Exposure", "1 h 40 m")])}</div>')
    b += cap('Components', 'On a deliberately bright backdrop to show the glass holds contrast.') + f'<div class="stage" style="height:auto;width:1440px;padding:32px;background:#0B1626">{sv}<div class="row-of" style="position:relative;z-index:2;gap:32px">{comp}</div></div>'
    # fallbacks
    fb = f'<div class="stage" style="height:auto;padding:32px;background:#E6EBF2;width:1440px"><div class="row-of" style="gap:32px">'
    fb += lab('Glass over a white scene (worst case)', f'<div style="width:340px;padding:16px;border-radius:24px;background:var(--glass-fill);backdrop-filter:var(--glass-blur);border:var(--glass-rim);box-shadow:var(--glass-shadow);display:flex;flex-direction:column;gap:12px"><div class="eyebrow">Model</div>{seg([("globe","Globe",None,"globe"),("flat","Flat",None,"flat")],"globe","m")}<div class="note">Secondary text stays above 5:1 even here.</div></div>').replace('color:var(--ivory-100);font-weight:600','color:#1d1b1c;font-weight:600')
    fb += lab('Reduced transparency / no backdrop-filter', f'<div style="width:340px;padding:16px;border-radius:24px;background:var(--glass-fill-solid);border:var(--glass-rim);display:flex;flex-direction:column;gap:12px"><div class="eyebrow">Model</div>{seg([("globe","Globe",None,"globe"),("flat","Flat",None,"flat")],"globe","m")}<div class="note">94% opaque, no blur. Same layout.</div></div>').replace('color:var(--ivory-100);font-weight:600','color:#1d1b1c;font-weight:600')
    fb += lab('Keyboard focus ring', f'<div style="width:340px;padding:16px;border-radius:24px;background:var(--glass-fill-solid);display:flex;gap:12px"><button class="btn ghost" style="outline:2px solid #fff;outline-offset:2px">Start trails</button><button class="bead" style="outline:2px solid #fff;outline-offset:2px">{ico("eye")}</button></div>').replace('color:var(--ivory-100);font-weight:600','color:#1d1b1c;font-weight:600')
    fb += '</div></div>'
    b += cap('Fallbacks', 'Reduced transparency, no backdrop-filter, worst-case bright scene, and the focus ring.') + fb
    b += spec('Panel: anatomy and rules', [
        ('Zones', 'Header (back, demo title, collapse) · search · model and view · demo controls · "What cameras record" · sound. Header and sound are pinned; the middle scrolls (thin scrollbar) when it has to. At 1440×900 both demo panels fit with the photo open. Readouts and the look-direction bar live in the scene (HUD), not the panel, to keep the panel short.'),
        ('Width', '340 px expanded (the design doc suggests 260-280, but the labels, readouts and photo card need the room); 72 px collapsed as a rail of 44 px beads. 16 px margin from the window edge. Mirrored to the right.'),
        ('Collapse', 'Width morph 320 ms, cubic-bezier(0.22, 1, 0.36, 1). Labels fade out first (100 ms) and in after the width settles (60 ms delay). Clicking a bead expands the panel and scrolls to that section.'),
        ('Sliding pill', 'One absolutely positioned pill per segmented control, <code>transform: translateX(i × 100%)</code>, 320 ms ease-out. Active text is ink on ivory.'),
        ('Why ink-heavy glass', 'The design doc\'s 8% white fill fails 4.5:1 over bright scenes (sunset sky, day side of the globe). Fill is rgba(12,15,22,0.78) with a 28 px blur, the specular sheen and rim kept. The doc\'s own §5 scrim rule, applied inside the fill.'),
        ('Model colours', 'Steel (Globe) and clay (Flat) appear as a 9 px dot beside the model name, on the HUD chip, on observer-pole markers, and as the hairline on each model\'s outer rim. Never as large fills; never red/green; the two have matched luminance (0.44 and 0.40) so neither looks like the "good" one.'),
        ('Icons', 'Lucide (ISC licence), 24 px grid, 1.75 stroke, rounded caps, used at 20 px. No emoji anywhere.'),
        ('Targets', '44 px minimum (beads 44, controls 44, chips 34 with 8 px gaps).'),
        ('Tools', 'No Hallmark, Astryx, 21st.dev, Hairline or Unslop connection exists on this team, so none was used. I followed their written rules: the slop blacklist, 8pt grid, 60-30-10, one primary action, and the nine Unslop passes by hand (see README).')])
    return b

# ---------------------------------------------------------------- motion page
def morph_svg():
    frames = []
    for k, lab_ in ((1.0, 'Globe'), (0.6, ''), (0.25, ''), (0.0, 'Flat')):
        pts_r = []
        s = 44.0
        for i in range(0, 61):
            t = math.pi * i / 60
            if k == 0: x, y = t, 0
            else: x, y = math.sin(k * t) / k, (1 - math.cos(k * t)) / k
            pts_r.append((x * s, y * s))
        w = 340; ox = w / 2; oy = 80
        path_r = 'M' + 'L'.join(f'{ox+x:.1f},{oy+y:.1f}' for x, y in pts_r)
        path_l = 'M' + 'L'.join(f'{ox-x:.1f},{oy+y:.1f}' for x, y in pts_r)
        end = pts_r[-1]
        col = 'var(--model-globe)' if k == 1 else ('var(--model-flat)' if k == 0 else 'var(--ivory-100)')
        frames.append(f'<svg viewBox="0 0 {w} 230" width="{w}" height="230" style="background:rgba(243,238,226,.04);border-radius:16px"><path d="{path_l}" fill="none" stroke="{col}" stroke-width="2"/><path d="{path_r}" fill="none" stroke="{col}" stroke-width="2"/>'
                      f'<circle cx="{ox}" cy="{oy}" r="5" fill="#F3EEE2"/><circle cx="{ox+end[0]:.1f}" cy="{oy+end[1]:.1f}" r="4" fill="#F3EEE2" opacity=".7"/><circle cx="{ox-end[0]:.1f}" cy="{oy+end[1]:.1f}" r="4" fill="#F3EEE2" opacity=".7"/>'
                      f'<text x="{ox+8}" y="{oy-10}" fill="#C4BFB2" font-size="13" font-family="Geist,sans-serif">north pole</text><text x="170" y="214" text-anchor="middle" fill="#C4BFB2" font-size="13" font-family="Geist,sans-serif">{"curvature " + format(k, ".2f") + (" · " + lab_ if lab_ else "")}</text>'
                      f'<text x="{ox+end[0]+ (-4 if 0<k<0.99 else 0):.1f}" y="{oy+end[1]+22:.1f}" fill="#C4BFB2" font-size="12" font-family="Geist,sans-serif" text-anchor="{"end" if 0<k<0.99 else "middle"}">{"rim = south pole" if k > 0.99 else ("rim" if k > 0 else "rim (Antarctica)")}</text></svg>')
    return frames

def flyto_svg():
    w, h = 520, 200
    pts = []
    for i in range(0, 101):
        t = i / 100
        e = 0.5 - 0.5 * math.cos(math.pi * t)       # ease in-out
        alt = 1 - (1 - 4 * (e - 0.5) ** 2) * 0.0     # placeholder
        # camera distance: rises (ease-out) then falls (ease-in): sin bump on top of base lerp
        base = 1.0 + (0.45 - 1.0) * e
        bump = 1.1 * math.sin(math.pi * e) ** 1.2
        pts.append((40 + t * 440, 170 - (base + bump) * 60))
    path = 'M' + 'L'.join(f'{x:.1f},{y:.1f}' for x, y in pts)
    return (f'<svg viewBox="0 0 {w} {h}" width="{w}" height="{h}" style="background:rgba(243,238,226,.04);border-radius:16px"><path d="M40,20L40,170L480,170" stroke="rgba(243,238,226,.4)" fill="none"/><path d="{path}" stroke="#F3EEE2" stroke-width="2" fill="none"/>'
            f'<circle cx="{pts[0][0]}" cy="{pts[0][1]:.0f}" r="4" fill="#F3EEE2"/><circle cx="{pts[-1][0]}" cy="{pts[-1][1]:.0f}" r="4" fill="#F3EEE2"/>'
            f'<text x="44" y="16" fill="#C4BFB2" font-size="12" font-family="Geist,sans-serif">camera distance</text><text x="480" y="188" text-anchor="end" fill="#C4BFB2" font-size="12" font-family="Geist,sans-serif">time</text>'
            f'<text x="{pts[0][0]+8}" y="{pts[0][1]-8:.0f}" fill="#C4BFB2" font-size="12" font-family="Geist,sans-serif">start</text><text x="{pts[-1][0]-8}" y="{pts[-1][1]-10:.0f}" text-anchor="end" fill="#C4BFB2" font-size="12" font-family="Geist,sans-serif">arrive</text><text x="260" y="40" text-anchor="middle" fill="#C4BFB2" font-size="12" font-family="Geist,sans-serif">pull out · glide · settle in</text></svg>')

def build_motion():
    fr = ''.join(f'<div>{f}</div>' for f in morph_svg())
    b = cap('Globe to Flat: the morph', 'One meridian, drawn as the model opens like an umbrella. Arc length from the north pole to the rim is constant (azimuthal equidistant), so every point keeps its latitude and longitude and only the curvature changes.') + f'<div class="row-of">{fr}</div>'
    b += cap('Fly-to to a new place', 'Pull out, glide, settle in. One ease-in-out per leg.') + f'<div class="row-of">{flyto_svg()}</div>'
    b += spec('Motion spec', [
        ('Morph', '1,400 ms, cubic-bezier(0.65, 0, 0.35, 1). The camera pulls back 15% during the morph so the shape change stays in frame. Observer pin, labels and sight lines ride the surface. The model chip cross-fades its dot (steel to clay) over 300 ms at the midpoint.'),
        ('Fly-to', 'Duration = 1.6 s + 0.5 s per 1,000 km of surface distance, capped at 3.4 s. Phases: pull out (first 30%), glide (middle 40%, great-circle on the globe, straight line on the disc), settle in (last 30%). Orbit camera keeps the pin framed in the area left of the panel, not the window centre.'),
        ('Outside to Observer', '900 ms. Camera descends to the pin, the horizon tilts into place, the sky shell fades in. Reverse on the way out.'),
        ('Panel', 'Width 320 ms ease-out spring-like curve; pill slide 320 ms; label reveal 60 ms delay, translateX(-6px to 0).'),
        ('Hover and press', '150 to 250 ms ease-out. Primary button lifts 1 px on hover.'),
        ('Trails', 'Trails draw as the sky turns; speed slider sets hours per second (0.1 to 6). Stop freezes; Start continues, never restarts. Trails fade out over 400 ms on reset.'),
        ('Reduced motion', 'No camera flights or morphs: 120 ms cross-fades between states. Trails jump to the exposure length chosen with a "Show full exposure" action instead of animating. No auto-orbit on the title.'),
        ('Budget', 'Nothing animates layout properties; only transform and opacity. Backdrop blur is capped at 28 px and the panel is one element (never stacked blurs).')])
    return b

# ---------------------------------------------------------------- responsive
def build_responsive():
    # tablet: panel 300 wide, observer HUD smaller; phone: bottom sheet
    sv = art.title_globe(820, 1100, 330, 410, 700, 'rt')
    # tablet outside scene reuse globe stars scene cropped
    gs, _ = sc.outside_globe_stars(R=200, cx=270, cy=500, W_=820, H_=900, uid='tab', compact=True)
    gs_phone = gs
    tab_panel = stars_panel('globe', 'outside', False).replace('width:var(--panel-w-expanded)', 'x').replace('<aside class="panel"', '<aside class="panel" style="width:300px"')
    tablet = stage(gs.replace('xMidYMid slice','xMinYMid slice'), tab_panel + model_chip('globe', 'what it predicts'), 'tablet', 'Tablet')
    tablet = tablet.replace('class="stage tablet"', 'class="stage tablet" style="height:900px"')
    # phone: sheet
    ph_scene = art.title_globe(390, 844, 150, 195, 330, 'pp') if False else gs
    sheet_peek = (f'<div class="panel" style="left:8px;right:8px;top:auto;bottom:8px;width:auto;height:120px;border-radius:24px 24px 20px 20px"><div style="height:20px;display:flex;justify-content:center;padding-top:8px"><span style="width:36px;height:4px;border-radius:2px;background:var(--line-3)"></span></div>'
                  f'<div style="padding:8px 16px 16px;display:flex;flex-direction:column;gap:10px"><div style="display:flex;gap:8px"><div style="flex:1">{seg([("globe","Globe",None,"globe"),("flat","Flat",None,"flat")],"globe","Model")}</div></div><div style="display:flex;gap:8px"><div style="flex:1">{seg([("o","Outside","orbit",""),("b","Observer","eye","")],"o","View")}</div></div></div></div>')
    phone1 = f'<div class="stage phone"><div style="position:absolute;inset:0;overflow:hidden">{art.svg(390, 844, sc.space_bg(5) if False else "", "", "scene", "")}</div>' 
    # simple phone scene: globe centred high
    view_ = __import__('geo').Ortho(148, -12, 150, 195, 300, roll=-8)
    gd, gb = art.globe_group(view_, 'ph', None, lit=(-0.55, -0.6))
    pscene = art.svg(390, 844, f'<rect width="390" height="844" fill="#07090D"/>{art.starfield(390, 844, 120, 3)}{gb}', gd, 'scene', 'Globe')
    topbar = f'<div class="chip-glass" style="top:16px;left:16px"><span class="key globe"></span>Globe model</div><button class="bead" style="position:absolute;z-index:4;right:16px;top:12px" aria-label="Back to demos">{ico("arrow-left")}</button>'
    p_peek = stage(pscene, topbar + sheet_peek, 'phone', 'Phone, sheet peeking')
    full_sheet = (f'<div class="panel" style="left:0;right:0;top:140px;bottom:0;width:auto;border-radius:28px 28px 0 0"><div style="height:20px;display:flex;justify-content:center;padding-top:8px;flex:none"><span style="width:36px;height:4px;border-radius:2px;background:var(--line-3)"></span></div>'
                  f'<div class="panel-head" style="padding-top:4px"><h1>Star trails</h1><button class="bead" aria-label="Collapse">{ico("chevron-down")}</button></div><div class="panel-body">'
                  f'<div>{search("Hervey Bay, Australia")}{quick_picks("Hervey Bay", False)}</div>{model_view("globe","outside")}<div class="section"><button class="btn ghost wide">{ico("play")}Start trails</button><div>{field_label("Speed","1 hour per second")}{slider(46)}</div><div>{field_label("Stars shown","about 1,400")}{slider(62)}</div></div>{accordion("What cameras record", photo(GEMINI), open_=False)}</div></div>')
    p_open = stage(pscene, topbar + full_sheet, 'phone', 'Phone, sheet open')
    global RESP_FRAMES
    RESP_FRAMES = (tablet, p_peek, p_open)
    b = cap('Tablet (820 px)', 'Same panel, 300 px wide. HUD cards shrink; the compass tape narrows to 420 px.') + f'<div class="row-of">{tablet}</div>'
    b += cap('Phone (390 px)', 'Simplified: the panel becomes a bottom sheet with three snap heights (peek, half, full). Model and View stay in the peek. Observer view hides the altitude ruler.') + f'<div class="row-of">{p_peek}{p_open}</div>'
    b += spec('Responsive rules', [
        ('Breakpoints', '≥1200 desktop (340 px panel). 700-1199 tablet (300 px panel, collapsible). <700 phone (bottom sheet).'),
        ('Phone sheet', 'Peek 120 px: Model and View. Half: place search + demo controls. Full: everything. Drag the handle or tap it; the 3D view stays interactive above the sheet.'),
        ('Phone simplifications', 'Look presets become a single "Look" button that cycles N, E, S, W, Up. The compass tape is 280 px. Readouts collapse to one line. Photos open full screen.'),
        ('Touch', 'Same targets (44 px). Drag to look, pinch to zoom, two-finger drag disabled.')])
    return b

# ---------------------------------------------------------------- map style: line art / satellite
def map_states():
    def st(inner, w=340): return f'<div style="width:{w}px;padding:16px;border-radius:24px;background:var(--glass-fill);border:var(--glass-rim);box-shadow:var(--glass-shadow);display:flex;flex-direction:column;gap:16px">{inner}</div>'
    def block(state):
        return st(f'<div style="display:flex;flex-direction:column;gap:8px">{seg([("globe","Globe",None,"globe"),("flat","Flat",None,"flat")],"globe","Model")}{seg([("outside","Outside","orbit",""),("observer","Observer","eye","")],"outside","View")}</div>' + map_row(state))
    obs = st(f'<div style="display:flex;flex-direction:column;gap:8px">{seg([("globe","Globe",None,"globe"),("flat","Flat",None,"flat")],"globe","Model")}{seg([("outside","Outside","orbit",""),("observer","Observer","eye","")],"observer","View")}</div><div class="note">The Map control is hidden in Observer view: the observer sees the sky, not the map.</div>')
    s = ''
    s += lab('Line art (default)', block('line'))
    s += lab('Satellite on', block('sat'))
    s += lab('Loading the first time', block('loading'))
    s += lab('Failed to load', block('error'))
    s += lab('Observer view (control hidden)', obs)
    return s

def build_map():
    sgs, _ = sc.outside_globe_sun(sat=True); sfs, _ = sc.outside_flat_sun(sat=True)
    day = '<div class="chip-glass" style="top:24px;left:24px"><span class="key globe"></span>Globe model<small>· what it predicts</small></div>'
    nightday = '<div class="chip-glass" style="top:24px;left:24px"><span class="key flat"></span>Flat model<small>· what it predicts</small></div>'
    hint = f'<div class="hint">{ico("orbit","sm")}<span>Drag to orbit · Scroll to zoom · <kbd>Shift</kbd> + drag to roll · <kbd>R</kbd> resets the view</span></div>'
    b = cap('1 · Sunrise and sunset, Satellite', 'Same view as the line art, same time (6:21 pm, 14 Dec). The globe has a day side and a night side with a soft terminator. The flat disc is lit inside the light radius and dark outside it.') + '<div class="row-of">'
    b += stage(sgs, day + sun_facts('globe') + hint + sun_panel('globe', 'outside', False, False, mapstyle='sat'), label='Sunrise and sunset, outside, globe, satellite')
    b += stage(sfs, nightday + sun_facts('flat') + hint + sun_panel('flat', 'outside', False, False, mapstyle='sat'), label='Sunrise and sunset, outside, flat, satellite') + '</div>'
    b += cap('2 · Star trails, Satellite', 'No day and night here: the whole map is lit evenly from the upper left, so the continents are easy to find. The graticule (30°) stays on.') + '<div class="row-of">'
    b += outside_stars('globe', mapstyle='sat') + outside_stars('flat', mapstyle='sat') + '</div>'
    b += cap('3 · The control, in every state', 'Map sits under Model and View, in the Outside view only. Default is Line art.') + '<div class="row-of" style="align-items:flex-start;gap:24px">' + map_states() + '</div>'
    b += spec('Map style: Line art or Satellite', [
        ('Where it sits', 'A segmented control labelled "Map" in the panel, directly under the Model and View switches, with "Line art" and "Satellite" (two options, one sliding pill like the others). It appears only in the Outside view, because the observer sees the sky and not the map; in Observer view the row is removed and the panel closes up. Arjun suggested "under Model"; this is the same block, just below View so that switching View never makes the Map row jump above it.'),
        ('Default and memory', 'Line art is the default on first visit and stays the title-screen look. The choice is remembered on this device (with the other settings) and applies to both demos and both models.'),
        ('Loading', 'Satellite is fetched the first time it is picked (about 1 MB, never at page load). While it loads: the pill moves at once, the map stays on line art, a 2 px progress hairline appears under the control with "Loading the satellite map, about 1 MB. Line art stays until it is ready.", then the map cross-fades over 400 ms (120 ms in reduced motion). After the first load it is cached and the switch is instant.'),
        ('If it fails', 'The pill snaps back to Line art and the note under the control says "The satellite map didn\'t load, so this is still line art." with a quiet "Try again" button. No dialog, no toast.'),
        ('Texture', 'One equirectangular image feeds both the globe and the disc (the disc samples it with the same azimuthal-equidistant mapping as the line art), so the Globe/Flat morph needs no second asset. 4096×2048 JPEG, about 1 MB. The mock-ups here use NASA Visible Earth "Blue Marble: Land Surface, Shallow Water and Shaded Topography" at 3840×1920 (public domain, via Wikimedia Commons). The texture has no clouds.'),
        ('Real colours, nothing restyled', 'The imagery is shown as it is: no tint and no colour grading. Only light is added: day side at full brightness, a faint darkening toward the limb, a hairline steel rim on the globe.'),
        ('Night side (globe)', 'Not black. The unlit hemisphere keeps the continents readable at about 15% brightness with a blue-ink tint (#050810 base), so the viewer can still find Hervey Bay. The terminator is a soft edge about 14° wide (smoothstep over the dot product of the surface normal with the sun direction, from -0.10 to +0.14), with a barely-there warm band at the crossover. No city lights (the texture has none).'),
        ('Unlit area (flat disc)', 'Outside the light radius the disc is darkened to about 22% brightness with the same ink tint, so the Americas and the Southern Ocean are still legible. The edge of the light is the same dashed amber ring as in line art (1.6 px, 6/5 dash) on a crisp 3% soft edge, not a gradient, because the model states it as a circle.'),
        ('Graticule', 'Stays on over Satellite so the two views share the same lines: every 30° of latitude and longitude. Drawn twice: a 2.2 px ink line at 30% under a 0.9 px ivory line at 38%, which keeps it legible over snow and desert and still quiet over the ocean. The line art keeps its 7% ivory graticule.'),
        ('Labels and markers', 'Pills, pin and arrows are unchanged: the glass pill (78% ink) keeps its text above 8:1 even over a plain white backdrop, so it holds over snow and desert. The pin already has an ink outline. Build note: where an amber line or arrow crosses bright land (Sahara, Antarctica), give it a 2 px ink under-stroke; the mock-ups do not apply this.'),
        ('Atmosphere', 'A hairline steel ring at 45% on the limb and a second at 16% just outside it, as in line art. No glow.'),
        ('Credit', 'Visible where it is used: a 12 px line under the Map control when Satellite is on ("Imagery: NASA Blue Marble, public domain."), and the full credit on the Credits page (see Pages): NASA Earth Observatory, Visible Earth, Reto Stöckli, with the file link.'),
        ('Budget', 'One decoded 4096×2048 texture is about 45 MB of GPU memory with mipmaps. Use mipmaps and anisotropy 4. Optional: on the Low quality setting, ask for a 2048×1024 version. Line art uses no texture memory.'),
        ('Accessibility', 'The control is a labelled group with two pressed buttons. Both maps carry the same alt text for the scene. Reduced motion: no cross-fade, the swap is a 120 ms fade.')])
    return b

# ---------------------------------------------------------------- Demo 3: the Moon's face
def st_card(inner, w=340):
    return f'<div style="width:{w}px;padding:16px;border-radius:24px;background:var(--glass-fill);border:var(--glass-rim);box-shadow:var(--glass-shadow);display:flex;flex-direction:column;gap:16px">{inner}</div>'

def moon_tile(model, face, t, size=150):
    st = ms.state(model, t, face)
    href = ms.moon_href(model, t, face, size * 2, tag_='s')
    th = math.radians(st['theta']); r = size / 2 - 2; c = size / 2 + 9
    colv = '#8DB6DD' if model == 'globe' else '#E39A68'
    ex, ey = c + (r + 2) * math.sin(th), c - (r + 2) * math.cos(th)
    mark = f'<svg width="{size+18}" height="{size+18}" viewBox="0 0 {size+18} {size+18}" style="position:absolute;inset:0" aria-hidden="true"><path d="M{c:.1f},{c:.1f}L{ex:.1f},{ey:.1f}" stroke="{colv}" stroke-width="1.3" stroke-dasharray="4 4"/><circle cx="{ex:.1f}" cy="{ey:.1f}" r="5" fill="{colv}" stroke="#05080D" stroke-width="2"/></svg>'
    p = st['p']
    alt = st['alt']
    altt = f'{alt:.0f}° up' if alt >= 0 else f'{abs(alt):.0f}° below horizon'
    side = 'right' if st['theta'] >= 0 else 'left'
    return (f'<div style="width:{size+18}px"><div style="position:relative;width:{size+18}px;height:{size+18}px;border-radius:14px;background:#070B12;border:1px solid var(--line-2);overflow:hidden">'
            f'<img src="{href}" alt="" style="position:absolute;left:9px;top:9px;width:{size}px;height:{size}px">{mark}</div>'
            f'<div style="font:600 14px/1.3 var(--font-ui);margin-top:8px">{ms.hemi(p[0])}</div>'
            f'<div class="caption" style="font-size:12px">North {abs(st["theta"]):.0f}° {side} of up</div><div class="caption" style="font-size:12px">Moon {altt}</div></div>')

def journey_strip():
    ts = [0.0, 0.2, 0.4, 0.6, 0.8, 1.0]
    rows = [('globe', 'down', 'Globe model predicts', 'var(--model-globe)'), ('flat', 'down', 'Flat model predicts: face down at the disc (default)', 'var(--model-flat)'),
            ('flat', 'observer', 'Flat model predicts: face turns toward the observer (alternative)', 'var(--model-flat)')]
    out = ''
    for model, face, title, col in rows:
        tiles = ''.join(moon_tile(model, face, t) for t in ts)
        out += (f'<div style="margin-bottom:28px"><div style="display:flex;align-items:center;gap:10px;margin-bottom:12px"><span style="width:10px;height:10px;border-radius:50%;background:{col};display:inline-block"></span><b style="font:600 16px/1.3 var(--font-ui)">{title}</b></div>'
                f'<div style="display:flex;gap:16px">{tiles}</div></div>')
    photos = ''
    for src, kind, where, cr in (('assets/photo-moon-north.jpg', 'Northern hemisphere', '34.7° N, Alabama, USA', 'Gregory H. Revera · CC BY-SA 3.0'), ('assets/photo-moon-south.jpg', 'Southern hemisphere', '34.8° S, Uruguay', 'Fedaro · CC BY-SA 4.0')):
        photos += (f'<div style="width:168px"><div style="width:168px;height:168px;border-radius:14px;overflow:hidden;border:1px solid var(--line-2);background:#000"><img src="{src}" alt="" style="width:100%;height:100%;object-fit:cover"></div>'
                   f'<div style="font:600 14px/1.3 var(--font-ui);margin-top:8px">{kind}</div><div class="caption" style="font-size:12px">{where}</div><div class="caption" style="font-size:12px">{cr}</div></div>')
    out += (f'<div><div style="display:flex;align-items:center;gap:10px;margin-bottom:12px"><span style="width:10px;height:10px;border-radius:50%;background:var(--ivory-100);display:inline-block"></span><b style="font:600 16px/1.3 var(--font-ui)">What cameras record</b></div><div style="display:flex;gap:16px">{photos}</div></div>')
    return f'<div class="spec" style="padding:24px 28px">{out}</div>'

def lightbox_moon():
    sv, info = ms.outside_globe(1.0)
    figs = ''
    for src, kind, where, cr, url in (('assets/photo-moon-north.jpg', 'Northern hemisphere', '34.7° N, Madison, Alabama, USA · 22 October 2010', 'Gregory H. Revera · CC BY-SA 3.0', 'https://commons.wikimedia.org/wiki/File:FullMoon2010.jpg'),
                                      ('assets/photo-moon-south.jpg', 'Southern hemisphere', '34.8° S, Montevideo, Uruguay · 9 December 2014', 'Fedaro · CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:Moon_from_the_south.jpg')):
        figs += (f'<figure style="margin:0;flex:1;min-width:0"><img src="{src}" alt="{kind}: the Moon photographed from {where.split(",")[0]}" style="width:100%;height:auto;display:block;border-radius:12px;background:#000">'
                 f'<figcaption style="margin-top:10px"><b style="font:600 18px/1.3 var(--font-ui)">{kind}</b><div class="caption" style="margin-top:2px">{where}</div><div class="caption">{cr} · <a href="{url}" style="color:var(--ivory-100);text-decoration:underline;text-underline-offset:2px">Source</a></div></figcaption></figure>')
    box = (f'<div style="position:absolute;z-index:6;inset:0;background:rgba(7,9,13,.6)"></div>'
           f'<div class="card" style="position:absolute;z-index:7;left:96px;top:70px;width:1000px;background:var(--glass-fill);border:var(--glass-rim);box-shadow:var(--glass-shadow);backdrop-filter:var(--glass-blur);padding:20px;display:flex;flex-direction:column;gap:14px;border-radius:24px">'
           f'<div style="display:flex;align-items:center;justify-content:space-between"><h3 style="margin:0;font:var(--t-eyebrow);letter-spacing:.12em;text-transform:uppercase;color:var(--ivory-300)">What cameras record · the Moon from two hemispheres</h3><button class="bead" aria-label="Close">{ico("x")}</button></div>'
           f'<div style="display:flex;gap:20px">{figs}</div>'
           f'<div style="display:flex;justify-content:space-between;align-items:center"><span class="caption">Different nights, same Moon.</span><div style="display:flex;gap:8px;align-items:center"><button class="bead" aria-label="Previous pair">{ico("chevron-left")}</button><span class="num caption">1 of 3</span><button class="bead" aria-label="Next pair">{ico("chevron-right")}</button></div></div></div>')
    return stage(sv, box, label='Enlarged Moon photos')

def moon_states():
    s = ''
    s += lab('Preset menu open', ms.preset_menu(0))
    pick = st_card(f'{field_label("From")}{search("Syd", focus=True)}{results([("Sydney","New South Wales, Australia","33.9° S"),("Sydney","Nova Scotia, Canada","46.1° N"),("Sydney Olympic Park","New South Wales, Australia","33.8° S")])}')
    s += lab('Choosing a place (same search as the other demos)', pick)
    step = st_card(f'<button class="btn primary wide" style="height:52px">{ico("chevron-right")}Next stop</button>'
                   f'<div>{field_label("Stop", "4 of 11")}{slider(30, ticks=(0,10,20,30,40,50,60,70,80,90,100))}<div class="note" style="margin-top:6px">Reduced motion is on, so the Moon steps instead of turning. Each stop is 10% of the way.</div></div>')
    s += lab('Reduced motion: stepped journey', step)
    done = st_card(f'<div style="display:flex;gap:8px"><button class="btn primary" style="flex:1;height:52px">{ico("rotate-ccw")}Go again</button><button class="btn ghost" style="height:52px;padding:0 16px" aria-label="Swap the two places">{ico("arrow-up-from-line")}</button></div>'
                   f'<div class="note">You arrived in Sydney. The Moon turned 151° while you travelled 16,994 km. Swap the places to go back.</div>')
    s += lab('Arrived', done)
    return s

def build_moon():
    b = cap('1 · Outside view, Globe, start of the journey', 'Held moment: 26 Dec 2026, 14:00 UTC. At London the Moon is 18° below the horizon, so the Earth fades and the sightline stays in view. The inset shows the Moon as London would see it if the Earth were not in the way. Nothing moves until the primary button is pressed.') + '<div class="row-of">'
    b += ms.frame_outside('globe', 0.03, False) + '</div>'
    b += cap('2 · Outside view, Globe, the face turns as the observer travels', 'Observer 36% of the way, then at the equator (74%), then in Sydney (100%). The Moon\'s north is shown against your up in the inset. Journey running: the primary button becomes Pause.') + '<div class="row-of">'
    b += ms.frame_outside('globe', 0.36, True) + ms.frame_outside('globe', 0.74, True) + '</div><div class="row-of">'
    b += ms.frame_outside('globe', 1.0, False) + '</div>'
    b += cap('3 · Outside view, Flat', 'The same journey mapped onto the disc (the same latitude and longitude path, azimuthal equidistant from the north pole). The Moon is a marker above the disc at the stated height; the inset is what the stated geometry gives the observer. Nothing here is hard-coded: change the parameters and it recomputes.') + '<div class="row-of">'
    b += ms.frame_outside('flat', 0.03, True) + ms.frame_outside('flat', 0.74, True) + '</div><div class="row-of">'
    b += ms.frame_outside('flat', 1.0, False, open_params=False) + ms.frame_outside('flat', 0.74, True, open_params=True, photo_open=False) + '</div>'
    b += cap('4 · Observer view: the camera locked on the Moon', 'Same journey, seen from the observer. The horizon stays at the bottom and the Moon turns. Globe at Sydney, then Flat at Sydney.') + '<div class="row-of">'
    b += ms.frame_observer('globe', 1.0) + ms.frame_observer('flat', 1.0) + '</div>'
    b += cap('5 · The whole journey at a glance', 'Six points along London to Sydney, each model on one row, with the two photographs underneath. The numbers come from the mock-up geometry (see Numbers below); the core replaces them.') + journey_strip()
    b += cap('6 · Enlarged photos') + '<div class="row-of">' + lightbox_moon() + '</div>'
    b += cap('7 · Panel states', 'Preset menu, place picker, reduced motion and arrival.') + '<div class="row-of" style="align-items:flex-start;gap:24px">' + moon_states() + '</div>'
    b += spec('The Moon\'s face: what it shows and how', [
        ('Idea', 'Same Moon, different place. The demo shows how the Moon\'s face is turned against the observer\'s "up" at different places, and lets you travel between two cities while the camera stays on the Moon so you can watch it turn. It shows what each model predicts next to what cameras record, and never says which is right.'),
        ('Primary action', '"Keep your eye on the Moon" is the one filled button in the panel. Pressed, it becomes "Pause the journey" with a ghost "Back to the start" beside it. Arrival swaps it for "Go again". The journey is the same as dragging "Along the path", so either works.'),
        ('Journey', 'Presets (London to Sydney, New York to Buenos Aires, Reykjavik to Cape Town, Tokyo to Auckland) and your own From and To (the same Open-Meteo place search as the other demos, with a swap button). The path is the great circle on the Earth and the same latitude and longitude path mapped onto the disc. Default 40 seconds, adjustable from 10 seconds to 2 minutes.'),
        ('Eased start and stop', 'Cubic in-out over the first and last 12% of the journey: slow, steady, slow. Pausing eases to a stop over 400 ms; scrubbing is immediate. Reduced motion: no animation. The primary button becomes "Next stop" and the observer steps 10% at a time.'),
        ('Time stands still', 'The Moon\'s time is held for the whole journey ("Hold the time during the journey", on by default) so the Moon does not drift off while you travel; the date and time can be changed or set to Now. The mock-ups use 26 Dec 2026, 14:00 UTC, a moment when the Moon is over the Pacific and the journey crosses from "below the horizon" through "sideways" to "nearly upside down".'),
        ('Camera locked on the Moon', 'In the outside view the Moon stays at a fixed place on screen and the Earth keeps north up; the path and the observer move across the Earth. The Moon is drawn at a schematic distance (2.45 Earth radii), with a break mark on the sightline and "not to scale" beside it: the real distance is 384,400 km. In the observer view the Moon stays centred and the horizon stays at the bottom.'),
        ('The inset: "The Moon as you see it"', 'A glass card bottom-left, 312 px wide. Dark sky, the Moon at 160 px, a ground band with HORIZON at the bottom, a fixed ivory arrow "Your up", and a model-coloured dot on the Moon\'s rim marked N: that is the Moon\'s north. The Moon image rotates; the horizon and the up arrow never do. Three readouts underneath: the Moon\'s north (degrees left or right of up), turned so far (a continuous angle since the start, so there is no jump when it passes 180°), and the Moon\'s height. The flat model adds "Face seen from" (how far off the centre of the face the observer is looking).'),
        ('Moon sinks to the horizon', 'In the inset the Moon sits lower as its height drops and goes behind the ground band (at 72% opacity) when it is below the horizon, with the note "Below your horizon here, so it is shown as if the Earth were clear."'),
        ('Fade rule', 'The Earth is faded (24% opacity, dashed rim, the hidden part of the path at 40%) when either the Moon is below the observer\'s horizon, so the sightline would pass through the Earth, or the observer is on the side facing away from the camera. It fades over 300 ms and a one-line note says why at the bottom of the scene. The sightline, the observer and the Moon are never faded and never hidden. In the flat model nothing is between the observer and the Moon, so nothing fades.'),
        ('Labels', 'A "Labels" chip group with Your up, Moon\'s north and Features, remembered on this device with the other label settings. Features names up to three of Tycho, Copernicus, Mare Crisium and Mare Imbrium, whichever are on the visible face.'),
        ('Model parameters (this demo only)', 'Globe: Moon distance 384,400 km and diameter 3,474 km, fixed, shown read-only. Flat: Moon height 5,000 km and diameter 52 km (assumed, the same as the sun), plus two choices that decide the orientation: "Face points" (default: down, at the disc) and "Moon\'s north" (default: toward the north pole). All labelled "Assumed". See Open decisions in README for the options.'),
        ('What cameras record', 'The two photographs sit side by side, not one after another, because the comparison is the point: northern hemisphere (Alabama, 34.7° N, Gregory H. Revera, CC BY-SA 3.0) and southern hemisphere (Montevideo, 34.8° S, Fedaro, CC BY-SA 4.0). Each with place, photographer, licence and a link; "Different nights, same Moon." underneath. Enlarge opens both. Karan\'s set of 2 to 4 pairs replaces these.'),
        ('Moon image', 'NASA Scientific Visualization Studio, CGI Moon Kit, LROC colour map, lroc_color_2k.jpg, 2048×1024, 447 KB, public domain. Rendered as a sphere with the face at longitude 0 and north up. The map is more vivid than a photograph, so the mock-ups desaturate it to 38% and darken the limb slightly; do the same in the material. Phase is not drawn in the mock-ups: the app shades it from the core\'s phase.'),
        ('Numbers', 'The moment and the Moon\'s position come from a low-precision series (a few degrees); the rotation angles from the standard parallactic-angle formula for the globe (Moon\'s north = parallactic angle minus the axis position angle, which the mock-ups set to 0) and from the stated geometry for the flat model. The core replaces all of them. The mock-ups also leave out libration.'),
        ('Wording', '"Globe model predicts", "Flat model predicts", "What cameras record". No "impossible", no "debunk". When a model gives a surprising result the panel just shows the number.'),
        ('Accessibility', 'The inset image has alt text that states the Moon\'s north in degrees. The readouts are text, not only the picture. Every control keeps the 44 px target. The journey can be run entirely by keyboard (Space starts and pauses, arrow keys scrub).'),
    ])
    return b

# ---------------------------------------------------------------- Round 2: free camera, Reset view, pole sightlines
CAL = (51.05, -114.07, 'Calgary')
HBY = (-25.29, 152.85, 'Hervey Bay')

def cam_hint(extra=''):
    return f'<div class="hint">{ico("orbit","sm")}<span>Drag to orbit · Scroll to zoom · <kbd>Shift</kbd> + drag to roll · <kbd>R</kbd> resets the view{extra}</span></div>'

def pin_frame(model, loc, view='profile', turned=None, uid='cx', sig_theta=None, label=''):
    lat, lon, name = loc
    place = FULL.get(name, f'{name}, {"Canada" if lat > 0 else "Australia"}')
    if model == 'globe':
        kw = {}
        if view == 'default': kw = dict(lon0=lon, lat0=min(lat, 38) if lat > 0 else max(lat, -38), R=265, cx=500, cy=440, angle=False)
        elif view == 'upside': kw = dict(lon0=lon, lat0=36, roll=180, R=265, cx=500, cy=440, angle=False)
        sv, _ = rz.globe_pin_scene(lat, lon, name, uid=uid, **kw)
    else:
        sv, _ = rz.flat_pin_scene(lat, lon, name, uid=uid, sig_theta=sig_theta)
    chip = model_chip(model, 'what it predicts')
    tc = ''
    reset = 'quiet'
    if turned:
        tc = turned_chip(turned)
        reset = 'turned'
    panel = stars_panel(model, 'outside', False, '', None, False, False, reset=reset, place=place, qsel=name)
    return stage(sv, chip + tc + cam_hint(' · Click the model to move the observer' if False else '') + panel, label=label or f'{model} outside view, {name}, with sightlines to Polaris and Sigma Octantis')

def storyboard():
    odd, _ = rz.globe_pin_scene(*CAL, lon0=-60, lat0=-34, roll=150, uid='sb1', R=300, cx=720, cy=450, rays=())
    obs_sv, _cam, _anc = sky.observer_svg('globe', CAL[0], CAL[1], 0, 26, 'sb2')
    dflt, _ = rz.globe_pin_scene(*CAL, lon0=CAL[1], lat0=36, uid='sb3', R=300, cx=720, cy=450)
    def thumb(sv, title, sub):
        return (f'<div style="width:420px"><div style="width:420px;height:262px;border-radius:14px;overflow:hidden;border:1px solid var(--line-2);position:relative;background:#07090D">{sv.replace("<svg ", "<svg style=\"position:absolute;inset:0;width:100%;height:100%\" ", 1)}</div>'
                f'<div style="font:600 15px/1.3 var(--font-ui);margin-top:10px">{title}</div><div class="caption" style="font-size:13px">{sub}</div></div>')
    arrow_ = lambda t: f'<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;width:90px;height:262px;color:var(--ivory-300)">{ico("arrow-right")}<span class="caption" style="font-size:12px;text-align:center">{t}</span></div>'
    return ('<div class="spec" style="padding:24px 28px"><div style="display:flex;align-items:flex-start">'
            + thumb(odd, 'Outside, left at an odd angle', 'Orbited and rolled by hand. Not remembered.')
            + arrow_('Observer: flies down to the pin') + thumb(obs_sv, 'Observer, at the pin', 'Horizon level, facing the current look preset.')
            + arrow_('Outside: comes up to the overview') + thumb(dflt, 'Outside, default overview', 'Pin head-on, north up, whole model in frame.')
            + '</div></div>')

def camera_states():
    s = ''
    s += lab('View section: at the default framing', st_card(model_view('globe', 'outside', reset='quiet')))
    s += lab('View section: the view has been turned', st_card(model_view('globe', 'outside', reset='turned')))
    chipset = labels_chips([('Polaris', True), ('Sigma Octantis', True), ('Southern Cross', True)], 'Names on the sky. In the Outside view, Polaris and Sigma Octantis also draw a line from your pin toward each star. Remembered on this device.')
    off = labels_chips([('Polaris', False), ('Sigma Octantis', True), ('Southern Cross', True)], 'Names on the sky. In the Outside view, Polaris and Sigma Octantis also draw a line from your pin toward each star. Remembered on this device.')
    s += lab('Labels: both lines on (the default)', st_card(chipset))
    s += lab('Labels: Polaris off (its line and label go; Sigma Octantis stays)', st_card(off))
    touch = ('<div class="hint" style="position:static;width:340px;line-height:1.5;align-items:flex-start">' + ico('orbit', 'sm') + '<span>Drag to orbit · Pinch to zoom · Twist with two fingers to roll · Reset view is in the panel</span></div>')
    s += lab('Hint on a touch screen', touch)
    return s

def build_camera():
    c = f'{CAL[2]}'
    b = cap('1 · Sightlines from the pin: Calgary, Globe and Flat', 'Seen from the side so the angle shows. Globe: the line toward Polaris runs parallel to the Earth\'s axis, 51° above the north horizon (the same as the latitude). The line toward Sigma Octantis runs the other way, through the Earth, to a point 51° below the south horizon. Flat: the line goes from the pin to the star\'s point on the dome. The numbers are what each model\'s stated geometry gives in this mock-up; the core replaces them.') + '<div class="row-of">'
    b += pin_frame('globe', CAL, 'profile', turned='View is turned', uid='c1') + pin_frame('flat', CAL, 'profile', turned=None, uid='c2') + '</div>'
    b += cap('2 · The same lines from Hervey Bay', 'In the Globe model Polaris is 25° below the north horizon, so its line goes through the Earth (dotted ivory, "Passes through the Earth"). Sigma Octantis is 25° above the south horizon. In the Flat model both lines stay above the disc. Both pairs are shown with the same pills and the same line styles; only the model colour changes.') + '<div class="row-of">'
    b += pin_frame('globe', HBY, 'profile', turned='View is turned', uid='h1') + pin_frame('flat', HBY, 'profile', uid='h2', sig_theta=2.2) + '</div>'
    b += cap('3 · Default overview with the lines on', 'What Outside looks like when the demo opens and after Reset view: the pin head-on, north up, the whole model in frame, the two lines drawn.') + '<div class="row-of">'
    b += pin_frame('globe', CAL, 'default', uid='c3') + '</div>'
    b += cap('4 · "I got it upside down"', 'The view is upside down (north points down). The "N" on the axis stays visible, and a status chip offers the way out. The Reset view button in the panel also turns from quiet to outlined.') + '<div class="row-of">'
    b += pin_frame('globe', CAL, 'upside', turned='View is upside down', uid='u1') + '</div>'
    b += cap('5 · Outside and Observer always land in the same place', 'Whatever angle you left Outside at, Observer goes down to the pin, and Outside comes back up to the default overview, not to the odd angle.') + storyboard()
    b += cap('6 · Controls', 'The Reset view button sits under the View switch. Quiet when the view is at the default, outlined once it has been turned. Labels now control the lines as well as the names.') + '<div class="row-of" style="align-items:flex-start;gap:24px">' + camera_states() + '</div>'
    b += spec('Sightlines to Polaris and Sigma Octantis (Outside view)', [
        ('What they are', 'Two thin lines from the observer pin, one toward Polaris and one toward Sigma Octantis, each with a label at its far end. They answer "where is the North Star from here, seen from outside". The pin, the lines and the labels are always drawn on top of the Earth or the disc, never hidden by it, though the part of a line that runs through the Earth is drawn differently (see Hidden).'),
        ('Colour', 'The model colour, as for the other markers: steel for Globe, clay for Flat. Lines only; the Earth and the labels stay neutral. Both lines in a frame use the same colour so the model reads as one thing.'),
        ('Polaris line', '2 px, solid, round caps, 95% opacity, an open arrowhead 9 px at the far end. Starts 13 px from the pin centre (outside the pin ring).'),
        ('Sigma Octantis line', '1.7 px, dashed 7 on / 5 off, 85% opacity, same arrowhead. Dashed so it never reads as the same line as Polaris when they point opposite ways.'),
        ('Contrast underlay', 'Each line has a 2.6 px wider dark line (ink 950, 50%) behind it. Without it the line is under 3:1 against land.'),
        ('Hidden', 'Where the Globe model\'s line runs through the Earth, or behind it, it is drawn as a 1.7 px dotted ivory line at 75% over a dark underlay, and the words "Passes through the Earth" sit beside it (12 px, with a dark halo). It reappears in the model colour as soon as it leaves the Earth. Depth-test the lines against the Earth and draw the hidden part in a second pass. In the Flat model nothing hides them.'),
        ('Labels', 'Standard pill (the same as every other scene label: 26 px high, dark glass, 13 px Geist 500 ivory), with a 4 px dot in the model colour. Placed 16 px beyond the arrowhead, flipping to the left of it when it would run under the panel, and moved up or down if two would collide. Text: "Polaris · 51° above your north horizon", "Sigma Octantis · 51° below your south horizon". The Flat model\'s say "Polaris · 49° up, at its point on the dome" and "Sigma Octantis · about 1° up, near the rim". The degrees always come from the core, with the same wording in both models.'),
        ('Angle arc', 'A 1.4 px ivory arc at the pin between your horizon (dashed, toward the pole that is above it) and the line, with the angle in 15 px bold and a dark halo. Drawn for whichever line is above the horizon: Polaris for northern pins, Sigma Octantis for southern ones in the Globe model; Polaris in the Flat model. Not drawn when the angle is under about 4°.'),
        ('"N" and "S"', 'The ends of the Earth\'s axis are always labelled N and S (14 px bold, dark halo), whether or not the lines are on, so the view can never be upside down without telling you.'),
        ('Labels toggle', 'The Polaris and Sigma Octantis chips under Labels control the names in the Observer view and the line and its label in the Outside view, one switch each. "Southern Cross" only affects Observer. Default on, remembered on this device. The panel note says so.'),
        ('When Polaris is below the horizon', 'The line and label are still drawn. "25° below your north horizon" is the answer to the question and the Flat model\'s "21° up" next to it is the other answer. Never hide a line because it is inconvenient.'),
        ('Flat model, Sigma Octantis', 'The Flat model has no single south celestial pole, so the line goes to the star\'s own point on the dome, which is near the rim (the dome is low there) and moves round the rim once a day. Draw it from the star\'s computed position each frame, not from a fixed point. In this mock-up it ends about 1° above the disc and the label says "about 1° up, near the rim". Karan\'s core supplies the real value.'),
        ('Accessibility', 'The canvas labels are mirrored as text in an off-screen list (aria-live, polite) that updates when the pin or the model changes: "Globe model: Polaris is 51° above your north horizon. Sigma Octantis is 51° below your south horizon." Reduced motion: lines appear without the 300 ms fade.'),
        ('Zoomed out', 'Line and arc widths stay in screen pixels (non-scaling stroke) at any zoom. When the Earth gets small the arc and angle label are dropped first, then the horizon line; the two lines and their labels stay.'),
    ])
    b += spec('Free camera, Reset view and the Outside / Observer switch', [
        ('Orbit', 'Drag in any direction, with no limit on pitch. Use a trackball (quaternion) rotation about the Earth\'s centre in the Outside view, so there is no flip when the view passes over a pole; do not store the camera as pitch and yaw. A little inertia (about 400 ms decay) is fine; none with reduced motion.'),
        ('Zoom', 'Wheel or pinch. Wider range than now: out until the whole model is about 12% of the screen height, in until the camera is 1.15 Earth radii from the centre (it never goes through the surface). Zoom toward the Earth\'s centre, not the cursor.'),
        ('Roll', 'Shift + drag (or right-drag) rolls around the line of sight. Touch: twist with two fingers. Shift-drag is the cheap version; if it is not cheap, roll can wait, since Reset view covers recovery.'),
        ('Reset view', 'A quiet button under the View switch, with the key cap "R", and the R key (not while a text field has focus). It eases back to the default framing for the current mode in 700 ms (cubic in-out; instant with reduced motion). Outside default: the pin head-on, north up, the whole model in frame. Observer default: horizon level, facing the current look preset (N, E, S, W), the default pitch. Roll goes back to zero.'),
        ('"View is turned" chip', 'A status chip beside the model chip (top left), with a Reset view button in it. Shown when the camera is more than 30° away from the default in any direction, or rolled by more than 20°. When north points down it reads "View is upside down" instead. It goes away on reset. It is a nudge, not a blocker; it never covers the Earth or the lines.'),
        ('Reset button state', 'Quiet (text only) at the default framing, outlined (ghost) once the view is turned, so you can see at a glance that it will do something. Always enabled, never greyed out. 44 px high in the panel. The button in the status chip is 32 px high with a 44 px hit area (padding, not size).'),
        ('Switching view', 'Observer always goes down to the pin (the existing 900 ms fly-in). Outside always comes up to the default overview, never to the angle you left. A custom Outside angle is not remembered across the switch. Within a mode, Reset view is the way back.'),
        ('Hint', 'The hint at the bottom-left of Outside reads "Drag to orbit · Scroll to zoom · Shift + drag to roll · R resets the view · Click the model to move the observer". It fades out 6 s after the first drag and comes back if the view is turned. On touch it reads "Drag to orbit · Pinch to zoom · Twist with two fingers to roll · Reset view is in the panel".'),
        ('Moon and Sunrise demos', 'The same Reset view button and R key appear in their View sections, with the same behaviour. On a phone the button sits in the open panel; the "View is turned" chip, at the top next to the back button, is the one-tap way out when the panel is collapsed.'),
        ('Keyboard', 'R resets. Arrow keys orbit in 5° steps with the canvas focused, Shift + arrows roll, + and − zoom. Visible focus ring on the canvas.'),
    ])
    return b

# ---------------------------------------------------------------- Round 2, item 12: quick-pick places (shared by every demo)
def places_frames():
    cal = (51.05, -114.07, 'Calgary')
    sv, _ = rz.globe_pin_scene(*cal, lon0=cal[1], lat0=36, R=265, cx=500, cy=440, angle=False, uid='q1')
    f1 = stage(sv, model_chip('globe', 'what it predicts') + cam_hint() + stars_panel('globe', 'outside', False, '', None, False, False, qp='open', qsel='Calgary', place='Calgary, Alberta, Canada'), label='Star trails, quick picks open, Calgary selected')
    sg, pg = sc.outside_globe_sun()
    day = '<div class="chip-glass" style="top:24px;left:24px"><span class="key globe"></span>Globe model<small>· what it predicts</small></div>'
    hint = cam_hint()
    f2 = stage(sg, day + sun_facts('globe') + hint + sun_panel('globe', 'outside', False, False, qp='open', qsel='Hervey Bay'), label='Sunrise and sunset, quick picks open, same list')
    sp, _ = rz.flat_pin_scene(-90.0, 0.0, 'South Pole', rays=('polaris',), uid='q3')
    f3 = stage(sp, model_chip('flat', 'what it predicts') + cam_hint() + stars_panel('flat', 'outside', False, '', None, False, False, qp='closed', qsel='South Pole', place='South Pole, Amundsen–Scott Station'), label='Flat model, South Pole: the pin is on the rim')
    return f1, f2, f3

def places_states():
    s = ''
    s += lab('North Pole picked', st_card(quick_picks('North Pole', True)))
    s += lab('Equator picked (the note names the model)', st_card(quick_picks('Equator · Quito', True)))
    s += lab('Alert picked', st_card(quick_picks('Alert, Nunavut', True)))
    s += lab('Closed: the header shows where you are', st_card(search('Hervey Bay, Australia') + quick_picks('Hervey Bay', False)))
    s += lab('On a phone (358 px wide panel)', st_card(quick_picks('Paranal', True), w=358))
    pick = st_card(f'{field_label("From")}{search("", "Search for a place, or pick one", focus=True)}{place_menu("London")}')
    s += lab('Moon demo: the From and To fields open the same list', pick)
    pole = ('<div style="width:340px;padding:16px;border-radius:24px;background:var(--glass-fill);border:var(--glass-rim);box-shadow:var(--glass-shadow);display:flex;flex-direction:column;gap:12px">'
            '<span class="eyebrow">Observer at the North Pole: look presets</span>' + look_bar_pole('0°') +
            '<div class="note">At the North Pole every direction is south, so N, E, S and W would mean nothing. The buttons point along meridians instead, starting with the one toward Greenwich. The same at the South Pole, where every direction is north.</div></div>')
    s += lab('Observer view at a pole', pole)
    return s

def build_places():
    f1, f2, f3 = places_frames()
    b = cap('1 · Star trails: Quick picks open, Calgary selected', 'The Place block is the search field with a "Quick picks" row under it. Open on the first visit, then it remembers how you left it. One tap flies there with the same ease out, fly and ease in as a search result.') + '<div class="row-of">' + f1 + '</div>'
    b += cap('2 · The same list in Sunrise and sunset', 'One app-level list, so every demo shows exactly the same picks in the same order. Here Hervey Bay is selected, the start place in every demo.') + '<div class="row-of">' + f2 + '</div>'
    b += cap('3 · Flat model at the South Pole', 'The disc has no single south pole: latitude 90° S is the whole rim. The pin sits on the rim at the longitude the data file gives (this mock-up uses 0°), and the label says so.') + '<div class="row-of">' + f3 + '</div>'
    b += cap('4 · States and places it appears', 'Notes, the closed header, a phone, the Moon demo\'s city fields, and the look presets at a pole.') + '<div class="row-of" style="align-items:flex-start;gap:24px">' + places_states() + '</div>'
    b += spec('Quick picks (item 12)', [
        ('Where it sits', 'Directly under the Place search field, as a "Quick picks" row in the same accordion style as Model parameters. Closed, it shows the current place on the right ("Hervey Bay"). Open on the first visit, then remembered on this device. Typing in the search field replaces the quick picks with search results; clearing it brings them back.'),
        ('One list', 'One typed list at app level (src/app/places.ts) used by every demo, including the Moon demo\'s From and To fields. No demo has its own. Coordinates and sources live in Karan\'s data file; this page shows labels only and takes no coordinates from the design.'),
        ('Groups and order', 'Three labelled groups. Poles & equator: North Pole, Alert (Nunavut), South Pole, Equator (Quito). Cities: Calgary, Hervey Bay, London. Observatories: Paranal, Mauna Kea, Siding Spring, Roque de los Muchachos. This keeps Kyle\'s order (poles and equator, then Calgary, Hervey Bay, London, then the four observatories) and slots Alert in next to the North Pole.'),
        ('Chip labels (short) and full names', 'North Pole = "North Pole (90° N)"; Alert, Nunavut = "Alert, Nunavut, Canada"; South Pole = "South Pole, Amundsen–Scott Station (90° S)"; Equator · Quito = "Quito, Ecuador (on the equator)"; Calgary = "Calgary, Alberta, Canada"; Hervey Bay = "Hervey Bay, Queensland, Australia"; London = "London, United Kingdom"; Paranal = "Paranal Observatory, Atacama, Chile"; Mauna Kea = "Mauna Kea Observatories, Hawaii"; Siding Spring = "Siding Spring Observatory, New South Wales, Australia"; Roque de los Muchachos = "Roque de los Muchachos, La Palma, Canary Islands". Chips show the short label; the full name fills the search field and the note card.'),
        ('Chip', '44 px high, 14 px text, round, 8 px gaps, wraps to the panel width. Same look as the other chips; the picked one has the tick and the lighter fill. One is always picked unless the place came from a search (no chip is lit then).'),
        ('Note card', 'Under the chips, only when the place has a note: the full place name, then the note. Notes: North Pole: "Polaris is overhead." Alert: "The northernmost permanently inhabited place." Equator: see the next row. Paranal: "The Very Large Telescope." No note for the rest. The latitude is not repeated here, because the search field and the HUD already show it.'),
        ('Neutral wording (needs Arjun\'s OK)', 'Two of the notes as supplied are Globe-model statements. "Both celestial poles on the horizon" at the equator is true only in the Globe model; in the Flat model with the assumed 5,000 km dome, Polaris is about 27° up from Quito (the same geometry as the other demos, mock-up number, the core supplies the real one). So the equator note reads "Globe model predicts: both celestial poles on the horizon. Flat model predicts: Polaris about 27° up." Same style for any note that depends on the model. "Polaris overhead" at the North Pole holds in both models, so it reads "Both models predict".'),
        ('Fly-to', 'Click a chip: the camera does the same ease out, fly and ease in as search (700 ms out, 900 ms in, same curve; reduced motion: a 150 ms cross-fade). In the Observer view it stays in the Observer view. While flying, chips stay enabled, and a second click re-aims the flight from where the camera is. The picked chip lights at once, not on arrival.'),
        ('Default', 'Hervey Bay is the start place in every demo. The Quick picks row shows it picked.'),
        ('Keyboard and screen readers', 'The group is a set of toggle buttons with aria-pressed. Tab enters the row; arrow keys move between chips within a group; Enter or Space picks. The accordion header is a button with aria-expanded. The picked place is announced as "Place: Paranal Observatory, Atacama, Chile".'),
        ('Moon demo', 'The From and To fields keep their search. When a field is focused and empty it opens the same grouped list as a dropdown (rows 44 px, three group headings, scrolls inside 380 px). Typing replaces it with search results. The Moon presets (London to Sydney and so on) stay as they are.'),
        ('At the poles: look presets', 'N, E, S and W do not exist at a pole (at the North Pole every direction is south). Within 0.5° of either pole the look buttons are relabelled 0°, 90°E, 180°, 90°W (meridians, 0° toward Greenwich), with "Up" unchanged, and a one-line note says why. The default look at the North Pole is 0°. The HUD compass reads the meridian heading, not N/E/S/W.'),
        ('Flat model and the South Pole', 'Latitude 90° S is the rim of the disc, not a point. The pin sits on the rim at the longitude the data file gives (any longitude is valid at the pole; one needs to be chosen, and the label says "on the rim"). The Flat model\'s answer at the South Pole is whatever its geometry gives; nothing is hidden.'),
        ('Journeys that start or end at a pole', 'The Moon demo\'s great-circle drift is undefined between two opposite points (North Pole to South Pole): every meridian is as short as the others. The core should pick one (the 0° meridian) and the panel says "Straight down the 0° meridian". Karan to confirm; no preset uses it.'),
        ('Stays out of the way', 'Quick picks never move the scene by themselves: nothing flies until a chip is clicked. Choosing the same place that is already picked does nothing.'),
    ])
    return b

# ---------------------------------------------------------------- Round 2, item 13: global mute
def mute_specimens():
    s = ''
    def card(inner, bg='var(--ink-900)', w=240):
        return f'<div style="position:relative;width:{w}px;height:120px;border-radius:16px;background:{bg};border:1px solid var(--line-2)">{inner}</div>'
    def put(html): return html.replace('class="mute-bead', 'style="left:98px;bottom:38px" class="mute-bead', 1) if False else html
    def bead_at(muted=False, tip=False, focus=False, pulse=False):
        h = mute_bead(muted, tip=tip, focus=focus, pulse=pulse)
        return h.replace('<button class="mute-bead', '<button style="left:24px;bottom:38px" class="mute-bead', 1)
    s += lab('Sound on (speaker)', card(bead_at(False)))
    s += lab('Muted (speaker with a slash)', card(bead_at(True)))
    s += lab('Hover: tooltip, sound on', card(bead_at(False, tip=True)))
    s += lab('Hover: tooltip, muted', card(bead_at(True, tip=True)))
    s += lab('Keyboard focus', card(bead_at(False, focus=True)))
    s += lab('Just toggled (400 ms ring)', card(bead_at(True, pulse=True)))
    s += lab('First visit: prompt beside the bead', card(bead_at(True) + mute_bubble().replace('bottom: 26px', 'bottom:40px'), w=330).replace('<div class="mute-bubble right"', '<div style="bottom:40px" class="mute-bubble right"'))
    s += lab('Phone: prompt under the bead', f'<div style="position:relative;width:330px;height:130px;border-radius:16px;background:var(--ink-900);border:1px solid var(--line-2)"><button style="right:68px;top:12px;left:auto;bottom:auto" class="mute-bead" aria-pressed="true" aria-label="Mute">{ico("volume-x")}</button><div class="mute-bubble below"><span>Want to listen to the music?</span></div></div>')
    s += lab('On a bright backdrop (white)', card(bead_at(False), bg='#FFFFFF'))
    s += lab('On a bright backdrop, muted', card(bead_at(True), bg='#FFFFFF'))
    return s

def mute_matrix():
    rows = [
        ('First visit, any screen (title, menu or a link straight into a demo)', 'Slash from the first frame', 'Silent', 'About 1.5 s after load the prompt appears once (see frame 1). Begin and every other button leave sound alone.'),
        ('First visit, visitor presses the bead (or M)', 'Speaker', 'The track for this screen fades in over about 1 s to the slider levels: Main Title on the title and menu, a shuffled track in a demo', 'The press is the click the browser needs, so the audio context starts here.'),
        ('Pressed again', 'Slash', 'Fades out in 150 ms; the track keeps its place', 'Unmute carries on from that place.'),
        ('Moving between screens while sound is on', 'Speaker', 'The track for the new screen takes over', 'Title and menu share Main Title, so it carries on across them.'),
        ('Returning visitor who left sound ON', 'Speaker from the first frame', 'Silent until the first click or key press anywhere (Begin counts), then the track fades in over about 1 s', 'No prompt. Pressing M or the bead first mutes instead of starting the music. If the browser still will not start audio, the bead flips to the slash.'),
        ('Returning visitor who left it muted', 'Slash from the first frame', 'Silent', 'No prompt. Stays muted until they press the bead.'),
        ('Sound on, in a demo', 'Speaker', 'Music and effects at their slider levels', 'Mute fades to silence in 150 ms.'),
    ]
    tr = ''.join(f'<tr><td>{a}</td><td>{b}</td><td>{c}</td><td>{d}</td></tr>' for a, b, c, d in rows)
    return f'<section class="spec"><h3>What the bead shows, and what you hear</h3><table><tr><th>Situation</th><th>Bead</th><th>Output</th><th>Then</th></tr>{tr}</table></section>'

def build_mute():
    global RESP
    build_responsive()
    RESP = RESP_FRAMES
    b = cap('1 · Title screen, first visit', 'The bead is bottom-left, 24 px from each edge, and shows the slash from the first frame: nothing is playing. About 1.5 s after load a small glass prompt appears above it, once only: "Want to listen to the music?" with an arrow down to the bead. It hides itself after about 6 s or on any click, and never shows again on this device. On this screen it sits above the bead, in the gap between the menu buttons and the credit, so it covers nothing.') + '<div class="row-of">' + title_frame('globe', muted=True, bubble=True) + '</div>'
    b += cap('2 · Title screen, returning visitor who left sound on', 'The speaker shows from the first frame, though nothing is audible until their first click or key press anywhere on the page (Begin counts); the browser does not allow sound before that. No prompt.') + '<div class="row-of">' + title_frame('disc', muted=False) + '</div>'
    b += cap('3 · Settings over any screen, muted', 'The bead stays above the scrim. The Music and Effects sliders keep their values, dim to 50%, and a line says why and how to turn sound back on.') + '<div class="row-of">' + title_frame('globe', settings=True, muted=True) + '</div>'
    b += cap('4 · The crowded corner: The Moon\'s face, outside view', 'The Moon inset, the HUD cards and the hint all sit in the bottom-left. They moved up and right to clear the bead (inset and HUD columns end 80 px above the bottom, the hint starts at 80 px from the left).') + '<div class="row-of">' + ms.frame_outside('globe', 0.36, True) + '</div>'
    b += cap('5 · Observer view with the HUD card and look bar', 'The look bar is centred, the compass is at the top, and the readout card ends 84 px above the bottom.') + '<div class="row-of">' + observer_stars('globe', 180, 28, True, 'S') + '</div>'
    b += cap('6 · The control, in every state', 'Dark glass at 78% like the panels, so it holds on a bright backdrop. Ivory 100 on the fill is 16.7:1 on space, 10.5:1 on noon sky and 8.4:1 on white; the muted icon in Ivory 300 is 10.5, 6.6 and 5.3 (measured on the panel fill; the bead uses the same fill). The slash is a shape change, so state never relies on colour alone.') + '<div class="row-of" style="align-items:flex-start;gap:24px">' + mute_specimens() + '</div>'
    b += cap('7 · Phone and tablet', 'Tablet (700 to 1,199 px, so 768): same bottom-left corner. Phone (under 700 px): top right, left of the Back button, because the bottom sheet covers the bottom-left at every snap height.') + '<div class="row-of">' + RESP[0] + RESP[1] + RESP[2] + '</div>'
    b += mute_matrix()
    b += spec('Global mute (item 13): build notes', [
        ('One control', 'One mute bead for the whole app, on every screen: title, menu, credits, privacy and terms, 404, settings and all demos, in both views and both models. It lives at app level (above the demo registry), so changing demo or view never remounts it or resets it. Exactly one mute control exists: the small speaker icons beside the Music and Effects sliders are now plain icons, not buttons.'),
        ('Placement', 'Bottom-left, 24 px from the left and bottom edges, 44 px round, on the same layer as the panels (z above any scrim or lightbox). I checked it against every bottom-left element in the mock-ups with an automated test that looks for any HTML card, chip, pill, label or text within 6 px of the bead, in all 58 frames on the 11 pages that have a stage (title, menu, star trails, sunrise and sunset, Moon, map style, camera, places, 404 and legal, responsive, this page). Its first passes found real collisions: the star-trails observer readout card, the sunrise HUD column (taller than the room left), and hints with their own inline position (sunrise observer, Compare). All are fixed and it now reports none. The only items it still lists are the full-height gradient wash behind the menu copy, which is a background, not a collision. Things that had to move: hints (left edge 24 to 80 px), HUD columns and cards (bottom edge 56 to 80 px; the sun column was tightened to fit), the Moon inset (bottom 56 to 80 px), the menu copy (bottom 72 to 96 px). The title credit (96 px from the left) and the page footers already clear it by 28 px. The look bar and the compass are centred and at the top, so they were never in the way. The test cannot see scene art drawn into the SVG (land, stars), which is allowed to sit under the bead.'),
        ('Phone (under 700 px)', 'Top right, 68 px from the right edge and 12 px from the top, immediately left of the Back button. The bottom sheet (peek, half and full) would cover a bottom-left bead and break "always visible". At 375 px the model chip ends near x = 150 and the bead starts at x = 263, so nothing collides. Tablet (700 to 1,199 px) keeps the bottom-left bead with the 300 px panel on the right.'),
        ('Icon and state', 'Lucide volume-2 (speaker with waves) when sound is on; Lucide volume-x (speaker with a cross) when muted, in Ivory 300. The element is a toggle button: aria-pressed is true when muted, and the accessible name stays "Mute". The tooltip reads "Mute (M)" while sound is on and "Unmute (M)" while muted (a small change from "Mute (M)" in the brief, so the hover text always says what the click will do; say if you want it fixed).'),
        ('What it controls', 'The master gain for all audio: music and effects. It never changes the Music and Effects slider values. Moving a slider while muted does not unmute.'),
        ('Fade', 'Mute ramps the master gain to zero over 150 ms (a ramp such as setTargetAtTime with a 50 ms constant, then exactly 0 at the end) so there is no click. Unmute ramps up over about 1 s. The music keeps its place while muted.'),
        ('Intent, not output', 'The bead shows whether sound is wanted, with one honest exception handled by design: a returning visitor who left sound on sees the speaker before the browser lets anything play. On a first visit the bead shows the slash, because the visitor has not asked for sound. If a returning visitor\'s first gesture still cannot start audio, the bead flips to the slash so it never claims sound that is not there.'),
        ('Begin and sound', 'Begin (Explore the demos) and every other button have no effect on sound. The bead is the only on/off control. This replaces the earlier rule that Begin started or respected the music.'),
        ('First-visit prompt', 'A dark glass bubble (same fill as the panels, 94%), 15 px Geist 500 in Ivory 100, one line: "Want to listen to the music?". Bottom-left placement: on the title screen above the bead (24 px from the left, 80 px from the bottom, arrow pointing down at the bead), because the credit sits to the right of the bead; on every other screen to the right of the bead, vertically centred on it, 10 px gap, arrow on its left edge pointing at the bead. Phone (bead at the top right): under the bead, right edge 20 px from the screen edge, arrow pointing up at the bead. Appears about 1.5 s after load, fades in over 240 ms (120 ms fade only with reduced motion), hides after about 6 s or on any click or key press, and is shown once only: a localStorage flag is set when it appears, not when it is dismissed, so a quick reload does not show it twice. Not shown to returning visitors, whichever state they left. The bubble has pointer-events none, so it never blocks a click.'),
        ('Prompt accessibility', 'It lives in a polite live region that exists before the text is inserted, so screen readers announce it once without moving focus. No close button: it is not interactive. The bead\'s own label, pressed state and "Mute (M)" or "Unmute (M)" tooltip are unchanged.'),
        ('Prompt and the corner', 'The bubble sits over whatever is bottom-left to the right of the bead outside the title screen, normally the hint line (starting at 80 px). That is for at most six seconds and only on a first visit, and the hint is a helper, not an instrument. Nothing else in the corner is touched: the HUD columns and the Moon inset end 80 px above the bottom, clear of the bead and the bubble.'),
        ('Unmute fade', 'Unmuting fades the track in over about 1 s (so a first visit never begins with a jolt) and muting fades out over 150 ms. The track keeps its place across mute and unmute.'),
        ('Remembered', 'Stored with the other settings in localStorage: muted, plus a "prompt shown" flag. Default on a first visit: muted. Whatever the visitor leaves is what the next visit starts with, as in the table.'),
        ('M key', 'M toggles mute from anywhere, including while Settings is open, but not while a text field has focus (Place search, From and To). It gives the bead a 400 ms ring pulse so the change is visible even though the pointer is elsewhere. Reduced motion: no pulse; the icon still changes at once. The screen-reader announcement is the button\'s pressed state ("Mute, toggle button, pressed"), no extra live region.'),
        ('Dialogs', 'The bead is the only element outside a dialog that stays in the focus order: Settings, the photo lightbox and the place list all put it last in their Tab loop, so the keyboard can mute without closing anything.'),
        ('Keyboard and focus', 'Tab order: last on every screen. A 2 px focus ring in the focus colour with a 2 px offset. Target 44 px, no smaller hit area anywhere.'),
        ('Settings and panel sliders when muted', 'The Music and Effects rows keep their numbers and dim to 50%. One line replaces the usual note: "Sound is off. Your levels are kept. Press M or the speaker, bottom left, to turn it back on." This appears in both the Settings dialog and the panel\'s sound card.'),
        ('Tests Siddharth can run', 'Visible and unobstructed on every screen at 375, 768 and 1440 px; survives a demo change and a view change with its state; M toggles and does nothing inside a text field; pressing it never changes the slider values; reload keeps the choice; Begin never changes sound; a first visit shows the slash and the prompt once; the prompt hides after about 6 s or on a click and never returns; unmuting starts the track for the current screen with a fade of about 1 s; mute then unmute resumes in the same place; a returning "on" visitor gets music on their first click or key press; no autoplay errors in the console.'),
    ])
    return b


# ---------------------------------------------------------------- Round 2, item 14: field of view (lens) slider
def fov_states():
    s = ''
    s += lab('Default: Human eye (50 mm)', st_card(fov_control(40)))
    s += lab('Between marks (62°): the readout does the maths', st_card(fov_control(62)))
    s += lab('Snapped to Telephoto', st_card(fov_control(10)))
    s += lab('Snapped to Wide (14 mm)', st_card(fov_control(104)))
    s += lab('Fisheye projection (150°) with the 200° note', st_card(fov_control(150)))
    s += lab('Fisheye, 180°', st_card(fov_control(180)))
    s += lab('Hovering a mark', st_card(fov_control(40, tip=69)))
    s += lab('Keyboard focus on the slider', st_card(fov_control(40, focus=True)))
    s += lab('Info open', f'<div style="width:340px;height:420px">' + st_card(fov_control(40, info=True)) + '</div>')
    s += lab('Wheel zoom: a pill near the look bar', f'<div style="position:relative;width:340px;height:90px;border-radius:16px;background:var(--ink-900);border:1px solid var(--line-2)">{lens_chip(62).replace("left: 50%", "left:50%").replace("class=\"chip-glass fov-toast\"", "class=\"chip-glass fov-toast\" style=\"bottom:24px;white-space:nowrap\"")}</div>')
    return s

def tape_specimens():
    out = ''
    for f in (10, 40, 104, 180):
        t = hud_compass(180, '180° S', f).replace('class="compass"', 'class="compass" style="left:0;top:4px;transform:none"')
        out += f'<div style="display:flex;align-items:center;gap:14px;margin-bottom:10px"><span class="caption" style="width:70px;font-size:13px"><b style="color:var(--ivory-100)">{f}°</b></span><div style="position:relative;width:560px;height:60px">{t}</div></div>'
    return f'<div class="spec" style="padding:20px 24px"><div class="caption" style="margin-bottom:12px;font-size:14px">The compass tape, centred on south, at four lenses. The same lens that draws the sky places the ticks, so they line up with what is under them. Ticks thin out or fill in with the pixels per degree.</div>{out}</div>'

def blend_strip():
    th = ''
    for f in (108, 114, 120, 128, 140):
        sv, cam, anc = sky.observer_svg('globe', LAT, LON, 180, 22, f'bl{f}', fov=f)
        sv = sv.replace('<svg ', '<svg style="position:absolute;inset:0;width:100%;height:100%" ', 1)
        h, l, mk, fish = fov_text(f)
        cap_ = 'Fisheye projection' if fish else 'Wide, still rectilinear'
        th += (f'<div style="width:268px"><div style="width:268px;height:167px;border-radius:12px;overflow:hidden;border:1px solid var(--line-2);position:relative;background:#04060B">{sv}</div>'
               f'<div style="font:600 14px/1.3 var(--font-ui);margin-top:8px">{f}°</div><div class="caption" style="font-size:12px">{cap_}</div></div>')
    return f'<div class="spec" style="padding:20px 24px"><div style="display:flex;gap:14px">{th}</div></div>'

def build_fov():
    b = cap('1 · Observer view at the default: Human eye, 50 mm, 40°', 'Looking south from Hervey Bay. The View section has a new Field of view slider under the Outside / Observer switch. It starts on the Human eye mark. The compass tape, the altitude ruler and the labels are all drawn with the same lens as the sky.') + '<div class="row-of">' + observer_stars('globe', 180, 22, True, 'S', fov=40) + '</div>'
    b += cap('2 · Telephoto 200 mm (10°) and Wide 14 mm (104°)', 'The same moment and place, a quarter and then two and a half times the width. The tape and the ruler change their tick spacing; the labels (Sigma Octantis, the pole line) stay attached to the same stars.') + '<div class="row-of">' + observer_stars('globe', 180, 22, True, 'S', fov=10) + observer_stars('globe', 180, 22, True, 'S', fov=104) + '</div>'
    b += cap('3 · Fisheye projection: 150° and 180°', 'Above 110° the picture is drawn with an equidistant fisheye, so the sky no longer stretches at the edges and the horizon curves. The slider says so ("Fisheye projection"). The right frame shows the pill that appears while the mouse wheel is changing the angle.') + '<div class="row-of">' + observer_stars('globe', 180, 22, True, 'S', fov=150) + observer_stars('globe', 180, 22, True, 'S', fov=180, toast=True) + '</div>'
    b += cap('4 · The switch from normal to fisheye is a blend, not a jump', 'Rectilinear up to 110°, equidistant fisheye from 125°, a smooth blend between, so dragging the slider across 110° never pops. These are the same view at 108°, 114°, 120°, 128° and 140°.') + blend_strip()
    b += cap('5 · Angular sizes stay true: the Sun at 40° and at 104°', 'Same moment (8:00 am, Globe model), no magnification. The Sun is drawn at 0.53° across, so it is small at the default and smaller still when the lens is wide. The readouts (0.53°, its height, the facing) do not change between the two frames; only the pixels do.') + '<div class="row-of">' + sun_observer('globe', 8.0, 1, False, fov=40) + sun_observer('globe', 8.0, 1, False, fov=104) + '</div>'
    b += cap('6 · The Moon at 40° and at 104°', 'In the Moon demo the Moon is drawn at its true angular size times Magnify Moon (display only, default ×30), the same idea as Magnify sun. With the Moon centred at 40° the horizon is below the picture; at 104° it comes into view. "Your up" is always drawn.') + '<div class="row-of">' + ms.frame_observer('globe', 0.74, fov=40, mag=30) + ms.frame_observer('globe', 0.74, fov=104, mag=30) + '</div>'
    b += cap('7 · The control, in its states', 'Six named marks on a log scale (equal steps feel equal), a hatched fisheye zone, and a readout that does the lens arithmetic.') + '<div class="row-of" style="align-items:flex-start;gap:24px">' + fov_states() + '</div>'
    b += cap('8 · The compass tape follows the lens') + tape_specimens()
    mmv = lambda f: 2 * math.degrees(math.atan(18 / f))
    b += spec('Field of view (item 14): build notes', [
        ('Where it sits', 'In the View section, directly under the Outside / Observer switch and above Reset view, in every demo, in both views. One value, saved in settings, shared by all demos and both models. It is a View control, so the Moon demo\'s Observer view and the Sunrise and sunset demo use the same one.'),
        ('Label and readout', '"Field of view" with the number at the right. Under the slider one line: "62° horizontal · like a 30 mm lens" (the lens is 18 ÷ tan(FOV ÷ 2) millimetres, full frame). At a snapped mark the line shows the mark\'s nominal lens ("50 mm") and a small pill with its name ("Human eye, natural view"). Above 110° it reads "150° horizontal · Fisheye projection" with the same pill.'),
        ('Marks (names, lens, angle)', f'Telephoto 200 mm, 10°. Portrait 85 mm, 24°. Human eye, natural view, 50 mm, 40°. Phone main camera, 26 mm, 69°. Wide, 14 mm, 104°. Fisheye, 180°. I checked the arithmetic with 2·atan(36 ÷ 2f): 200 mm gives {mmv(200):.1f}°, 85 mm {mmv(85):.1f}°, 50 mm {mmv(50):.1f}°, 26 mm {mmv(26):.1f}°, 14 mm {mmv(14):.1f}°, so the angles in the brief are the rounded values. Karan owns the numbers and the eye citation; the control just displays them.'),
        ('Scale', 'Log, from 10° to 180°, so the marks are spaced 30%, 48%, 67%, 81% and 100% along the track. A linear scale would crowd Telephoto, Portrait and Human eye into the first 18% of the track, about 50 px.'),
        ('Tick labels', 'Names only (12 px), staggered above and below the track so they never touch: above are Telephoto, Human eye and Wide; below are Portrait, Phone and Fisheye. The first label is left-aligned and the last right-aligned so they stay inside the panel. The mark you are on is bold and bright. Hovering or focusing a mark shows "Portrait · 85 mm · 24°". Lens sizes and the full list are in the info popover (the "i" by the label).'),
        ('Snapping', 'The knob pulls to a mark within 1.5° of it, and a tiny detent on release. Hold Shift to drag without snapping. Keyboard: arrow keys move 1°, Page Up and Page Down jump to the next mark, Home and End go to 10° and 180°. The slider announces "62° horizontal, like a 30 mm lens".'),
        ('Fisheye zone', 'The last part of the track (beyond 110°) is hatched. The picture is rectilinear (r = f·tan θ) up to 110°, equidistant fisheye (r = f·θ) from 125° and a blend in between so there is no jump (the blend is an interpolation of the two radii). Vikram to confirm the approach and the cost (a post-process or a cube map); the mock-ups show only the maths.'),
        ('The 200° note', 'In the info popover, and shown under the readout from 150° upward: "Full human vision including peripheral vision is about 200°. It can\'t be shown flat on a screen." The slider stops at 180°.'),
        ('Default', 'Human eye, 40°, for Observer view. The Outside view uses the same value; Reset view re-frames the model for the current field of view (the camera moves back as the lens gets wider or closer as it gets longer). Saved, so the next visit starts where the user left it. A "Reset" is not needed: the Human eye mark is one tap away.'),
        ('What it measures', 'The angle across the view: the window minus the expanded panel (1,084 px in the mock-ups). That is the part the person actually sees, so the numbers on the slider describe the picture in front of them. When the panel collapses or the window is resized the app recomputes the lens to keep the same angle across the new view, with the same 320 ms ease as the panel. Vikram to confirm; the alternative is to measure across the whole window, and then 25% of a 40° view would sit under the panel.'),
        ('Wheel', 'In the Observer view the mouse wheel changes the field of view in steps of 4% per notch (on the same log scale), so scrolling in zooms the lens. While it changes, a pill ("62° horizontal · like a 30 mm lens") shows above the look bar for 1.2 s and the slider moves with it. In the Outside view the wheel still dollies the camera as before.'),
        ('Angles, not pixels', 'The compass tape, the altitude ruler, the labels and the Sun and Moon sizes are all computed with the same lens as the scene. The Sun and Moon readouts ("Angular size 0.53°") never change with the field of view; the disc is drawn at f·tan(size ÷ 2) pixels, so it shrinks as the lens widens. Tape and ruler ticks are placed through the lens, so at 150° they bunch toward the edges. Tick density adapts: 1° ticks when there are 7 px or more per degree, otherwise 5°, 10°, 15° or 30°.'),
        ('Moon demo: Magnify Moon', 'At a true 0.52° the Moon is a 14 px dot in a 40° view, so its face would be invisible. The Observer view therefore gets a "Magnify Moon" slider (×1 to ×60, default ×30, display only, same wording as Magnify sun) and the HUD shows "Angular size 0.52° true, at any field of view". The inset ("The Moon as you see it") is a magnified diagram and is unchanged. Decision for Arjun: this is my addition.'),
        ('Horizon in the Moon lock-on view', 'With the camera locked on the Moon at an altitude of 27° the horizon is 27° below the centre, so a 40° lens (33° tall) cannot show it. "Your up" is always drawn, so the orientation is never lost; the horizon appears once the lens is wide enough (about 63° for a Moon this high).'),
        ('Outside view', 'The Outside mock-ups on the other pages are drawn without perspective, so they cannot show the field of view; I have not faked it. The control is the same and the globe or disc should simply be re-framed. At a wide lens the camera comes close and perspective is strong, at a long lens it backs off: that is what the slider is for.'),
        ('Reduced motion', 'The slider moves the image directly; nothing animates apart from the 320 ms panel ease. No toast animation (the pill appears and disappears).'),
        ('Touch', 'Same slider with a 44 px knob area. No pinch-to-zoom change: pinch zooms the camera as before; the slider is the only way to change the lens on a phone.'),
        ('Tests Siddharth can run', 'The Sun and Moon readouts do not change as the slider moves; the Sun disc diameter in pixels ≈ 2·f·tan(0.26°) at every field of view; tape ticks at the centre line match star azimuths under them; ruler ticks match star altitudes; crossing 110° and 125° does not jump; 10°, 40°, 104° and 180° snap and read correctly; the value survives a demo change, a view change and a reload.'),
    ])
    return b

# ---------------------------------------------------------------- Demo 4: Flight paths
def fl_states():
    s = ''
    n0 = fl.numbers('SYD-SCL', 0.0)
    n34 = fl.numbers('SYD-SCL', -33.9)
    n60 = fl.numbers('SYD-SCL', -60.0)
    s += lab('Matching circle: default, the equator', st_card(fl.match_control(0.0, n0)))
    s += lab('Moved to 34° S, keyboard focus', st_card(fl.match_control(-33.9, n34, focus=True)))
    s += lab('At the limit, 60° S', st_card(fl.match_control(-60.0, n60, at_limit=True)))
    s += lab('North Pole end: the ring becomes a point', st_card(fl.match_control(90.0, fl.numbers('SYD-SCL', 90.0))))
    s += lab('Cruise speed: default 900 km/h', st_card(fl.cruise_control(900)))
    s += lab('Cruise speed: focus, at the 1,000 km/h end', st_card(fl.cruise_control(1000, focus=True)))
    s += lab('Airline time to compare: Block (default)', st_card(fl.basis_control('block')))
    s += lab('Airline time to compare: Airborne', st_card(fl.basis_control('air')))
    anyp = fl.any_two('Perth (PER)', 'Syd', focus='to', results_for=[fl.AIRPORTS['SYD']])
    s += lab('Any two airports: typing in To', st_card(anyp))
    s += lab('A pair that is not in the curated list', st_card(fl.route_card('PER-SYD')))
    s += lab('All routes at this scale (equator)', st_card(fl.all_routes(0.0, True)))
    s += lab('All routes at this scale (34° S)', st_card(fl.all_routes(-33.9, True)))
    return s

def fl_styles():
    def sample(inner, w=150):
        return f'<svg width="{w}" height="26" viewBox="0 0 {w} 26" aria-hidden="true">{inner}</svg>'
    ul = lambda d, w, extra='': f'<path d="{d}" fill="none" stroke="#07090D" stroke-opacity=".6" stroke-width="{w+2.8}" stroke-linecap="round" {extra}/>'
    def ln(col, w=3.2, dash='', op=1):
        da = f' stroke-dasharray="{dash}"' if dash else ''
        return ul('M6,13 L144,13', w, da) + f'<path d="M6,13 L144,13" stroke="{col}" stroke-opacity="{op}" stroke-width="{w}" stroke-linecap="round"{da}/>'
    pl = lambda col, hollow=False: fl.plane(75, 13, 0, col, 24, hollow)
    rows = [
        ('Great-circle route', sample(ln(art.STEEL)) + sample(ln(art.CLAY)), 'Solid, 3.2 px, in the model\'s own tone: steel on the Globe, clay on the Flat disc. Drawn on both models.'),
        ('Straight line on the disc', sample(ln(art.STEEL, 2.4, '8 6', .95)) + sample(ln(art.CLAY, 2.4, '8 6', .95)), 'Dashed, 8 on 6 off, 2.4 px, same tones. On the disc it is a straight line; on the globe it is the same line carried back onto the globe, which curves.'),
        ('Behind the globe', sample(f'<path d="M6,13 L144,13" stroke="{art.STEEL}" stroke-opacity=".45" stroke-width="2" stroke-dasharray="2 5" stroke-linecap="round"/>'), 'Dotted at 45%, for either route on the far side of the globe, so a route that goes round the back can still be followed.'),
        ('Matching circle', sample(f'<circle cx="75" cy="13" r="9" fill="none" stroke="#07090D" stroke-opacity=".88" stroke-width="6.4"/><circle cx="75" cy="13" r="9" fill="none" stroke="{fl.MATCH}" stroke-width="2.6"/>'), 'Match red #EE4E5E, constant 2.6 px, in a near-opaque dark casing 6.4 px wide. Always a closed ring. Not the model tones, and used for nothing else.'),
        ('Planes', sample(pl(art.STEEL), 150) + sample(pl(art.CLAY), 150) + sample(pl(art.STEEL, True), 150), 'Globe plane (steel, filled) flies the great circle on the globe. Flat plane (clay, filled) flies the straight line on the disc. The optional third plane (steel, hollow) flies the globe\'s great-circle route on the disc.'),
    ]
    tr = ''.join(f'<tr><td>{a}</td><td style="width:480px">{b}</td><td>{c}</td></tr>' for a, b, c in rows)
    return f'<section class="spec"><h3>Line and plane styles</h3><table><tr><th>Element</th><th>Sample</th><th>Rule</th></tr>{tr}</table></section>'

def fl_table():
    def block(route, title):
        rows = ''
        for lat0, nm in ((90.0, '90° N, the North Pole'), (45.0, '45° N'), (0.0, '0°, the equator (default)'), (-33.9, '34° S'), (-60.0, '60° S, the limit')):
            n = fl.numbers(route, lat0)
            sp = f'{km(n["sf"])} km/h' if n['rec'] else '—'
            rows += (f'<tr><td>{nm}</td><td>{n["k"]:.3f}</td><td>{km(n["rim"])} km</td><td>{km(n["ring"])} km</td><td>{km(n["df"])} km</td><td>{fl.hm(n["tf"])}</td><td>{sp}</td></tr>')
        eq = fl.equal_lat(*fl.ends(route))
        eqt = f'{fl.lat_txt(eq)}' if eq is not None else 'none in range'
        return (f'<h4 style="margin:18px 0 6px;font:600 15px var(--font-ui)">{title}: flat equals globe at {eqt}</h4><table><tr><th>Matching circle</th><th>k</th><th>Disc radius to the rim</th><th>Ring length</th><th>Flat distance</th><th>Flat time at 900 km/h</th><th>Flat speed needed (block time)</th></tr>{rows}</table>')
    n = fl.numbers('SYD-SCL', 0.0)
    head = f'<p class="caption" style="margin:0 0 4px;font-size:14px">Globe distance for Sydney to Santiago is {km(n["dg"])} km at any setting ({fl.hm(n["tg"])} at 900 km/h; {km(n["sg"])} km/h to match the 12 h 30 m block time). London to New York is {km(fl.numbers("LHR-JFK", 0.0)["dg"])} km. The flat figures change with the matching circle; the table is what the slider does.</p>'
    return f'<section class="spec"><h3>What the matching circle does to the numbers (geometry only; Karan\'s core replaces these)</h3>{head}{block("SYD-SCL", "Sydney to Santiago")}{block("LHR-JFK", "London to New York")}</section>'

def build_flights():
    row = lambda f: '<div class="row-of">' + f + '</div>'
    b = cap('1 · Sydney to Santiago, matching circle at the equator (the default)', 'Globe on the left, Flat disc on the right, both routes on both, the same cruise speed. Seven hours in, the Globe plane is a little over half way and the Flat plane is 43% of the way along a longer line. The red ring is the equator on both models.') + row(fl.flights_stage('SYD-SCL', 0.0, 7.0))
    b += cap('2 · Same route, matching circle at 34° S, keyboard focus on the slider', 'With the ring at Sydney\'s latitude both airports sit on it. The disc shrinks, the straight line shortens and every number on the card changes at once. The card\'s last row finds the circle where the flat line equals the globe distance.') + row(fl.flights_stage('SYD-SCL', -33.9, 7.0, focus='match'))
    b += cap('3 · London to New York, playing, speed 2×, Airborne basis with no airborne figure for this route', 'A northern route. The airline block still shows its block time; the airborne row says "Not in the list yet", and the card says so under the speed row instead of showing a guess.') + row(fl.flights_stage('LHR-JFK', 0.0, 3.0, playing=True, speed='2', basis='air'))
    b += cap('4 · Satellite map, with the third plane on', 'The ring keeps its width and its dark casing over imagery, so it holds on ocean, land and ice. The hollow steel plane flies the globe\'s great-circle route on the disc; the clock gains a fourth tick.') + row(fl.flights_stage('SYD-SCL', -33.9, 5.0, sat=True, third=True))
    b += cap('5 · A pair with no airline schedule', 'Perth to Sydney is not in the curated list. Distances and times at cruise still work; the airline block and the speed row say what is missing. The playhead is being dragged.') + row(fl.flights_stage('PER-SYD', 0.0, 2.0, drag=True))
    b += cap('6 · Route list open', 'Southern routes, Northern routes, Any two airports. The rest of the panel scrolls under it.') + row(fl.flights_stage('SYD-SCL', 0.0, 7.0, open_route=True))
    b += cap('7 · Controls in their states') + '<div class="row-of" style="align-items:flex-start;gap:24px;flex-wrap:wrap;height:auto;min-height:0">' + fl_states() + '</div>'
    b += cap('8 · Tablet, 768 px wide: panel closed and open', 'The two maps sit side by side at 384 px each, the card spans the width with the airline block under it, and the panel is a button at the top right that opens the same 300 px panel over a scrim. The mock-up shows the whole length (1,190 px); on a 1,024 px screen the card and the airline block scroll under the clock, which stays pinned at the bottom. The clock stacks into two rows here (controls above, track below) so its labels have room.') + '<div class="row-of" style="align-items:flex-start;gap:24px">' + fl.tablet_stage() + fl.tablet_stage(panel_open=True) + '</div>'
    b += cap('9 · Phone, 375 px wide: peek, half-open sheet, and the sheet scrolled to the card', 'The maps stack (Globe above Flat); the sheet holds everything else. At this width the card becomes two columns: each row\'s label sits on its own line above the Globe and Flat values.') + '<div class="row-of" style="align-items:flex-start;gap:24px">' + fl.phone_stage(kind='peek') + fl.phone_stage(kind='open') + fl.phone_stage(kind='card') + '</div>'
    b += cap('10 · The comparison card, the airline block and the flight clock at full size') + '<div class="row-of" style="flex-direction:column;align-items:flex-start;gap:16px"><div style="display:flex;gap:16px;align-items:stretch">' + fl.cmp_card('SYD-SCL', 0.0, style='position:static;width:640px') + fl.airlines_block('SYD-SCL', 'block', style='position:static;width:308px') + '</div>' + fl.clock_bar('SYD-SCL', 0.0, 7.0, style='static') + '</div>'
    b += fl_styles() + fl_table()
    b += spec('Flight paths (Demo 4): build notes', [
        ('Where this follows Vikram', 'This revision follows ARCHITECTURE.md 6.4.1 to 6.4.5: two route lines on both models, the model tones for them and red only for the ring; a cruise slider of 600 to 1,000 km/h; a time-basis toggle; play, pause, restart, speed and scrub; a two-column card with "predicts" headings and a fourth row for the matching latitude where flat equals globe; a "What airlines schedule" block with the fixed note; an optional all-routes table; a satellite-safe ring; mock-ups at 1,440, 768 and 375 px.'),
        ('What it is', 'Pick a route and see it on the Globe and on the Flat disc at once, with the distance on each model, the time at a shared cruise speed, the time airlines schedule, and the speed each model would need to match it. There is no model switch and no Observer view: both models are always on screen side by side.'),
        ('Layout at 1,440', 'The stage area is the usual 1,084 px beside the 360 px panel. Top: two model chips and one legend line. Middle: the two maps, 542 px each. Lower: the comparison card (640 px) with the airline block (308 px) beside it, then the flight clock. The card and the block sit side by side rather than one above the other so the maps keep their size; on tablet and phone they stack. The mute bead keeps the bottom-left corner; everything else starts at 96 px.'),
        ('The two maps share one scale', 'Both maps use the same pixels per kilometre, so the ring is the same size on both and the disc visibly grows and shrinks around it as the slider moves: at the equator the disc\'s radius to the rim is twice the globe\'s, at 34° S about 1.2 times, at the North Pole about 3.1 times. The scale is chosen so the larger of the two just fits its half; the 2,000 km scale bars (top left of each half) are therefore always the same length. When two airports are close on a map, the city names drop and only the codes stay, and the distance label moves lower.'),
        ('Two lines on both models', '"Great-circle route" is solid and "Straight line on the disc" is dashed, on both models. On the Flat disc the great circle is a curve and the straight line is straight. On the Globe the great circle is the natural arc and the disc\'s straight line is carried back onto the globe (every point on the disc line is turned back into a latitude and longitude with the inverse of the disc maths), which curves. The tone is the model\'s: steel on the globe, clay on the disc. Each plane flies its own model\'s line: the Globe plane the solid arc, the Flat plane the dashed line.'),
        ('Third plane', 'Optional, off by default (the "Third plane" chip under Labels): a hollow steel plane that flies the globe\'s great-circle route on the disc. It moves at the same cruise speed, so it takes the length of that curve on the disc divided by the speed, which the clock shows as a fourth tick, "Third plane".'),
        ('How the matching circle works', 'The slider picks a latitude φ0 with colatitude c0 = 90° − φ0. The flat disc scales so that the disc circle for that latitude has the same circumference as the globe\'s parallel: k = sin c0 ÷ c0 (k = 1 at the North Pole, 0.637 at the equator, 0.384 at 34° S, 0.191 at 60° S). A point at colatitude c sits at radius k·R·c from the centre, so the radius to the rim is k·π·R. Straight-line distance on the disc is the ordinary distance between the two points on that disc.'),
        ('Slider and readout', 'From 90° N to 60° S, default 0° (the equator, 60% along), marks "North Pole", "Equator" and "60° S (limit)". Step 1°; Shift for 0.1°. A live line under the slider reads, for example, "Matching latitude 0° (Equator) · scale 0.637 · disc radius 12,742 km · ring 40,030 km", and one more line says why it stops: "Stops at 60° S: beyond that the disc shrinks towards a point." At the limit that line goes to full ivory. A "Back to the equator" button appears when it is anywhere else. The knob has a red halo and the filled track is red so the control reads as belonging to the ring. The line is not a live region while dragging (it would chatter); the slider\'s own value text carries the announcement.'),
        ('The ring', 'Match red #EE4E5E, constant 2.6 px (it does not thin or thicken with zoom), inside a near-opaque dark casing 6.4 px wide. The casing is what makes it hold on every map: the ring against the casing is 5.6 to 1, and with the casing at 88% opacity the worst case, over white ice, still leaves 4.3 to 1 (over mid-green land 5.0 to 1; the 3 to 1 minimum for graphics is met everywhere). Red alone would not: on white ice 3.3 to 1, on light cloud 2.6 to 1, on mid-green land 1.1 to 1. Always a closed ring, with its own label pill on each map. On the globe, the front is solid and the back dotted at 50%. If the parallel is entirely behind the globe the pill sits under it and says "(other side)".'),
        ('Planes and the clock', 'A plane per model at the same cruise speed from the same start. The Globe plane lands first on Sydney to Santiago at the equator setting (the flat line is longer there) and the Flat plane lands first once the ring is south of about 26° S; each stops at its airport and the clock runs until the last plane lands. The flight clock has play and pause, the clock time, a track to the last arrival with ticks for "Globe", "Flat" and "Block" or "Airborne" (each with its time, the airline basis the toggle chose), a draggable playhead (it shows a time tooltip while dragged; keyboard: arrow keys move 10 minutes, Page Up and Page Down an hour), restart, and a speed control of 1×, 2×, 4× and 8× (1× is one hour of flight per second). Reduced motion: no animation; the clock is a scrubber.'),
        ('Comparison card', 'Columns: Globe model predicts, Flat model predicts. Rows: Distance; Time at the cruise speed; Speed needed to match the block or airborne time (the toggle decides which), with the ratio to the cruise speed under each ("1.45× cruise"); and Matching latitude where flat equals globe (found numerically; a "Show this circle" button sets the slider to it; "No circle between 90° N and 60° S" when there is none). Distances to the nearest km, times to the minute, speeds to the nearest km/h.'),
        ('What airlines schedule', 'A block beside the card (below it on tablet and phone): flight and airline and route; the block time and the airborne time, each with its period ("Scheduled for 13 Dec 2026" or "Route average, period not stated by the source"), a link to the source and the date checked; the row for the chosen basis has a bright left rule. A figure that is not available says "Not in the list yet". The fixed note sits at the foot of the block: "Scheduled times include taxi, winds, routing and traffic, which neither model includes. The speeds are distance divided by time, not measured speeds." A pair with no curated route shows "No schedule in the list yet" and the note. This replaces the earlier "What cameras record" column: a schedule is not a recording.'),
        ('Airline time to compare', 'A two-way control, Block or Airborne, default Block because every curated route has one. When the chosen basis has no figure for the route, the speed row shows dashes with "No airborne time yet" and the clock drops that tick; nothing is guessed.'),
        ('Tone', 'Neutral throughout: "predicts", "needed to match", "what airlines schedule". No "impossible", no "wrong", no verdict colours (the red is only for the ring). The card shows numbers and the note says what they are.'),
        ('Figures in these mock-ups', 'Airport positions are from OurAirports (public domain), downloaded 17 Dec 2026. Sydney to Santiago: block 12 h 30 m, scheduled for 13 Dec 2026 (FlightStats, QF27, checked 17 Dec 2026); airborne 12 h 04 m, route average (Flightradar24, QF27 history, checked 17 Dec 2026; the page does not say over what period). London to New York: block 8 h 00 m, scheduled for 9 Dec 2026 (FlightStats, BA117, checked 17 Dec 2026); no airborne figure was found, which is why that route shows the empty state. Distances and flat figures are my geometry; the globe distances (11,340 km and 5,540 km) agree with the usual published figures, for Karan\'s tests to establish with a cited source. The 900 km/h default is Vikram\'s spec; the cited typical cruise figure is Karan\'s.'),
        ('Route picker', 'The selected route is a card with the airport codes in the serif face, the cities, the flight number and airline when the curated list has them, and a swap button (44 px). "Change route" opens the list: Southern routes (Sydney to Santiago, Perth to Johannesburg, Sydney to Johannesburg, Melbourne to Santiago, Johannesburg to São Paulo), Northern routes (London to New York, Los Angeles to Tokyo), then "Any two airports" with From and To search (name, IATA code or city; results from OurAirports, large and medium airports with scheduled service). Karan\'s curated file decides the final list; the group scrolls if it is long.'),
        ('Cruise speed', 'Slider from 600 to 1,000 km/h, default 900 (a tick marks it). It changes the time rows, the speed ratios and the clock; never the distances.'),
        ('All routes at this scale', 'An optional accordion in the panel: one row per curated route with Globe km, Flat km and the ratio at the current matching circle. It lets you watch the whole set move as the slider moves. Closed by default.'),
        ('Labels and map', 'Labels chips: Airports, Distances, Grid and Third plane. Map: Line art or Satellite, as in the other demos.'),
        ('Footer slot', 'The panel foot carries the same hidden "Support the project" slot as the other screens, beside the studio line; it takes no space until Kyle switches it on.'),
        ('Tablet (768)', 'The maps are side by side at 384 px, cropped to the part that matters; the legend wraps; the card and the airline block stack under them at full width; the clock sits above the mute bead\'s row, starting at 84 px. The panel is closed to a button at the top right, and opens as the usual 300 px panel over a scrim.'),
        ('Phone (375)', 'The maps stack, Globe above Flat. The panel is a bottom sheet: the peek shows the route name, the matching latitude and a mini clock (play, time, track); the open sheet holds the route, matching circle, card, airline block and the other controls in that order. The card goes to two columns: each row\'s label on its own line, then Globe and Flat values side by side. The mute bead moves to the top right, as on every phone screen.'),
        ('What is not here', 'No field-of-view slider: both maps are orthographic or flat-on, so there is no perspective for it to change. No Observer view in v1. No flight-number field in v1 (live lookup is phase 2).'),
        ('Tests Siddharth can run', 'Default is the equator, and the ring length readout is identical on both models at every setting. Moving the slider changes only the flat figures and the disc size, never the globe figures. At the North Pole end k = 1 and the rim radius is 20,015 km; at the equator it is 12,742 km. Both planes use the same cruise speed; the time rows equal distance ÷ speed. Flipping Block and Airborne changes only the speed row, the tick and the highlighted airline row. A route with no figure for the chosen basis shows dashes. The slider cannot go beyond 60° S. The ring keeps its width at any zoom and stays visible on the satellite map. The card shows two columns at 375 px.'),
    ])
    return b

# ---------------------------------------------------------------- 404, legal
def build_pages():
    gv = art.title_globe(1440, 900, 420, 1100, 760, 'p4')
    nf = (f'<div class="title-block" style="width:520px"><span class="eyebrow">Error 404</span><h1 style="font:400 88px/0.95 var(--font-display);letter-spacing:-0.03em;margin:0 0 24px">We can\'t find that page</h1><p style="margin:0 0 32px;max-width:40ch;font-size:18px;color:var(--ivory-300)">The link may be old, or the page may have moved.</p><button class="btn primary">Back to the title screen</button></div>')
    foot = (f'<footer class="page-foot">{studio_credit()}<nav><a href="#">Privacy</a><a href="#">Terms</a><a href="#">Sources and credits</a>{support_slot()}</nav></footer>')
    foot_fx = foot.replace('class="page-foot"', 'class="page-foot fixed"')
    b = cap('404', 'Same cinematic ground as the title, one primary action, the studio credit in the footer.') + '<div class="row-of">' + stage(gv, nf + foot_fx, label='404 page') + '</div>'
    legal = (f'<div class="stage" style="background:#0C0F16;display:flex;justify-content:center;padding:64px 0">{mute_bead()}<article style="width:680px"><button class="btn quiet" style="margin-left:-12px">{ico("arrow-left")}Back</button>'
             f'<h1 style="font:var(--t-h1);margin:24px 0 8px">Privacy</h1><p class="caption" style="margin:0 0 32px">Operator: Serious Goose Media. Last updated: [date to confirm]</p>'
             f'<h2 style="font:var(--t-h2);margin:0 0 8px">What this site collects</h2><p style="font-size:17px;line-height:1.6;color:var(--ivory-300);max-width:65ch">Nothing about you. Parallax sets no cookies and loads no analytics. When you search for a place, the words you type are sent to Open-Meteo (open-meteo.com) so it can return matching places. Your settings (volume, motion, quality) are stored only in your browser.</p>'
             f'<h2 style="font:var(--t-h2);margin:32px 0 8px">Contact</h2><p style="font-size:17px;line-height:1.6;color:var(--ivory-300)">[contact address to be supplied by Kyle]</p>{foot}</article></div>')
    credits = (f'<div class="stage" style="background:#0C0F16;display:flex;justify-content:center;padding:64px 0">{mute_bead()}<article style="width:680px"><button class="btn quiet" style="margin-left:-12px">{ico("arrow-left")}Back</button>'
               f'<h1 style="font:var(--t-h1);margin:24px 0 16px">Sources and credits</h1><div class="credit-stack" style="margin:0 0 32px">{project_credit()}{studio_credit()}</div>'
               f'<h2 style="font:var(--t-h2);margin:0 0 8px">Photographs</h2><p style="font-size:17px;line-height:1.6;color:var(--ivory-300);max-width:65ch">Each photo is shown with its photographer, licence and a link to the original file page. Full list: one line per photo, same wording as the photo card.</p>'
               f'<h2 style="font:var(--t-h2);margin:32px 0 8px">Data and tools</h2><p style="font-size:17px;line-height:1.6;color:var(--ivory-300);max-width:65ch">Place search: Open-Meteo (CC BY 4.0). Star positions: Yale Bright Star Catalogue. Land outlines: Natural Earth. 3D: three.js (MIT). Satellite imagery: NASA Visible Earth, Blue Marble (Reto Stöckli, NASA Earth Observatory), public domain. Moon map: NASA Scientific Visualization Studio, CGI Moon Kit, LROC colour map (Ernie Wright, Noah Petro; NASA/GSFC/Arizona State University), public domain. Moon photographs: Gregory H. Revera (CC BY-SA 3.0) and Fedaro (CC BY-SA 4.0). Airports: OurAirports (public domain). Scheduled flight times: as cited on each route. Type: Instrument Serif and Geist (SIL OFL). Icons: Lucide (ISC). Music: Kyle Davis [licence wording to confirm]. Source code: MIT licence [repository link, added when the repo is public].</p>{foot}</article></div>')
    b += cap('Privacy (Terms is the same layout)', 'Operator named Serious Goose Media. The contact address stays a placeholder until Kyle supplies one; nothing is invented.') + '<div class="row-of">' + legal + '</div>'
    b += cap('Sources and credits', 'The studio line sits directly under the page title, then the photo, data and type credits.') + '<div class="row-of">' + credits + '</div>'
    b += spec('Project credit and support slot (round 2, Kyle\'s credit)', [
        ('Project credit', '"A project by Kyle Davis", the same studio-credit style as the studio line, stacked directly above "A Serious Goose Media app" with 8 px between lines. Same type (serif italic 17 px for "A project by", Geist 500, 13 px, caps, tracking 0.16em for the name), same colours, so the two read as one credit block, the person first and the studio second. "Kyle Davis" is plain text, not a link. Source text is mixed case; the caps are CSS only.'),
        ('Where', 'Title screen: the stack sits bottom-left at the 96 px line, 40 px from the bottom, fading in at 1,800 ms with the studio line. Credits page: directly under the page title, stacked. The panel footer inside the demos keeps only the studio line, so the demos do not carry a second line. The 404, Privacy and Terms footers keep the studio line only, too. Say if Kyle wants his name there as well.'),
        ('Support the project: the slot', 'A reserved link, <code>&lt;a class="support-link" hidden&gt;Support the project&lt;/a&gt;</code>. It is hidden (the HTML <code>hidden</code> attribute, so it is gone from the layout and from screen readers) until Kyle confirms the platform. A single config flag or the presence of a URL in settings turns it on; the target and link text are data, not design.'),
        ('Where it appears when on', 'Title screen: bottom-left, on the credit baseline, 40 px to the right of the credit stack (frame 4 above). Credits page and the other text pages: last item in the footer navigation, after "Sources and credits". It is a quiet text link (14 px, ivory-300, underline on hover and focus), not a button, so the title screen still has one primary action. It opens in a new tab with rel="noopener noreferrer", and the destination site is named in the link label if the platform needs it ("Support the project on Ko-fi").'),
        ('Nothing shifts', 'The slot is positioned in a row at the end of the credit line, so switching it on adds no height and moves no other element. Hit area is 44 px high (min-height with a matching negative margin, so the layout height stays that of the text).'),
        ('Why not a bead or a button', 'A filled or glass control would compete with the primary action and read as a pitch. A line of text at the foot says it is there and no more. No icon, no heart, no coin.'),
        ('Open question', 'Wording is "Support the project" as asked. If the platform is a tip jar rather than a project fund, "Say thanks" or "Buy me a coffee" would be warmer; Kyle\'s call.')])
    b += spec('Studio credit: "A Serious Goose Media app"', [
        ('Reads as', 'The studio card at the start of a game, not a brand block. Three parts on one baseline: "A" and "app" in Instrument Serif italic 17 px (ivory-300), "SERIOUS GOOSE MEDIA" in Geist 500, 13 px, uppercase, tracking 0.16em (ivory-100). 8 px between parts. Source text is mixed case ("Serious Goose Media"); the caps are CSS only, so screen readers and copy/paste get normal words.'),
        ('Title screen', 'Bottom-left, on the same 96 px line as the wordmark, 40 px from the bottom. Two lines (see "Project credit and support slot" below): "A project by Kyle Davis" above "A Serious Goose Media app". It fades in last, at 1,800 ms, after the menu. It sits on the dark wash, 10:1 or better. No link, no hover, no logo, no goose.'),
        ('Panel footer', 'Centred under the Music/Effects card, one line, scaled down: serif 15 px, caps 12 px, tracking 0.14em. It adds about 30 px, so the panel body scrolls slightly sooner; nothing else moves. Purely a label, not a link.'),
        ('Page footers (Privacy, Terms, Credits, 404)', 'On the text pages: a hairline rule, then the credit on the left and "Privacy · Terms · Sources and credits" on the right, 14 px ivory-300. On the 404 and the demo menu the same row sits 32 px from the bottom edge, 96 px in from the sides, with no rule.'),
        ('Credits page', 'Directly under the page title, before the photo credits: "A project by Kyle Davis" then "A Serious Goose Media app", stacked.'),
        ('Do not', 'Do not put it inside a button or give it a filled background; do not make it bigger than the wordmark\'s eyebrow line; do not repeat it in the demo HUD.'),
        ('Reduced motion', 'The 1,800 ms delay is dropped and it fades with everything else over 120 ms.'),
        ('Meta', '<code>&lt;meta name="author" content="Kyle Davis, Serious Goose Media"&gt;</code>.')])
    b += spec('Footer and checklist', [
        ('Footer', 'A quiet single line at the bottom of the title screen and the menu: Privacy · Terms · Sources and credits. Not shown in demos (the panel has no room, and "Sources and credits" is reachable from the menu).'),
        ('Cookie banner', 'Not needed in v1: no cookies, no analytics. If analytics is added later, the banner is designed then.'),
        ('Open Graph image', 'A 1200×630 still of the title hero (Globe) with the wordmark and the studio line. I will export it once the hero is final.')])
    return b

def build_index():
    cards = [('title.html', 'Title screen and settings', 'Cinematic hero that alternates between the Globe and the Flat disc, staggered menu fade-in, settings dialog.'),
             ('menu.html', 'Demo menu', 'Three full-height panels, hover widening, one primary button.'),
             ('demo-stars.html', 'Star trails', 'Outside and observer views in both models, HUD, search, compare, enlarged photo.'),
             ('demo-sun.html', 'Sunrise and sunset', 'Terminator and spotlight sun, time scrubber, model parameters.'),
             ('fov.html', 'Field of view', 'The lens slider: six named marks from telephoto to fisheye, fisheye projection above 110°, true sizes and rulers at every angle.'),
             ('mute.html', 'Mute', 'One global mute bead, bottom-left on every screen (top-right on a phone), with the M key, remembered choice and a 150 ms fade.'),
             ('places.html', 'Quick picks', 'The shared list of places: poles, equator, cities and observatories, as chips and as a list in the Moon demo.'),
             ('outside-camera.html', 'Outside camera', 'Free orbit and roll, Reset view, switch behaviour, and the Polaris and Sigma Octantis sightlines from the pin.'),
             ('demo-flights.html', 'Flight paths', 'Demo 4: a route on the Globe and the Flat disc, the red matching circle, distance and time on each model, and the speed each would need.'),
             ('demo-moon.html', 'The Moon\'s face', 'Demo 3: travel between two cities with the camera on the Moon. Inset, fade, flat-model parameters, photos.'),
             ('map-style.html', 'Map style', 'Line art or Satellite: where the switch sits, loading and failure, night side, light radius and graticule over real imagery.'),
             ('components.html', 'Components', 'Colour, contrast, type, glass panel anatomy, states and fallbacks.'),
             ('motion.html', 'Motion and morph', 'Morph diagram, fly-to curve, durations, reduced motion.'),
             ('responsive.html', 'Tablet and phone', 'Panel becomes a bottom sheet.'),
             ('pages.html', '404 and legal', 'Launch-checklist pages.')]
    rows = ''.join(f'<tr><td><a href="{h}" style="color:var(--ivory-100)">{n}</a></td><td>{d}</td></tr>' for h, n, d in cards)
    b = f'<section class="spec"><h3>What is here</h3><table><tr><th>Page</th><th>Covers</th></tr>{rows}</table></section>'
    b += spec('How to read these', [
        ('Mock-ups, not screenshots', 'The 3D views are drawn as SVG from real map data (Natural Earth, public domain) and a short list of real bright stars. Layout, colour, type, copy and the panel are the real design; the scenes show what the three.js scenes should look like.'),
        ('Numbers', 'Star and sun positions in the mock-ups come from simple geometry with the team\'s default flat-model parameters (sun height 5,000 km, sun diameter 52 km, lit circle 14,153 km, star dome a half-ellipsoid with a 5,000 km apex). All are labelled "assumed" because no source gives a complete set. Karan\'s core replaces my numbers; do not quote them.'),
        ('Photos', 'Two real photos with verified credit: Gemini North star trails (NOIRLab, CC BY 4.0) and an ESO sunset (CC BY 4.0). They illustrate the card; Karan\'s manifest decides the final set.'),
        ('Tokens', '<code>tokens.css</code> then <code>ui.css</code>. Both are plain CSS and can be lifted as they are.')])
    return b

def build_all():
    pages = {
        'index.html': page('Parallax: visual direction', 'index.html', 'Restrained, cinematic, matte. Ivory on ink, with colour reserved for meaning: steel for the Globe, clay for the Flat disc, amber for the sun.', build_index()),
        'title.html': page('Title screen and settings', 'title.html', 'Halo-style, but quiet: a slow orbit, a serif wordmark, a menu that fades in.', build_title()),
        'menu.html': page('Demo menu', 'menu.html', 'Choose a demo.', build_menu()),
        'demo-stars.html': page('Demo: Star trails', 'demo-stars.html', 'The panel layout here is the standard for every demo.', build_stars()),
        'demo-sun.html': page('Demo: Sunrise and sunset', 'demo-sun.html', 'Same panel, different middle section.', build_sun()),
        'fov.html': page('Field of view (lens)', 'fov.html', 'Round 2, item 14: one field-of-view slider in the View section of every demo, with named lens marks.', build_fov()),
        'mute.html': page('Global mute', 'mute.html', 'Round 2, item 13: one mute bead on every screen, bottom-left.', build_mute()),
        'places.html': page('Quick-pick places', 'places.html', 'Round 2, item 12: one list of places shared by every demo, with a grouped layout under Place search.', build_places()),
        'outside-camera.html': page('Outside camera and pole sightlines', 'outside-camera.html', 'Round 2: free orbit, Reset view, a predictable Outside and Observer switch, and lines from the pin toward Polaris and Sigma Octantis.', build_camera()),
        'demo-flights.html': page('Demo: Flight paths', 'demo-flights.html', 'Demo 4. A route on the Globe and on the Flat disc, with a matching circle that links the two.', build_flights()),
        'demo-moon.html': page('Demo: The Moon\'s face', 'demo-moon.html', 'Demo 3. Same panel, a journey instead of a clock.', build_moon()),
        'map-style.html': page('Map style: line art and satellite', 'map-style.html', 'A Map switch in the panel. Line art stays the default; Satellite shows real Earth colours on the globe and the disc.', build_map()),
        'components.html': page('Components and tokens', 'components.html', 'Everything the build needs, with the contrast measured.', build_components()),
        'motion.html': page('Motion and the morph', 'motion.html', 'Fast, physical, purposeful; nothing decorative.', build_motion()),
        'responsive.html': page('Tablet and phone', 'responsive.html', 'Desktop first, usable on tablet, simplified on phone.', build_responsive()),
        'pages.html': page('404, privacy and terms', 'pages.html', 'Launch checklist pages.', build_pages()),
    }
    for n, h in pages.items(): open(OUT + n, 'w').write(h)
    print('wrote', sorted(pages))

if __name__ == '__main__':
    build_all()
