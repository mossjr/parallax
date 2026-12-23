/**
 * CONTRACT: the demo-module boundary (shell, stage, panel, audio). Written by Vikram, implemented by Rohan.
 * Pure sky maths lives behind SkyCoreApi in ./core and is imported by demos through ctx.core.
 * Only type imports from three here, so this file costs nothing at runtime.
 */
import type { Group, IUniform, PerspectiveCamera, Scene, Vector2, Vector3, Vector4 } from 'three';
import type { FlatParams, LatLon, ModelKind, PhotoRecord, Place, SkyCoreApi, Vec3 } from './core';

/* ------------------------------------------------------------------ shared state */

export type ViewMode = 'outside' | 'observer';
export type QualityTier = 'high' | 'balanced' | 'low';

/** The one source of truth for everything the shared controls own. Demos read it and may patch their own slices. */
export interface SharedState {
  /** The observation point. Changing it triggers the eased fly-to in both models. */
  place: Place;
  /** Requested model. The stage animates the morph towards it. */
  model: ModelKind;
  view: ViewMode;
  /**
   * Observer view look direction (target; the camera eases towards it).
   * fovDeg is the HORIZONTAL field of view of the lens (round 2, item 14), 10..180, default 39.6 (50 mm). It was a vertical angle
   * before this change: the stage converts with LensApi.vFovFromHFov. Shared by every demo and saved in settings.
   */
  look: { azDeg: number; altDeg: number; fovDeg: number };
  /** Simulated clock. Star trails drives rate; sunrise/sunset drives epochMs. */
  time: { epochMs: number; rateSecPerSec: number; playing: boolean };
  flat: FlatParams;
  quality: QualityTier;
  /** From prefers-reduced-motion, user-overridable in settings. */
  reducedMotion: boolean;
  /** When true a click on the model picks a new place (disabled while morphing). */
  pickMode: boolean;
  /**
   * Demo 5. Only meaningful when the open demo declares `compareModels`: true = "Side by side" (both models on screen at once).
   * Absent or false: one model, as `model` says.
   */
  compare?: boolean;
  /**
   * How a change of `place` is presented. 'fly' (default when absent): the eased fly-to. 'follow': the pin and observer frame
   * move immediately and the camera does not fly. Demo 3 sets 'follow' while the observer drifts, and restores 'fly' on stop and exit.
   */
  placeMotion?: 'fly' | 'follow';
}

export interface Store<T> {
  get(): Readonly<T>;
  /** Shallow-merge. Nested objects are replaced, not merged, so pass the whole slice. */
  set(patch: Partial<T>): void;
  /** Called after every change, once per microtask, with the previous value. Returns an unsubscribe function. */
  subscribe(listener: (next: Readonly<T>, prev: Readonly<T>) => void): () => void;
}

/* ------------------------------------------------------------------ lifecycle helpers */

export interface Disposable {
  dispose(): void;
}

/** Everything a demo creates goes through its scope, so exit() cannot leak. */
export interface DisposableScope {
  /** Adds the object to a stage layer and, on dispose, removes it and frees geometry, materials and textures. */
  add<T extends import('three').Object3D>(layer: Group, object: T): T;
  /** Registers any other cleanup: listeners, timers, DOM nodes. Runs in reverse order. */
  onDispose(fn: () => void): void;
}

export interface FrameInfo {
  /** Real seconds since the last frame, clamped to 0.1. */
  dt: number;
  /** Simulated seconds advanced this frame (dt * rate when playing, else 0). */
  simDt: number;
  /** Simulated UTC epoch ms at the end of this frame. */
  epochMs: number;
  /** Current morph, 0 = globe, 1 = disc. Animated; not the same as state.model. */
  morph: number;
  mode: 'title' | 'outside' | 'observer' | 'transition';
  state: Readonly<SharedState>;
}

/* ------------------------------------------------------------------ panel (declarative, rendered by ui/panel) */

export type IconName = string; // keys into src/ui/icons.ts; Aditya's set

export interface ControlBase {
  id: string;
  label: string;
  /** One line of help, shown on focus/hover. Neutral wording. */
  hint?: string;
  disabled?: boolean;
}

