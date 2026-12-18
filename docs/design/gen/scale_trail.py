"""Demo 7, the trail: the earlier steps stay on stage, at the SAME scale as the current step, lined up to the left of the current object.

Rules (this file is the spec Rohan builds from; the numbers are tunable, the rules are not):
  1. Every earlier object that stands on the ground (a person, a car, a tower, a mountain) is drawn with its own silhouette at the current scale s (px per metre).
     Its height on screen is height_m * s, exactly, so the ratio between any two objects on screen is the ratio of their cited heights (the oracle checks this).
  2. They are lined up right to left from the current object: nearest = the step just before. The gap between neighbours is GAP px.
  3. An object whose true height would be under 2 px is drawn as a tick: a 1.4 px line, at least 3 px tall, so it can still be seen. A tick is a symbol, enlarged, and the legend says so.
  4. An earlier object that is not a silhouette gets a slot too: a marker at its altitude (the airliner, Concorde, the balloon: a small enlarged symbol on a dotted stem
     from the ground, at its true altitude), or a depth bar below the line (the trench: true depth, no width). The Karman line is a dashed line across the frame, no slot.
  5. Labels: the last 4 earlier objects keep a label (their short name) above the object (below the bar for the trench). Older ones keep only the mark, with their name and size in a tooltip.
     In a zoom between two steps the fifth label fades out as the next one fades in (alpha = clamp(4 - age)), so nothing pops.
  6. Placement stops when the next slot would end less than EDGE px from the left edge of the drawing area. The rest are not drawn; the legend says how many.
     A slot may run off the left edge (a wide mountain does): it is clipped, not shrunk.
  7. The trail has no slot on the last four frames (the trench cut, the United States, the Earth and Moon, the Moon's distance): the trench shows its own cut and the other three are
     bodies and lengths, not things that stand on the ground. Where they are the current frame, the earlier objects are far under 1 px.
  8. In a zoom the leaving object slides from the centre to its slot while everything shrinks with the log-zoom; the new object grows in at the centre. Nothing jumps.
  9. Reduced motion: no slide; the frames change with the step and the zoom is a short cross-fade.
"""
import math

GAP = 12            # px between neighbours
EDGE = 40           # stop placing when a slot would end this close to the left edge
TICK_MIN_H = 3.0    # a tick is never shorter than this
SMALL_PX = 2.0      # under this a silhouette becomes a tick
LABELLED = 4        # how many of the most recent earlier objects keep a label
IVORY = '#F3EEE2'
IVORY3 = '#C4BFB2'


def _label_w(text, fs):
    return len(text) * fs * 0.56 + 8


def previous(steps, front):
    """the earlier steps that can be on the trail, nearest first"""
    return [j for j in range(front - 1, -1, -1) if steps[j]['kind'] in ('up', 'alt', 'down')]


def alphas(front, t, steps):
    """label alpha for each earlier step. static frame: t = 1 and front = i (the step just before has age 0). In a zoom a -> b (front = b, t) the leaving object a fades its label in."""
    out = {}
    for j in previous(steps, front):
        age = (front - 1 - j) + (t - 1.0)         # t = 1 gives the static ranks
        out[j] = max(0.0, min(1.0, LABELLED - age))
    if front >= 1 and t < 1.0:
        out[front - 1] = t
    return out


def slot_width(S, s, compact, label, alpha):
    """px a slot needs: the object's own width, a marker's fixed width, a bar's 4 px, or the label, whichever is widest"""
    k = S['kind']
    if k == 'up': w = max(2 * S['hw'] * s, 6.0)
    elif k == 'alt': w = 0.0 if S.get('marker') is None else (16.0 if compact else 24.0)
    else: w = 4.0
    if k == 'alt' and S.get('marker') is None: return 0.0
    return max(w, 6 + (label - 6) * alpha) if alpha > 0 else w


def layout(steps, front, s, cx, front_hw, fs, compact, alpha):
    """slots right to left: returns ({j: x_centre}, how many were not placed)"""
    edge = cx - front_hw - GAP
    pos = {}
    dropped = 0
    for j in previous(steps, front):
        S = steps[j]
        w = slot_width(S, s, compact, _label_w(S['short'], fs - 1), alpha.get(j, 0.0))
        if w == 0.0: continue                      # a line takes no slot
        if edge < EDGE:
            dropped += 1
            continue
        pos[j] = edge - w / 2.0
        edge -= w + GAP
    return pos, dropped


