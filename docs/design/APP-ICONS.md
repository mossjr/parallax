# Parallax app icons: how they are made

The icon is our flat-disc model icon (the north-pole azimuthal map from the model bead), at app size, in the flat model's colours. It is our own drawing, not the United Nations emblem: nothing round the rim, no branches, no wreath.

| File in `public/` | Size | What |
|---|---|---|
| `favicon.ico` | 16, 32, 48 | Three separate drawings packed as PNG entries (the 16 is the simplest and boldest) |
| `favicon.svg` | scalable | The small drawing on a 32 grid; in a dark browser theme a thin pale edge separates the dark disc from a dark tab strip |
| `apple-touch-icon.png` | 180 | Full bleed, no transparency (iOS rounds the corners) |
| `icon-192.png`, `icon-512.png` | 192, 512 | Purpose "any": rounded tile, transparent corners |
| `maskable-512.png` | 512 | Purpose "maskable": full bleed; the disc, rim included, sits inside the safe zone (a circle of 40% of the width in radius) |
| `og-image.png` | 1200 × 630 | Share image: the name, one line, the globe and the disc side by side, labelled alike |
| `site.webmanifest` | | Name and short name "Parallax", standalone, Ink theme and background |

Review sheet: `docs/design/app-icons.html`. Share image source: `docs/design/og-image.html`.

## Rebuild

1. `python3 docs/design/gen/app_icon.py` writes `public/favicon.svg` and the source drawings in `docs/design/assets/app-icon/`.
2. `python3 docs/design/gen/og_image.py` writes `docs/design/og-image.html`.
3. Export the PNGs in a browser (the drawings are SVG; Chrome renders them): put each drawing in a blank page at its pixel size, with a transparent page background (`Emulation.setDefaultBackgroundColorOverride` with alpha 0), and capture the clip with `Page.captureScreenshot`. The jobs are `icon-any.svg` at 512 and 192, `icon-apple.svg` at 180, `icon-maskable.svg` at 512, `favicon-16.svg`, `favicon-32.svg` and `favicon-48.svg` at their own sizes (all into `assets/app-icon/png/`), and `og-image.html` at 1200 × 630 (as `png/og-1200x630.png`).
4. `python3 docs/design/gen/make_ico.py` packs `favicon.ico` and copies the PNGs to `public/`; copy `png/og-1200x630.png` to `public/og-image.png`.

## Notes

- The two models keep their colours: the globe is Steel, the flat disc is Clay. The icon is the disc because that is what was asked for; the share image shows both, the same size.
- Fonts in the share image are Instrument Serif and Geist (both SIL Open Font Licence), from `docs/design/fonts/`.
- The head tags are in `index.html`, `public/privacy.html`, `public/terms.html`, `public/404.html` and, because that page is generated, `src/app/methods-render.ts` (then `npx vite-node scripts/build-methods.ts`).
