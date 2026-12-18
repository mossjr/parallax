"""Demo 7, A sense of scale: the design page. Stage, step bar, fact card, panel, tablet, phone, all 17 frames, build notes."""
import scale as sc
from ui_parts import *
import model_bead as mbd
from scale_gallery import gallery, lightbox, photos_for
LINK = '<link rel="stylesheet" href="fx.css"><link rel="stylesheet" href="scale.css">'
N = sc.N
BEAD_STATE = {'both': 'split', 'globe': 'globe', 'flat': 'flat'}


def row(f):
    return '<div class="row-of">' + f + '</div>'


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
        gal_row = (f'<details class="accordion"><summary>View from here<span style="display:flex;align-items:center;gap:8px;color:var(--ivory-300)">{len(photos_for(i))} photo{"s" if len(photos_for(i)) != 1 else ""}<span class="chev">{ico("chevron-down")}</span></span></summary></details>')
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
    out.append(('3 · Step 8, Mount Everest', 'The summit is 8,849 m up. The mountain is about 25 km wide, so the scale is shrunk to fit it (316 px high instead of 400: an exception to the same-height rule, said in the notes). The frame is 29.8 km wide and the surface falls 17.4 m at the edge, still under a pixel. The sightline from the summit leaves the frame at 3.0° below level, and its tag says the globe model puts the horizon 336 km away. The mountain is a schematic outline, said on the card. The objects of the earlier steps are ticks at the left (section A).', stage_full(7)))
    out.append(('4 · Step 9, an airliner at cruise (the essential frame)', 'A marker at 10.7 km. The marker is drawn bigger than life and says so on the object, in words: "Aircraft drawn larger than scale · cruising altitude to scale", then its true length in pixels (66 m is 2.5 px here). The two horizon lines now separate by 31 px at the edge: the clay dotted line is level from the top (flat model), the steel line is the globe model\'s horizon, 369 km away and 3.3° below level, with the dip marked by a small arc. The curve itself is still under a pixel. Everest from the step before stands at the left at the same scale (see section A).', stage_full(8)))
    out.append(('5 · Step 10, the Mariana Trench: a cut through the seafloor', 'The camera scrolls down: sea level sits near the top and the trench goes 10.9 km below it, drawn from a cited bathymetric profile (GEBCO_2020 Grid, a north-south line along 142.592° E through Challenger Deep, 112 points, nothing smoothed). Depth is to scale. The ground distance is compressed ×8 so the whole trench fits, and the frame says so three times: a tag, the scale bar and a second strip, which draws the same cut with nothing compressed (it is shallow: the walls slope about 6° and 8°, computed from the profile). Everything in the cut, including the globe curve, uses the same compressed distance, so the curve drops 1.1 km at each edge of this 233 km cut. The marker is NOAA 10,935 m (±6 m); the profile deepest sample is 10,927 m, because the grid cells are about 450 m wide. The south side (left) is the Pacific plate side; north is right. Everest height is drawn down from sea level for comparison. The profile is cited, not schematic.', stage_full(9)))
    out.append(('6 · Step 12, the highest freefall jump (Eustace, 41.4 km), and then Step 13, the Kármán line', 'The curve is now about two pixels and then about six pixels at the edge, so it begins to show without being exaggerated.', stage_full(11) + stage_full(12)))
    out.append(('7 · Step 14, the space station at 402 km', 'The surface falls 22.5 km (22 px) at the edge of a frame 1,070 km wide. The line of sight to the horizon is 2,300 km and the distance along the surface 2,207 km: both are on the card now, because they differ by 4%. The dip is 19.8°, and the sightline leaves the frame at the right.', stage_full(13)))
    out.append(('8 · Step 15, the width of the contiguous United States', 'A thick line lying on the curve, 4,654 km coast to coast. The surface falls 420 km at each end, below the level line at the middle.', stage_full(14)))
    out.append(('9 · Step 16, the whole Earth with the Moon beside it at its true size; and the optional last frame, the Moon at its true distance', 'The Moon is 27% of the Earth\'s width. The level line is tangent at the bottom of the Earth. The last frame puts the Moon at 384,400 km, 30 Earth widths away: the Earth is 30 px across and the Moon 8 px.', stage_full(15) + stage_full(16)))
    return out


