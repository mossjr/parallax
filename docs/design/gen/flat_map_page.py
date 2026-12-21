"""Flat map selector: mock-ups.   python3 flat_map_page.py  ->  ../flat-map.html   (serve the repo root; the page links ../../src/styles/app.css)

What this is: a design for ONE shared setting that picks which published flat map the flat side of every module uses (monopole disc, bi-polar, periodic rectangle, infinite plane),
plus the two honest states a module can be in when a map's source says nothing about a body ("what if" and "doesn't say"), and the two Methods-only entries (Ferguson 1893, "no map").

What is NOT here: any claim about what a source says. Names, one-line descriptions and the module x map matrix are LAYOUT PLACEHOLDERS until Karan's source matrix lands; every such string is marked in the page.
"""
import os

import disc_scale_page as ds
import flat_map_icons as fi

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "flat-map.html")
uid, frame, notes, panel, plain_section = ds.uid, ds.frame, ds.notes, ds.panel, ds.plain_section

# name, one line (layout placeholders: Karan's research decides the final wording)
MAPS = {
    "monopole": ("Monopole disc", "One centre, the North Pole. The map used so far."),
    "bipolar": ("Bi-polar", "Two centres: a north and a south."),
    "periodic": ("Periodic rectangle", "“Pac-Man” map: it wraps east to west."),
    "plane": ("Infinite plane", "The known region, with no rim: the plane goes on."),
}
DEFAULT = "monopole"
HINT = ("The flat model has more than one published map. This picks the one the flat side uses in every demo. "
        "It does not change the globe model.")


def cards(sel, compact=False, grid=False):
    gid = uid("fm-g")
    out = []
    for k in fi.MAPS:
        name, line = MAPS[k]
        on = k == sel
        out.append(f'<button class="fm-opt" type="button" role="radio" aria-checked="{"true" if on else "false"}" tabindex="{0 if on else -1}">'
                   f'{fi.thumb(k, 40 if compact else 48, uid(k))}<span class="fm-text"><span class="fm-name">{name}</span><span class="fm-line">{line}</span></span>'
                   f'<span class="fm-radio" aria-hidden="true"></span></button>')
    return f'<div class="fm-group{" is-grid" if grid else ""}" role="radiogroup" aria-label="Flat map" id="{gid}">{"".join(out)}</div>'


def section(sel=DEFAULT, open_=True):
    sid, bid = uid("ps-h"), uid("ps-b")
    changed = sel != DEFAULT
    val = f'<span class="section-value is-changed">{MAPS[sel][0]}</span>' if changed else ""
    head = (f'<button class="section-head" type="button" id="{sid}" aria-expanded="{"true" if open_ else "false"}" aria-controls="{bid}">{fi.icon(sel, 18)}'
            f'<span class="section-title">Flat map</span>{val}{ds.ICON_CHEV}</button>')
    if not open_:
        return f'<section class="section" data-section="flat-map">{head}</section>'
    body = (f'<div class="section-body" id="{bid}" role="region" aria-labelledby="{sid}"><p class="ds-only">Used by the flat model only. The globe model does not depend on it.</p>'
            f'{cards(sel)}<p class="hint">{HINT} <a class="link-quiet" href="#methods">Methods: flat maps</a></p></div>')
    return f'<section class="section" data-section="flat-map">{head}{body}</section>'


def chip(kind):
    if kind == "whatif":
        return '<span class="fm-chip is-whatif">What if</span>'
    if kind == "none":
        return '<span class="fm-chip is-none">Doesn’t say</span>'
    return ""


def pred(kind, title="Flat model predicts", rows=None, why=""):
    """the flat side of a prediction card in one of the three states. rows are SAMPLE numbers (layout only)."""
    rows = rows or []
    if kind == "none":
        body = (f'<p class="fm-none">This model doesn’t say.</p><p class="fm-why">{why}</p><a class="link-quiet fm-more" href="#methods">What the source covers</a>')
    else:
        body = "".join(f'<div class="ds-row"><dt>{a}</dt><dd>{b}</dd></div>' for a, b in rows)
        body = f'<dl class="ds-facts">{body}</dl>'
        if kind == "whatif":
            body += (f'<p class="fm-why">{why}</p><a class="link-quiet fm-more" href="#methods">How this construction is built</a>')
    cls = {"stated": "", "whatif": " is-whatif", "none": " is-none"}[kind]
    return (f'<div class="fm-pred{cls}" role="group" aria-label="{title}"><div class="fm-pred-head"><span class="fm-pred-title">{title}</span>{chip(kind)}</div>{body}</div>')


