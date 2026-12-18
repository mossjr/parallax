"""Demo 7, A sense of scale: the design page. Stage, step bar, fact card, panel, tablet, phone, all 17 frames, build notes."""
import scale as sc
from ui_parts import *
import model_bead as mbd

LINK = '<link rel="stylesheet" href="fx.css"><link rel="stylesheet" href="scale.css">'
N = sc.N
BEAD_STATE = {'both': 'split', 'globe': 'globe', 'flat': 'flat'}


def row(f):
    return '<div class="row-of">' + f + '</div>'


# ---------------------------------------------------------------- "View from here": real, openly licensed photos from each step's height (sources are Karan's; these three only show the design)
RET = 'Retrieved 18 Dec 2026'
ISS = dict(src='assets/scale/iss64-limb-western-australia.jpg', fit='cover', kind='Observed', title='Earth’s limb, Western Australia', by='NASA', lic='Public domain',
           url='https://commons.wikimedia.org/wiki/File:ISS-64_Earth%27s_limb,_Western_Australia.jpg', when='Taken 20 Nov 2020, from the International Space Station',
           stated='Altitude: not stated', desc='The Earth’s limb, or horizon, is pictured as the International Space Station orbited above a cloudy Western Australia.',
           alt='The curved edge of the Earth with a thin blue atmosphere, seen from the International Space Station above clouds')
APOLLO = dict(src='assets/scale/apollo17-the-blue-marble.jpg', fit='contain', kind='Observed', title='The Blue Marble, from Apollo 17', by='NASA / Apollo 17 crew', lic='Public domain',
              url='https://commons.wikimedia.org/wiki/File:The_Earth_seen_from_Apollo_17.jpg', when='Taken 7 Dec 1972, on the way to the Moon',
              stated='Distance: about 29,400 km (stated)', desc='The whole Earth in one view, with Africa, Antarctica and the Arabian Peninsula.',
              alt='The whole Earth as a bright blue and white disc against black space')
EPIC = dict(src='assets/scale/dscovr-epic-earth.jpg', fit='contain', kind='Observed', title='The Moon crossing in front of Earth', by='NASA, DSCOVR EPIC team', lic='Public domain',
            url='https://commons.wikimedia.org/wiki/File:Globe_epc_2015198_lrg.jpg', when='Imaged in 2015 by the EPIC camera on the DSCOVR spacecraft (exact date to confirm)',
            stated='Distance: not stated', desc='A NASA camera aboard the Deep Space Climate Observatory captured the Moon as it passed between the spacecraft and Earth, showing the side of the Moon that is not visible from Earth.', alt='The Earth as a full disc with the grey Moon passing in front of it, lower left')
PHOTOS = {13: [ISS], 15: [APOLLO, EPIC]}
NA = {9}


def gal_sub(i):
    S = sc.STEPS[i]
    if S['kind'] in ('up', 'alt'): return f'Step: {sc.fmt_len(S["v"])}'
    return ''


def gal_photo(p, n, tot, prog=0, paused=False, big=False):
    step = ''
    if tot > 1:
        step = (f'<div class="step"><button aria-label="Previous photo">{ico("chevron-left","sm")}</button>'
                f'<button aria-label="{"Start" if paused else "Pause"} the slideshow">{ico("play" if paused else "pause","sm")}</button>'
                f'<span class="n">{n + 1} of {tot}</span><button aria-label="Next photo">{ico("chevron-right","sm")}</button></div>')
    pr = f'<i class="sc-gal-prog" style="--p:{prog}%"></i>' if tot > 1 and not paused else ''
    img = (f'<div class="sc-gal-img"><img class="{p["fit"]}" src="{p["src"]}" alt="{p["alt"]}"><span class="kind">{p["kind"]}</span>'
           f'<button class="enlarge" aria-label="Enlarge photo">{ico("maximize-2","sm")}</button>{step}{pr}</div>')
    meta = (f'<div class="sc-gal-meta"><b>{p["title"]}</b><span class="cr">{p["by"]} · {p["lic"]}</span>'
            f'<span class="cr">{p["stated"]} · <a href="{p["url"]}">Source</a></span></div>')
    return img + meta