export type Control =
  | (ControlBase & { type: 'segmented'; options: { value: string; label: string; icon?: IconName }[]; value: string; onChange(v: string): void })
  | (ControlBase & {
      type: 'slider';
      min: number;
      max: number;
      step: number;
      value: number;
      format?: (v: number) => string;
      onChange(v: number): void;
      /** Labelled ticks on the track (the lens slider). */
      marks?: { value: number; label: string; detail?: string; /** Drawn bolder (the default mark). */ emphasis?: boolean }[];
      /** true: the marks are equally spaced along the track and the value is piecewise-linear between them. false/absent: positions follow min..max. */
      marksEvenly?: boolean;
      /** Magnetic snap to a mark when the thumb is within this many value units. Holding Alt bypasses it. */
      snapWithin?: number;
      /** The short value shown beside the label on a marked slider (the long readout is `format`, on its own line). Default: the value rounded, in degrees. */
      shortFormat?: (v: number) => string;
    })
  | (ControlBase & { type: 'toggle'; value: boolean; onChange(v: boolean): void })
  /** Exactly one 'primary' per panel is allowed (the renderer asserts this in dev). */
  | (ControlBase & { type: 'button'; variant: 'primary' | 'secondary' | 'ghost'; icon?: IconName; onClick(): void })
  | (ControlBase & { type: 'datetime'; value: number; timeZone?: string; onChange(epochMs: number): void })
  | (ControlBase & { type: 'readout'; value: string; unit?: string; tone?: 'default' | 'model-globe' | 'model-flat' | 'observed' })
  | (ControlBase & { type: 'note'; text: string })
  /** A place picker: current place, optional one-click presets, and the same search box as the Place section. Update the shown name with panel.update(id, { value: place.name }). */
  | PlaceControl
  /** Escape hatch for things like the photo card. Must build DOM with textContent, never innerHTML. */
  | (ControlBase & { type: 'custom'; mount(el: HTMLElement): Disposable });

/**
 * Demo 3 (U3). Place picker: the current place, optional one-click presets, and the same search combobox as the shell's Place section.
 * Part of the Control union, with a renderer case in ui/panel.ts.
 */
export type PlaceControl = ControlBase & { type: 'place'; value: Place | null; presets?: Place[]; onChange(p: Place): void };

export interface PanelSection {
  id: string;
  title: string;
  /** Shown on the collapsed rail as a bead. */
  icon: IconName;
  collapsible?: boolean;
  defaultOpen?: boolean;
  /** Demo 9. Called after the section opens or closes, by the person or by `setSectionOpen` (a screen whose sections are one accordion with a tab strip keeps the two in step). */
  onToggle?(open: boolean): void;
  controls: Control[];
}

/** Handle returned to the demo so it can push changes without re-rendering the whole panel. */
export interface PanelHandle {
  /** Update a readout, slider value, segmented value, toggle, or button label. Cheap; the renderer batches to one rAF. */
  update(
    controlId: string,
    patch: { value?: string | number | boolean; label?: string; disabled?: boolean; hidden?: boolean; none?: boolean; hint?: string | null; busy?: boolean; action?: { label: string; onClick: () => void } | null },
  ): void;
  /** Replace a whole section (e.g. when the observer moves from north to south and the hint text changes). */
  replaceSection(section: PanelSection): void;
  /** Open or close a section by id (a screen whose section opens by the map chosen keeps it in step when the map changes live, as a fresh load would have it). */
  setSectionOpen?(id: string, open: boolean): void;
}

/* ------------------------------------------------------------------ stage (three.js side, owned by Rohan) */