def pill(text, tags=()):
    t = "".join(f'<span class="ds-pilltag">{x}</span>' for x in tags)
    return f'<div class="chip ds-pill"><span class="ds-dot"></span>{text}{t}</div>'


def stage_mock():
    """a schematic stage: the model pill, a what-if object with a dashed label, and the 'doesn't say' notice. The disc is a stand-in picture, not a render."""
    return ('<div class="fm-stage" role="img" aria-label="Schematic of the stage with a what if label and a notice">'
            f'<div class="fm-stage-map">{fi.thumb("bipolar", 220, "st")}</div>'
            f'<div class="fm-st-pill">{pill("Flat model · Bi-polar")}</div>'
            '<span class="fm-st-sun"><i></i><span class="fm-st-label is-whatif">Sun · what if</span></span>'
            '<div class="fm-st-note"><span class="fm-chip is-none">Doesn’t say</span><span>Moon’s path on this map: this model doesn’t say, so none is drawn.</span></div></div>')


def settings_sheet(sel=DEFAULT, w=560, grid=True):
    row = (f'<div class="st-row is-stacked ds-row-st"><div class="st-label"><span class="st-name">Flat map</span><span class="st-hint">{HINT} The same setting as the Flat map section in each demo.</span></div>'
           f'{cards(sel, compact=True, grid=grid)}</div>')
    return (f'<div class="glass st-sheet ds-sheet" style="width:{w}px"><h2 class="st-head" style="font:var(--t-h2)">Settings</h2><div class="st-body"><section class="st-group"><h3>View</h3>{ds.VIEW_ROWS}'
            f'{row}</section></div></div>')


def icon_sheet():
    big = "".join(f'<figure class="fm-ic"><div class="fm-ic-row">{fi.thumb(k, 128, "b" + k)}{fi.thumb(k, 64, "m" + k)}{fi.thumb(k, 40, "s" + k)}{fi.thumb(k, 16, "x" + k)}</div>'
                  f'<div class="fm-ic-row">{fi.icon(k, 48)}{fi.icon(k, 24)}{fi.icon(k, 18)}{fi.icon(k, 16)}</div><figcaption>{MAPS[k][0]}</figcaption></figure>' for k in fi.MAPS)
    return f'<div class="fm-ic-wrap">{big}</div>'


def methods_blocks():
    legend = ('<p class="fm-legend"><span class="fm-chip is-stated">Stated</span> the source gives a rule · <span class="fm-chip is-whatif">What if</span> our construction, labelled · '
              '<span class="fm-chip is-none">Doesn’t say</span> nothing is drawn</p>')
    mods = ["Flight paths", "Star trails", "Sunrise and sunset", "Moon’s face", "Lunar eclipse"]
    # SAMPLE cells: layout only. Karan's matrix replaces every cell.
    sample = [["Stated", "Stated", "Stated", "Stated"], ["Stated", "What if", "Doesn’t say", "Stated"], ["Stated", "What if", "Doesn’t say", "Stated"], ["What if", "What if", "Doesn’t say", "What if"], ["Stated", "What if", "Doesn’t say", "Stated"]]
    kmap = {"Stated": "is-stated", "What if": "is-whatif", "Doesn’t say": "is-none"}
    head = "".join(f"<th>{MAPS[k][0]}</th>" for k in fi.MAPS)
    trs = "".join(f"<tr><th scope=\"row\">{m}</th>" + "".join(f'<td><span class="fm-chip {kmap[c]}">{c}</span></td>' for c in row) + "</tr>" for m, row in zip(mods, sample))
    table = f'<table class="fm-matrix"><tr><th></th>{head}</tr>{trs}</table>'
    img = ('<div class="fm-img-slot" role="img" aria-label="Image slot"><span>Image slot</span><small>Shown only if an openly licensed scan exists. Karan checks the licence; until then the card has no image.</small></div>')
    cards_ = (f'<div class="fm-mcards"><article class="fm-mcard">{img}<h4>Ferguson, 1893: “Square and Stationary”</h4><p class="fm-ph">[Short neutral description from Karan’s research: who, when, what the map shows, what the source says about the Sun, Moon and stars.]</p>'
              '<p class="fm-cred">Credit line: [author, licence, source URL: filled from the file page].</p><p class="fm-note-s">Described here only. Not a selectable map.</p></article>'
              '<article class="fm-mcard"><h4>The “no map” stance</h4><p class="fm-ph">[Short neutral description: some flat-earth writers say no map of the whole Earth can be drawn. Karan to word and cite.]</p>'
              '<p class="fm-note-s">Described here only. Nothing is drawn for it.</p></article></div>')
    return (f'<div class="fm-methods"><h3>Which flat map, and what each says</h3>{legend}<p class="fm-sample">Sample layout only: these cells are not the sources’ content</p><div class="fm-scroll">{table}</div>'
            f'<p class="fm-ph">Cells above are SAMPLE layout, not the sources’ content. Karan’s matrix replaces them.</p><h3>Maps described but not drawn</h3>{cards_}</div>')