def gallery(i, n=0, state='open', where='corner', prog=40, paused=False, right=400, top=16):
    """the corner gallery for step i. state: open | closed. where: corner | panel"""
    ph = PHOTOS.get(i, [])
    tot = len(ph)
    st = f'right:{right}px;top:{top}px;' if where == 'corner' else ''
    if state == 'closed':
        badge = f'<span class="n">{tot}</span>' if tot else ''
        return (f'<button class="bead sc-gal-bead" style="{st}" aria-label="Show the view from here" aria-expanded="false" aria-controls="sc-gal">{ico("image")}{badge}</button>')
    hide = f'<button class="bead" aria-label="Hide the view from here" aria-expanded="true" aria-controls="sc-gal">{ico("chevron-up","sm")}</button>'
    head_ = f'<header><span class="eyebrow">View from here</span><span class="sc-gal-h"></span>{hide}</header>'
    if ph:
        body = gal_photo(ph[n % tot], n % tot, tot, prog, paused)
    elif i in NA:
        body = '<div class="sc-gal-empty">' + ico('image') + 'Not applicable for this step</div><div class="sc-gal-meta"><span class="cr">No photograph is shown here.</span></div>'
    else:
        body = ('<div class="sc-gal-empty">' + ico('image') + 'No openly licensed photo found yet</div>'
                '<div class="sc-gal-meta"><span class="cr">Photos here are real and openly licensed. A stand-in is never used.</span></div>')
    return f'<section id="sc-gal" class="sc-gal{" in-panel" if where == "panel" else ""}" style="{st}" aria-label="View from here" aria-roledescription="carousel">{head_}{body}</section>'


def lightbox(i, n=0):
    from build import stage
    ph = PHOTOS[i]
    p = ph[n % len(ph)]
    svg, info = sc.frame(i, 'both', 'desktop')
    meta = (f'<dl class="sc-lb-meta"><dt>Photographer</dt><dd>{p["by"]}</dd><dt>Licence</dt><dd>{p["lic"]}</dd><dt>When and where</dt><dd>{p["when"]}</dd>'
            f'<dt>Stated height</dt><dd>{p["stated"].split(": ", 1)[1].replace("(stated)", "(stated on the Commons page; to confirm with NASA)")}</dd><dt>Source</dt><dd><a href="{p["url"]}">{p["url"].replace("https://", "")}</a></dd><dt>Retrieved</dt><dd>{RET.replace("Retrieved ", "")}</dd></dl>')
    box = ('<div style="position:absolute;z-index:6;inset:0;background:rgba(7,9,13,.62)"></div>'
           f'<figure class="card" style="position:absolute;z-index:7;left:96px;top:44px;width:900px;margin:0;background:var(--glass-fill);border:var(--glass-rim);box-shadow:var(--glass-shadow);backdrop-filter:var(--glass-blur);padding:16px;display:flex;flex-direction:column;gap:12px">'
           f'<div style="position:relative;background:#05070b;border-radius:12px;overflow:hidden;height:540px"><img src="{p["src"]}" alt="{p["alt"]}" style="width:100%;height:100%;object-fit:contain;display:block"><button class="bead" style="position:absolute;right:12px;top:12px;background:rgba(12,15,22,.85)" aria-label="Close">{ico("x")}</button></div>'
           f'<figcaption style="display:flex;align-items:flex-end;justify-content:space-between;gap:24px"><div style="min-width:0"><b style="font:600 18px/1.3 var(--font-ui)">{p["title"]}</b><div class="caption" style="margin:4px 0 10px;max-width:70ch">{p["desc"]}</div>{meta}</div>'
           f'<div style="display:flex;gap:8px;align-items:center;flex:none"><button class="bead" aria-label="Previous">{ico("chevron-left")}</button><span class="num caption">{n % len(ph) + 1} of {len(ph)}</span><button class="bead" aria-label="Next">{ico("chevron-right")}</button></div></figcaption></figure>')
    return stage(svg, box, label='Enlarged photo, View from here')


def pct(i):
    return i / (N - 1) * 100


def title_card(i, lay='desktop'):
    S = sc.STEPS[i]
    if lay == 'phone':
        return (f'<div class="chip-glass" style="top:12px;left:12px;right:68px;height:auto;min-height:44px;padding:8px 14px;border-radius:22px;display:block;line-height:1.25">'
                f'<span class="eyebrow" style="font-size:12px">Step {i + 1} of {N}</span><br><b style="font:600 15px var(--font-ui)">{S["name"]}</b></div>')
    return (f'<div class="hud-card sc-title"><span class="eyebrow">Step {i + 1} of {N}</span><h2>{S["name"]}</h2><p>{S["sub"]}</p></div>')


