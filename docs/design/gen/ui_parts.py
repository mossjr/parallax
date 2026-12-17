import os
_HERE = os.path.dirname(os.path.abspath(__file__))
"""HTML parts for the Parallax mock-ups: icons, segmented control, sliders, the glass panel."""
import re, os, math
ICON_DIR = os.path.join(_HERE, 'icons/')
_cache = {}

def ico(name, cls=''):
    if name not in _cache:
        t = open(ICON_DIR + name + '.svg').read()
        _cache[name] = re.search(r'<svg[^>]*>(.*)</svg>', t, re.S).group(1).strip()
    return f'<svg class="ico {cls}" viewBox="0 0 24 24" aria-hidden="true">{_cache[name]}</svg>'

def seg(items, sel, label=''):
    n = len(items); idx = [i for i, it in enumerate(items) if it[0] == sel][0]
    b = ''
    for i, it in enumerate(items):
        key = f'<span class="key {it[3]}"></span>' if len(it) > 3 and it[3] else ''
        ic = ico(it[2]) if it[2] else ''
        b += f'<button aria-pressed="{"true" if i == idx else "false"}">{key}{ic}{it[1]}</button>'
    return f'<div class="seg" role="group" aria-label="{label}" style="--n:{n};--i:{idx}"><span class="pill"></span>{b}</div>'

def slider(pct, ticks=(), cls='', style=''):
    t = ''.join(f'<i class="tick" style="left:{x}%"></i>' for x in ticks)
    return f'<div class="slider {cls}" role="slider" aria-valuenow="{pct}" style="--v:{pct}%;{style}"><span class="track"></span><span class="fill"></span>{t}<span class="knob"></span></div>'

def field_label(text, value=''):
    v = f'<span class="num">{value}</span>' if value else ''
    return f'<div class="field-label"><span class="eyebrow">{text}</span>{v}</div>'

def chips(items):
    return '<div class="chips">' + ''.join(f'<button class="chip" aria-pressed="{"true" if on else "false"}">{ico("check") if on else ""}{t}</button>' for t, on in items) + '</div>'

def search(value='', placeholder='Search for a place', focus=False):
    st = ' style="border-color:var(--line-3);outline:2px solid var(--focus);outline-offset:2px"' if focus else ''
    cur = '<span style="display:inline-block;width:1.5px;height:18px;background:var(--ivory-100);vertical-align:-3px;margin-left:1px"></span>' if focus else ''
    val = f'<span style="flex:1;font-size:15px;color:var(--ivory-100);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{value}{cur}</span>' if value else f'<input aria-label="Search for a place" placeholder="{placeholder}">'
    clear = f'<button aria-label="Clear" style="color:var(--ivory-300);display:flex">{ico("x","sm")}</button>' if value else ''
    return f'<div class="search"{st}>{ico("search")}{val}{clear}</div>'

def results(items, hl=0):
    li = ''.join(f'<li class="{"hl" if i == hl else ""}">{ico("map-pin")}<span class="t">{a}<small>{b}</small></span><span class="c">{c}</span></li>' for i, (a, b, c) in enumerate(items))
    return f'<ul class="results" role="listbox">{li}<li class="src" style="display:block;padding:6px 10px 4px;font-size:12px;color:var(--ivory-300)">Place names from Open-Meteo</li></ul>'

def photo_card(src, kind, title, credit_html, n='1 of 6', alt=''):
    return f'''<div class="card photo"><div class="img"><img src="{src}" alt="{alt}"><span class="kind">{kind}</span><button class="enlarge" aria-label="Enlarge photo">{ico("maximize-2","sm")}</button>
<div class="step"><button aria-label="Previous photo">{ico("chevron-left","sm")}</button><span class="n">{n}</span><button aria-label="Next photo">{ico("chevron-right","sm")}</button></div></div>
<div class="meta"><b>{title}</b><span class="cr">{credit_html}</span></div></div>'''

