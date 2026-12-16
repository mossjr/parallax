# Architecture: Parallax

Author: @vikram. Status: V1 draft for Arjun's review. Date: 2026-12-17.
Inputs: `BRIEF.md`, `DECISIONS.md`, `BOARD.md`, `design-inputs/` (liquid-glass spec, frontend standards).
The contracts this document describes are real, type-checked TypeScript on main: `src/contracts/core.ts`, `src/contracts/app.ts`, `src/demos/registry.ts`, `src/demos/_template/`.

Planning only. Nothing is built or deployed. Where I ran something, the result is stated.

## 0. What I checked

| Check | Result | Effect |
|---|---|---|
| **Maths script** (`verify_maths.py`, stdlib Python, kept in my scratch folder, not in the repo) | The globe⇄disc morph hits the sphere at t=0 and the disc at t=1 to 1e-12. The pole-to-rim arc length is exactly PI at every t. The analytic normal and north tangent match numerical derivatives to 1e-8. The east/north/up frames are right-handed on both models. **A star at (RA, Dec) placed at longitude = RA − GMST gives altitude and azimuth that agree with the textbook formulas to 1e-9 degrees** (500 random cases). | The conventions in section 4 are safe to implement as written, and the golden values in 4.6 are real outputs. |
| **Contracts type-check** | `tsc` (strict) passes on `src/contracts/**` and `src/demos/**` against three 0.187.0 types, in a scratch project. The demo template compiles against the contract. | Karan and Rohan can build to these files today. |
| **Open-Meteo geocoding** | `GET geocoding-api.open-meteo.com/v1/search?name=Hervey Bay` returns latitude, longitude, elevation, timezone, country, admin1 (id 6354957, -25.28762, 152.76936, Australia/Brisbane). **Terms: the free API is non-commercial only (no ads, no subscriptions), under 10,000 calls a day, and the data (GeoNames) is CC BY 4.0, so in-app credit is required.** | Credits entry is mandatory (task R-credits). A personal, ad-free site qualifies. Going commercial later needs their paid plan. |
| **Star catalogue licence** | The Yale Bright Star Catalogue 5th edition (Hoffleit & Warren 1991) is distributed through CDS/VizieR (V/50) and NASA. **I could not find an explicit "public domain" statement for it.** Third-party repos claim public domain; VizieR labels it "scientific use". | Karan builds from the primary source where reachable and credits it in-app regardless. **Update:** CDS V/50 was unreachable from the build machine, so Karan built from the Harvard TDC copy of the same 9,110-record BSC5 file (the build script says so). Credit line: "freely distributed". Flagged for Kabir (decision D5). |
| **Cloudflare Workers static assets** | `_headers` and `_redirects` are supported for static responses; `not_found_handling: "404-page"` serves `404.html`; with no Worker script, assets are served directly. Header rules apply only to static responses. | CSP and security headers go in `public/_headers`. The Access redirect is Rahul's (it happens before assets). |
| **Disk** | 9.8 GB free. A scratch install of three + TypeScript is 66 MB and lives outside the repo. | No large downloads. All assets in section 8 are small by design. |

**Not verified** (needs a browser, a GPU or an account): any rendering, the shader code below, float precision on a real GPU, iOS Safari audio unlock, the Cloudflare Access flow, and image licences (Karan verifies each file page).

## 1. System at a glance

```
 Browser (desktop first, tablet, simplified phone layout)
 ┌────────────────────────────────────────────────────────────────────────────────────────────────────┐
 │ src/app     main · router · Store<SharedState> · url-state · settings(localStorage) · adaptive quality │
 │ src/ui      title · menu · glass panel renderer (schema → DOM) · labels (DOM) · credits · toasts       │
 │ src/engine  ONE WebGLRenderer · Stage · EarthMorph mesh · CameraRig · Flight · ObserverPass · sky      │
 │             layers (starfield, dome, sun, trails) · picking · shared uniforms                         │
 │ src/audio   AudioManager (music bus, sfx bus, generated ambience, soundtrack manifest)                 │
 │ src/demos   registry.ts → star-trails/ · sunrise-sunset/ · _template/   (lazy chunk per demo)         │
 │ src/core    PURE TS: geo · astro · flat · stars · geocode · photos   (no three, no DOM)               │
 │ src/contracts   types only                                                                            │
 └───────────────┬───────────────────────────────────────────────────┬────────────────────────────────┘
                 │ same-origin static files                          │ only third-party call
                 ▼                                                   ▼
   Cloudflare Worker (static assets only, mossjr account)     geocoding-api.open-meteo.com (search text only)
   behind Access (2 emails). No backend, no cookies, no analytics.
```