def step_bar(i, lay='desktop', playing=False, focus=False, style='', mini=False):
    S = sc.STEPS[i]
    p = pct(i)
    align = 'translateX(-12%)' if p < 8 else 'translateX(-88%)' if p > 92 else 'translateX(-50%)'
    ticks = ''.join(f'<i class="tick{" cur" if j == i else ""}" style="left:{pct(j)}%"></i>' for j in range(N))
    sl = (f'<div class="slider" role="slider" tabindex="0" aria-label="Step" aria-valuemin="1" aria-valuemax="{N}" aria-valuenow="{i + 1}" aria-valuetext="Step {i + 1} of {N}: {S["name"]}" style="--v:{p}%"><span class="track"></span><span class="fill"></span>{ticks}<span class="knob"></span></div>')
    name = f'<span class="sc-name" style="left:{p}%;transform:{align}">{S["short"]}</span>'
    ends = '<div class="sc-ends"><span>1.75 m</span><span>384,400 km</span></div>'
    play = (f'<button class="btn primary{" playing" if playing else ""}" aria-pressed="{"true" if playing else "false"}">{ico("pause" if playing else "play")}{"Pause tour" if playing else "Play tour"}</button>')
    prev = f'<button class="bead" aria-label="Previous step" aria-keyshortcuts="ArrowLeft"{" disabled" if i == 0 else ""}>{ico("chevron-left")}</button>'
    nxt = f'<button class="bead" aria-label="Next step" aria-keyshortcuts="ArrowRight"{" disabled" if i == N - 1 else ""}>{ico("chevron-right")}</button>'
    mid = f'<div class="sc-slider">{name}{sl}{ends}</div>'
    if mini:
        return f'<div class="sc-sheet-bar"><div class="sc-mini">{prev}{mid}{nxt}</div>{play.replace("<button", "<button style=\"width:100%\"")}</div>'
    return f'<div class="hud-card sc-bar{" focus" if focus else ""}" style="{style}" role="group" aria-label="Tour">{play}{prev}{mid}{nxt}</div>'


def fact_card(i, k=0.0, lay='desktop'):
    f = sc.facts(i, k, lay)
    S = sc.STEPS[i]
    rows = ''.join(f'<span class="k">{a}</span><span class="v num">{b}</span>' for a, b in f['rows'])
    if k and S['kind'] in ('up', 'alt'):
        g = sc.horizon_km(S['v'], 0) * 1000
        a = sc.horizon_km(S['v'], k) * 1000
        rows += f'<span class="k">Horizon, with refraction</span><span class="v num">{sc.fmt_len(a)}</span>'
        extra = f'<p class="note" style="margin-top:8px">With k = {k:g} the horizon is {(a / g - 1) * 100:.0f}% farther than the geometric cut ({sc.fmt_len(g)}).</p>'
    else:
        extra = ''
    return (f'<div class="card pad sc-fact" aria-live="polite"><div class="field-label"><span class="eyebrow">This frame</span></div><div class="readout">{rows}</div><p>{f["fact"]}</p>{extra}</div>')


def refraction_ctl(k):
    s = seg([('geo', 'Geometric, k = 0', None, ''), ('std', 'Standard, k = 0.143', None, '')], 'std' if k else 'geo', 'Light bending')
    return accordion('Light bending', f'{s}<div class="note">Geometric is a straight-line cut with no atmosphere, the same as Over the horizon’s default. Standard adds the usual refraction to the horizon figures only; the drawing stays geometric.</div>', open_=bool(k))


def panel(i, model='both', k=0.0, lay='desktop', style='', focus_prev=False):
    S = sc.STEPS[i]
    ms = seg([('both', 'Side by side', None, ''), ('globe', 'Globe', None, 'globe'), ('flat', 'Flat', None, 'flat')], model, 'Model')
    stp = (f'<div class="card pad sc-step"><span class="eyebrow">Step {i + 1} of {N}</span>'
           f'<div class="sc-pn"><button class="btn ghost"{" disabled" if i == 0 else ""}>{ico("chevron-left","sm")}Previous<kbd>←</kbd></button><button class="btn ghost"{" disabled" if i == N - 1 else ""}>Next{ico("chevron-right","sm")}<kbd>→</kbd></button></div></div>')
    src = accordion('Where the sizes come from', '<div class="note">Every height, depth and distance is cited in Methods and sources, with its author and date. The curve is computed from the same Earth radius for every frame, R = 6,371 km.</div>', open_=False)
    body = f'<div>{field_label("Model")}{ms}</div>{stp}{fact_card(i, k, lay)}{refraction_ctl(k)}{src}'
    return f'<aside class="panel" aria-label="Controls" style="{style}">{head("A sense of scale")}<div class="panel-body">{body}</div><div class="panel-foot">{sound_card()}</div></aside>'


def stage_full(i, model='both', k=0.0, playing=False, tour=None, bead_tip=False, focus_bar=False, gal='open', gn=0, gprog=40, gpaused=False):
    from build import stage
    svg, info = sc.frame(i, model, 'desktop', k, tour)
    bead = mbd.model_bead(BEAD_STATE[model], tip=bead_tip, horizon=True)
    g = gallery(i, gn, gal, 'corner', gprog, gpaused) if gal else ''
    inner = title_card(i) + g + step_bar(i, playing=playing, focus=focus_bar, style='left:136px;right:400px;bottom:24px') + bead + panel(i, model, k)
    return stage(svg, inner, label=f'A sense of scale, step {i + 1}: {sc.STEPS[i]["name"]}')