def draw(c):
    """c: steps, front (index of the step the frame is on), tour (a, b, t) or None, s, cx, by, dw, fs, compact, gl, curve_y, txt, ss, front_hw (callable idx -> px at scale s)"""
    steps, front, tour, s, cx, by, dw, fs, compact = (c[k] for k in ('steps', 'front', 'tour', 's', 'cx', 'by', 'dw', 'fs', 'compact'))
    gl, curve_y, txt, ss = c['gl'], c['curve_y'], c['txt'], c['ss']
    t = tour[2] if tour else 1.0
    alpha = alphas(front, t, steps)
    hw_b = c['front_hw'](front)
    pos_b, dropped = layout(steps, front, s, cx, hw_b, fs, compact, alpha)
    if tour:
        a = tour[0]
        hw_a = c['front_hw'](a)
        alpha_a = alphas(a, 1.0, steps)
        pos_a, _ = layout(steps, a, s, cx, hw_a, fs, compact, alpha_a)
        pos = {}
        e = min(1.0, 1.6 * t)          # the slide runs ahead of the fade-in, so the leaving object is mostly out of the way before the new one is solid
        for j, xb in pos_b.items():
            xa = cx if j == a else pos_a.get(j, xb)
            pos[j] = xa + (xb - xa) * e
    else:
        pos = pos_b
    o, info = [], []
    markw = 16.0 if compact else 24.0
    base = (lambda x: curve_y(x - cx)) if gl else (lambda x: by)
    for j in previous(steps, front):
        S = steps[j]
        al = alpha.get(j, 0.0)
        if S['kind'] == 'alt' and S.get('marker') is None:
            # a line across the frame (the Karman line): dashed, labelled at the right end
            y = by - S['v'] * s
            if -400 < y < by and al > 0:
                o.append(f'<line x1="0" x2="{dw}" y1="{y:.1f}" y2="{y:.1f}" stroke="{IVORY}" stroke-opacity="{.55 * max(al, .35):.2f}" stroke-width="1.2" stroke-dasharray="2 6"/>')
                o.append(txt(dw - 24, y - 6, f'{S["short"]}, {c["fmt_len"](S["v"])}', fs - 1, 500, IVORY3, 'end', f'opacity="{al:.2f}"'))
            info.append(dict(j=j, key=S['key'], kind='line', x=None, h_px=S['v'] * s, tick=False, labelled=al > 0))
            continue
        if j not in pos: continue
        x = pos[j]
        w = slot_width(S, s, compact, _label_w(S['short'], fs - 1), al)
        title = f'<title>{S["name"]}, {c["fmt_len"](S["v"])}</title>'
        if S['kind'] == 'up':
            h = S['v'] * s
            y0 = base(x)
            if h < SMALL_PX:
                th_ = max(h, TICK_MIN_H)
                o.append(f'<g>{title}<path d="M{x:.1f},{y0:.1f}v{-th_:.1f}" stroke="{IVORY3}" stroke-width="1.4" stroke-opacity=".9"/></g>')
                top = y0 - th_
                tick = True
            else:
                o.append(f'<g opacity=".82" transform="translate({x:.1f},{y0:.1f}) scale({s:.8g},{-s:.8g})">{title}{ss.sil(S["sil"])}</g>')
                top = y0 - h
                tick = False
            if al > 0:
                lx = min(max(x, 14 + _label_w(S['short'], fs - 1) / 2), dw - 20)     # a label never runs off the left edge, even when the object does
                o.append(txt(lx, top - 7, S['short'], fs - 1, 500, IVORY, 'middle', f'opacity="{al:.2f}"'))
            info.append(dict(j=j, key=S['key'], kind='up', x=x, w=w, h_px=h, tick=tick, labelled=al > 0))
        elif S['kind'] == 'alt':
            y0 = base(x)
            top = y0 - S['v'] * s
            key, wpx, real, nm = S['marker']
            ms = markw / real
            o.append(f'<g>{title}<path d="M{x:.1f},{y0:.1f}V{top:.1f}" stroke="{IVORY3}" stroke-opacity=".6" stroke-dasharray="3 4" fill="none"/>'
                     f'<g opacity=".85" transform="translate({x:.1f},{top:.1f}) scale({ms:.6g},{-ms:.6g})">{ss.sil(key)}</g></g>')
            if al > 0: o.append(txt(x, top - markw * .6 - 5, S['short'], fs - 1, 500, IVORY, 'middle', f'opacity="{al:.2f}"'))
            info.append(dict(j=j, key=S['key'], kind='alt', x=x, w=w, h_px=S['v'] * s, tick=False, labelled=al > 0))
        else:
            y0 = base(x)
            full = S['v'] * s
            avail = max(c['ybot'] - 10 - y0, 0.0)
            bar = min(full, avail)
            cut = full > avail                       # the bar runs off the bottom of the stage: it fades out there and the label says it continues
            segs = 6
            parts = ''.join(f'<path d="M{x:.1f},{y0 + bar * q / segs:.1f}V{y0 + bar * (q + 1) / segs:.1f}" stroke="{IVORY3}" stroke-width="2" stroke-opacity="{(.9 - .7 * (q / segs)) if cut else .9:.2f}"/>' for q in range(segs))
            o.append(f'<g>{title}{parts}</g>')
            if al > 0:
                # the label sits above the line like every other label (below the ground is where the two surface tags are); the bar below it is the depth
                lx = min(max(x, 14 + _label_w(S['short'], fs - 1) / 2), dw - 20)
                o.append(txt(lx, y0 - 8, S['short'], fs - 1, 500, IVORY, 'middle', f'opacity="{al:.2f}"'))
            info.append(dict(j=j, key=S['key'], kind='down', x=x, w=w, h_px=full, tick=False, labelled=al > 0, cut=cut))
    return ''.join(o), dict(items=info, dropped=dropped, any=bool(info) or dropped > 0)