/** Uniform objects shared by reference by every sky material. The stage updates .value once per frame. */
export interface SkyUniforms {
  /** Greenwich sidereal angle, radians. Sky rotation about +Y is -uGmst. */
  uGmst: IUniform<number>;
  /** 0 = globe, 1 = disc. */
  uMorph: IUniform<number>;
  /** Unit vector from Earth centre towards the sun, in the Earth-fixed scene frame. */
  uSunDir: IUniform<Vector3>;
  /** Flat-model sun position in scene units. */
  uSunPos: IUniform<Vector3>;
  /** x sunHeight, y lightRadius, z starApexHeight, w dome (1) or plane (0), all in scene units. */
  uFlat: IUniform<Vector4>;
  /** The disc scale k as drawn this frame (ARCHITECTURE 6.10), 1 = the usual disc. The flat star dome is placed at k times the disc radius. */
  uDiscK: IUniform<number>;
  /** The flat map the stars are placed on (ARCHITECTURE 6.11.9): 0 a disc about one centre (the monopole, the infinite plane), 1 two discs (bi-polar), 2 the periodic rectangle (no centre). */
  uMapKind: IUniform<number>;
  /** The rectangle seen from the ground: x = the observer's map x when on (a star is drawn at the nearest east-west copy), y = 1 on, 0 off. */
  uWrapObs: IUniform<Vector2>;
  /** Opacity of the globe star sphere and the flat dome; cross-faded during a model change. */
  uAlphaGlobe: IUniform<number>;
  uAlphaFlat: IUniform<number>;
  /** Seconds, for shader noise only. Never drives the astronomy. */
  uTime: IUniform<number>;
  /** Demo 6. Unit vector from the Earth's centre toward the Moon, Earth-fixed scene frame. Only read while uMoonRegion is on. */
  uMoonDir: IUniform<Vector3>;
  /** Demo 6. 0 (default) = off; 1 = tint the part of the globe where the Moon is above the horizon (the Moon's parallax and refraction ignored). */
  uMoonRegion: IUniform<number>;
}

export interface LabelSpec {
  id: string;
  text: string;
  /** Second line, smaller, e.g. "South Star (faint)". */
  detail?: string;
  kind: 'star' | 'pole' | 'compass' | 'sun' | 'moon' | 'place';
  /** A body that is a What-if on this map (ARCHITECTURE 6.11.9): a dashed label and a dashed ring about it; its text names it "what if". */
  whatIf?: (f: FrameInfo) => boolean;
  /**
   * Write the label's anchor in the SAME space the camera renders in (observer space when in observer view,
   * world space when outside). Return false to hide this frame. Called once per frame per visible label.
   */
  anchor(out: Vector3, f: FrameInfo): boolean;
}
export interface LabelApi {
  set(spec: LabelSpec): void;
  remove(id: string): void;
}