def thumb(i, model='both'):
    svg, info = sc.frame(i, model, 'desktop')
    return f'<div><div class="sc-thumb"><b>{i + 1}</b>{svg}</div><small>{sc.STEPS[i]["short"]}: {sc.facts(i)["rows"][0][1]}</small></div>'


def tablet(i, open_panel=False, open_gallery=False):
    from build import stage
    L = sc.LAYOUTS['tablet']
    svg, info = sc.frame(i, 'both', 'tablet')
    S = sc.STEPS[i]
    bar = step_bar(i, style='left:16px;right:16px;top:664px')
    f = sc.facts(i, 0.0, 'tablet')
    rows = ''.join(f'<span class="k">{a}</span><span class="v num">{b}</span>' for a, b in f['rows'])
    card = f'<div class="hud-card" style="left:16px;right:16px;top:764px;height:auto;position:absolute"><div class="readout" style="grid-template-columns:1fr auto 1fr auto;gap:8px 16px">{rows}</div><p style="margin:12px 0 0;font:400 14px/1.5 var(--font-ui)">{f["fact"]}</p></div>'
    ms = seg([('both', 'Side by side', None, ''), ('globe', 'Globe', None, 'globe'), ('flat', 'Flat', None, 'flat')], 'both', 'Model')
    mod = f'<div class="hud-card" style="position:absolute;left:16px;right:16px;top:928px;height:auto">{field_label("Model")}{ms}</div>'
    pbtn = f'<button class="bead" style="position:absolute;z-index:5;right:12px;top:12px" aria-label="Open controls">{ico("panel-right-open")}</button>'
    chip = f'<div class="hud-card" style="left:16px;top:16px;width:300px;padding:10px 14px;height:auto"><span class="eyebrow">Step {i + 1} of {N}</span><div style="font:400 24px/1.15 var(--font-display)">{S["name"]}</div></div>'
    gal = gallery(i, 0, 'open' if open_gallery else 'closed', 'corner', 40, False, 16, 68)
    out = stage(svg, chip + bar + card + mod + gal + pbtn, 'tablet', 'A sense of scale on a tablet')
    return out.replace('class="stage tablet"', 'class="stage tablet" style="width:820px;height:1100px"')


def phone(i, kind='peek'):
    from build import stage
    svg, info = sc.frame(i, 'both', 'phone')
    handle = '<div style="height:20px;display:flex;justify-content:center;padding-top:8px;flex:none"><span style="width:36px;height:4px;border-radius:2px;background:var(--line-3)"></span></div>'
    if kind == 'peek':
        sheet = (f'<div class="panel" style="left:8px;right:8px;top:auto;bottom:8px;width:auto;height:196px;border-radius:24px 24px 20px 20px">{handle}'
                 f'<div style="padding:4px 14px 12px;display:flex;flex-direction:column;gap:6px">{step_bar(i, mini=True)}</div></div>')
    elif kind == 'gallery':
        sheet = (f'<div class="panel" style="left:8px;right:8px;top:auto;bottom:8px;width:auto;height:560px;border-radius:24px 24px 20px 20px">{handle}'
                 f'<div class="panel-body" style="padding:4px 14px 12px">{step_bar(i, mini=True)}{gallery(i, 0, "open", "panel", 40)}</div></div>')
    else:
        f = sc.facts(i, 0.0, 'phone')
        rows = ''.join(f'<span class="k">{a}</span><span class="v num" style="font-size:17px">{b}</span>' for a, b in f['rows'])
        gal_row = (f'<details class="accordion"><summary>View from here<span style="display:flex;align-items:center;gap:8px;color:var(--ivory-300)">{len(PHOTOS.get(i, []))} photo{"s" if len(PHOTOS.get(i, [])) != 1 else ""}<span class="chev">{ico("chevron-down")}</span></span></summary></details>')
        sheet = (f'<div class="panel" style="left:8px;right:8px;top:auto;bottom:8px;width:auto;height:480px;border-radius:24px 24px 20px 20px">{handle}'
                 f'<div class="panel-body" style="padding:4px 14px 12px">{step_bar(i, mini=True)}'
                 f'<div class="card pad sc-fact"><div class="readout" style="grid-template-columns:1fr auto;gap:6px 12px">{rows}</div><p style="font-size:14px">{f["fact"]}</p></div>'
                 f'{gal_row}'
                 f'<div>{field_label("Model")}{seg([("both","Side by side",None,""),("globe","Globe",None,"globe"),("flat","Flat",None,"flat")],"both","Model")}</div></div></div>')
    out = stage(svg, title_card(i, 'phone') + sheet, 'phone', 'A sense of scale on a phone')
    return out


