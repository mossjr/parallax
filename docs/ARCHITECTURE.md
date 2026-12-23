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
/?demo=star-trails&lat=-25.2876&lon=152.7694&name=Hervey%20Bay&model=flat&view=observer&az=180&alt=30&fov=40&t=2026-12-21T10:00:00Z&rate=1800&hero=disc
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
| `sunHeightKm` | 4828.032 | FES wiki "Distance to the Sun", straight-line model: 3,000 miles (was 5000, rounded; D33) |
| `sunDiameterKm` | 51.499 | FES wiki Sun page: 32 miles (was 52, rounded; D33). Gives about 0.611° overhead |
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
| `observer` | camera at the observer origin, looking `(az, alt)` with up = local up. Drag looks (degrees per pixel = horizontal FOV / canvas width, so the sky follows the cursor at the centre), wheel changes the lens (10° to 180° horizontal, default 39.6°, see 5.9). Eased by a critically damped spring toward `state.look`. |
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

### 5.9 The lens: one field-of-view control for every demo (round 2, item 14)

Design note (Vikram, 2026-12-17). Contracts on main, additive, `tsc` and 224 tests green: `LensApi` and `LensMark` in `core.ts`; slider `marks`, `marksEvenly`, `snapWithin` in `app.ts`; the meaning of `SharedState.look.fovDeg` is documented there.

