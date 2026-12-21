"""Pack favicon.ico from the three exported PNGs (16, 32, 48), each its own drawing (a simpler one at 16), and copy the other icons to public/.
Run after the PNGs are exported (see ../APP-ICONS.md):  python3 make_ico.py
An ICO can hold PNG images; every browser and Windows since Vista reads them."""
import os
import struct
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
PNG = os.path.join(HERE, '..', 'assets', 'app-icon', 'png')
PUBLIC = os.path.join(HERE, '..', '..', '..', 'public')


def png_bytes(path):
    im = Image.open(path).convert('RGBA')
    import io
    b = io.BytesIO()
    im.save(b, 'PNG', optimize=True)
    return im.size, b.getvalue()


def pack_ico(sizes):
    entries = []
    for s in sizes:
        (w, h), data = png_bytes(os.path.join(PNG, f'favicon-{s}.png'))
        assert (w, h) == (s, s), (s, w, h)
        entries.append((s, data))
    out = struct.pack('<HHH', 0, 1, len(entries))
    off = 6 + 16 * len(entries)
    for s, data in entries:
        out += struct.pack('<BBBBHHII', s, s, 0, 0, 1, 32, len(data), off)
        off += len(data)
    for s, data in entries:
        out += data
    return out


def main():
    with open(os.path.join(PUBLIC, 'favicon.ico'), 'wb') as fh:
        fh.write(pack_ico((16, 32, 48)))
    for src, dst in (('apple-touch-icon.png', 'apple-touch-icon.png'), ('icon-192.png', 'icon-192.png'), ('icon-512.png', 'icon-512.png'), ('maskable-512.png', 'maskable-512.png')):
        im = Image.open(os.path.join(PNG, src))
        im.save(os.path.join(PUBLIC, dst), 'PNG', optimize=True)
    for n in ('favicon.ico', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'maskable-512.png', 'favicon.svg'):
        p = os.path.join(PUBLIC, n)
        print(n, os.path.getsize(p), 'bytes')


if __name__ == '__main__':
    main()