def frames():
    out = []
    out.append(('1 · Step 1, a person: the curve is a single line', 'The object fills about 400 px of the stage height at every step. At 1.75 m the frame is 4.6 m wide and the surface falls 0.4 µm at the edge, so the arc and the level line are one line: the clay dashes ride on the steel, and the card says so in numbers, not in words. Nothing is added to the scene to make the curve visible.', stage_full(0)))
    out.append(('2 · Step 6, the Eiffel Tower, at 330 m', 'Still a single line: 1.5 cm in a frame 878 m wide. The silhouette is our own outline (three platforms and a cut-away arch). The scale bar is a round length chosen to be 90 to 250 px wide.', stage_full(5)))
    out.append(('3 · Step 8, Mount Everest', 'The summit is 8,849 m up. The mountain is about 25 km wide, so the scale is shrunk to fit it (316 px high instead of 400: the one exception to the same-height rule, said in the notes). The frame is 29.8 km wide and the surface falls 17.4 m at the edge, still under a pixel. The sightline from the summit leaves the frame at 3.0° below level, and its tag says the globe model puts the horizon 336 km away. The mountain is a schematic outline, said on the card.', stage_full(7)))
    out.append(('4 · Step 9, an airliner at cruise (the essential frame)', 'A marker at 10.7 km, drawn bigger than life and marked "not to scale" with the true size in pixels. The two horizon lines now separate by 31 px at the edge: the clay dotted line is level from the top (flat model), the steel line is the globe model\'s horizon, 369 km away and 3.3° below level, with the dip marked by a small arc. The curve itself is still under a pixel.', stage_full(8)))
    out.append(('5 · Step 10, the Mariana Trench, below the line', 'The camera scrolls down instead of up: the sea-level line sits near the top and the trench goes 10.9 km below it, with a dashed line at Everest\'s height measured down from the surface for comparison. The profile is schematic and says so.', stage_full(9)))
    out.append(('6 · Step 12, the highest freefall jump (Eustace, 41.4 km), and then Step 13, the Kármán line', 'The curve is now about two pixels and then about six pixels at the edge, so it begins to show without being exaggerated.', stage_full(11) + stage_full(12)))
    out.append(('7 · Step 14, the space station at 402 km', 'The surface falls 22.5 km (22 px) at the edge of a frame 1,070 km wide. The line of sight to the horizon is 2,300 km and the distance along the surface 2,207 km: both are on the card now, because they differ by 4%. The dip is 19.8°, and the sightline leaves the frame at the right.', stage_full(13)))
    out.append(('8 · Step 15, the width of the contiguous United States', 'A thick line lying on the curve, 4,654 km coast to coast. The surface falls 420 km at each end, below the level line at the middle.', stage_full(14)))
    out.append(('9 · Step 16, the whole Earth with the Moon beside it at its true size; and the optional last frame, the Moon at its true distance', 'The Moon is 27% of the Earth\'s width. The level line is tangent at the bottom of the Earth. The last frame puts the Moon at 384,400 km, 30 Earth widths away: the Earth is 30 px across and the Moon 8 px.', stage_full(15) + stage_full(16)))
    return out