def trail_section(cap):
    b = cap('A · The earlier steps stay on stage, at the same scale (steps 2, 3, 7, 11 and 14)',
            'The objects of the earlier steps stay on stage, drawn at the same scale as the current one and lined up to the left of it, nearest first. The person is 1.75 m next to the 1.435 m car; the car and the person stand beside the bus; at Burj Khalifa the Eiffel Tower, the redwood and the statue stand beside it and the three smallest are ticks. '
            'The last four keep a small label; older ones keep only the mark, with a tooltip. A mark whose true height would be under 2 px is a tick (1.4 px wide, at least 3 px tall) and the legend under the labels says so. '
            'At Concorde the trench is a depth bar below the line (true depth, no width), the airliner is a small enlarged symbol on a dotted stem at its true altitude, and Everest stands at the left, partly off the stage. At the station the Kármán line is a dashed line across the frame, and the jump, Concorde and the airliner are small symbols at 41 km, 18 km and 11 km. '
            'The level-line and globe-surface tags now sit under the ground at the left, so the sky side belongs to the objects.')
    b += row(stage_full(1) + stage_full(2))
    b += row(stage_full(6) + stage_full(10))
    b += row(stage_full(13))
    b += cap('B · The same in motion: person to car, half way through the zoom (step 1 to step 2)',
             'The person slides left from the centre while the whole scene zooms out, shrinking smoothly, and the car grows in at the centre. Nothing jumps and nothing fades out: the person is still there, beside the car. The label "Person" fades in as the person arrives in the trail, and the fifth-oldest label fades out as it leaves the last four. In the car and bus steps the scale is a little smaller than the same-height rule would give (269 px for the car, 261 px for the bus instead of 400), so the earlier objects fit beside them, and the car and the bus stand a little right of the middle (the dimension rule moves inside the body). The slide runs ahead of the fade-in (it is done at 62% of the way), so the two overlap only briefly.')
    b += row(stage_full(1, playing=True, tour=(0, 1, 0.5)) + stage_full(2, playing=True, tour=(1, 2, 0.5)))
    b += cap('C · The trench cut on a tablet and on a phone (step 10)',
             'The same cut. The compression stays ×8 on every layout; the strip underneath is the same cut with nothing compressed, and gets shorter as the stage narrows. The scale bar says "(×8)" in short form.')
    b += row(tablet(9) + phone(9))
    b += cap('D · The trail on a tablet and on a phone (step 3, the bus)',
             'On a narrow stage fewer slots fit. What does not fit is counted in the legend ("+1 not shown") and not drawn. Labels never run off the left edge.')
    b += row(tablet(2) + phone(2))
    return b


