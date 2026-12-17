# Generators for the mock-ups (reference only)

Python 3 + numpy + Pillow. These scripts produce the HTML pages and scene art in the parent folder (`docs/design/`). The app does not use them.

    cd docs/design/gen
    python3 build.py

All paths are relative to the script's own folder, so this runs from a fresh clone. The two source textures are included so the build is repeatable:

- `moon2k.jpg`: NASA SVS CGI Moon Kit, LROC colour map (public domain), used by `moonimg.py`
- `bm3840.jpg`: NASA Visible Earth, Blue Marble (public domain), used by `satmap.py`

`land110.json` is Natural Earth 1:110m land (public domain) and `icons/` is Lucide (ISC). Licence details are in `../LICENCES.md`.

The star, Sun and Moon positions in the art are simple geometry for illustration. Do not quote them; the app's core replaces them.