**What changes in meaning.** `look.fovDeg` is now the **horizontal** FOV of the lens (the slider's unit). The code today treats it as the vertical angle (`cam.fov = look.fov`, camera.ts and stage.ts), so every place that sets `camera.fov` converts with `vFovFromHFov(h, aspect) = 2·atan(tan(h/2)/aspect)`. Anything saved or linked with the old meaning (`fov=` in the URL, the 75° and 70° defaults in shell.ts and camera.ts) is reset to the new default rather than reinterpreted.

**Range, marks, default.** Range 10° to 180°. Marks (full-frame, `h = 2·atan(36 / 2f)`; I recomputed each): telephoto 200 mm = 10.3°, portrait 85 mm = 23.9°, **50 mm = 39.6° (default)**, phone ~26 mm = 69.4°, wide 14 mm = 104.25°, fisheye = 180°. The marks are equally spaced on the track with the value piecewise-linear between them (`marksEvenly`), because spacing by degrees would crowd the first three into the left fifth. Snap is magnetic within 1.5° (Alt bypasses it); arrow keys step 1°, PageUp and PageDown jump between marks. The wheel in Observer view multiplies the FOV (`exp(delta × 0.0012)`, as now) over the new range and writes the same state, so the slider follows. It is stored in settings as `lensFovDeg` (additive to `parallax.settings.v1`; a missing or out-of-range value means the default), shared by all demos, and `fov=` in the URL overrides it for that visit.

**Readout.** Computed live from `focalMmFromHFov`: for example "40° horizontal · like a 50 mm lens". Above 104.25° it reads "Fisheye projection". One check on the brief's example: 62° is about 30 mm, not 28 mm (28 mm is 65.5°), so do not hard-code the sentence. The info note (full human vision about 200° incl. peripheral, cannot be shown flat) is a `note` control under the slider; Karan cites the eye figures. One wording flag for Arjun (D17).

**Projection (this is the part that matters).** One function pair, in `core`, is the single source of truth:

```
r      = distance from the screen centre / half the width     (1 at the left and right edges)
rectilinear:  tan θ = r · tan(h/2)          (what a normal camera does; three.js perspective)
equidistant:  θ = r · (h/2)                 (the fisheye the brief asks for)
θ(r) = (1 − w) · atan(r · tan(h/2)) + w · r · (h/2),   w = smoothstep(104.25°, 130°, h)
```

Both reach θ = h/2 at r = 1, so "62° horizontal" is true at every w. **Why a blend and not a switch at 110°:** at a hard switch the centre of the picture jumps 49% (at 110° the centre is 8.8 px per degree rectilinear and 13.1 px per degree equidistant, 1440 px wide); the blend moves the centre smoothly. It still bumps about 20% somewhere in 104° to 130° (the centre scale is not monotonic there, a property of equidistant with a fixed edge angle), which I judge acceptable over a pop. The 14 mm mark stays purely rectilinear, so that label is honest. "Fisheye projection" appears as soon as w > 0.

**Rendering.**
- **Up to 104.25° (w = 0): one pass, a normal `PerspectiveCamera`.** No extra cost at all. This covers 5 of the 6 marks.
- **Above it: render the same passes into a cube render target and resample it.** Per frame: for each cube face that the screen actually needs, render the current path (observer: sky pass then ground pass) with a 90°, aspect 1 camera whose axes are the look camera's own, into the face; then one full-screen quad does the pixel → angle → direction → cube sample. The faces needed are found once per FOV or size change by sampling a 161×161 grid of screen points. **I computed this for 1440×900: 3 faces (front, left, right) at 104° to 120°, 5 faces (adding up and down) at 130° and above (not sampled in between); the back face is never needed.** Do not use a vertex-shader fisheye: the dome and ground are large triangles and would bend wrongly.
- **Cube face size** 1024 (high), 768 (balanced), 512 (low), **no depth buffer** (the sky pass already draws with depth test off and `renderOrder`; the ground pass is ordered after it). Memory: about 25, 14 and 6 MB (RGBA8, 6 faces); on high that sits close to the 32 MB texture budget, so Rohan measures it and drops to 768 if the satellite map is loaded. No MSAA on the cube; stars are soft points, so the cost is a slightly softer horizon edge. Cap the device pixel ratio at 1 for the fisheye output (the picture is resampled anyway). Verify the cube handedness with the compass test below before trusting any look: three's `CubeCamera` and a `samplerCube` follow a flipped convention.
- **Cost estimate (not measured; Siddharth measures):** fill is 3 to 5 faces at up to 1024² (3 to 5 Mpx, against 1.3 Mpx for a normal frame) of cheap sky shaders, plus one full-screen quad. The heavy item is star trails: the instanced ribbons are drawn once per face, so at 5 faces on `high` (640k triangles each) that is 3.2M triangles, far over the 700k budget. **Rule: while the fisheye path is active, trails use the `low` tier (16 segments, about 152k triangles per face, so about 0.46M with 3 faces and 0.76M with 5) and the star cap of the current tier.** The existing adaptive resolution (`autoPerf`) and quality drop still apply on top. Budget gate: the fisheye path must hold 60 fps on the reference laptop at 3 faces and at least 45 fps at 5 faces on `balanced`; if not, cube size goes down a step first.
- **Outside view: perspective only.** The Outside view applies the same horizontal FOV up to 104.25° (re-framing with `frameBounds` and `farDistance(morph, fov)` so the model stays in frame; the distance already takes a fov argument). Above that the Outside view stays at 104.25° and the slider note says "Fisheye is shown in Observer view". Reason: Outside has a sideways view offset for the panel, a morphing Earth shader, adaptive near and far, and click picking, and a fisheye there needs all four to learn the new mapping for no gain; the brief asks for Observer first. If Kyle wants it later it is the same wrapper plus an inverse mapping for picking (`radiusFromAngle` exists for this).

**Everything that turns an angle into a pixel must use the one mapping.** Today `labels.ts` and `hud.ts` call `Vector3.project(camera)`, which is rectilinear only. Replace both with a `Projection` object owned by the stage (`project(dirInCameraSpace, out)` and `unproject`) that is a thin wrapper over `LensApi.radiusFromAngle` in fisheye and over the camera matrix otherwise. Specifically:
- **Altitude ruler:** already placed by projecting each altitude's direction (hud.ts line 143), so it is angle-true in perspective; it only needs the new `Projection`.
- **Compass tape:** `translateX(-az × PX_PER_DEG)` uses a constant scale, so it is correct only if that constant equals the lens's centre scale. Use `centrePxPerDeg(h, width)` instead of the constant (for 1440 px: 143.6 px/deg at 10°, 34.9 at 39.6°, 18.2 at 69.4°, 9.8 at 104.25°, 8.0 at 180°). The tape is exact at the centre of the picture, which is what a heading needle is.
- **Look-drag sensitivity** is `fov / 900` now (a vertical-angle assumption); make it `h / width` so the sky follows the cursor at the centre in every projection.
- **Labels** (kind star, pole, sun, moon, place) project through the same object and hide when θ > 90° or outside the viewport.
- **Sun and Moon sizes are angles, not pixels.** In the Observer view the Sun and the Moon are drawn at their true angular diameter (core values; 0.53° and about 0.52°) and shrink as the lens widens: about 76 px at 10°, 18.5 px at 39.6°, 9.6 px at 69.4°, 5.2 px at 104.25° and 4.2 px at 180° across a 1440 px canvas (centre scale times 0.53°; computed, not measured). The readouts come from core and never read the lens, so they cannot change with it. The "not to scale" minimum size and the optional magnify toggle (round 2) are the only pixel-based sizes, stay labelled, and must not be on by default in Observer view. In the flat model the Sun is world geometry and gets its size from the projection for free. The globe model's camera-centred disc must be a true angular size: build it as a camera-facing disc of radius `tan(α)` at unit distance, which a rectilinear lens stretches at the edges exactly as a real lens would; the fisheye samples it from cube faces.
- **The Moon demo's inset is not affected**: it is a fixed camera with its own field of view (6.3.8). Its main view, `frameBounds` and the look-lock use the global lens.

**Defaults.** Observer default becomes 39.6°. Vertical extent at 16:10 is then only 25.6°, so the demos' default look altitude must be chosen so the features in 6.1 and 6.2 are in frame: facing the south celestial pole from Hervey Bay (pole at 25.3°) needs a look altitude of about 20°, and at the equator about 8°. The shell's current default look is `alt: 28, fov: 75` (shell.ts); change both together.

**Tests (Siddharth), measured on screenshots with `?t=`, `?fov=`, frozen clock, reduced motion.**
1. **Angles from pixels.** For two catalogue stars with known separation (`core.separationDeg`; for example Acrux and Gacrux, and Alpha and Beta Centauri) near the centre, convert each pixel to a ray with `angleFromRadius` and compare the angle between rays to the catalogue value. Within 0.3° at 10°, 39.6°, 69.4°, 104.25°, 140° and 180°.
2. **Sun and Moon.** The Sun and Moon readout text is identical across 10°, 39.6°, 104.25° and 180°, and the drawn disc diameter at the centre matches `0.53° × centrePxPerDeg` within 1 px.
3. **Ruler and tape.** Altitude ruler ticks sit on the projected positions of their directions (within 2 px at the centre line); tape scale equals `centrePxPerDeg`.
4. **Compass handedness in fisheye.** At 180° facing north, a star known to be east of the centre appears on the right, and one above the horizon appears above it; same as at 39.6°.
5. **Continuity.** Dragging the slider from 100° to 135° produces no frame-to-frame jump larger than the centre-scale change (the blend), and the mark labels are true (the readout at the 14 mm mark says "like a 14 mm lens").
6. **Perf.** The budget gate above, with `?perf=1`, on the reference laptop.

### 5.10 Look lock-on (round 3, item 1)

Built by Vikram, 2026-12-17: `src/app/lookLock.ts` (pure, 10 unit tests in `tests/look-lock.test.ts`), the `LockTarget` type and `DemoInstance.lockTarget?(f)` in `app.ts`, the chip in the HUD look bar, the per-frame hook in the shell, and the Sun's `lockTarget` in `sunrise-sunset`.

- **Contract.** A demo with a body to follow returns its direction for the current observer, time and model every frame: `{ label, azDeg, altDeg, ghostGround? }` (altitude may be negative). The shell owns the rest. Demos never write the look themselves for this.
- **Behaviour (Arjun's brief).** A chip with the body's name sits beside N, E, S, W and Up in the Observer view's look bar. It starts unlocked. Clicking it locks: the look is written to the body's direction every frame, so it stays on the Sun while time is scrubbed or playing. **Releasing:** the lock compares the store's look with what it wrote last frame, and releases if either axis differs by more than 0.3° (a drag, a look preset, anything else that moves the view), so the chip shows unlocked and the viewer's view is left alone. Clicking the chip locks again. The wheel (lens) does not release it.
- **Below the horizon** it keeps tracking (the look altitude is clamped to the camera's −10° to 90°) and the chip reads "below horizon". With `ghostGround: true` the shell ghosts the ground so the body can be seen through it: `setEarthOpacity(1 − 0.78 × g)` with `g = smoothstep` over +0.5° down to −1.5°, the same recipe and eased by the stage as the Moon's, and restored to solid when the Sun rises or the lock is released.
- **Both models.** The Sun demo supplies the globe's `sunAltAz` or, past half morph, the flat model's `flatSunView` (the local straight line to the Sun at its stated height), the same numbers as its readouts.
- **Only in Observer view.** Outside, nothing is written or released; returning to Observer view re-locks if it was on.
- **Reuse by the Moon.** The Moon demo today has its own toggle ("Keep the view on the Moon", `lockLook`) and writes the look itself, with its own release logic and ghosting. To reuse the shared lock, Rohan replaces that code with a `lockTarget` returning the Moon's `view.azDeg/altDeg` (label "Moon", `ghostGround: false` because it already ghosts through `earthOcclusion`) and keeps the panel toggle as a second way to call `lock()`; this is a cleanup, not a requirement.
- **Not run in a browser by me.** Verified: `tsc` and 709 tests (10 new). Siddharth: in the Sunrise demo (Observer view) click Sun, scrub the clock through sunset (the view follows, the chip says "below horizon", the ground fades, the Sun is seen), drag (the chip unlocks), click Sun again (it re-locks); repeat in the flat model; check the chip is absent in Star trails and present in Moon only if Rohan adopts it.

## 6. The demos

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

### 6.3 The Moon's face (Demo 3)

Design note (Vikram, 2026-12-17). Module: `src/demos/moon-face/`, one `registry.ts` line, `photoDemo: 'moon-face'`. The contracts are on main and `tsc` plus the 165 existing tests still pass: in `core.ts` `MoonView`, `MoonParams`, `MoonFaceRule`, `MoonCoreApi` and optional `FlatParams` Moon fields; in `app.ts` `InsetSpec`, `PlaceControl`, `placeMotion`, `overlayRoot`, the `'moon'` label kind, and optional `setEarthOpacity`, `addInset`, `frameBounds` on the stage. All of it is additive, so nothing on main broke. Each optional hook becomes required when Rohan's U3 lands.

**What I ran.** Stdlib Python against **JPL Horizons** (DE441, queried live today; the script is not in the repo):
- 54 topocentric rows (London, Sydney, Quito, Hervey Bay, Reykjavik, Santiago; 24 to 26 Dec 2026, 6-hourly). With Horizons' apparent RA/Dec as input, my frame maths gives altitude within 0.002° and azimuth within 0.008° of Horizons. This checks the frame, not Karan's Moon series.
- The pole model in 6.3.2 gives a position angle within 0.022° of Horizons' `NP.ang`, and a pole direction within 0.031° of Horizons' pole RA/Dec. A wrong sign on the tilt would be about 3° out, so the sign is right.
- The vector form of the roll and the textbook form `q − P` agree exactly on all 54 rows.
- The London to Sydney drift and the flat-model numbers in 6.3.4 come from the same script, with Horizons' geocentric RA/Dec for 2026-12-24 18:00 UT.
- **Not verified:** shaders, texture orientation, the inset's look, Karan's own Moon series, photo licences.

#### 6.3.1 What the demo shows

One quantity, **the tilt of the Moon's face** (`rollDeg`: the clockwise angle of lunar north from "your up" in the image, 0 = north up, 180 = upside down), computed from each model's own geometry, shown for both models side by side next to real photographs. The drift ("Keep your eye on the Moon") moves the observer along a path at a frozen instant and the tilt changes continuously.

#### 6.3.2 Globe model

Everything is dot products in one frame, so there is no sign juggling. Use scene axes for the engine and equatorial of date for the tests; the vectors are the same either way.

- `m` = unit vector from the observer to the Moon. `U` = the observer's zenith. `U' = normalise(U − (U·m) m)`. `R = m × U'`. This is the sight frame: x = R (right), y = U' (up), z = −m (toward the observer). Check: facing north, `N × Up = East`, so east is on the right.
- `n` = unit vector of lunar north. **`rollDeg = atan2(n·R, n·U')`.**
- **Lunar north (Cassini state):** in ecliptic coordinates `n = (−sin I sin Ω, sin I cos Ω, cos I)`, with `I = 1.5424°` and `Ω` the mean longitude of the Moon's ascending node, `125.0445479° − 1934.1362891° T + 0.0020754° T²` (T in Julian centuries from J2000). Rotate to the equator about x by the obliquity of date, `23.4392911° − 0.0130042° T`. The tilt of 1.54° is toward ecliptic longitude `Ω + 90°`. Accuracy against Horizons is 0.03° (see above), far better than the ±2° Arjun allowed.
- **Equivalent closed form, for the test:** `rollDeg = q − P`, where `q` is the parallactic angle (`tan q = sin H / (tan φ cos δ − sin δ cos H)`) and `P` is the position angle of the lunar axis east of north (Horizons' `NP.ang`, Meeus ch. 53). Code the vector form as the reference and assert the closed form agrees to 0.01°.
- **Face centre = the sub-observer point.** Libration (the Moon's rocking, up to about 7°) is ignored and stated as such. So `face = (0, 0, 1)` and `faceOffsetDeg = 0`.
- **Sun for the phase:** unit vector from the Moon to the sun, in the sight frame. Illuminated fraction `(1 + cos i) / 2`, where `i` is the angle between that vector and `+z`.
- **Altitude** is topocentric (geocentric altitude minus horizontal parallax times `cos alt`, parallax about 0.95° at the horizon); the roll uses the geocentric direction (error under 1°). Azimuth is from north through east, as everywhere else.
- **Singularity.** When the Moon is exactly at the zenith (or nadir) `U'` is undefined. It is a real property of the sky, not a bug: the image spins fast as the Moon passes near the zenith, but continuously. Guard `|U·m| > 0.999999` by keeping the previous frame's `U'`.

Plain-language sanity, all reproduced in the Horizons rows below: from the northern hemisphere with the Moon near the meridian, north is up (about 0°); from the southern hemisphere with the Moon in the northern sky, about 180°; near the equator with the Moon rising, about −90°, and setting, about +90°. The "upside down in the south" reading holds when the Moon is north of the observer's zenith. South of about 29°S the Moon always transits north of the zenith; nearer the tropics it can transit south of the zenith, where north is up again.

#### 6.3.3 Flat model

- **Position.** The ground point under the Moon is `discPoint(dec, ra − GMST)` (the same rule as the stars, §4.5, so no new assumption). The Moon is at that point plus `moonHeightKm` straight up. Defaults mirror the sun's stated numbers: **height 5,000 km, diameter 52 km**, both adjustable.
- **Observer.** `O = discPoint(observer)`, frame from §4.4 (up = +Y, north = toward the disc centre). `m = unit(M − O)`; altitude `asin(m_y)`; azimuth from north through east; distance `|M − O|`; angular diameter `2 atan((D/2) / distance)`.
- **Body axes.** The geometry alone does not say which way the Moon's face points or which way is "up" on the face, so these are stated assumptions (`moonFace`), shown in Model parameters:

| Rule | Face axis | Lunar north | Notes |
|---|---|---|---|
| **`'down'` (default, Arjun's)** | straight down, −Y | horizontal, toward the disc centre (as north is on the map) | The "toward the centre" half is my addition, because a down-facing face has no "up" until one is stated. |
| `'inward'` | horizontal, toward the disc centre (as if locked to its circuit, like the real Moon around the Earth) | +Y (vertical) | A single orientation by construction. |

- Then exactly the same sight-frame code as the globe: `north`, `face` expressed in (R, U', −m); `rollDeg = atan2(north.x, north.y)`; `faceOffsetDeg = acos(face.z)`. **One function, two models, no special cases.**
- **Phase** is lit by the flat model's own sun at its stated height and size: `sun = unit(flatSunPosition − Moon)` in the sight frame. Nothing is added for the Moon; the geometry that is already stated decides the lit side.
- **Not modelled and said so:** libration, atmospheric refraction, and any rule for when the Moon drops out of view (the model as stated gives none; see D13).

#### 6.3.4 Numbers the tests must reproduce

Horizons topocentric rows (alt and az are Horizons'; P is `NP.ang`; roll is from the vector form with the Cassini pole):

| Observer | UT | Alt | Az | P | Roll |
|---|---|---|---|---|---|
| London | 2026-12-24 00:00 | 65.4° | 182.1° | 359.6° | **+1.8°** (north up) |
| Reykjavik | 2026-12-24 00:00 | 50.2° | 149.9° | 359.7° | −13.9° |
| Sydney | 2026-12-24 12:00 | 19.7° | 34.0° | 3.1° | −151.6° |
| Santiago | 2026-12-24 06:00 | 26.6° | 343.6° | 1.2° | **+163.3°** (nearly upside down) |
| Quito | 2026-12-24 00:00 | 10.1° | 62.0° | 0.1° | **−95.6°** (rising, on its side) |
| Quito | 2026-12-25 12:00 | 9.0° | 294.0° | 8.5° | **+85.7°** (setting, on its side) |

Karan's test tolerances (his Moon series is independent of mine): altitude and azimuth 0.15°, P 0.2°, roll 0.5° (skip cases above 80° altitude, where roll is ill-conditioned), distance 0.5%.

**The drift, London to Sydney, at 2026-12-24 18:00 UT.** Horizons geocentric apparent RA 104.227493°, Dec +26.023691°, distance 356,802 km, GMST 3.27621°, so the point under the Moon is 26.0237°N, 100.9513°E. The globe-model Moon is above the horizon along the whole path (minimum 13.4°); this is a rare alignment (21 of 721 hours in the next 30 days reach 5° at every point, see D16).

| u | Place on the path | Globe: alt, az, roll | Flat `down`: alt, az, roll, face offset | Flat `inward`: roll, face offset |
|---|---|---|---|---|
| 0 | London | 13.6°, 65.2°, **−43.4°** | 29.1°, 51.0°, **−47.4°**, 60.9° | 0.0°, 39.4° |
| 0.25 | 53.5°N 64.8°E | 51.7°, 121.3°, −39.0° | 47.9°, 111.8°, −40.1°, 42.1° | 0.0°, 55.4° |
| 0.5 | 28.7°N 104.8°E | 85.7°, 233.1°, +46.9° | 83.7°, 239.7°, +56.0°, 6.3° | 0.0°, 86.5° |
| 0.75 | 2.8°S 127.3°E | 51.5°, 320.1°, +130.1° | 44.7°, 321.3°, +108.1°, 45.3° | 0.0°, 107.5° |
| 1 | Sydney | 13.4°, 314.7°, **+134.5°** | 25.0°, 329.3°, **+93.9°**, 65.0° | 0.0°, 98.2° |

Globe values are geocentric (no parallax), from Horizons' RA/Dec; with parallax the altitudes drop by up to about 0.9°. The total change in roll from London to Sydney is **+177.9° (globe)**, **+141.3° (flat `down`)** and **0° (flat `inward`)**. The largest roll step is 1.41° per 1/1440 of the path on the globe (at u ≈ 0.5, where the Moon passes 4° from the zenith) and 1.37° on the flat model. With a 30 s drift and the eased profile (peak speed 3 times the mean) that is at most about 3.4° per frame at 60 fps. The "roughly 180° apart" reading is true for London and Sydney at this instant (178°). It is not a universal constant: it depends on where the Moon is.

Flat-model golden rows at the same instant (these use the explicit-ground-point function `flatMoonViewFor`, so Karan's Moon series does not matter; tolerance 0.01° for alt, az, roll, 0.05° for face offset, 0.1% for distance):

**Updated 2026-12-17 (D33).** The flat defaults are now the Flat Earth Wiki's own figures, 32 miles across (51.499 km) and 3,000 miles up (4,828.032 km), for the Sun and the Moon, so these rows were recomputed from Karan's code (`flatMoonView` at the defaults). The earlier 52 km / 5,000 km values are superseded, and the drift table below uses them for its flat columns (about 1° different); Karan's tests are the reference for those.

| Observer | Alt | Az | Distance | Ang. diameter | Roll `down` | Offset `down` | Offset `inward` |
|---|---|---|---|---|---|---|---|
| London | 28.27° | 51.03° | 10,195 km | 0.289° | −48.18° | 61.73° | 38.88° |
| Reykjavik | 28.20° | 41.56° | 10,217 km | 0.289° | −30.49° | 61.80° | 31.89° |
| Sydney | 24.23° | 329.34° | 11,762 km | 0.251° | +93.75° | 65.77° | 98.27° |
| Hervey Bay | 25.50° | 326.41° | 11,213 km | 0.263° | +91.95° | 64.50° | 94.07° |
| Quito | 15.73° | 0.24° | 17,808 km | 0.166° | −1.26° | 74.27° | 15.73° |
| Santiago | 13.07° | 2.86° | 21,344 km | 0.138° | −23.14° | 76.93° | 14.17° |

`inward` roll is 0.00° for every observer (north is vertical, which is every observer's up). What the stated geometry gives, plainly: with `down`, the roll varies with where the observer stands (London −47°, Sydney +94°, a 141° spread); with `inward`, the roll is the same for everyone, but at Sydney and Hervey Bay the face axis points 94° to 98° from the line of sight, which means the face is turned away from them. The inset shows both effects directly (face seen near the limb, or not at all). The altitude is above 13° in every row because the Moon is above the disc plane. The demo shows these numbers and does not comment on them. The wording stays "Globe model predicts / Flat model predicts / What cameras record".

#### 6.3.5 Drift

- **Path:** `core.greatCircle(a, b, u)` samples, in both models: the same lat/lon path, drawn on the surface with `surfacePoint(lat, lon, morph)` (so on the disc it is the azimuthal-equidistant image of the great circle, a curve; the same fraction `u` is used in both). The path line is 200 points, updated into a reused `Float32Array` when the morph changes.
- **Time is frozen** while drifting: `time.playing = false` is set on enter, so the only thing that changes is where the observer stands. The shared date-time control still works and the Moon updates when it is moved.
- **Motion:** `p = easeInOutCubic(τ)`, `τ = elapsed / T`, default `T = 30 s` (slider 10 to 90 s). A scrubber (0 to 1) shows and sets `p`; the primary button toggles start, pause and resume; at the end the observer stays at B and the button offers "Replay". `sfx('flyStart')` and `sfx('flyEnd')` fire at the ends.
- **Writing the observer:** each frame the demo writes `state.place` with `placeMotion = 'follow'` (so the stage does not run the eased fly-to every frame) and the name "On the way". It restores `'fly'` on pause, end and exit. The shell's Place section is disabled while a drift runs.
- **Reduced motion:** nothing autoplays; the user presses the button or uses the scrubber. Camera reframing becomes a cross-fade. The roll itself is never smoothed: it is the physical value.

#### 6.3.6 Camera

- **Outside view (the main view of this demo).** The globe Moon is drawn at a **display distance** of 5 Earth radii along `moonSceneDirection` (a real Moon at 60 radii would not fit in frame; the label says "not to scale"). The flat Moon is at its real stated position. In both, the drawn Moon is a sphere of radius `clamp(0.035 × camera distance, 0.12, 0.6)` so it is always visible, with the same texture and the body orientation from 6.3.3 (globe: near side toward the Earth's centre, pole = `moonScenePole` made perpendicular to that axis).
- **Framing:** `stage.frameBounds(center, radius)` with the union of `morphBounds(t)` and the drawn Moon's bounding sphere. It runs on enter, on a change of cities, and when the model changes (once, eased; during a morph the stage follows `morphBounds` as it already does). It does not run per frame, so the user can orbit freely. This is "the camera stays locked on the Moon" for the outside view: the Moon is always in frame.
- **Sightline:** a thin line from the pin to the Moon's drawn position. On the globe the display Moon is nearer than the real one, so the line is illustrative; the exact directions are in the readouts and the inset. The pin also carries a short "your up" arrow along the local up vector (`surfaceFrame.up`), which is what visibly swings as the observer travels.
- **Observer view (shared View switch).** A toggle "Keep the view on the Moon" (default on) writes `state.look` to the Moon's `(az, alt)` every frame, with the observer camera's own easing. With the Moon below the horizon the local ground is faded as well (below).

#### 6.3.7 Occlusion fade (the Moon is never hidden)

Each frame the demo computes `occ = max(core.earthOcclusion(cameraPos, moonDrawn, morph), occSight)`, where `occSight` is the sightline test: on the globe `smoothstep(0.5°, −1.5°, alt)` (the Moon is below the horizon, so the line runs through the Earth), on the flat model 0 (the Moon is above the plane), blended by `morph`. Then `stage.setEarthOpacity(1 − 0.78 × occ)`: the Earth ghosts to 22% (the stage eases it, about 0.3 s, so a Moon crossing the limb does not flicker). In observer view the same value fades the local ground. The sightline turns dashed while `occ > 0.5` ("seen through the Earth"). The Moon sphere itself keeps normal depth testing; the ghosted Earth is what lets it show. The Earth surface material must stop writing depth when it is below full opacity.

#### 6.3.8 The inset ("what the observer sees")

- A second scene drawn into a rectangle of the same canvas by `stage.addInset` (scissor viewport, one extra render). **No second WebGL context.** Size 220 CSS px square (168 on narrow screens), docked bottom-left of the stage in `ctx.overlayRoot`, **not** inside the glass panel.
- **The inset camera is fixed** at `(0, 0, d)` looking down −z with up +y, because the sight frame already has y = zenith. Only the Moon moves: it is a textured sphere (64×32), radius 1, oriented by the basis `(X = Y × Z, Y = north orthogonalised against face, Z = face)` taken from `MoonView.north` and `.face`. For the globe that is exactly a roll about the view axis by `rollDeg`; for the flat model the same code also shows the face turned away. `d` is chosen so the Moon fills 78% of the height (the true angular size is about 0.5°, so it is enlarged; the frame says "Enlarged. Your view of the Moon, not to scale").
- **Lighting:** one directional light along `MoonView.sun` plus a 6% ambient (earthshine). The phase comes out right for the globe and as stated for the flat model (6.3.3).
- **DOM in the frame** (built with `textContent`): an **"Your up" arrow** at the top; a **horizon band** at the bottom labelled with the Moon's altitude ("13.6° above the horizon", or "Below the horizon: seen through the Earth"); a small **"N" tick on the Moon's limb** at the lunar-north direction (its screen position is `(north.x, north.y)` normalised, which is also the dev read-back check for `rollDeg`); and, when `faceOffsetDeg > 5°`, "Face turned 61° away". The roll is also a number in the panel.
- Updates only when the view changed (`InsetHandle.invalidate()`), so render-on-demand still works.
- **Texture orientation test (Rohan, before anything else):** with roll 0 and the face toward the viewer, **Mare Crisium is a small round mare at the upper right and Tycho (with its rays) is near the bottom centre-left**, as in the naked-eye northern view. London in 6.3.4 (roll +1.8°) must look like that, and Santiago (roll +163°) must have Tycho near the top. The NASA map is centred on 0° longitude (SVS page); whether three's sphere UVs run east or west is exactly what this test settles.

#### 6.3.9 Panel, parameters, photos

1. **Keep your eye on the Moon** (demo section): Place A and Place B (`PlaceControl`, with presets London → Sydney, New York → Buenos Aires, Reykjavik → Cape Town; Aditya may change the set), **one primary button** (Keep your eye on the Moon / Pause / Resume / Replay), the drift scrubber, the duration slider, "Keep the view on the Moon", and a secondary "Find a good time" (6.3.10). A readout shows the Moon time (the simulated instant, in UTC and the observer's zone).
2. **What each model predicts** (always both columns, whichever model is on screen): tilt of the Moon's face (clockwise from your up); height of the Moon above the horizon; apparent size (with "observed about 0.52°" as an `observed`-toned readout, source cited by Karan, as for the sun); and "face turned away by" for the flat model.
3. **Model parameters (this demo only; no sun or star parameters here, per round 2):** flat Moon height, flat Moon diameter, and the face rule as a segmented control ("Faces down", "Faces the centre"), each with its default and a reset. Globe values are readouts: distance and diameter from the ephemeris. Notes: "Libration (the Moon's rocking, up to about 7°) is not modelled." and the straight-line-geometry note from 6.2.
4. **What cameras record:** the shell's photo card with `photoDemo: 'moon-face'`. `selectPhotos` ranks by hemisphere (and shows an equatorial photo near the equator). When a photo has `takenAtUtc` and `lat`/`lon`, the card also shows "At the time and place of this photo: Globe model predicts N°, Flat model predicts M°, photo shows about K° (our estimate from the image, ±10°)". Both predictions come from the same functions; an estimate we are not sure of is omitted rather than guessed.
5. The shared Labels toggle governs the Moon label (kind `'moon'`) and the A and B city labels.

#### 6.3.10 Assets, budget, security

- **Moon texture:** NASA SVS "CGI Moon Kit" (SVS 4720), `lroc_color_poles_1k.jpg` (1024×512, about 136 KB per the page; the 2025 map `lroc_color_2k.jpg` is 2048×1024, about 447 KB, but its source data covers only 70°N to 70°S). Start with the 1k poles map (the lunar north pole is visible when the roll is large). If it looks soft at 2× pixel ratio, Karan converts `lroc_color_poles_2k.tif` to JPEG under 500 KB (not tested). Lives in `public/moon/` (the R1 guard already allows 500 KB there). Credit "NASA's Scientific Visualization Studio" (the page asks for it); Karan verifies the licence statement on the page and records the date. Loaded when the demo is entered and disposed with the scope, so it costs no GPU memory elsewhere (about 2.8 MB at 1k, about 11 MB at 2k, inside the 32 MB budget).
- **Photos:** 2 to 4 Moon photos from Commons, NASA or ESO, taken from the northern and southern hemispheres (at least one of each; a near-equatorial one if it exists), same rules as 8 (verified on the file page, no NC or ND, EXIF stripped, 200 KB each). `kind` is `moon-north`, `moon-south` or `moon-equator`. Record `takenAtUtc` and `lat`/`lon` when the file page states them.
- **Perf:** +2 draw calls for the Moon (main scene) and +3 for the inset (sphere, two lines); one extra scissor render, only when something changed. Total stays under the 40 draw-call budget. The Earth ghost makes one transparent pass.
- **Third-party calls:** none new. Horizons was used at design time only and is never called by the app. Place search is the same Open-Meteo call as everywhere.
- **Security:** the inset DOM and all labels use `textContent`. City names from search are untrusted text as before. No new CSP entries.

#### 6.3.11 Round 3 tuning (Kyle): true scale on the globe, a true-scale flat Moon, an inset that follows the geometry

Design note (Vikram, 2026-12-17). Everything below is in the demo module (`src/demos/moon-face`) and needs no new contract. I checked the numbers by running Karan's `moonView` and `flatMoonView` at the golden instant (2026-12-24 18:00 UT): they reproduce my earlier Horizons-checked table (London flat roll −47.41° and face offset 60.89°, Sydney +93.86° and 65.01°, flat angular sizes 0.290°, 0.252°, 0.167°, 0.264° for London, Sydney, Quito, Hervey Bay).

**A. Globe: "Show true scale"**

- Real numbers (Karan cites NASA's Moon fact sheet): radius 1,737.4 km = 0.2727 Earth radii, diameter 3,474.8 km. Distance **varies** between about 356,400 and 406,700 km; the mean is 384,400 km. At the golden instant `moonEquatorial` gives 356,808 km = 56.0 Earth radii = 28.0 Earth diameters. **The readout uses the instantaneous distance from core** ("True scale · Moon 356,808 km away, about 28 Earth diameters · average 384,400 km"), because 384,400 km would be wrong for most days and the brief's "about 30 diameters" is only the average (D29).
- **Sequence (7.0 s):** ease out 2.6 s (`easeInOutCubic`), hold 2.0 s with the readout, ease back 2.4 s. The camera keeps its yaw, pitch and target as the user left them; only the animation parameter `e` (0 to 1) changes **distance** and **Moon placement**, so the return is exact by construction.
  - Moon placement: along `moonSceneDirection(frozenEpoch)`; distance and drawn radius both interpolate in log space from the pulled-in values frozen at the start (3.5 Earth radii, and the current `clamp(0.035 × camera distance, 0.12, 0.6)` value) to the true values (56 to 60 Earth radii, 0.2727).
  - Camera distance: log-interpolated from the start distance to `D_fit = (R_enclose) / sin(fov / 2)`, where the enclosing sphere of the Earth and the Moon has centre at the midpoint and radius `(d + r_moon + 1) / 2` (about 29 to 31 Earth radii, giving a camera distance of about 85 to 90 with the outside camera's 40° vertical FOV). During the move the camera also orbits the Earth–Moon line to side-on and the target slides to the midpoint, then both return.
  - **Far plane** must reach at least 2 × `D_fit` while it runs (stage far is adaptive; check it).
  - Everything about the pose is stored as a snapshot before the animation and **written back verbatim at the last frame**, with the override flag cleared, so the final state is exactly the previous state and not a numerical neighbour (Siddharth's check).
  - The clock is frozen at the start epoch for the 7 s (the drift is paused too); the Moon's direction does not change during it.
- **What the viewer sees (computed, 1440 × 900, 40° vertical FOV, camera about 90 Earth radii away, side-on):** Earth about 27 px across, Moon about 7 px. That is the point. Help the eye without faking the scale: a thin dashed line from the Earth's centre to the Moon with a tick every Earth diameter (28 to 30 ticks), a 14 px ring locator around the Moon labelled "Moon, 3,475 km across, to scale", and the readout card. The locator is a marker; the sphere under it is drawn true.
- **Input and exits.** While it runs, only a click or Esc is accepted, and it **cuts to the return phase** (ease back from the current `e` over 0.5 s at most), never a jump. The "Show true scale" button becomes "Cancel" meanwhile. The drift's Play button is disabled and the Earth ghost fade keeps working (the occlusion test already takes the camera position).
- **Reduced motion:** no camera travel. Fade the canvas to its background over 0.25 s, swap to the true-scale pose (the same `e = 1` state, written directly), fade in, hold 2 s with the readout, fade out, restore the snapshot, fade in. Total about 3 s.
- Labels: the default view keeps "Not to scale" on the Moon; during the hold it reads "True scale".

**B. Flat model: the Moon at its stated size**

- **Defaults stay 52 km diameter at 5,000 km height** (`DEFAULT_MOON_PARAMS`), the same numbers as the flat Sun. Sources for "commonly cited" (D30): Wikipedia, "Modern flat Earth beliefs": the Flat Earth Society's model gives the Sun and Moon each 32 miles (51 km) across, and Rowbotham put them 3,000 miles (4,800 km) up; Samuel Shenton's cosmology (Wikipedia) put the Moon at 2,550 miles (4,100 km). Our 52 km and 5,000 km are those figures rounded, and the sliders already cover the whole range (height 1,000 to 12,000 km, diameter 10 to 600 km), so 51 km, 4,800 km or 4,100 km are one drag away. These are a model's own stated inputs, not our claims.
- **Drawn true to scale by default.** The flat Moon sphere has radius `moonDiameterKm / 2 / 6371.0088` scene units (0.0041 at 52 km); the `clamp(0.035 × camera distance, 0.12, 0.6)` enlargement applies to the **globe's** pulled-in Moon only. At that size the sphere is about 1 px, so, as for the Sun:
  - a screen-space **locator ring** of constant 14 px around it, labelled "Moon: 52 km across, drawn to scale" (the ring is the marker, not the Moon);
  - a thin vertical **height line** from the point on the disc under the Moon up to it (0.78 Earth radii at 5,000 km, easily seen) labelled "5,000 km up";
  - the existing Moon diameter and height sliders in Model parameters (the readouts above them update), plus a **"Magnify Moon" slider, 1 to 100, default ×1** (same wording pattern as the Sun's: "×1, true size" or "×N, enlarged, not to scale"). Magnify changes the drawn outside sphere only: never the inset, the angular sizes, the readouts or the maths.
- Neutral by construction: the stated geometry gives a flat-model apparent size of about 0.17° to 0.30° for those observers (0.596° only directly beneath the Moon), against about 0.56° for the globe model at that instant and an observed 0.49° to 0.56° through the month (about 0.52° on average; Karan cites). Show both numbers and the observed range, and say nothing else (the existing `observed`-toned readout).

**C. The inset follows from the geometry**

What is already right: for the flat model `core.flatMoonView(place, t, params)` returns its own sight-frame vectors (`north`, `face`, `sun`) and angular size, from the Moon's actual position over the disc, so the face turned away (60.9° from London with "faces down") and the roll come from the stated geometry, and the demo already feeds the inset `fView` when the flat model is on. Keep that. What is wrong now (`inset.ts`): the camera is a 30° perspective at 5.2 sphere radii, so it shows only a cap of about 79° half-angle, whereas a real observer sees 89.85° (Moon 0.5° wide), and it ignores the Moon's size, so the "zoom" is a constant. Fix:

1. **Inset camera = a telescope on the Moon.** Keep the sight-frame scene (sphere radius 1 at the origin, oriented by `bodyBasis(view.north, view.face)`), but put the camera at `(0, 0, D)` with `D = 1 / tan(θ / 2)` and vertical FOV `fov = θ / FILL`, where θ = `view.angularDiameterDeg` and FILL = 0.72 (what the frame has today). Near `D − 2`, far `D + 2`. Call `updateProjectionMatrix()` when θ changes, then `handle.invalidate()`. This is a real narrow perspective: the sphere shows its true cap (89.85° for the Moon), foreshortening near the limb is right, the face-turned-away view is right, and the Moon fills the frame whatever the model, distance or slider values. Clamp θ to 0.005° to 20°. Numbers: globe 0.560° gives FOV 0.78° and D 205; flat London 0.290° gives FOV 0.40° and D 395; Quito flat 0.167° gives FOV 0.23° and D 686.
2. **Readouts in the frame** (built with `textContent`): "Angular size 0.29° · observed about 0.52°" (flat) or "0.56° · observed about 0.52°" (globe), with "observed" from the `observed`-toned source line; and "Zoom ×100", defined as **40° ÷ inset FOV**, the 40° being the default lens (39.6°) so it reads against the observer view. The frame's caption becomes "Your view of the Moon, zoomed ×100". The existing "Enlarged. Your view of the Moon, not to scale" is retired: it is now true to the model, only zoomed.
3. **Phase, light and rotation unchanged:** lit from `view.sun`; the N tick and roll use `view.north` as now (dev read-back against `rollDeg` still applies).
4. **Sliders drive both views:** `state.flat` changes already recompute `fView` every frame; the Magnify slider must not (item B).
5. Precision: `D` is about 10³ at the slider's smallest Moon (10 km) and about 10⁴ even for 1 km, which float32 handles for one sphere with a ±2 near/far window; the clamp keeps it there.

**D. The "Show true scale" button on the flat model.** The default is already true scale, so the button is not needed there. Hide it when the flat model is showing and show "Show the whole disc" instead (optional, Rohan's call): it eases the outside camera back to frame the disc with the Moon at its height, using the same snapshot-and-restore rule as A.

**Tests (Siddharth).** (1) After the true-scale animation, and after a cut short at 30%, the camera position, target and quaternion and the Moon's drawn position and radius equal the snapshot exactly (to 1e-9); (2) with the flat model, default Moon diameter 52 km and height 5,000 km, drawn radius is 0.00408 scene units; (3) the inset's angular size readout equals `view.angularDiameterDeg` to 1% and the inset camera FOV equals θ / 0.72 to 0.1%; (4) moving the diameter slider from 52 to 104 km doubles the flat angular size in the readout (to 1%) and the inset's zoom factor halves, and the outside sphere radius doubles; (5) Magnify ×10 changes the outside sphere only: the readouts and the inset do not move; (6) with reduced motion there is no camera movement and the pose is restored; (7) the globe readout at the hold says the distance from core, not 384,400 km.

#### 6.3.12 Round 4: "Show true scale" built, and "Lock the Moon's face to a place" (Vikram, 2026-12-17, branch `moon-2`)

**A. "Show true scale" (globe model), built to 6.3.11 A with these differences.**
- **Where:** a secondary button "Show true scale" (becomes "Cancel" while it runs) in a new panel section "Scale and face". Hidden on the flat model (D31: the flat Moon is already at true size).
- **Clock:** `src/demos/moon-face/truescale.ts` (pure, tested): out 2.6 s, hold 2.0 s, back 2.4 s = 7.0 s; one parameter e, 0 to 1, eased (cubic). A click anywhere on the picture or Esc cuts to the return in at most 0.5 s from the current e; the last step sets e to exactly 0. Esc is consumed (it would otherwise also leave the demo). While it runs a transparent shield over the picture takes the click and swallows drag and wheel; the panel stays usable and the Play button is disabled. A change of model or view ends it at once.
- **Camera: no orbit to side-on** (changed from 6.3.11). The viewer's own yaw, pitch and roll are kept, and the Earth ghost fade already shows a Moon that is end-on behind the Earth. What moves is the target and the distance: new optional `StageApi.setOutsideOverride({ target, distance, blend })` (additive; `CameraController.override`). `blend` = e: the camera is its own natural pose at 0 and the fitted pose at 1, with the distance blended in log space. **The camera's own distance state is never written, so the return is exact by construction.** The fit (`trueScaleCamera`): enclosing sphere of Earth and Moon, radius (d + r + 1) / 2, centred (d + r − 1) / 2 along the Moon's direction; camera distance = radius / sin(fov / 2) × 1.15, with fov the smaller of the vertical and horizontal fields. For d = 56 to 60 Earth radii that is about 100 to 105 Earth radii (the 15% margin keeps the Moon's label clear of the panel). Far plane widened by 80 × blend.
- **The Moon:** distance and drawn radius interpolate in log space from the pulled-in values frozen at the start (3.5 Earth radii; radius `clamp(0.035 × camera distance, 0.12, 0.6)`) to the real ones from Karan's `moonTrueScale` (the distance at that instant, radius 1,737.4 / 6,371.0088 = 0.2727). Readout card, centred at the bottom, from e = 0.9: "True scale · Moon 382,189 km away, about 30 Earth diameters · average 384,400 km" (instantaneous distance, D29, in the units the viewer chose). While e is above 0.97 the Moon's label says "True scale · 3,475 km across, 382,189 km away"; a dotted ruler (one dot per Earth diameter) joins the Earth to the Moon, and the 14 px ring marks it. At 1440 × 900 and the 25° field the Earth is about 24 px across and the Moon about 6 px (read off a screenshot, approximate): that is the point.
- **Reduced motion:** no travel. The picture fades to the page background (0.25 s), swaps to e = 1 under the cover, fades in (0.25 s), holds 2.0 s, and returns the same way: 3.25 s. Cancel shortens each fade to 0.15 s.
- **Ran** (Chromium, software WebGL, 1440 × 900): the camera's position and quaternion before and after a full run, after a click cancel at 1.5 s (back in 0.5 s), after an Esc in the hold (0.5 s), and after the reduced-motion run are identical to nine decimals; the shield covers the picture and not the panel; a wheel and a click during the run leave the pose alone; the sequence reads e = 0 to 1 over 2.6 s, 1.0 for 2.0 s, 0 over 2.4 s. **Unverified:** a real GPU; touch; the readout card's position on a phone.

**B. "Lock the Moon's face to a place" (flat model only; a what-if).**
- **What the flat sources say (Karan to confirm against the live page).** The Flat Earth Society wiki, "Electromagnetic Acceleration", section "Nearside Always Seen" (revision 19281, read 2026-12-17): "A consequence of this paradigm of upwardly bending light is that the observer will always see the nearside (underside) of the celestial bodies … so that at any viewpoint, we see the face of the moon that is facing straight down." That is a claim about light, not about the Moon turning: it needs the bending-light model, and gives no size, orbit or rule for the Moon to face one place. **So the brief's sentence "some flat-model descriptions say the Moon's face is turned toward observers" would misstate the source**, and the panel says instead: "The Flat Earth Society wiki says observers everywhere see the face of the Moon that points straight down, because light bends upward. It gives no rule for turning the Moon toward one place. This option is a what-if, not something a source states: it turns the Moon's face toward one chosen place so you can see what other places would then observe." Registered as source `fes-wiki-nearside` (claim `flat.moon.nearside`).
- **Geometry** (`core/moon.ts`, additive; `flatMoonView(obs, t, params, lock?)`, `flatMoonViewFor(..., lock?)`, `flatMoonLockAxesAt`, `farSideShare`): the face axis is the straight line from the Moon to the lock place's point on the disc; lunar north is chosen so that an observer standing at the lock place sees exactly the tilt (rollDeg) the flat model's own rule gives them there. Every observer's view then comes from the same sight-frame code as before (the inset needs no change: it already draws `MoonView.north` and `.face`). Off, or `lock = null`: nothing changes (a test asserts the objects are equal).
- **Readouts.** "Angle between your view and the locked face" = `faceOffsetDeg` (the angle at the Moon between the lock place and the observer). "Far side visible" = the share of the disc, as the observer sees it, that is far side = (1 − cos θ) / 2: 0% face-on, 50% edge-on, 100% looking at the back (the boundary between near and far side is a great circle seen as an ellipse of semi-minor axis |cos θ|; checked against a numerical count of the disc in a test).
- **Far-side texture:** none to add. `public/moon/moon-color.jpg` (NASA SVS 4720, LRO wide-angle camera, 1024 × 512, equirectangular, whole sphere) already covers the far side, so turning the sphere shows real LRO data. Its note stands: optimised for appearance, poles filled from a laser albedo map.
- **Panel** (section "Scale and face"): the note above; toggle "Lock the Moon's face to a place" (default off); its own place picker (quick picks and search, default London), shown while the lock is on, **independent of the observer's place**; the two readouts. All hidden on the globe model. **On the map:** an amber diamond at the lock place with "Face locked to London" and an amber line from the Moon to it.
- **Ran** (same instant, 2026-12-18 13:00 UT, lock London, flat model): observer at London 0.00° and 0% (tilt −47.6°, identical to the unlocked flat view there); Quito 20.8° and 3%; Calgary 30.5° and 7%; Hervey Bay 87.4° and 48% (the inset shows a half-lit limb with "Face turned 87° away"). The order is by the angle at the Moon, not by distance on the ground: Quito is farther from London than Calgary and sees more of the face. The offset grows with ground distance only along a line leading away from the point under the Moon (the test uses that); near that point it can fall again as the observer passes under it. **Wording (ML-2):** the panel hint and Methods say the far-side share rises with the angle at the Moon, not with ground distance, and give the Quito/Calgary pair as the example. **Unverified:** the look of the far side on a real GPU; touch; the lock marker on a phone.

**Tests.** `src/core/moon-lock.test.ts` (6): the face axis points at the lock place and north is perpendicular to it (4 places, 3 instants); an observer at the lock place sees a face-on face with the unlocked tilt, size and phase; the face offset equals the angle at the Moon between lock place and observer (24 combinations); the offset and far-side share rise moving away along a ray leading away from the point under the Moon; the lock never changes an unlocked view and a null lock equals no lock; the far-side formula against a numerical count of the disc. `tests/moon-truescale.test.ts` (11): the 7.0 s timeline, monotone out and back, exactly 1 for 2.0 s, exactly 0 at the end whatever the frame rate; cancel from eight moments returns to exactly 0 in at most 0.5 s with no jump; reduced motion (e changes only under the cover, 3.25 s, cancel in under 0.4 s); the camera fit and log interpolation.

#### 6.3.13 Wilson mode (Vikram, 2026-12-18, branch `wilson`)

A toggle "Wilson mode" at the end of the panel section "Scale and face", both models, with no explanation, hint or Methods entry (Kyle's brief: the joke works by saying nothing). On: the Moon ball's colour map (the globe Moon, the flat Moon and the observer inset's ball) is swapped for `public/moon/wilson-1024.jpg`; off puts the NASA map back. `MoonBall.setTexture` and `InsetFrame.setTexture` (`body.ts`, `inset.ts`); `wilson.ts` holds the setting (`localStorage` key `parallax:moon-face:wilson:v1`, "1" is on, off removes the key) and the picture's address; the picture is loaded the first time it is on. Photos are untouched (they are real photographs). True scale, the face lock and reduced motion do not touch textures, so they are unaffected.

**The picture (Aditya, original art only):** 1024 x 512 JPEG, equirectangular, same layout as `moon-color.jpg`: the middle of the image is the near side (the sub-Earth point), the top is lunar north, so the face inherits the Moon's orientation everywhere. A generic volleyball, no brand mark and no text. One line in the Credits sheet names it as original artwork under the project's MIT licence. **Ran** (Chromium, software WebGL): the toggle switches the globe ball's map and the inset's, and back; it survives a reload; true scale with it on keeps it; no console errors. **Unverified** until the final art lands: how it looks, and the orientation check in London and Hervey Bay on the real file.

### 6.4 Flight paths (Demo 4)

Design note (Vikram, 2026-12-17). Karan's core landed on branch `core` (54aaf66) before this note; I checked his maths against my independent script (below) and **bound the design to his code instead of a parallel contract**. There is no Demo 4 block in `contracts/core.ts`: like the other extras it is core-only (`src/core/flights.ts`, `airports.ts`, `flight-routes.ts`), and the one cross-boundary hook is `StageApi.setDiscScale?` in `app.ts`. Names in this note map to his: `matchScale` = `discScaleForMatchLat`, `matchLatForScale` = `matchLatForDiscScale`, `flatDistanceKm` = `flatLineKm`, `fromDiscPointK` = `fromDiscPointScaled`, `breakEvenMatchLat` = `matchLatForEqualDistance`, `flightRoute` = `mapRouteToDisc` + `greatCirclePath` + `flatLinePoints`, `positionAlong` = `playbackAt`, the card = `compareRoute`, `speedNeededKmh(km, minutes)`. Still to add (K4e): `surfacePointScaled(lat, lon, t, k)`, the morph-and-scale twin of the shader. Build order: round 2, then the Moon, then this.

**Check of Karan's core against my script** (same OurAirports coordinates, R = 6371.0088 km): globe and flat-line distances agree exactly to the km for SYD–SCL, MEL–SCL, PER–JNB, JNB–GRU, LHR–JFK and LAX–NRT (for example SYD–SCL 11,340 and 16,347 km); break-even latitudes agree to 0.1° (26.3°S, 28.5°S, 24.8°S, 21.2°S, 54.3°N, 50.7°N); the mapped-route length differs by 1 to 2 km only because his polyline has 128 segments and mine had 4,000. I ran his module through vite-node; I did not run his test suite.

**What it shows.** A route (curated, or any two airports) drawn on both models, the distance on each, the time at a cruise speed, the speed each model needs to match a published scheduled time, and a red circle that says where the two models' circumferences are made equal. The Outside view only; there is no Observer view in this demo.

#### 6.4.1 The matching circle and the scale k

The flat model in the other demos is the azimuthal equidistant map centred on the north pole with **true meridian distances**: disc radius ρ = R·c, c = colatitude in radians. That is the same as k = 1 below. This demo makes the scale a stated, adjustable choice: ρ(c) = k·R·c.

A circle of latitude φ₀ (colatitude c₀ = π/2 − φ₀) has circumference 2πR·sin c₀ on the globe and 2π·k·R·c₀ on the disc. Setting them equal:

```
k = sin(c₀) / c₀                                   (c₀ in radians; sinc, with k = 1 at c₀ = 0)
```

| Matching latitude | k | Disc radius k·π·R | Matched circumference 2πR·cos φ₀ |
|---|---|---|---|
| North Pole (90°N) | 1 | 20,015 km | a point |
| **Equator (default)** | **2/π = 0.6366** | **12,742 km (= 2R)** | **40,030 km** |
| 60°S (the cap) | 0.1910 | 3,823 km | 20,015 km |

(R = 6371.0088 km, so the equator is 40,030 km here; the 40,075 km figure belongs to the ellipsoid. Say so on the card.) Every point of the disc keeps its direction (longitude) and its radial order; only the overall size changes, so land shapes on the disc do not change with k. Distances scale linearly: **flat distance at k = k × flat distance at k = 1**, for every pair of places. The red ring is the parallel at φ₀ drawn on both models, and the same circle has the same length on both by construction. At the two ends of the morph its radius is the same too (R·cos φ₀), so at the equator a ring of radius R is drawn in the same place on the globe and on the disc (it moves a little in between).

**Slider range.** +85° to −75° (Karan's limits; I had proposed +90° to −60°, and his are as good). The north end stops short of the pole because the ring there has radius zero. As c₀ → π the factor sin c₀/c₀ → 0, so the whole disc collapses to a point and every distance goes to zero: a degenerate case, not a useful model. At the −75° end k = 0.0899 and the disc radius is 1,800 km (0.28 scene units), so Rohan's framing must cope with a disc much smaller than the globe; 60°S gives k = 0.191 and 3,823 km. The covered routes (Sydney, Perth, Johannesburg, Santiago, Melbourne, São Paulo) all lie north of 40°S. The readout (`describeDiscScale`) shows the matching latitude, k, the disc radius and the ring's circumference, and the card says why the slider stops. At +85° the ring is a small circle near the centre. South of the equator the ring's radius shrinks again (R·sin c₀) while the disc keeps shrinking faster, so the ring appears to drift towards the rim: that is correct, it is not a bug.

**A matching latitude is a choice, not a measurement.** The flat model does not say which circle to match. So the demo also shows the one scale at which this route's flat distance would equal its globe distance (`breakEvenMatchLat`). It is a fact about the geometry, not a verdict. See the table below: it differs from route to route.

**Golden values** (independent script, OurAirports coordinates, R = 6371.0088 km, great circle by the dot-product form; Karan's tests must reproduce these to 1 km, and published figures to the tolerance in 6.4.7):

| Route | Globe km | Flat straight km at k = 1 / 2/π / 60°S | Globe's route on the disc, km, k = 1 / 2/π | Scale k* at which flat = globe | Matching latitude for k* |
|---|---|---|---|---|---|
| SYD–SCL | 11,340 | 25,678 / 16,347 / 4,904 | 39,438 / 25,107 | 0.442 | 26.3°S |
| MEL–SCL | 11,296 | 26,578 / 16,920 / 5,076 | 42,782 / 27,236 | 0.425 | 28.5°S |
| SYD–JNB | 11,024 | 23,457 / 14,933 / 4,480 | 32,556 / 20,726 | 0.470 | 22.6°S |
| PER–JNB | 8,310 | 18,349 / 11,682 / 3,504 | 21,387 / 13,616 | 0.453 | 24.8°S |
| JNB–GRU | 7,439 | 15,492 / 9,862 / 2,959 | 17,226 / 10,966 | 0.480 | 21.2°S |
| LHR–JFK | 5,540 | 5,914 / 3,765 / 1,130 | 5,949 / 3,787 | 0.937 | 54.3°N |
| LAX–NRT | 8,753 | 9,478 / 6,034 / 1,810 | 9,666 / 6,153 | 0.924 | 50.7°N |
| SYD–LAX | 12,061 | 15,167 / 9,656 / 2,897 | 17,622 / 11,219 | 0.795 | 24.4°N |
| LHR–SYD | 17,021 | 17,670 / 11,249 / 3,375 | 20,080 / 12,783 | 0.963 | 62.9°N |
| JFK–HND | 10,875 | 11,053 / 7,036 / 2,111 | 11,136 / 7,089 | 0.984 | 72.2°N |

These are outputs of the stated geometry and are shown next to the schedule data. With the default (equator) scale the flat distance is longer than the globe's for the Southern routes and shorter for the Northern ones; no single scale gives equality for all of them. Copy says exactly that and nothing more: "Flat model predicts / Globe model predicts / What airlines schedule".

#### 6.4.2 Is k applied to the whole disc? **Yes, the whole disc mesh, in this demo only.**

Options:
- **(A) Scale the disc mesh, the paths, the ring and everything drawn on it (recommended).** The picture is the map the numbers measure: a 16,347 km line is drawn 16,347 km long. The card's disc radius is the drawn radius.
- (B) Scale only the distance maths and draw the k = 1 disc. Then the drawn line and its stated length disagree, and the red ring cannot sit where it says. Rejected.
- (C) Apply k to every demo through `SharedState.flat`. It would silently change Demos 1 to 3: `lightRadiusKm` = 14,153 km is calibrated for the k = 1 disc (D3), and the Moon and star-dome heights are fixed km above a k = 1 disc. Rejected; the other demos are untouched.

Implementation: the Earth vertex shader gets one uniform `uDiscScale` (default 1) and does `pos.xz *= mix(1.0, uDiscScale, t)` after the morph formula in 4.3, so the globe (t = 0) never changes and at t = 1 the disc radius is k·π. The normal is `(n.x / s, n.y, n.z / s)` renormalised, s = mix(1, k, t) (it is exactly (0,1,0) at t = 1). CPU twin `FlightsCoreApi.surfacePointK` is the same formula, and the shader read-back check gains a k case. `StageApi.setDiscScale(k)` eases `uDiscScale` (same time constant as `setEarthOpacity`); picking and labels divide by it (`fromDiscPointK`); `frameBounds` takes the larger of the globe sphere and a disc of radius kπ. The module sets k on enter and resets it to 1 on dispose, which Siddharth checks by entering Demo 4, leaving, and comparing a Demo 1 screenshot with the baseline. The matching latitude is stored per demo as `flightsMatchLat` in `parallax.settings.v1` (additive) and in the URL as `ml=`. The Demos 1 to 3 flat disc is therefore pole-matched (k = 1) while Demo 4 defaults to the equator; a "Disc scale" line in Demo 4's Model parameters and a one-line note in the others' Model parameters say so (D23).

#### 6.4.3 What is drawn, and the two route styles

Both routes are polylines in lat/lon space, pushed through `surfacePointK(lat, lon, t, k)` for the current morph `t` and `k` (CPU, whenever `t` or `k` changes; about 800 vertices in all, a trivial cost, no custom shader). That gives one picture on both models:

| Line | Defined as | On the globe | On the disc | Style (Aditya) |
|---|---|---|---|---|
| **Great-circle route** | Equal steps along the globe's shortest path | the shortest path | the globe's route mapped onto the disc: a curve | solid |
| **Straight line on the disc** | The chord between the two disc points, mapped back to lat/lon (radius ÷ k), equal steps on the disc | a curve | the disc's shortest path: a straight line | dashed |

Neither line is called wrong or impossible; each is the shortest path on its own surface. Colours come from the existing model tones (globe and flat), not from the red used by the ring. The red **matching ring** is the circle of latitude at φ₀ (181 samples), constant width, red with AA contrast against both the map and the satellite map (Aditya, A4). Endpoints get airport pins and IATA labels (the existing label system; the Labels toggle applies). Paths float 0.004 scene units above the surface. The chord never leaves the disc (it is convex) and no antimeridian handling is needed: Δλ is an angle on the disc, so the chord is the same whichever way round the longitude difference is taken.

#### 6.4.4 Playback: two planes, one speed, one clock

- **Plane G** flies the great-circle route; **plane F** flies the straight disc line. Each moves at the same cruise speed v (km/h) along its own path, using `positionAlong(path, totalKm, v·t)`. Both are visible on both models (they are lat/lon positions through the same morph), tinted with the model tones, so the picture is the same on either surface and only the arrival times differ. A "show only this model's plane" toggle is Aditya's choice.
- **Optional third plane (off by default): "Also fly the globe's route on the disc"** moves along the mapped route at v using `positionAlongCumulative`. Its time is `mappedKm / v`. Default stays two planes (the brief); this is for people who ask "what if the plane follows the great circle on the flat map".
- **Clock.** One simulated flight clock (hh:mm) shared by the planes. At 1×, the longer of the two flights takes 20 s of real time; 0.5×, 2×, 4× available. Each plane stops at its arrival and shows its own arrival time ("Arrived 12 h 36 min"). Start, pause, restart, scrub bar. Reduced motion: no animation; the scrub bar and readouts remain. Eased start and stop as in the Moon demo drift.
- Nothing in the playback depends on a real date or time zone.

#### 6.4.5 The comparison card (copy is neutral and fixed)

| Row | Globe model predicts | Flat model predicts |
|---|---|---|
| Distance | great-circle km | straight-line km at the current scale |
| Time at cruise speed | globeKm / v | flatKm / v |
| Speed needed to match the scheduled time | globeKm / T | flatKm / T |
| This route's matching latitude | (not applicable) | latitude where flat = globe (`breakEvenMatchLat`) |

Then **"What airlines schedule"**: flight number, airline, scheduled time, typical time (the median of recent actual times), the source link with the date it was read, and Karan's one-line note where something needs saying (for example a one-stop flight). A basis toggle chooses which time the "speed needed" lines use (default: typical, since it is what recent flights actually took; both are always shown and labelled). Beneath the card, one fixed note: "Scheduled times include taxi, winds, routing and traffic, which neither model includes. The speeds are distance divided by time, not measured speeds." Cruise speed slider: 500 to 1,100 km/h (Karan's range), default 900 (a Mach 0.85 airliner at cruise altitude is about 900 km/h; cited in `CRUISE_REFERENCES`). In "any two airports" mode there is no schedule data, so the card shows distances and times at cruise only and says "No published time loaded for this pair".

**Label (D26).** Arjun's brief heads the schedule data "What cameras record". A published schedule is not a camera record or an observation of the ground, so I propose "What airlines schedule" for it and keep "What cameras record" for photographs. If actual flown tracks are added in phase 2 they would be "What was recorded (ADS-B)".

Optional but recommended (D27): an **"All routes at this scale"** table (route, globe km, flat km, scheduled time, speed needed by each) so the effect of one scale on all routes can be seen at once. It is pure computation over `routes.json`, and it is what makes the matching-latitude slider informative rather than a dial for one route.

#### 6.4.6 Data (Karan)

- **`public/data/airports.json`** (built, `core` 54aaf66): OurAirports (public domain, no guarantee of accuracy, per ourairports.com/data), `large_airport` and `medium_airport` with `scheduled_service = yes` and an IATA code: **3,244 airports, 268 KB raw, 108 KB gzip** (it carries ICAO codes and a size flag as well, so it is bigger than my 85 KB estimate; fine). Row format `[iata, icao, name, city, country, lat, lon, L|M]`. Fetched on first picker use from the same origin. Credit "Airport data: OurAirports (ourairports.com), public domain." (`AIRPORTS_CREDIT`) goes in Credits and THIRD_PARTY.md.
- **Routes** (built, `FLIGHT_ROUTES` in `flight-routes.ts`, a TypeScript constant rather than a JSON file): 10 nonstop routes, groups `southern`, `northern` and `crossing` (one end each side of the equator, e.g. QF11 Sydney–Los Angeles), each with `scheduledMin`, `typicalMin` (the median of recent actual times), the distance the source published, and citations with retrieval dates. Sources are two **aggregators** (Airportia for the times, Air Miles Calculator for distances), not airline timetables. They are a snapshot: Karan notes one flight's typical time read 12 h 5 min and 12 h 10 min within one afternoon. The card therefore shows the source and the date next to every time (already required), and the times are labelled "scheduled" and "typical (recent actual)", not "airborne". Karan found that LATAM LA800 from Sydney is not nonstop (it stops in Auckland) and listed only the Auckland–Santiago leg. Southern list: LA810 and QF27 SYD–SCL, LA804 MEL–SCL, LA800 AKL–SCL, QF63 SYD–JNB, SA281 PER–JNB, JJ8059 JNB–GRU. Crossing: QF11 SYD–LAX. Northern: BA175 LHR–JFK, JL15 LAX–HND. Return directions are not listed, so the "reverse" button shows distances only.
- **Cruise speed** default 900 km/h (Mach 0.85 at 11 km, speed of sound 295.07 m/s), range 500 to 1,100, with three cited references (`CRUISE_REFERENCES`). Great-circle distances were checked against 9 published values (Karan's note); my independent figure for LA810 SYD–SCL, 11,340 km, equals the published 11,340.4 km.
- No third-party requests at run time in v1. The CSP does not change.

#### 6.4.7 Tests

1. `matchScale`: 1 at 90°, 2/π at 0° (to 1e-12), 0.1910 at −60°; `matchLatForScale` inverts it to 1e-9; `discRadiusKm(2/π)` = 12,742 km.
2. Ring invariant: for every matching latitude, the disc ring radius `k·R·c₀` equals `R·cos φ₀`, and `ringCircumferenceKm` is the same number both ways.
3. `flatDistanceKm(a, b, k) = k × flatDistanceKm(a, b, 1)` for 20 random pairs; golden rows above to 1 km.
4. Great-circle distances against published values (Karan names the source; GCMap or similar): within **0.5%** if the source uses an ellipsoid (WGS84 differs from a sphere by up to about 0.3%), within 0.05% if it uses a sphere of the same radius. Antipodal pair and identical pair do not return NaN.
5. Path sampling: `flightRoute` samples are equally spaced in km on their own surface (to 0.1%); both paths start and end exactly at the airports; `mappedCumKm` is monotone and ends at `mappedKm`.
6. CPU/shader: `surfacePointK` read-back at three vertices for k = 1, 2/π and 0.19 at t = 0, 0.5, 1; at t = 0 it equals `surfacePoint`.
7. UI (Siddharth, screenshots with `?t=`-style hooks): slider moves the ring on both models and the readouts change; defaults to the equator; both route styles are visible on both models; the planes arrive at globeKm/v and flatKm/v (within 1 s of the shown clock); Demo 1 is unchanged after visiting Demo 4; the "airlines schedule" card always shows a source link and a date.

#### 6.4.8 Cost, security

About 8 extra draw calls (2 route lines, ring, 2 planes, 3 airport pins or fewer, optional third plane) and about 800 CPU-computed vertices when `t` or `k` changes. No frame-by-frame cost. No new third party. Inputs are limited to a chosen airport pair, a cruise speed and a latitude, all clamped; `routes.json` strings are rendered as text only (no `innerHTML`), and its URLs are shown only if `https:`.

#### 6.4.9 Phase 2: real flight-number lookup (shortlist and recommendation)

Why it needs a Worker: every provider below needs a secret key, which cannot be in the browser. The Worker (`/api/flight?number=QF27&date=2026-12-18`) validates the input (`^[A-Z0-9]{2,3}[0-9]{1,4}[A-Z]?$`, a date window), looks up its cache (KV, keyed by number + date), calls the provider only on a miss, and returns a trimmed JSON (airports, scheduled and actual times, status). The key is a Worker secret. Per-IP rate limiting and a monthly spend ceiling protect the quota. Same origin, so no CORS and no CSP change (`connect-src 'self'` already). Kabir reviews it.

What I read on the official pages today (2026-12-17):

| Provider | Free tier | Paid / cost | Terms that matter | What it returns | Fits? |
|---|---|---|---|---|---|
| **AeroDataBox** (aerodatabox.com/pricing; sold direct, via API.Market, via RapidAPI) | Marketplace "Basic": 400 API units a month (a flight-status call costs about 2 units, so roughly 200 lookups; third-party summary, unverified). **Commercial use: Not allowed; attribution required.** | Pro about $7.50 to $8 a month (5,000 units); direct Starter $19 a month (40,000 units; per their comparison table commercial use allowed on every paid plan); overage about $0.0004 a unit | Free plan is non-commercial with a visible credit; **caching of API responses is limited to 7 days unless the plan or response headers allow more** (official FAQ); sublicensing to businesses needs a special plan (not our case) | Flight status by number and date: scheduled and actual/estimated times, airports, status, aircraft. Flight plans only for mainland US flights. **No flown track** (my reading of the pricing page; unverified). Coverage is "extensive but not worldwide". | **Best fit for the question asked**: it gives the real times, which is what the "speed needed" lines use |
| **FlightAware AeroAPI** (flightaware.com/commercial/aeroapi) | Personal tier: no minimum, per-query fees, about $5 a month free ($10 for ADS-B feeders), 10 result sets a minute | Standard from $100 a month minimum, Premium $1,000 | **Personal tier is for personal or academic use only** (official wording: storage and distribution of derivative works for personal or academic purposes only); Historical data is Standard and above; Aireon space-based ADS-B is Premium only | Status, times, **the actual track flown** (positions, speed, altitude); history from 2011 | Best data, wrong terms and price for a public POC; tracks over oceans may have gaps without the Premium feed (unverified) |
| **OpenSky Network** (openskynetwork.github.io/opensky-api) | Free with an account: 4,000 credits a day per endpoint family (anonymous 400) | Licensed users 14,400 an hour (price not published here) | **REST API is for non-profit research and education only; any for-profit or commercial entity needs a written licence** (their terms, section on the REST API); flights are updated nightly, tracks are "experimental" and limited to 30 days back | ADS-B state vectors and tracks **by aircraft ICAO24**, not by flight number; departure and arrival airports are estimated | Tracks, but no flight-number lookup, short history, non-commercial terms, and terrestrial coverage (oceanic gaps; my reading, unverified). Not a fit |
| **Aviationstack** (aviationstack.com/pricing) | 100 requests a month; the pricing page says "Personal use", "Non-commercial use" (the sign-up page lists a commercial licence on the free plan: the two pages disagree, so ask them) | Basic $49.99 a month (10,000 requests, historical flights, commercial) | Free plan quota is tiny | Flight status and schedules by number; live position of airborne flights only, no full tracks (my reading; unverified) | Works, but dearer per call than AeroDataBox; tiny free tier |

**Recommendation: AeroDataBox through the Worker, on the direct Starter plan ($19 a month, commercial use allowed, about 20,000 flight-status lookups a month at 2 units each), with a 7-day KV cache.** Develop on the free marketplace Basic plan (non-commercial, with attribution) and keep it off the public site until Kyle approves the monthly cost. The reason: the demo's question is "what time did real flights take", not "which track did they fly"; flown tracks add cost and licence risk (FlightAware at $100 a month, or OpenSky's non-commercial terms) for a polyline we already draw from the two airports. The honest caveat for the demo: a flight's real route is not exactly a great circle (winds, airspace); a flown track would show that, and if Kyle wants it later, FlightAware Standard is the supported way, at $100 a month. All provider terms above are from the providers' public pages as of today; Kabir and Karan read the full terms of use before any key is created. Needs from Kyle: provider and budget, and an account in his name.

### 6.6 Over the horizon (Demo 5)

Design note (Vikram, 2026-12-17). A controlled scene: no place on Earth, no landmasses. An observer at an eye height over calm water, a target at a distance, and what each model says the observer sees. Contracts on main, additive: `DemoMeta.usesLocation`, `DemoMeta.compareModels`, `DemoMeta.lens` (`DemoLens`), `SharedState.compare`, `StageApi.setMainPassEnabled`, and `PhotoRecord` (`demo: 'over-the-horizon'`, kinds `hull-down`, `skyline-across-water`, `sail-away-series`, optional `horizon` setup). Note for Arjun: `usesLocation` did not exist in the module contract; it is now declared, optional, default true.

#### 6.6.1 Geometry (all doubles, in metres)

Let R = 6,371,008.8 m (IUGG mean radius, cited), h the eye height, H the target height above its waterline, d the distance along the water, k the refraction coefficient.

**Refraction by the equivalent radius.** Treat light as straight and replace the radius by **R′ = R / (1 − k)**. This is the standard trick for a ray whose curvature is k/R, and it is exact for the geometry below to the order we need. (k = 0: R′ = R = 6,371 km; k = 0.13: 7,323 km; k = 1/7 = 0.143, "7/6 Earth": 7,433 km; k = 0.25, the "4/3 Earth" radio value: 8,495 km.)

| Quantity | Globe model (radius R′) | Flat model (straight rays over a plane) |
|---|---|---|
| Horizon distance | `d_h = √(2 R′ h + h²)` (about 3.57 √h km for h in metres at k = 0) | none: the plane has no horizon; the water meets the sky at eye level, at infinity |
| Eye-level horizon dip | `α = acos(R′ / (R′ + h))` (about 1.9′ × √h) | 0 |
| Hidden height of a target at distance d | `0` if `d ≤ α R′`, else `R′ (sec(x) − 1)` with `x = d/R′ − α`; stable form `2 R′ sin²(x/2) / cos x`; first order `(d − d_h)² / (2 R′)` | 0: no part is hidden by geometry |
| Visible height | `max(0, H − hidden)` | `H` |
| Elevation angle of the target's top and base | top: `atan2(y_top, z_top)` in the eye frame (6.6.3); base likewise | top `atan((H − h)/d)`, base `−atan(h/d)` |
| Angular height of what is visible | `e_top − max(e_base, −α)` | `e_top − e_base` |
| Angular width | `2 atan(w / (2 d))` | same |
| Distance at which the whole target is gone | `d_h(h) + d_h(H)` (k as set) | never; it shrinks with distance (see the resolution rule) |

**The flat view uses straight light, and refraction applies to the globe view only (D37).** The flat model's rule for light is a straight line (the same note as Demo 2, "Straight-line geometry. Effects such as atmospheric refraction are not modelled"). Applying the globe's downward ray curvature k/R to a flat plane does not give a bigger or smaller hidden part: it gives no horizon at all, because a ray leaving the eye horizontally would then meet the water at `√(2 h R / k)` (12.9 km for h = 1.7 m and k = 0.13). The flat model states no rule for this, so we do not invent one; the card says "Refraction: not applied to the flat view (the flat model states straight light)".

**Resolution rule ("too small to see", shown honestly).** The unaided eye resolves about 1 arcminute (cited; Karan). A visible thing is flagged "below what the eye can resolve" when its angular height (flat) or visible angular height (globe) is under 1′. The same flag is computed for the picture: "below one pixel at this lens" (one pixel is `hFOV / panel width`; 0.09′ at 1,000 mm, 0.03′ at 3,000 mm on a 1440 px panel; computed). With the naked eye the flat model's targets vanish by shrinking (for 1′: a 1.8 m person at 6.2 km, a 20 m ship at 69 km, a 553 m tower at 1,901 km); with a lens they do not, and that is why the demo exposes telephoto.

**Waves.** Wave height w (default 0) is Karan's crest-height model: the sea is a surface w higher everywhere, so the eye is h − w above it and the target stands w deep in it; the water shading ripples. On a plane a uniformly raised surface hides nothing, so it affects the globe view only. A simplification, stated in Methods.

**Golden values** (independent script, R = 6,371,008.8 m; the k = 0.13 column is the Surveyors' preset, the default Standard preset is 1/7; Karan's tests must reproduce these to 0.1%; Siddharth uses his own oracle):

| Eye 1.7 m | k = 0 | k = 0.13 | k = 0.25 |
|---|---|---|---|
| Horizon distance | 4.65 km | 4.99 km | 5.37 km |
| Horizon dip | 2.51′ | 2.34′ | 2.17′ |
| Hidden at 10 km | 2.2428 m | 1.7139 m | 1.2595 m |
| Hidden at 20 km | 18.4817 m | 15.3835 m | 12.5911 m |
| Hidden at 50 km | 161.378 m | 138.328 m | 117.220 m |
| Hidden at 100 km | 713.519 m | 616.385 m | 527.066 m |
| Hidden at 200 km | 2,995.99 m | 2,597.31 m | 2,230.07 m |

Eye heights, k = 0: 0.5 m, horizon 2.52 km, dip 1.36′; 10 m, 11.29 km, 6.09′; 100 m, 35.70 km, 19.26′; 1,000 m, 112.88 km, 60.91′. Eye 100 m, hidden at 100 km: 324.53 m (k = 0), 260.19 m (k = 0.13). Entirely hidden, eye 1.7 m, k = 0 / 0.13: a 1.8 m person at 9.4 / 10.1 km, a 20 m ship at 20.6 / 22.1 km, a 553 m tower at 88.6 / 95.0 km. The first-order formula is off by 0.05% at 100 km and 0.04% at 200 km (exact is used). Sanity: a person at 100 m hides 0.0000 m (below a micron).

#### 6.6.2 What "to scale" means here

One scene, one set of numbers, nothing exaggerated unless the viewer asks: the observer's view is a true perspective of the true geometry, in both panels. The demo is honest about the size of the effect with four devices:

1. **Numbers first.** Every readout uses units that fit (mm, m, km) and, next to the hidden height, "= N pixels tall at this lens" (and "below one pixel" when it is). The hidden part of a person at 100 m is a fraction of a micron; of a 100 m tall tower at 30 km it is 50.4 m (the water hides the lower half), which is 27 px tall at 400 mm, 67 px at 1,000 mm and 202 px at 3,000 mm on a 900 px frame (computed).
2. **A "Zoom to see it" button** that picks the lens (from the marks) at which the hidden part is at least about 5% of the frame height, or says "no lens in range shows it".
3. **The profile strip** (6.6.5) with an explicit vertical-exaggeration control, default 1, with the factor written on it whenever it is not 1.
4. **An optional "mark the other model's cut-off" overlay**, off by default: a thin dashed line in each panel at the height where the other model would cut the target. It adds no claim; it makes the difference findable at a glance.

#### 6.6.3 Precision: a double-precision, eye-relative frame

Float32 cannot hold 6,371 km and a millimetre together (about 0.5 m resolution at the Earth's radius). So nothing in this demo is ever expressed in Earth-centred coordinates on the GPU. The CPU keeps everything in doubles in the **eye frame**: origin at the eye, +y up, +z toward the target, +x right. The water's centre is at `(0, −(R′ + h), 0)`. A point on the surface at arc distance s ahead is at `z = R′ sin β`, `y = −h − 2 R′ sin²(β/2)` with `β = s / R′` (the second form has no cancellation), and its local up is `(0, cos β, sin β)` (an upright mast leans away from the observer by β relative to the eye's vertical: 0.9° at 100 km, 1.8° at 200 km). Positions are rounded to float32 only after the subtraction, as eye-relative numbers: at 200 km a float32 has 1.6 cm resolution and the sag of 3 km is exact to that. The flat view has `y = −h`, up `(0,1,0)`. No frame ever needs a position larger than the viewing distance.

#### 6.6.4 Rendering the observer's view

- **Two panels** (Side by side) or one (Globe or Flat), each a scissor rectangle through `stage.addInset` with the stage's own pass off (`setMainPassEnabled(false)`). Each panel has its own camera at the origin with the same lens, aim and aspect-corrected vertical FOV (`vFovFromHFov(h, panelAspect)`). The lens is the *horizontal* FOV of each panel, so both halves show the same angle.
- **Aim.** The same yaw and pitch in both panels, so they are comparable: pitch aims at the target's mid-height as seen along straight rays (flat geometry), damped, plus the viewer's drag offset; yaw is fixed at the target. The panels never aim at each model's own answer.
- **Sky and water are analytic fragment shaders on one full-panel quad, not geometry.** Sky: a gradient. Water, globe: a ray below the horizon if `−dir.y > sin α` (α from the CPU in doubles, passed as a uniform with `sin²α`); the shade depends on the angle below the horizon (stable form `a² − sin²α`) so haze and wave detail fade into the horizon without ever intersecting a 6,371 km sphere in float32. Water, flat: `−dir.y > 0`. The horizon is a real edge in both: the globe's sits `α` below eye level, the flat one at eye level. Nothing curves visibly, which is true: the horizon circle's bulge across a 0.69° frame is 1.3 × 10⁻⁸ rad, so the curvature that matters is the dip, the hidden part and the height of the target, not the shape of the line, and the page says so.
- **Objects** are low-poly meshes in the object's own frame (base at the origin, +y up, +z toward the observer), transformed on the CPU in doubles to the eye frame (6.6.3), then uploaded as a float32 matrix. A new matrix is built only when a control changes or while sailing.
- **The hidden part is a clip, not an approximation of the hull.** The sightline grazing the horizon is the line `y = −z tan α` in the eye frame; a point of the target is hidden if it is **beyond the horizon (z > d_h) and below that line**. In three.js that is two clipping planes with `clipIntersection = true` (a fragment is clipped only when it is on the negative side of both): plane A keeps `y + z tan α ≥ 0`, plane B keeps `z ≤ d_h`. Both are plain float32 constants (a distance of up to about 130 km and a slope, resolution under 1 cm), with no 6,371 km term. Waves are in the CPU numbers (`h − w`, target depth `w`), not a separate clip. In the flat panel there are no clipping planes. A target nearer than the horizon is not clipped at all.
- Lateral curvature of the shadow cone (a 200 m wide object at 50 km) changes the cut by under a millimetre at that range, so a plane is exact enough; the CPU hidden height in doubles is the reference for every readout.
- **Draw budget:** per panel, one quad (sky and water), one object (under 5,000 triangles), and the DOM overlay: well under the 40 draw call budget. No textures, so no GPU memory to speak of.
- **Overlay (DOM, `textContent`):** an angular ruler down the right edge in degrees and arcminutes (auto-spaced), an optional eye-level line, the horizon label ("horizon 2.5′ below eye level" or "horizon at eye level"), and the "below what the eye can resolve" flag.

#### 6.6.5 The side-profile strip

A 2D canvas under the two panels (`ctx.overlayRoot`), drawn in doubles. **Horizontal axis: distance along the water, 0 to the larger of the target distance and the horizon distance, plus 10%. Vertical axis: height, scale factor N (default 1).** Drawn, all from the same functions as the panels: the water (a curve `y = −(R′ − √(R′² − x²))` for the globe, a line for the flat), the eye, the sightline grazing the horizon, the target (a pictogram of its true height, with a 3 px minimum marked "not to scale"), and the hidden part shaded (hatched, with its height written). Both models can be shown in two strips (Side by side) or one.

At true scale the strip is honest and nearly empty: at 100 km the curve falls 784 m across a 1,000 px strip (100 m per pixel horizontally), which is 8 px, and the eye is a fiftieth of a pixel. So the strip carries a **"Vertical scale" control: ×1 (true scale, default), ×10, ×100, ×1,000, and "Fit"** (the factor that makes the sag about a quarter of the strip's height). Whenever the factor is not 1, the strip says "Vertical scale ×N: heights are stretched, distances are not" in its corner and draws a true-aspect 1 km square for reference. Never silent.

#### 6.6.6 The lens, extended (DemoLens)

The shared lens slider spans 10° to 180° today. This demo declares `lens: { minDeg: 0.6875, defaultDeg: 5.153, extraMarks: TELE_MARKS }` (the marks and the 3,000 mm limit come from Karan's core-only `lens-tele.ts`; the contract's `LENS_MIN_DEG` of 10 is unchanged): **400 mm 5.153°, 1,000 mm 2.062°, 3,000 mm "superzoom camera" 0.688°** (hFOV = 2 atan(18/f), 36 mm frame, computed), added to the existing six marks (the slider is then 9 evenly spaced marks, the readout "like a 3000 mm lens" is computed as always). On enter the shell saves the shared lens value, clamps it to this range, and sets it to the demo's default; on exit it restores the saved value, so a viewer who zoomed to 3,000 mm here does not land in Star trails at 0.7°. Karan: `LensApi.clampHFov(h, minDeg?)` takes the lower limit as an argument. The fisheye path is irrelevant here (it needs more than 104°).

#### 6.6.7 Controls, readouts, sail away

- **Eye height** 0.5 m to 1,000 m (log slider, default 2 m, marks at 0.5, 2, 10 "mast", 100, 1,000). **Distance** 0.1 to 200 km, along the water (log, default 20 km); the label says "along the water" because some calculators measure along the line of sight. **Target** (presets, below). **Refraction k**: presets None 0, Surveyors' 0.13, **Standard 1/7 = 0.143 ("7/6 Earth", the default)**, Sea level 0.17, Strong 0.25 (our own illustration, labelled so), and a custom number, with the note "Mirages and ducting (layers of air that bend light much more) are not modelled." (cited sources for 0.13 and 0.143 by Karan). **Wave height** 0 to 10 m, as Karan defines it: crest height above the mean water level, with the sea treated as a surface that much higher everywhere (the eye stands that much lower in it, the target that much deeper); it changes nothing on a plane, so it applies to the globe view only. **Earth radius** in Model parameters, default 6,371.0088 km (cited), range 1,000 to 20,000 km, for people who want to test another size.
- **Sail away:** a primary button that moves the target outward from the current distance at a chosen speed, in km per second of demo time (log slider, default 1), with the equivalent "a ship at 20 km/h would take N minutes". Pause, resume, replay; it stops at 200 km. The panels, strips and readouts update every frame (all CPU doubles and one matrix per panel); the aim follows with damping.
- **Readout card** (both models side by side whichever view is open): horizon distance; eye-level horizon dip; hidden height and "N pixels at this lens"; visible height and fraction; angular height (visible) and angular width; distance at which the whole target is gone (globe) / at which it falls below the eye's limit (flat); "below one pixel" and "below what the eye can resolve" flags. Flat's hidden height reads "0: no geometric hiding" and its horizon row reads "none: at eye level". Copy uses "Globe model predicts / Flat model predicts / What cameras record", and nothing else.
- **What cameras record.** Photographs with a `horizon` setup (eye height, distance, target, lens, where the file page states them): hull-down ships, a skyline across water, sail-away series, each with the model predictions for that setup beside it (the Moon demo's pattern). A photo with no stated distance gets no prediction.

#### 6.6.8 Objects (Karan) and photos

A dataset `public/data/horizon-objects.json` (or a TypeScript constant like the routes): id, label, `heightM` above the waterline, `widthM`, `lengthM`, kind, silhouette hints, and a source URL with the date read for every figure. Arjun's list: person (1.8 m), a striped survey pole (a *prop*: we choose 2.0 m with 0.5 m red and white bands, and say it is ours), a navigation buoy, a sailboat (mast height above the waterline), a lighthouse, a container ship, a cruise ship, an offshore wind turbine (to the blade tip), an oil platform, the CN Tower (553 m) and a Chicago skyline preset. **No figure from memory**: a missing citation drops the object. For the skyline use named buildings with cited heights and say which one the preset is aimed at. The models are simple low-poly or silhouette shapes built from those dimensions in code (Rohan), recognisable at a distance, with no textures.

#### 6.6.9 Tests, cost, security

1. **Oracle (Siddharth, his own formulas, not mine):** horizon distance, dip and hidden height for the grid above plus random cases, k ∈ {0, 0.13, 0.143, 0.25}, to 0.1%; exact formula, not the first-order one; the "entirely hidden" distances.
2. **Karan's calculator against a published one** (Metabunk Earth Curve Calculator, Walter Bislin's, or similar; cite the page and the date, and say which formula and which radius that page uses): within 1% if the convention matches, and the difference explained if it does not (some pages use the first-order formula or a fixed 6,378 km radius).
3. **Rendering checks (screenshots):** at 1.7 m, 10 km, k = 0 a 20 m ship shows its hull cut at the cut line; in the flat panel the same ship is whole; the cut height in pixels equals `(hidden / d) / (vFOV / panelHeight)` within 2 px; a target nearer than the horizon is not clipped; clip planes never show a seam on the object; the aim is identical in both panels.
4. **Precision:** a unit test that places the target at 200 km and 0.1 km, rebuilds the eye-frame matrix, and checks the float32 result against the double to better than 2 cm and 0.1 mm respectively; a test that no position passed to the GPU exceeds 250 km.
5. **Honesty:** the strip prints the vertical scale whenever N ≠ 1; the flag "below one pixel" appears for the micron case; the flat panel's readout never shows a hidden height other than 0.
6. **Perf:** both panels at 60 fps on the reference laptop (two quads, two small meshes); sailing for 60 s allocates nothing per frame.
7. Cost: no third-party requests; photos and the objects file are same-origin; no new CSP entries.

#### 6.6.10 Build notes (Vikram, 2026-12-17, branch `horizon`)

What was built to 6.6.3 to 6.6.5, in `src/demos/over-the-horizon/`: `frame.ts` (the eye-frame maths in doubles, pure), `objects.ts` (ten low-poly silhouettes, tops equal the cited heights), `scene.ts` (`HorizonScene`: panels, sky and water shader, clip shader, overlay, aim, drag), `profile.ts` (the strip, Fit, scale), `scene.css`; plus `StageApi.setMainPassEnabled` in `stage.ts`. Karan's `index.ts`, `model.ts` and panel feed it a `SceneInput` (the same `HorizonView` the readout card uses).

Where it differs from the design above, and why:
- **Panels draw a rectilinear picture up to 120°** (`PANEL_MAX_HFOV_DEG`), not the fisheye path: with the stage's own pass off there is no cube-face pass to reuse, and this demo's real range is 0.69° to about 40°.
- **"Mark the other model's cut-off" is drawn in the flat panel only**, as a dashed line at the elevation where the globe model puts the cut; the globe panel has no line, because the flat model states no cut.
- **Aim:** both panels share one yaw and pitch. Pitch aims at the target's mid-height along straight lines (clamped −20° to 80°), eased with a 0.25 s time constant (instant with reduced motion). Dragging a view offsets both together; double-click or Home resets; arrow keys look around.
- **Waves** follow Karan's `horizon.ts` (the waterline rises by half the wave height): the eye sits `h − w/2` above the surface and the target's lowest `w/2` is under water (discarded by local height); the globe panel only.
- **The strip's horizontal axis is the same in both strips** (the larger of the distance and the globe horizon distance, plus 10%) so they compare. "Fit" snaps to the nearest of 1, 2, 5, 10 × 10ⁿ that puts the sag near a quarter of the strip. Not 1× prints "Vertical scale ×N: heights are stretched, distances are not" and a 1 km true-shape square.
- **Silhouette widths and shapes are illustrative** (only heights are cited); the Methods block should say so.

Verified by running: `tsc` clean; 16 new unit tests (the cut height in the eye frame equals `horizonView().globe.hiddenM` over 280 cases of eye, distance, k and waves; the float32 positions that reach the GPU are within 2 cm at 200 km and 0.1 mm at 0.1 km, none above 250 km, also at a 20,000 km Earth; every object's mesh top equals its cited height and is under 5,000 triangles; the strip's scale and Fit). In a desktop Chromium (software WebGL 2) at 1440 × 900 and at a 390 × 844 phone size: both panels render; the container ship at 20 km (eye 2 m, k 1/7) shows its hull cut at the horizon in the globe panel and whole in the flat panel at 3000 mm, "14.24 m hidden, 31 pixels" on Karan's card; Sail away carries the ship over the horizon until only the masthead shows; Globe-only and Flat-only modes; leaving the demo restores the Earth for the next demo. **Not verified:** frame rate on a real GPU (software rendering here), the screenshot checks of 6.6.9 item 3 (pixel height of the cut), and any browser other than Chromium.

#### 6.4.10 Round 2: the comparison table, the chart, the bead and the hover card (Vikram, method text and maths review, 2026-12-17)

Branch `flights-2` (Rohan builds; Karan owns the cited cruise speeds and the core functions; Aditya the table, chart, bead and card). This section fixes the definitions so the table, the chart, the hover card and the Methods block all say the same thing. No new contract blocks beyond the types Karan adds in `flights-types.ts`.

**Definitions (all pure functions in core, unit-tested).** For a route with endpoints A and B, at the current matching latitude (scale k):

- `dG` = great-circle distance (existing `haversineKm`, sphere of radius 6,371.0088 km); `dF` = flat distance (existing `flatDistanceKm(A, B, k)`).
- `T` = the airline time for the route, in hours, on the basis chosen by the existing basis toggle (D26: typical by default, scheduled as the alternative; both always shown and labelled). Gate to gate, as published.
- `c` = the typical cruise speed for the route's aircraft type, km/h. **Karan cites it per aircraft type:** the manufacturer's typical cruise Mach, converted with the ISA speed of sound at 11 km (295.07 m/s, `ISA_SPEED_OF_SOUND_11KM_MS`), e.g. Mach 0.85 is 902.9 km/h (our arithmetic, labelled as such). A route whose type is not stated by a source we can read gets the general figure (widebody 0.85, narrowbody 0.79, `CRUISE_REFERENCES`), and the row says "general figure". The shaded band on the chart is the lowest to the highest `c` among the routes' types.
- **Mode A, "Use the airline's time, work out the speed":** `vX = dX / T`; difference from typical cruise `vX − c` (km/h) and `vX / c − 1` (%), for X = globe and flat.
- **Mode B, "Use cruise speed, work out the time":** `tX = dX / c`; difference from the airline's time `tX − T` (min) and `tX / T − 1` (%).
- **The two modes are one comparison written two ways.** Because `tX / T = (dX / c) / (dX / vX) = vX / c`, the percentage in Mode B equals the percentage in Mode A exactly, for every route and both models. Only the unit differs (km/h or minutes). The panel says so in one line under the toggle ("The two views give the same percentage"), and a unit test asserts the identity to 1e-9. Do not present the two as independent checks.
- **Latitude of the route's midpoint** (the chart's x): `normalise(uA + uB)` where `u` is the unit vector of each endpoint; its latitude, signed, in degrees. It is a property of the route (the same for both models and for the reverse direction), so a route and its return flight share an x. It handles the date line without special cases (LAX to HND). It is not the mean of the two endpoint latitudes (SYD to SCL: midpoint −61.7°, endpoint mean −33.7°).
- **Hemisphere group** from the endpoints: both latitudes below 0 is "southern"; both above 0 is "northern"; otherwise "crossing the equator". Derived by a function (`routeHemisphere`), not read from the old `group` field (which labels QF11 and QF12 "northern" although SYD is south of the equator).

**Computed check (our `core`, equator-matched disc k = 0.6366, typical times, the general cruise speed c = 902.9 km/h used for every route, read 2026-12-17; to be reproduced by Karan's tests, not taken from here). The built table uses each route's own cited type (six types, Mach 0.82 to 0.85, a band of 871.0 to 902.9 km/h), so its percentages differ from these by up to about 3 points; the speeds needed do not change:**

| Group | Routes | Speed needed, globe | Speed needed, flat |
|---|---|---|---|
| Southern | 13 flights | 779 to 980 km/h (−14% to +9%) | 1,047 to 1,419 km/h (+16% to +57%) |
| Crossing the equator | 2 flights (QF11, QF12) | 846 to 940 km/h (−6% to +4%) | 678 to 752 km/h (−25% to −17%) |
| Northern | 4 flights | 747 to 998 km/h (−17% to +11%) | 508 to 687 km/h (−44% to −24%) |

These are the numbers the table and chart will show. They depend on the matching latitude (every flat figure moves with the slider; the globe figures and the band do not), so the table's heading names the setting ("Flat model at a matching latitude of 0°, disc scale 0.637") and everything recomputes live.

**Four things the table cannot claim, and the panel says so in plain words (Methods lists them):**

1. **Gate-to-gate time is not cruise time.** The published times include taxi, climb, descent, routing and the wind. Both models use the same `T`, so the difference between the models and the pattern across latitudes are not affected by it, but the absolute difference from cruise has an offset. Sensitivity (computed): taking 30 minutes off `T` moves the globe model's percentages up by about 4 points on a 13-hour route and about 8 points on a 7-hour one (7.7, Karan's arithmetic). Proposed (D45): an optional parameter "Time not spent at cruise: 0 to 60 min", **default 0** (Arjun's brief: taxi time not modelled), basis **ours**, subtracting from `T`; with it at 0 the table is exactly the brief's.
2. **Winds are not modelled.** The same route in its two directions differs on the globe model alone by 8% to 26% of the mean speed (7.8% to 26.3% in Karan's core, measured as the difference over the mean of the two directions; 30% for JL15/JL16 if measured over the lower direction) (computed from the typical times: JFK to LHR 911 km/h against LHR to JFK 747; HND to LAX 998 against LAX to HND 766), which is the size of effect winds and timetable padding have. A steady wind of speed w changes the two directions' times to `d/(c+w)` and `d/(c−w)`; their mean is `d·c/(c² − w²)`, so the **both-directions average** cancels it to first order (the error is (w/c)², 1% at 90 km/h). Proposed (D46): a switch **"Each flight | Both directions averaged"** (default each flight; the average uses the mean of the two published times; 8 of the 9 routes have a pair, AKL to SCL has one direction and shows "no return flight in the data"). Computed (both directions averaged, typical times): globe −9% to −1%, flat +24% to +47% on the southern pairs and −38% to −21% on the northern and crossing pairs. Not asserted by the panel: only labelled.
3. **The typical cruise speed is a true airspeed** at a typical cruise altitude and temperature, not a ground speed.
4. **Routing:** the globe distance is the great circle and the flat distance the straight line on the disc; real flights follow neither exactly (air-traffic routes, weather, a stop). Where a route is known to differ (a stop, a tech stop), Karan's route note says so in the row.

**Labels (neutral, fixed).** Columns: "Route", "Globe model distance", "Flat model distance", "Airline time (typical)", "Typical cruise speed", then in Mode A "Speed needed on the globe model", "Speed needed on the flat model", "Difference from typical cruise, globe", "Difference from typical cruise, flat"; in Mode B "Time at cruise on the globe model", "Time at cruise on the flat model", "Difference from airline time, globe", "Difference from airline time, flat". Differences are signed with an explicit plus or minus and both the absolute figure and the percentage (two lines in a cell, never colour alone). No row, cell or caption uses "should", "expected", "wrong", "impossible" or "fake"; no colour coding of good and bad (one neutral accent for the globe series, one for the flat series, the same two as the route lines).

**Grouping and sorting.** Three groups with headings ("Southern hemisphere routes", "Northern hemisphere routes", "Crossing the equator") and a switch "Group by hemisphere | One list". Every column header is a button with `aria-sort`; the sort is stable, applied within groups when grouped; Enter and Space operate it; the default order is by midpoint latitude, south to north (so the first look is the pattern, not alphabetical).

**Chart.** x: latitude of the route's midpoint, −90° to 90°, with the equator marked; y: speed needed in km/h (or mph per the units setting), starting at 0; two series with different marker **shapes** as well as colours (circle for globe, diamond for flat) so it reads in greyscale; one marker per route (19 at present); the shaded cruise band, labelled with its two cited speeds. The chart shows speed needed in both modes (the y-axis does not change with the toggle; Mode B changes the table). Hover or focus on a marker shows the route's mini card; the table beneath is the accessible equivalent (the chart is `role="img"` with a summary sentence generated from the data: "Speed needed on the globe model ranges from 747 to 998 km/h; on the flat model from 508 to 1,419 km/h; typical cruise is {band low} to {band high} km/h"). It states ranges and nothing else.

**Hover and tap pick (a note for Rohan).** Pick in screen space, not world space: project each route's drawn polyline with the stage camera, take the nearest point on any segment within 6 px (10 px for touch), and on the globe **skip segments on the far side** (the dot product of the point's outward normal with the direction to the camera is negative), since a route behind the Earth must not be picked. The disc has no hidden side. Highlight, mini card and click-to-select as in Arjun's brief; the card carries the current mode's two key numbers and the difference from the same fixed set of labels above.

**Bead (collapsed player).** Same spring and glass as the side panel (reuse the panel's transition constants and the reduced-motion rule: no spring, a 120 ms fade), at bottom-left beside the mute bead (the mute bead's 64 px reserved strip in Over the horizon's layout is the model for the margin), `F` toggles, `aria-expanded` and `aria-controls`, remembered in `localStorage` per device.

**Methods block (Karan, my wording to check).** The Flights block gains these parameters and claims: Cruise reference (per type, cited, "ours" for the Mach-to-km/h conversion), Time not spent at cruise (ours, default 0), Direction (each flight or both averaged), and the four limits above as claims with no source needed (they are statements about what is not modelled) except the wind identity (our arithmetic). Sources: the manufacturer pages already in `CRUISE_REFERENCES`, and one per added aircraft type.

**Tests (Karan in core; Siddharth's oracle recomputes in a different language).** (1) The identity `tX/T = vX/c` for every route, both models, to 1e-9. (2) Round trip: `d / (d / T) = T`. (3) Midpoint latitude: reversing a route gives the same value; LAX to HND (date line) and SYD to SCL are correct to 0.01° against an independent slerp. (4) Hemisphere function on endpoints exactly at 0°. (5) The direction average equals `2 d / (T1 + T2)` and is skipped where a pair is missing. (6) Sorting is stable and groups survive it. (7) The numbers in the computed-check table above, at k = 0.6366, within 1 km/h. (8) Units: mph display equals km/h × 0.621371 and the sort order is unchanged. (9) Pick: a point within tolerance of a segment is hit, a far-side segment is not.

#### 6.6.11 Draggable divider (Kyle's follow-up, Vikram, 2026-12-17)

The horizontal divider between the observer views (top) and the side-profile strips (bottom) can be dragged; the vertical Globe | Flat divider stays fixed. `src/demos/over-the-horizon/split.ts` (pure maths and storage) and `HorizonScene` (the element). The split is the views' share of the free height (stage height minus the 12 px gap); `null` is the default layout the demo had before (so the first screen does not change).
- **Element:** `div.hz-split`, `role="separator"`, `aria-orientation="horizontal"`, focusable, `aria-valuenow/min/max` as percent of views, 32 px tall hit area (40 on a coarse pointer) centred on the gap, styled by Aditya in scene.css (`.is-dragging` on the handle and `body.is-split-dragging` during a drag), `cursor: row-resize`, `touch-action: none`.
- **Input:** pointer (mouse, touch, pen; moves and release are listened for on the window for the length of a drag, so they arrive even where pointer capture is unavailable), Up/Down arrows ±5 points, Home and End to the limits, double-click resets.
- **Limits:** each part keeps at least max(20% of the free height, 120 px), but never more than 40% of it on a very short stage; the strips' minimum is the default strip height where that is smaller, so the default is always inside the limits.
- **Remembered per device** in `localStorage` key `parallax:over-the-horizon:split:v1` (a number from 0.05 to 0.95; anything else is ignored; blocked storage just means it is not remembered). Written on pointer release and on each key press; double-click removes it.
- **No jank, true scale stays true:** `layout()` runs every frame and reads the split, so the inset rectangles move with the pointer; the strip and overlay canvases resize through their existing keys (width, height, lens, units). The camera's vertical field comes from the new aspect (`vFovDeg(hFov, w/h)`), and the pixel row of any elevation is `h/2 − (w/2)·tan(elev − pitch)/tan(hFov/2)`, which depends on the width only, so the horizon line and the cut do not drift when the heights change (unit test `horizon-split.test.ts`).
- **Ran:** Chromium, software WebGL, 1440×900: real mouse drag moved the strips from 170 px to 500 px and the views to 260 px with the overlay and strip canvases resized to match; Up/Down/Home/End gave 39, 29, 20, 80 (and stayed at 80); the value survived a reload; double-click went back to 78 and cleared storage. 390×844 with touch events: the 40 px handle dragged the split from 75% to 43%. **Unverified:** a real touch device and a real GPU; the pixel-height cut check after a resize (6.6.9 #3) by eye.

### 6.5 Methods & sources (round 3)

Design note (Vikram, 2026-12-17). Kyle's page that shows how each simulation is built and where every claim comes from. The work list per person is `docs/METHODS-HANDOFF.md`; this is the design.

- **One source of truth, generated twice.** Each demo ships `src/demos/<id>/methods.ts`, a **pure data** file (no DOM, no three.js) exporting a `MethodsBlock` (contract in `app.ts`): summary; globe claims; flat claims; parameters with default, range and a `basis` (stated by the model, most commonly cited, ours, measured); the maths in plain words plus a list of formulas ("Show the maths"); what cameras record; what is left out; and, where cited flat-model sources disagree, the range and our pick. The registry entry reaches it with `methods: () => import('./<id>/methods').then((m) => m.methods)`. The shared approach text is `src/app/methods-approach.ts`. The in-app `/methods` route and a static HTML page (`scripts/build-methods.ts`, run in Node at build time, same data) render the same content, so a new demo appears on the page by adding its `methods.ts` and one registry line.
- **Cannot drift from the app.** Every default, minimum and maximum in a `MethodsParam` is read from the constant the app uses (`DEFAULT_FLAT_PARAMS`, `DEFAULT_MOON_PARAMS`, the new `src/core/ranges.ts`, the Flights constants), never typed twice; the sliders import their limits from `ranges.ts` too. A test compares each row with the live control.
- **Every claim carries a source.** `MethodsClaim.sources` is a list of `SourceId` that must resolve in `src/core/sources.ts` (Karan: URL, date read, locator, licence, a quotation of at most about 25 words). A claim whose source does not resolve fails the build, so nothing ships on memory. A page of sources groups them by globe, flat, observations and tools, each linked back to the demos that cite it.
- **Order (Arjun):** Our approach (five points), then per demo (Star trails, Sunrise and sunset, The Moon's face, Flight paths), then Sources, then "Found an error?" (info@seriousgoosemedia.com) and "Last reviewed" (`METHODS_LAST_REVIEWED`, checked against the newest change to a methods file).
- **Where it is linked:** the title screen beside Settings (same weight), Credits, and each demo's panel footer.
- **Honesty check on the principles.** "We never tune either model to fit or miss an observation" is true of everything except one number, which the page says plainly: the flat model's lit-circle radius (14,153 km) is our choice, set so the equator has a 12-hour day at the equinox (D3). The approach text is therefore worded as "when we had to make a choice ourselves it is marked **ours**, with the reason", and the lit-circle row is marked **ours** and explains the 12-hour anchor and what moves if it changes (D32).
- **Open until Karan confirms against the primary sources:** the flat-model statements (FES wiki, Rowbotham, Gleason, Shenton). I drafted them from secondary sources (Wikipedia's "Modern flat Earth beliefs" and "Samuel Shenton"; flatatlas.app), and listed each in the handoff with what must be quoted. If a source cannot be found, the claim is deleted, not softened.

### 6.8 The lunar eclipse (Demo 6)

Design note (Vikram, 2026-12-17). A timed sky event seen by millions at once, with published times to check against. No new contract blocks: like Demos 4 and 5 the maths is a core-only extra (`src/core/eclipse.ts`, Karan) imported by the module; the module is `src/demos/lunar-eclipse/`. It reuses Demo 3 (the Moon body, the inset, the observer-frame orientation) and Demo 2 (`refractionDeg` in `astro.ts`). It does **not** reuse Demo 5's k: that is the coefficient for light travelling along the water, a different quantity from the standard refraction at the horizon (6.8.6).

#### 6.8.1 Geometry (globe model; all computed, nothing drawn from memory)

Geocentric equatorial frame, km. Let **D** be the Earth-Sun distance, **M** the Moon's position vector (from `moonEquatorial`), **ŝ** the unit vector from the Sun through the Earth (the shadow axis, minus the Sun's direction). Two numbers place the Moon in the shadow:

- axial distance `a = M · ŝ` (how far behind the Earth the Moon is; about 370,000 km), and
- offset `ρ = |M − a ŝ|` (how far it is from the axis).

The shadow is two cones about the axis. With the Sun's radius **Rs** = 695,700 km (IAU nominal) and the Earth's equatorial radius **Re** = 6,378.137 km: umbra half-angle `sin α_u = (Rs − Re) / D`, penumbra half-angle `sin α_p = (Rs + Re) / D`; their radii at axial distance `a` are

`r_u = k (Re − a tan α_u)` and `r_p = k (Re + a tan α_p)`,

where **k** is a single enlargement of the shadow for the Earth's atmosphere (6.8.2). The umbra's tip is `Re / tan α_u` ≈ 1.38 million km behind the Earth (about 3.6 lunar distances), so the Moon always crosses it well short of the tip. With the Moon's radius **Rm** = 1,737.4 km the contacts are the roots of

- P1 / P4 (penumbral begins / ends): `ρ = r_p + Rm`
- U1 / U4 (partial begins / ends): `ρ = r_u + Rm`
- U2 / U3 (total begins / ends): `ρ = r_u − Rm`
- greatest eclipse: the minimum of `ρ`.

Magnitudes: umbral `(r_u + Rm − ρ) / (2 Rm)`, penumbral `(r_p + Rm − ρ) / (2 Rm)`. Stage: penumbral, partial or total by those. Duration of totality `U3 − U2`.

**The shadow on the Moon's disc.** The axis is within about 1° of the line from the Earth to the Moon, so the shadow cross-section is a circle on the disc to a part in 10⁴. In the Moon's sight frame (the same frame `moonView` builds for an observer: right, up, toward the observer) the shadow's centre is the foot of the axis, `−(M − a ŝ)` projected onto that frame and divided by Rm, and its radii are `r_u / Rm` and `r_p / Rm`. Both are the same for everyone except the rotation of the sight frame, which is why the same stage of the eclipse looks tilted differently from London and Hervey Bay: reuse `moonView`'s frame and `rollDeg` (D12, D16 of Demo 3), no new orientation code. The straight edge of a partly eclipsed Moon is not straight: it is an arc of a circle of radius `r_u / Rm` ≈ 2.7 Moon diameters across (6.8.4).

**Checked with a stand-alone script** (2026-12-17; Karan's `moonEquatorial` and `sunEquatorial` with the model above; the core's epoch used as it is; NASA's contact list for the total eclipse of 2025-09-07 from `eclipse.gsfc.nasa.gov/LEplot/LEplot2001/LE2025Sep07T.pdf`, UT, rule "CdT (Danjon)", ΔT 75 s):

| Contact | NASA | k = 1.00 | k = 1.01 | k = 1.02 |
|---|---|---|---|---|
| P1 | 15:28:21 | +48 s | −35 s | −117 s |
| U1 | 16:27:02 | +50 s | +1 s | −48 s |
| U2 | 17:30:41 | +63 s | +5 s | −53 s |
| Greatest | 18:11:43 | −16 s | −16 s | −16 s |
| U3 | 18:52:47 | −97 s | −38 s | +20 s |
| U4 | 19:56:26 | −83 s | −34 s | +15 s |
| P4 | 20:55:00 | −81 s | +1 s | +84 s |

(differences: ours minus NASA.) At **k = 1.01 every contact is within 40 s**, so Arjun's "±1 minute" test holds; at 1.00 and 1.02 it does not (97 s, 117 s). Umbral magnitude 1.357 at k = 1.01 (NASA 1.362; USNO 1.367, who also list contacts up to 1.5 minutes from NASA's: the published numbers depend on the enlargement convention and agree to a minute at best). The shadow at the Moon: umbra radius 4,735 km = **2.73 Moon diameters across** (the "about 2.7" in Arjun's brief), penumbra radius 8,181 km. The greatest-eclipse time is 16 s early whatever k is, which is Karan's Moon series, not the shadow model (Unverified: the Moon distance it gives, 369,664 km at that instant, has not been checked against Horizons; Siddharth's oracle does this).

#### 6.8.2 The enlargement k: NASA's stated 1% rule, adjustable

**Corrected 2026-12-17 after Karan read NASA's own page** (`eclipse.gsfc.nasa.gov/LEcat5/shadow.html`, equations 1-5 and 1-6): NASA's catalogue uses Danjon's enlargement as `Ru = 1.01 Pm − Ss + Ps` and `Rp = 1.01 Pm + Ss + Ps` (Pm the Moon's parallax, Ss the Sun's semi-diameter, Ps the Sun's parallax), i.e. the Earth's radius enlarged by 1%. An older NASA chart-key page (1999) describes 2%; I had taken 2% from that and the PDF's "Danjon" label, which was wrong. So **k = 1.01 is NASA's stated rule, not our choice**. The unenlarged geometric shadow (k = 1.00) is what a vacuum Earth would cast; USNO's table uses a different convention. We expose **"Allow for the Earth's atmosphere: shadow enlarged by 0 to 2%"** in Model parameters, **default 1% (basis: stated by NASA's method)**, so the contact times can be compared at 0%, 1% and 2% (about a minute apart), and the Methods page shows the three rows of the table above. Karan's `lunar-eclipse.ts` implements the rule; his 11 catalogued eclipses are within 57 s of NASA's list at the default. Siddharth's test uses 1%.

#### 6.8.3 Scene, outside view

- **True-scale option, as in the Moon demo (D29).** Default: a diagram, with distances along the Sun-Earth-Moon line shortened by a labelled factor (Earth at the origin, the Moon at ~8 Earth radii instead of 60) and **widths kept true**: the umbra keeps its true width, a radius of 0.74 Earth radii at the Moon (4,735 km), and the label says "Not to scale: distances along the line shortened ×7.5". A "Show true scale" button runs the Moon demo's animation (D29, same timings, same reduced-motion rule) to Moon 60.3 Earth radii away with the cones at their true length (217 Earth radii at the umbra's tip), then returns.
- **Cones.** Two translucent cones along `ŝ` from the Earth to a few Earth radii past the Moon (the umbra's tip only in true scale), drawn as geometry in the outside layers, labels "Umbra" and "Penumbra" and the Sun's direction as an arrow with the word "Sun" (the Sun is not drawn to scale in either mode).
- **Moon.** The Demo 3 Moon body with a shadow term in its shader: the fragment's position in the plane perpendicular to `ŝ` gives its distance q from the axis; `q < r_u`: in the umbra; `q > r_p`: lit; between: a penumbra ramp. The ramp is `smoothstep(r_u, r_p, q)`; it is an approximation of the fraction of the Sun's disc still visible, labelled so in the panel footer ("Penumbra shading is an approximation").
- **Danjon scale (colour of totality).** Brightness and colour inside the umbra depend on the Earth's atmosphere at that eclipse, which is not predictable from geometry. We draw a **labelled approximation**: a user-chosen Danjon value L = 0 to 4 (default 2, "dark red or rust, brighter rim") mapped to a colour at the centre and a brighter, yellower colour at the umbra's edge (rim width about 15% of `r_u`), and say "Colour and brightness of totality are not predicted; this is an illustration of the Danjon scale (0 very dark to 4 bright orange)". The scale is cited (Danjon 1921; Karan sources it).
- **Who can see it.** The Earth shows its night side as it does now; additionally, a **soft highlight where the Moon is above the horizon** (`dot(normal, moonDirection) > 0`, the Moon's parallax and refraction ignored for the highlight and said so), by one uniform in the Earth shader (a `uMoonDir` and a `uMoonRegion` flag, default off, so no other demo changes). Up to four observers (below) are pins.
- **Flat model: outside.** See 6.8.7.

#### 6.8.4 Observers and the inset row

Up to **4 observers** (the Place picker adds a place; presets: Hervey Bay, London, Quito, Calgary, Perth, Tokyo; default Hervey Bay + London + Quito). An **inset row** along the bottom edge of the viewport (through `stage.addInset`, as the Moon inset does, not inside the glass panel): one tile per observer, each showing the Moon as that observer sees it at the same instant: the Moon sphere (Demo 3 `body.ts`) lit by the Sun term, the shadow circle, rotated by the observer's `rollDeg`, and under it the local clock time, the Moon's altitude and azimuth, and the stage. A tile for an observer with the Moon below the horizon is dimmed and says "Moon below the horizon", still showing the same stage so the point "the same stage everywhere, different altitude and tilt" is visible. All tiles share the one clock. At 4 tiles the row is about 4 × 160 px; on a phone only the active observer shows, with a switcher.

**Shadow shape readout** (the shadow-edge brief): beside each tile, "Shadow edge: an arc of a circle 2.7 Moon diameters across (r = 4,735 km)" with the Moon-disc fraction covered; a **"Shadow edge across eclipses"** card shows, for the catalogued eclipses, the circle's radius in Moon diameters (it varies from about 2.62 at apogee to 2.75 at perigee, from the cone formula at k = 1.01: the Moon is in a narrower part of the cone when it is farther) and the Moon's altitude at U2 per observer, next to the openly licensed sequence photographs (Karan), each with the predicted stage and shadow circle for its stated place and time (the Moon demo's photo pattern, `PhotoRecord`). A photo with no stated place or time gets no prediction.

#### 6.8.5 Timeline

An **eclipse picker** from a catalogue subset (Karan: NASA's catalogue, recent and upcoming, with P1 to P4, magnitudes, Saros and the source URL and date read for each), default 2025-09-07, also 2026-03-03. The shared clock is limited to P1 − 30 min to P4 + 30 min for the chosen eclipse; play and scrub as in the other demos; **stage chips** P1, U1, U2, Greatest, U3, U4, P4 jump the clock to each contact (the NASA time is the label; the computed time is shown beside it, so any difference is visible). Local time per observer is that place's local time (the shared `fmtLocal` and place time zone).

#### 6.8.6 Selenelion

A preset **"Selenelion: Sun and eclipsed Moon both up"**: a place and time where, with refraction, both the Sun's and the Moon's upper limbs are above the horizon during the umbral phase. Refraction (`refractionDeg`: Saemundsson's formula for 1010 hPa and 10 °C, Meeus ch. 16, the same function Demo 2 uses; **not** Demo 5's k, which is the coefficient for light along the water) lifts a body whose true altitude is 0° by 29′ and one seen at the horizon (true altitude about −0.57°) by about 34′; the Moon's parallax (about 57′) lowers it, and the Sun is nearly opposite, so the window is narrow. **Computed** (stand-alone script, sea-level horizon, no dip, 2° grid, 3-minute steps, `moonView` topocentric altitude plus `refractionDeg` plus the semi-diameters 0.25° and 0.267°): for 2025-09-07 there are 5,839 grid samples in the umbral phase with both upper limbs up; the best has both at about +0.74° at 16:27 UT near 38°S 18°E (the Cape coast, at the moment of U1, as the Moon rises), a second cluster near 8°N 150°E at U4 (19:54 UT, as the Moon sets). Karan precomputes the best preset per catalogued eclipse (so nothing is scanned at run time) and the explanation panel shows the numbers for that place: true and apparent altitudes of both limbs, the refraction in arc-minutes, and the parallax. **Unverified:** no independent source has been checked for the Cape cluster; Siddharth's oracle does that with Horizons topocentric altitudes.

#### 6.8.7 Flat model: only what its sources state

The principle of D32: **we render what the flat model states and nothing else, in its own words, and say where it gives nothing.**

- Karan finds and cites the primary statements (the Flat Earth Society wiki on lunar eclipses, Rowbotham's account; each with page or URL and date read, a quotation of at most about 25 words). Where a source states a thing with a size and a distance, render that thing as stated (a body of a stated size crossing a stated path at a stated height), with the figures as adjustable parameters (basis "stated by the model"), and list every stated assumption in the panel under "What the flat model states".
- Where no geometry is stated, the panel says so in one plain sentence ("The flat model's sources give no size or path for the shadow, so none is drawn"), and the view shows only what can be computed from what the model does state: **the positions of the model's local Sun and Moon at the published contact times** (azimuth, altitude, and the Sun-Moon angle) for each observer, using `flatSunView` and `flatMoonView` as in Demos 2 and 3.
- No commentary, no comparison sentences, no "but". The "What cameras record" photos stand on their own.
- The inset row in flat mode shows the Moon as `flatMoonView` places it (the Demo 3 flat Moon, same defaults), with no shadow circle unless a stated geometry yields one.

#### 6.8.8 Readouts

Stage (penumbral, partial, total), local time per observer, Moon altitude per observer, **umbra width in Moon diameters (the umbra's diameter divided by the Moon's diameter, 2.73 at 2025-09-07; it equals the umbra radius divided by the Moon radius; 2.62 to 2.75 over the Moon's distance range)**, umbral and penumbral magnitude, duration of totality (`U3 − U2`: 1 h 22 m 06 s for 2025-09-07 per NASA, 1 h 21 m 23 s computed at k = 1.01), the computed contact times beside NASA's, and for each observer "eclipse seen from moonrise / to moonset" when the Moon is below the horizon at P1 or P4.

#### 6.8.9 Tasks and acceptance

| ID | Task | Owner | Done when |
|---|---|---|---|
| K6a | `src/core/eclipse.ts`: `shadowAt(epochMs, {enlargement})` (axis, `a`, `ρ`, radii, magnitudes, stage), `contacts(approxMs, params)` (bisection, as in the script), `shadowOnMoon(obs, epochMs)` (centre and radii in Moon radii in the `moonView` frame), pure and tested | Karan | Contacts for the catalogued eclipses within ±1 min of NASA at k = 1.01 (6.8.1 table is the reference); the shadow circle's centre matches an independent computation to 0.01 Moon radii |
| K6b | Catalogue subset JSON (NASA, source and date read each); photos (open licences, stated place and time); selenelion presets precomputed per eclipse with the numbers of 6.8.6 | Karan | Every figure cited; no memory figures |
| K6c | Flat-model primary sources and the `methods.ts` block; the "states nothing" sentences | Karan | Each claim has a source; nothing unsourced |
| U6a | `src/demos/lunar-eclipse/`: module, outside view cones (6.8.3), Earth highlight uniform, observers and inset row (6.8.4), timeline chips, selenelion panel, flat mode (6.8.7) | Rohan or Vikram, after Demo 5 | Section 6.8 behaviours demonstrable end to end |
| U6b | Panel and inset-row layout (desktop, tablet, phone) | Aditya | Design handed over |
| Q6 | Test plan and an independent oracle: contact times and the Moon's altitude per observer against JPL Horizons; the Cape selenelion cluster | Siddharth | PASS or HOLD with numbers |
| S6 | Licence and tone check | Kabir | Reviewed |

Acceptance, in addition to the per-task rows: (1) at the default, the same stage is shown at all observers at all times; (2) the inset's shadow circle radius divided by the Moon's radius equals `r_u / Rm` from core to 0.1%; (3) the true-scale animation returns to the exact starting pose; (4) switching to the flat model never shows a shadow unless the sources state one; (5) other demos are unchanged (the `uMoonRegion` flag defaults off).

### 6.9 A sense of scale (Demo 7, working title)

**Idea (Kyle, via Arjun).** A guided tour of side-view frames, each centred on one object at true size, standing on an Earth with no hills. A straight **level line** (the flat model's level surface) and the **globe's curve** are drawn together, touching at the object's foot. At every step the picture zooms out so the object fills about the same share of the screen, and the gap between line and curve changes with it: too small to see at human scale, plain at orbital scale. Very little else: one **step slider** (plus Previous and Next, the arrow keys, and "Play tour"). No commentary. The two lines are labelled "level line (flat model)" and "globe surface (R = 6,371 km)", and every other statement is a number or a cited fact. New files: `src/core/scale.ts` (Karan: the maths and the step data; the module may not do its own arithmetic) and `src/demos/sense-of-scale/` (the module, one full-stage 2D canvas in the overlay root, `usesLocation: false`, outside view only, the 3D main pass off through `setMainPassEnabled`, as Over the horizon does).

#### 6.9.1 One number drives everything

The whole picture is a pure function of one real number **p**, from 0 to N − 1 (N steps, 17 with the optional last one). A slider drag sets p directly. Previous, Next and the arrow keys animate p to the next whole number with an ease-in-out; "Play tour" animates p through the steps with a pause on each whole number. Nothing else is stored, so scrubbing, stepping and the tour can never disagree, there is no animation state to get stuck in, and a test can call `frameAt(p, steps)` and compare numbers.

- **Between steps (p = i + t, 0 to 1):** frame height Hm = exp((1 − t) ln Ha + t ln Hb) (log zoom: equal ratios take equal time). The camera centre follows the zoom linearly in size: u = (Hm − Ha) / (Hb − Ha), cy = cya + (cyb − cya) u, cx = 0. Because the "foot stays on screen" condition (|cy| is at most 0.45 Hm) is linear in (Hm, cy), the interpolation of two frames that satisfy it satisfies it everywhere between them. Interpolating cy linearly in t instead puts the foot off the screen for the big jumps, as the arithmetic shows (a 100 times zoom, t = 0.3: offset 15 Ha against a half height of 2 Ha).
- **Step animation length:** 0.8 s + 0.18 s per unit of |ln(Hb / Ha)|, at most 2.8 s, with a smoothstep ease. Tour: the same move, then a hold of 5 s, then the next. Reduced motion: no travel, a 0.25 s cross-fade between whole steps, and the tour holds 7 s.
- **Slider:** 0 to N − 1, step 0.01 (a fine scrub), the keyboard moves by whole steps; `aria-valuetext` "Step 9 of 17: airliner at cruise, 10.7 km". Previous and Next are buttons (disabled at the ends); the card is a polite live region that updates only when a whole step is reached (or the drag stops), not on every move.
- The link may carry `#step=9` (a number from 1 to N) to open on a step; the demo writes it when the step settles, so a step can be shared. No other state is remembered.

#### 6.9.2 The frame

Every step is **extent** [lo, hi] in metres above sea level: an object standing on the ground is [0, height]; an object at altitude (an airliner, the ISS) is [0, altitude + its own height]; the Mariana Trench is [−10,935 m, 0] (the trench alone, as built: a frame 21.87 km high, an edge drop of 29.7 m; the card carries the comparison with Everest, "2.09 km deeper than Mount Everest is high"). The frame is built by two rules.

1. **The object fills a set share of the picture's height, per layout** (Aditya's `docs/design/demo-scale.html`, `gen/scale.py` LAYOUTS; `scaleFacts(id, { aspect, fill, k })` already takes both): desktop, a 1,064 × 632 px drawing area with the object 400 px high (aspect 1.684, fill 0.633); tablet, 820 × 514 with 360 px (1.595, 0.700); phone, 390 × 394 with 210 px (0.990, 0.533). So Hm = (hi − lo) / fill, Wm = aspect × Hm, cy = (hi + lo) / 2. Karan's table at fill 0.5 and 16:9 was a stand-in; the oracle passes `aspect` and `fill` per layout.
2. **A cited width may widen the frame, a drawn one may not.** Where the step has a cited width (the car's and the bus's length, the United States' arc, the two bodies), the frame is made wide enough that the object takes at most 0.86 of the width (Wm at least width / 0.86). Where the shape's width is only the art's (Everest's base, the tree, the towers), the frame does not change: the shape may run off the edges, as a mountain does. So the card's figures depend on cited numbers and the layout, never on a drawing.
3. **The card states what it refers to.** It says "in this picture, W km wide", so the figure is the picture's own, and it is the same for the same layout everywhere. (This replaces the draft's fixed 16:9 frame, D52.) On a taller stage the picture is the layout's drawing area; on a wider one the lines and curve continue to the stage edges (the same maths) with small ticks at the drawing area's edges.

The ground and the sea are not drawn as fills. There is no terrain: the Earth is the level line and the curve, nothing else.

**The curve in double precision, without cancellation.** The globe surface, in metres, with the foot at the origin and y up: for an angle θ from the foot, the point is (R sin θ, −R (1 − cos θ)) with 1 − cos θ written 2 sin²(θ/2). The drop at distance x along the tangent is the stable form `x² / (R + sqrt(R² − x²))`, not `R − sqrt(R² − x²)` (which loses every digit at human scale: at x = 2.6 m the drop is 5.3e-7 m and R² has no digits that small). The polyline is sampled in θ (not in x), 257 points across the visible θ range, so the same code draws a 5 m frame, a 1,000 km frame and the whole circle (θ from −π to π once half the frame width exceeds R). Everything is converted to pixels last, `(y − cy) × s` with s = pixels per metre, so the large offsets cancel at full double precision (the worst case, the whole Earth, has |cy| of 6.4 million metres against a pixel of 30 km: no problem).

**Where the lines stop being invisible (k = 0, a 1,080 px high frame, Karan's cited figures in `docs/SCALE-DATA.md`).** The drop at the frame's edge: under 0.001 px for the person, about 0.1 px at Burj Khalifa, 1.2 px at Everest, 1.4 px for the airliner, 13 px at the Kármán line, 54 px at the ISS (40.3 km). On the desktop layout (object 400 px high, picture 1,064 px wide) the same drop is about 0.5 px at Everest and about 22 px at the ISS. So the curve is under about a pixel until Everest and the card gives the true number; nothing is exaggerated, and there is no "exaggeration" control (Over the horizon has one because its strips need it; this demo's point is that nothing is magnified). An optional line on the card, "Gap at the edge of the picture: 0.0001 px", says so.

**Steps 15 to 17 (no object height).**
- **15, the width of the contiguous United States:** an arc along the surface, 2,892 statute miles = 4,654 km (USGS, West Quoddy Head to Point Arena, computed to mean sea level), drawn **on the curve**, with a bracket, beside the straight chord between its ends. The arc fills 0.5 of the frame width: a 9,103 km wide, 5,120 km high frame; the curve's drop at the frame edge is 1,913 km (37% of the frame height); the chord is 103 km shorter than the arc and passes 420 km below the surface at its middle (all computed in `scale.ts`; the card shows them). The outline of the country is Aditya's drawing (a public-domain outline needs its own source line).
- **16, the whole Earth with the Moon at true size:** the Earth's circle and the Moon's circle (diameter 3,474.8 km (two radii of 1,737.4 km, shown as 3,475 km), Moon-face's own constant) side by side, the level line as a tangent at the foot; the two diameters together (16,217 km) fill 0.5 of the frame width (a 32,434 km wide frame at fill 0.5; on the desktop layout the same rule at 0.86 of the width makes the frame 18,857 km wide and the Moon about 196 px across). They are drawn touching-distance apart with a visible break mark, and the label says "gap not to scale"; the real distance is the next step.
- **17 (optional, last):** the Moon at its true average distance: Earth and Moon discs and a scale bar, 384,400 km centre to centre (the average only; the sentence says "measured centre to centre"), the distance plus both radii fills 0.5 of the frame width (785,017 km): the Earth is about 31 px and the Moon 8 px on a 1,920 px wide frame. No level line, no curve (there is no horizon at this scale), and the card says so. Arjun decides whether it ships (D55).

#### 6.9.3 The card (all figures computed in `src/core/scale.ts` from `horizon.ts`)

For each step, from the top of the object (for an altitude object, the altitude; for the trench, the sea surface, which is height 0):

| Figure | Formula (k = 0, R = 6,371.0088 km, `HORIZON_EARTH_RADIUS_KM`) | Core function |
|---|---|---|
| Height | the cited figure, with its source | step data |
| Distance to the horizon (along the surface, as Over the horizon draws it; the straight sight line sqrt(h (2 R + h)) is also computed) | R acos(R / (R + h)) | `horizonArcM`, `horizonSightM` in `scale.ts` |
| Horizon dip | acos(R / (R + h)) | `horizonDip(h)` |
| Drop of the curve at the frame's edge (distance W/2 from the foot) | x² / (R + sqrt(R² − x²)) | `dropAtM` / `dropAtEdgeM` (`scale.ts`; "curve turns past vertical" once W/2 reaches R) |
| The same in screen pixels | edge drop × pixels per metre (a live readout, the one number that depends on the screen) | the module |
| One fact | a sentence with a cited number (Karan) | step data |

The Everest card checks against Arjun's brief: 336 km, dip 3.02°; the airliner (10,668 m): 368 km along the surface (369 km sight line), dip 3.31°. The trench card shows its depth against Everest's height ("deeper than Everest is high": 10,935 m against 8,849 m), the horizon from sea level (0), and no dip. **Refraction is one optional line**, a switch "Include standard refraction (k = 1/7)" that is off by default: it changes only the distance and the dip (the same `horizonDistance(h, k)` and `horizonDip(h, k)`, with the card saying "light bending along the path; Over the horizon explains it"); the drawn sight line stays the geometric one.

The units setting (km or miles) applies to every distance; heights keep their metres (feet in brackets for the airliner, Concorde and the jump, because the cited figures are in feet).

#### 6.9.4 Drawing, layer by layer

1. **Background and the frame ticks** (opaque, so the demo clears whatever sits below).
2. **The gap between the two lines**, shaded faintly in one neutral colour (not a model colour) so that the difference is the thing the eye sees; its label is "gap" with the edge value. At steps where the gap is under a pixel nothing is drawn.
3. **The level line** (1.5 px, solid, the flat model's colour) across the whole stage, labelled "level line (flat model)", and **the curve** (the globe model's colour, 3 px, translucent, drawn beneath the line) labelled "globe surface (R = 6,371 km)". Where they coincide both stay visible: the line is the thin one on top of the thicker translucent curve. The two labels sit at the right end, one above and one below, with at least 20 px between them (the label layout: place each wanted label, then push them apart vertically in order, never past the frame; labels are 12 px or more on phones, 13 px on desktop).
4. **Ghosts:** for comparison, the earlier steps' objects whose on-screen height is at least 14 px and at most the frame height are drawn at 18% opacity, largest first, each shifted left by 4% of the frame width more than the one before, with a 12 px label each. (So at Everest, Burj Khalifa and the Eiffel Tower stand beside it, small; at the trench, Everest stands above the line.) Ghosts are for scale only and carry no figures.
5. **The object:** the silhouette (Aditya, original art; one closed path per object in a unit box, scaled to the object's cited width and height; where only a height is cited the silhouette is stylised and the Methods says "only the height is a measurement"), standing on the foot. A **marker ring** (a 14 px circle, a dashed vertical altitude rule from the line to the object, and the label) is added when the silhouette is under 14 px high, as for the airliner (a 70 m object in a 17 km frame, 3 px), the Concorde, the jump and the ISS. The ring is the only exaggeration on the screen and it is a marker, not the object.
6. **The sight line:** a thin dashed line from the object's top, sloping down by the dip angle, to the right edge, labelled "to the horizon: 368.8 km →" with its dip angle (the card says the same, so the picture can be read without the card). It meets the curve at the horizon, which is off the frame for every step up to the ISS (the horizon is 368 km away in a 31 km wide frame); the label's arrow says so. For the trench step (no height above the sea) there is no sight line.
7. **The trench** is drawn as a depth rule (a vertical bar from the line down to −10,935 m, with ticks at 0 and the bottom, and its label), not a shape: no profile of the trench is cited, so none is drawn. The label reads "Challenger Deep, 10,935 m below sea level (about 10.9 km)".
8. **Step 16 and 17 extras:** the Earth's centre (a small plus, "centre of the globe"), the circle's label "globe surface (R = 6,371 km)", the Moon's label "Moon, 3,474 km across", the 17 scale bar.
9. **Text sizes:** nothing under 12 px; on phones the card is below the picture, the label font does not shrink with the zoom.

Canvas size is CSS size times device pixel ratio (at most 2); the demo redraws only when p, the size, the units or the refraction switch change (not every frame), plus every frame during a move. Cost: about 300 path points and a handful of silhouettes, negligible.

#### 6.9.5 Contract for Karan (`src/core/scale.ts`, `ScaleStep`)

**As built (Karan, `origin/scale` 904421d, `docs/SCALE-DATA.md`):** `SCALE_STEPS` (16 plus the optional distance frame), `scaleFacts(id, { aspect, fill, k })`, `frameFor`, `interpolateFrameHeightM` (the log zoom), `dropAtM`, `dropPixels`, `spanScreenWidthM`; the names differ from the draft below, the shapes are the same. Facts are a template plus quantities, so the units switch formats them. Differences from this design, all accepted: fill 0.5, no house step (a 4.42 m double-decker bus stands in, since no primary page gives a house height), the Statue of Liberty before the tree (115.5 m), the car (1.435 m) lower than the person so the first move is a slight zoom in, the trench alone in its frame and before Concorde, the ISS at NASA's 250 miles (402.3 km), the Kármán line 100 km with the 80 km disagreement listed.


```
interface ScaleStep {
  id: string; label: string;          // "airliner at cruise"
  kind: "stands" | "altitude" | "depth" | "arc" | "earth-moon" | "earth-moon-distance";
  extentM: [number, number];          // [lo, hi] above sea level, metres (see 6.9.2)
  heightM: number;                    // the cited figure the card shows (altitude for an altitude object)
  widthM?: number;                    // the object's cited width for the silhouette, if cited
  objectHeightM?: number;             // an altitude object's own height (airliner about 17 m), if cited
  silhouetteId: string;
  fact: { text: string; sourceIds: string[] };
  sourceIds: string[];                // the height's sources (with the dates they were read)
}
export const SCALE_STEPS: readonly ScaleStep[];
export function frameAt(p: number, steps = SCALE_STEPS): { hm: number; wm: number; cyM: number; stepIndex: number; t: number };
export const edgeDropM: (xM: number) => number;     // the stable form above
export function stepFigures(step, refractionK = 0): { heightM; horizonKm; dipDeg; edgeXKm; edgeDropM; frameHm; frameWm };
```
Rules the tests enforce: the extents are non-decreasing in frame height from step to step (a tour that zooms in for one step is wrong; as built the one exception is the first move, the person (1.75 m) to the car (1.435 m), a slight zoom in that is accepted and tested as the only one; the order is person, car, bus, Statue of Liberty, tallest tree, Eiffel Tower, Burj Khalifa, Everest, airliner, trench, Concorde, the jump, the Kármán line, the ISS, the United States, the Earth and Moon, the Moon's distance); `frameAt` is continuous and the foot is in the frame at every p in 0..N−1 on a fine grid; `edgeDropM` agrees with the exact `R − sqrt(R² − x²)` in high precision (Python `decimal`) to 1e-9 relative for x from 1 m to 3,000 km; horizon and dip agree with `horizon.ts` and with an independent calculation; every step's heights, widths and facts carry a source that was read, with the date. The Methods block: each size (measured, cited), the three formulas, the frame rules (ours: 16:9, fill 0.5), "the level line is the flat model's level surface; the Earth is drawn without hills", the refraction line, and the limits (silhouettes are stylised, the trench has no profile, the arc width's definition).

#### 6.9.6 Tasks and acceptance

| ID | Task | Owner | Done when |
|---|---|---|---|
| K7a | `scale.ts`: steps, cited sizes and facts, `frameAt`, `edgeDropM`, `stepFigures`, tests (monotone frames, foot in frame, stable drop, oracle values) | Karan | Every step cited; tests pass |
| K7b | `methods.ts` for the demo and its sources (13 to 17 new ids) | Karan | The page builds; every claim has a source |
| U7a | `src/demos/sense-of-scale/`: module, canvas drawing 6.9.4, slider, buttons, keys, tour, reduced motion, `#step`, the registry entry as "soon" until usable | Vikram or Rohan (after Wilson mode is live) | The acceptance below |
| U7b | Layout: stage, slider and card at desktop, tablet and phone (the 16:9 frame letterboxed); the type scale and the line and curve styles | Aditya | Design handed over |
| U7c | The 17 silhouettes (original art, no brand marks, a unit-box closed path each) | Aditya | Licence check passed |
| Q7 | Test plan and an independent oracle: for every step the extent, frame, edge drop, horizon and dip, at several p | Siddharth | Passes against `scale.ts` and the page |
| S7 | Art and licences; tone check ("level line (flat model)" and "globe surface" only, no judgement) | Kabir | Reviewed |

**Acceptance:** (1) for every step the card's horizon distance and dip agree with Over the horizon's readout for the same height (Everest 335.9 km and 3.02°, airliner 368.8 km and 3.31°); (2) on a 1,080 px high stage the edge drop in pixels is under 0.2 px up to Burj Khalifa, about 1.2 px at Everest and about 54 px for the ISS; (3) stepping Previous and Next from any step and back returns to exactly the same frame (a test on `frameAt`); (4) scrubbing the slider is continuous (no jump in the picture between neighbouring p); (5) the foot is visible at every p; (6) with reduced motion there is no travel; (7) at 375 px wide the card is below the picture and nothing is under 12 px; (8) the wording is exactly as above and no sentence judges a model; (9) the other demos still draw after this one (main pass off and back on); (10) no network call.

**Decided as built:** the list order (D53) and what the United States step measures (D55: the 4,654 km arc, USGS). **Still Arjun's:** whether the optional step 17 ships.

### 6.10 The disc scale: one shared setting (Kyle's request; D56 to D59)

**Why.** No flat-model source publishes the disc's scale (how many km of the disc stand for a degree), so it has to be a stated, adjustable assumption. Until now only Flights had it (its own "matching latitude", `stage.setDiscScale`); every other module drew the disc at k = 1 (the standard azimuthal-equidistant map, true meridian distances, a 20,015 km radius) without saying it was a choice. This section makes it ONE setting used by every module that draws the disc: Star trails, Sunrise and sunset, Moon face, Flights, Lunar eclipse and the title screen. The globe model never reads it.

#### 6.10.1 Definition (unchanged maths, moved to `src/core/disc-scale.ts`)

The user picks the **match latitude** phi0: the latitude at which the disc's east-west distances equal the globe's. With c0 = 90 deg - phi0 (radians), **k = sin(c0) / c0**. A point at colatitude c (radians) is at disc radius k c (scene units, 1 unit = 6,371.0088 km); meridian (north-south) distances on the disc are k times the true ones. Range -75 to 90 (D24: k stays above 0.0899). **Default 0 (the Equator, k = 2/pi), Kyle's choice (D58).** Flights has always drawn this map, so it is unchanged; the other flat screens used k = 1 (the North Pole map) until this setting, so their flat numbers differ from before at the default. 90 (k = 1) stays one click away.

| Match latitude | k | Disc radius (k pi R) | Equator ring on the disc (globe: 40,030 km) | Lit circle (D57: 14,153 km x k) |
|---|---|---|---|---|
| 90 N (preset "North Pole"; the map before this setting) | 1 | 20,015 km | 62,879 km | 14,153 km |
| 45 N | 0.9003 | 18,020 km | 56,611 km | 12,742 km |
| 0 (preset "Equator"; the default) | 2/pi = 0.6366 | 12,742 km | 40,030 km | 9,010 km |
| 45 S | 0.3001 | 6,007 km | 18,870 km | 4,247 km |
| 75 S (the limit) | 0.0899 | 1,799 km | 5,651 km | 1,272 km |

(Computed with `disc-scale.ts`, checked by a separate calculation.) **Rule for stated figures: only the map scales.** Heights and sizes the model states in km stay in km: the Sun 4,828 km up and 51.5 km across, the Moon's height and size, the dome's 5,000 km apex, the lit-circle figure aside (D57). The result is that a smaller k brings every body closer to the observer horizontally, so elevations go up; that is the model's own consequence of the choice, and the readout says so.

#### 6.10.2 Where k lives (D56)

- **Persisted:** `Settings.matchLatDeg: number | null` in `parallax:settings:v1` (src/app/settings.ts), the same pattern as `lensFovDeg`. `null` = never chosen, which means the shared default, the Equator (D58). The key stays `v1` and the field is optional on read: an old blob without it parses to `null`, an out-of-range or non-number value parses to `null` (a test with the old shape). "Reset settings" sets it back to `null`.
- **Live:** `state.flat.matchLatDeg?: number` (`FlatParams`, optional, the resolved value; undefined behaves as 90). `main.ts` seeds it from settings and mirrors changes both ways exactly as it does for the lens; nothing else writes `settings.matchLatDeg`.
- **Resolved in one place:** `flatK(params)` in `core/disc-scale.ts` = `params.discK` if present (the engine's eased value, below), else `matchScale(clamp(matchLatDeg))`, else exactly 1. **No other file computes k.**
- **Link:** the Flights `?match=` link parameter keeps working and, like `?lens=`, sets the live value for that visit only; it is not saved.
- **Eased value:** when k changes the Earth eases to it over about 0.5 s (existing `Stage.setDiscScale`). The sky must move with the ground, so the engine exposes `stage.flatNow(): FlatParams` = `{ ...state.flat, discK: stage.discScale }` and every module passes THAT to the core while it draws. A module that caches core results per frame must treat `discK` as an input.

#### 6.10.3 Core: how every flat function takes k (Karan)

`disc-scale.ts` (done, with `tests/shared-disc-scale.test.ts`, 12 tests): `matchScale`, `matchLatForScale`, `flatK`, `discPointK(lat, lon, k)` (replaces `geo.discPoint` in flat maths), `surfaceFrameK(lat, lon, k)` (the observer's origin scales, the east/north/up directions do not, because the scaling is radial), `lightRadiusScene(params)`, `domeHeightScene(rho, params)` (the rim is at k pi, so the dome falls to 0 there), `discScaleReadout(matchLat, place)` (the figures the control prints), `DISC_SCALE_PRESETS`, `clampMatchLat`. `core/flights.ts` re-exports the matching-circle functions it used to define, so no import changed. `FlatParams` gains optional `matchLatDeg` and `discK`; every existing caller keeps compiling and keeps today's numbers.

To change (Karan): `core/flat.ts` (`flatSunPosition`, `flatSunViewFor`, `flatLightDay` / the lit test, `flatStarPosition`, `flatStarView`, `flatAxisView`, `lookAt`, `flatDomeHeight`, `flatSunSizeRange`), `core/moon.ts` (`flatMoonPosition`, `flatMoonViewFor`, `lockedBodyAxes`, `flatMoonLockAxesAt`, every `discPoint`), `core/lunar-eclipse.ts` flat maths, `core/moon-scale.ts`, and the Methods text. The rule in each: replace `discPoint(lat, lon)` with `discPointK(lat, lon, k)`, `surfaceFrame(lat, lon, 1)` with `surfaceFrameK(lat, lon, k)`, any rim or dome radius PI with `PI * k`, and the lit radius with `lightRadiusScene`; heights stay as they are. **Acceptance (Siddharth's oracle takes the same):** (1) with `matchLatDeg` unset or 90, every existing flat golden passes unchanged, to the last digit (a test over star, sun, moon and eclipse functions at 5 places and 5 times); (2) at k = 2/pi the equator's disc ring is 40,030 km and an east-west hop along the equator equals the globe's; (3) at 45 N and 45 S: an independent calculation (own azimuthal-equidistant maths, own elevation maths) agrees with each function to 1e-9; (4) the 12 h equator day holds at every k (D57).

#### 6.10.4 Engine and screens (Rohan)

- The stage reads k from state: one subscription to `state.flat.matchLatDeg` calls `setDiscScale(matchScale(...))`. No module calls `setDiscScale` itself (Flights' calls are removed).
- Everything the stage draws at scale: the Earth shader (done in Demo 4), picking and hit tests (done), the camera's framing (done), plus what Demo 4 did not need: the lit circle uniform (`uFlat.y` = `lightRadiusScene`), the star dome (apex and rim, `uFlat.z`, rim at k pi), the sky layers, the labels, the observer pin and every place marker (`surfacePointK`).
- **One shared control** from `shared.ts` (`discScaleControl(state, core)`), included first in every flat-capable demo's "Model parameters" section (it is built into `flatParametersSection`; Moon face, Flights and Lunar eclipse, which build their own panels, add it the same way), and mirrored in the Settings sheet's View group. Two-way: the panel, the sheet and Flights all read and write `state.flat.matchLatDeg`; the Flights slider becomes this control (its own "Matching latitude" row, "Back to the equator" button and `matchLat` variable go).

#### 6.10.5 The control (Aditya's design; wording neutral, labelled as an assumption)

A slider by latitude, -75 to 90 with the four preset ticks (North Pole, 45 N, Equator, 45 S), a one-click reset (back to the Equator, D58), and readouts from `discScaleReadout`: "Disc radius 20,015 km", "Equator ring 62,879 km (globe 40,030 km)", "East-west x0.90 at your place" and "Lit circle 12,742 km on this disc". Neutral line: "No flat-model source gives the disc's scale, so it is an assumption you can change." Units follow Settings > Units.

#### 6.10.6 Decisions

- **D56. The shared scale is the match latitude, stored in Settings as `matchLatDeg: number | null` and mirrored into `state.flat.matchLatDeg`; k is computed only by `flatK`.** One number, no hidden second copy; it persists like the lens and syncs panel and sheet through the store.
- **D57. The lit circle is rescaled with k (14,153 km x k), recommended over keeping 14,153 km.** Its 14,153 km is derived on the k = 1 map from the 12 h equator day (D3): the sun and an equatorial place both circle the centre, a quarter turn apart, a chord of sqrt(2) k (pi/2) R. At k = 2/pi that is 9,010 km. If the km figure were kept, the equator's ring (diameter 12,742 km) would sit entirely inside a 14,153 km lit circle and the equator would never have night, so the setting would break Sunrise and sunset. The Lit circle slider keeps its km range (6,000 to 20,000 km) and means "at the North Pole scale"; the panel prints the radius on this disc beside it. Option: keep the km and let k < 1 change the day length (not recommended).
- **D58 (decided by Kyle, 2026-12-21). One default everywhere: the Equator (k = 2/pi).** Until a visitor moves the control, every flat screen draws the equator-matched disc (the equator ring is the globe's 40,030 km), and Reset returns to it. Options considered: the North Pole everywhere (k = 1, the map before this setting, but it moved Flights' numbers) and per-screen defaults (Flights at the equator, the rest at the pole, which made the same visitor see two scales). Consequences: Flights is unchanged; Star trails, Sunrise and sunset, the Moon and the eclipse flat numbers differ from the pre-setting live site at the default (they are checked against an independent calculation at k = 2/pi, not against live); the core still treats a `FlatParams` with no `matchLatDeg` as k = 1 bit for bit (the golden tests), the app always sets the field. The per-screen default mechanism (`meta.defaultMatchLatDeg`) stays in the shell but no screen uses it. The control's "changed" mark and the model pill's tag appear when the value is not the Equator.
- **D59. The engine's eased scale is passed to the core as `discK`, and modules draw with `stage.flatNow()`.** Sun, stars, Moon and markers then move with the ground during the 0.5 s ease; without it they jump to the new k while the Earth is still easing.

### 6.11 The flat-model selector: four flat maps behind one interface (Kyle-approved plan; D60 to D73)

**Round 1 build (2026-12-21):** registry and projections are in `src/core/flat-models.ts` (`FLAT_MODELS`, `flatModelOf`, `flatScale`, `planePoint`, `toPlane`/`fromPlane`/`frame`/`extent`/`bounds`/`meshCuts`; tests/flat-models.test.ts: monopole equals `discPointK` to the last digit, every map inverts itself, frames are right-handed and equal the numerical derivatives of `toPlane`, bi-polar discs touch at 90 E on the equator, rectangle widths); `FlatParams.model`, `Settings.flatModel` (old blobs parse to the monopole). Next: Karan's `flat-paths.ts` (`MapPath` is defined), Rohan's mesh target attribute and selector, Flights on every model.

**Status:** design note, updated with Karan's research (`docs/FLAT-MODELS-RESEARCH.md`, da63990: every quote checked by script, read 2026-12-21). **Do not build until the disc scale (6.10) has shipped**; it builds directly on it. What each source states is in his matrix (section 5 there); this note fixes the shape of the code and where his facts plug in. Nothing here says a map is right or wrong. Research headlines that shaped the design: the Pac-Man theory is Darren Nesbit's (reported April 2018, secondhand) but his own shape is a **diamond**, so the periodic rectangle is **our what-if**; bi-polar has a 1918 primary source (two circles touching at the equator, **stars stated**, Sun only half-stated); the infinite plane has one primary sentence, everything else is a what-if.

**What it is.** One shared setting, "Flat model", chooses which flat map the flat side of every module uses: (1) **Monopole disc** (azimuthal equidistant about the north pole, today's map, the default), (2) **Bi-polar** (two centres, a north and a south), (3) **"Pac-Man" periodic rectangle** (equirectangular with east-west wraparound; what happens at the top and bottom is decided from the source), (4) **Infinite plane** (the monopole's known region with no rim or ice wall; the plane continues). Ferguson's 1893 "Square and Stationary" map and the "no map" stance are **Methods page entries only** (an image if openly licensed, plus a short neutral description): they are not selectable and need no code beyond a Methods block. The globe model never reads the setting.

**Kyle's rule for what a model's flat side may show.** Where a model's source never states how the Sun, Moon or stars move, the module shows a clearly labelled **"What if"** construction only if one sensible one exists (like the Moon's face lock, D49), otherwise **"This model doesn't say"** in place of the flat prediction. Our construction is never presented as the model's claim. This is a property of (model x module), so it is data, not scattered `if`s (6.11.4).

#### 6.11.1 The model registry (core, `src/core/flat-models.ts`, Karan)

```ts
export type FlatModelId = "monopole" | "bipolar" | "periodic" | "plane";
export interface Plane { x: number; z: number; sheet: 0 | 1 }          // scene units (1 = EARTH_RADIUS_KM); sheet is 0 except on the bi-polar map's second centre
export interface FlatModel {
  id: FlatModelId; label: string; shortLabel: string;
  sourceClaims: string[];                                              // claim ids in core/sources.ts: every map statement the Methods page prints
  extent: { kind: "disc" | "two-discs" | "strip" | "open"; ... };      // for framing, the rim or ice wall, and picking
  defaultMatchLatDeg: number;                                          // the Equator (0) for all four maps (D58; the rectangle could not use 90, cos 90 is 0)
  scaleOf(matchLatDeg: number): number;                                // the map's scale s from the shared match latitude (D62)
  toPlane(lat: number, lon: number, s: number): Plane;                 // where a ground point is on the flat map
  fromPlane(p: Plane, s: number): LatLon | null;                       // null outside the map
  frame(lat: number, lon: number, s: number): SurfaceFrame;            // origin on the plane, east / north / up there (the observer's local axes)
  distanceKm(a: LatLon, b: LatLon, s: number): number | null;          // the straight line the model draws; null = "the model doesn't say"
  path(a: LatLon, b: LatLon, s: number, n?: number): MapPath | null;   // the line as polylines (below)
  trace(points: LatLon[], s: number): MapPath;                         // any ground path drawn on this map (a great circle for the traced figures)
  meshCuts: { lon?: number; lat?: number }[];                          // where the grid must be cut (duplicate vertices): the Pac-Man seam, the bi-polar equator
}
export interface MapPath { segments: Plane[][]; km: number; wraps: number; note?: string }   // several segments where the line leaves one edge and re-enters at the other
```

- `monopole.toPlane` is exactly `discPointK` (6.10): the existing golden tests keep passing unchanged. `plane` uses the same maths and differs only in `extent` (no rim: an "open" extent with the known region drawn and the continuation faded) and in what the sources say (Methods and the matrix).
- **Periodic:** x = s R (lon in radians) with s = cos(match latitude) (the standard parallel: east-west distances are the globe's at that latitude), z = R (90 - lat in radians) (north-south true). Wraparound: `distanceKm` and `path` take the shortest of the straight lines to the east-west copies of the target (dx = -W, 0, +W, W = 2 pi s R), and `path` returns two segments with `wraps: 1` when the shortest line crosses the seam. **Decided from the research (D65):** east-west periodic only; the top and bottom edges are the poles, **hard edges, no wrap**, and a line never leaves through them. No source draws a rectangle or says anything about the top and bottom (Nesbit's own shape is a diamond with the poles in opposite corners), so the whole map is labelled **"What if: periodic rectangle (Nesbit's own shape is a diamond)"** and the Methods text says "as reported". The construction does not claim the poles are corners.
- **Bi-polar:** two azimuthal-equidistant discs, one about each pole, each from its pole out to the equator, **touching at one point on the equator** (the 1918 Fig. 25 has two circles touching at one point; the wiki says the layout "is unknown"). The layout is therefore **our what-if** (chip "What if: two-disc layout"), though the two centres are the sources'. A line **between the halves is not stated**: `distanceKm` and `path` return `null` and the module says "This model doesn't say"; within one half the maths is the monopole's (a what-if, same chip). `sheet` is 0 for the northern disc and 1 for the southern.
- **Infinite plane:** the monopole's map for the known region with **no rim** and a faded, labelled continuation; a straight line between two places on the known region stays inside it (the disc is convex), so Flights gives exactly the monopole's numbers. Everything except the one sentence "sits on an infinite plane, with the sun moving overhead" is a what-if.
- All maps share `fromPlane` for picking (the pointer's ray hits the plane y = 0 at the same height; `engine/picking.pickDisc` dispatches to it) and `frame` for the observer's axes (6.10's `surfaceFrameK` becomes the monopole's frame; the periodic map's frame is constant: east +x, north -z, up +y).

#### 6.11.2 The setting (D60)

`Settings.flatModel: "monopole" | "bipolar" | "periodic" | "plane"`, default `"monopole"`, in `parallax:settings:v1` (an unknown or missing value parses to `"monopole"`; old blobs keep working), mirrored into `FlatParams.model?: FlatModelId` (optional; undefined = monopole) exactly as `matchLatDeg` is (6.10.2). The core resolves it in one place, `flatModelOf(params)`, next to `flatK`. The Flights `?match=` style link gets a `?model=` twin (visit-only, not saved). Settings sheet View group: a "Flat model" row (Aditya's selector). Every flat-capable module shows the selector in its Model parameters, two-way synced.

#### 6.11.3 The scale on each map (D62)

The shared setting stays the **match latitude** phi0 ("where the flat map's east-west distances equal the globe's"); each map turns it into its own scale with `scaleOf`: the monopole, the plane and each bi-polar half use k = sin(c0) / c0 (6.10); the periodic map uses s = cos(phi0). The control's presets and readouts use the active map's own words ("Disc radius ..." on disc maps, "Map width ..." on the rectangle, whose width is 2 pi s R). Kyle's D58 choice of one default, **the Equator, works for all four maps** (the rectangle's scale there is cos 0 = 1: 40,030 km wide, 20,015 km deep), so `defaultMatchLatDeg` is 0 on every model and the precedence stays "the user's value, else the Equator". The rectangle at a match latitude of 90 would be no map (cos 90 = 0), so its match latitude is limited to 75 degrees either side (cos 75 = 0.259, a map 10,360 km wide at the limit): a stored value beyond that, say 90 N chosen on a disc map, is held at 75, and the control's slider stops there on this map. The eased scale the engine passes to the core (`discK`, D59) is the same `s`, so nothing about the easing changes.

#### 6.11.4 What each module may show: the support matrix (D63)

`flatSupport(model, moduleId, body)` in core (body: `map`, `distances`, `sun`, `moon`, `stars`, `lit-area`, `face`, `shadow`) returns one of:
- `{ status: "stated", claims: [...] }`: the source gives the rule; the module shows the flat prediction as it does now.
- `{ status: "what-if", label, rule: id }`: no source gives it but one sensible construction exists; the module shows the prediction **with a persistent chip "What if: <label>"** and the Methods block says no source states it (the Moon face lock's wording is the template).
- `{ status: "not-stated" }`: the module replaces the flat prediction with the panel line **"This model doesn't say"** (no number, no drawn path) and the globe side is unaffected.

A cell can also list what part of a stated prediction is ours: `ours?: string[]` (for example bi-polar stars: **stated** for the two rotation centres, `ours: ["height"]` because only our 5,000 km dome gives one), which the Methods line and a small note on the module print. **A map layout that no source gives is itself a what-if** (D67): selecting that map puts the chip "What if: ..." on the stage whatever the module. The matrix is a table in `flat-models.ts` filled from Karan's research (his section 5 is the first draft of the cells and the claim ids to register: `flat.mono.*`, `flat.bipolar.*`, `flat.pacman.*`, `flat.plane.sentence`, `flat.ferguson.map`, `flat.nomap`) (module x model x body: Sun, Moon, stars, distances), with the claim ids it relies on; **a test fails if a "stated" cell has no claim id**. Demos do not hard-code it: they call `flatSupport(...)` and render the state, so a source found later changes a table row, not a module. A demo declares in its meta which flat-model features it uses (`flatSupports: ["distances", "sun", "moon", "stars"]`), and the selector appears only on flat-capable demos.

#### 6.11.5 Morphing to the four maps and between them (D61; engine, Rohan)

Today's vertex shader unrolls the globe into the monopole disc ("umbrella": every meridian keeps its length, 4.3) and scales x and z by `mix(1, k, morph)`. The new targets generalise it without disturbing it:
- The Earth mesh gets a per-vertex **target attribute `aFlat` (vec2: x, z on the active map)**, filled on the CPU from `model.toPlane` (one pass over the mesh vertices, redone when the model or the scale changes, not per frame). The mesh is cut where the model says (`meshCuts`): vertices on the Pac-Man seam and on the bi-polar equator are duplicated so the texture does not smear across the cut.
- **Position at morph t:** `p(t) = U(t) + t * (T - U(1))`, where `U` is today's umbrella position (scaled by the monopole's k as now) and `T` is the target `(aFlat.x, 0, aFlat.y)`. For the monopole `T` equals `U(1)` so the offset is exactly zero and **today's morph, its golden tests and the disc-scale tests are untouched**; for another map the surface still unrolls and ends exactly on its target.
- **Between two flat maps** (the selector changed while the flat side is showing): the engine holds two attributes (`aFlatA`, `aFlatB`) and a uniform `uMapBlend` easing 0 to 1 over about 0.6 s; position = `mix(T_A, T_B, blend)`; then A = B. Reduced motion: an instant swap.
- **Lit circle and shading:** the lit disc around the sun's ground point is tested in the fragment shader in plane space; the periodic map needs the wrapped distance (`d = min over dx in {-W, 0, W}`), so the shader gets `uWrapWidth` (0 when unused); the bi-polar map needs the sheet. These only matter where a sun model exists for that map (the matrix).
- **Rim, ice wall and the plane's continuation:** each `extent.kind` has its own edge object: disc rim (today's), two rims, the rectangle's four edges (or none on the seam sides), and for the infinite plane a faded continuation (a large grid plane, labelled as unmapped) instead of a wall. The camera's framing reads `extent`.
- Everything that reads the disc today moves to the registry: picking (`fromPlane`), labels, pins and place markers (`toPlane`), observer frames (`frame`). Rohan's list is the grep for `discPoint`, `surfacePointK`, `fromDiscPointK`, `DISC_R` and `morphRadius`.

#### 6.11.6 Rounds and tasks

- **R1 (framework, morph, Flights):** Karan: `flat-models.ts` (registry, the four maps, `scaleOf`, `toPlane`/`fromPlane`/`frame`, `distanceKm`/`path`/`trace` including the periodic shortest path, the support matrix as data with the claim-id test, golden: monopole identical to `discPointK`; periodic: wrap shortest, antimeridian, equator and 45 degrees; bi-polar and plane per source), Methods blocks per map, and the sources. Rohan: the `aFlat` attribute, cuts, blend, edge objects, picking and framing from `extent`; the selector control; Flights drawn per model (distances, times, traced figures; wraparound as two segments; "This model doesn't say" where a cell is not-stated). Aditya: the selector, map icons, the "What if" chip and the "doesn't say" panel line. Siddharth: oracle per model (own projection and shortest path), seam cases, morph endpoints, persistence, 375 px.
- **R2:** Star trails (bi-polar's two rotation centres as a what-if), Sunrise and sunset, Moon and eclipse where defined, the title screen.

#### 6.11.7 Decisions

- **D60. The flat model is a shared setting (`Settings.flatModel`, mirrored in `FlatParams.model`), resolved in one place, default monopole.** Same pattern as the disc scale; the globe never reads it; undefined behaves as monopole so nothing live changes.
- **D61. Morph position is `U(t) + t (T - U(1))` with a per-vertex target attribute.** It keeps today's umbrella and every golden test for the monopole (zero offset) and reaches any map exactly; the alternative (a separate analytic shader per map) would need four shaders and loses the shared tests.
- **D62. The shared scale stays the match latitude; each map defines its own scale from it, and the default stays the Equator for every map (D58).** Keeps one control and one persisted number; the rectangle holds its match latitude within 75 degrees so the pole is not a dead setting.
- **D63. What a module may show is data: `flatSupport(model, module, body)` returns stated, what-if or not-stated, and "stated" needs a claim id.** It makes Kyle's rule mechanical and testable; a missing source can never silently become a prediction.
- **D64. Ferguson 1893 and the "no map" stance are Methods-only (not selectable).** They have no map with distances to compute; an image goes in only if its licence is open (Kabir), otherwise a description and a link.
- **D65. Resolved from the research: Pac-Man is east-west periodic only, poles as hard top and bottom edges, labelled a what-if (the source's own shape is a diamond); bi-polar is two touching discs, a what-if layout with stated centres, cross-equator lines "doesn't say"; the infinite plane is the monopole map with no rim and the same flight numbers.** Pac-Man origin (Darren Nesbit, first UK Flat Earth Convention, Birmingham, April 2018) is verified but secondhand: Methods says "as reported". Bi-polar Sun, Moon and eclipse are "doesn't say" (the only easy construction contradicts the wiki's equinox "figure eight").
- **D67. A layout nobody states is a what-if for the whole map.** The stage chip appears whenever bi-polar, Pac-Man or the infinite plane is selected, besides any per-module chip; the monopole shows none.
- **D66. What changes if this graduates:** the registry becomes the single place a fifth map is added (one object, its matrix rows, its Methods block); the shader's target attribute already supports it.

#### 6.11.8 Round 1 engine and selector: what was built, and the choices inside it (Rohan)

Where it lives: `src/engine/flatMap.ts` (the engine's view of a map, the CPU twin of the shader's offset, baking, bounds, picking), `src/engine/earth.ts` (shader, mesh, edges, the slide), `src/engine/stage.ts` (`setFlatMap`, `setFlatMapsEnabled`, `surfacePoint`, `flatBox`), `src/app/flatModel.ts` (the binding), `src/ui/flatMapControl.ts` and `flatMapIcons.ts` (the selector), `src/demos/flights/maps.ts` (lines and figures per map).

- **The shader.** `p(t) = U(t) + t (T - U(1))`: two vec2 attributes `aFlatA` and `aFlatB` (the map now, and the map being changed to), `uBlend`, `uMapScale` (per-axis scale of each) and `uMapOn`. `uMapOn` is 0 for the monopole and the infinite plane (they share one geometry), so today's morph, every golden and the disc-scale tests are untouched; the plane differs only in its edge. The targets are baked once per map or quality tier at scale 1 (`bakeTargets`); the scale is linear in each axis (the rectangle's x scales with s and its z does not; the discs scale both), so one baking serves every scale and the slider never re-bakes. `axisScale` reads the two factors off one probe place, and a test checks every place.
- **The cut.** The equator's row of vertices is in the mesh twice (the strip between the copies is left out). On the globe and the monopole the copies coincide, so nothing changes; on the bi-polar map the second copy is baked with `sheet = 1`, so the Earth's two halves land on different discs and the texture does not smear. The east-west seam was already two columns of vertices.
- **float32 in the mesh.** The mesh stores float32 angles, so -PI came back as -180.0000043 degrees (which the rectangle wraps to the far side, giving streaks across the whole map) and PI/2 as 90.0000025 (which the bi-polar map puts on the southern disc). `bakeTargets` rounds to a ten-thousandth of a degree and clamps (the mesh steps are about 2 degrees). Pinned by a test.
- **The slide between maps** (selector changed while the flat side shows): about 0.6 s, `uBlend` eased 0 to 1, then A = B; reduced motion swaps at once. Reached from a globe, the surface unrolls onto the chosen map directly.
- **Edges** by `extent.kind`: the monopole's rim as today; two rims for the bi-polar map; the rectangle's top and bottom edges solid (the poles are hard edges) with faint east and west seams; and for the infinite plane no wall, a faded grid (vertex alpha) that carries on past the known region.
- **Picking and framing** go through the map: the ray meets the plane y = 0 and the map's own `fromPlane` says what is under it (null outside); the camera frames the map's bounding box and looks at its middle, and turns to the map's own east/north/up (`frame`) as the surface flattens, so north is up on a rectangle. Found and fixed on the way: a screen that frames itself (`frameDistance`, Flight paths) was scaled a second time by the camera's "keep the model the same size when the disc rescales" rule, so after a change of map (the rectangle is 1.75 times the disc's radius) the camera sat 1.75 times too far out; that rule now leaves a self-framing screen alone. (The same double count would apply to a change of disc scale in Flight paths; I did not measure that on the old code.)
- **Which screens use the chosen map.** Round 1: only Flight paths (a `DemoMeta.flatMaps` flag). Round 2 (6.11.11) removed the flag: every screen and the title draw the chosen map, and each screen gates what it shows on the matrix.
- **Flights on every map.** The monopole and the plane keep the module's own numbers. For the bi-polar map and the rectangle the figures are Karan's (`routeMeasuresAt`), the lines are his `MapPath` turned back into latitude and longitude (so they morph with the surface) with a `breaks` set where a line must not be drawn across (the rectangle's seam, the gap between the discs), and the aircraft walks the map's own line. A bi-polar line from one disc to the other is "This model doesn't say": no flat line, no flat aircraft, no number on the card, the hover, the table or the clock; the table row and the chart leave it out; the great circle is still drawn, in a piece on each disc. "Matching latitude where flat equals globe" is the monopole's statement and is dropped on the other maps; the traced columns of the table are the monopole's and are hidden elsewhere (the route card carries each map's own four figures).
- **The stage says what it is.** The pill names the map ("Flat model · Periodic rectangle") and a dashed Clay chip says "What if: ..." for every layout no source gives (D67); the monopole shows neither.
- **Not in round 1:** the sun, moon and stars on the new maps, the lit circle on the rectangle's wrapped distance (`uWrapWidth`) and the bi-polar sheet in the lit-circle test (they matter only where a sun model exists, round 2), the observer view, and the disc-scale control's readouts in the rectangle's own words ("Map width"). The disc-scale control keeps the monopole's readouts on every map for now.

#### 6.11.9 Round 2: the Sun, the Moon and the stars on each map (D68 to D71; core, Vikram)

**One rule, in one place.** `src/core/flat-ground.ts` (`flatGround(params)`) is the only thing `flat.ts` and `moon.ts` ask for where a ground point is, what the observer's east, north and up are there, where a star sits, and where the stars pivot. For the monopole and the infinite plane it returns exactly what the disc maths returned (the goldens did not move: 1,403 tests passed unchanged before any new test was added). Everything else follows from the **sub-point rule**: a body the globe puts overhead at (lat, lon) is at the map point of (lat, lon), at its own height in km.

- **D68. The sub-point rule is the one construction for the Sun, the Moon and the stars on every map.** It is stated for the Sun and the stars on the monopole (`flat.mono.*`), our what-if on the plane and the rectangle (`flat.plane.sentence`, `flat.pacman.teleport`), and not given for the Sun or Moon on the bi-polar map (the sources say six months round each centre and nothing hour by hour, and the wiki's figure-eight at the equinox contradicts the easy construction, so those cells stay "This model doesn't say"). Heights and sizes stay in km on every map; only the map scales (D56, D62).
- **D69. The bi-polar stars are stated for their centres; the height is ours.** A star of north declination turns round the north centre, a star of south declination round the south centre (Zetetes 1918 Fig. 25, claims `flat.bipolar.centres.*`): position = the map point of (dec, RA - GMST) on that hemisphere's disc, height = the monopole's dome shape over its own centre (rim at the monopole's pi * s, so a star of a given declination is as high as on the monopole; `ours: height`). From its own hemisphere the observer sees the same sky as on the monopole, translated; the other centre is lower and further. The south disc is seen from below, so its stars turn the other way round its centre as drawn from above; the observer's own frame (6.11.1) makes that consistent, and the oracle test checks every star against the numerical derivative of the map.
- **D70. The rectangle repeats east-west for what the observer sees.** The map is one rectangle, but a body 180 degrees away across the seam is as near the other way, so every view (Sun, Moon, star) takes the nearest of the east-west copies (`wrapDx`); the drawn body stays at its map point. There is **no pivot**: the stars drift west along their parallels at s * 15.04 degrees an hour, nothing is circled, and `flatAxes` returns none (the panel does not draw a pivot). The star height is a flat ceiling at the apex height (a what-if: a dome needs a centre).
- **D71. A number is shown only where the matrix allows it.** `flatSupport(model, body)` stays the gate. The core functions return the geometry for every map so tests and the engine can use them, but **a demo must not show or draw a value whose cell is "not-stated"**: on the bi-polar map, no Sun or Moon (position, view, shadow); on every map but the monopole, no lit area (so no sunrise or sunset times, which come from the lit circle) and no Moon face or roll (`moon-face`); no eclipse shadow anywhere. Instead the panel line is "This model doesn't say" and the globe side is untouched. The plane and the rectangle show the Sun's and Moon's altitude and direction as what-ifs with the chip; with no lit area stated they have no sunrise or sunset to show.

API added: `flatAxes(obs, params)` (the pivots as the observer sees them), `flatGround(params)`, `mapCoverage(x, z, model, s)` and `earthOcclusion(a, b, morph, discK, model)` (the map's own edge: rim, two rims, rectangle, none), all in `src/core`; the CoreApi in `contracts/core.ts` gained `flatAxes` and the two optional arguments. Tests: `tests/flat-ground.test.ts` (an independent oracle in km on the plane for every map at three scales, with the observer's axes from numerical derivatives and the nearest east-west copy for the rectangle; monopole equals plane equals an unset model to the last digit; the pivot counts; the occlusion edges).

#### 6.11.11 Round 2, the engine and the screens (Rohan)

Where it lives: `src/app/flatGate.ts` (the gate and the cards), `src/engine/starfield.ts` (the star shader per map), `src/engine/stage.ts` (`flatSkyTurn`, `surfaceFrame`, `observerFlatMatrix`, `foldToObserver`), `src/engine/observer.ts` (the observer's frame on a map), and each demo's `index.ts`.

- **The gate (D71).** `gateOf(model, body)` / `gateNow(state, body)` wrap `flatSupport`: `shows` is true for stated and what-if, `whatIf` for what-if. Nothing flat is shown or drawn where a cell is not stated: the screen prints "This model doesn't say" (and the matrix's own reason) in the number's place, draws nothing, and the globe side is untouched. `flatNoteControl(state, module)` puts the cards in a screen's predictions: a dashed What-if card ("our construction, not the model's claim", a link to Methods) and a "Doesn't say" card; nothing on the monopole. A source-scan test (`tests/flat-gate.test.ts`) fails if a file in `src/demos` asks the core for a flat Sun, Moon, star or axis without naming the gate.
- **The stars on each map.** The vertex shader places each star per `uMapKind`: 0 the monopole and the plane (one centre; the layer is turned by -GMST as before), 1 bi-polar (each hemisphere's stars turn about their own centre, rim and dome as the monopole's per centre), 2 the rectangle (no centre: x = s wrap(RA - GMST), z = -declination, a flat ceiling at the apex height). Maps 1 and 2 are turned in the shader, so the sky layer is not turned (`stage.flatSkyTurn` is 0) and a body fixed to the Earth's frame (the Sun, the Moon) is put into the layer with the opposite of that turn. The shader is pinned to the core by a line-for-line port in `tests/star-shader-maps.test.ts` (every map, three scales, three moments). On the rectangle from the ground each star is drawn at the east-west copy nearest the observer (D70, `uWrapObs`), and a trail that crosses the seam in the outside view is cut there, not drawn across.
- **The ground view.** `observerFromFlatSky` takes the map's own frame at the place (bi-polar, the rectangle); `stage.surfaceFrame` gives a ground point's position and axes at any morph on the map (pin, rings, labels, sightlines); lit-circle shading is off on every map but the monopole (no stated lit area: the whole map reads as lit, nothing is claimed).
- **Per screen.** Star trails: pivots from `flatAxes` (one, two with the observer's own first, none on the rectangle; the ruler shows them), trails from `flatStarView`. Sunrise and sunset: no Sun marker, ring or stem on bi-polar; on the plane and the rectangle the Sun is a what-if and the sky is brightened by its height; no light times, no "while lit" range and no jump buttons off the monopole. Moon face: the Moon is drawn only where placed (a plain grey ball off the monopole, there being no face rule), no tilt, turn, lock or inset off the monopole; the A to B path is cut at a gap between discs or a seam. Lunar eclipse: the flat shadow was never drawn (the matrix agrees); the Sun and Moon positions table is shown only where both are placed.
- **The title** draws the chosen map when the flat model is on (the stage's flat map is on for every screen).

- **The four places a flat state shows (Aditya, `docs/design/flat-states.html`; markup contract and SHIP CSS at the top of `flat-states.css`, copied into `app.css`).** (1) A readout whose value is "This model doesn't say" takes `.readout.is-none` (the panel does it for any string equal to the constant, so no screen has to remember). (2) One `.fm-state` block at the top of the section that carries a screen's flat predictions: `flatStateBlock(model, bodies)`, a row per body (Stated, What if, Ours, Doesn't say), the text built from the matrix's own `why`, `label` and `notStated`; nothing on the monopole. (3) On the stage: a What-if body gets a dashed label and ring (`LabelSpec.whatIf(frame)`, `whatIfLabel(body)`; the label's own text names it "what if"); an absent body is not drawn. (4) One `.fm-st-note` per screen (`stageNotice`, shown by the HUD above the beads, above the look card in the observer view, at the top on a phone) listing everything not drawn. A parameter section whose sliders feed a missing prediction is one line ("Not used by the Bi-polar map: ..."), the sliders hidden and not disabled, the settings kept (`unusedLineControl`, rules `sunParamsRule`, `moonParamsRule`, `moonLockRule`). The Moon's inset is replaced by `.fm-inset-none` in its place where no face is stated. The title carries a chip beside the model bead naming the map when it is a what-if. The eclipse screen's "The flat model" section opens on any map but the monopole.

#### 6.11.10 Moon face "Reference: Earth | Observer" (D72, D73; engine, Vikram)

Same idea and same control style as Star trails' Reference, for the observer. **Earth (default)** is exactly as before: the camera is fixed to the model, and during "Keep your eye on the Moon" the pin travels across it. **Observer** is for the outside view only (the control is disabled in the observer's own view): the camera rides with the observer, so the pin stays at one spot on the screen with its up the same way up, and the globe, the disc or the map moves and turns underneath while the observer, and the Moon as they see it, stay put.

- **D72. One rigid transform, from the frame the stage already draws the pin with.** `src/engine/observer-reference.ts`: F is `stage.surfaceFrame(place)` (position, east, north, up on the model, the map and the disc scale as drawn this frame, including the morph blend and each map's own frame). When the reference is switched on, F0 = F is kept; after the camera is placed as usual, it is moved by T = F * F0^-1 (position and orientation), so the pin is where it was at F0 with the same up and north. On the globe T is a turn about the Earth's centre; on a flat map a slide and a turn about the vertical; it works on every map and through the morph (the pin holds while the model flattens or rolls up). Pure maths on three.js matrices, tested without WebGL.
- **D73. A place change is followed by the model, not by a camera flight; jumps ease.** With Observer on and the outside view showing, a new place no longer flies the camera there (it would fight the ride): the camera stays and T follows. A drift moves a few kilometres a frame and is followed exactly. A JUMP (a preset place, the bi-polar observer crossing to the other disc, the rectangle's seam, beyond 0.1 scene units or 0.1 radians of up between frames) eases T from the old value to the new over 0.6 s, so the model turns underneath instead of snapping; reduced motion goes straight there. Switching back to Earth eases T away over 0.5 s (instant in reduced motion); entering the observer's own view drops it and the next outside view anchors afresh, so it begins as Earth does; `dispose` resets to Earth.

Checked: `tests/observer-reference.test.ts` (the pin's screen position and the screen directions of up and north held to a hundredth of a pixel at 1440 x 900 through a 10 s London to Sydney trip, on the globe, mid-morph and flat, from three camera positions; the plane and the rectangle on their own frames; the bi-polar crossing and the rectangle's seam ease with no snap and settle on the spot; Earth never moves anything; the release eases; the wiring) and in the browser (Chrome, dev build): with Observer on, four place changes London, India, the Pacific, Sydney left the pin at the same NDC (0, 0.0689) to four places and the camera stayed `outside`; the real A to B drift held the pin within about 1 px (the sampling is not locked to the frame), on the globe and on the bi-polar map, where the equator crossing showed the 0.6 s ease and the pin was back on its spot after it.

### 6.12 Demo 8, "Spinning air" (working title): why a spinning planet turns the wind (Kyle-approved; D74 to D82)

**What it is.** An outside view only (the globe, or the flat disc, 6.12.7). A thin layer of air, thousands of tracer particles drawn as short trails, sits on the globe. Two ways to play: **Snow globe** (you spin the globe, about any axis, and watch the air lag, slosh and swirl against the ground) and **Simulate reality** (the globe turns at the Earth's rate, eastward, with time sped up; you drop a low-pressure centre, a "storm seed", and watch the inflow turn counter-clockwise in the north, clockwise in the south, and not at all on the equator). **Reference: Space | Earth** shows the same air from outside (the globe turns under it) or from the ground (the ground holds still and the air curves). A satellite gallery of real storms, and the observed rule, stand beside the sim. Tone: it shows the effect and states what is observed; it never argues. The flat model runs the **same physics on a disc** (Kyle): a Stationary disc, the default, and a Spinning disc as a labelled what-if (6.12.7, D80, D83 to D87).

#### 6.12.1 The sim: a tracer toy, not a fluid solver (D74)

**Chosen:** each tracer is a parcel on the unit sphere with a velocity relative to the ground, integrated in the **ground's frame** (the frame the stage already draws in, so the pin, the flat morph and the map overlays all keep working). Per parcel, relative to the ground, tangent to the sphere:

    dw/dt = -f (p x w)  -  gamma w  -  alpha x x (tangent part)  -  grad(Phi)(p, t)
    dp/dt = w                                  (along the great circle the velocity points to)
    f     = 2 Omega . p                        (twice the spin's component along the local vertical)

with p the unit position, Omega the ground's angular velocity (a vector, it may point anywhere and change), alpha = dOmega/dt, gamma the friction that drags air toward the ground's own motion, and Phi the storm seeds' pressure field. **Coriolis is exact and nothing else is put in by hand:** the tangential part of 2 Omega x w is f times the rotation of w about the local vertical, with f = 2 Omega sin(latitude) for a spin about the poles' axis (the other, "cosine", terms point straight up or down and are taken by the sphere, the usual traditional approximation, stated on Methods). The Euler term (alpha x x) is what makes the air lag when you spin the globe up; friction then drags it along. Reference: the standard shallow-layer equations on a rotating sphere, with the layer's depth held fixed.

**Rejected:** (a) a 2D incompressible flow on the sphere (stream function on a lat-lon grid with a pole fix, or a spherical-harmonic solver): the right physics for vortex interaction and mass conservation, but a Poisson solve on a sphere plus the pole singularity cannot be written, tuned and held at 60 fps on a phone in this build, and nothing the demo shows needs it (we draw how parcels move, not a density); (b) a simple "rotate every vector by f dt" screen-space particle effect: easy, but not frame-consistent (D75), so Space and Earth could not be the same sim. **Prototype run** (a throwaway Python version of exactly this integrator, Omega = 1, a day = 2 pi; approximate, to be redone as the real tests): a parcel at rest stayed at rest to 0.0 over 10,000 steps; the inertial circle at 30 N turned clockwise and at 30 S counter-clockwise, with the full-turn time at 1.002 of pi / (Omega sin lat) for a 0.001 Omega R push; seeds at 20 N and 20 S gave mean angular momentum +0.0021 and -0.0021 (counter-clockwise positive), at 5 N and 5 S +0.0008 and -0.0007, at 1 N +0.0002 and at 0 +0.00007 (sample noise). With the constants used (D = 0.012, gamma = 0.25 Omega) the tangential wind was only about 0.01 to 0.02 Omega R. **Karan's tuned table (measured, `docs/CYCLONE-DATA.md`):** D = 0.0278 from `seedDepthForWind(0.1, Omega, 20 degrees, r0 = 0.1)` with gamma = 0.25 Omega gives an azimuthal-mean tangential wind peaking at 0.12 Omega R at 20 degrees (0.08 at 10, 0.11 at 40): at the target, no extra factor. **What the toy does not do** (said on Methods): no mass conservation (tracers are recycled where air would rise, D81), no storm-storm interaction, no convection or heating, the storm is a prescribed pressure bowl, not an emergent one. **If it graduates:** the shallow-water equations on a sphere (cubed-sphere grid or spectral) with tracers advected through the computed winds; the Coriolis, Euler and friction terms stay as they are.

**Integrator.** Units: R = 1 (lengths in radians of arc), time in real seconds, velocities in radians per second. One step of dt (a frame is 1/60 s; two substeps for the snow globe's fast spins), Strang-split so each piece is exact where it can be: half a Coriolis turn (rotate w about p by -f dt/2, exact), friction (w *= exp(-gamma dt), exact), the explicit kicks (Euler and pressure, small), friction and Coriolis again, then **advance on the great circle** (p' = p cos th + w_hat sin th, w' = w cos th - |w| p sin th, th = |w| dt; exact and stays on the sphere and tangent, no renormalising drift). A parcel at rest with no forcing does not move by even one ulp, and with gamma = 0 and no forcing |w| is conserved to 1e-12 over 10,000 steps (tests). Cost: about 80 flops per parcel per step; 12,000 parcels at two substeps is a few milliseconds in typed arrays, far inside a frame.

#### 6.12.2 The balanced state: calm air stays calm (D76)

On a rigid rotating sphere a parcel at rest relative to the ground feels the centrifugal force along the surface (toward the equator) and would slide off the parallels. On the real Earth the planet's shape and the pressure field hold the resting air in place, so calm air really is calm relative to the ground. The sim does the same: **the tangential part of the centrifugal force is cancelled by a background pressure force**, so w = 0 stays w = 0 at any spin, any axis. It is an assumption about the background state, said so on Methods ("the air at rest is taken to be in balance with the ground's rotation"). Consequence worth saying on screen: in the Space view calm air turns with the planet (it is carried round), because it is held to the ground; what Space shows differently is how *moving* air keeps its inertial heading while the ground and the low turn under it. We do not claim the air goes in straight lines in space; the picture shows the inertial paths as they are, forced paths included.

#### 6.12.3 Space | Earth: one physics, two cameras (D75)

The sim never knows which view is on. The scene is the ground's frame in both. **Earth** (the default for Simulate reality) is today's stage: the camera is fixed to the ground and the air curves. **Space** (the default for Snow globe) turns the *camera* by the inverse of the ground's accumulated rotation, Q(t)^-1, so the camera is fixed in space and the globe is seen to turn. That is the Star trails mechanism generalised from a turn about Y to any rotation: `stage.setSpaceFrame(getQ | null)`; after `cam.update`, `camera.position.applyQuaternion(Q^-1)`, `camera.quaternion.premultiply(Q^-1)`, eased back over 0.5 s on release (instant in reduced motion), reset to null on dispose, outside view only (the same code path as `ObserverReference`, 6.11.10). Q is integrated from Omega each frame (axis-angle, renormalised); in Simulate reality Q = Ry(Omega_sim t) (a turn about +Y, which sends longitude 0 to longitude +theta: eastward).

**Trails in both frames.** Each parcel keeps a short history (16 samples; 8 on the low tier). A sample stores its ground position G_s and its inertial position I_s = Q(t_s) G_s. Earth draws G_s; Space draws X = Q(now)^-1 I_s, which the camera turn then shows at I_s, so a path that is straight in space is drawn straight. Switching the reference re-fills the buffer from the stored samples (no pop). **Background:** the stage's star backdrop is off for this demo (`noBackdrop`); the module adds about 300 fixed points in `layers.overlay`, each at its inertial place (their group turns by Q in the ground frame), so Space reads as space and Earth shows the stars sliding past; plus a thin line for the spin axis. **Consistency tests (Siddharth's oracle):** the physics state is bit-identical whichever reference is on; with the balance force off and no friction or forcing, the inertial path I_s of a free parcel is a great circle at constant speed to 1e-9; a ground-fixed marker holds still on the screen in Earth and circles the axis in Space.

#### 6.12.4 Snow globe: spinning the ground (D77)

The ground has an angular velocity Omega_g (inertial vector), an orientation Q, and a bearing friction beta. **Drag** (primary button or one finger; right-drag, Shift-drag, two fingers and the wheel keep orbiting and zooming the camera as everywhere else): the point under the pointer is grabbed. Each pointer move, the ray hits the sphere at G_hit; its inertial place is I = Q G_hit; the rotation q taking I_prev to I_now (about I_prev x I_now) is applied, Q <- q Q, so the globe follows the finger exactly, about any axis. Omega_g is the low-passed (about 80 ms) rotation rate; alpha = dOmega_g/dt feeds the Euler term, so the air lags as you push. **Flick:** on release the globe coasts, Omega_g' = -beta Omega_g (beta about 0.6 per second, so a flick lasts a few seconds; a "Stop the globe" control zeroes it). The air drags along with friction gamma (about 0.9 per second: a lag of 1.1 s, which is long enough to see the slosh). Limits: |Omega_g| capped at 6 rad/s so nothing aliases; the sim steps twice a frame.

**What you should see (acceptance, by eye and by test):** spin it up and the air stays behind (it moves backwards against the ground), then follows; stop it and the air carries on, swirling, and settles; a spin about a tilted axis makes the swirls follow that axis's poles; at the spin's own poles the air turns with the globe and swirls the most, at the spin's equator it just slides. **In Earth view while you drag**, the globe does not visibly move (the camera is on the ground): the air does. A one-line hint says so when the reference is Earth and the globe is being spun. **Inputs and devices:** the drag handler is a stage hook, `stage.setDragHandler(h | null)`, called before the orbit (pointer capture kept); the demo returns true to take the gesture. Touch works the same way with one finger.

#### 6.12.5 Simulate reality: the Earth's spin and storm seeds (D78, D79)

**The spin.** Omega_g = Omega_sim along +Y, constant, eastward, where one day lasts `dayLen` real seconds (a slider, 12 to 60 s, default 24; Omega_sim = 2 pi / dayLen). Everything else is in the same units, so f = 2 Omega_sim sin(lat) per second and **the inertial-circle period is pi / (Omega sin lat)**: 11.97 h / sin(lat) of Earth time (half the 23.93 h sidereal day, over sin lat), which is 24 h at 30 degrees, 17 h at 45 degrees, 14 h at 60 degrees, none at the equator; on screen it is dayLen / (2 sin lat) seconds (12 s at 30 degrees with the 24 s day). The readout prints f, the period in both clocks, and the sense.

**Storm seed.** A click (or tap) on the globe drops a low: a pressure bowl `Phi(d) = -D(t) exp(-d^2 / (2 r0^2))`, d the great-circle distance from the centre, so the inward force is `D(t) (d / r0^2) exp(-d^2 / 2r0^2)`, largest at d = r0. **Toy sizes, said on the panel ("drawn larger than a real storm so it can be seen"):** r0 = 0.10 rad (about 640 km), D chosen so the peak inward acceleration gives a balanced wind near 0.1 of Omega R (about 46 m/s on the real scale) at 20 degrees; the constants are tuned by eye on a "storm strength" slider (Karan's table, D78). Up to 4 seeds at once; a seed is placed, not dragged (Remove one or Clear all). **Life of a seed:** ramps up over half a day, holds, then fills over a day (the same shape for every storm). **The equator (D79):** the force is the same; what differs is f. Within about 5 degrees f is under a sixth of its 20-degree value (2 sin 5 = 0.17 against 0.68), the inflow is barely turned and runs straight in and out through the centre; to match the observed rule (NOAA: a storm must be at least 300 miles, 4.34 degrees, from the equator; the Bureau: not typically within about 500 km, 4.50 degrees; the app rounds both to 5 degrees, `TC_MIN_LATITUDE_DEG`, listed on Methods as a rounding) the **fill time shortens as f falls on the globe** (the disc has no such rule, D84) (tau_fill = tau_0 min(1, |f| / f_c) with f_c = 2 sin 10 degrees, a stated toy rule, not a source's), so a seed there fills within a fraction of a day and no vortex forms. **A seed inside the band is placed and labelled ("No turning"), not refused**, so the user sees the effect; the helper `canFormAt(lat)` only drives the label and the observed-rule readout. The panel says so in words ("Too close to the equator: the Coriolis term is too weak to turn the inflow, so the low fills"), and shows the f at the seed. No special case in the integrator.

**Storm presets** (cited): Hurricane Katrina (Gulf of Mexico, 2005), Typhoon Haiyan (2013), Tropical Cyclone Yasi (Queensland, 2011), Hurricane Catarina (the rare South Atlantic one, 2004). Each is a short best-track (6-hourly latitude and longitude, time scaled into sim days) from a public source (Karan: NOAA NHC HURDAT2, NOAA NCEI IBTrACS, BoM; licences checked) and a one-line observed spin. **The seed follows the cited track** (the low is placed on the recorded path; the sim shows what the air does around it), starting from the first point; the playback label says "track from <source>, air from the model". Katrina and Haiyan should turn counter-clockwise, Yasi and Catarina clockwise; the readout compares the model's sense with the recorded one and says so.

**Measuring the spin (core, `stormSpin`).** The mean angular momentum of parcels inside 3 r0 of a seed, about the seed's local vertical (sign: counter-clockwise seen from above the surface is positive), with the parcel count and the window. This is what the readout shows ("turning counter-clockwise: +0.031 R^2 per second") and what the tests check: positive in the north, negative in the south, below the threshold at |lat| below 2 degrees.

#### 6.12.6 Satellite gallery and the observed rule (D82)

Real public-domain NASA and NOAA images of the four presets (NASA Earth Observatory, NOAA GOES; Kabir checks every licence, a Wikimedia file page is only the pointer, the credit names the agency), each captioned with the storm, the date, the hemisphere and the observed spin ("counter-clockwise (northern hemisphere)"). Beside them the rule, cited and quoted from the agency page (NOAA/AOML "Frequently Asked Questions" on hurricanes and Coriolis; BoM tropical cyclone pages), short, with the access date: "every tropical cyclone on record turns counter-clockwise in the north and clockwise in the south". The data shape is additive and **in the contract now**: `PhotoRecord.demo` gains `'cyclones'`, `kind` gains `'cyclone-satellite'`, and a new `PhotoRecord.cyclone?: CyclonePhotoInfo` carries `stormId` (a `StormId`), `hemisphere`, `spin` and optionally `instrument` and `taken`; the manifest parser keeps cyclones records and `scripts/check-credits.ts` checks that a cyclones photo has the cyclone-satellite kind, a known storm, and a spin and hemisphere that equal the storm's recorded ones; sources and claims go in the usual registry (`cyclone.obs.rule`, `cyclone.obs.<storm>`, quotes script-checked, under 25 words, each with its access date).

#### 6.12.7 The flat model: the same physics on a disc (D80, D83 to D87)

Kyle's addition: the flat model gets the same sim, not a blank. **One core, designed once (D83):** the sim takes a **surface** and a **rotation vector**, and that is the only difference between the globe and the disc.

| | Globe | Disc (monopole map and the infinite plane) |
|---|---|---|
| Surface | the unit sphere; parcels advance on great circles | the map plane (y = 0, scene units); parcels advance in straight lines |
| Rotation vector Omega | along the polar axis (+Y) | vertical (+Y), the disc turns about its centre, the north pole |
| Local vertical n | p (the position) | +Y (the same everywhere) |
| Coriolis f = 2 Omega . n | 2 Omega sin(latitude): zero on the equator, opposite signs by hemisphere | **2 Omega: the same everywhere, the same sign on the whole disc** (south and the equator ring included) |
| Inertial circle | 11.97 h / sin(lat) | **11.97 h at every radius** (pi / Omega) |
| Euler term (alpha x x), x from the centre | tangent part of alpha x p | alpha x x, in the plane, grows with the radius |
| Centrifugal | tangent part cancelled (D76) | the whole of Omega^2 r is in the plane and is cancelled the same way (D84) |
| Storm seed at (lat, lon) | the sphere point | the map point `toPlane(lat, lon, s)`; radius r0 in km on the map, force and fill rule as the globe's |
| Edge | none | **the rim**: a parcel reaching it is recycled (the air is replaced, as at a storm's core, D81); no wall is claimed; the plane has no rim and recycles past 1.25 of the known region |
| Reference Space | camera turned by Q(t)^-1 | the same, Q = Ry(theta) (a turn about the vertical, the Star trails original) |

The code: `AirSurface { kind, normal(p), tangent(p, v), advance(p, w, dt), centrifugal(Omega, p), away(p, c) }` with two implementations; `stepAir(state, surface, spin, seeds, params, dt)` calls only the interface, so the Strang split, the exact Coriolis rotation, the friction and the Euler and pressure kicks are literally the same lines. Tests run the same suite on both surfaces.

**Stationary (the default, D86).** Omega = 0, so f = 0 and there is no Coriolis and no Euler term: the air runs straight into a low with no preferred spin, overshoots, sloshes and fills; a swirl given to it (by hand-spinning the disc and letting go, or by a seed) dies out under friction. The panel reads, plainly, "The disc is not turning: no Coriolis term, net circulation 0", and next to it the observed rule and the gallery. What the flat sources state about rotation (that the disc is stationary, and what they say about cyclones) is Karan's to verify and cite; where a source states it the cell is `stated` with its claim id, where we build the air flow around it the cell is `what-if`. Space and Earth are the same frame when nothing turns, so the Reference control is disabled with that sentence.

**Spinning (labelled What if, D84).** (The fill rule above is globe-only: on the disc f is 2 Omega everywhere, or 0 when stationary, so applying it would kill a stationary seed at once; the sim uses the full seed life on both discs, f-ratio 1.) The disc turns about its centre, counter-clockwise seen from above (the sense the northern hemisphere turns on the globe), one turn per sidereal day on the dayLen scale (the same time-speed slider), or at the user's speed. Real rotating-frame physics in the plane: Coriolis f = 2 Omega everywhere, so **every storm turns the same way on the whole disc, counter-clockwise for a counter-clockwise disc and the other way for the other** (a drag the other way reverses the disc's turn and every storm's); the centrifugal acceleration Omega^2 r outward grows with the radius. The panel shows it **as a readout and arrows, computed, with no comment** (Karan's figures): at one turn per sidereal day (Omega = 7.2921159e-5 per second) on the unscaled disc (20,015 km radius) the centrifugal acceleration at the rim is **0.106 m/s^2 (1.09 percent of g)**, the rim's speed 1,459.5 m/s; at the Equator scale (12,742 km) 0.068 m/s^2 (0.69 percent), 929 m/s; at the globe's equator 0.034 m/s^2 (0.35 percent), 465 m/s, for comparison. These are the sidereal-rate figures whatever the time-speed slider says (the slider scales time, not the force ratios); a hand-spun disc shows the sim-rate figures marked "not to scale". The arrows are drawn radially outward on a few rings, labelled "the push the pressure field has to balance (assumed, D84)". Same balanced-state assumption as the globe (D76): the air at rest is taken to be in balance with the ground's rotation, so calm air stays calm and only moving air feels Coriolis; Methods says so.

**Snow globe on the disc (D85).** The same hands-on mode: drag or flick the disc left or right, **about its centre**: the grabbed point's polar angle about the centre gives the rotation, Omega is the vertical component only, the flick coasts under bearing friction, the Euler term is alpha x x with x measured from the centre, so the air lags and is dragged along by friction, exactly as on the globe. Camera fixed in Space, riding the ground in Earth (the same hint).

**The maps (D85).** The Spinning toggle and the air are available on the **monopole disc** and the **infinite plane** (the same disc without a rim: rotation about the centre). On the **bi-polar map and the Pac-Man rectangle no source gives a rotation centre or a flow, so the module draws no air there and says "This model doesn't say"** in the standard panel line; the observed rule and the gallery still show. (An air layer on a two-disc or periodic layout would be our construction on top of our construction.) The standing "What if" layout line shows as on every non-monopole map; the Spinning toggle carries its own "What if" tag.

**Same presets, both surfaces; the spin compared (D87).** The four presets run on both surfaces: the cited track is mapped through `toPlane` on the disc. Because a second picture would halve the parcel budget, the comparison is a **table**, not a second view: for each preset, **Observed** (recorded), **Globe** (the sim's `stormSpin` sign and size), **Disc, Stationary** (about 0), **Disc, Spinning** (same sign for every storm). It is a core function, `presetSpinTable()`, computed headless (2,000 parcels, three sim days) and **frozen as a golden fixture** (`tests/fixtures/air-spin-table.json`, regenerated by a script, a test fails if the sim changes it); the panel reads the fixture and the live readout shows the running storm. Words are neutral: "On this what-if the model's storms turn counter-clockwise on the whole disc. Recorded: counter-clockwise (Katrina), clockwise (Yasi)." If the user wants a literal side-by-side picture it is a follow-up on the Demo 5 compare viewports at half the parcels each (not in the MVP).

**Prototype check** (the throwaway Python version, the disc surface with the same constants as the globe's, a seed at four places: near the centre, mid-radius, near the rim and on the far side; approximate, to be redone as the real tests): Stationary gave a mean angular momentum of 0.0 at all four; Spinning (counter-clockwise) gave +0.00214 at all four, and the clockwise disc -0.00214 at all four. So the sign is the same at every radius and flips with the disc's own turn, as designed. (The size matches the globe's value at 20 N because at these constants friction, not f, sets it; Karan's tuned constants decide the picture.)

**Support cells (D80 revised, Karan).** `FlatModuleId` gains `'cyclones'`, `FlatBody` gains `'cyclone-cause'` (what the model says causes the spin), `'air-stationary'` and `'air-spinning'`. Cells, as Karan found the sources (read 2026-12-21, `docs/CYCLONE-DATA.md` section 2): the Flat Earth Society's wiki states that the Earth is fixed and not rotating (Airy's Failure, Mechanical Gyroscope pages) and states a cause for the spin in words (the Coriolis Effect (Weather) page: Kelvin waves, the Equatorial Counter Current, friction vortexes; it accepts the directions), with no equation, speed or latitude rule and no statement of how air moves round a low on a stationary disc or that the disc turns. So **monopole and plane: cause STATED (no calculation), air on a stationary disc STATED (the air flow drawn is ours, the cell's `notStated` says so), air on a turning disc WHAT-IF; bi-polar and Pac-Man: all three doesn't-say.** The flat panel therefore shows the wiki's cause, in its words, as stated, for the monopole and the plane, beside the observed rule. A cell that is `stated` names claims (the existing test). The observed rule, the gallery and the recorded tracks (drawn on the map through `toPlane`) are observations and always show.

#### 6.12.8 Modules, files, budget, tasks

- `src/core/air.ts` (pure; the surface interface, 6.12.7): `coriolisF(omega, n)`, `inertialCirclePeriodHours(latDeg)`, `stepAir(state, spin, seeds, params, dt)` (the integrator above), `greatCircleAdvance`, `stormSeedForce`, `stormSpin`, `seedLife(t, f)`. `src/core/cyclones.ts`: the four presets (track, spin, source ids), `cyclone-sources.ts`: sources and claims. `src/engine/space-frame.ts` + `stage.setSpaceFrame`, `stage.setDragHandler` (additive stage API; contracts in `contracts/app.ts`). `src/demos/cyclones/`: `meta.ts` (`outsideOnly: true`, `usesLocation: false`, `photoDemo: 'cyclones'`, `flatSupports: ['cyclone-cause', 'air-stationary', 'air-spinning']`; the shell hides the View toggle, as Over the horizon hides Place), `index.ts`, `air.ts` (the buffers and trails), `panel.ts`, `gallery.ts`, `methods.ts`.
- **Budget:** quality tiers: high 12,000 parcels x 16 samples, balanced 6,000 x 12, low 3,000 x 8. Targets: the sim step about 3 ms per frame on the high tier on the dev laptop (Karan's bench: 12,000 parcels x 2 substeps x 4 seeds = 4.1 ms alone, above target, 25 ms with the whole test suite running in parallel, so the test bound is 40 ms; Rohan reduces substeps or parcels on the balanced and low tiers if the frame needs it), the trail upload at most 4.5 MB a frame; 60 fps on the laptop, 30 on the low tier. Respawn: a parcel lives 8 to 20 s (fading in and out), is reborn at rest relative to the ground, half of them within 3 r0 of a live seed so storms stay dense. **Tracer density is a drawing choice, not data**, said on Methods.
- **Karan:** `air.ts` with the tests below, the presets and tracks with cited sources and licences, the observed-rule quotes, Methods (the equations, the traditional approximation, the balanced state, the toy sizes, what the toy does not do), the support cells (6.12.7), the centrifugal and rim-speed figures, the stationary-flat claims and the spin table fixture. **Rohan (after R2 ships):** the stage hooks, the buffers and trails in both frames, the panel, drag, seeds, the flat state, the gallery. **Aditya:** layout and the drag affordance, the Simulate button, the seed placement, the gallery, the reading-out of f and the spin sense, the Space and Earth cue. **Siddharth:** the oracle below. **Kabir:** images and quotes.
- **Acceptance tests (core, run in CI; the numbers are the oracle):**
  1. f = 2 Omega sin(lat) at 10, 30, 60, -30 degrees, exactly 0 at 0, sign flips with the hemisphere. **Disc:** f = 2 Omega at every radius and the same sign everywhere; inertial period 11.97 h at every radius; stationary: f = 0 and the net circulation of a seed stays below 5 percent of the globe's at 20 N; spinning: the stormSpin sign is the same at the centre, mid-radius and the rim and in the "south"; centrifugal Omega^2 r = 0.1064 m/s^2 at the 20,015 km rim; the same test suite passes on both surfaces.
  2. **Inertial circle:** a parcel given a relative speed of 0.002 Omega R (about 1 m/s) at 30 degrees N, no friction, no forcing: its heading has turned a full circle after pi / (Omega sin lat) to within 1 percent, clockwise seen from above in the north and counter-clockwise in the south, and its radius is about U / f. (On a sphere the period lengthens a little with the speed, because the circle is a finite part of the sphere: +0.2 percent at 0.001, +0.9 percent at 0.005 and +3.8 percent at 0.02 Omega R at 30 degrees, measured in the prototype and not an integrator error, since it does not change with the step. Use the small speed for the 1 percent check.)
  3. **Balance:** w = 0 stays 0 (below 1e-12) over 10,000 steps at any axis and spin; with gamma = 0 and no forcing the speed is conserved to 1e-12.
  4. **Deflection and spin sense:** an inflow to a seed at 20 N turns to the right and the stormSpin is positive; at 20 S negative and equal in size to 5 percent; at 1 degree below 15 percent of the 20-degree value and at 0 degrees below 5 percent; the sign is the same whichever reference is on.
  5. **Frame consistency:** the inertial path of a free parcel (balance off, no friction) is a great circle at constant speed to 1e-9; the physics state hash is identical for either reference.
  6. **Spin-up:** a sudden spin about +X of 2 rad/s with friction gamma: the first step's relative velocity is -Omega x x (tangent), and its size decays as exp(-gamma t) to 1 percent for a parcel at the spin's equator.
  7. Performance bench: 12,000 parcels, two substeps, prints the median ms per frame.
- **Decisions.** **D74** the tracer toy in the ground's frame (the PDE solver rejected, 6.12.1). **D75** Space and Earth are one sim and two cameras (the Star trails mechanism generalised). **D76** the balanced background state (assumption, Methods). **D77** snow-globe mechanics: grabbed-point rotation, 80 ms low-pass, bearing friction beta = 0.6, air friction gamma = 0.9, cap 6 rad/s. **D78** the seed: a Gaussian bowl, toy size r0 = 0.10 rad, the lifecycle, presets follow cited tracks. **D79** nothing is special-cased at the equator: f decides, and the fill time shortens as f falls (a stated toy rule). **D80** the flat model runs the same sim on a disc, Stationary by default and Spinning as a labelled what-if, with the observed rule and the gallery beside it. **D83** one core with a surface and a rotation vector as the only difference. **D84** the spinning disc: f = 2 Omega everywhere, the centrifugal term balanced as on the globe and shown as readout and arrows. **D85** the hands-on spin on the disc is about its centre; the air runs on the monopole and the plane only; bi-polar and Pac-Man say "This model doesn't say". **D86** Stationary is the default and shows no net circulation. **D87** the preset comparison is a frozen table, not a second picture. **D81** the recycling and the density bias are drawing choices. **D82** the gallery and the observed rule are cited and licence-checked, and the data shape is additive.
- **Open for Kyle (through Arjun):** (1) the working title ("Spinning air" is a placeholder: "Why storms spin", "A spinning planet's wind"?); (2) whether storm seeds should be allowed to drift on their own (the model has no steering; today they sit still or follow a cited track); (3) the default reference per mode (Snow globe: Space, Simulate: Earth); (4) whether the toy size for the storms (drawn about 4 times real size) is acceptable with the label.

#### 6.12.9 Build notes (Rohan)

- **Files.** `src/demos/cyclones/`: `ground.ts` (the ground's own turning: grabbed-point rotation about any axis, 80 ms low-pass, bearing friction, coasting; Simulate reality is eastward about +Y), `sim.ts` (parcels, up to 4 seeds, storm life, track playback, the rim; the integrator is core `stepAir`), `layer.ts` (the air: a trail stores K samples in the ground's frame with the ground's Q per slot, so Space or Earth can be shown from the same data), `scene.ts` (seed rings, fixed stars, spin axis, outward arrows), `gallery.ts`, `index.ts` (panel, wiring, text), `cyclones.css` (Aditya's SHIP block unchanged plus the live positions).
- **Stage hooks.** `setSpaceFrame(getQ | null)` turns the outside camera by `Q^-1` (eased in and out), `setDragHandler(h | null)` is offered a plain primary press ahead of the orbit (the pointer is captured when it returns true), `rayToSurface` gives the ground-frame hit (unit sphere on the globe, plane y = 0 on the disc) even while a Space frame is on.
- **The disc** is simulated at k = 1 and drawn at the disc scale (positions times k, lifted 0.04). It is dimmed (alpha 0.3): the same parcels over a smaller picture saturate to a white patch otherwise. Stationary is Omega 0 and Reference is disabled (one frame). Spinning is labelled What if.
- **What the module shows from the support table.** The three cyclone cells (`cyclone-cause`, `air-stationary`, `air-spinning`) are read through `flatSupport` for the state block; bi-polar and Pac-Man draw no air and say "This model doesn't say".
- **Dev handle.** In dev builds `window.__cyclones` exposes `{ sim, rings, layer }` for the browser checks only.
- **Not yet built:** side-by-side Space | Earth viewports (a follow-up, Vikram 6.12.7), drift of seeds, and the satellite gallery content (the card is built; the photos wait for the licence review).

### 6.14 Demo 10, "Relative to..." (Kyle-approved plan in `docs/NEXT-DEMO-10.md`; D99 to D113)

**Idea (Kyle).** One module for the angles: the Sun, the Earth's tilt against its orbit, the Moon's tilt, and so on. The person switches the frame of reference ("relative to this, this is that") and watches the same instant from five points of view, with each angle drawn as a labelled arc that can be switched on and off. Includes a flat-model version. Tone as everywhere (D12): the globe-model figures are calculations from cited values; on the flat model the screen shows what its sources state, or "This model doesn't say". The frames are all views of the same data: none of them is "the real one".

#### 6.14.1 Format (D99)

- **The module owns its picture.** A three.js scene of its own, rendered through one full-stage `stage.addInset({ scene, camera, rect })` with `stage.setMainPassEnabled(false)` (as Demos 7 and 9 do): no second WebGL context, the same renderer, quality tiers and `?perf=1`. The rectangle is the visible stage (left of the right-hand panel on desktop, above the bottom sheet on a phone: the layout function of `src/demos/scale/camera.ts`, `stageBox`). **Labels are DOM chips** in `ctx.overlayRoot` positioned from the inset camera's projection (the stage's label layer is tied to the main camera, so it is not used).
- **Why not `stage.setReferenceFrame`.** That mechanism turns the shell's Earth camera (Star trails, Moon face, Spinning air). Here nothing is the shell's Earth: the Sun, the Earth and the Moon are the module's own spheres, so a "frame" is a rigid transform of the module's world group, eased exactly as the others are (**0.5 s ease on a change, instant with reduced motion**, `OBSERVER_REFERENCE_EASE_SECONDS` is the shared constant). The control is the same segmented control as Star trails' Reference, with five segments.
- **Panel sections** (right-hand liquid glass; phone: bottom sheet): **Relative to** (the frame selector and its one-line sentence), **Time** (scrubber, spans, play, speed), **Angles** (a toggle per arc, each with its live value and source), **Scale** (Schematic | True scale), **Guided** (the four presets), **You** (the place, only used by the You frame and the noon readouts), **Flat model** (the state block, on flat), and the standard Methods link. `DemoMeta`: `id: 'relative'`, `title: 'Relative to...'`, order 10, `photoDemo: null`, `compareModels: false`. **Place:** the shell's Place section is wanted (the You frame and the noon Sun need a place) but its fly-to is meaningless with the main pass off; Rohan checks, and if it misbehaves sets `usesLocation: false` and mounts the shared `placeSection` (`src/app/shared.ts`) inside the You section (D100). Not a design change either way.
- **Files** under `src/demos/relative/`: `meta.ts`, `index.ts` (panel, scene, frame follower), `scene.ts` (bodies, rings, the star points), `frames.ts` (6.14.3, pure), `arcs.ts` (the arc component, 6.14.4), `presets.ts` (6.14.6, data), `camera.ts` (a small orbit camera), `methods.ts` (pure data). **Core (pure, no DOM, no three.js), Karan:** `src/core/relative.ts` and `src/core/relative-sources.ts`. The core owns every angle and position; the module draws them.

#### 6.14.2 One truth: the inertial scene (D101)

**Coordinates.** All geometry is computed in one inertial frame, **ECL**: right-handed, x = the mean equinox of date, z = the ecliptic north pole, centre = the Sun. The scene (three.js, Y up) is `(X, Y, Z) = (x, z, -y)`, so the ecliptic is the horizontal plane and, looking down from above, the planets go round counter-clockwise. Everything is computed in double precision on the CPU in kilometres, converted to scene units by 6.14.2's scale table, and only then handed to the GPU.

**Bodies (all from the code that already exists).**
- **Sun** S = origin.
- **Earth** E = minus the geocentric Sun: ecliptic longitude `sunFull(t).eclipticLonDeg + 180`, latitude 0, distance `distanceAu` (so the Earth's orbit is the true ellipse, e = 0.0167).
- **Earth's axis** p = (0, sin eps, cos eps) in ECL, eps = the true obliquity (mean IAU 2006 value 23.43928 degrees at J2000, falling 46.84 arcsec a century, plus nutation: the code's `sunFull` terms). **Prime meridian** direction = the Greenwich direction at angle `gastDeg` from the equinox about p, written in ECL. These give the body basis (X_E = Greenwich, Z_E = p, Y_E = Z x X); a latitude and longitude map to a position with it.
- **Moon** M = E + the geocentric ecliptic vector (Meeus 47: `moonEcliptic` lon, lat, distance; Karan exports it as `moonEclipticOf(t)`). **Moon orbit plane**: the mean plane, inclined I = 5.1454 degrees to the ecliptic about the line of nodes, normal n = (sin I sin Omega, -sin I cos Omega, cos I) with Omega the mean ascending-node longitude (`nodeDeg`, regressing 19.3414 degrees a year: **18.613 years a cycle**). The Moon itself is drawn at its true position, which sits within about 0.2 degrees of the mean plane. **Moon axis** q = the code's lunar pole (`moonPoleEquatorial`, the Cassini pole 1.5424 degrees from the ecliptic pole, toward longitude Omega + 90) converted to ECL. **Moon body basis**: Z_M = q; X_M = the unit vector toward the **mean** Earth, i.e. the ecliptic direction at (Moon's mean longitude + 180) projected perpendicular to q; Y_M = Z x X. Because the basis is the mean one, the Earth in the Moon's sky wobbles by its true librations (about 8 degrees in longitude, 7 in latitude) instead of being nailed in place: "almost still" is exactly what it shows.
- **Stars:** the bright-star unit vectors (equatorial J2000 from the catalogue `loadStars`, precessed by `precessionMatrix` to date, then to ECL), drawn as one `Points` object of the 1,500 brightest on a sphere at a fixed 'infinitely far' radius that follows the camera (never parallax): the stars frame is the one where they hold still. Polaris and Sirius carry labels; the north celestial pole and the ecliptic pole are marked.
- **Observer** O = E + R_E times the place's unit vector in the Earth basis; local up = that vector, east = Z_E x up (normalised), north = up x east. The scene Earth is a sphere (the flattening is ignored in the drawing; the core's altitudes use the same spherical formulas as `sunAltAz`).

**Scale (D102): Schematic (default) | True scale.** One mapping from kilometres to scene units, applied to **hierarchy offsets** (so the frames, which use scene positions, stay rigid): Sun -> Earth offset, Earth -> Moon offset, body radii.

| | Schematic | True scale (unit = one Earth equatorial radius, 6,378.137 km) |
|---|---|---|
| Earth radius | 1.0 | 1.0 |
| Moon radius | 0.2724 (true ratio to the Earth) | 0.2724 |
| Moon distance (mean) | 6.0, times the true distance ratio (it varies by about 6 percent) | 60.27 |
| Earth's orbit radius (mean) | 80, times the true distance ratio r / 1 au | 23,454.8 |
| Sun radius | 9 | 109.08 (diameter 109.08 Earth diameters, radius 695,700 km) |

In Schematic a panel note says exactly what is shrunk ("Distances and the Sun's size are shrunk. The Earth and the Moon are in true size ratio. Every angle is exact."); in True scale it says "In this picture the Sun is 109 Earths wide and 23,455 Earth radii away: the Earth and the Moon are specks". **Every arc and every readout is computed from directions (axes, plane normals, bearings measured at one body), never from the scene positions, so every angle is identical in both scales** (tested). The only things the compression changes are things measured between bodies from a third body (for example the angle Earth-Moon-Sun seen from the Moon): none is drawn or read out. True scale needs a deep depth range: the camera's near plane is 1/1,000 of its distance (floor 0.01) and the far plane 1e6; the Earth frame is always the origin of its own world, so the floating-point error on the Earth's surface is under 0.002 units even when the Sun is 23,455 away (the CPU does the double-precision subtraction before the GPU sees the matrix).

**Eccentricity.** The orbit is drawn as the true ellipse; at Schematic scale its offset from the Sun is 1.3 units, barely visible. An **"Exaggerate the orbit's shape x10"** toggle (Schematic only, off by default, labelled "not to scale") stretches it; readouts: e = 0.0167, closest about 3 January (0.9833 au) and farthest about 5 July (1.0167 au), **printed as dates without an hour (the true instant moves by about a day with the other planets' pull)**, the distance now, the distances at the two solstices (**0.9837 au at the December solstice, 1.0162 au in June: the Earth is nearer the Sun in the northern winter**), and a fixed line "The Earth is closest to the Sun in early January: the distance does not cause the seasons".

#### 6.14.3 The five frames (D103)

A **frame** is a pose (origin o_f in scene units and an orthonormal basis B_f, columns in the scene's axes) such that the world group is drawn with the matrix `W_f = P · B_f^T · translate(-o_f)`, where P is the fixed permutation putting the frame's own "up" on screen-up. The focus body is therefore at the origin and the camera (an orbit camera around the origin, the person's drag and zoom) never needs to know which frame it is in.

| Frame | Origin o_f | Basis (screen up = ...) | Holds still | What moves |
|---|---|---|---|---|
| **The Sun** | the Sun | ECL (up = ecliptic north) | the Sun and the ecliptic plane | the Earth goes round once a year; its axis keeps the same direction (toward the same star near Polaris), so the hemispheres lean toward then away from the Sun; the Moon circles the Earth |
| **The stars** | the Earth | ECL (up = ecliptic north) | the far stars | the Sun circles the Earth along the ecliptic once a year, tilted 23.44 degrees to the celestial equator ring |
| **The Earth** | the Earth | Earth basis (up = the north pole, x = Greenwich) | the ground (the continents on the sphere) | the Sun, the Moon and the stars sweep round once a day; over the year the Sun's circle creeps north and south (declination plus and minus 23.44) |
| **You** | the observer | local (up, east, north) | your horizon | the sky dome turns; the Sun rises, crosses the noon altitude, sets; the Moon and stars likewise |
| **The Moon** | the Moon | Moon basis (up = lunar north, x toward the mean Earth) | the Moon | the Earth hangs in nearly the same place in the sky (tidal locking), librating a few degrees; the Sun goes round once a month |

- **Easing.** On a change the previous and the new matrices are both evaluated at the current instant and blended by s(t) (smoothstep over 0.5 s): origin by linear interpolation, basis by quaternion slerp; so the move is continuous whatever the two frames, and the focus is always at the origin. Afterwards the new frame is followed exactly (no lag). The camera's own orbit (yaw, pitch, distance) is kept across a change, with a per-frame default **distance** the first time a frame is entered or when a preset says so (Schematic: Sun frame 160, stars 24, Earth 6, You 0.02 at the observer with the horizon at eye height, Moon 2.4; True scale: 60,000, 150, 6, 0.02, 2.4).
- **You** is the one frame where the camera sits on the ground. The Earth is not drawn as a sphere there: a horizon disc (the "ground") with the compass letters, and the sky as directions only: the Sun and the Moon are drawn on the dome at their true bearings and altitudes (their distances are meaningless in a 0.02 view), the stars as the star points, the ecliptic and the celestial equator as rings, and the Sun's path across the day and the Sun's circle as thin lines. This is the dome that Sunrise and sunset and the Analemma draw, from the same functions (`sunAltAz`, `moonView`): the **link chips** "Sunrise and sunset" and "Analemma" open those screens at this place and time.
- **Moon frame** uses the mean basis above, so what is held still is the mean orientation, not the instantaneous Earth direction.
- **Tests (Siddharth's oracle)**: for any instant, any two frames, and any set of bodies, every angle measured in the world matrices' output (an angle at one body between two other bodies, an angle between an axis and a plane normal) agrees to 1e-9 degrees, and with the angle computed directly in ECL; the ease at s = 0 and s = 1 equals the old and the new matrices exactly; the focus body's transformed position is (0,0,0) at s = 1.

#### 6.14.4 Angles, arcs, and the arc component (D104)

**The component.** `AngleArc` (`arcs.ts`, reusable): `set({ id, origin, a, b, radiusPx, color, label, detail?, dashed?, visible })` where **a and b are unit direction vectors**; it draws the great-circle arc between them (slerp, 64 segments, one `Line`), an optional 12 percent alpha sector, and a short tick at each end; the **value shown is the angle between a and b as drawn**, `acos(a.b)` in degrees to two decimals, so a label can never disagree with its arc. The radius is held at a near-constant size on the screen (about 70 px, scaled from the camera distance every frame) and shrinks when the arc is hidden behind its focus. `update(camera, size)` projects the arc's mid-point and positions a DOM chip (`ctx.overlayRoot`), declutters the chips on a phone by priority and by a minimum 24 px separation, and hides an arc that is edge-on (less than 0.5 degrees on screen) rather than draw it as a line. Companion helpers: `PlaneRing` (a ring or a translucent disc of a given normal and radius, with an optional graticule), `Marker` (a labelled dot), `Axis` (a line with an arrowhead). Colours follow the app's tokens: warm amber for the Sun-related, a cool blue for the Earth's, a neutral light for the Moon's; no neon, no purple gradient (the anti-slop rules).

| Arc (toggle) | Defined by (directions) | Value | Frames where it reads best |
|---|---|---|---|
| **Earth's axial tilt** | the Earth's axis p and the ecliptic normal z, at the Earth | eps = **23.43928 at J2000, 23.4358 in 2026** (IAU 2006, falling 0.0130 degrees a century); the chip reads "23.44" and the readout and hint give three decimals, because "23.44" is right only to 0.01 degrees | Sun (edge-on camera) |
| **Ecliptic against the celestial equator** | the point on the celestial equator at RA 6 h and the point on the ecliptic at longitude 90, seen from the Earth (the same 23.44 as the previous, seen from the stars) | eps | Stars |
| **Moon's orbit against the ecliptic** | at the ascending node: the direction 90 degrees along the ecliptic past the node and the direction 90 degrees along the Moon's orbit past it | I = 5.145 degrees (mean, Meeus 5.1454; the true tilt wobbles by about 0.15) | Sun, Stars |
| **The nodes** | the line of nodes through the Earth, the two node markers (ascending, descending), the Sun's direction | Omega now 323.3 degrees, regressing; the angle from the Sun's direction to the nearest node (the eclipse-season margin) | Sun, Stars |
| **Moon's orbit against the Earth's equator** | the Moon's orbit normal n and the Earth's axis p | **cos theta = cos eps cos I - sin eps sin I cos Omega**; the **mean-node (typical) value**: between eps - I = 18.29 and eps + I = 28.58 degrees (18.3 to 28.6) over the 18.61-year cycle; 27.72 now (Omega 323.3); 28.58 at Omega 0 (major standstill by the mean node, 2006-06 and 2025-01; minor 2015-10), 18.29 at Omega 180 (May 2034). **The arc and its chip are labelled "mean" and drawn on the mean orbit plane.** The true angle in a given year can differ by up to 0.94 degrees (JPL Horizons, Siddharth: extremes 18.65 in 2015, 24.88 in 2020, 28.73 in 2025, 23.58 in 2030, 18.56 in 2034, against 18.32, 24.09, 28.54, 22.64, 18.29 from the mean node), so a second readout beside it, **"from the Moon's position now"**, gives the true angle from the instantaneous orbit normal (`moonOrbitNormalTrue`: the normalised cross product of the Moon's geocentric position a quarter of a day before and after the instant; Karan) | Stars, Earth | | Stars, Earth |
| **Moon's own axis** | the Moon's pole q and the ecliptic normal z, at the Moon | 1.5424 degrees | Moon |
| **The Sun's declination** | the Sun's direction and the equator plane (the arc from the Sun's projection on the equator to the Sun), at the Earth | today's, between -23.44 and +23.44 (-23.4 on 23 December) | Earth, Stars |
| **The noon Sun's height** | at the observer: the horizon in the bearing of the Sun at its noon (due north or south) and the Sun's direction at noon | **90 - abs(latitude - declination)** degrees (the plan's "90 - lat + dec" in the northern form), **with its bearing**: Hervey Bay in December 88.14 to 88.15 with the Sun just **north** of the zenith (the figure depends on the exact latitude and obliquity used; the oracle fixes both), 41.26 in June; London 61.94 and 15.06; 80 degrees north in December -13.44, which the chip words "below the horizon at noon"; at a tropic on its solstice, overhead, no bearing. **Which declination: the arc "Sun's declination" is the declination at the clock instant on screen (labelled "now"); the noon height uses the declination at that day's local apparent solar noon (the Sun's transit at the place), labelled "at noon". They differ by up to 0.002 degrees in March and 0.2 degrees a day at the equinoxes; the panel says which is which** | You, Earth |
| *Orbit shape* (a toggle, not an arc) | the ellipse and the closest/farthest points | e = 0.0167 | Sun |

Core: every row is a function in `relative.ts` returning both the vectors and the degrees, and the module uses the vectors for the drawing and the number for the readout; a test asserts the two agree to 0.01 degrees. Each row carries a source id (IAU 2006 obliquity, IERS Conventions 2010, Meeus 47 and 21, the IAU lunar pole (Archinal et al.), NASA's Moon and Sun fact sheets); the figures above are my throwaway-script values (approximate until Karan recomputes) and the numbers on screen come from his core.

#### 6.14.5 Time (D105)

The shell's clock (`state.time`) is the clock: the scrubber writes `epochMs`, so the other screens agree with it. **A segmented control picks the span; the scrubber is that span:** **A day** (the 24 hours of the place's local day: a rotation of 360.9856 degrees), **A year** (from 1 January, 365.2422 days: a full orbit, the seasons), **18.6 years** (the Moon's node cycle: from the start of the year, 6,798 days: one regression of the nodes, the Moon-equator angle's full swing). Default speeds when Play is pressed: a day 20 min a second (72 s a day), a year 5 days a second (73 s a year), 18.6 years 90 days a second (75 s a cycle); a speed slider scales them, and Pause is the usual button. The scrubber's `aria-valuetext` names the date and, for 18.6 years, the node longitude; keys move by a day, a week or a year as the span says. A "Now" button returns to the current time. Reduced motion: no autoplay; the scrubber steps. The "You" frame's day span uses the place's own day (noon marked).

#### 6.14.6 The four guided presets (D106)

A preset is data (`presets.ts`): `{ id, title, frame, span, scale, arcs: [...], camera: { yaw, pitch, distance }, time: { epochMs | 'now' | 'solstice' }, place?, caption, readouts }`, applied through the same state setters the controls use (no private path), so any control the person then touches simply continues from there. Captions are neutral and say what is shown, one or two sentences; every figure on the card comes from the core.

1. **Why seasons.** Sun frame, year span, the axial-tilt arc on, orbit shape off, the camera low and nearly edge-on to the ecliptic so the lean reads; the readouts: tilt 23.44, the declination now, the day length at the chosen place; markers at the two solstices and equinoxes on the orbit at **Meeus chapter 27's instants (2026, UT: 20 March 14:46, 21 June 08:25, 23 September 00:06, 21 December 20:50; Karan's `seasonInstants(year)`)**; plus the fixed line on eccentricity (6.14.2). Caption: "The axis keeps pointing the same way while the Earth goes round, so each hemisphere leans toward the Sun for half the year and away for the other half."
2. **Why there isn't an eclipse every month.** Sun frame, year span (one eclipse season is the 34 days when the node line points near the Sun, about every 173 days), the Moon's orbit ring and its tilt arc on, the nodes and the node-to-Sun margin on; the readout "at this new Moon the Moon is X degrees north or south of the ecliptic" (from `moonEclipticOf` at the nearest new moon; an eclipse needs it near zero). Link to the Lunar eclipse screen. Caption: "The Moon's orbit is tilted about 5 degrees to the Earth's. The Sun, Earth and Moon line up only near the two points where the orbits cross."
3. **Why we always see one face of the Moon.** Moon frame, the year span played at 1 day a second (no month-long span is offered: question (a) below), the Moon's-axis arc on, the Earth marker and its libration trace (the last 28 days' path of the Earth in the Moon's sky, a small closed figure about 8 by 7 degrees); readouts: the Moon's spin period equals its orbit period, 27.32 days; the axis tilt 1.54; the libration extremes now. Caption: "The Moon turns once for each trip round the Earth, so the Earth stays in the same part of its sky; it rocks a little."
4. **Why the noon Sun is higher in summer.** You frame, year span (noon marked), the place's noon-height arc on, the Sun's year-circle drawn as the day-by-day noon points, the readout of the noon height now and the solstice pair, the declination; links to Sunrise and sunset and the Analemma. Caption: "At noon the Sun's height is 90 degrees minus how far you are from the latitude where it is overhead; that latitude moves between 23.44 degrees north and south over the year."

#### 6.14.7 The flat model (D107)

The Model switch stays and so does the flat-map selector. The same selector of frames is replaced by **three: The disc, The Sun, You** (the Moon, the stars and the Earth's axis have no flat counterpart that a source states); the Scale switch stays (the flat sources give heights in km, drawn at true proportions: the Sun 4,828 km up over a 20,015 km disc radius at k = 1 and 51.5 km across, which in Schematic is drawn enlarged to be seen, labelled "not to scale"). **Everything is drawn through the code that already places the flat bodies**: the ground `flatGround(params).point/frame`, the Sun's ground point (the subsolar rule) at `sunHeightKm`, the Moon at `flatMoonPosition`; the disc follows the Disc scale and the chosen map (R1, R2); bi-polar and Pac-Man follow the existing doesn't-say gating (D71): the Sun is not drawn on bi-polar and the panel says so.
- **The disc:** the camera above the ground; the Sun and the Moon circle above it. Drawn: the Sun's circuit at today's ground radius, the two outer circuits (the Sun's swing between the tropics: at k = 1 about 7,401 and 12,614 km from the centre, and 4,711 and 8,030 km at the default Equator scale k = 2/pi, since only the map scales), the Moon's circuit; readouts: the Sun's height above the disc (4,828 km, stated), the circuit radius now in km (a position rule of ours, labelled), the Sun's apparent size, the Moon's height (it follows the Sun's by default).
- **The Sun:** the camera rides with the Sun (the same rigid-frame idea: origin at the Sun, the disc turning about the vertical once a day underneath it), so what is held still is the Sun and what moves is the disc.
- **You:** the observer's own sky on the disc, from `flatSunViewFor` (the angle to the Sun and its bearing), the same readings as Sunrise and sunset; the noon angle by the flat rule.
- **Angles on the flat model.** The Sun's height and the angle to the Sun from a place are drawn (computed from the stated height and the disc). The **tilts** (the Earth's axis, the Moon's 5-degree orbit, the Moon's axis, the nodes, the equator-orbit angle) and the cause of eclipse rarity are not in the flat sources as figures: each is a row that reads **"This model doesn't say"** (matrix cells, below) unless Karan finds a quoted statement; then it is shown as "stated", quoted and cited, with no arc where there is no figure to draw. The declination range is drawn as the tropics' circuits, our construction on the flat map's own scale, labelled as such. No commentary.
- **Support cells (Karan).** `FlatModuleId` gains `'relative'`; `FlatBody` gains `'sun-circuit'`, `'moon-circuit'`, `'axis-tilt'`, `'moon-orbit-tilt'`, `'moon-axis'`, `'eclipse-rarity'`. Expected from what the matrix already holds: the Sun's circuit between the tropics stated on the monopole (and the plane), what-if on the others; the Moon's circuit stated or what-if as in R2; the tilts, the Moon's axis and eclipse rarity not stated on any map. Karan fills the cells from the sources read and quoted, `stated` needs claim ids, and the Methods rows generate from the matrix (`flatMapStatedClaims`/`flatMapLimits`).

#### 6.14.8 Core API, budget, tasks and oracle

**`src/core/relative.ts` (Karan, pure, tested).** Constants (each with a source id): `OBLIQUITY_J2000_DEG = 84381.406 / 3600` (IAU 2006), `obliquityDeg(t)` (mean plus the nutation term the code uses), `MOON_INCLINATION_DEG = 5.1454`, `MOON_AXIS_TILT_DEG = 1.5424`, `NODE_PERIOD_YEARS = 18.613` (derived from the node rate 1,934.1363 degrees a century), `AU_KM`, `EARTH_RADIUS_KM`, `SUN_RADIUS_KM`, `MOON_RADIUS_KM`, `SUN_EARTH_RADII`, `MOON_MEAN_DISTANCE_KM`, `ECCENTRICITY`. Functions: `bodiesAt(epochMs)` returning ECL vectors in km for the Sun, the Earth, the Moon, the Earth's axis and basis, the Moon's pole and basis (the mean one), the Moon orbit normal, the node longitude and the node line (all in `{ x, y, z }`), `moonEclipticOf(epochMs)` (lon, lat, distance of date, and the Moon's mean longitude), `observerFrame(lat, lon, epochMs)` (position and the up, east, north vectors in ECL), `angles(epochMs, place?)` returning each arc of 6.14.4 as `{ id, a, b, degrees }`, `moonEquatorAngleDeg(epochMs)` (both the closed form and via the vectors), `nodeCycle(epochMs)` (phase 0 to 1, the dates of the next maximum and minimum), `eclipseMargin(epochMs)` (the angle from the Sun's direction to the nearest node and the next new moon's ecliptic latitude), `noonAltitudeDeg(lat, decDeg)` and `noonAltitudeAt(place, epochMs)` (the height, the bearing "north", "south" or "overhead", and the "below the horizon" case, using the declination at the local apparent solar noon), `seasonInstants(year)` (Meeus 27, UT), `moonOrbitNormalTrue(epochMs)`, `orbitEllipse(epochMs, n)` (the sampled true orbit from `sunFull`), `perihelionNear(epochMs)`. The scale mapping and the frame matrices are the module's `frames.ts` (pure, no three.js types: plain `number[16]` and `{ x, y, z, w }`, so they are tested headless; the module converts them to three objects).
**Test hook (D112).** A read-only `window.__relative` (set in the module's `enter()` and removed in `dispose()`, like `window.__flyoff`; test and dev builds only): `frameState()` returns `{ frame, scale: 'schematic' | 'true', epochMs, ease: 0..1, bodiesScene: { sun, earth, moon }, bodiesKm: { sun, earth, moon }, spinAxis, moonOrbitNormal, moonPole, observer?: { position, up, east, north } }`, every vector `{ x, y, z }` **in the current frame's axes after the frame matrix** (the scene set in scene units as drawn; the km set is the same rigid transform of the true kilometre positions, so it does not depend on the scale). **Siddharth's invariants (the Moon-to-Sun distance ratio, the Sun-Earth-Moon angle, the axis-to-Sun and axis-to-Moon angles) are tested on `bodiesKm` and on the directions, which are identical in all five frames and in both scales; on `bodiesScene` only the directions measured at one body are scale-independent: in Schematic the distances (and so a distance ratio, and any angle measured at the Moon or the Sun between the other two) are deliberately compressed.** Also `setFrame(id)`, `setScale(id)` and `setEpoch(ms)` wrappers for the browser test (the same setters the controls call).

**Methods from the first hash (D113).** The Demo 10 Methods block (`src/demos/relative/methods.ts`, registered in `registry.ts`) and its sources and claims (`relative-sources.ts`, Karan) land with the first hash Rohan hands to Siddharth, not after: a test fails if the demo is registered without a methods block or with a claim that has no source (Demo 9 was held for exactly this).

**Budget:** one scene of 5 meshes (Sun, Earth, Moon, two rings and the star points: about 14 draw calls plus up to 8 arc lines), the stars 1,500 points in one draw call, up to 12 DOM chips, `bodiesAt` plus frames about 50 microseconds a frame; render on demand (static when paused and the camera is still); phone-first; initial chunk unchanged (the module is its own chunk under 60 KB gzip; the Earth texture is built by `engine/earthTexture.ts` `drawEarth`, the Moon's by the `public/moon` assets already licensed for Moon face: Kabir confirms the licence line).

| ID | Owner | What | Accept |
|---|---|---|---|
| RL-1 | Karan | `docs/RELATIVE-DATA.md`, `src/core/relative.ts`, `relative-sources.ts`, tests | every constant and figure in 6.14.2 and 6.14.4 cited (IAU 2006, IERS 2010, Meeus, NASA fact sheets, the IAU lunar pole) and equal to this note's values to the digits shown; the node period 18.613 years; the Moon-equator angle 18.29 to 28.58 and the closed form equal to the vector form to 1e-9 |
| RL-2 | Karan | flat cells and quotes (6.14.7) | `stated` cells name claim ids; unstated read "This model doesn't say"; Methods rows generated |
| RL-3 | Vikram | `src/demos/relative/frames.ts` (pure) and its tests, if Karan is busy | the frame oracle below |
| RL-4 | Aditya | layout, arc and label style, the frame selector, presets, phone first | arcs readable at 375 px (declutter), five-segment control fits, True scale note |
| RL-5 | Rohan | after Demo 9: the module, the arc component, the camera, the chips, presets | 60 fps on a phone-class device; the 0.5 s ease; reduced motion; labels equal the core's degrees to 0.01 |
| RL-6 | Siddharth | oracle and plan | below |
| RL-7 | Kabir | review | quotations, licences (the Moon texture), wording |

**Oracle (Siddharth).** (1) **The frames agree:** at ten instants, for all pairs of frames, every angle (at a body between two other bodies; axis against plane normal) computed from the transformed vectors equals the ECL value to 1e-9 degrees, and each frame's focus is at the origin; (2) **angles to 0.01 degrees:** tilt 23.43928 at J2000 and 23.4358 on 23 Dec 2026, the equator-ecliptic arc the same, I = 5.1454, the Moon axis 1.5424 (from the code's pole at three dates), the Moon-equator angle by the closed form and by the vectors at 100 dates (the mean-node value; the true value against Horizons, which differs by up to 0.94 degrees); (3) **the node cycle:** the node regresses 19.3414 degrees a year, back to the same longitude after 18.613 years (to a day), the Moon-equator extremes 18.29 (May 2034, Omega 180) and 28.58 (early 2025, Omega 0); (4) **the Sun's declination** at the solstices (+-23.44) and equinoxes (0), the seasons' instants (Meeus 27, 2026 UT: 20 Mar 14:46, 21 Jun 08:25, 23 Sep 00:06, 21 Dec 20:50), the closest and farthest distances (0.9833 and 1.0167 au, about 3 January and 5 July 2026, dates only), and 0.9837 au at the December solstice against 1.0162 in June; (5) **the noon height** 90 - abs(lat - dec) with its bearing: Hervey Bay 88.14 to 88.15 (December, Sun north of the zenith) and 41.26 (June), London 61.94 and 15.06, 80 north in December -13.44, overhead at a tropic on its solstice, the pole and the equator; the declination used is the one at local solar noon; (6) **the two scales give the same angles**; (7) **the ease:** s = 0 and 1 reproduce the two matrices, instant with reduced motion; (8) **the hook:** `window.__relative.frameState()` reports the same `bodiesKm` invariants in all five frames and both scales; (9) **flat gating:** bi-polar draws no Sun, the tilt rows read "This model doesn't say" on all maps, the cells match Karan's matrix; (10) the neutral-wording scan; (11) Methods and sources present at the first hash.

#### 6.14.9 Decisions (mine, D99 to D113; Arjun logs)

D99 the module owns its three.js scene through one full-stage `addInset` with the main pass off; labels are DOM chips. D100 the Place control: the shell's if its fly-to is harmless, otherwise the shared `placeSection` inside You. D101 one inertial frame (ECL), geometry in double precision on the CPU, the scene is derived from the existing core positions (`sunFull`, `moonEcliptic`, the lunar pole), nothing re-implemented. D102 Schematic (default) and True scale are one mapping of hierarchy offsets; every angle is computed from directions, so the two scales give identical angles. D103 a frame is a rigid pose of the world group eased 0.5 s (instant with reduced motion); the Moon frame uses the mean orientation so the true librations show. D104 the reusable arc component takes two unit vectors and shows their measured angle, so a label can never disagree with its arc. D105 the shell's clock is the clock; three spans (a day, a year, 18.6 years). D106 the presets are data applied through the ordinary controls. D107 on the flat model three frames (the disc, the Sun, You), everything drawn through the existing flat code; no figure no arc: "This model doesn't say". D108 the You frame draws directions only (no distances), the same dome as Sunrise and sunset and the Analemma, with links to them. D109 the eccentricity is drawn true and an optional x10 exaggeration is labelled "not to scale"; a fixed line says the distance is not the cause of the seasons. D111 the Moon-equator angle is shown as the mean-node (typical) value on the mean orbit plane, labelled "mean", with the true value from the instantaneous orbit normal beside it. D112 a read-only `window.__relative.frameState()` hook with the kilometre set (scale-free) and the scene set. D113 Methods and sources are in the first hash; the declination is "now" for the arc and "at local solar noon" for the noon height, said on the panel; perihelion is a date, not an hour. D110 the shared arrow, graph and frame code of Demo 9 is not reused here (different pictures); the Demo 7 camera's stage box is.

**Questions for Kyle (via Arjun), none blocking:** (a) the Moon-frame preset ("one face") uses the year span at one day a second: a month-long span would be a fifth segment; is that wanted? (b) in the Sun frame, should the camera start edge-on to the ecliptic (the tilt reads at once) or tilted 30 degrees above it (more like the pictures people know)? I propose edge-on for "Why seasons" and 30 degrees for the free Sun frame. Nothing here has been built or run in a browser; the figures are from throwaway scripts (a vite-node run of the code's Sun and Moon functions and closed forms) and are approximate until Karan recomputes them.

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
| Moon texture (Demo 3) | NASA SVS CGI Moon Kit (SVS 4720), 1k poles map to start | ≤ 500 KB, in `public/moon/` (guard exception exists), loaded on entering the demo | Karan |
| Moon photos (Demo 3) | Commons, NASA or ESO, 2 to 4, northern and southern hemisphere | ≤ 200 KB each, EXIF stripped | Karan |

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

- **Hosting**: a Cloudflare Worker with static assets, no Worker code, on Kyle's personal Cloudflare account, named `parallax`. It was behind Cloudflare Access during the build and is now public with `noindex` until Kyle says otherwise. `assets.not_found_handling: "404-page"`.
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

### Demo 3 tasks (The Moon's face; design in 6.3)

Order: Karan K3a/K3b and Rohan U3a start together (U3a needs nothing from core); Rohan stubs `MoonCoreApi` from the contract until K3 lands. Aditya's A3 comes first for Rohan's panel work.

**Karan: K3 (`src/core/moon.ts`, pure, tested, plus assets)**

| ID | Task | Accept |
|---|---|---|
| K3a | `moonEquatorial` (Meeus ch. 47 or better), `moonPoleEquatorial` (Cassini pole, 6.3.2), `moonSceneDirection`, `moonScenePole`, `moonView` (globe: sight frame, roll by the vector form, topocentric altitude, phase) | The six Horizons rows in 6.3.4 within: altitude and azimuth 0.15°, P 0.2°, roll 0.5° (not above 80° altitude), distance 0.5%. The closed form `q − P` agrees with the vector form to 0.01° on all of them. Zenith guard tested (exactly at the zenith: no NaN and the previous `U'` is kept; a real, fast but continuous spin on either side is expected, not a bug). The test file cites **JPL Horizons (DE441), the query parameters and the date** for Siddharth. |
| K3b | `DEFAULT_MOON_PARAMS`, `resolveMoonParams`, `flatMoonPosition`, `flatMoonView`, `flatMoonViewFor` (both face rules; one shared sight-frame function with the globe) | The flat golden table in 6.3.4 to 0.01° (alt, az, roll), 0.05° (face offset), 0.1% (distance); `inward` roll is 0 for every observer; `down` roll continuous along London to Sydney (largest step per 1/1440 of the path under 1.5°). |
| K3c | `earthOcclusion(a, b, morph)`, `findMoonUpTime(a, b, fromMs, spanDays, minAltDeg)` | Occlusion: a segment through the sphere is 1 at morph 0 and 0 at morph 1 if it misses the disc (and the reverse), continuous between; a segment from outside that misses the sphere is 0. `findMoonUpTime(London, Sydney, 2026-12-17T00:00Z, 30, 5)` returns an hour within ±1 h of **2026-12-17 13:00 UT** (my check: first hour with at least 5° at every path point, with parallax). Runs in under 50 ms. |
| K3d | Assets: `public/moon/` texture (6.3.10) and 2 to 4 Moon photos with `moon-*` kinds, `takenAtUtc`, `lat`/`lon` where stated; `selectPhotos` handles `'moon-face'` | Texture 500 KB or less, credit line and licence verified on the SVS 4720 page with the date; photos verified on the file page, no NC or ND, EXIF stripped (say how), 200 KB each, at least one from each hemisphere; `check-credits.ts` passes; `selectPhotos` returns a southern photo first for a southern observer (test). Where Kyle's brief says "openly licensed", the licence list goes to Kabir. |
| K3e | `api.check.ts`: make `SkyCoreApi extends MoonCoreApi` and check both; export `OBSERVED_MOON_DIAMETER_DEG` with its cited source (for example the NASA Moon Fact Sheet) | `tsc` passes on main with the stricter check. |

**Rohan: U3 (`src/demos/moon-face/` and the stage hooks)**

| ID | Task | Accept |
|---|---|---|
| U3a | Stage and shell hooks: `setEarthOpacity`, `addInset`, `frameBounds`, `placeMotion: 'follow'` (no fly-to), `overlayRoot`, `PlaceControl` added to the `Control` union with its renderer case, the `'moon'` label kind; then make the optional hooks required in the contract | Each hook has a unit or dev-harness test; `tsc` and the existing tests stay green; an existing demo is unaffected (screenshot unchanged). |
| U3b | The module: meta (id `moon-face`, order 3, `photoDemo: 'moon-face'`), one registry line, Moon object (texture, body orientation, not-to-scale radius), pin up-arrow, path line, sightline, drift controller (pure, unit-tested: easing, scrub, pause, replay, restores `placeMotion`) | After entering and leaving the demo ten times the renderer's geometry and texture counts return to the baseline. The drift reaches B exactly at `u = 1` and `p` is monotonic. |
| U3c | Inset (6.3.8), Earth ghost (6.3.7), Moon-look lock (6.3.6) | **Texture orientation test first** (Crisium upper right, Tycho lower left of centre at roll 0). The dev read-back of the "N" tick agrees with `MoonView.rollDeg` to 1°. At 2026-12-24 18:00 UT London → Sydney the Moon is visible in the outside view and the inset at every `u` and in both models; with the Moon at 2026-12-21 12:00 UT (below London's horizon) the Earth ghosts to about 22% within 0.5 s. |
| U3d | Panel: sections 1 to 5 of 6.3.9 built to Aditya's design; Moon photo card, including the "at the time and place of this photo" line when the data exists; URL state `?demo=moon-face&a=lat,lon&b=lat,lon&u=0.5&t=…&face=down|inward` (validated, additive) | All controls keyboard-reachable; one primary button; both model columns always shown; "Find a good time" jumps the clock to `findMoonUpTime` and says so; reduced motion honoured; 60 fps on the reference laptop (`?perf=1`), draw calls under 40 (expected: the Moon adds about 5). |

**Aditya: A3**

| ID | Task | Accept |
|---|---|---|
| A3 | Panel (A and B pickers with presets, the primary "Keep your eye on the Moon" button and its pause, resume and replay states, scrubber, duration, the two-column "What each model predicts" table), the inset frame ("Your up" arrow, horizon band, "N" tick, "Face turned N° away" and "Below the horizon" states), the Earth ghost look, Moon label style | Mock-ups at 1440, 768 and 375 (inset docks bottom-left; at 375 it sits above the bottom sheet). Neutral styling: Globe and Flat columns look equal; "What cameras record" distinct from both. Contrast AA over the glass and over a bright Moon. Anti-slop rules respected (no neon cyan, no purple gradient, no Orbitron). |

**Siddharth: Q3 and Kabir/Rahul**

Q3 adds a Moon section to the plan, using the golden values in 6.3.4 as the oracle (not a guess of "about 180°"): London and Sydney at 2026-12-24 18:00 UT are 178° apart on the globe; the equator rows show about −96° and +86°; the flat rows match the table for each face rule. Also: the drift has no jump (consecutive samples differ by less than 4° of roll at 60 fps with the default 30 s), the Moon is never hidden (pixel check in the outside view and the inset, both models, a time with the Moon below the horizon), photos are credited in the card and in Credits, the roll shown in the panel equals the inset's "N" tick. S3 (Kabir): texture and photo licences, EXIF stripped, `textContent` only in the inset and labels, no new third-party calls. R3 (Rahul): none beyond the existing `public/moon/*` guard exception; deploy after Siddharth passes.

### Lens tasks (round 2, item 14; design in 5.9)

| Owner | ID | Task | Accept |
|---|---|---|---|
| Karan | L1 | `src/core/lens.ts` implementing `LensApi`; `SkyCoreApi extends LensApi` and the check in `api.check.ts`; cite the human-vision figures for the info note (and say what the "50 mm is the natural view" claim rests on: it is a photographic convention for the normal lens, not a measured eye property) | Marks equal 10.29°, 23.91°, 39.60°, 69.39°, 104.25°, 180° to 0.01°; `angleFromRadius(1, h) = h/2` for every h; `radiusFromAngle` inverts it to 1e-6; `fisheyeBlend` is 0 at 104.25° and 1 at 130°; `centrePxPerDeg(h, 1440)` equals 143.63, 34.90, 18.15, 9.77, 8.00 at 10°, 39.6°, 69.4°, 104.25°, 180° (my values, 0.01); `focalMmFromHFov(65.47) = 28.0`. |
| Rohan | L2a | Lens control: slider in the shell's View section with `marks`, `marksEvenly`, `snapWithin`; live readout; the info note; wheel in Observer view; settings `lensFovDeg`; `look.fovDeg` becomes horizontal everywhere (`vFovFromHFov`), new defaults, URL `fov` | Marks and snap behave as in 5.9; keyboard works; the stored value survives a reload; an old stored value or URL is reset to 39.6°, not misread; all demos share one value. |
| Rohan | L2b | `Projection` object; labels, altitude ruler, compass tape (centre scale) and look-drag all use it | With the lens at 10°, 39.6° and 104.25° the existing HUD tests pass unchanged apart from the new numbers; the Siddharth tests 1 and 3 in 5.9 pass. |
| Rohan | L2c | Fisheye path above 104.25°: cube render target with only the needed faces, no depth buffer, equidistant blend shader, trails on the `low` tier while it is active, device pixel ratio 1 | The compass test (5.9 test 4) first; test 1 passes at 140° and 180°; 60 fps on the reference laptop at 3 faces, 45 fps at 5 faces on `balanced`; leaving the fisheye range releases the targets; Outside view stays rectilinear and says so. |
| Aditya | L3 | The lens slider with six labelled ticks in the glass panel style (equal spacing, the 50 mm mark emphasised as the default, "Fisheye" at the end), the readout line, the info note, and the two small states "Fisheye projection" and "Fisheye is shown in Observer view" | Mock-ups at 1440, 768 and 375; labels do not collide at 375 (abbreviate to "200 mm", "85", "50", "26", "14", "Fisheye" if needed); contrast AA; one primary button rule unaffected. |
| Siddharth | L4 | The six tests in 5.9 | Reported with numbers; Sun and Moon readouts unchanged across 10°, 39.6°, 104.25°, 180°. |

### Demo 4 tasks (Flight paths; design in 6.4)

Order: Karan's K4a to K4d are done on branch `core` (54aaf66, 365 tests, not yet merged to main); K4e is one function. Aditya A4 starts now; Rohan builds after the Moon module against Karan's core directly (no stub, no contract block). Phase 2 (flight numbers) is not scheduled until Kyle picks a provider and a budget.

| Owner | ID | Task | Accept |
|---|---|---|---|
| Karan | K4a | DONE. `src/core/flights.ts`: `discScaleForMatchLat`, `matchLatForDiscScale`, `describeDiscScale`, `discPointScaled`, `fromDiscPointScaled`, `flatLineKm`, `flatLinePoints`, `greatCirclePath`, `mapRouteToDisc`, `matchLatForEqualDistance`, `playbackAt`, `compareRoute`, `speedNeededKmh`, `haversineKm`, `vincentyKm` | Verified by me against the golden table in 6.4.1 (agrees to the km) and against the published LA810 distance. |
| Karan | K4b | DONE. `public/data/airports.json` (3,244 airports, 108 KB gzip), `airports.ts` (`loadAirports`, `searchAirports`, `AIRPORTS_CREDIT`) | Credit line still to be added to Credits and THIRD_PARTY.md by Rohan and Rahul. |
| Karan | K4c | DONE. `flight-routes.ts` (`FLIGHT_ROUTES`, 10 cited routes, `CRUISE_REFERENCES`) | Open item for Karan: the times come from aggregators; if an airline or airport timetable page can be read for any of them, add it as a second citation. |
| Karan | K4d | Done in the file header of `flight-routes.ts` (skipped and corrected routes) | Return directions are not listed: say so to Kyle. |
| Karan | K4e | `surfacePointScaled(lat, lon, t, k)` in `flights.ts`: the CPU twin of the vertex shader in 6.4.2 (x and z multiplied by `(1 - t) + t * k` after `geo.surfacePoint`), plus `surfaceNormalScaled` if Rohan wants it for pins | At t = 0 it equals `surfacePoint`; at t = 1 it equals `discPointScaled`; golden rows for k = 1, 2/π, 0.19 at t = 0, 0.5, 1. |
| Aditya | A4 | The panel: route picker (Southern and Northern groups plus "any two airports"), matching-circle slider (marks at North Pole, Equator, 60°S; live readout of latitude, k, disc radius, ring circumference; the cap explanation), cruise slider, time-basis toggle, play/pause/restart/speed/scrub, the comparison card, the optional "All routes" table, route line styles and the red ring style | Mock-ups at 1440, 768 and 375; ring contrast AA on the line map and the satellite map; neutral copy per 6.4.5; the 375 px card stays readable (two stacked columns). |
| Rohan | U4a | `StageApi.setDiscScale` and the shader and picking changes in 6.4.2 (`uDiscScale`, labels, `frameBounds`), with the read-back check | k = 1 renders pixel-identically to today (Siddharth's baseline); at k = 2/π the disc radius is 2 scene units; globe unchanged at t = 0. |
| Rohan | U4b | `src/demos/flight-paths` via the registry: route lines, ring, airport pins, planes, clock; make `DemoMeta.photoDemo` nullable and the shared photo card absent for this demo (the schedule card replaces it) | Demos 1 to 3 untouched; the module resets the disc scale on dispose; reduced motion shows no animation. |
| Rohan | U4c | Panel wiring, URL `ml=` and `route=`, settings `flightsMatchLat`, `flightsCruiseKmh` | The URL and reload restore the state; unknown values fall back to defaults. |
| Siddharth | Q4 | The Flights section: tests 3, 5 and 7 in 6.4.7 and the neutrality read-through of every string | Reported with numbers. |
| Kabir | S4 | Review: data licences (OurAirports public domain, no warranty), source URLs shown only as `https:`, no `innerHTML`; later, the Worker proxy design (6.4.9) | Sign-off or list of changes. |
| Rahul | R4 | Nothing for v1 (static JSON, no new origin). Phase 2: Worker route, KV, secret, rate limit, spend ceiling | Not scheduled. |

### Demo 5 tasks (Over the horizon; design in 6.6)

Order: Karan K5a to K5c and Aditya A5 start when they have capacity; Rohan builds after Flights (U5a, the shell hooks, can go earlier because it touches no demo). Not scheduled before Kyle sees the design.

| Owner | ID | Task | Accept |
|---|---|---|---|
| Karan | K5a | `src/core/horizon.ts`, pure: `effectiveRadius(k)`, `horizonDistance(h, k)`, `horizonDip(h, k)`, `hiddenHeight(h, d, k)` (exact, stable form), `visibleHeight`, `elevationAngles` (globe and flat), `angularHeight`, `angularWidth`, `entirelyHiddenDistance`, `eyeFrameBase(h, d, k, R)` (position and up in doubles, 6.6.3), `resolutionFlags`; constants `EARTH_RADIUS_M`, `REFRACTION_PRESETS` (each with a source), `EYE_RESOLUTION_ARCMIN` (cited) | The golden table in 6.6.1 reproduces to 0.1%; `hiddenHeight(1.7, 100, k)` is below 1e-6 m; no NaN at d = 0, at d equal to the horizon, or at h = 1,000 m, d = 200 km. |
| Karan | K5b | Cross-check against a published calculator (Metabunk Earth Curve Calculator, Walter Bislin's, or similar): name, URL, date, which formula and radius it uses; 10 cases | Within 1% where the convention matches; where it does not, the difference is explained in the test comment. |
| Karan | K5c | Objects: `public/data/horizon-objects.json` (or a constant), every dimension with a source URL and the date read, none from memory; refraction sources (0.13 and 0.143 and what they mean, the 4/3 radio value, the 1-arcminute eye limit); `LensApi.clampHFov(h, minDeg?)` | A missing citation drops the object; `check-credits` extended; the 0.2° lower lens limit is accepted. |
| Karan | K5d | Photos: 3 to 6 openly licensed photographs (hull-down ships, a skyline across water, a sail-away series), EXIF stripped, each with the `horizon` setup only where the file page or the photographer states it | Licence, author and file page checked and dated; no composites; setups omitted rather than guessed. |
| Aditya | A5 | Layout: the split view (two panels, labels "Globe model predicts" and "Flat model predicts"), the profile strip beneath, the glass panel (controls, object picker with thumbnails, readout card), the lens slider with nine marks, the vertical-scale control, "Zoom to see it", "Sail away" states | Mock-ups at 1440, 768 (panels stack) and 375 (one panel at a time with a switch); the true-scale vertical label unmistakable; contrast AA. |
| Rohan | U5a | Shell hooks: `usesLocation: false` hides Place and the pin and the fly-to; the Model switch gains "Side by side" for `compareModels` (writes `SharedState.compare`); `DemoLens` (clamp, default, extra marks, save and restore); `StageApi.setMainPassEnabled` | Existing demos unchanged (Siddharth's baselines); leaving Demo 5 restores the lens and the stage pass. |
| Rohan | U5b | `src/demos/over-the-horizon` via one registry line: eye-frame maths from `core.horizon`, sky and water shaders, objects, clipping planes (6.6.4), the DOM overlay and ruler | The cut in pixels matches 6.6.9 test 3; nothing larger than 250 km reaches the GPU; no per-frame allocation. |
| Rohan | U5c | The profile strip (6.6.5), the vertical-scale control, sail away, "Zoom to see it", the optional other-model cut-off marks, readout card, photo card with per-photo predictions | The strip prints the factor whenever it is not 1; flat hidden height is always 0. |
| Siddharth | Q5 | Oracle from his own formulas; the six checks in 6.6.9 | Reported with numbers. |
| Kabir | S5 | Review: object and photo licences, no `innerHTML`, tone ("Globe model predicts / Flat model predicts"), the flat-refraction wording | Sign-off or list of changes. |

## 13. Decisions for Arjun (he decides and logs; Kyle reviews later)

- **D1. No UI framework** (vanilla TS with a schema-driven panel). My recommendation, with Preact as an allowed alternative for Rohan.
- **D2. Neutral copy is yours.** The numbers in 4.6 and the comparison tables show the straight-line geometry of each model next to the globe values and the photos. They are factual outputs, but the wording ("Globe model predicts", "Flat model predicts", "What cameras record", the note about effects not modelled) needs your review, and any "observed" number needs a cited source.
- **D3. Flat light radius default 14,153 km** (my calibration so the model gives a 12-hour equatorial day at the equinox). The alternatives are less defensible; it is adjustable and shown. Star apex height 5,000 km (same as the sun) is likewise an assumption that is shown, not hidden.
- **D4. Open-Meteo free API is non-commercial** and needs CC BY credit. Fine for a personal, ad-free site, and a tip-jar donate button is explicitly allowed (see D20). If Kyle ever adds ads or subscriptions, the geocoder needs a paid plan or a swap (Nominatim and GeoNames are alternatives with their own terms).
- **D5. Star catalogue wording.** "Public domain" is not a verified statement for the Yale Bright Star Catalogue. We built from the Harvard TDC copy of the BSC5 file (CDS was unreachable) and credit Hoffleit & Warren (1991). Please log it as "freely distributed, credited" instead. Kabir's checklist (S1) still says "public domain" and should be reworded.
- **D6. `localStorage`** for volume, quality and motion only (no cookies). Kabir to confirm it needs no consent notice in this form.
- **D7. Title hero**: random, alternating on each return to the title (my default), fixed by `?hero=`.
- **D8. `?name=` in deep links** is untrusted text and is only ever displayed through `textContent`.
- **D9. Earth surface look** (stylised Natural Earth raster vs NASA Blue Marble) is Rohan's call after trying both on the disc; either is public domain and credited.
- **D10. Observer-view ground is the same neutral local ground for both models** (the demos are about the sky). If Kyle wants each model's own horizon (the globe's dip, the flat model's far horizon), that is a later enhancement.
- **D11. Fonts and the 2-family limit** are Aditya's; subset WOFF2 only, self-hosted.
- **D12 (Demo 3). How the flat-model Moon faces.** The stated geometry does not say. Options: **(A) `down`**, face straight down, lunar north toward the disc centre (your default); **(B) `inward`**, face toward the disc centre with lunar north vertical; **(C) the face tracks each observer**, which I do not offer because it makes the answer an input instead of a result. **Recommendation: ship A as the default and B as a one-click switch in Model parameters.** Computed result on London to Sydney (6.3.4): A gives −47° to +94° (a spread of 141°, not one orientation) with the face seen near the limb (about 61° to 65° off-axis); B gives one orientation (0°) for everyone but turns the face away from Sydney (98° off-axis). Neither is judged in the UI.
- **D13 (Demo 3). A visibility rule for the flat-model Moon.** The stated geometry puts the Moon above the disc plane, so it never sets (altitude 13° or more in every row I computed). The model as stated has no rule for when it drops out of view, as the sun has `lightRadiusKm`. **Recommendation: add none now**; show the altitude and let it speak. If Kyle wants a rule, it becomes one more shown, adjustable parameter.
- **D14 (Demo 3). Flat Moon defaults** mirror the sun's stated numbers: height 5,000 km, diameter 52 km, adjustable and shown.
- **D15 (Demo 3). Flat-model phase.** The flat Moon is lit by the flat model's own sun at its stated height; no Moon-specific mechanism is invented. The globe uses the real sun direction. Libration is ignored in both and said so.
- **D16 (Demo 3). Time.** The clock is frozen during a drift. The Moon is above the horizon along the whole London to Sydney path only about 3% of the time (21 of 721 hours in the next 30 days), so at most times the Earth ghosts. **Recommendation:** open at "now" and offer a "Find a good time" button (first hour with 5° or more, computed by the core). The alternative is to jump there automatically on Start, which changes the clock without being asked.
- **D17 (Lens). Default 39.6° (50 mm) in Observer view: I see no strong reason against it, with two flags.** (1) Wording: "Human eye, natural view" is a claim people will contest (the eye's full field is about 200°, sharp vision much less). 50 mm is the photographic "normal" lens. **Recommendation: label the mark "Normal lens, 50 mm (close to natural view)"** and keep the info note. (2) A 39.6° horizontal lens is only 25.6° tall at 16:10, so the demos' default look altitude must move down (about 20° for Hervey Bay facing south, about 8° at the equator) or the celestial pole falls off the top. L2a covers it. Also: the brief's readout example says 62° is 28 mm; it is about 30 mm (28 mm is 65.5°), so the readout is computed, never hard-coded.
- **D18 (Lens). Blend, not a switch, from 104.25° to 130°.** A hard switch to fisheye at 110° makes the centre of the picture jump 49% (8.8 to 13.1 px per degree on a 1440 px canvas). A smooth blend removes the pop; 14 mm stays purely rectilinear so its label is honest; the centre scale still bumps about 20% somewhere in the band. The label "Fisheye projection" shows from 104.25° (true equidistant from 130°). This differs slightly from "110 to 180° true fisheye"; the alternative is the pop.
- **D19 (Lens). Fisheye in Observer view only.** The Outside view takes the lens up to 104.25° and stays there above it, with a one-line note. Fisheye in Outside would need the sideways panel offset, the morphing Earth shader, adaptive near and far, and click picking to learn the new mapping, for no benefit to the argument Kyle wants to settle. It can be added later with the same wrapper. Cost of the fisheye path (estimated, not measured): up to 5 cube faces per frame, so star trails are forced to the `low` tier while it is on, and the budget gate is 60 fps at 3 faces and 45 fps at 5 faces on `balanced`.
- **D20 (place search and the donate button).** Open-Meteo's terms (open-meteo.com/en/terms, read today) list "Voluntary donations, including contributions through a tip jar" as **permitted** non-commercial use, alongside "private or non-profit websites or apps that do not have subscriptions or advertising". So **a donate button does not conflict, and no swap is needed for it.** What would conflict, per the same page: subscriptions, advertising, "commercial products or promotional activities". So keep the button a plain tip jar: no perks or gated features, no memberships with benefits, no sponsor logos or ads, and nothing in the app that sells the studio's paid services. Use a plain outbound link (`rel="noopener noreferrer"`), not an embedded payment widget (no new script or CSP entry). Two softer points: the limits are "applied by IP addresses and application", which for browser-side calls mostly means per visitor (my reading; unverified), and the terms let them block misuse without notice. I am not a lawyer; for certainty ask info@open-meteo.com. Options if Kyle wants no dependency at all: **(A) keep Open-Meteo** (zero effort); **(B) bundle GeoNames cities** in the app (no API call): GeoNames is CC BY 4.0 (its readme); I measured the compact form (name, country, lat/lon to 0.01°, population, time zone): `cities15000` is 34,294 places, 1.43 MB raw and **616 KB gzip**; `cities5000` is 70,244 places, 2.92 MB raw and **1.24 MB gzip** (both contain Hervey Bay, Sydney, London, Quito, Santiago). Effort about a day for Karan (a build script, a lazy-loaded file fetched when the search box first gets focus, an ASCII-name prefix search ranked by population behind the existing `createPlaceSearch` interface, tests, the credits line); Rohan and Aditya change nothing; the CSP loses `connect-src geocoding-api.open-meteo.com`; the privacy page loses the third-party sentence. Trade-offs: no villages below the cut-off, no street-level places, English and ASCII names only (alternate names add size), a yearly refresh; clicking the model still picks any point. **(C) Photon (komoot)** I do not recommend: its public server is "okay for very occasional searches" and says anything more needs your own instance (a planet database is about 95 GB), and OpenStreetMap data brings ODbL attribution. **Recommendation: A for the donate button now, and schedule B soon after go-live.** The MIT licence makes B more attractive: forks of an MIT repo that call Open-Meteo inherit its non-commercial restriction without knowing it; a bundled list does not.
  **Update (Kyle chose Ko-fi plus GitHub Sponsors):** still allowed, with settings that keep it a tip jar. Ko-fi: one-off donations only, with Memberships, Shop and Commissions switched off and no supporter-only content. GitHub Sponsors: one-time sponsorship, or at most a single monthly amount with no perks and no tier benefits; no sponsor names or logos in the app or on the site. The studio line "A Serious Goose Media app" stays a plain credit with no link to anything the studio sells. The "Support the project" link is an outbound link to Ko-fi only. **Recommendation now: keep Open-Meteo, ship the links under those settings, ask Open-Meteo for a one-line written confirmation (draft below), and do option B in the week after go-live.** If Open-Meteo objects, B is a one-day swap, so the risk is bounded. Draft for Kyle to send from his own address to info@open-meteo.com: "Hi, I run a free, ad-free, personal website (parallaxskylab.com, open source under MIT) that uses your free geocoding API for place search, with attribution to Open-Meteo and GeoNames. I plan to add a voluntary tip-jar link (Ko-fi, no perks, no subscriptions or ads). Your terms say voluntary donations are permitted; can you confirm this is fine?"
- **D21 (public repo: the architecture doc itself).** The tree I own had Kyle's two work email addresses in the hosting line (fixed now in the current tree; history still needs Rahul's scrub). `docs/ARCHITECTURE.md` also names team members about 90 times (task tables and decisions addressed to a person) and `DECISIONS.md` and `BOARD.md` do too. Whether that is acceptable in public is Arjun's and Kyle's call. If not, I can produce a public-safe version (role names instead of first names, sections 12 to 14 reduced to "work breakdown" and "decisions") in about an hour after round 2 ships, and the replace-text file for filter-repo can map the names to roles for history.
- **D22 (Flights). The matching scale k is applied to the whole disc mesh, in Demo 4 only (6.4.2).** Not the distance maths alone (the drawn line would disagree with its stated length), and not globally (it would break the 14,153 km light radius calibration and the Moon and star-dome heights in Demos 1 to 3). Reply "yes" to accept.
- **D23 (Flights). Demo 4 defaults to the equator (Kyle's choice); Demos 1 to 3 keep the pole-matched disc (k = 1).** So the flat disc is a different size in Demo 4 from the others. I recommend a "Disc scale" line in Model parameters in every demo (Demos 1 to 3 say "pole-matched, k = 1") so nobody reads it as an inconsistency.
- **D24 (Flights). Slider range +85° to −75° (Karan's limits), cap explained on screen.** The north end stops short of the pole (a ring of radius zero); at the south end k = 0.0899 and the disc is only 1,800 km across, so the cap is the last useful point rather than a safe one. I first proposed +90° to −60°. Tell me if Kyle wants −60° (disc 3,823 km); it is one constant. The routes in the brief sit north of 40°S.
- **D25 (Flights). The flat plane flies the disc's straight line; the globe's route mapped onto the disc is drawn dashed or solid per 6.4.3 and flown only by an optional third plane (off by default).** Alternative: fly the mapped route by default. That makes the flat model's trip much longer (SYD–SCL: 25,107 km against 16,347 km at the equator scale) and presents the longer path as the flat model's answer, which I think is less neutral; but it is what "following the same route" means, so it is one click away.
- **D26 (Flights). Heading for the schedule data: "What airlines schedule and recent flights took", not "What cameras record".** A timetable is not a camera record or an observation, and Karan's "typical" time is the median of recent actual times from an aggregator, so the heading names both. Scheduled times also include taxi, winds and routing that neither model includes; the fixed note says so.
- **D27 (Flights). Add an "All routes at this scale" table and the per-route "matching latitude where flat equals globe" readout.** Both are plain outputs of the stated geometry. They are what lets a viewer see that one scale is chosen for the whole map (the table in 6.4.1 shows the break-even latitude is about 21°S to 28°S for the Southern routes and 51°N to 72°N for the routes within the Northern Hemisphere; the Sydney–Los Angeles route, which crosses the equator, gives 24°N). Without them the slider is a dial for one route at a time. It stays neutral because both columns and the schedules are always shown.
- **D28 (Flights phase 2). Flight-number lookup: AeroDataBox through a Worker proxy with a 7-day KV cache, direct Starter plan, $19 a month (6.4.9).** Needs Kyle's provider and budget decision before any key is made. The free marketplace plan is non-commercial and requires a visible credit, so keep it off the public site. FlightAware (actual flown tracks) needs the $100 a month Standard plan for a public site (Personal is for personal or academic use only); OpenSky's REST API is for non-profit research and education only. Terms read from the providers' public pages today; Kabir reads the full terms before a key is created.
- **D29 (Moon, round 3). The true-scale readout uses the instantaneous Moon distance from core, with the 384,400 km average beside it.** The distance swings between about 356,400 and 406,700 km; quoting only the mean would be wrong on most days. The brief's "about 30 Earth diameters" is the average (28.0 at the golden instant).
- **D30 (Moon, round 3). Flat Moon defaults stay 52 km at 5,000 km (the rounded figures, same as the flat Sun), cited to Wikipedia's "Modern flat Earth beliefs" (51 km across, 4,800 km up) and Shenton's 4,100 km for the Moon (Wikipedia).** The brief says about 51 km; I kept 52 for consistency with the approved Sun numbers. One constant to change if you prefer 51 and 4,800.
- **D31 (Moon, round 3). On the flat model the true-scale button is replaced by an optional "Show the whole disc".** The default is already true scale, and at 52 km the Moon is a speck, so the locator ring and the height line carry it (6.3.11 B). Heads-up on what the numbers will show: the stated flat geometry gives the Moon an apparent size of about 0.17° to 0.30° for London, Sydney, Quito and Hervey Bay, against about 0.56° for the globe model and an observed 0.49° to 0.56°. It is a straight output of the stated parameters; the copy shows both and the observed range and says nothing more.
- **D32 (Methods page). The principle "we never tune either model to fit or miss an observation" needs one honest exception, and the page states it.** The flat model's lit-circle radius (14,153 km) is not given by any source; I set it (D3) so the equator has a 12-hour day at the equinox, which is an anchor to an observation, chosen as the generous reading for the model. The approach text says "when we had to make a choice ourselves it is marked ours, with the reason", and the lit-circle row says exactly what it is. Alternative: keep the stronger wording and remove the 12-hour calibration, which would leave the lit radius with no defensible default. Tell me if you want that instead.
- **D33 (Methods page). RESOLVED 2026-12-17: flat Sun and Moon defaults are now the Flat Earth Wiki figures: 32 miles (51.499 km) across, 3,000 miles (4,828.032 km) up.** Karan read the wiki: the Sun and Moon pages say 32 miles across and only "several thousand miles" up; the 3,000 miles figure is on its "Distance to the Sun" page (straight-line model; 6,000 miles if light curves), so it is cited there, not on the Sun page. The wiki gives no Moon height, so the Moon uses the Sun's figure and the page says so (Shenton's 2,550 miles is listed beside it). **My rulings on the sub-decisions:** the Moon height follows the Sun (4,828 km); the star dome stays a separate round 5,000 km, marked "ours" (no source gives a star height, so I will not borrow the Sun's); the lit radius (14,153 km) is unchanged. Original text: align the flat defaults to the cited figures, if Karan confirms them on the FES wiki itself. The secondary sources give 32 miles = 51.50 km across and 3,000 miles = 4,828 km up; we use 52 km and 5,000 km. The change itself is two constants, but it shifts the golden values (4.6 flat sun tables, 6.3.4 Moon table, Karan's flat tests, Siddharth's baselines); I will regenerate them. Two sub-decisions for you: the star dome height (follow the Sun at 4,828 km, or stay a separate "ours" value of 5,000 km), and the Moon height (4,828 km like the Sun, or Shenton's 4,100 km).
- **D34 (Methods page). Pages generated from per-demo `methods.ts` data files, sources in `src/core/sources.ts`, a build check that fails on an unresolved source id.** The cost is that nothing can be added to the page without a source. If a flat-model statement cannot be sourced to a primary text, I delete the claim rather than soften it.

- **D35 (Over the horizon). The observer's view is a true-scale perspective of the true geometry in both panels, and the size of the effect is made visible by honest means, not by exaggerating the picture.** The hidden part is a micron for a person at 100 m and 50 m for a tower at 30 km; at the default 400 mm lens that is 0 px and 27 px. The demo shows pixels next to metres, offers "Zoom to see it", and puts any exaggeration in a profile strip that prints "Vertical scale xN" whenever N is not 1. Alternative: an exaggerate toggle on the observer's view itself; I recommend against it, because a stretched picture of a measured effect invites the wrong argument in both directions.
- **D36 (Over the horizon). Both panels share one aim and one lens.** The aim is at the target's mid-height along straight rays; the lens is the horizontal field of view of each panel (so Side by side shows the same angle in each half and a narrower picture). Neither panel aims at its own model's answer.
- **D37 (Over the horizon). Refraction applies to the globe view only; the flat view uses straight light (consistent with Demo 2's note).** The flat model states no rule for refraction, and applying the globe's curved-ray correction to a plane gives no horizon at all (a horizontal ray meets the water at 12.9 km for an eye at 1.7 m and k = 0.13), so I did not invent one. The card says so. Alternative: let the viewer apply "the same air" to the flat view as an advanced option; the result is a bowl, not a plane, and I would want Kyle's view first.
- **D38 (Over the horizon). Flat "too small to see" is the 1-arcminute eye limit and a one-pixel limit, both shown, because the first is not meaningful through a lens.** With the unaided eye the flat model makes a 1.8 m person vanish at 6.2 km, a 20 m ship at 69 km; the globe model hides the person at 9.4 km and the ship at 20.6 km (k = 0). With a 3,000 mm lens neither limit applies at these distances. The card shows both models' distances side by side and says nothing more.
- **D39 (Over the horizon). Module contract additions: `usesLocation`, `compareModels` (a "Side by side" Model option), `DemoLens` (a per-demo lens range with a save-and-restore), `StageApi.setMainPassEnabled`.** `usesLocation` was assumed to exist in the brief but did not; it is now declared (optional, default true). Alternative to `DemoLens`: widen the shared lens range globally to 0.2 degrees; I recommend against it, because a viewer who zooms to 3,000 mm here would arrive in Star trails at 0.7 degrees.

- **D40 (Lunar eclipse). The shadow is two cones about the Sun-Earth axis, enlarged by one factor k for the Earth's atmosphere; default k = 1.01, which is NASA's own stated rule (shadow.html, eq. 1-5 and 1-6), adjustable 0 to 2%.** Checked on the 2025-09-07 eclipse against NASA's contact list: at 1% every contact is within 40 s; at 0% and 2% they are off by up to 97 s and 117 s; USNO's table uses another convention and differs from NASA's by up to 1.5 minutes. The Methods page shows the three rows. (An earlier draft of this note called the default "ours" and NASA's rule "2%"; both were wrong, see 6.8.2.)
- **D41 (Lunar eclipse). The colour and brightness of totality are a labelled illustration (Danjon L 0 to 4, default 2), never a prediction;** the penumbra ramp is also labelled an approximation.
- **D42 (Lunar eclipse). Outside view defaults to a diagram (distances along the line shortened ×7.5, widths true, labelled), with a "Show true scale" button, as in the Moon demo (D29).** Option: true scale only (the Earth is then about a hundredth of the width). Recommended: diagram with the button.
- **D43 (Lunar eclipse). The flat model renders only what its sources state.** Where they state a size and a path, it is drawn as stated with adjustable figures; where they state none, the panel says so in one sentence and shows only the model's local Sun and Moon positions at the published contact times. No commentary.
- **D44 (Lunar eclipse). Selenelion presets are precomputed per catalogued eclipse (a grid search, not run in the browser) and shown with the numbers: true and apparent altitudes, refraction, parallax.** For 2025-09-07 the first computed candidates are near 38°S 18°E at U1 and near 8°N 150°E at U4 (both limbs about +0.7°, no horizon dip); Unverified against Horizons until Siddharth's oracle.

- **D45 (Flights round 2). The comparison has an optional "Time not spent at cruise", 0 to 60 min, default 0, basis ours.** The published times are gate to gate; 30 minutes moves the globe figures by 4 to 7 points. Default 0 keeps the brief's "taxi time not modelled"; the control makes the offset visible instead of hidden. Option: omit it and only state the limit. Recommended: include.
- **D46 (Flights round 2). A switch "Each flight | Both directions averaged".** Winds and padding make a route's two directions differ by 8% to 26% of the mean speed on the globe model alone; the mean of the two times cancels a steady wind to first order. Default each flight, as the brief. Option: omit. Recommended: include (cheap, and it makes the north-south pattern readable without a wind argument).
- **D47 (Flights round 2). The chart's x is the latitude of the great-circle midpoint (not the endpoint mean) and its y is speed needed in both modes; the two modes show the same percentage.** Stated on the page, tested.

- **D48 (Moon round 4). "Lock the Moon's face to a place" aims the face axis from the Moon at the chosen ground point and keeps, for an observer at that place, the tilt the flat model's own face rule gives them there; it is a what-if, off by default, flat model only, with its own place picker.** The only face statement we found in the flat sources (FES wiki, Electromagnetic Acceleration) says everyone sees the face pointing straight down because light bends upward; no source turns the Moon toward one place. Option: no tilt rule (north up at the lock place), which hides the changing tilt over the night. Recommended: as built.
- **D49 (Moon round 4). The panel states what the wiki says (everyone sees the downward face because light bends), not "the Moon's face is turned toward observers".** The brief's sentence would attribute a claim the source does not make. Needs Arjun's nod for the neutral wording.
- **D50 (Moon round 4). "Show true scale" keeps the viewer's own view direction (no orbit to side-on); distance and target only, via an optional engine override that never touches the camera's own state.** The return to the previous pose is therefore exact. Option: orbit side-on as 6.3.11 said (needs an orientation override as well). Recommended: as built.

- **D51 (Demo 7). The whole picture is a pure function of one number p (0 to N − 1); the slider sets it, Previous, Next, the keys and the tour animate it.** No animation state, so scrubbing, stepping and the tour cannot disagree, and the oracle tests `frameAt(p)` directly. Option: a separate step index plus a tween (simpler to read, but it needs a second state for dragging).
- **D52 (Demo 7). The picture's size is the layout's (desktop, tablet, phone: Aditya's drawing areas and object heights), and every card figure refers to that picture and says so.** The first draft fixed a 16:9 frame so the figures would never change with the screen; the phone's drawing area is almost square, so a fixed frame would show a smaller object than the design intends. Cost: the same step shows different "drop at the edge" figures on a phone and on a desktop, each true for its picture; the oracle takes `aspect` and `fill`. A cited width may widen the frame, a drawn one never does.
- **D53 (Demo 7). Frames get larger at every step but the first (person to car, a slight zoom in).** The brief's order also zoomed in at the tree (116 m after the Statue of Liberty's 93 m): the Statue now comes first. A tree, house or lighthouse is not a step where no primary page gives the height (no house: a double-decker bus stands in). Option: a named house with a published height, if Kyle wants one.
- **D54 (Demo 7). The curve is drawn from the stable drop `x² / (R + sqrt(R² − x²))` and sampled in angle; nothing is magnified, there is no exaggeration control.** The point of the demo is that the lines coincide until the scale is large; a gap under a pixel is stated on the card, not enlarged. Option: an "exaggerate the gap" control as in Over the horizon (rejected: it would undo the point).
- **D55 (Demo 7). Step 17 (Earth and Moon at the Moon's true distance) is optional, and "the width of the contiguous United States" is the USGS arc of 2,892 statute miles (4,654 km, West Quoddy Head to Point Arena, to mean sea level), with its chord.** Arjun decides whether step 17 ships.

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
| Moon texture mirrored or rotated on the sphere (Demo 3) | The inset shows the wrong orientation, which would misstate both models | Crisium/Tycho test before anything else (U3c); the "N" tick read-back against `rollDeg`; golden rows |
| Moon series or pole model error (Demo 3) | Roll off by more than expected | Pole model checked against Horizons (0.03°); Karan's series tested against the same rows; tolerances stated |
| Zenith pass spins the image fast (Demo 3) | Looks like a flip | It is continuous and physical (at most about 3.4° per frame at 60 fps in the London to Sydney case); guard the exact-zenith singularity; Siddharth tests continuity |
| Disc scale k leaks into other demos (Demo 4) | Demos 1 to 3 change size or break the light-radius calibration | Per-demo only; the module resets k on dispose; Siddharth compares a Demo 1 screenshot after visiting Demo 4 |
| A published flight time is read as an observation of distance (Demo 4) | Copy takes a side, or the numbers mislead | "What airlines schedule" heading, the fixed note on taxi, winds and routing, both models always shown, every time sourced and dated |
| Schedules and flight numbers change (Demo 4) | The card goes stale | Each record carries its schedule period and the date it was read; Karan's skip-if-not-citable rule; refresh before each release |
| Provider terms (phase 2) | A key on a public site breaks a licence | Paid plan with commercial use, 7-day cache cap, Kabir reads the full terms first (D28) |
| Float32 jitter at Earth scale (Demo 5) | The hidden part shimmers or the target wobbles | All positions in doubles in the eye frame, rounded after subtraction; nothing Earth-centred reaches the GPU (6.6.3); a precision test |
| The effect is invisible at true scale (Demo 5) | Viewers conclude "nothing happens", or the opposite after a stretched picture | Pixels beside metres, "Zoom to see it", the telephoto marks, the labelled vertical-scale strip (D35) |
| Published calculators disagree with ours (Demo 5) | Looks like an error | Exact formula; cross-check states each page's formula and radius; the difference is explained, not hidden |
| Flat refraction wording (Demo 5) | Read as taking a side | D37; states what the flat model says and what we did not model; Kabir reads it |

## 15. Later (not v1, noted so the module system does not block them)

The brief's later list fits the contracts without change: Polaris altitude vs latitude, midnight sun and polar night, flights drawn on both maps (now Demo 4, section 6.4; an `overlay` layer plus `greatCircle`), horizon drop (needs a local scene at the observer, the third render pass can host it), moon phases (adds `moonEquatorial` to core), time zones and day/night now (reuses the terminator), lunar eclipse. Each is a folder in `src/demos/` and one registry line.