def build_scale():
    from build import cap, spec
    b = ''
    for t, s, f in frames():
        b += cap(t, s) + row(f)
    b += trail_section(cap)
    # contact sheet
    b += cap('10 · All 17 frames, side by side', 'The same stage at every step, at one quarter scale, to show the one thing that changes: the object keeps its height on screen, the frame widens, and the curve goes from invisible to obvious. Each caption gives the first card figure.')
    b += '<div class="sc-thumbs">' + ''.join(thumb(i) for i in range(N)) + '</div>'
    # the tour mid-zoom
    b += cap('11 · "Play tour" running: a log zoom from step 5 to step 6', 'The button becomes "Pause tour". Between steps the camera zooms smoothly on a logarithmic scale: the redwood (leaving) slides left to its place beside the tower, shrinking with the zoom, while the Eiffel Tower (arriving) grows in at the centre, here half way. The earlier objects shrink with it, never jump. It dwells 4 seconds on each step. Space or K pauses, the arrow keys step, Esc stops. Reduced motion: no slide or zoom, the frames cut every 4 seconds (or on Next).')
    b += row(stage_full(5, playing=True, tour=(4, 5, 0.5)))
    # model bead states
    b += cap('12 · The model bead: Globe only, and Flat only (step 14)', 'The bead cycles Globe, Flat, Side by side, exactly as in Over the horizon. Globe only keeps the steel curve, its sightline and tag; Flat only keeps the clay level line. The facts in the card stay the same, because they belong to the object, not to a model.')
    b += row(stage_full(13, 'globe', bead_tip=True) + stage_full(13, 'flat'))
    # refraction
    b += cap('13 · Light bending: Standard (k = 0.143), step 9', 'Optional and off by default. Only the numbers change: the card adds "Horizon, with refraction", and says by how much it is farther. The drawing stays a geometric cut, as the brief says.')
    b += row(stage_full(8, k=0.143))
    # View from here
    b += cap('14 · View from here: a step with two photographs (step 12, the highest jump)', 'A small card in the top-right corner of the stage, clear of the title, the sightline tags and the step bar. It shows real, openly licensed photographs, nearest to the step\'s own height first. Under the photo, in this order: what the picture looks at, the photographer and licence, "Taken from" in the source\'s own words (here with its caveat: the altitude on the file page is the balloon\'s burst altitude, "not necessarily this exposure"), and "Lens: not stated" with the Source link. The card is a fixed 244 px tall, so a long caveat takes room from the photo (down to 72 px) and never from the words. Previous, pause and next with "1 of 2" sit over the photo, and a thin progress line shows the 6 seconds to the next one. Nothing is drawn on a photograph: no prediction, no overlay, no horizon line.')
    b += row(stage_full(11, gn=0, gprog=55) + stage_full(11, gn=1, gprog=15))
    b += cap('15 · Portrait photographs (step 9, the airliner window; step 10, the trench wall)', 'Two of the photographs are tall. In the card a photograph that is not clearly landscape (under 1.3 wide to 1 high) is shown whole, centred on the dark ground, never cropped; the enlarged view gives it the full height. The trench photo is the wall in the submersible\'s light, not a view towards a horizon, and its caption says so (the "Looking at" line is the picture\'s title); it says "Taken at an estimated depth of 10,800 m", not "from".')
    b += row(stage_full(8) + stage_full(9))
    b += cap('16 · One photograph, and dark discs (step 1, the person; step 15, the United States from orbit; step 17, the Moon from Mars)', 'One photo: no arrows, no pause, no progress line. Photographs that are mostly a dark disc (Suomi NPP, HiRISE at Mars) are shown whole on the dark ground, so a small disc stays a small disc: nothing is zoomed to make it look bigger. The Moon-distance photo is 142 million km from the Earth, and says so.')
    b += row(stage_full(0) + stage_full(14))
    b += row(stage_full(16))
    b += cap('17 · No photograph found yet (step 2, the car; step 8, Everest)', 'Five steps have no openly licensed photograph (car, Statue of Liberty, tallest tree, Eiffel Tower, Everest). The card says "No openly licensed photo found yet" and nothing else: no stand-in, no illustration, no leftover photo from the step before.')
    b += row(stage_full(1) + stage_full(7))
    b += cap('18 · Collapsed, and enlarged', 'Hide leaves a 44 px bead with the photo count in the same corner, so the stage is never blocked. The choice is remembered on this device. Enlarging a photo opens the same viewer as the other demos (a glass card over a scrim, previous and next, close): the photo at full size, Karan\'s full caption, and the whole credit: photographer, licence (a link), what is stated about the height or depth, the lens, what it looks at, how the stated height compares with the step ("1.03 times the size of this step"), the source address, the date we checked it, and the changes we made (resized, recompressed, metadata removed).')
    b += row(stage_full(12, gal='closed') + lightbox(13, 0))
    b += cap('19 · Enlarged, a portrait photograph (step 9)', 'A tall photograph takes the left half at full height; the words go on the right, with the close button at their top.')
    b += row(lightbox(8, 0))
    # close-ups
    b += cap('20 · The step bar, close up, with keyboard focus on the slider', 'Play tour (the one primary button on the screen), previous, the slider with 17 marks and a name tag over the knob, next. The ends say what the slider spans. The slider is a real slider (role, value text "Step 9 of 17: An airliner at cruise"); Left and Right step, Home and End jump, Page Up and Page Down move by three.')
    b += row(f'<div class="stage" style="width:904px;height:140px;position:relative">' + step_bar(8, focus=True, style='left:0;right:0;top:30px') + '</div>')
    b += cap('21 · Tablet, 820 px: the gallery closed, and open over the scene', 'On a tablet the gallery starts as a bead under the panel button, and opens as a card over the right of the scene (which covers the flat-line tag while it is open; Hide returns it). The panel is a button at the top right and opens over a scrim, as in every demo.')
    b += row('<div style="display:flex;gap:24px;align-items:flex-start">' + tablet(13) + tablet(13, open_gallery=True) + '</div>')
    b += cap('22 · Phone, 390 px: the gallery lives in the panel', 'On a phone the corner would cover the scene, so the gallery is a row in the open sheet ("View from here, 1 photo") that opens into the same card at full sheet width, with a taller picture. The peek sheet is unchanged. The scene keeps all of its height. Buttons are 44 px or more (the in-card arrows are 28 px inside a 32 px pill, so on a phone they become 44 px).')
    b += row('<div style="display:flex;gap:24px;align-items:flex-start">' + phone(13, 'peek') + phone(13, 'open') + phone(13, 'gallery') + '</div>')
    b += spec('A sense of scale (Demo 7): build notes', NOTES)
    return b


