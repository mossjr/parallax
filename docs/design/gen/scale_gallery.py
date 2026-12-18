"""Demo 7, "View from here": the gallery card, its empty state and the enlarged viewer.
Photos and credits are Karan's records (gen/scale_photos.json, copied from public/photos/photos.json on origin/scale: demo 'scale'); the caption lines are what his viewFacts() builds.
The design only decides where each line goes. No prediction or overlay is ever drawn on a photo."""
import json, math, os
import scale as sc
from ui_parts import *

_HERE = os.path.dirname(os.path.abspath(__file__))
RET = '18 Dec 2026'
ID_TO_KEY = {'us': 'usa', 'earth-moon': 'earthmoon', 'earth-moon-distance': 'moondist'}
# the step sizes Karan's ratio uses: his Earth and Moon frames span the two diameters and the distance frame the distance plus both radii
EXTENT_M = {'earthmoon': 16217e3, 'moondist': 392508e3}
STEP_INDEX = {S['key']: i for i, S in enumerate(sc.STEPS)}


def _load():
    recs = json.load(open(os.path.join(_HERE, 'scale_photos.json'), encoding='utf-8'))
    by = {}
    for r in recs:
        key = ID_TO_KEY.get(r['scale']['stepId'], r['scale']['stepId'])
        by.setdefault(STEP_INDEX[key], []).append(r)
    return by


_ALL = _load()


def extent(i):
    S = sc.STEPS[i]
    return EXTENT_M.get(S['key'], S['v'])


def stated_m(r):
    s = r['scale']
    return s.get('viewFromM', s.get('depthM'))


def photos_for(i):
    """nearest the step's own height first, those with no stated height last (as galleryFor does)"""
    L = list(_ALL.get(i, []))
    def dist(r):
        m = stated_m(r)
        return 1e9 if m is None else abs(math.log(m / extent(i)))
    return sorted(L, key=dist)


def facts(r):
    s = r['scale']
    frm = ('Taken ' + ('at ' if 'depthM' in s else 'from ') + s['viewFromStated']) if 'viewFromStated' in s else 'Height not stated by the source'
    lens = 'Lens: not stated'
    return frm, lens


def title(r):
    t = r['scale'].get('looking') or 'A photograph'
    return t[0].upper() + t[1:]


def short_lic(r):
    return r['licence']


def fit(r):
    return 'cover' if r['width'] / r['height'] >= 1.3 else 'contain'


def alt(r):
    return title(r) + '. ' + r['caption'].split('. ')[0] + '.'


def src(r):
    return 'assets/scale/' + r['file']


def gal_photo(r, n, tot, prog=0, paused=False):
    step = ''
    if tot > 1:
        step = (f'<div class="step"><button aria-label="Previous photo">{ico("chevron-left","sm")}</button>'
                f'<button aria-label="{"Start" if paused else "Pause"} the slideshow">{ico("play" if paused else "pause","sm")}</button>'
                f'<span class="n">{n + 1} of {tot}</span><button aria-label="Next photo">{ico("chevron-right","sm")}</button></div>')
    pr = f'<i class="sc-gal-prog" style="--p:{prog}%"></i>' if tot > 1 and not paused else ''
    img = (f'<div class="sc-gal-img"><img class="{fit(r)}" src="{src(r)}" alt="{alt(r)}"><span class="kind">Observed</span>'
           f'<button class="enlarge" aria-label="Enlarge photo">{ico("maximize-2","sm")}</button>{step}{pr}</div>')
    frm, lens = facts(r)
    meta = (f'<div class="sc-gal-meta"><b>{title(r)}</b><span class="cr">{r["author"]} · {short_lic(r)}</span>'
            f'<span class="cr">{frm}</span><span class="cr">{lens} · <a href="{r["sourceUrl"]}">Source</a></span></div>')
    return img + meta