def build():
    c = []
    c.append("<h2>A · The four map drawings</h2>")
    c.append(icon_sheet())
    c.append('<p class="ds-lead">Each map has a filled picture (cards, Settings, the stage) and a 24 px line icon (section header, rail). The pictures are our own schematics of each layout: where the centres are and where the edges are. They are not copies of anyone’s map. At 16 px the filled pictures hold their shape; the line icons are for 18 to 24 px.</p>')
    c.append("<h2>B · The selector in a demo panel (340 px)</h2>")
    c.append('<div class="ds-row-f">')
    c.append(frame("1 · Folded, default", "Starts folded after the demo's own parameters, so panels stay short. Nothing extra shows while the monopole disc is selected.", panel("Star trails", plain_section("Observer") + section(DEFAULT, open_=False) + ds.section(90, open_=False)), 340))
    c.append(frame("2 · Open, default", "Four radio cards. The selected one has a white ring and a filled dot, so it never depends on colour. Arrow keys move and select, as in any radio group.", panel("Star trails", plain_section("Observer") + section(DEFAULT) + ds.section(90, open_=False)), 340))
    c.append(frame("3 · Bi-polar selected", "The header icon follows the choice. Folded, the header would show “Bi-polar” in Clay with a dot, as Disc scale does.", panel("Star trails", plain_section("Observer") + section("bipolar") + ds.section(90, open_=False)), 340))
    c.append(frame("4 · Folded, changed", "A changed map is never hidden.", panel("Star trails", plain_section("Observer") + section("periodic", open_=False) + ds.section(90, open_=False)), 340))
    c.append("</div>")
    c.append("<h2>C · How a module says what its source says</h2>")
    c.append('<div class="ds-row-f">')
    s = [("Sunrise", "05:47"), ("Sunset", "17:52")]
    c.append(frame("5 · Stated", "The normal card. No chip: a stated prediction needs no label. SAMPLE numbers.", panel("Sunrise and sunset", pred("stated", rows=s)), 340))
    c.append(frame("6 · What if", "A dashed Clay outline and a “What if” chip, the same chip text everywhere. The note says whose construction it is and never calls it the model's claim. SAMPLE numbers.", panel("Sunrise and sunset", pred("whatif", rows=s, why="This map’s source doesn’t say how the Sun moves. This is one reading we built so you can compare. It is our construction, not the model’s claim.")), 340))
    c.append(frame("7 · Doesn’t say", "No numbers, no drawing. The card says so in plain words and points to what the source does cover.", panel("Sunrise and sunset", pred("none", why="The source for this map gives no rule for the Sun.")), 340))
    c.append("</div>")
    c.append('<div class="ds-row-f">')
    c.append(frame("8 · On the stage", "The pill names the map (when it is not the default). A what-if body keeps a dashed label with the words “what if”; a body the model doesn't cover is not drawn, and a notice says so. Schematic, not a render.", stage_mock(), 460))
    c.append(frame("9 · Model pill", "The map name shows only when the map is not the monopole disc.", pill("Flat model · Periodic rectangle") + '<br>' + pill("Flat model"), 420, "ds-small"))
    c.append("</div>")
    c.append("<h2>D · Settings sheet, View group</h2>")
    c.append('<div class="ds-row-f">')
    c.append(frame("10 · Settings, default", "After Default lens, before Disc scale. Two columns at 560 px, so all four show without scrolling.", settings_sheet(DEFAULT), 560))
    c.append(frame("11 · Phone (359 px)", "One column of four 64 px rows.", settings_sheet("bipolar", 359, grid=False), 375, "ds-phone"))
    c.append("</div>")
    c.append("<h2>E · With Disc scale</h2>")
    c.append('<div class="ds-row-f">')
    dis = ('<section class="section" data-section="disc-scale"><button class="section-head" type="button" aria-expanded="true">' + ds.ICON_ORBIT + '<span class="section-title">Disc scale (assumed)</span>' + ds.ICON_CHEV + '</button>'
           '<div class="section-body"><p class="ds-only">Not used by the Periodic rectangle: this map has no disc to scale. Your setting is kept for the maps that use it.</p></div></section>')
    c.append(frame("12 · A map that doesn’t use it", "PROPOSAL, for Vikram: the section stays (so it can be found) but explains itself; the slider and readouts are removed, not greyed out. Which maps use k is his call.", panel("Star trails", plain_section("Observer") + section("periodic", open_=False) + dis), 340))
    c.append("</div>")
    c.append("<h2>F · Methods page</h2>")
    c.append(methods_blocks())
    c.append("<h2>Notes for Rohan, Vikram and Karan</h2>")
    c.append(notes([
        ("Name", "“Flat map”. The app already has a “Flat model” toggle (globe or flat), so “Flat model selector” would read as that. Options: Monopole disc, Bi-polar, Periodic rectangle (“Pac-Man” map), Infinite plane. The wording is a placeholder until Karan’s research confirms the names and whether “Pac-Man” belongs on the card; the attribution is his to verify."),
        ("Control", "Four radio cards (role=radiogroup, one role=radio button each): 48 px picture, name, one line, a radio dot. 64 px tall rows, 44 px minimum target. Not a segmented control: four long names do not fit a 340 px pill, and the picture is the quickest way to tell them apart. Settings uses the same cards in two columns."),
        ("Where", "Panel section “Flat map”, folded by default, placed before “Disc scale (assumed)” and after the demo’s own parameters. Settings View group: after Default lens, before Disc scale. Same value in both (the store, as for disc scale). Value in the folded header in Clay when it is not the monopole disc."),
        ("Stored value", "One enumerated string, default the monopole disc; an unknown or missing value parses to the default (same migration pattern as matchLatDeg). Vikram’s 6.11 decides the name and the null-until-touched question."),
        ("Never disable an option", "Every module offers every map. What a module can say is declared per map (stated, what if, doesn’t say) and the card, the stage and Methods follow that declaration. That keeps the selector one component for every demo."),
        ("Stated / what if / doesn’t say", "Chip text is fixed: “What if” and “Doesn’t say”. A what-if card has a dashed Clay border, the note “…our construction, not the model’s claim”, and a link to how it is built (Methods). A doesn’t-say card has no numbers and nothing is drawn for that body. The state is always shown in words, never by colour or border alone."),
        ("Stage", "A what-if body is drawn with a dashed label that includes “what if”. A body the model doesn’t cover is not drawn; one notice chip lists it. The pill names the map when it is not the default."),
        ("Morph", "Changing the map eases the flat surface to the new layout (the shared morph target for each map), about 0.6 s, with every place, route and marker riding it; with reduced motion it jumps. Karan and Vikram own the targets; I have not drawn the in-between frames."),
        ("Disc scale", "Frame 12 is a proposal: maps that don’t use k keep the section but explain. Vikram decides which maps use k (the plane probably does; the rectangle and bi-polar maybe not)."),
        ("Pictures", "Our own schematics: a graticule and the same abstract land shapes as the app icon. The periodic one shows a land shape leaving the right edge and coming back at the left; its top and bottom edges are drawn solid and its sides dashed. If the source treats the top and bottom differently, Karan tells me and I redraw it. The plane draws the known region as a disc with a dashed edge fading into a grid."),
        ("Methods", "The matrix and the two described-only entries (Ferguson 1893, “no map”) are layout only. Every cell and paragraph is a placeholder until Karan’s matrix and wording arrive. The Ferguson image slot stays empty unless an openly licensed scan is found and credited from its file page; no emoji, no stock art."),
        ("Not built, not tested", "Static mock-ups on the live CSS. No behaviour, keyboard or morph was exercised. Numbers in frames 5 and 6 are sample values, not predictions."),
    ]))
    body = "\n".join(c)
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=1600"><title>Flat map selector · Parallax design</title>
<link rel="stylesheet" href="../../src/styles/app.css"><link rel="stylesheet" href="disc-scale.css"><link rel="stylesheet" href="flat-map.css"></head>
<body class="ds-body"><div class="ds-page"><h1>Flat map selector</h1>
<p class="ds-lead">One shared setting for the map the flat side uses: monopole disc, bi-polar, periodic rectangle or infinite plane. Mock-ups on the live app’s CSS. Names, one-liners and the matrix are layout placeholders until Karan’s source research lands; nothing here says what any source claims.</p>
{body}
</div></body></html>
"""


if __name__ == "__main__":
    with open(OUT, "w") as fh:
        fh.write(build())
    print("ok", OUT)