export interface StageApi {
  /**
   * Layers. 'earth' holds the morphing surface (owned by the stage). Demos add to:
   *  - skyGlobe: directions on a unit sphere, drawn camera-centred, rotated by -uGmst. Infinite distance.
   *  - skyFlat:  real positions in world space (scene units), drawn with parallax.
   *  - overlay:  markers, rings, cones in world space (outside view only).
   */
  layers: { earth: Group; skyGlobe: Group; skyFlat: Group; overlay: Group };
  uniforms: SkyUniforms;
  readonly camera: PerspectiveCamera;
  /** Current morph, 0..1. */
  readonly morph: number;
  /** True while the picture is drawn through the fisheye path (several cube faces a frame): demos with heavy geometry draw it coarser. */
  readonly fisheyeActive: boolean;
  /** The viewer's lens now: horizontal field of view, degrees. */
  readonly lensHFov: number;
  /** Cast a ray from normalised device coordinates onto the current surface. null while morphing or off the model. */
  pick(ndcX: number, ndcY: number): LatLon | null;
  requestRender(): void;
  /**
   * Demo 3. Implemented (U3a).
   * Eases the opacity of the Earth surface (1 = opaque). Time constant about 0.3 s (0.12 s with reduced motion). Does not touch the sky layers.
   */
  setEarthOpacity(alpha01: number): void;
  /** Draws an extra scene through its own camera into a rectangle of the canvas (scissor viewport), after the main pass. */
  addInset(spec: InsetSpec): InsetHandle;
  /**
   * Eases the outside camera so a bounding sphere fills the view (target and distance only; yaw and pitch are the user's).
   * Instant with reduced motion. Never called every frame: only on enter, on a change of cities, and on a model change.
   */
  frameBounds(center: Vec3, radius: number): void;
  /** ARCHITECTURE 6.11: the flat map the screen is drawn on (null: the monopole disc), and the centre and radius of the flat picture at the scale it is easing to. */
  readonly flatMap: import("../engine/flatMap").FlatMapSurface | null;
  flatBox(): { cx: number; cz: number; radius: number };
  /**
   * Demo 4. Optional until U4 lands, then required. Scales the DISC only, in X and Z, by (1 - t) + t * k at morph t (the globe is untouched;
   * k = 1 is today's disc). Applies to the Earth mesh, its picking and its labels. Default 1; the module resets it to 1 on dispose.
   * CPU twin: core `surfacePointScaled` (K4e; Karan's `discPointScaled` is the t = 1 case). Eased with the same time constant as setEarthOpacity.
   */
  setDiscScale?(k: number): void;
  /** Demo 4. The disc scale as drawn this frame (eased toward the last `setDiscScale`). 1 when never set. */
  readonly discScale?: number;
  /** ARCHITECTURE 6.10 (D59). The shared flat parameters plus the scale actually drawn this frame (`discK`), so anything that moves with the ground (the Sun, stars, Moon, markers) is placed for the same scale as the Earth while it eases. FrameInfo.state.flat is the same object. */
  flatNow?(): FlatParams;
  /**
   * ARCHITECTURE 6.11.9. The matrix that takes a flat-sky world point (core's Sun, Moon and star positions: Earth-fixed, GMST already in) to the observer's own space on the map showing
   * (the map's frame at the place, not always the monopole's), and `foldToObserver`, which moves an x on the periodic rectangle to the east-west copy nearest the observer (D70; other maps unchanged).
   */
  /** Where a ground point is at this morph on the map showing, scene units (the CPU twin of the Earth's vertex shader). */
  /** A ground point's position and east / north / up at this morph on the map showing: what a pin, a ring, a label or a sightline stands on. */
  surfaceFrame?(lat: number, lon: number, t?: number, out?: { position: { x: number; y: number; z: number }; east: { x: number; y: number; z: number }; north: { x: number; y: number; z: number }; up: { x: number; y: number; z: number } }): { position: { x: number; y: number; z: number }; east: { x: number; y: number; z: number }; north: { x: number; y: number; z: number }; up: { x: number; y: number; z: number } };
  surfacePoint?(lat: number, lon: number, t?: number, out?: { x: number; y: number; z: number }): { x: number; y: number; z: number };
  observerFlatMatrix?(lat: number, lon: number, out: import("three").Matrix4): import("three").Matrix4;
  foldToObserver?(x: number, lat: number, lon: number): number;
  /** The turn of the flat sky layer (radians): -GMST about the one centre of the monopole and the plane, none on the bi-polar map and the rectangle. A demo that puts a body fixed to the Earth's frame into the layer turns it by the opposite. */
  readonly flatSkyTurn?: number;
  /** Demos with no observer place (4 and 5) hide the pin; the module sets it back to true on dispose. */
  setPinVisible?(on: boolean): void;
  /** Demo 6. Moves the outside picture's centre down (positive) or up (negative) by this share of the height, eased, so a dock along the bottom does not cover it. The module sets it back to 0 on dispose. */
  setVerticalShift?(frac: number): void;
  /**
   * Demo 5. Optional until U5 lands, then required. false: the stage skips its own pass (Earth, sky, observer ground, labels) and only
   * clears the canvas and draws insets, so a demo that owns its picture (no place, no Earth) renders through `addInset` rectangles
   * (the split view uses two). Default true; the module sets it back to true on dispose.
   */
  setMainPassEnabled?(on: boolean): void;
  /** Star trails "Reference". 'earth' (default): the model holds still and the sky turns. 'stars': outside view only, the camera turns with the sky so the stars hold still and the model turns. 'observer' (Moon face): outside view only, the camera rides with the observer so the pin keeps its screen spot and its up while the model moves and turns underneath. The demo sets it back to 'earth' on dispose. */
  setReferenceFrame?(frame: "earth" | "stars" | "observer"): void;
  /** Demo 8 (6.12.3, D75). Reference: Space. The outside camera turns by the inverse of `getQ` (the ground's accumulated turn, filled in every frame): the camera is fixed in space and the ground turns. null: back to the ground's frame, eased over 0.5 s (at once in reduced motion). The module sets it to null on dispose. */
  setSpaceFrame?(getQ: ((out: import("three").Quaternion) => void) | null): void;
  /** Demo 8 (6.12.4, D77). See DragHandler. The module sets it to null on dispose. */
  setDragHandler?(h: DragHandler | null): void;
  /** Demo 8. Where the ray through a screen point meets the ground, in the ground's own frame (the unit sphere on the globe, the plane y = 0 on the disc); false on a miss or in the observer view. */
  rayToSurface?(ndcX: number, ndcY: number, out: { x: number; y: number; z: number }): boolean;
  /**
   * Demo 3, "Show true scale". Optional. Moves the OUTSIDE camera toward `target` (scene units) and `distance`, along the viewer's own viewing direction
   * (yaw, pitch and roll are the viewer's, untouched). `blend` 0 is the camera exactly as the viewer has it, 1 is fully at target and distance (the distance
   * is blended in log space), and the far plane is widened with it. The camera's own state is never changed, so `null` (or blend 0) hands the view back
   * exactly as it was. The module sets it to null when it finishes and on dispose.
   */
  setOutsideOverride?(o: { target: Vec3; distance: number; blend: number } | null): void;
}