def build_scale():
    from build import cap, spec
    b = ''
    for t, s, f in frames():
        b += cap(t, s) + row(f)
    # contact sheet
    b += cap('10 · All 17 frames, side by side', 'The same stage at every step, at one quarter scale, to show the one thing that changes: the object keeps its height on screen, the frame widens, and the curve goes from invisible to obvious. Each caption gives the first card figure.')
    b += '<div class="sc-thumbs">' + ''.join(thumb(i) for i in range(N)) + '</div>'
    # the tour mid-zoom
    b += cap('11 · "Play tour" running: a log zoom from step 5 to step 6', 'The button becomes "Pause tour". Between steps the camera zooms smoothly on a logarithmic scale: the statue (leaving) fades out and the Eiffel Tower (arriving) fades in at the same scale, here half way. It dwells 4 seconds on each step. Space or K pauses, the arrow keys step, Esc stops. Reduced motion: no zoom, the frames cut every 4 seconds (or on Next).')
    b += row(stage_full(5, playing=True, tour=(4, 5, 0.5)))
    # model bead states
    b += cap('12 · The model bead: Globe only, and Flat only (step 14)', 'The bead cycles Globe, Flat, Side by side, exactly as in Over the horizon. Globe only keeps the steel curve, its sightline and tag; Flat only keeps the clay level line. The facts in the card stay the same, because they belong to the object, not to a model.')
    b += row(stage_full(13, 'globe', bead_tip=True) + stage_full(13, 'flat'))
    # refraction
    b += cap('13 · Light bending: Standard (k = 0.143), step 9', 'Optional and off by default. Only the numbers change: the card adds "Horizon, with refraction", and says by how much it is farther. The drawing stays a geometric cut, as the brief says.')
    b += row(stage_full(8, k=0.143))
    # close-ups
    b += cap('14 · View from here: a step with photographs (step 16, two photos, auto-advancing)', 'A small card in the top-right corner of the stage, clear of the title, the sightline tags and the step bar. It shows real, openly licensed photographs taken from about the step\'s height, looking toward the horizon. Header: "View from here", the step\'s height ("From about 420 km", or "The whole Earth"), and a hide button. The photo has the existing "Observed" tag, an enlarge button, and previous, pause and next with "1 of 2" over the picture. A thin progress line shows the 6 seconds to the next photo. The caption gives the title, the photographer, the licence, a Source link and, only where the source states it, the altitude or distance ("about 29,400 km, as the source states"). Nothing is drawn on a photo: no predictions, no overlays, no horizon line.')
    b += row(stage_full(15, gn=0, gprog=55) + stage_full(15, gn=1, gprog=15))
    b += cap('15 · A single photograph (step 14, the station), and no photograph yet (step 1)', 'One photo: no arrows, no pause, no progress line. The caption says "Altitude: not stated by the source" rather than supplying the figure, because the rule is that only what the source states is shown. When no openly licensed photo has been found the card says so plainly, in the same box, and does not use a stand-in. Step 10 says "Not applicable for this step".')
    b += row(stage_full(13) + stage_full(0))
    b += cap('16 · Collapsed, and enlarged', 'Hide leaves a 44 px bead (with the photo count) in the same corner, so the stage is never blocked. The choice is remembered on the device. Enlarging a photo opens the same viewer as the other demos (a glass card over a scrim, previous and next, close): the photo at full size, a longer description, and the whole credit: photographer, licence, when and where, the stated height, the source address and the date we retrieved it.')
    b += row(stage_full(15, gal='closed') + lightbox(15, 0))
    b += cap('17 · The step changes, the photos change', 'Step 15 and step 17 beside step 16: the gallery follows the slider. A step with no photograph shows the plain notice; there is no leftover photo from the step before. When the step changes the gallery restarts at its first photo and its progress line.')
    b += row(stage_full(14) + stage_full(16))
    b += cap('18 · The step bar, close up, with keyboard focus on the slider', 'Play tour (the one primary button on the screen), previous, the slider with 17 marks and a name tag over the knob, next. The ends say what the slider spans. The slider is a real slider (role, value text "Step 9 of 17: An airliner at cruise"); Left and Right step, Home and End jump, Page Up and Page Down move by three.')
    b += row(f'<div class="stage" style="width:904px;height:140px;position:relative">' + step_bar(8, focus=True, style='left:0;right:0;top:30px') + '</div>')
    b += cap('19 · Tablet, 820 px: the gallery closed, and open over the scene', 'On a tablet the gallery starts as a bead under the panel button, and opens as a card over the right of the scene (which covers the flat-line tag while it is open; Hide returns it). The panel is a button at the top right and opens over a scrim, as in every demo.')
    b += row('<div style="display:flex;gap:24px;align-items:flex-start">' + tablet(13) + tablet(13, open_gallery=True) + '</div>')
    b += cap('20 · Phone, 390 px: the gallery lives in the panel', 'On a phone the corner would cover the scene, so the gallery is a row in the open sheet ("View from here, 1 photo") that opens into the same card at full sheet width, with a taller picture. The peek sheet is unchanged. The scene keeps all of its height. Buttons are 44 px or more (the in-card arrows are 28 px inside a 32 px pill, so on a phone they become 44 px).')
    b += row('<div style="display:flex;gap:24px;align-items:flex-start">' + phone(13, 'peek') + phone(13, 'open') + phone(13, 'gallery') + '</div>')
    b += spec('A sense of scale (Demo 7): build notes', NOTES)
    return b