def mute_bead(muted=False, tip=False, focus=False, pulse=False, extra_cls=''):
    """Global mute. One button for all audio (master gain). aria-pressed is TRUE when muted."""
    icon = 'volume-x' if muted else 'volume-2'
    label = 'Unmute (M)' if muted else 'Mute (M)'   # tooltip says what the click will do; the accessible name stays 'Mute' (aria-pressed carries the state)
    tp = f'<span class="mute-tip" role="tooltip">{label}</span>' if tip else ''
    st = ' style="outline:2px solid var(--focus);outline-offset:2px"' if focus else ''
    return (f'<button class="mute-bead{" pulse" if pulse else ""} {extra_cls}" aria-pressed="{"true" if muted else "false"}" aria-label="Mute" aria-keyshortcuts="M" title="{label}"{st}>'
            f'{ico(icon)}{tp}</button>')

def mute_bubble(side='right'):
    """First-visit prompt beside the mute bead. 'right' for the bottom-left bead (arrow points left at it), 'below' for the phone bead (top right, arrow points up)."""
    return f'<div class="mute-bubble {side}" role="status" aria-live="polite"><span>Want to listen to the music?</span></div>'

def add_bubble(html, side='right'):
    """put the bubble just after the first mute bead inside already-built stage markup"""
    i = html.index('class="mute-bead')
    j = html.index('</button>', i) + len('</button>')
    return html[:j] + mute_bubble(side) + html[j:]

def sound_card(muted=False):
    def row(icon, v, val):
        return f'<div class="slider-row"><span style="color:var(--ivory-300);display:flex" aria-hidden="true">{ico(icon)}</span>{slider(v)}<span class="num">{val}</span></div>'
    off = ('<div class="note" style="padding:2px 4px 4px">Sound is off. Your levels are kept. Press <kbd>M</kbd> or the speaker, bottom left, to turn it back on.</div>' if muted else '')
    dim = ' style="opacity:.5"' if muted else ''
    return (f'<div class="card pad" style="display:flex;flex-direction:column;gap:2px;padding:10px 12px"><div{dim}>{row("music", 40, "40")}{row("volume-2", 65, "65")}</div>{off}</div>'
            f'<div class="panel-credit"><p class="studio-credit"><i>A</i><b>Serious Goose Media</b><i>app</i></p><a class="support-link" href="#" hidden>Support the project</a></div>')

def accordion(title, body, open_=True, right=''):
    return (f'<details class="accordion"{" open" if open_ else ""}><summary>{title}<span style="display:flex;align-items:center;gap:8px;color:var(--ivory-300)">{right}<span class="chev">{ico("chevron-down")}</span></span></summary>'
            f'<div style="padding:4px 0 4px;display:flex;flex-direction:column;gap:12px">{body}</div></details>')

def head(title, back=True):
    return (f'<div class="panel-head"><button class="bead" aria-label="Back to demos">{ico("arrow-left")}</button><h1>{title}</h1>'
            f'<button class="bead" aria-label="Collapse panel" aria-expanded="true">{ico("panel-right-close")}</button></div>')

def map_row(state='line'):
    """Map style control (outside view only). state: line | sat | loading | error."""
    sel = 'sat' if state in ('sat', 'loading') else 'line'
    s = seg([('line', 'Line art', None, ''), ('sat', 'Satellite', None, '')], sel, 'Map')
    extra = ''
    if state == 'sat':
        extra = '<div class="note" style="margin-top:6px">Imagery: NASA Blue Marble, public domain.</div>'
    elif state == 'loading':
        extra = '<div class="progress" role="progressbar" aria-label="Loading the satellite map"><i></i></div><div class="note" style="margin-top:6px">Loading the satellite map, about 1 MB. Line art stays until it is ready.</div>'
    elif state == 'error':
        extra = f'<div class="note" style="margin-top:6px">The satellite map didn\'t load, so this is still line art. <button class="btn quiet sm" style="height:28px;padding:0 8px;margin-left:4px">{ico("rotate-cw","sm")}Try again</button></div>'
    return f'<div>{field_label("Map")}{s}{extra}</div>'

def reset_button(turned=False):
    cls = 'ghost' if turned else 'quiet'
    return f'<div class="reset-row"><button class="btn {cls} sm" style="height:44px" aria-keyshortcuts="R">{ico("rotate-ccw","sm")}Reset view<kbd>R</kbd></button></div>'

def turned_chip(text='View is turned', left=268):
    return (f'<div class="chip-glass turned" style="top:24px;left:{left}px" role="status">{ico("orbit","sm")}{text}'
            f'<button class="btn quiet sm over-art" aria-keyshortcuts="R">Reset view<kbd>R</kbd></button></div>')