/**
 * Demo 8. A hook ahead of the camera's orbit. `down` is offered a plain primary-button press on the canvas in the outside view (not right-drag, Shift-drag, two fingers or the wheel);
 * returning true takes the gesture (the pointer is captured and the camera does not orbit); `move` and `up` follow until the pointer is released. `click` is offered a press that
 * did not move (the module's own, before the shell's); true takes it. `key` is offered a key press while the canvas has focus; true takes it. Coordinates are NDC (-1 to 1, y up).
 */
export interface DragHandler {
  down(ndcX: number, ndcY: number): boolean;
  move(ndcX: number, ndcY: number): void;
  up(): void;
  click?(ndcX: number, ndcY: number): boolean;
  key?(key: string, shift: boolean): boolean;
}

export interface InsetSpec {
  scene: Scene;
  camera: PerspectiveCamera;
  /** CSS-pixel rectangle on the canvas, origin top-left. Read every frame (the panel can move). null = skip this frame. */
  rect(): { x: number; y: number; w: number; h: number } | null;
}
export interface InsetHandle extends Disposable {
  /** Ask for a repaint after the demo changed the inset scene (render on demand). */
  invalidate(): void;
}

/* ------------------------------------------------------------------ audio (owned by Rohan) */

export type SfxName = 'hover' | 'tick' | 'select' | 'toggle' | 'back' | 'flyStart' | 'flyEnd' | 'morph';
export type AudioBus = 'music' | 'sfx';

export interface SoundtrackTrack {
  id: string;
  title: string;
  artist: string;
  /** Shown in Credits. Required for every track. */
  licence: string;
  /** Path under /audio/. */
  file: string;
  scene: 'title' | 'demo' | 'any';
  loop: boolean;
  /** Per-track trim so Kyle's tracks sit at equal loudness. */
  gainDb: number;
  fadeMs?: number;
}
/** /audio/soundtrack.json. An empty tracks array is valid: the procedural ambience plays instead. */
export interface SoundtrackManifest {
  version: 1;
  tracks: SoundtrackTrack[];
}

export interface AudioApi {
  readonly state: 'locked' | 'running' | 'suspended';
  /** Call from a user gesture (the title screen's first click). Idempotent. */
  unlock(): Promise<void>;
  sfx(name: SfxName, opts?: { gain?: number; pan?: number }): void;
  setVolume(bus: AudioBus, value01: number): void;
  getVolume(bus: AudioBus): number;
  /** Master mute for all audio. Fades in about 150 ms and leaves the bus volumes alone. */
  readonly isMuted: boolean;
  setMuted(muted: boolean): void;
  onMute(cb: (muted: boolean) => void): () => void;
  /** Cross-fades to the scene's track (or the generated ambience when the manifest has none). */
  playScene(scene: 'title' | 'demo'): void;
  /** The mini player's shuffle (the Settings reset puts it back to on). Optional so test doubles need not provide it. */
  setShuffle?(on: boolean): void;
}

/* ------------------------------------------------------------------ demo module */

