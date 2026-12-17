def lin(c):
    c = c / 255
    return c / 12.92 if c <= .03928 else ((c + .055) / 1.055) ** 2.4

def hx(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

def L(rgb):
    r, g, b = rgb
    return .2126 * lin(r) + .7152 * lin(g) + .0722 * lin(b)

def cr(a, b):
    x, y = sorted([L(a), L(b)], reverse=True)
    return (x + .05) / (y + .05)

def over(fg, a, bg):
    return tuple(fg[i] * a + bg[i] * (1 - a) for i in range(3))

if __name__ == '__main__':
    ink = hx('#0C0F16')
    ivory = hx('#F3EEE2'); ivory2 = hx('#C4BFB2'); ivory3 = hx('#9A9689')
    steel = hx('#8DB6DD'); clay = hx('#E39A68'); sun = hx('#F2C56E')
    print('luminance steel/clay/sun', round(L(steel), 3), round(L(clay), 3), round(L(sun), 3))
    backs = {
        'space (#07090D)': hx('#07090D'),
        'night ocean (#0F1B2E)': hx('#0F1B2E'),
        'sunlit ocean (#3E6C9C)': hx('#3E6C9C'),
        'noon sky (#9EC4EA)': hx('#9EC4EA'),
        'cloud / glare (#E6EBF2)': hx('#E6EBF2'),
        'pure white': (255, 255, 255),
    }
    for alpha in (0.72, 0.80):
        print('--- glass fill alpha', alpha)
        for n, b in backs.items():
            panel = over(ink, alpha, b)
            row = [n, '%s' % ('#%02x%02x%02x' % tuple(int(v) for v in panel))]
            for lab, c in [('ivory', ivory), ('ivory2', ivory2), ('ivory3', ivory3), ('steel', steel), ('clay', clay), ('sun', sun)]:
                row.append('%s %.1f' % (lab, cr(c, panel)))
            print(' | '.join(row))
    print('--- solid fallbacks (92% opaque on white, ink)')
    panel = over(ink, .92, (255, 255, 255))
    for lab, c in [('ivory', ivory), ('ivory2', ivory2), ('steel', steel), ('clay', clay)]:
        print(lab, round(cr(c, panel), 1))
    print('--- buttons')
    print('ink on ivory', round(cr(ink, ivory), 1), ' ink on steel', round(cr(ink, steel), 1), ' ink on clay', round(cr(ink, clay), 1))
    print('--- title screen text on space', round(cr(ivory, hx('#07090D')), 1), round(cr(ivory2, hx('#07090D')), 1), round(cr(ivory3, hx('#07090D')), 1))
    print('--- non-text UI 3:1: hairline ivory .55 on panel (sunlit ocean)')
    panel = over(ink, .72, hx('#3E6C9C'))
    print('ivory 55% on panel', round(cr(over(ivory, .55, panel), panel), 1), ' 40%', round(cr(over(ivory, .40, panel), panel), 1))
    print('slider track fill ivory on track (ivory 22% on panel)', round(cr(ivory, over(ivory, .22, panel)), 1))