Dependency rules (ESLint `no-restricted-imports`, CI-enforced): the folder names below are guidance (Rohan's branch uses `src/scene` and `src/geo`; that is fine), but the rules apply to whatever the folders are called. `core` imports nothing but `contracts`. `engine` may import `core` and `contracts`. `ui` may import `core`, `contracts`, `app` types. `demos` import only `contracts`, `three`, and the barrel `engine/public.ts` (shader chunks and helpers), never engine internals. `app` wires everything. `core` additionally cannot use `window`, `document`, `navigator`, `localStorage` (`no-restricted-globals`).

### 1.1 Stack

| Choice | Why | Rejected |
|---|---|---|
| Vite + TypeScript (strict) + three.js, pinned exact version | Decided by Arjun. Boring and well supported. | A game engine (needless weight). |
| **No UI framework.** Vanilla TS with a 40-line `el()` helper; the panel is rendered from a declarative schema (`PanelSection[]`) | The panel is small and schema-driven. The heavy part is WebGL. Saves about 40 KB gz and a dependency to review. If Rohan strongly prefers Preact (3 KB), it is allowed as long as no contract changes. | React (needless weight for this UI). |
| Vitest for `core` and for state/router logic; Playwright for smoke and screenshots (Siddharth) | Same tools as the other projects. | |
| Plain CSS with custom properties from Aditya's tokens; self-hosted WOFF2 fonts, at most 2 families, subset | Standards doc: 2 families max, 8pt grid, contrast. No Google Fonts request (privacy, CSP). | Tailwind (spec gives Tailwind classes only as a reference). |
| Inline SVG icon sprite from Aditya's set | One stroke weight and family (standards: icons). No emoji. | Icon fonts. |
| Cloudflare Worker with static assets, no Worker code | Decided. Nothing to run server-side. | Pages (not needed; no external DNS constraint here). |

### 1.2 Repo layout

```
src/contracts/   core.ts  app.ts                                  (Vikram; frozen unless I change it)
src/core/        geo.ts astro.ts flat.ts stars.ts geocode.ts photos.ts index.ts api.check.ts  + *.test.ts   (Karan)
src/engine/      stage.ts earth/{mesh.ts,shaders.ts} camera.ts flight.ts observer.ts sky/{stars.ts,dome.ts,sun.ts,trails.ts}
                 picking.ts labels.ts quality.ts public.ts                                                     (Rohan)
src/ui/          title.ts menu.ts panel/ icons.ts credits.ts styles/{tokens.css,glass.css,...}                 (Rohan, tokens by Aditya)
src/audio/       manager.ts sfx.ts ambience.ts soundtrack.ts                                                   (Rohan)
src/app/         main.ts router.ts store.ts url-state.ts settings.ts                                           (Rohan)
src/demos/       registry.ts  star-trails/  sunrise-sunset/  _template/
public/          data/stars.bin|json  photos/*.jpg + photos.json  earth/  audio/soundtrack.json  fonts/  _headers
                 404.html  privacy.html  terms.html  robots.txt  favicon.*  og.png
scripts/         build-stars.ts  build-earth.ts  check-credits.ts  check-bundle.ts
```

## 2. Shell, state and routing

### 2.1 One store

`Store<SharedState>` (contract in `app.ts`) is the single source of truth for the observation point, model, view, look direction, simulated clock, flat parameters, quality and reduced motion. A tiny implementation (about 40 lines): `get`, `set(patch)`, `subscribe`, listeners batched to one microtask. The **stage reacts to the store**; controls and demos write to it.

| Store change | Stage reaction |
|---|---|
| `place` | eased fly-to (5.4), in both models, along the same great-circle route |
| `model` | morph to 0 or 1 over 1.6 s (outside view), or a 0.6 s sky cross-fade (observer view) |
| `view` | dive in or pull out (5.5) |
| `look` | the observer camera eases toward it |
| `time` | uniforms updated each frame; `epochMs` advances by `dt * rate` while `playing` |
| `flat` | uniforms and the flat sun/dome rebuild; the "Model parameters" readouts update |
| `quality` | rebuild instanced buffers (star count, trail segments), set pixel ratio |

`morph` is **not** in the store: it is an animated value owned by the stage and exposed read-only (`stage.morph`, `FrameInfo.morph`).

### 2.2 Screens and routing

Three screens, one `Stage` instance reused throughout (one WebGL context, no re-upload of the Earth): `title` → `menu` → `demo(id)`. Routing is state, not URLs; the deep-link form is the query string below.

**Shareable URL state** (read on load, written with `history.replaceState`, debounced 300 ms). All values are validated and clamped; unknown keys ignored; `name` is displayed only through `textContent`, max 80 chars.

```
/?demo=star-trails&lat=-25.2876&lon=152.7694&name=Hervey%20Bay&model=flat&view=observer&az=180&alt=30&fov=70&t=2026-12-21T10:00:00Z&rate=1800&hero=disc
```

`demo` skips the title and menu, `hero=globe|disc` fixes the title hero (otherwise random, alternating on each return to the title), `t` pins the simulated clock. This is also the test hook for Siddharth (section 11) and how Kyle's success scenario ("fly to Hervey Bay, start a star trail, flip models") can be a link.

### 2.3 Shared panel sections (owned by the shell, not by demos)

Order, top to bottom (rail icons in the same order when collapsed): **Place** (search with debounced suggestions, current place, "Pick on the model" toggle, recentre button) → **Model** (Globe | Flat segmented) → **View** (Outside | Observer segmented; in observer view the look presets North/East/South/West/Up and a field-of-view slider) → **demo sections** (`DemoInstance.sections()`) → **What cameras record** (photo card with credit line) → **Model parameters** (collapsible; the `FlatParams`, each with its default shown and a reset) → **Sound** (music and SFX sliders). Settings from the title screen (quality, motion) reuse the same sound and quality controls in a dialog.

Rules the renderer enforces in dev builds: at most one `primary` button per panel; every control has a label and a keyboard path; readouts use `font-variant-numeric: tabular-nums` and update at most 10 times a second.

## 3. Demo-module contract and the core boundary

The full types are in `src/contracts/app.ts`. The shape:

```ts
export interface DemoModule   { meta: DemoMeta; create(ctx: DemoContext): DemoInstance }
export interface DemoInstance {
  sections(): PanelSection[];          // demo-specific panel sections
  enter(): Promise<void>;              // load data, build objects through ctx.scope, set demo defaults on the store
  update(f: FrameInfo): void;          // per frame, no allocation
  onShared?(next, prev): void;         // optional reaction to place/model/view/flat changes
  photoQuery?(): { facingAzDeg?: number };
  exit(): void;  dispose(): void;
}
export interface DemoEntry { meta: DemoMeta; load(): Promise<{ default: DemoModule }> }   // registry.ts, the only place demos are listed
```

**Register**: add `{ meta, load: () => import('./my-demo') }` to `src/demos/registry.ts`. `meta` (id, title, blurb, order, icon, photoDemo, status) is imported eagerly so the menu renders without loading any demo code; the module is a lazy chunk. A demo with `status: 'soon'` shows as a disabled card, so the later ideas in the brief can appear on the menu as teasers if Arjun wants them.

**Enter/exit** (the shell does this, in order): `load()` → `create(ctx)` → show a quiet loading state while `enter()` runs → build the panel from `[shared sections, instance.sections(), shared tail]` → frames. On leave: abort `ctx.signal` → `instance.exit()` → `instance.dispose()` → `scope.dispose()`.

**Leak-proofing**: everything a demo creates goes through `ctx.scope`. `scope.add(layer, object)` adds it to a stage layer and, on dispose, removes it and frees geometry, materials and textures by traversal. `scope.onDispose(fn)` covers listeners, timers and DOM nodes. The dev harness asserts that after enter → exit the renderer's `info.memory` returns to its baseline (Siddharth's check, task Q1).

**Shared controls come for free**: a demo does not implement search, model switch, view switch, photos or sound. It reads `ctx.state`, and reacts in `update` or `onShared`.

**Core boundary**: `src/core` implements `SkyCoreApi` (in `contracts/core.ts`) and nothing else is public. `src/core/api.check.ts` contains `import * as core from './index'; export const _check: SkyCoreApi = core;`, so a missing or mistyped function fails `tsc`. Rohan codes against `ctx.core` (the same object), and stubs it until Karan lands.

## 4. Geometry and sky: one set of conventions for both models

### 4.1 Units and axes

- **Scene unit = one Earth radius** R = 6371.0088 km. The globe has radius 1. The disc has radius PI (20,015 km); the south pole is the whole rim.
- **Axes (right-handed, three.js)**: +Y is north (the north pole, and the centre of the disc). Longitude 0 faces +Z; longitude 90°E faces +X. Longitude is east-positive.
- **Azimuth** is from north through east, 0 to 360. **Altitude** is above the horizon.
- Angles are degrees at every public boundary, radians only inside shaders and math internals. Time is UTC epoch milliseconds.

### 4.2 The two surfaces

For a place at latitude φ and longitude λ, with colatitude c = PI/2 − φ, and r̂(λ) = (sin λ, 0, cos λ):