export interface DemoMeta {
  /** URL-safe, permanent. */
  id: string;
  title: string;
  /** One line on the menu card. Neutral wording. */
  blurb: string;
  order: number;
  icon: IconName;
  /** Which photo set the shared "What cameras record" card draws from. Null for a demo with no photographs (it has its own card instead). */
  photoDemo: PhotoRecord['demo'] | null;
  status: 'ready' | 'soon';
  /** ARCHITECTURE 6.10 (D58). Where the shared disc scale starts on this screen while the person has not chosen one: a match latitude, -75 to 90. Default 90 (the pole, k = 1). Flights: 0 (the equator). */
  defaultMatchLatDeg?: number;
  /**
   * Demo 5 (round 3). Default true. false: the demo has no place on Earth (a controlled scene), so the shell hides the Place section
   * and the pin, and does not run the fly-to. The demo owns what is drawn (see StageApi.setMainPassEnabled).
   */
  usesLocation?: boolean;
  /**
   * Demo 5. true: the Model switch gets a third option, "Side by side", before Globe and Flat. It writes SharedState.compare = true
   * (and Globe or Flat write it false and set `model` as before). The demo draws one viewport per model.
   */
  compareModels?: boolean;
  /** Demo 5. A different range for the global lens slider while this demo is open (see ARCHITECTURE 6.6.6). Absent: the global range. */
  lens?: DemoLens;
}

/** Extra range and marks for the lens slider in one demo. The shell clamps the shared lens to this range on enter and restores the previous value on exit. */
export interface DemoLens {
  /** Smallest horizontal field of view allowed, degrees (the global minimum is 10). */
  minDeg: number;
  /** The lens value the demo starts with, degrees. */
  defaultDeg: number;
  /** Added to the six standard marks. focalMm is the full-frame equivalent; hFovDeg = 2 atan(18 / focalMm). */
  extraMarks: { key: string; label: string; focalMm: number; hFovDeg: number }[];
}

export interface DemoContext {
  state: Store<SharedState>;
  core: SkyCoreApi;
  stage: StageApi;
  panel: PanelHandle;
  labels: LabelApi;
  audio: AudioApi;
  scope: DisposableScope;
  photos: readonly PhotoRecord[];
  /** Aborted when the user leaves the demo. Pass it to fetch and long awaits. */
  signal: AbortSignal;
  /**
   * Demo 3. A positioned div above the canvas and below the panel (pointer-events: none; children may opt in), emptied on exit.
   * Home of the inset frame, which must NOT sit inside the glass panel (backdrop-filter would blur the inset).
   */
  overlayRoot: HTMLElement;
}

/** A body the Observer view can lock on to. Direction as seen by this observer, in the active model, degrees; altitude may be negative. */
export interface LockTarget {
  /** Short name on the chip, e.g. "Sun". */
  label: string;
  azDeg: number;
  altDeg: number;
  /** true: while the lock is on and the body is below the horizon, the shell ghosts the ground so the body can be seen through it (ARCHITECTURE 5.10). The Moon demo does its own ghosting and leaves this off. */
  ghostGround?: boolean;
}

export interface DemoInstance {
  /** Demo-specific panel sections. The shell wraps them: Place, Model, View above; Photos, Parameters, Sound below. */
  sections(): PanelSection[];
  /** Load data, build GPU objects (through ctx.scope), set demo defaults on the shared state. */
  enter(): Promise<void>;
  /** Every frame while this demo is active, after the stage has updated uniforms. No allocation here. */
  update(f: FrameInfo): void;
  /** Optional: react to shared changes (place, model, view, flat params). */
  onShared?(next: Readonly<SharedState>, prev: Readonly<SharedState>): void;
  /** For the photo card: what the camera is facing, if the demo knows. */
  photoQuery?(): { facingAzDeg?: number };
  /**
   * Round 3 item 1. A body the Observer view can lock on to (ARCHITECTURE 5.10): the demo returns where it is for the current observer,
   * time and model, every frame. The shell adds a chip with `label` to the look bar; clicking it locks the look on the body, a drag or any
   * look preset releases it. Return null when there is nothing to lock on to. No allocation in the common case is expected, but one
   * small object per frame is acceptable.
   */
  lockTarget?(f: FrameInfo): LockTarget | null;
  /** Hide and pause. The shell calls dispose() right after; the split exists so a future "keep warm" is possible. */
  exit(): void;
  dispose(): void;
}