def gallery(i, n=0, state='open', where='corner', prog=40, paused=False, right=400, top=8):
    """the card for step i. state: open | closed. where: corner | panel"""
    ph = photos_for(i)
    tot = len(ph)
    st = f'right:{right}px;top:{top}px;' if where == 'corner' else ''
    if state == 'closed':
        badge = f'<span class="n">{tot}</span>' if tot else ''
        return (f'<button class="bead sc-gal-bead" style="{st}" aria-label="Show the view from here" aria-expanded="false" aria-controls="sc-gal">{ico("image")}{badge}</button>')
    hide = f'<button class="bead" aria-label="Hide the view from here" aria-expanded="true" aria-controls="sc-gal">{ico("chevron-up","sm")}</button>'
    head_ = f'<header><span class="eyebrow">View from here</span><span class="sc-gal-h"></span>{hide}</header>'
    if ph:
        body = gal_photo(ph[n % tot], n % tot, tot, prog, paused)
    else:
        body = ('<div class="sc-gal-empty">' + ico('image') + 'No openly licensed photo found yet</div>')
    cls = 'sc-gal' + (' in-panel' if where == 'panel' else '')
    return f'<section id="sc-gal" class="{cls}" style="{st}" aria-label="View from here" aria-roledescription="carousel">{head_}{body}</section>'


def ratio_text(i, r):
    m = stated_m(r)
    if m is None: return 'not stated'
    q = m / extent(i)
    return (f'{q:.2f} times' if q < 10 else f'{q:,.0f} times') + ' the size of this step'


def lightbox(i, n=0):
    from build import stage
    ph = photos_for(i)
    r = ph[n % len(ph)]
    svg, info = sc.frame(i, 'both', 'desktop')
    frm, lens = facts(r)
    portrait = r['height'] > r['width']
    rows = [('Photographer', r['author']), ('Licence', f'<a href="{r["licenceUrl"]}">{r["licence"]}</a>'), (frm.split(' ', 2)[0] + ' ' + frm.split(' ', 2)[1] if frm.startswith('Taken') else 'Height', frm.split(' ', 2)[2] if frm.startswith('Taken') else 'not stated by the source'),
            ('Lens', lens.replace('Lens: ', '')), ('Looking at', r['scale'].get('looking', 'not stated')), ('Compared with this step', ratio_text(i, r)),
            ('Source', f'<a href="{r["sourceUrl"]}">{r["sourceUrl"].replace("https://", "")}</a>'), ('Checked', r.get('verifiedOn', RET)), ('Changes made', r.get('modifications', 'none'))]
    dl = '<dl class="sc-lb-meta">' + ''.join(f'<dt>{a}</dt><dd>{b}</dd>' for a, b in rows) + '</dl>'
    nav = (f'<div class="sc-lb-nav"><button class="bead" aria-label="Previous photo">{ico("chevron-left")}</button><span class="num caption">{n % len(ph) + 1} of {len(ph)}</span>'
           f'<button class="bead" aria-label="Next photo">{ico("chevron-right")}</button></div>') if len(ph) > 1 else ''
    close = f'<button class="bead sc-lb-close" aria-label="Close">{ico("x")}</button>'
    imgbox = f'<div class="sc-lb-img{" portrait" if portrait else ""}"><img src="{src(r)}" alt="{alt(r)}">{close if not portrait else ""}</div>'
    text = f'<div class="sc-lb-text"><b>{title(r)}</b><div class="caption">{r["caption"]}</div>{dl}{nav}</div>'
    if portrait:
        text = text.replace('<div class="sc-lb-text">', '<div class="sc-lb-text">' + close, 1)
    box = ('<div style="position:absolute;z-index:6;inset:0;background:rgba(7,9,13,.62)"></div>'
           f'<figure class="card sc-lb{" portrait" if portrait else ""}">{imgbox}{text}</figure>')
    return stage(svg, box, label='Enlarged photo, View from here')