| Model | Position | Notes |
|---|---|---|
| Globe | `(cos φ · r̂, sin φ)` = `(sin c · r̂, cos c)` | unit sphere |
| Flat disc | `(c · r̂, 0)` | **azimuthal equidistant from the north pole**: radial distance = arc length from the pole. Same λ gives the same direction from the axis in both models. |

The same equirectangular land texture is mapped by (λ, φ) to both. Antarctica is therefore the outer rim of the disc with no special casing.

### 4.3 The morph (GPU, meridian-length-preserving)

The earth mesh is a latitude/longitude grid whose only vertex attributes are `(c, λ)`. The vertex shader computes the position from the morph value `t` (0 globe, 1 disc). The sphere "unrolls" like an umbrella opening: each meridian keeps its length c (arc length from the pole) at every moment, with curvature `(1 − t)/R` falling to zero.

```
a    = (1 − t) · c                       // turning angle of the meridian at this point
ρ    = c · sinc(a)                       // radial distance from the Y axis        (sinc(a) = sin a / a, 1 when |a| < 1e-6)
yRel = c · (1 − cos a) / a               // drop below the pole point              ((1 − cos a)/a → a/2 when |a| < 1e-6)
pos  = ( ρ · r̂(λ),  (1 − t) − yRel )      // pole at height (1 − t); t = 0 gives the unit sphere centred on the origin
n    = ( sin a · r̂(λ),  cos a )          // outward normal, analytic (no derivatives in the shader)
N    = ( −cos a · r̂(λ),  sin a )         // local "north" (toward the pole) on the morphed surface
E    = ( cos λ, 0, −sin λ )              // local east, unchanged by the morph
```

Verified (section 0): t = 0 is exactly the sphere, t = 1 is exactly the disc, meridian arc length is PI pole-to-rim for every t, the normal and north tangent match numerical derivatives. `core.surfacePoint / surfaceNormal / surfaceFrame` implement the same formulas on the CPU (observer pin, picking, framing) and `morphBounds(t)` gives the bounding sphere for camera framing. The shader and the CPU functions must agree; Karan's golden vectors (4.6) are the reference for both, and Rohan adds a dev-only check that reads back three vertices.

Morph timing: 1.6 s, `easeInOutCubic`; the camera reframes using `morphBounds(t)` while it runs. **In observer view there is no Earth to see, so the model switch is a 0.6 s sky cross-fade instead.**

### 4.4 Observer frame (both models)

Right-handed: east × north = up. The same ENU basis feeds the observer camera and the HUD.

| | Globe | Flat |
|---|---|---|
| origin P | `(cos φ · r̂, sin φ)` | `(c · r̂, 0)` |
| up U | the sphere normal = P | `(0, 1, 0)` |
| east E | `(cos λ, 0, −sin λ)` | `(cos λ, 0, −sin λ)` |
| north N | `U × E` (toward the north pole along the surface) | `−r̂(λ)` (toward the centre of the disc) |