export interface DemoModule {
  meta: DemoMeta;
  create(ctx: DemoContext): DemoInstance;
}

/** src/demos/registry.ts: the ONLY place demos are listed. */
export interface DemoEntry {
  meta: DemoMeta;
  /** Dynamic import so each demo is its own chunk: () => import('./star-trails'). Default export is the DemoModule. */
  load(): Promise<{ default: DemoModule }>;
  /**
   * The demo's "Methods & sources" text (ARCHITECTURE 6.5): () => import('./star-trails/methods').then((m) => m.methods).
   * Optional until every demo has one, then required. The file is PURE DATA: no DOM, no three.js, no side effects, so the static
   * `/methods` page can be generated at build time by importing it in Node.
   */
  methods?(): Promise<MethodsBlock>;
}

/* ------------------------------------------------------------------ methods and sources (round 3) */

/** Key into `src/core/sources.ts` (Karan): one record per cited source, with its URL and the date it was read. */
export type SourceId = string;

/** One cited source. Short quotes only, always attributed (Kabir's rule). */
export interface SourceEntry {
  id: SourceId;
  side: 'globe' | 'flat' | 'observation' | 'tool';
  title: string;
  author?: string;
  year?: string;
  publisher?: string;
  /** https only. */
  url: string;
  /** YYYY-MM-DD the page was read. */
  retrieved: string;
  /** Page, chapter, section or table, so a reader can find the passage. */
  locator?: string;
  licence?: string;
  /** A quotation of at most about 25 words, only where the figure is stated in words. */
  quote?: string;
  /** What this source is used for in the app. */
  usedFor: string;
}

/** A statement of fact about a model or an observation, with the sources that support it. A claim with no resolvable source does not ship. */
export interface MethodsClaim {
  text: string;
  sources: SourceId[];
}

export interface MethodsParam {
  label: string;
  /** The parameter's key in the app (e.g. 'sunHeightKm'), so a test can compare this row with the live control's default, min and max. */
  key?: string;
  unit?: string;
  /** READ FROM THE SAME CONSTANT THE APP USES (e.g. core.DEFAULT_FLAT_PARAMS.sunHeightKm), never typed again, so page and app cannot disagree. */
  default: number | string;
  /** Adjustable range in the app, or omitted if fixed. */
  min?: number;
  max?: number;
  /** stated-by-model: a model's own published number. commonly-cited: a model gives none, so this is its most commonly cited figure. ours: our own choice. measured: from an ephemeris or a catalogue. */
  basis: 'stated-by-model' | 'commonly-cited' | 'ours' | 'measured';
  /** One plain sentence: why this value, and what moves if it changes. */
  why: string;
  sources?: SourceId[];
}

/** Where cited flat-model sources give different values. Both are listed, and we say which we used and why. */
export interface MethodsDisagreement {
  what: string;
  values: { value: string; source: SourceId }[];
  chosen: string;
  why: string;
}

export interface MethodsBlock {
  demoId: string;
  /** Two or three plain sentences: what this demo compares. */
  summary: string;
  globe: MethodsClaim[];
  flat: MethodsClaim[];
  params: MethodsParam[];
  /** The idea in one or two plain sentences; the formulas sit under "Show the maths". */
  maths: { plain: string; formulas: { label: string; text: string; where?: string }[] };
  /** What cameras record: the page lists this demo's photographs and credits automatically from photos.json (photoDemo), so only the framing sentence goes here. */
  cameras: { text: string; photoDemo: PhotoRecord['demo'] | null; sources?: SourceId[] };
  /** What the demo leaves out or simplifies, one plain sentence each. */
  limits: string[];
  disagreements?: MethodsDisagreement[];
}

/* ------------------------------------------------------------------ routing */

export type Screen = 'title' | 'menu' | 'demo';
export interface Route {
  screen: Screen;
  demoId?: string;
}

/** Helper type so tests and the dev harness can build a state without three. */
export type { Vec3 };