NOTES = [
    ('What this is', 'A guided tour of side-view frames. Each frame centres one object at true scale on a no-topography Earth, with the flat model\'s level line and the globe\'s curve drawn together. One slider, previous and next, the arrow keys, and Play tour. No other interaction, no commentary on the stage.'),
    ('The one rule of the picture', 'The object always fills about the same height on screen (400 px of 900 on desktop, 210 px of 844 on a phone). So the scale is px/m = target ÷ height, with one exception: an object wider than 86% of the frame (the car, Everest) is shrunk until it fits, so it never runs off both sides (295 px and 316 px high). Only the frame width changes (1,064 px ÷ that scale), and with it the drop of the curve at the frame\'s edge. Nothing is exaggerated; the curve is a single line until it is truly bigger than a pixel. That happens near step 11 (Concorde, 1.0 px) and is plain by step 14 (23 px).'),
    ('The maths, and one trap', 'The same formulas as the Over the horizon golden table: horizon d = √(h(2R + h)), dip = acos(R/(R + h)), R = 6,371.0088 km, k = 0 by default. The drop of the surface at distance x must be computed as x² / (R + √(R² − x²)), not R − √(R² − x²): the second form loses its digits at human scale (at x = 1 m it is wrong in the third figure in double precision). gen/scale_golden.py checks every step against an independent route (the tangent length, asin, and 60-digit arithmetic for the drop) and the brief\'s figures (336 km, 369 km, 3.3°): 50 checks, all pass.'),
    ('The two lines', 'The globe\'s curve (steel, solid) and the flat model\'s level line (clay, dashed, drawn on top), both through the object\'s base, the level line being the tangent there. Where they coincide the dashes ride on the steel. Labels: "globe surface (R = 6,371 km)" on the left under the curve and "level line (flat model)" on the left above the line. The first frames, where the two coincide, are the point of the demo. A label never moves onto the object.'),
    ('The sightline from the top', 'For steps that stand or float (1 to 9, 11 to 14) a thin line leaves the top at the horizon dip (steel, the globe model), and a dotted clay line stays level from the top (the flat model: the horizon is at eye level, as in Over the horizon). They are drawn only when they are at least 3 px apart at the right edge (Everest and above). Their tags say the distance and the dip. Below that the numbers are in the card. A small arc marks the dip.'),
    ('Markers', 'An airliner, Concorde, the jump balloon and the station are far smaller than the frame. They are drawn as a marker at a readable size (92, 92, 44 and 112 px) with a dashed ring, and a line above them says "marker not to scale: the airliner is about 66 m long, 0.6 px at this scale". The altitude is the vertical dotted line from the surface, with its length written beside it. The Kármán line has no marker: a dotted line across the frame at 100 km.'),
    ('Steps below and across', 'Step 10 puts the sea-level line near the top and draws the trench downward (10.9 km), with a dashed line at Everest\'s height measured down for comparison. Step 15 draws the width of the contiguous United States as a thick line lying on the curve, with the drop at the ends. Step 16 is a whole-Earth frame: the Earth as a circle, the Moon beside it at its true size (27% of the width), the level line tangent at the bottom. Step 17 (optional) shows the Moon at its true distance, 30 Earth widths away.'),
    ('Silhouettes', 'Original art in gen/scale_sil.py: person, car, a generic double-decker bus (two decks of windows, no operator, livery or model), redwood, a robed statue with a torch on a stepped pedestal (our own figure, not a copy of any sculpture\'s detail), a lattice tower (an outline with three platforms and an arch), a stepped tower with a needle, a mountain outline, an airliner, Concorde, a balloon with a capsule, a modular station. They are drawn in metres and scaled with the frame. The Statue, the Eiffel and the stepped tower are generic silhouettes of public landmarks: no photograph or third-party drawing was used. Kabir to check.'),
    ('The step bar', 'On the stage, bottom, from x 136 so the mute and model beads stay clear (80 px high with a 44 px control row). Play tour is the one primary button on the screen. The slider has 17 equally spaced marks (not log: the steps are what is meant), a name tag over the knob, and the span written under it ("1.75 m" to "384,400 km"). Previous and next are beads; they disable at the ends.'),
    ('Panel', 'Model (Side by side, Globe, Flat: the same three states as the model bead), the step card with previous and next (Left and Right), the fact card, Light bending, Where the sizes come from. Foot as every demo. No photos: this demo has nothing to photograph, so no "What cameras record".'),
    ('The fact card', 'Four rows and one sentence per step, all computed by core: height (or altitude, depth, width), the horizon distance from the top, the dip, and the curve\'s drop at the frame\'s edge. The sentence says the drop in words and pixels, except for Everest (336 km), the airliner (369 km, 3.3°), the trench (deeper than Everest is high) and the United States (the drop at each end). The mock-up numbers use the Over the horizon formulas; Karan\'s core replaces them.'),
    ('Light bending', 'Off by default (k = 0, a geometric cut). Standard (k = 0.143) changes only the horizon figures and adds one row to the card; the drawing does not change. The note says that.'),
    ('Tour', 'Play tour moves to the next step every 4 seconds with a log zoom of 1.2 s between them, and stops at the last. The button becomes Pause tour. Any manual step stops it. Reduced motion: the frames cut, no zoom. The log zoom uses scale s(t) = exp((1 − t)·ln s_a + t·ln s_b); the object and the curve redraw each frame, so the drop at the edge is always right (Vikram\'s note covers precision).'),
    ('Keyboard and screen readers', 'Left and Right (or A and D) step; Home and End jump; Space or K plays and pauses the tour; G cycles the model (the same bead). The slider has a role, min, max, value and a value text that names the step. The scene is an image with a label that names the object. The fact card is a polite live region, so a change is read once.'),
    ('Beads', 'Mute bead at 24 px, model bead at 80 px, as everywhere. In this demo the model bead cycles Globe, Flat, Side by side (default), like Over the horizon. The player opens above the mute bead and does not cover the step bar (the bar starts at x 136).'),
    ('Tablet and phone', 'Tablet (820): scene on top, step bar, a four-column fact card, the model switch; the panel is a slide-over. Phone (390): the scene fills the screen with the object standing left of centre (x 120) so the tags have room on the right, the sheet peeks with the slider and Play tour, and opens to the facts and the model switch (the scene stays visible above it). The object keeps 210 px of height. Phone tags are shortened ("level from top (flat)", "globe: 369 km, 3.3° below") and the marker is drawn at 62% size.'),
    ('View from here (the gallery)', 'A corner card, top right of the stage (16 px from the top, clear of the 400 px panel column), 272 px wide, about 226 px tall: header 40, photo 112, caption 74. It never sits over the object or the step bar; the sightline tags start at y 266, under it, and the "marker not to scale" note now sits left of the marker so it never runs under the card. Header: "View from here" and a hide button; the height of the step is already in the title card, so the header does not repeat it. It is the existing photo card (the same "Observed" tag, enlarge button and photo stepper as What cameras record) with a header, a pause button and a progress line. 1 to 3 photos per step; with one photo there are no arrows, no pause and no progress line. Auto-advances every 6 s, pauses on hover and on keyboard focus, has a Pause button (WCAG 2.2.2), and does not auto-advance at all under reduced motion. Hide leaves a 44 px bead with the count; the choice is remembered on the device. Phones: it is a row in the open sheet, not a corner card.'),
    ('The gallery rules', 'Real, openly licensed photographs only. The caption shows the title, the photographer, the licence, a Source link and, only where the source states it, the altitude or distance and the lens or field of view: if the source does not state it, the caption says so ("Altitude: not stated"). No prediction, no overlay, no drawn horizon on a photo. If no openly licensed photo has been found for a step the card says "No openly licensed photo found yet": no stand-in, no illustration. "Not applicable for this step" is used where no photograph makes sense (the trench). The enlarged viewer shows the full credit: photographer, licence, when and where, stated height, source address and the date we retrieved it.'),
    ('The three photos in this mock-up', 'Only to show the design; Karan\'s list replaces them. ISS-64 "Earth\'s limb, Western Australia" (NASA, public domain, taken 20 Nov 2020); "The Earth seen from Apollo 17" (NASA / Apollo 17 crew, public domain, 7 Dec 1972, "about 29,400 km" as the source states); DSCOVR EPIC image of the Moon crossing in front of Earth (NASA; Commons gives 2015, exact date to confirm). The 29,400 km is stated on the Commons page, so Karan should confirm it against NASA before it ships. All three from Wikimedia Commons, retrieved 18 Dec 2026, shrunk to 640 to 720 px wide; credits are in LICENCES.md. Every other step in the mock-up shows the empty notice, which is the honest state.'),
    ('Karan\'s data (docs/SCALE-DATA.md, origin/scale 904421d)', 'The mock-up now uses his sourced sizes and order: car 1.435 m; a double-decker bus (4.42 m, TfL) instead of a house, because no primary page gives a house height; the Statue of Liberty (92.99 m) before the tallest known tree (115.52 m) so every zoom is outward; Eustace\'s 41.42 km for the jump (Baumgartner\'s 38.97 km goes in the sentence); the ISS at 250 miles = 402 km (not 420); the US width 4,654.2 km. The golden check compares the horizon distance along the surface and the dip for all 13 standing or floating steps with his table: all agree to his rounding. The frame in the mock-up is the stage (1,064 by 900, object 400 px tall = 0.44 of the height); his frameFor takes aspect and fill, so the build passes the real stage shape and a fill of about 0.44. The 16:9 and 0.5 in his table are defaults, not a layout requirement.'),
    ('Open questions', '1) The horizon figure: the card shows the line of sight, sqrt(h(2R + h)), the same as Over the horizon and the brief\'s 336 km and 369 km; Karan\'s table leads with the distance along the surface (368 km at cruise, 2,207 km at the ISS). They differ by 4% at the ISS. The mock-up shows the line of sight on every card, and adds "Along the surface" as a fifth row from the Kármán line up. Arjun or Vikram to confirm. 2) Karan\'s oracle prints the drop as R - sqrt(R² - x²); in double precision that loses everything below a micrometre (a person, a car, the bus), so Siddharth should use x²/(R + sqrt(R² - x²)) for those steps, which is what dropAtM does. 3) The last two frames: the flat model draws no sphere, so they show the globe\'s sizes; the mock-up shows the flat level line only. 4) Auto-advance of the photo gallery every 6 s is my number. 5) Should the gallery open by default on desktop? The mock-up says yes. 6) 16 steps or 17 (the optional Moon-distance frame).'),
]