def model_view(model, view, three=False, mapstyle='line', reset='quiet', fov=40.0, fov_info=False, fov_focus=False):
    items = [('globe', 'Globe', None, 'globe'), ('flat', 'Flat', None, 'flat')]
    if three: items.append(('both', 'Both', 'columns-2', ''))
    m = seg(items, model, 'Model')
    v = seg([('outside', 'Outside', 'orbit', ''), ('observer', 'Observer', 'eye', '')], view, 'View')
    rs = reset_button(reset == 'turned') if reset else ''
    mp = map_row(mapstyle) if view == 'outside' else ''
    fv = fov_control(fov, fov_focus, fov_info) if fov else ''
    return f'<div style="display:flex;flex-direction:column;gap:14px"><div style="display:flex;flex-direction:column;gap:8px">{m}{v}</div>{fv}{rs}{mp}</div>'

def labels_chips(items, note='Remembered on this device.'):
    return f'<div>{field_label("Labels")}' + chips(items) + f'<div class="note" style="margin-top:6px">{note}</div></div>'

def params_acc(demo, model, open_=False):
    """Model parameters, per demo: each demo shows only the values that matter there."""
    flat = model != 'globe'
    if demo == 'stars':
        if flat:
            rows = [('Star dome apex', '5,000', 'km')]
            note = 'Assumed value. The dome falls to zero height at the rim. Sun values are in the Sunrise and sunset demo.'
        else:
            rows = [('Star distance', 'Very far', '')]
            note = 'Fixed in this model: the stars are treated as infinitely far away, so there is nothing to adjust here.'
    else:
        if flat:
            rows = [('Sun height', '5,000', 'km'), ('Sun diameter', '52', 'km'), ('Light radius', '14,153', 'km')]
            note = 'Assumed values, not a published standard. The light radius is our own calibration: it gives the equator a 12-hour day at the equinox. Change any of them and the scene updates.'
        else:
            rows = [('Earth radius', '6,371', 'km'), ('Axial tilt', '23.44', '°'), ('Sun distance', '149.6 M', 'km')]
            note = 'Fixed in this model. Shown so you can see what it assumes.'
    prow = ''.join(f'<div class="row" style="min-height:40px"><span class="k">{k}</span><span class="field">{v}<small>{u}</small></span></div>' for k, v, u in rows)
    body = f'<div class="rows">{prow}</div><div class="note">{note}</div>' + (f'<button class="btn quiet sm" style="align-self:flex-start">{ico("rotate-ccw","sm")}Reset to defaults</button>' if flat else '')
    return accordion('Model parameters', body, open_=open_, right=f'<span class="caption">{"Assumed" if flat else "Fixed"}</span>')

def rail(active='search'):
    def b(name, icon, dot=None, on=False):
        d = f'<i class="dot" style="background:{dot}"></i>' if dot else ''
        return f'<button class="bead{" on" if on else ""}" aria-label="{name}">{ico(icon)}{d}</button>'
    inner = (b('Expand panel', 'panel-right-open') + '<hr class="hairline" style="width:28px">' + b('Search', 'search', on=active == 'search') + b('Model: Globe', 'globe', 'var(--model-globe)') + b('View: Observer', 'eye') +
             b('Star trails settings', 'sliders-horizontal') + b('What cameras record', 'image') + b('Sound', 'volume-2') + '<span class="gap"></span>' + b('Back to demos', 'arrow-left'))
    return f'<aside class="panel collapsed" aria-label="Controls (collapsed)"><div class="rail" style="height:100%">{inner}</div></aside>'