At the pole itself both formulas stay defined through λ (the observer's meridian), which is a convention, not a physical statement. A look direction `(az, alt)` in the frame is `E · cos(alt) sin(az) + U · sin(alt) + N · cos(alt) cos(az)`.

### 4.5 The sky in each model

**Principle (neutral and checkable):** a star with right ascension α and declination δ is directly overhead at one point on Earth: latitude δ, longitude `α − GMST`. Both models agree on that. They differ only on what the star *is*: the globe puts it at infinite distance in that direction; the flat model puts it at a finite height above that ground point. This is the mapping, with no further assumptions.

Precession is applied (J2000 catalogue positions to the date, a 3×3 matrix uniform in **scene axes**, applied to `d(α, δ) = (cos δ sin α, sin δ, cos δ cos α)`) so Polaris sits where it really is (0.62° from the pole in 2026, declination +89.377°; Air Almanac 2026).

| | Globe sky | Flat sky |
|---|---|---|
| Object | unit direction `d(α, δ) = (cos δ · r̂(α), sin δ)` | `b = (ρ · r̂(α), h(ρ))` with ρ = PI/2 − δ (scene units) |
| Height | infinite | `h(ρ)` = dome: `apex · √(1 − (ρ/PI)²)`; or plane: `apex`. Default dome, apex 5000 km. |
| Rendering | **camera-centred skybox** (direction only; no parallax, so no error from the observer standing 1 unit from the centre) | real world-space geometry, drawn with parallax |
| Rotation | whole sphere rotated about +Y by `−GMST` (`object.rotation.y = −uGmst`) | the same rotation about +Y through the disc centre, by `−GMST` |
| South celestial pole | a point, δ = −90° | **a ring at the rim** (ρ = PI). This is what the geometry gives. The UI labels it "δ = −90° (rim)", and does not hide it. |
| North celestial pole | a point | the centre of the dome, at the apex height |

The rotation sign is verified: `rotation.y = −GMST` maps longitude λ to λ − GMST, which is `α − GMST` for a star at base longitude α. Viewed from above the north pole the stars therefore turn clockwise, as they should.

**Sun.** The sun's ground point is `discPoint(subsolarPoint(t))` in the flat model and its direction is the sub-solar direction in the globe model, so both models use the same ephemeris. Flat sun position = ground point + `sunHeightKm` up. Day or night on the flat disc = whether a place is inside the lit circle of radius `lightRadiusKm` around the sun's ground point (soft 2% edge). Globe day or night = the sign of `dot(normal, sunDir)` with civil twilight smoothing.

**Flat-model parameters (all stated, all adjustable, all shown with their defaults):**

| Parameter | Default | Where it comes from |
|---|---|---|
| `sunHeightKm` | 5000 | Arjun's decision (commonly cited ~3000 mi) |
| `sunDiameterKm` | 52 | commonly cited ~32 mi; gives 0.596° overhead |
| `lightRadiusKm` | 14153 | **My calibration, flagged D3**: the radius at which the equator has a 12-hour day at the equinox (`√2 · PI/2 · R`). Without a stated value any choice would be arbitrary; this one makes the model agree with observation at one anchor point, which is the generous reading. |
| `starApexHeightKm` | 5000 | assumption (same as the sun); shown as such |
| `starSurface` | `'dome'` | the brief's "dome above the disc" |

### 4.6 Golden values (from the verification script; Karan's tests must reproduce these)

Hervey Bay (-25.2876, 152.7694):

| t | `surfacePoint` | normal |
|---|---|---|
| 0 | (0.413726, −0.427162, −0.803967) | (0.413726, −0.427162, −0.803967) |
| 0.5 | (0.773058, −0.429638, −1.502234) | (0.386529, 0.535181, −0.751117) |
| 1 | (0.920704, 0, −1.789146) | (0, 1, 0) |

Hervey Bay is 12,819 km from the disc centre. Disc radius 20,015 km, rim circumference 125,759 km. Radius about the origin of the whole surface at t = 0, 0.25, 0.5, 0.75, 1 is 1.000, 1.794, 2.500, 2.975, 3.142 (so `morphBounds(t).radius` must be at most those and must contain every point).

Flat model, apex 5000 km: where the rotation axis (the pivot of the trails) appears, and where the equinox sun appears (subsolar point at latitude 0, longitude 0; sun 5000 km up; globe pole altitude = latitude for comparison):

| Observer | Flat: axis pivot (alt, az, distance) | Globe: celestial pole altitude |
|---|---|---|
| Hervey Bay | 21.31°, 0°, 13,760 km | south pole 25.29° up, north pole below the horizon |
| Sydney (−33.87, 151.21) | 19.95°, 0°, 14,653 km | south pole 33.87° up |
| Equator (0, 0) | 26.55°, 0°, 11,187 km | both poles on the horizon (0°) |
| London (51.5, −0.12) | 49.43°, 0°, 6,582 km | north pole 51.50° up |

| Observer (equinox, sun under 0°N 0°E) | Flat sun: alt, az, distance, angular diameter, ground distance |
|---|---|
| directly under the sun | 90°, —, 5,000 km, 0.596°, 0 |
| London | 41.12°, 179.79°, 7,602 km, 0.392°, 5,727 km |
| Equator, 90°E | 19.46°, 315.00°, 15,010 km, 0.198°, 14,153 km |
| Hervey Bay | 12.70°, 348.09°, 22,752 km, 0.131°, 22,195 km |

With `lightRadiusKm` = 14153: the lit-circle edge is at 19.45° straight-line elevation (`atan(5000/14153)`); Equator 90°E sits exactly on the edge, matching the globe's sunrise at 90° from the sub-solar point.

These are outputs of the stated geometry. The app presents them next to the globe values and the photographs without comment on which is "right". **Copy is Arjun's and Kyle's to review** (D2), including any "observed" figure (each needs a cited source in Credits, for example the NASA Sun Fact Sheet for the sun's observed angular diameter).

### 4.7 Time and the ephemeris (Karan's, for reference)

GMST by the IAU 1982 polynomial; sun by a Meeus low-precision series (about 0.01°); sunrise/sunset at altitude −0.833° for the local solar day containing the instant, with polar day and night reported as states; precession by the IAU 1976 three-angle rotation. The sunrise test compares Hervey Bay to a **named, published table** (Geoscience Australia or timeanddate) to within ±2 minutes on at least four dates spread across the year.

## 5. Stage, camera and the three render paths

### 5.1 Stage and layers

One `WebGLRenderer` (antialias on `high`, off otherwise), one `Scene`, owned by `engine/stage.ts`. Layers are `Group`s: `earth` (the morph mesh plus graticule and coastline detail, stage-owned), `skyGlobe`, `skyFlat`, `overlay` (outside-view markers, rings, the sun's light cone). `SkyUniforms` (in `app.ts`) are shared by reference by every sky material and updated once a frame: `uGmst`, `uMorph`, `uSunDir`, `uSunPos`, `uFlat`, `uAlphaGlobe`, `uAlphaFlat`, `uTime`.

During a morph, sky layers cross-fade: globe sky alpha `1 − smoothstep(0, 0.4, t)`, flat sky alpha `smoothstep(0.6, 1, t)`. The Earth geometry carries the visual continuity; the sky objects only fade.

### 5.2 Camera modes

| Mode | Camera |
|---|---|
| `title` | autonomous orbit: yaw 2.2°/s, elevation 12° to 18° breathing, narrow lens (FOV 35°), the hero model (globe or disc) from a low, cinematic angle; the menu fades in after 2.5 s. Reduced motion: 10% speed. |
| `outside` | **orbit camera** `(target, distance, yaw, pitch)` with world +Y up, pitch clamped ±85°, damped (critically damped spring, ω ≈ 12). Left-drag orbits, wheel zooms (distance 1.15 to about 9), click picks (if pick mode). The target blends between the model centre (far) and the pin (near): `target = lerp(centre, P(pin, t), w)` with `w = 1 − smoothstep(0.8, 2.5, distance)`, so close zoom stays on the pin and far zoom frames the model. |
| `observer` | camera at the observer origin, looking `(az, alt)` with up = local up. Drag looks (degrees per pixel scale with FOV), wheel changes FOV (20° to 100°, default 70°). Eased by a critically damped spring toward `state.look`. |
| `transition` | a `Flight` (below). Input is ignored except Esc/back. |

`camera.near/far` are adaptive in `outside`: `near = clamp(0.05 · height above the surface, 1e-3, 0.1)`, `far = distance + 8`.

### 5.3 Pin and look cone

The observation point is a thin glowing pin attached to the surface; its position and frame come from `core.surfaceFrame(lat, lon, morph)` every frame, so it rides the surface through the morph. In outside view a small horizon disc and a faint wedge show the direction the observer faces. The pin is the only place the demos' compass appears in 3D; labels are DOM (5.7).

### 5.4 Fly-to (ease out, travel, ease in)

Triggered by any `place` change. A flight interpolates a camera state, never snaps. With `arc` the great-circle angle in radians (0 to PI):

```
T      = 1.1 + 1.5 · smoothstep(0, PI, arc)                  // 1.1 s to 2.6 s; reduced motion: 0.25 s cross-fade, no travel
route  = greatCircle(from, to, p(u))                         // the SAME route in both models; the camera target = surfacePoint(route, morph)
p(u)   = easeInOutCubic( clamp((u − 0.12) / 0.76) )          // hold, travel, settle
peak   = d0 + 2.4 · smoothstep(0.02, 1.2, arc)               // pull back further for long trips, not at all under ~1°
dist(u)= u < 0.45 ? mix(d0, peak, easeOutCubic(u/0.45))      // ease OUT
                  : mix(peak, d1, easeInOutCubic((u − 0.45)/0.55))   // ease IN
yaw, pitch: shortest-angle ease from the current pose to the arrival pose
```

**Arrival pose** (both models): camera at distance d1 = 0.55, tilted 38° from vertical, on the south side of the pin looking north: `dir = normalize(cos 38° · U − sin 38° · N)` converted to world yaw/pitch. On the disc that is "outside the pin, looking in toward the pole"; on the globe it keeps north at the top of the screen. If a new place is chosen mid-flight, the new flight starts from the current camera state (no snap). Fly-to emits `sfx('flyStart')` and `sfx('flyEnd')`.

### 5.5 Outside ⇄ observer (the dive)

Outside to observer is a flight along the pin's up axis: distance falls to 0.02 over 1.1 s while the pitch comes level to the horizon facing `state.look.az`. At distance ≤ 0.02 the stage switches to the observer render path and fades the local ground in over 150 ms. Observer to outside runs it in reverse. Reduced motion: 200 ms cross-fade.

### 5.6 Why observer view is its own render path (precision)

Standing on the Earth, the eye is about 1e-7 scene units above the surface. A single camera spanning 1e-7 to 10 units gets depth and vertex jitter in float32. The observer path avoids it entirely and is also cheaper:

1. **Observer space.** Compute, in JS doubles, a matrix `observerFromWorld` = basis(E, U, N)ᵀ · translate(−P) from `core.surfaceFrame(lat, lon, morph)`. Apply it as the **model matrix of the sky layers** (`skyFlat` objects live in world space; the matrix moves them into observer space). three.js composes model-view in doubles on the CPU, so only well-scaled numbers reach the GPU (world positions are at most about 3 units; the error is far below one pixel).
2. **Pass 1, sky** (camera at the origin, near 0.01, far 100): `skyGlobe` (a skybox, so it needs only the rotation part, with `uGmst`) and `skyFlat` (translated). Depth testing off for stars, sun and dome; `renderOrder` decides.
3. **Pass 2, local ground** (depth cleared, its own metre-scale camera, near 0.1, far 5000): a dark matte ground disc with a faint polar grid, horizon haze and cardinal ticks. It is the same for both models on purpose: the demos are about the sky, and the ground does not claim a model.
4. **Pass 3, HUD** is DOM (compass strip, alt/az readouts, labels).

In `outside` mode there is a single pass with the adaptive near/far above.

### 5.7 Labels, picking, input

- **Labels** are DOM nodes (crisp text), at most about 30, positioned each frame by projecting an anchor the demo supplies (`LabelSpec.anchor`). Labelled stars stay visible at any complexity (their markers ignore the magnitude cutoff).
- **Picking**: `stage.pick(ndcX, ndcY)` ray-casts analytically (no mesh raycast): sphere intersection at t = 0, plane intersection inside radius PI at t = 1, then `fromGlobePoint / fromDiscPoint`. **Disabled while the morph is between 0.001 and 0.999**; the pick toggle shows a disabled state then.
- **Input** is mouse first; every control and the camera have keyboard paths (arrows orbit or look, `+`/`-` zoom, Esc back). Touch maps drag/pinch to the same actions. Phones get the simplified layout: bottom sheet instead of the right panel, no "Model parameters".

### 5.8 Title screen

Same stage, `title` camera mode, hero model chosen at random (alternating on each return). Globe hero: slow rotation, atmosphere rim (fresnel in the surface shader), a sun-lit limb, the camera-centred starfield behind. Disc hero: low-angle orbit, the rim lit, the dome faintly visible with stars, the sun circling above. A restrained wordmark and the menu fade in; `audio.playScene('title')` starts on the first click (browsers need a gesture). The look is Aditya's (A1); the engine requirement is only that the hero shot costs less than the demo scenes.

## 6. The two demos

### 6.1 Star trails

**Technique: analytic arcs, not frame accumulation.** A star's trail over an exposure is an arc of a circle about the vertical axis. Frame-feedback accumulation breaks the moment the camera moves; analytic arcs are exact, resolution-independent, and free to restart.

- One instanced ribbon per star (screen-space width about 1.5 CSS px), `N` segments per trail (64 high, 32 balanced, 16 low). Vertex `k` of star `i` sits at the star's base position (4.5) rotated about +Y by `−(GMST0 + (k/(N−1)) · ΔG)`, with `ΔG = min(GMST(now) − GMST0, 2π)`. Past a full turn the window slides (the trail never exceeds 24 sidereal hours).
- **Both models use the same trail shader**; only the base position differs (unit direction for the globe, `(ρ r̂, h(ρ))` for the flat dome). The same instance attributes `(ra, dec, mag, bv)` feed both, and `uAlphaGlobe / uAlphaFlat` choose which is visible, so there is one buffer and no rebuild when the model switches.
- **Brightness** from magnitude (`10^(−0.4 (m − 1))`, clamped, with an exposure gain), additive blending, no depth write, colour from B−V (desaturated). Stars themselves are `gl_POINTS` with a soft round falloff, sized by magnitude, with a cap.
- **Complexity slider 0..1**: `magLimit = core.magnitudeLimitFor(c)` (about 2.0 at 0, 6.0 at 1). Because the catalogue is sorted brightest first, `n = core.countBrighterThan(cat, magLimit)` and the slider only sets `geometry.instanceCount = n`. No rebuilds. Tier names for the label (measured by Karan from the catalogue): Few (mag 2.9, 214 stars), Some (4.15, 620), Many (5.15, about 2,000), All (5,080); `core.COMPLEXITY_TIERS`.
- **Polaris and Sigma Octantis** are `named` stars from the catalogue, always drawn and labelled ("Polaris · North Star", "Sigma Octantis · South Star (faint)"), as are Acrux, Mimosa, Gacrux, Imai and the pointers Alpha and Beta Centauri (the Southern Cross and its pointer stars). The two celestial poles get `pole` labels. In the flat model the south pole label reads "δ = −90° (rim)" and sits on the rim ring.
- **Controls** (all in a `PanelSection`): Start / Stop exposure (the single primary button), Speed (sim minutes per second, 1 to 240, default 30, stored as `time.rateSecPerSec`), Complexity, Trail length readout ("exposure 3 h 12 min"), Reset. Look presets (North, East, South, West, Up) are shell-owned (View section).
- **Side-by-side prediction readouts** (the "clever" moment): for the current observer and exposure, a small table computed by `core` for both models at once: pole altitude (globe) vs axis pivot altitude and azimuth (flat), and which direction the trails turn when looking south. Always both columns, whichever model is on screen. The photo card shows "What cameras record" for this latitude and facing.

### 6.2 Sunrise and sunset

- **Scrubber**: date and time (`datetime` control, with the place's IANA time zone), play/pause day, rate 1 min/s to 1 h/s, "Today" and "Solstices and equinoxes" quick buttons.
- **Globe**: day/night terminator drawn in the surface shader (smooth, with a civil-twilight band), sun as a camera-centred disc in observer view. Readouts: azimuth, altitude, sunrise, sunset, day length.
- **Flat**: the sun object (a sprite with a minimum on-screen size in outside view, flagged "not to scale" in the label, plus the true-size value in the readouts), its circular path over the year, the **light cone** (translucent cone to the lit circle of radius `lightRadiusKm`), and the soft lit circle on the disc. Readouts: straight-line elevation, azimuth, distance, apparent diameter, "inside the lit circle".
- **Comparison table** (always both columns): Globe predicts / Flat predicts / What cameras record, for sun altitude at the lit-edge moment, apparent diameter at sunrise vs noon, and day length. The "What cameras record" column carries only values with a cited source; otherwise it shows the photo card instead.
- Flat-model note that is displayed in the Model parameters section and is part of neutrality, not a rebuttal: *"Straight-line geometry. Effects such as atmospheric refraction or perspective convergence are not modelled."* Copy to be reviewed by Arjun (D2).

## 7. Audio manager

Web Audio API graph (`src/audio/manager.ts`):

```
 musicTrack(s) ─┐                                       ┌─ master gain ─ DynamicsCompressor (limiter) ─ destination
 ambience (gen)─┼─ music bus gain ──────────────────────┤
 sfx synth ─────┴─ sfx bus gain ────────────────────────┘
```

- **Unlock**: the `AudioContext` is created on the first user gesture (the title screen's first click). State `locked → running`. `visibilitychange` suspends and resumes. All calls before unlock are silently queued or dropped (never throw).
- **Volume**: sliders are 0 to 1, mapped to gain by `v²` and applied with `setTargetAtTime(…, 0.03)` (no clicks). Persisted in `localStorage` (`parallax.settings.v1`: music, sfx, quality, motion override). This is functional storage, not a cookie and not tracking; flagged for Kabir (D6).
- **SFX are synthesised** (no files, no licences): `hover` (a 3 ms filtered tick), `tick`, `select`, `toggle`, `back`, `flyStart` (band-passed noise sweep up), `flyEnd` (soft low sine settle), `morph` (a slow low swell). All under 120 ms except the two flight sounds and the morph. Rate-limited to avoid machine-gunning on fast mouse movement.
- **Ambience**: a generated, very quiet pad (3 detuned sines, slow LFO on a low-pass, long reverb-free tail) plays whenever the manifest has no track for the scene. It is the "silence/placeholder ambience" Arjun asked for.
- **Soundtrack manifest** `public/audio/soundtrack.json` (`SoundtrackManifest` in `app.ts`): `{ version: 1, tracks: [{ id, title, artist, licence, file, scene: 'title'|'demo'|'any', loop, gainDb, fadeMs }] }`. An empty `tracks` array is valid. When Kyle adds music: drop the files into `public/audio/`, add entries, done. Tracks stream through an `HTMLAudioElement` + `MediaElementAudioSourceNode` (no big decode into memory), with a 1.5 s cross-fade between scenes and `gainDb` to level-match. Every track needs a `licence`, and Credits is generated from the manifest.
- **Reduced motion does not mute audio**; the volume sliders are the control. Default music volume 0.5, SFX 0.6.

## 8. Data, photos, credits, assets

| Asset | Source | Budget | Owner |
|---|---|---|---|
| Star catalogue | YBSC5 (Harvard TDC copy of the same BSC5 file; CDS V/50 was unreachable), magnitude ≤ 6.0 (5,080 stars) plus the named stars (even if fainter). Sorted brightest first. Built: 55 KB gzip. | ≤ 120 KB gzip, loaded when a demo that needs it is entered | Karan (`scripts/build-stars.ts`) |
| Earth surface | A stylised raster from **Natural Earth** (public domain) land polygons (1:50m or 1:110m), rendered at build time to an equirectangular 4096×2048 land/sea mask (R8 PNG) with a graticule; **or** NASA Blue Marble (public domain) at 2048×1024. Rohan picks whichever looks better on the disc, both credited. | ≤ 600 KB total, mipmapped on the GPU | Rohan (`scripts/build-earth.ts`) |
| Photos | Wikimedia Commons, NASA, ESO only. 4 to 8 star-trail photos (north-facing, south-facing, at least one equatorial if one exists) and sunset photos, plus sunrise if available. | ≤ 200 KB each, JPEG or WebP, lazy-loaded when the card shows them | Karan |
| Fonts | Aditya's choice, self-hosted WOFF2, subset | ≤ 80 KB total | Aditya / Rohan |

**Photo manifest** `public/photos/photos.json` is an array of `PhotoRecord` (in `contracts/core.ts`): `id, demo, kind, file, width, height, caption, place, lat, lon, facingAzDeg, author, licence, licenceUrl, sourceUrl, verifiedOn, modifications`. Rules: the licence text, author and URL are copied from the **file page** at the time, with the date; CC BY and CC BY-SA need author and licence in the credit line and a note of changes (we resize and crop); non-commercial and "no derivatives" licences are not allowed; anything with unclear rights is dropped. `scripts/check-credits.ts` (CI) fails if any file in `public/photos/` has no manifest entry or any entry misses a field. `core.selectPhotos` ranks by same hemisphere, then closest latitude, then facing.

**Credits** are generated, not hand-written: a `/credits` view (opened from the panel footer and the title screen) lists photos, the star catalogue, Natural Earth/NASA surface data, **Open-Meteo / GeoNames (CC BY 4.0), required**, the soundtrack manifest, fonts, and three.js (MIT).

## 9. Performance budget

Target: 60 fps on a 2020 integrated-GPU laptop (Apple M1 or Intel Iris Xe) at 1440×900, DPR capped. Measured by Siddharth (Q1) with the in-app frame-time overlay (`?perf=1`, dev and test builds only).

| Budget | Limit |
|---|---|
| Frame | 16.6 ms; JS per frame ≤ 3 ms; **no allocations in `update`/render loops** (reuse vectors); panel readouts ≤ 10 Hz |
| Draw calls | ≤ 40 per frame |
| Triangles | ≤ 700k (star trails at 5,080 stars × 63 segments × 2 triangles is 640k on `high`) |
| Textures | ≤ 32 MB of GPU memory |
| Download | initial JS ≤ 300 KB gzip (shell, three tree-shaken); each demo chunk ≤ 60 KB gzip; first interactive title ≤ 1.2 MB transferred |
| Renderer | `powerPreference: 'high-performance'`, no post-processing pass, no bloom (glow is in shaders and sprites), no shadow maps |

**Quality tiers** (`state.quality`, also chosen automatically):

| | high | balanced | low |
|---|---|---|---|
| Pixel ratio cap | 2 | 1.5 | 1 |
| MSAA | on | off | off |
| Earth mesh | 256×128 | 192×96 | 128×64 |
| Trail segments per star | 64 | 32 | 16 |
| Star cap | 5,080 (all) | 3,000 | 1,500 |

**Adaptive quality**: the p95 frame time over a rolling 3 s window above 20 ms drops one tier (never auto-raises, and never during a flight). **Render on demand**: when the camera, time and uniforms are unchanged (time paused, no input) the stage skips frames (`requestRender()` wakes it); the title screen always animates. The tab pausing (`document.hidden`) stops the loop.

**Reduced motion** (OS setting, overridable in Settings): title orbit at 10%; morph, fly-to and dive become 200 to 250 ms cross-fades; the trail demo starts paused and shows a static full-exposure arc on Start unless the user sets a speed; panel animations become 120 ms opacity fades. **Reduced transparency** or no `backdrop-filter`: the glass panel falls back to a 92% opaque surface (per the spec).

## 10. Security, privacy and hosting

- **Hosting**: a Cloudflare Worker with static assets, no Worker code, on the **mossjr** account (not PT's), named `parallax`, behind Cloudflare Access ([approved reviewer] and [approved reviewer]). Nothing public without Kyle's OK; the `*.workers.dev` route must also be behind Access (Rahul's R1). `assets.not_found_handling: "404-page"`.
- **Third-party requests**: only `geocoding-api.open-meteo.com`, and only the text the user types. Photos, data, fonts and audio are all same-origin. No analytics, no tag manager, no fonts CDN. The IP address is visible to Open-Meteo as with any request; the privacy page says so.
- **Storage**: no cookies. `localStorage` holds volume, quality and the motion override only.
- **Headers** (`public/_headers`, applies to static responses; Cloudflare adds its own):

```
/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob:; connect-src 'self' https://geocoding-api.open-meteo.com; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Cross-Origin-Opener-Policy: same-origin
  X-Robots-Tag: noindex, nofollow
```

  The app must run under this CSP with no inline script and no inline `style=` attributes in markup. Setting CSS custom properties and styles from JS (`el.style.setProperty`) is allowed by `style-src 'self'`. Shaders are strings compiled by WebGL (not `eval`). External credit links open with `rel="noopener noreferrer"`. Rohan must keep `three` the only runtime dependency; Kabir reviews the lockfile (S1).
- **Indexing**: `noindex` and `Disallow: /` until Kyle approves going public; the launch checklist's sitemap/robots/OG items are built but the switch to indexable is a one-line change at go-live (Arjun/Kyle). The cookie banner in the standards doc is not needed while no cookies are set; Arjun already decided to hold the analytics and legal-name items.
- **User input**: place names from the API and from `?name=` are inserted only with `textContent`. The panel's `custom` controls must not use `innerHTML`.

## 11. Testing hooks

- `src/core`: Vitest, golden vectors from 4.6, the textbook alt/az comparison (the verification script's logic ported), sunrise tables, precession (Polaris declination +89.377° in 2026, 0.62° from the pole, per the Air Almanac 2026 table), geocode debounce/cache/supersede with an injected `fetch`.
- Dev and test builds (not production) expose `window.__parallax = { getState, setState, advance(ms), freezeClock, renderOnce, pick(x, y), info }`, and honour the URL state in 2.2 plus `?hero=`, `?seed=`, `?perf=1`. Production builds do not include it (checked by `check-bundle.ts`).
- Deterministic screenshots: fixed `t`, fixed `hero`, frozen clock, reduced motion on. Siddharth's visual baselines at 375, 768 and 1440 widths use these.
- Memory check: enter and exit each demo ten times; `renderer.info.memory` geometries and textures return to the baseline.

## 12. Task breakdown

Dependencies: R1 and K1 start now; U1 builds against the contracts with a stubbed core, then swaps to Karan's core; A1 sends tokens early.

### Karan: K1, the sky core (`src/core`, pure, tested)

| ID | Task | Accept |
|---|---|---|
| K1a | `geo.ts` + `astro.ts`: everything under "geometry shared" and "time and sky" in `SkyCoreApi`, including `precessionMatrix` and `morphBounds` | Every golden value in 4.6 reproduces (tolerance 1e-6 for geometry). `starAltAz` equals the textbook formula to 1e-6° on 1,000 random inputs. Precessed Polaris declination in Dec 2026 is within 0.01° of a published value (cite it in the test). `sunEvents` for Hervey Bay matches a **named published table** within ±2 min on at least four dates across the year, and reports polar day and night correctly at 80°S and 80°N. |
| K1b | `flat.ts`: all flat functions, `DEFAULT_FLAT_PARAMS` | The flat tables in 4.6 reproduce to 0.01°. `flatSunView.inLight` is true when the ground distance is at most `lightRadiusKm`. With defaults the equator at equinox has a 12 h lit day (±1 min, tested). The unit test file states each formula in a comment. |
| K1c | `stars.ts` + `scripts/build-stars.ts`: catalogue from CDS VizieR V/50, magnitude ≤ 6.0 plus named stars, sorted brightest first; `magnitudeLimitFor`, `countBrighterThan` | `loadStars` resolves in under 50 ms on a laptop after fetch; file ≤ 120 KB gzip; Polaris, Sigma Octantis, Acrux, Mimosa, Gacrux, Imai, Alpha and Beta Centauri are in `named` with correct roles; `countBrighterThan` is monotonic; counts at the four tiers are reported in the PR. The build script's source and licence statement go in `docs/DATA.md`. |
| K1d | `geocode.ts`: `createPlaceSearch` | With an injected `fetch`: 250 ms debounce, newer call supersedes older (older rejects `AbortError`), LRU cache of 50, under 2 characters gives `[]`, a network error rejects with a short message that includes no URL. One live smoke test (Hervey Bay returns lat -25.29, lon 152.77) in `scripts/`, not in CI. Credit string for Open-Meteo/GeoNames exported for the Credits view. |
| K1e | Photos: 4 to 8 star-trail photos (north-facing, south-facing, an equatorial one if one exists) and sunset photos, `public/photos/` + `photos.json`, `selectPhotos`, `scripts/check-credits.ts` | Every record's author, licence, licence URL and source URL verified **on the file page** with the date; files ≤ 200 KB with a `modifications` note; no NC/ND; the licence list is posted for Kabir. `selectPhotos` returns a southern-hemisphere trail photo first for a southern observer (test). |
| K1f | `api.check.ts` and `index.ts` | `tsc` passes with `const _check: SkyCoreApi = core`; ESLint core restrictions pass. |

### Rohan: U1, the app (`src/app`, `src/engine`, `src/ui`, `src/audio`, `src/demos`)

| ID | Task | Accept |
|---|---|---|
| U1a | Scaffold: Vite, strict TS, ESLint dependency rules (section 1), Vitest, `Store`, router, URL state, settings, quality, `_headers`, build-size check | `npm run build` produces the budget in section 9; the CSP in section 10 produces no violations on the title screen; a wrong import direction fails lint. |
| U1b | Engine: Stage, EarthMorph (shader per 4.3), CameraRig, Flight, picking, labels, shared uniforms, quality tiers, render on demand, title camera | Morph visually correct at t = 0, 0.5, 1 against the golden vertex values (dev read-back check); fly-to Sydney → Hervey Bay → Santiago has ease-out, travel and ease-in with no snap on mid-flight retarget; 60 fps on the reference laptop on `high`. |
| U1c | Observer path (5.6) and the star-trails demo (6.1) | Observer at Hervey Bay facing south shows trails circling the south celestial pole at 25.3° altitude in the globe model, and switching to Flat cross-fades to trails pivoting at about 21.3° altitude to the north. Equator observer shows both poles on the horizon in the globe model. Complexity slider changes the star count with no hitch (no rebuild). |
| U1d | Sunrise/sunset demo (6.2) | Terminator follows the sub-solar point across a day; flat light cone and lit circle appear; the comparison table fills both columns for any place and time; values match K1 for the golden cases. |
| U1e | Panel renderer (schema → DOM) to Aditya's tokens; shared sections; photo card with credit line; Credits view; title and menu screens; audio manager and manifest | Every control keyboard-reachable with a 2 px solid focus ring; contrast AA (checked); reduced motion and reduced transparency behave per section 9; a manifest with one track plays and crossfades, an empty manifest plays the generated ambience; credits list every photo, Open-Meteo/GeoNames and three.js. |
| U1f | Test hooks (section 11) and the demo template check | `window.__parallax` present in test builds and absent in production; enter and exit each demo ten times returns the GPU resource counts to baseline. |

### Aditya: A1, visual direction (design branch)

| ID | Task | Accept |
|---|---|---|
| A1 | Tokens first (colour roles, type scale, spacing on an 8pt grid, radii, shadow, motion durations and curves, glass materials from the spec mirrored to the right), then HTML mock-ups: title screen, demo menu, right-hand glass panel (collapsed rail and expanded), observer HUD (compass, alt/az readouts), photo card, and the model-comparison table | Tokens delivered to Rohan before mock-ups. Palette avoids neon cyan, purple gradients, orb/blob backgrounds and Orbitron-style type (standards 1). Body text AA contrast over the glass **with a scrim over a bright globe limb and over a bright photo**. Not more than one primary button per view. Panel specified at 1440, 768 (narrower rail) and 375 (bottom sheet). A short note on how the neutral labelling ("Globe model predicts", "Flat model predicts", "What cameras record") is styled so neither model looks like the "default" or the "other". Honest sign-off that Hallmark, Astryx, 21st.dev, Hairline and Unslop are not connected and that their written rules were followed. |

### Rahul: R1 (and one addition)

| ID | Task | Accept |
|---|---|---|
| R1 | As briefed: repo `mossjr/parallax` private (check 404 before every push, gitleaks, push only via `git@github-mossjr:mossjr/parallax.git`), CI (typecheck, lint with dependency rules, test, build, gitleaks on full history), Worker `parallax` with static assets on the mossjr account, Access for the two emails, deploy on main after the UI merges | Anonymous requests to `/`, the `*.workers.dev` URL and any asset path 302 to Access. `public/_headers` is served (checked with `curl -I` on an allowed session or in `wrangler dev`). Nothing public. |
| R1+ | CI additions: `check-credits.ts`, `check-bundle.ts` (budgets in section 9, and `__parallax` absent in production), a guard that no file over 500 KB is committed outside `public/earth` and `public/photos` | CI fails on each violation (shown with a test PR). |

### Siddharth (Q1) and Kabir (S1)

Q1 covers: both models, both demos, deep links, golden values against the UI readouts, 375/768/1440, reduced motion and transparency, frame time on the reference laptop with `?perf=1`, the enter/exit memory check, keyboard-only use, and Kyle's success scenario end to end by mouse. S1 covers: the CSP in section 10 against the built output, the only third-party call, no `innerHTML` on external strings (including `?name=`), photo and data licences against the manifest, dependency list and lockfile, `localStorage` contents, the production bundle without test hooks, and Access in front of every route.

## 13. Decisions for Arjun (he decides and logs; Kyle reviews later)

- **D1. No UI framework** (vanilla TS with a schema-driven panel). My recommendation, with Preact as an allowed alternative for Rohan.
- **D2. Neutral copy is yours.** The numbers in 4.6 and the comparison tables show the straight-line geometry of each model next to the globe values and the photos. They are factual outputs, but the wording ("Globe model predicts", "Flat model predicts", "What cameras record", the note about effects not modelled) needs your review, and any "observed" number needs a cited source.
- **D3. Flat light radius default 14,153 km** (my calibration so the model gives a 12-hour equatorial day at the equinox). The alternatives are less defensible; it is adjustable and shown. Star apex height 5,000 km (same as the sun) is likewise an assumption that is shown, not hidden.
- **D4. Open-Meteo free API is non-commercial** and needs CC BY credit. Fine for a private or personal ad-free site. If Kyle ever adds ads or subscriptions, the geocoder needs a paid plan or a swap (Nominatim and GeoNames are alternatives with their own terms).
- **D5. Star catalogue wording.** "Public domain" is not a verified statement for the Yale Bright Star Catalogue. We built from the Harvard TDC copy of the BSC5 file (CDS was unreachable) and credit Hoffleit & Warren (1991). Please log it as "freely distributed, credited" instead. Kabir's checklist (S1) still says "public domain" and should be reworded.
- **D6. `localStorage`** for volume, quality and motion only (no cookies). Kabir to confirm it needs no consent notice in this form.
- **D7. Title hero**: random, alternating on each return to the title (my default), fixed by `?hero=`.
- **D8. `?name=` in deep links** is untrusted text and is only ever displayed through `textContent`.
- **D9. Earth surface look** (stylised Natural Earth raster vs NASA Blue Marble) is Rohan's call after trying both on the disc; either is public domain and credited.
- **D10. Observer-view ground is the same neutral local ground for both models** (the demos are about the sky). If Kyle wants each model's own horizon (the globe's dip, the flat model's far horizon), that is a later enhancement.
- **D11. Fonts and the 2-family limit** are Aditya's; subset WOFF2 only, self-hosted.

## 14. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Shader and CPU morph formulas drift | The pin floats off the surface | One formula set, golden vectors, a dev read-back check |
| 60 fps on integrated GPUs with 5,080 trailed stars | Janky star-trails demo | Instancing with `instanceCount`, quality tiers, adaptive drop, render on demand; the budget is measured, not assumed |
| Observer-view precision | Jitter or depth glitches | Separate observer path with doubles on the CPU (5.6) |
| iOS Safari audio unlock and backgrounding | No sound on first tap | Context created inside the first gesture; calls before it are queued or dropped, never throw |
| Photo licence mistakes | Takedown or legal exposure | Verify on the file page, store the date, CI check, Kabir review, drop anything unclear |
| Neutrality | Copy or visuals read as taking a side | One geometry engine for both models, both columns always shown, stated parameters, Arjun's copy review |
| Open-Meteo availability or terms change | Place search stops | Cache; the preset list of ~20 places (Hervey Bay, Sydney, Santiago, London, …) works offline; swap the provider behind `createPlaceSearch` |
| Disk space (9.8 GB free) | Builds fail | No large assets; build outputs are small; `node_modules` only in worktrees that need it |

## 15. Later (not v1, noted so the module system does not block them)

The brief's later list fits the contracts without change: Polaris altitude vs latitude, midnight sun and polar night, flights drawn on both maps (an `overlay` layer plus `greatCircle`), horizon drop (needs a local scene at the observer, the third render pass can host it), moon phases (adds `moonEquatorial` to core), time zones and day/night now (reuses the terminator), lunar eclipse. Each is a folder in `src/demos/` and one registry line.