NOTES = [
    ('What this is', 'A guided tour of side-view frames. Each frame centres one object at true scale on a no-topography Earth, with the flat model\'s level line and the globe\'s curve drawn together. One slider, previous and next, the arrow keys, and Play tour. No other interaction, no commentary on the stage.'),
    ('The one rule of the picture', 'The object always fills about the same height on screen (400 px of 900 on desktop, 210 px of 844 on a phone). So the scale is px/m = target ÷ height, with one exception: an object wider than 86% of the frame (Everest) is shrunk until it fits (316 px high), the car and the bus (269 and 261 px) are zoomed out a little more so the earlier objects fit beside them, and the trench (391 px on desktop) leaves room for its strip. Only the frame width changes (1,064 px ÷ that scale), and with it the drop of the curve at the frame\'s edge. Nothing is exaggerated; the curve is a single line until it is truly bigger than a pixel. That happens near step 11 (Concorde, 1.0 px) and is plain by step 14 (23 px).'),
    ('The maths, and one trap', 'The same formulas as the Over the horizon golden table: horizon d = √(h(2R + h)), dip = acos(R/(R + h)), R = 6,371.0088 km, k = 0 by default. The drop of the surface at distance x must be computed as x² / (R + √(R² − x²)), not R − √(R² − x²): the second form loses its digits at human scale (at x = 1 m it is wrong in the third figure in double precision). gen/scale_golden.py checks every step against an independent route (the tangent length, asin, and 60-digit arithmetic for the drop) and the brief\'s figures (336 km, 369 km, 3.3°); all pass. The round 2 checks (the trail, the symbol captions, the trench) are at the end of the file.'),
    ('The two lines', 'The globe\'s curve (steel, solid) and the flat model\'s level line (clay, dashed, drawn on top), both through the object\'s base, the level line being the tangent there. Where they coincide the dashes ride on the steel. Labels: "globe surface (R = 6,371 km)" on the left under the curve and "level line (flat model)" on the left under the line (from round 2: both under the ground, so the earlier objects have the sky side). The first frames, where the two coincide, are the point of the demo. A label never moves onto the object.'),
    ('The sightline from the top', 'For steps that stand or float (1 to 9, 11 to 14) a thin line leaves the top at the horizon dip (steel, the globe model), and a dotted clay line stays level from the top (the flat model: the horizon is at eye level, as in Over the horizon). They are drawn only when they are at least 3 px apart at the right edge (Everest and above). Their tags say the distance and the dip. Below that the numbers are in the card. A small arc marks the dip.'),
    ('Markers (the caption wording is superseded: see Enlarged symbols below)', 'An airliner, Concorde, the jump balloon and the station are far smaller than the frame. They are drawn as a marker at a readable size (92, 92, 44 and 112 px) with a dashed ring, and a line above them says "marker not to scale: the airliner is about 66 m long, 0.6 px at this scale". The altitude is the vertical dotted line from the surface, with its length written beside it. The Kármán line has no marker: a dotted line across the frame at 100 km.'),
    ('Steps below and across', 'Step 10 puts the sea-level line near the top and draws the trench downward (10.9 km), with a dashed line at Everest\'s height measured down for comparison. Step 15 draws the width of the contiguous United States as a thick line lying on the curve, with the drop at the ends. Step 16 is a whole-Earth frame: the Earth as a circle, the Moon beside it at its true size (27% of the width), the level line tangent at the bottom. Step 17 (optional) shows the Moon at its true distance, 30 Earth widths away.'),
    ('Round 2: the trail (the earlier steps stay on stage)', 'Rules, for Rohan (the same text is at the top of gen/scale_trail.py). 1) Every earlier object that stands on the ground is drawn with its own silhouette at the current scale s, so its height on screen is height × s: the ratio between two objects on screen is the ratio of their cited heights. 2) They line up right to left from the current object, nearest first, GAP = 12 px apart. 3) Under 2 px tall a silhouette becomes a tick: 1.4 px wide, at least 3 px tall. A tick is a symbol, enlarged, and the legend under the tags says so. 4) Other earlier objects: a marker (an enlarged symbol on a dotted stem, at its true altitude), a depth bar below the line (the trench: true depth, no width, fading out where it runs off the bottom of the stage, its label above the line like the others), or, for the Kármán line, a dashed line across the frame with no slot. 5) The last four earlier objects keep a label above them; older ones keep only the mark and a tooltip. In a zoom the fifth label fades out as the next fades in. 6) Placement stops when the next slot would end less than 40 px from the left edge; the rest are counted in the legend ("+7 not shown"). A slot may run off the edge (Everest does): clipped, never shrunk. Labels are clamped to the edge. 7) No trail on the trench cut, the United States, the Earth and Moon, and the Moon distance. 8) In a zoom the leaving object slides to its slot while everything shrinks with the log zoom; the slide finishes at 62% of the way; the new object fades in at the centre. Reduced motion: no slide. 9) The car and the bus are zoomed out a little more (269 and 261 px tall) and stand right of the middle, so the person, and the car and person, fit beside them. 10) The level-line and globe-surface tags sit under the ground at the left on every object step, so the sky side is free for the trail.'),
    ('Enlarged symbols say so', 'Wherever a symbol is drawn larger than the thing it stands for, the object carries a caption in plain words, on the object, in a form that matches it: airliner and Concorde "Aircraft drawn larger than scale · cruising altitude to scale"; the jump "Balloon and capsule drawn larger than scale · altitude to scale"; the station "Station drawn larger than scale · altitude to scale". Under it, the real length and how many pixels it is here (66 m is 2.5 px). On a phone the second line is shortened to the altitude phrase. The same rule covers: ticks and the small symbols in the trail (one line in the legend), the trench depth bar (width not drawn, in its tooltip and the legend), and the United States line ("Line drawn thicker than scale · length to scale"). The silhouettes of people, cars, towers and the mountain are drawn at their true height; their widths are layout figures, as before.'),
    ('Round 2: the Mariana Trench cut', 'Replaces the plain line. A sideways cut of the seafloor from a cited bathymetric profile: GEBCO_2020 Grid (15 arc-second, public domain with acknowledgement), a north-south line along 142.592° E through Challenger Deep, 112 points, read through the Open Topo Data API on 18 Dec 2026, nothing smoothed or edited (gen/trench_gebco2020.json, loaded by gen/trench_profile.py, which has the full source note). The profile is real, not simplified: the sample spacing is 1.1 km near the Deep and 5.6 km outside. Depth is to scale (the same px per metre as the frame). The ground distance is compressed ×8 so the whole 233 km fits, and the frame says so three times: a tag ("Depth to scale · horizontal compressed ×8"), the scale bar ("20 km along the ground (×8 compressed)") and a second strip under the cut that draws the same profile with nothing compressed. Everything in the cut, including the globe\'s curve, uses the same compressed distance, so the curve falls 1.1 km at each edge. Water darkens with depth (a gradient from sea level to 10.9 km); a faint gauge every 2 km; Everest\'s height is drawn down from sea level for comparison; Challenger Deep is the NOAA figure, 10,935 m ±6 m (the lowest profile sample is 10,927 m: the grid cells are about 450 m wide). The two sides are not alike (south side 5.8°, north side 8.4° over the 44 km either side of the Deep, computed here from the profile, not cited). South is on the left. The true-shape strip is the honest picture: at true scale the walls are gentle, and the V is a product of the compression. The trench step is shortened a little (391 px on desktop) so the cut, its label, the strip and the scale bar fit. For Rohan: draw the profile as a polyline from trench_gebco2020.json (pairs of latitude and elevation in metres, negative below sea level): x in px = (latitude - 11.37) × 111,195 m × s / 8, measured from the Deep; y = surface(x) + depth × s, with depth = minus the elevation. For Karan: a Methods source entry is needed (GEBCO_2020 Grid, its terms of use, the NOAA depth record), and the DOI of the 2020 grid has not been checked.'),
    ('Silhouettes', 'Original art in gen/scale_sil.py: person, car, a generic double-decker bus (two decks of windows, no operator, livery or model), redwood, a robed statue with a torch on a stepped pedestal (our own figure, not a copy of any sculpture\'s detail), a lattice tower (an outline with three platforms and an arch), a stepped tower with a needle, a mountain outline, an airliner, Concorde, a balloon with a capsule, a modular station. They are drawn in metres and scaled with the frame. The Statue, the Eiffel and the stepped tower are generic silhouettes of public landmarks: no photograph or third-party drawing was used. Kabir to check.'),
    ('The step bar', 'On the stage, bottom, from x 136 so the mute and model beads stay clear (80 px high with a 44 px control row). Play tour is the one primary button on the screen. The slider has 17 equally spaced marks (not log: the steps are what is meant), a name tag over the knob, and the span written under it ("1.75 m" to "384,400 km"). Previous and next are beads; they disable at the ends.'),
    ('Panel', 'Model (Side by side, Globe, Flat: the same three states as the model bead), the step card with previous and next (Left and Right), the fact card, Light bending, Where the sizes come from. Foot as every demo. No photos: this demo has nothing to photograph, so no "What cameras record".'),
    ('The fact card', 'Four rows and one sentence per step, all computed by core: height (or altitude, depth, width), the horizon distance from the top, the dip, and the curve\'s drop at the frame\'s edge. The sentence says the drop in words and pixels, except for Everest (336 km), the airliner (369 km, 3.3°), the trench (deeper than Everest is high) and the United States (the drop at each end). The mock-up numbers use the Over the horizon formulas; Karan\'s core replaces them.'),
    ('Light bending', 'Off by default (k = 0, a geometric cut). Standard (k = 0.143) changes only the horizon figures and adds one row to the card; the drawing does not change. The note says that.'),
    ('Tour', 'Play tour moves to the next step every 4 seconds with a log zoom of 1.2 s between them, and stops at the last. The button becomes Pause tour. Any manual step stops it. Reduced motion: the frames cut, no zoom. The log zoom uses scale s(t) = exp((1 − t)·ln s_a + t·ln s_b); the object and the curve redraw each frame, so the drop at the edge is always right (Vikram\'s note covers precision).'),
    ('Keyboard and screen readers', 'Left and Right (or A and D) step; Home and End jump; Space or K plays and pauses the tour; G cycles the model (the same bead). The slider has a role, min, max, value and a value text that names the step. The scene is an image with a label that names the object. The fact card is a polite live region, so a change is read once.'),
    ('Beads', 'Mute bead at 24 px, model bead at 80 px, as everywhere. In this demo the model bead cycles Globe, Flat, Side by side (default), like Over the horizon. The player opens above the mute bead and does not cover the step bar (the bar starts at x 136).'),
    ('Tablet and phone', 'Tablet (820): scene on top, step bar, a four-column fact card, the model switch; the panel is a slide-over. Phone (390): the scene fills the screen with the object standing left of centre (x 120) so the tags have room on the right, the sheet peeks with the slider and Play tour, and opens to the facts and the model switch (the scene stays visible above it). The object keeps 210 px of height. Phone tags are shortened ("level from top (flat)", "globe: 369 km, 3.3° below") and the marker is drawn at 62% size.'),
    ('View from here (the gallery)', 'A corner card, top right of the stage (8 px from the top, clear of the 400 px panel column), 272 px wide and a fixed 252 px tall: header 40, then the photograph (it takes whatever height the words leave, never less than 72 px), then the words. It never sits over the object or the step bar; the sightline tags start at y 266, under it, and the "marker not to scale" note sits left of the marker so it never runs under the card. The words, in this order, are Karan\'s: what the picture looks at (bold), the photographer and licence, "Taken from" and the height in the source\'s own words (with the source\'s own caveat where it has one), then "Lens: not stated" (or the focal length or field of view, if a source ever states one) and the Source link. Nothing is cut off with an ellipsis: if the words are long the photo shrinks. It is the existing photo card (the same "Observed" tag, enlarge button and stepper as What cameras record) with a header, a pause button and a progress line. 1 to 3 photos per step, nearest to the step\'s own height first (galleryFor); with one photo there are no arrows, no pause and no progress line. Auto-advances every 6 s, pauses on hover and on keyboard focus, has a Pause button (WCAG 2.2.2), and does not advance by itself under reduced motion. Hide leaves a 44 px bead with the count; the choice is remembered on the device. Phones: it is a row in the open sheet, not a corner card.'),
    ('The gallery rules', 'Real, openly licensed photographs only. The caption shows only what the source states: "Taken from ..." in the source\'s words or "Height not stated by the source", and "Lens: not stated". No prediction, no overlay, no drawn horizon on a photo. If no openly licensed photo has been found the card says "No openly licensed photo found yet" and nothing else (five steps now: car, Statue of Liberty, tallest tree, Eiffel Tower, Everest): no stand-in, no illustration. The enlarged viewer shows the full credit: photographer, licence (a link), what is stated about the height, the lens, what it looks at, how the stated height compares with the step\'s own size (viewFacts ratioToStep), the source address, the date we checked it, and the changes we made. Photographs that are not a view towards a horizon (the trench wall) say so in the looking-at line.'),
    ('Photographs: shapes and darkness', 'Landscape photographs (1.3 wide to 1 high or wider) fill the photo area and are cropped to it; the enlarged view shows the whole picture. Tall photographs (the airliner window and the trench wall) and square or dark-disc photographs (Suomi NPP, Apollo 17, HiRISE at Mars) are shown whole, centred on the dark ground, never cropped or enlarged, so a small disc stays small. The enlarged viewer puts a tall photograph on the left at full height with the words on the right.'),
    ('The photographs in this mock-up', 'All 15 of Karan\'s photographs for the scale demo (origin/scale 7ce50f1, public/photos/scale-*.jpg and gen/scale_photos.json, copied from photos.json) are used as they are, with his credits, so the mock-up shows the real captions. docs/SCALE-PHOTOS.md there is the source of truth for licences and wording; Kabir checks them. The Apollo 17 distance (about 29,400 km) and the airliner altitude are quoted from the file pages, as he records.'),
    ('Karan\'s data (docs/SCALE-DATA.md, origin/scale 904421d)', 'The mock-up now uses his sourced sizes and order: car 1.435 m; a double-decker bus (4.42 m, TfL) instead of a house, because no primary page gives a house height; the Statue of Liberty (92.99 m) before the tallest known tree (115.52 m) so every zoom is outward; Eustace\'s 41.42 km for the jump (Baumgartner\'s 38.97 km goes in the sentence); the ISS at 250 miles = 402 km (not 420); the US width 4,654.2 km. The golden check compares the horizon distance along the surface and the dip for all 13 standing or floating steps with his table: all agree to his rounding. The frame in the mock-up is the stage (1,064 by 900, object 400 px tall = 0.44 of the height); his frameFor takes aspect and fill, so the build passes the real stage shape and a fill of about 0.44. The 16:9 and 0.5 in his table are defaults, not a layout requirement.'),
    ('Open questions', '1) The horizon figure: the card shows the line of sight, sqrt(h(2R + h)), the same as Over the horizon and the brief\'s 336 km and 369 km; Karan\'s table leads with the distance along the surface (368 km at cruise, 2,207 km at the ISS). They differ by 4% at the ISS. The mock-up shows the line of sight on every card, and adds "Along the surface" as a fifth row from the Kármán line up. Arjun or Vikram to confirm. 2) Karan\'s oracle prints the drop as R - sqrt(R² - x²); in double precision that loses everything below a micrometre (a person, a car, the bus), so Siddharth should use x²/(R + sqrt(R² - x²)) for those steps, which is what dropAtM does. 3) The last two frames: the flat model draws no sphere, so they show the globe\'s sizes; the mock-up shows the flat level line only. 4) The gallery now follows the records in docs/SCALE-PHOTOS.md: 15 photographs, five steps with none. 5) Auto-advance of the photo gallery every 6 s is my number, and should the gallery open by default on desktop? The mock-up says yes. 6) 16 steps or 17 (the optional Moon-distance frame).'),
]