def hud_compass(az, heading_label, fov=40.0):
    """Compass tape. Tick positions use the same lens as the scene, so the tape lines up with what is below it:
    it is a ruler of angle, not of pixels. Tick density adapts to the pixels per degree at the centre."""
    import sky
    ln = sky.Lens(fov, 542.0)
    ppd = ln.ppd()
    minor = next(s for s in (1, 5, 10, 15, 30) if ppd * s >= 7)
    labs_step = next(s for s in (1, 2, 5, 10, 15, 30, 45) if ppd * s >= 46)
    ticks = ''; labs = ''
    names = {0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW'}
    span = 100
    lo = int(az - span); hi = int(az + span)
    for a in range(lo - lo % minor, hi + 1, minor):
        d = a - az
        r = ln.r(abs(math.radians(d))) * (1 if d >= 0 else -1)
        x = 280 + r
        if x < 4 or x > 556: continue
        aa = a % 360
        card = aa % 45 == 0
        h = 26 if card else (16 if aa % labs_step == 0 else 8)
        ticks += f'<span class="tick" style="left:{x:.1f}px;height:{h}px"></span>'
        if card and 26 < x < 534: labs += f'<span class="lab cardinal" style="left:{x:.1f}px">{names[aa]}</span>'
        elif (not card) and aa % labs_step == 0 and abs(x - 280) > 30 and 20 < x < 540: labs += f'<span class="lab" style="left:{x:.1f}px;font-size:12px;font-weight:500">{aa}</span>'
    return f'<div class="compass" role="img" aria-label="Facing {heading_label}">{ticks}{labs}<span class="centre"></span></div>'

def readout(rows, title='Where you are looking'):
    r = ''.join(f'<span class="k">{k}</span><span class="v">{v}</span>' for k, v in rows)
    return f'<h3>{title}</h3><div class="readout">{r}</div>'


def look_bar(sel='S'):
    def b(k, ic): return f'<button aria-pressed="{"true" if k == sel else "false"}" aria-label="Look {k}">{ico(ic)}{k}</button>'
    return f'<div class="lookbar" role="group" aria-label="Look direction">{b("N","arrow-up")}{b("E","arrow-right")}{b("S","arrow-down")}{b("W","arrow-left")}{b("Up","chevron-up")}</div>'


# ---------------------------------------------------------------- quick picks (one app-level list, shared by every demo)
# Labels only. Coordinates come from Karan's verified data file (src/app/places.ts or the core data file), never from the design.
QUICK = [
    ('Poles & equator', [
        ('North Pole', 'North Pole (90° N)', ''),
        ('Alert, Nunavut', 'Alert, Nunavut, Canada', ''),
        ('South Pole', 'South Pole, Amundsen–Scott Station (90° S)', ''),
        ('Equator · Quito', 'Quito, Ecuador (on the equator)', ''),
    ]),
    ('Cities', [
        ('Calgary', 'Calgary, Alberta, Canada', ''),
        ('Hervey Bay', 'Hervey Bay, Queensland, Australia', ''),
        ('London', 'London, United Kingdom', ''),
    ]),
    ('Observatories', [
        ('Paranal', 'Paranal Observatory, Atacama, Chile', ''),
        ('Mauna Kea', 'Mauna Kea Observatories, Hawaii', ''),
        ('Siding Spring', 'Siding Spring Observatory, New South Wales, Australia', ''),
        ('Roque de los Muchachos', 'Roque de los Muchachos, La Palma, Canary Islands', ''),
    ]),
]
FULL = {a: b for _, items in QUICK for a, b, _n in items}
SHORT_BY_FULL = {b: a for a, b in FULL.items()}

def place_note(sel, model='globe'):
    """The one-line notes from Arjun's list. Two of them are model-dependent, so they are attributed (neutrality rule)."""
    if sel == 'North Pole':
        return [('Both models predict', 'Polaris is overhead.')]
    if sel == 'Equator · Quito':
        return [('Globe model predicts', 'both celestial poles on the horizon.'), ('Flat model predicts', 'Polaris about 27° up (with the assumed 5,000 km dome).')]
    if sel == 'Alert, Nunavut':
        return [('', 'The northernmost permanently inhabited place.')]
    if sel == 'Paranal':
        return [('', 'The Very Large Telescope.')]
    return []

def quick_picks(sel='Hervey Bay', open_=True, model='globe', cols_note=True, w_note=True):
    groups = ''
    for title, items in QUICK:
        ch = ''.join(f'<button class="chip pick" aria-pressed="{"true" if s == sel else "false"}">{ico("check") if s == sel else ""}{s}</button>' for s, _f, _n in items)
        groups += f'<div><div class="field-label"><span class="eyebrow">{title}</span></div><div class="chips">{ch}</div></div>'
    notes = place_note(sel, model)
    if sel in FULL and notes:
        nl = ''.join(f'<div>{("<b style=\"color:var(--ivory-100);font-weight:600\">" + a + "</b> ") if a else ""}{b}</div>' for a, b in notes)
        card = (f'<div class="note" style="display:flex;gap:8px;align-items:flex-start;padding:10px 12px;border-radius:12px;background:var(--inset-fill);border:1px solid var(--line-1)">{ico("map-pin","sm")}'
                f'<div><div style="color:var(--ivory-100);font-weight:600;font-size:14px;line-height:1.35">{FULL[sel]}</div>{nl}</div></div>')
    else:
        card = ''
    return accordion('Quick picks', groups + card, open_=open_, right=f'<span class="caption">{sel}</span>')

SUB = {'North Pole': 'The geographic pole', 'Alert, Nunavut': 'Nunavut, Canada', 'South Pole': 'Amundsen–Scott Station', 'Equator · Quito': 'Ecuador, on the equator',
       'Calgary': 'Alberta, Canada', 'Hervey Bay': 'Queensland, Australia', 'London': 'United Kingdom', 'Paranal': 'Atacama, Chile',
       'Mauna Kea': 'Hawaii', 'Siding Spring': 'New South Wales, Australia', 'Roque de los Muchachos': 'La Palma, Canary Islands'}

def place_menu(focus_sel=None, typed=''):
    """Grouped list shown under a city field in the Moon demo (same list). Rows are 44 px."""
    rows = ''
    for title, items in QUICK:
        rows += f'<li class="grp" style="display:block;padding:10px 10px 4px;font:600 12px/1 var(--font-ui);letter-spacing:.12em;text-transform:uppercase;color:var(--ivory-300)">{title}</li>'
        for s, f, _n in items:
            on = (s == focus_sel)
            rows += (f'<li class="{"hl" if on else ""}" style="min-height:52px;padding:6px 10px">{ico("map-pin")}<span class="t" style="font-size:15px">{s}<small>{SUB[s]}</small></span></li>')
    return f'<ul class="results" role="listbox" aria-label="Quick picks" style="margin-top:8px;max-height:380px;overflow:hidden;-webkit-mask-image:linear-gradient(#000 82%,transparent);mask-image:linear-gradient(#000 82%,transparent)">{rows}</ul>'

def look_bar_pole(sel='0°', pole='N'):
    def b(k, aria, ic=None):
        return f'<button aria-pressed="{"true" if k == sel else "false"}" aria-label="{aria}">{ico(ic) if ic else ""}{k}</button>'
    return (f'<div class="lookbar compactlabels" role="group" aria-label="Look direction (along a meridian)" style="position:static;transform:none;white-space:nowrap;justify-content:space-between">{b("0°","Look along the 0 degree meridian (toward Greenwich)")}{b("90°E","Look along the 90 degrees east meridian")}'
            f'{b("180°","Look along the 180 degree meridian")}{b("90°W","Look along the 90 degrees west meridian")}{b("Up","Look up","chevron-up")}</div>')


# ---------------------------------------------------------------- field of view (lens) slider, shared by every demo
FOV_MIN, FOV_MAX, FOV_DEFAULT, FOV_FISH = 10.0, 180.0, 40.0, 110.0
# (degrees, short name, full-frame equivalent focal length, long name). 2*atan(36/2f): 200 mm 10.3, 85 mm 23.9, 50 mm 39.6, 26 mm 69.4, 14 mm 104.3 degrees.
FOV_MARKS = [(10, 'Telephoto', '200 mm', 'Telephoto'), (24, 'Portrait', '85 mm', 'Portrait'), (40, 'Human eye', '50 mm', 'Human eye, natural view'),
             (69, 'Phone', '26 mm', 'Phone main camera'), (104, 'Wide', '14 mm', 'Wide angle'), (180, 'Fisheye', '', 'Fisheye')]

def fov_pos(deg):
    """slider position, 0 to 100, on a log scale (equal steps feel equal)"""
    return (math.log(deg) - math.log(FOV_MIN)) / (math.log(FOV_MAX) - math.log(FOV_MIN)) * 100

def fov_mm(deg):
    return 18.0 / math.tan(math.radians(deg) / 2)

def fov_text(deg):
    """-> (headline, lens text, snapped mark or None, is_fisheye)"""
    mark = next((m for m in FOV_MARKS if abs(m[0] - deg) < 0.75), None)
    fish = deg > FOV_FISH
    head = f'{deg:.0f}° horizontal'
    if fish:
        return head, 'Fisheye projection', mark, True
    mm = mark[2] if mark and mark[2] else f'{fov_mm(deg):.0f} mm'
    return head, f'like a {mm} lens', mark, False

def fov_control(deg=FOV_DEFAULT, focus=False, info=False, tip=None):
    head, lens, mark, fish = fov_text(deg)
    pos = fov_pos(deg)
    fpos = fov_pos(FOV_FISH)
    ticks = ''.join(f'<i class="tick{" on" if (mark and mark[0] == m[0]) else ""}" style="left:{fov_pos(m[0]):.2f}%"></i>' for m in FOV_MARKS)
    def lab(i, m, row):
        p = fov_pos(m[0]); on = mark and mark[0] == m[0]
        if i == 0: st = 'left:0'
        elif i == len(FOV_MARKS) - 1: st = 'right:0'
        else: st = f'left:{p:.2f}%;transform:translateX(-50%)'
        return f'<span class="fl{" on" if on else ""}" style="{st}">{m[1]}</span>'
    top = ''.join(lab(i, m, 'top') for i, m in enumerate(FOV_MARKS) if i % 2 == 0)
    bot = ''.join(lab(i, m, 'bot') for i, m in enumerate(FOV_MARKS) if i % 2 == 1)
    fst = ' style="outline:2px solid var(--focus);outline-offset:3px;border-radius:12px"' if focus else ''
    tipd = ''
    if tip is not None:
        t = next(m for m in FOV_MARKS if m[0] == tip)
        txt = f'{t[3]} · {t[2]} · {t[0]}°' if t[2] else f'{t[3]} · {t[0]}°'
        tipd = f'<span class="fov-tip" style="left:{fov_pos(tip):.2f}%">{txt}</span>'
    badge = f'<span class="fov-badge">{mark[3]}</span>' if mark else (f'<span class="fov-badge">Fisheye projection</span>' if fish else '')
    note = ('<div class="note" style="margin-top:4px">Full human vision including peripheral vision is about 200°. It can\'t be shown flat on a screen.</div>' if deg >= 150 else '')
    pop = ''
    if info:
        rows = ''.join(f'<div class="r"><span>{m[3]}</span><span class="num">{(m[2] + " · ") if m[2] else ""}{m[0]}°</span></div>' for m in FOV_MARKS)
        pop = (f'<div class="fov-pop" role="dialog" aria-label="About field of view"><b>Lens marks</b>{rows}'
               '<div class="note" style="margin-top:8px">Horizontal field of view, in full-frame lens terms (2·atan(36 ÷ 2f)). It is measured across the view: the window minus this panel.</div>'
               '<div class="note" style="margin-top:6px">Full human vision including peripheral vision is about 200°. It can\'t be shown flat on a screen.</div></div>')
    return (f'<div class="fov" role="group" aria-label="Field of view"{fst}>'
            f'<div class="field-label"><span class="eyebrow" style="display:flex;align-items:center;gap:6px">Field of view<button class="info-dot" aria-label="About field of view" aria-expanded="{"true" if info else "false"}">{ico("info","sm")}</button></span><span class="num">{deg:.0f}°</span></div>{pop}'
            f'<div class="fov-labs top">{top}</div>'
            f'<div class="slider fov-slider" role="slider" aria-label="Field of view" aria-valuemin="10" aria-valuemax="180" aria-valuenow="{deg:.0f}" aria-valuetext="{head}, {lens}" style="--v:{pos:.2f}%;--fish:{fpos:.2f}%">'
            f'<span class="track"></span><span class="hatch"></span><span class="fill"></span>{ticks}<span class="knob"></span>{tipd}</div>'
            f'<div class="fov-labs bot">{bot}</div>'
            f'<div class="fov-read"><b>{head}</b><span> · {lens}</span>{badge}</div>{note}</div>')


def lens_chip(deg=FOV_DEFAULT):
    """transient pill shown near the look bar while the mouse wheel changes the field of view"""
    head, lens, mark, fish = fov_text(deg)
    return f'<div class="chip-glass fov-toast" role="status"><span class="num">{head}</span><small>· {lens}</small></div>'
