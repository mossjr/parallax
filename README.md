# Parallax

A three.js sky lab by Kyle Davis (a Serious Goose Media app). It shows what we observe (star trails, sunrise and sunset) beside what each model of the Earth predicts: the globe, and a flat disc with the north pole in the centre. The tone is neutral: each model's geometry is computed from its stated assumptions and drawn honestly next to real, openly licensed photographs. It never judges.

Live: https://parallaxskylab.com

Vite + TypeScript + three.js. A static site: no backend, no cookies, no keys, no analytics. The only call to another host is the place search (Open-Meteo geocoding).

Read first: `docs/BRIEF.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/SECURITY-CHECKLIST.md`.

## Licences, in short
- The **code** is MIT (`LICENSE`). Copy it, change it, build your own.
- The **music** in `public/audio` is by Kyle Davis under CC BY 4.0 (credit "Kyle Davis"): see `public/audio/LICENSE.md`. Forks may keep it.
- **Photographs, the satellite map and data** keep their own licences and credits: see `THIRD_PARTY.md`.
- Security reports: `SECURITY.md`. Contributing: `CONTRIBUTING.md`.

## Run it

```
npm install
npm run dev          # http://localhost:5173 (PARALLAX_PORT=5180 to change)
npm run typecheck
npm test             # unit tests (core, engine maths, app code, neutral-tone grep)
npm run build        # writes dist/
```

Check the production build under the real Content-Security-Policy (from `public/_headers`):

```
npm run build && node scripts/serve-dist.mjs 4180
```

Open http://127.0.0.1:4180 and watch the console: there should be no CSP violations on the title, the menu, either demo, or the place search.

Useful URL flags: `?perf=off` turns off the automatic resolution drop (an automated browser's frame rate is throttled and would trigger it).

## Using it

Title: Begin. Menu: pick a demo. In a demo everything is in the right-hand glass panel.

- Place: search (Open-Meteo), example places, or tick "Click the model to choose a place" and click the globe or disc in the outside view.
- Model: Globe or Flat. The surface unrolls from sphere to disc (about 2.6 s).
- View: Outside orbits the model. Observer stands on it and looks up.
- Drag to look or orbit, scroll or pinch to zoom, arrow keys and +/- work when the 3D view is focused. Esc goes back to the menu.
- Star trails: Start/Stop, speed, how many stars, Clear trails; Polaris and Sigma Octantis are labelled.
- Sunrise and sunset: a date and time scrubber, Play the day, Go to sunrise/sunset. The globe shows the day/night boundary; the flat model shows the sun, its stem to the ground and the circle of light, with its stated parameters in the panel (all adjustable).
- Sound and credits: music and effects volume. Settings and credits (title and menu) holds motion and picture quality and every credit.

Reduced motion: follows the operating system by default (Settings: "Calm" forces it). Camera moves become cuts, the morph is instant, trails and the title orbit stop.

## Layout

```
src/contracts/   the types the code agrees on (core.ts for the sky maths, app.ts for the app). Change with care.
src/core/        the sky maths. Pure TypeScript, no three.js, no DOM.
src/engine/      three.js: stage, camera, earth mesh and morph, observer render path, labels, stars, sun
src/app/         shell (screens, routing), shared panel sections, audio, settings, store
src/ui/          panel renderer, icons, DOM helpers. Text only goes in through textContent.
src/demos/       one folder per demo + registry.ts (the only list of demos) + _template/
src/styles/      app.css (imports the design tokens from docs/design/tokens.css)
public/          _headers (the CSP; keep it the only one), 404/privacy/terms, photos, audio
tests/           engine maths, app code, tone grep
```

### Adding a demo

Copy `src/demos/_template`, add its `meta.ts` and `index.ts`, add one line to `src/demos/registry.ts`. Everything a demo creates goes through `ctx.scope`; its panel is a `PanelSection[]`. Two conventions beyond the contract, both in `stage.layers.earth.userData` (read by the stage every frame):

- `dayNight = true` turns on the globe's day/night boundary and the flat model's circle of light.
- `observerSky = { sun: [x, y, z], day: 0..1, glow: 0..1 }` colours the observer view's sky (sun in observer space: +X east, +Y up, -Z north).

### Adding music

Put files in `public/audio/` and list them in `public/audio/soundtrack.json` (see `SoundtrackManifest` in `src/contracts/app.ts`: title, artist, licence, file, scene, loop, gainDb). An empty or missing manifest plays a quiet generated ambience instead. Every track needs a licence, and it shows in Settings and credits. Mind the licence of anything you add (`LICENSE-AUDIO.md` covers only the music shipped here).

### Photos

`public/photos/photos.json` lists each photo with author, licence, licence URL, source URL and the date it was checked. Records that are incomplete, or whose file is not a plain relative path, are ignored. Files must be 200 KB or less (CI checks).

## Not done yet / known limits

- Photographs: a place with no matching photo shows "No photo matches this place yet."
- Music: `public/audio/soundtrack.json` lists the tracks. An empty or missing manifest plays a quiet generated ambience instead (this is what a fork without the music gets).
- Speed was checked on a laptop in headless Chrome only. It lowers its own resolution if frames run slow (never below 60 percent).
- Observer view is one model at a time; changing model there cross-fades the sky.
- Screen reader support: the panel is real buttons, sliders and a combobox, labelled; the 3D view is not described beyond the readouts.
