import * as THREE from "three";
import type { DragHandler, FrameInfo, InsetHandle, InsetSpec, QualityTier, SharedState, SkyUniforms, StageApi, Store } from "../contracts/app";
import type { FlatParams, LatLon, SkyCoreApi, Vec3 } from "../contracts/core";
import { clampMatchLat, lightRadiusScene, matchScale } from "../core/disc-scale";
import { CameraController } from "./camera";
import { EarthMesh } from "./earth";
import { easeInOutCubic, smoothstep } from "./flight";
import { LabelLayer } from "./labels";
import { morphFrame, type MorphFrame } from "./morph";
import { ObserverReference } from "./observer-reference";
import { ObserverGround, observerFromFlatSky, observerFromGlobeSky } from "./observer";
import { pickSurface } from "./picking";
import { flatModelOf } from "../core/flat-models";
import { extentKind, mapSurfacePoint, pickMapPlane, isUmbrellaMap, umbrellaScale, type FlatMapSurface } from "./flatMap";
import { Backdrop } from "./backdrop";
import { RECTILINEAR_MAX_DEG, clampHFov, fisheyeBlend, vFovFromHFov } from "../core/lens";
import { FACE_FOV_DEG, FACE_PAD, FISHEYE_FRAG, FISHEYE_VERT, faceQuaternion, neededFaces, screenOf, usesFisheye } from "./fisheye";

const R_KM = 6371.0088;
const DEG = Math.PI / 180;
/** Radius of the camera-centred star sphere, outside (inside the camera far plane) and in observer space. */
const SKY_OUT = 9;
const SKY_OBS = 50;
const MORPH_SECONDS = 1.4;
const MORPH_SECONDS_OBSERVER = 0.5;

export const PIXEL_RATIO_CAP: Record<QualityTier, number> = { high: 2, balanced: 1.5, low: 1 };

/** The stage: renderer, layers, shared uniforms, the sim clock, the morph and the camera. Implements the StageApi contract. */
/** Radius of the Earth sphere and of the flat disc, scene units (the disc is the azimuthal map, radius PI). */
const GLOBE_R = 1;
const DISC_R = Math.PI;

/** The pin's frame turns toward the map's own as the surface flattens (the same blend the camera uses). */
function blendPinFrame(f: { east: { x: number; y: number; z: number }; north: { x: number; y: number; z: number }; up: { x: number; y: number; z: number } }, m: { east: { x: number; y: number; z: number }; north: { x: number; y: number; z: number }; up: { x: number; y: number; z: number } }, t: number): void {
  for (const k of ["east", "north", "up"] as const) {
    const a = f[k];
    const b = m[k];
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    const z = a.z + (b.z - a.z) * t;
    const l = Math.hypot(x, y, z) || 1;
    a.x = x / l;
    a.y = y / l;
    a.z = z / l;
  }
}

/** Does a ray from `o` along unit `d` meet the Earth at this morph (0 globe, 1 disc)? Sphere at the origin below 0.95, disc in the plane y = 0 above 0.05. */
export function rayHitsEarth(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, morph: number, discScale = 1, inside?: (x: number, z: number) => boolean): boolean {
  if (morph < 0.95) {
    const b = o.x * d.x + o.y * d.y + o.z * d.z;
    const c = o.x * o.x + o.y * o.y + o.z * o.z - GLOBE_R * GLOBE_R;
    const disc = b * b - c;
    if (disc >= 0 && -b + Math.sqrt(disc) > 0) return true;
  }
  if (morph > 0.05 && Math.abs(d.y) > 1e-9) {
    const t = -o.y / d.y;
    if (t > 0 && (inside ? inside(o.x + t * d.x, o.z + t * d.z) : Math.hypot(o.x + t * d.x, o.z + t * d.z) <= DISC_R * discScale)) return true;
  }
  return false;
}

/** Does the sphere of radius r at the origin sit in front of point `p` as seen from `c`? Points on the near side of the surface are not hidden. */
export function segmentHidesBehindSphere(cx: number, cy: number, cz: number, px: number, py: number, pz: number, r: number): boolean {
  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-9) return false;
  const ux = dx / len;
  const uy = dy / len;
  const uz = dz / len;
  const b = cx * ux + cy * uy + cz * uz;
  const c = cx * cx + cy * cy + cz * cz - r * r;
  const disc = b * b - c;
  if (disc < 0) return false;
  const tNear = -b - Math.sqrt(disc);
  return tNear > 0 && tNear < len - 0.03;
}

export class Stage implements StageApi {
  readonly layers = { earth: new THREE.Group(), skyGlobe: new THREE.Group(), skyFlat: new THREE.Group(), overlay: new THREE.Group() };
  readonly uniforms: SkyUniforms = {
    uGmst: { value: 0 },
    uMorph: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0, 0, 1) },
    uSunPos: { value: new THREE.Vector3() },
    uFlat: { value: new THREE.Vector4(0.78, 2.22, 0.78, 1) },
    uDiscK: { value: 1 },
    uMapKind: { value: 0 },
    uWrapObs: { value: new THREE.Vector2(0, 0) },
    uAlphaGlobe: { value: 1 },
    uMoonDir: { value: new THREE.Vector3(0, 0, 1) },
    uMoonRegion: { value: 0 },
    uAlphaFlat: { value: 0 },
    uTime: { value: 0 },
  };
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly labels = new LabelLayer();
  readonly cam: CameraController;
  readonly earth: EarthMesh;
  private obsCamera = new THREE.PerspectiveCamera(70, 1, 0.02, 200);
  private ground = new ObserverGround();
  private backdrop = new Backdrop();
  private pin = new THREE.Group();
  private pinHalo!: THREE.Mesh;

  private morphRaw = 0;
  private _morph = 0;
  private epoch = Date.now();
  private lastWritten = -1;
  private lastWriteAt = 0;
  private width = 1;
  private height = 1;
  private pixelRatio = 1;
  private lastPlace: { lat: number; lon: number } | null = null;
  private lastView: SharedState["view"] = "outside";
  private queue: Promise<void> = Promise.resolve();
  private running = false;
  private raf = 0;
  private lastT = 0;
  private frameCbs = new Set<(f: FrameInfo) => void>();
  private info: FrameInfo;
  private slow = 0;
  private fastFrames = 0;
  private autoScale = 1;
  private unsub: () => void;
  /** Called after a click that was not a drag, with normalised device coordinates. */
  onClick: ((ndcX: number, ndcY: number) => void) | null = null;
  /** Set by the shell: true while a screen with a 3D scene is showing. */
  active = true;
  private tmpV = new THREE.Vector3();
  private tmpM = new THREE.Matrix4();
  private tmpM2 = new THREE.Matrix4();
  private tmpDir = new THREE.Vector3();
  private lookT = { az: 0, alt: 0, fov: 39.6 };
  private pointers = new Map<number, { x: number; y: number }>();
  private downAt = { x: 0, y: 0, t: 0 };
  private moved = 0;
  private pinchStart = 0;

  /** Mouse, touch and keyboard. Drag orbits (outside) or looks around (observer); wheel and pinch zoom; arrows and +/- do the same. */
  bindInput(): void {
    const c = this.canvas;
    c.tabIndex = 0;
    c.setAttribute("role", "application");
    c.setAttribute("aria-label", "3D view. Drag to look around, scroll to zoom, arrow keys also work.");
    c.addEventListener("pointerdown", (e) => {
      c.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) {
        this.downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
        this.moved = 0;
        // Demo 8: a drag handler may take a plain primary-button press (the globe is grabbed instead of orbited); right-drag, Shift-drag, two fingers and the wheel stay with the camera
        const dh = this.dragHandler;
        this.dragPointer = null;
        if (dh && e.button === 0 && !e.shiftKey && this.cam.mode === "outside") {
          const r = c.getBoundingClientRect();
          if (dh.down(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1))) this.dragPointer = e.pointerId;
        }
      } else if (this.dragPointer !== null) {
        this.dragHandler?.up(); // a second finger: the grab is over, the camera takes the pinch
        this.dragPointer = null;
      }
      if (this.pointers.size === 2) this.pinchStart = this.pinchDistance();
      c.classList.add("is-dragging");
    });
    c.addEventListener("pointermove", (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (this.dragPointer === e.pointerId && this.dragHandler) {
        const r = c.getBoundingClientRect();
        this.moved += Math.abs(dx) + Math.abs(dy);
        this.dragHandler.move(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
        return;
      }
      if (this.pointers.size >= 2) {
        const d = this.pinchDistance();
        if (this.pinchStart > 0 && d > 0) this.zoom((this.pinchStart / d - 1) * 400);
        this.pinchStart = d;
        this.moved += 10;
        return;
      }
      this.moved += Math.abs(dx) + Math.abs(dy);
      this.look(dx, dy, e.shiftKey || (e.buttons & 2) !== 0);
    });
    const up = (e: PointerEvent): void => {
      const had = this.pointers.delete(e.pointerId);
      if (this.pointers.size === 0) c.classList.remove("is-dragging");
      if (this.dragPointer === e.pointerId) {
        this.dragPointer = null;
        this.dragHandler?.up();
        return; // a grab is not a click
      }
      if (had && e.type === "pointerup" && this.pointers.size === 0 && this.moved < 6 && performance.now() - this.downAt.t < 500) {
        const r = c.getBoundingClientRect();
        const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
        const ny = -(((e.clientY - r.top) / r.height) * 2 - 1);
        if (this.dragHandler?.click?.(nx, ny)) return; // the demo took the click (a storm seed)
        this.onClick?.(nx, ny);
      }
    };
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    c.addEventListener("contextmenu", (e) => e.preventDefault()); // right-drag rolls the view
    c.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.zoom(e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY);
      },
      { passive: false },
    );
    c.addEventListener("keydown", (e) => {
      const k = e.key;
      if (this.dragHandler?.key?.(k, e.shiftKey)) {
        e.preventDefault();
        return;
      }
      const step = e.shiftKey ? 40 : 14;
      if (k === "ArrowLeft") this.look(step, 0);
      else if (k === "ArrowRight") this.look(-step, 0);
      else if (k === "ArrowUp") this.look(0, step);
      else if (k === "ArrowDown") this.look(0, -step);
      else if (k === "+" || k === "=") this.zoom(-120);
      else if (k === "-" || k === "_") this.zoom(120);
      else return;
      e.preventDefault();
    });
  }

  /** Demo 8. A hook ahead of the orbit (see StageApi.setDragHandler). */
  private dragHandler: DragHandler | null = null;
  private dragPointer: number | null = null;
  setDragHandler(h: DragHandler | null): void {
    if (this.dragPointer !== null) this.dragHandler?.up();
    this.dragPointer = null;
    this.dragHandler = h;
  }

  private pinchDistance(): number {
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  private look(dx: number, dy: number, roll = false): void {
    const s = this.state.get();
    this.lookT.az = s.look.azDeg;
    this.lookT.alt = s.look.altDeg;
    this.lookT.fov = s.look.fovDeg;
    const r = this.cam.drag(dx, dy, this.lookT, roll);
    if (r) this.state.set({ look: { ...s.look, azDeg: r.az, altDeg: r.alt } });
  }

  /** Back to the default framing for the view the viewer is in. Observer view is reset by the shell (it owns the look presets). */
  resetOutside(): void {
    this.cam.resetOutside();
  }

  private zoom(delta: number): void {
    const s = this.state.get();
    this.lookT.fov = s.look.fovDeg;
    const f = this.cam.wheel(delta, this.lookT);
    if (f !== null) this.state.set({ look: { ...s.look, fovDeg: f } });
  }

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly state: Store<SharedState>,
    readonly core: SkyCoreApi,
    antialias: boolean,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias, powerPreference: "high-performance", alpha: false });
    this.renderer.setClearColor(0x07090d, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.cam = new CameraController();
    const s = state.get();
    this.earth = new EarthMesh(this.uniforms, s.quality);
    this.layers.earth.add(this.earth.group);

    for (const g of [this.layers.earth, this.layers.skyGlobe, this.layers.skyFlat, this.layers.overlay]) g.frustumCulled = false;
    this.scene.add(this.backdrop.group, this.layers.earth, this.layers.skyGlobe, this.layers.skyFlat, this.layers.overlay, this.pin, this.ground.group);
    this.buildPin();
    this.info = { dt: 0, simDt: 0, epochMs: this.epoch, morph: 0, mode: "title", state: s };

    this.epoch = s.time.epochMs;
    this.cam.motion = s.reducedMotion ? "reduced" : "full";
    this.cam.focus = { lat: s.place.lat, lon: s.place.lon };
    this.lastPlace = { lat: s.place.lat, lon: s.place.lon };
    this.lastView = s.view;
    this.morphRaw = s.model === "flat" ? 1 : 0;
    this._morph = this.morphRaw;
    this.setQuality(s.quality);
    this.resize();

    // the disc's scale follows state.flat.matchLatDeg (the one shared setting); the first value is taken at once, with no ease
    this.discScaleT = this.discScaleNow = this.kOf(s.flat);
    this.unsub = state.subscribe((next, prev) => {
      if (next.flat.model !== prev.flat.model) this.applyFlatMap();
      if (next.flat.matchLatDeg !== prev.flat.matchLatDeg) this.setDiscScale(this.kOf(next.flat));
      this.onState(next, prev);
    });
    addEventListener("resize", this.resize);
    document.addEventListener("visibilitychange", this.onVisibility);
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.running = false;
      cancelAnimationFrame(this.raf);
    });
    canvas.addEventListener("webglcontextrestored", () => this.start());
  }

  // ---- StageApi

  get camera(): THREE.PerspectiveCamera {
    return this.cam.mode === "observer" ? this.obsCamera : this.cam.camera;
  }
  get morph(): number {
    return this._morph;
  }
  pick(ndcX: number, ndcY: number): LatLon | null {
    if (this.cam.mode !== "outside") return null;
    const cam = this.cam.camera;
    this.tmpV.set(ndcX, ndcY, 0.5).unproject(cam).sub(cam.position).normalize();
    return pickSurface({ x: cam.position.x, y: cam.position.y, z: cam.position.z }, { x: this.tmpV.x, y: this.tmpV.y, z: this.tmpV.z }, this._morph, this.discScaleNow, this.flatMapNow);
  }
  /**
   * Demo 8. Where the ray through this screen point meets the ground, in the ground's own frame (the one the Earth is drawn in, whatever the camera does): the unit sphere while the
   * model is a globe, the plane y = 0 while it is a disc. false when it misses. Works while a Space frame is on (the camera is turned, the ground is not).
   */
  rayToSurface(ndcX: number, ndcY: number, out: { x: number; y: number; z: number }): boolean {
    if (this.cam.mode !== "outside") return false;
    const cam = this.cam.camera;
    this.tmpV.set(ndcX, ndcY, 0.5).unproject(cam).sub(cam.position).normalize();
    const ox = cam.position.x, oy = cam.position.y, oz = cam.position.z;
    const dx = this.tmpV.x, dy = this.tmpV.y, dz = this.tmpV.z;
    if (this._morph < 0.5) {
      const b = ox * dx + oy * dy + oz * dz;
      const c = ox * ox + oy * oy + oz * oz - GLOBE_R * GLOBE_R;
      const disc = b * b - c;
      if (disc < 0) return false;
      const t = -b - Math.sqrt(disc);
      if (t < 0) return false;
      out.x = (ox + dx * t) / GLOBE_R;
      out.y = (oy + dy * t) / GLOBE_R;
      out.z = (oz + dz * t) / GLOBE_R;
      return true;
    }
    if (Math.abs(dy) < 1e-9) return false;
    const t = -oy / dy;
    if (t < 0) return false;
    out.x = ox + dx * t;
    out.y = 0;
    out.z = oz + dz * t;
    return true;
  }
  /**
   * Is this scene point hidden behind the globe, seen from the outside camera? The segment from the camera to the point meets the sphere
   * well before the point (points on the near surface meet it at the point itself, so a small margin keeps them visible). Only while the
   * model is a globe, only from outside, and not while the Earth is faded out (the Moon demo ghosts it so the Moon shows through).
   */
  behindEarth(p: THREE.Vector3): boolean {
    if (this.cam.mode !== "outside" || this._morph > 0.35 || this.earthOpacityNow < 0.5) return false;
    const c = this.cam.camera.position;
    return segmentHidesBehindSphere(c.x, c.y, c.z, p.x, p.y, p.z, GLOBE_R);
  }

  /**
   * Is this screen point on the Earth (the sphere while it is a globe, the disc while it is flat, either while it morphs)? A plain ray test
   * against the two shapes, not a surface pick, so it works in every camera mode, including the slow orbit on the title screen.
   */
  hitsEarth(ndcX: number, ndcY: number): boolean {
    const cam = this.cam.camera;
    this.tmpV.set(ndcX, ndcY, 0.5).unproject(cam).sub(cam.position).normalize();
    return rayHitsEarth({ x: cam.position.x, y: cam.position.y, z: cam.position.z }, { x: this.tmpV.x, y: this.tmpV.y, z: this.tmpV.z }, this._morph, this.discScaleNow, this.insideMap());
  }
  requestRender(): void {
    /* the loop renders every frame while a scene is on screen */
  }

  // ---- Demo 3 hooks

  private earthOpacityT = 1;
  private earthOpacityNow = 1;
  private discScaleT = 1;
  private discScaleNow = 1;
  private pinHidden = false;
  private mainPass = true;
  /** Demo 5. false: skip the stage's own pass (Earth, sky, observer ground) and only clear the canvas and draw insets. The module sets it back to true on dispose. */
  setMainPassEnabled(on: boolean): void {
    this.mainPass = on;
    this.requestRender();
  }

  /** Star trails "Reference": 'stars' turns the OUTSIDE camera with the sky, so the stars hold still and the model turns under them. */
  private skyRef = false;
  private skyRefG0: number | null = null;
  /** Leaving 'stars': the camera's remaining turn (radians, shortest way), eased back to 0 over half a second instead of jumping. */
  private skyRefRelease = 0;
  private skyRefReleaseRate = 0;
  private skyRefAngle = 0;
  private readonly skyRefQ = new THREE.Quaternion();
  private static readonly Y_AXIS = new THREE.Vector3(0, 1, 0);
  /** Moon face "Reference: Observer": the outside camera rides with the observer (observer-reference.ts). */
  private readonly obsRef = new ObserverReference();
  private readonly obsFrame: MorphFrame = { position: { x: 0, y: 0, z: 0 }, east: { x: 0, y: 0, z: 0 }, north: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 0, z: 0 } };
  /** Demo 8, "Reference: Space". The camera turns by the inverse of the ground's accumulated turn Q, so it is fixed in space and the ground is seen to turn (the stars mechanism for any axis). */
  private spaceGet: ((out: THREE.Quaternion) => void) | null = null;
  private spaceW = 0;
  private readonly spaceLast = new THREE.Quaternion();
  private readonly spaceTurn = new THREE.Quaternion();
  private static readonly Q_IDENTITY = new THREE.Quaternion();
  setSpaceFrame(getQ: ((out: THREE.Quaternion) => void) | null): void {
    this.spaceGet = getQ;
  }
  setReferenceFrame(frame: "earth" | "stars" | "observer"): void {
    this.obsRef.set(frame === "observer");
    const on = frame === "stars";
    if (this.skyRef && !on && this.skyRefG0 !== null) {
      const a = Math.atan2(Math.sin(this.skyRefAngle), Math.cos(this.skyRefAngle)); // the short way round
      this.skyRefRelease = a;
      this.skyRefReleaseRate = Math.abs(a) / 0.5;
    }
    if (on) {
      // starting from mid-release: carry on from the current angle, so the camera does not jump
      this.skyRefG0 = this.skyRefRelease !== 0 ? this.uniforms.uGmst.value - this.skyRefRelease : null;
      this.skyRefRelease = 0;
    } else this.skyRefG0 = null;
    this.skyRef = on;
    this.requestRender();
  }

  /**
   * The turn of the flat sky layer, radians: the sky turns about the one centre of the monopole and the plane, so the layer is turned by -GMST. The bi-polar map has two
   * centres and the rectangle none, so there the stars are placed (and turned) in their shader and the layer is not turned. Bodies fixed to the Earth's frame (the Sun, the Moon)
   * are put into the layer with the opposite of this turn, so they stand at their map points on every map.
   */
  get flatSkyTurn(): number {
    return this.flatMapNow === null || isUmbrellaMap(this.flatMapNow) ? this.uniforms.uGmst.value : 0;
  }
  observerFlatMatrix(lat: number, lon: number, out: THREE.Matrix4): THREE.Matrix4 {
    const m = this.flatMapNow;
    const mf = m !== null && !isUmbrellaMap(m) ? m.frame(lat, lon, this.discScaleNow) : null;
    return observerFromFlatSky(lat, lon, 0, out, this.discScaleNow, mf);
  }
  foldToObserver(x: number, lat: number, lon: number): number {
    const m = this.flatMapNow;
    if (m === null || m.id !== "periodic") return x;
    const w = 2 * Math.PI * this.discScaleNow;
    const ox = m.frame(lat, lon, this.discScaleNow).origin[0];
    return x - w * Math.floor((x - ox + w / 2) / w);
  }
  private flatMapNow: FlatMapSurface | null = null;
  /** The map the parameters ask for; null is the monopole disc (today's morph, bit for bit). */
  private static mapOf(f: FlatParams): FlatMapSurface | null {
    const m = flatModelOf(f);
    return m.id === "monopole" ? null : m;
  }
  /** The shared match latitude as this map's scale (the monopole's k, the periodic map's cos). A map with its own default match latitude supplies it when nothing is set. */
  private kOf(f: FlatParams): number {
    const m = this.flatMapNow;
    if (m === null) return f.matchLatDeg === undefined ? 1 : matchScale(clampMatchLat(f.matchLatDeg));
    return m.scaleOf(f.matchLatDeg === undefined ? this.mapDefaultMatchLat : clampMatchLat(f.matchLatDeg));
  }
  private mapDefaultMatchLat = 90;
  /** Is this plane point on the map showing? (the rim for a disc, the rectangle for a strip) */
  private insideMap(): ((x: number, z: number) => boolean) | undefined {
    const m = this.flatMapNow;
    if (m === null || isUmbrellaMap(m)) return undefined;
    const s = this.discScaleNow;
    return (x, z) => pickMapPlane(m, x, z, s) !== null;
  }
  /**
   * The flat map the flat side is drawn on (ARCHITECTURE 6.11, D61): null is the monopole, today's disc. The map's own `defaultMatchLatDeg` (D62) stands in while nothing is set. Changing the map while the flat side shows slides the surface (about 0.6 s; none in
   * reduced motion); the scale follows the new map's own `scaleOf`.
   */
  setFlatMap(map: FlatMapSurface | null): void {
    if (map === this.flatMapNow) return;
    this.flatMapNow = map;
    this.mapDefaultMatchLat = map?.defaultMatchLatDeg ?? 90;
    const reduced = this.cam.motion === "reduced";
    this.earth.setMap(map, reduced ? 0 : 600);
    this.setDiscScale(this.kOf(this.state.get().flat));
    if (reduced) this.discScaleNow = this.discScaleT;
  }
  /** The map's own axes at a place (its `frame` at the scale now), for the camera and the pin. */
  private mapFrameFn = (lat: number, lon: number, out: { east: { x: number; y: number; z: number }; north: { x: number; y: number; z: number }; up: { x: number; y: number; z: number } }): void => {
    const fr = this.flatMapNow!.frame(lat, lon, this.discScaleNow);
    out.east.x = fr.east[0];
    out.east.y = fr.east[1];
    out.east.z = fr.east[2];
    out.north.x = fr.north[0];
    out.north.y = fr.north[1];
    out.north.z = fr.north[2];
    out.up.x = fr.up[0];
    out.up.y = fr.up[1];
    out.up.z = fr.up[2];
  };
  private shiftTmp = { x: 0, y: 0, z: 0 };
  private shiftOut2 = { x: 0, z: 0 };
  private pinFrame = { east: { x: 0, y: 0, z: 0 }, north: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 0, z: 0 } };
  private umbTmp = { x: 0, y: 0, z: 0 };
  private mapShiftFn = (lat: number, lon: number, t: number, out: { x: number; z: number }): void => {
    const m = this.shiftTmp;
    mapSurfacePoint(lat, lon, t, this.flatMapNow, this.discScaleNow, m, null, 1);
    mapSurfacePoint(lat, lon, t, null, umbrellaScale(this.flatMapNow, this.discScaleNow), this.umbTmp, null, 1);
    out.x = m.x - this.umbTmp.x;
    out.z = m.z - this.umbTmp.z;
  };
  private flatMapsOn = true;
  /**
   * Whether the flat side is drawn on the chosen flat map. Round 2: on for every screen, and the title; each screen gates what it shows on `flatSupport` (a source-scan test
   * holds them to it). Off draws the monopole disc whatever the setting is (kept for a harness).
   */
  setFlatMapsEnabled(on: boolean): void {
    if (on === this.flatMapsOn) return;
    this.flatMapsOn = on;
    this.applyFlatMap();
  }
  private applyFlatMap(): void {
    this.setFlatMap(this.flatMapsOn ? Stage.mapOf(this.state.get().flat) : null);
  }
  /** The centre and radius of the flat picture at the scale it is easing to (for framing the camera on it), scene units. */
  flatBox(): { cx: number; cz: number; radius: number } {
    return this.earth.mapBounds(this.discScaleT);
  }
  get flatMap(): FlatMapSurface | null {
    return this.flatMapNow;
  }
  /**
   * Where a ground point is at this morph on the map showing, scene units: the CPU twin of the earth's vertex shader (the monopole's is core's `surfacePointK`).
   * Modules draw pins, paths and labels through this, so one picture serves every map.
   */
  surfacePoint(lat: number, lon: number, t: number = this._morph, out?: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
    return mapSurfacePoint(lat, lon, t, this.flatMapNow, this.discScaleNow, out, null, 1);
  }
  /** The disc's scale k (0.05 to 1), eased like the Earth opacity. The globe never changes. Set only from state.flat.matchLatDeg (ARCHITECTURE 6.10): no module calls it. */
  setDiscScale(k: number): void {
    this.discScaleT = Math.max(0.05, Math.min(1, Number.isFinite(k) ? k : 1));
  }
  /**
   * What the flat maths takes while the disc eases to a new scale: the shared flat parameters plus the scale actually drawn this frame (`discK`), so the Sun, the
   * stars, the Moon and the markers move with the ground (D59). Same object while nothing changes, so a cache keyed on it holds.
   */
  flatNow(): FlatParams {
    const f = this.state.get().flat;
    if (this.flatNowSrc !== f || this.flatNowK !== this.discScaleNow) {
      this.flatNowSrc = f;
      this.flatNowK = this.discScaleNow;
      this.flatNowObj = { ...f, discK: this.discScaleNow };
    }
    return this.flatNowObj!;
  }
  /** The shared state with `flat` replaced by flatNow(): what FrameInfo.state carries, so a module that reads `f.state.flat` gets the eased scale without a change. */
  private stateNowSrc: Readonly<SharedState> | null = null;
  private stateNowFlat: FlatParams | null = null;
  private stateNowObj: Readonly<SharedState> | null = null;
  private stateNow(s: Readonly<SharedState>): Readonly<SharedState> {
    const flat = this.flatNow();
    if (this.stateNowSrc !== s || this.stateNowFlat !== flat) {
      this.stateNowSrc = s;
      this.stateNowFlat = flat;
      this.stateNowObj = { ...s, flat };
    }
    return this.stateNowObj!;
  }
  private flatNowSrc: FlatParams | null = null;
  private flatNowK = NaN;
  private flatNowObj: FlatParams | null = null;
  /** The disc scale as drawn this frame (eased). */
  get discScale(): number {
    return this.discScaleNow;
  }
  /** Demo 4 and 5 have no observer place: hide the pin. */
  setPinVisible(on: boolean): void {
    this.pinHidden = !on;
  }
  private insets = new Set<InsetSpec>();

  /** Eases the Earth surface toward this opacity (time constant about 0.3 s, 0.12 s with reduced motion). The observer ground follows. */
  setEarthOpacity(alpha01: number): void {
    this.earthOpacityT = Math.max(0, Math.min(1, alpha01));
  }
  get earthOpacity(): number {
    return this.earthOpacityNow;
  }

  /** Draws `spec.scene` through `spec.camera` into a rectangle of the canvas, after the main pass. One canvas, one WebGL context. */
  addInset(spec: InsetSpec): InsetHandle {
    this.insets.add(spec);
    return {
      invalidate: () => this.requestRender(),
      dispose: () => {
        this.insets.delete(spec);
      },
    };
  }

  /** Eases the outside camera so this sphere fills the view. Target and distance only: the viewer's own orientation is kept. */
  frameBounds(center: Vec3, radius: number): void {
    // the camera looks at the middle of the model once it is far enough out, so enclose the sphere from there
    const reach = Math.hypot(center[0], center[1], center[2]) + radius;
    this.cam.frameDistance(reach);
  }

  /** The demo is leaving: the camera's range and default framing go back to the model's own. */
  releaseFraming(): void {
    this.cam.frameDistance(0);
    this.cam.override = null;
  }

  /** Demo 3, "Show true scale": see StageApi. */
  setOutsideOverride(o: { target: Vec3; distance: number; blend: number } | null): void {
    if (o === null) this.cam.override = null;
    else if (this.cam.override) {
      this.cam.override.target.set(o.target[0], o.target[1], o.target[2]);
      this.cam.override.distance = o.distance;
      this.cam.override.blend = o.blend;
    } else this.cam.override = { target: new THREE.Vector3(o.target[0], o.target[1], o.target[2]), distance: o.distance, blend: o.blend };
    this.requestRender();
  }

  private renderInsets(): void {
    if (this.insets.size === 0) return;
    const r = this.renderer;
    const prevAuto = r.autoClear;
    r.autoClear = false;
    r.setScissorTest(true);
    for (const i of this.insets) {
      const rect = i.rect();
      if (!rect || rect.w < 2 || rect.h < 2) continue;
      const y = this.height - (rect.y + rect.h);
      r.setViewport(rect.x, y, rect.w, rect.h);
      r.setScissor(rect.x, y, rect.w, rect.h);
      r.clearDepth();
      i.camera.aspect = rect.w / rect.h;
      i.camera.updateProjectionMatrix();
      r.render(i.scene, i.camera);
    }
    r.setScissorTest(false);
    r.setViewport(0, 0, this.width, this.height);
    r.autoClear = prevAuto;
  }

  // ---- lifecycle

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastT = performance.now();
    const loop = (t: number): void => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      this.tick(t);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  onFrame(cb: (f: FrameInfo) => void): () => void {
    this.frameCbs.add(cb);
    return () => this.frameCbs.delete(cb);
  }

  dispose(): void {
    this.stop();
    this.unsub();
    removeEventListener("resize", this.resize);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.earth.dispose();
    this.ground.dispose();
    this.backdrop.dispose();
    this.releaseFisheye();
    this.renderer.dispose();
  }

  private onVisibility = (): void => {
    if (document.hidden) this.stop();
    else this.start();
  };

  resize = (): void => {
    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    this.applyPixelRatio();
    this.cam.viewWidth = this.width;
    this.cam.camera.aspect = this.width / this.height;
    this.obsCamera.aspect = this.width / this.height;
    this.cam.camera.updateProjectionMatrix();
    this.obsCamera.updateProjectionMatrix();
  };

  private applyPixelRatio(): void {
    const cap = PIXEL_RATIO_CAP[this.state.get().quality];
    this.pixelRatio = Math.max(0.5, Math.min(window.devicePixelRatio || 1, cap) * this.autoScale);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height, false);
  }

  setQuality(tier: QualityTier): void {
    this.autoScale = 1;
    this.earth.setQuality(tier);
    this.applyPixelRatio();
    this.backdrop.setQuality(tier);
  }

  // ---- state reactions

  private onState(next: Readonly<SharedState>, prev: Readonly<SharedState>): void {
    if (next.quality !== prev.quality) this.setQuality(next.quality);
    if (next.reducedMotion !== prev.reducedMotion) this.cam.motion = next.reducedMotion ? "reduced" : "full";
    if (next.model !== prev.model && this.cam.mode === "outside") this.cam.reframe(next.model === "flat" ? 1 : 0);
    const placeChanged = !this.lastPlace || next.place.lat !== this.lastPlace.lat || next.place.lon !== this.lastPlace.lon;
    if (placeChanged) {
      this.lastPlace = { lat: next.place.lat, lon: next.place.lon };
      if (next.placeMotion === "follow" || (this.obsRef.isOn && this.cam.mode === "outside")) {
        // the observer is moving along a path (Demo 3): the pin and frame move with it, with no fly-to. From outside the camera stays
        // where it is, so the viewer watches the pin travel; standing on the ground the camera is the observer, so it goes along.
        if (this.cam.mode !== "outside") this.cam.focus = { lat: next.place.lat, lon: next.place.lon };
      } else if (this.active && this.cam.mode !== "title") {
        if (this.cam.mode === "observer") {
          // Standing on the ground there is nowhere to fly over, so lift off, fly, and land at the new place.
          const look = next.look;
          this.enqueue(async () => {
            await this.cam.diveOut();
            await this.cam.flyTo(next.place);
            const s = this.state.get();
            if (s.view === "observer") await this.cam.diveIn(s.look.azDeg || look.azDeg, s.look.fovDeg);
          });
        } else this.enqueue(() => this.cam.flyTo(next.place));
      } else this.cam.focus = { lat: next.place.lat, lon: next.place.lon };
    }
    if (next.view !== this.lastView) {
      const v = next.view;
      this.lastView = v;
      if (this.cam.mode === "title") return;
      this.enqueue(() => (v === "observer" ? this.cam.diveIn(next.look.azDeg, next.look.fovDeg) : this.cam.diveOut()));
    }
  }

  /** Camera moves run one after the other (fly there, then dive in), whatever order the user clicks in. */
  private enqueue(job: () => Promise<void>): void {
    this.queue = this.queue.then(job).catch(() => undefined);
  }

  /** Put the camera where the state says it should be, with no animation (entering a demo). */
  syncCameraToState(animate: boolean): void {
    const s = this.state.get();
    this.lastPlace = { lat: s.place.lat, lon: s.place.lon };
    this.lastView = s.view;
    if (!animate) {
      this.cam.mode = s.view === "observer" ? "observer" : "outside";
      this.cam.jumpTo(s.place);
      return;
    }
    this.cam.setOutside();
    this.enqueue(async () => {
      await this.cam.flyTo(s.place);
      if (this.state.get().view === "observer") await this.cam.diveIn(this.state.get().look.azDeg, this.state.get().look.fovDeg);
    });
  }

  setTitleMode(hero: "globe" | "disc"): void {
    this.queue = Promise.resolve();
    this.cam.setTitle(hero);
  }

  // ---- pin

  private buildPin(): void {
    const mat = new THREE.MeshBasicMaterial({ color: 0xf3eee2, transparent: true, opacity: 0.95, depthTest: false });
    const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 0.07, 8), mat);
    needle.position.y = 0.035;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 16, 12), mat);
    head.position.y = 0.075;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.014, 0.0165, 48), new THREE.MeshBasicMaterial({ color: 0xf3eee2, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthTest: false }));
    ring.rotation.x = -Math.PI / 2;
    this.pinHalo = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.0315, 64), new THREE.MeshBasicMaterial({ color: 0xf3eee2, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthTest: false }));
    this.pinHalo.rotation.x = -Math.PI / 2;
    for (const o of [needle, head, ring, this.pinHalo]) o.renderOrder = 50;
    this.pin.add(needle, head, ring, this.pinHalo);
    this.pin.matrixAutoUpdate = false;
    this.pin.frustumCulled = false;
  }

  /**
   * A ground point's position and east / north / up at this morph on the map showing (the globe at 0, the chosen flat map at 1): what the pin, a ring on the ground, a label above a place
   * and a sightline all stand on. The monopole's is `morphFrame` as ever; another map adds its own offset and frame (D61).
   */
  surfaceFrame(lat: number, lon: number, t: number = this._morph, out?: MorphFrame): MorphFrame {
    const f = morphFrame(lat, lon, t, out, umbrellaScale(this.flatMapNow, this.discScaleNow));
    if (this.flatMapNow !== null && t > 0) {
      this.mapShiftFn(lat, lon, t, this.shiftOut2);
      f.position.x += this.shiftOut2.x;
      f.position.z += this.shiftOut2.z;
      if (!isUmbrellaMap(this.flatMapNow)) {
        this.mapFrameFn(lat, lon, this.pinFrame);
        blendPinFrame(f, this.pinFrame, t);
      }
    }
    return f;
  }

  private placePin(s: Readonly<SharedState>): void {
    const mode = this.cam.mode;
    this.pin.visible = mode !== "observer" && mode !== "title" && !this.pinHidden;
    if (!this.pin.visible) return;
    const f = this.surfaceFrame(s.place.lat, s.place.lon, this._morph);
    // free orbit can take the camera round to the far side: the pin is not drawn through the model from there (it is only drawn over the surface)
    const cam = this.cam.camera.position;
    const toCam = this.tmpDir.set(cam.x - f.position.x, cam.y - f.position.y, cam.z - f.position.z);
    this.pin.visible = toCam.dot(this.tmpV.set(f.up.x, f.up.y, f.up.z)) > -0.02 * toCam.length();
    if (!this.pin.visible) return;
    const k = Math.max(0.2, Math.min(2.4, this.cam.D * 0.4)); // keeps the pin readable from far and not huge up close
    const e = this.tmpV.set(f.east.x, f.east.y, f.east.z);
    const m = this.tmpM.makeBasis(e, this.tmpDir.set(f.up.x, f.up.y, f.up.z), new THREE.Vector3(-f.north.x, -f.north.y, -f.north.z));
    m.scale(this.tmpDir.set(k, k, k));
    m.setPosition(f.position.x, f.position.y, f.position.z);
    this.pin.matrix.copy(m);
    this.pin.matrixWorldNeedsUpdate = true;
    const pulse = 1 + 0.25 * Math.sin(performance.now() / 600);
    this.pinHalo.scale.setScalar(this.cam.motion === "reduced" ? 1 : pulse);
  }

  // ---- the frame

  private tick(t: number): void {
    const dt = Math.min(0.1, Math.max(0, (t - this.lastT) / 1000));
    this.lastT = t;
    const s = this.state.get();
    const reduced = s.reducedMotion;
    this.autoPerf(dt);

    // morph
    const target = s.model === "flat" ? 1 : 0;
    const dur = this.cam.mode === "observer" ? MORPH_SECONDS_OBSERVER : MORPH_SECONDS;
    if (reduced) this.morphRaw = target;
    else if (this.morphRaw !== target) {
      const step = dt / dur;
      this.morphRaw = target > this.morphRaw ? Math.min(target, this.morphRaw + step) : Math.max(target, this.morphRaw - step);
    }
    this._morph = easeInOutCubic(this.morphRaw);
    const m = this._morph;

    // simulated clock
    if (s.time.epochMs !== this.lastWritten) this.epoch = s.time.epochMs;
    const simDt = s.time.playing && this.active ? dt * s.time.rateSecPerSec : 0;
    this.epoch += simDt * 1000;
    if (simDt > 0 && t - this.lastWriteAt > 120) {
      this.lastWriteAt = t;
      this.lastWritten = Math.round(this.epoch);
      this.state.set({ time: { ...s.time, epochMs: this.lastWritten } });
    }

    // the disc's scale eases first, so the sky below is computed for the scale the ground is drawn at this frame (D59)
    const kOp0 = reduced ? 1 - Math.exp(-dt / 0.12) : 1 - Math.exp(-dt / 0.3);
    this.discScaleNow += (this.discScaleT - this.discScaleNow) * kOp0;
    if (Math.abs(this.discScaleT - this.discScaleNow) < 0.0005) this.discScaleNow = this.discScaleT;
    const flatK = this.flatNow();

    // shared uniforms
    const u = this.uniforms;
    u.uMorph.value = m;
    u.uGmst.value = this.core.gmstDeg(this.epoch) * DEG;
    const sub = this.core.subsolarPoint(this.epoch);
    const sd = this.core.globePoint(sub.lat, sub.lon);
    u.uSunDir.value.set(sd[0], sd[1], sd[2]);
    const sp = this.core.flatSunPosition(this.epoch, flatK);
    u.uSunPos.value.set(sp[0], sp[1], sp[2]);
    // the lit circle is rescaled with k (D57); the dome's rim is at k pi (the shader reads uDiscK); heights stay in km
    // a map with no stated lit area (every map but the monopole, D71) has no day and night on its flat side: a lit circle too large to see
    u.uFlat.value.set(s.flat.sunHeightKm / R_KM, this.flatMapNow !== null ? 1e3 : lightRadiusScene(flatK), s.flat.starApexHeightKm / R_KM, s.flat.starSurface === "dome" ? 1 : 0);
    u.uDiscK.value = this.discScaleNow;
    // the stars' map (6.11.9): one centre, two centres or none; the sky of a map with no one centre is turned in the shader, so its layer is not turned
    const mapKind = this.flatMapNow === null || isUmbrellaMap(this.flatMapNow) ? 0 : this.flatMapNow.id === "bipolar" ? 1 : 2;
    u.uMapKind.value = mapKind;
    u.uAlphaGlobe.value = 1 - smoothstep(0.35, 0.65, m);
    u.uAlphaFlat.value = smoothstep(0.35, 0.65, m);
    u.uTime.value = t / 1000;

    // camera
    this.lookT.az = s.look.azDeg;
    this.lookT.alt = s.look.altDeg;
    this.lookT.fov = s.look.fovDeg;
    this.cam.pullback = this.cam.mode === "observer" || reduced ? 1 : 1 + 0.15 * Math.sin(Math.PI * this.morphRaw);
    this.cam.discScale = umbrellaScale(this.flatMapNow, this.discScaleNow);
    const flatBox = this.flatMapNow !== null && extentKind(this.flatMapNow) !== "disc" ? this.earth.mapBounds() : null;
    this.cam.mapBox = flatBox;
    this.cam.mapShift = flatBox ? this.mapShiftFn : null;
    this.cam.mapFrame = this.flatMapNow !== null && !isUmbrellaMap(this.flatMapNow) ? this.mapFrameFn : null;
    this.cam.update(dt, m, this.lookT);
    const mode = this.cam.mode;
    let refTurn = 0;
    if (this.skyRef && mode === "outside") {
      // the sky layers turn by -gmst about the polar axis (layout); turning the camera by the same amount since the toggle holds the stars still
      const g = this.uniforms.uGmst.value;
      if (this.skyRefG0 === null) this.skyRefG0 = g;
      refTurn = this.skyRefAngle = g - this.skyRefG0;
    } else {
      if (this.skyRef) this.skyRefG0 = null;
      if (this.skyRefRelease !== 0) {
        const step = reduced || mode !== "outside" ? Infinity : this.skyRefReleaseRate * dt;
        const r = this.skyRefRelease;
        this.skyRefRelease = Math.abs(r) <= step ? 0 : r - Math.sign(r) * step;
        refTurn = this.skyRefRelease;
      }
    }
    if (refTurn !== 0) {
      this.skyRefQ.setFromAxisAngle(Stage.Y_AXIS, -refTurn);
      const c = this.cam.camera;
      c.position.applyQuaternion(this.skyRefQ);
      c.quaternion.premultiply(this.skyRefQ);
      c.updateMatrixWorld();
    }
    // Reference: Space (Demo 8): the camera turns by Q^-1, eased in and out (instant in reduced motion)
    if (this.spaceGet !== null && mode === "outside") this.spaceGet(this.spaceLast);
    const spaceWant = this.spaceGet !== null && mode === "outside" ? 1 : 0;
    this.spaceW = reduced ? spaceWant : this.spaceW + Math.sign(spaceWant - this.spaceW) * Math.min(Math.abs(spaceWant - this.spaceW), dt / 0.5);
    if (this.spaceW > 0) {
      this.spaceTurn.copy(this.spaceLast).invert();
      this.spaceTurn.slerp(Stage.Q_IDENTITY, 1 - smoothstep(0, 1, this.spaceW)); // from the identity (w = 0) to the full Q^-1 (w = 1)
      const c = this.cam.camera;
      c.position.applyQuaternion(this.spaceTurn);
      c.quaternion.premultiply(this.spaceTurn);
      c.updateMatrixWorld();
    }
    // Reference: Observer. After the camera and any sky turn: slide and turn it with the observer so the pin keeps its place on the screen and its up its way up (outside view only).
    const ride = this.obsRef.active ? this.obsRef.step(mode === "outside" ? this.surfaceFrame(s.place.lat, s.place.lon, this._morph, this.obsFrame) : null, dt, reduced) : null;
    if (ride !== null) {
      const c = this.cam.camera;
      c.position.applyQuaternion(ride.quat).add(ride.pos);
      c.quaternion.premultiply(ride.quat);
      c.updateMatrixWorld();
    }
    const observer = mode === "observer";
    this.earth.setMorph(m);
    // the Earth ghost (Demo 3): eased, so a Moon crossing the limb does not flicker
    const kOp = reduced ? 1 - Math.exp(-dt / 0.12) : 1 - Math.exp(-dt / 0.3);
    this.earthOpacityNow += (this.earthOpacityT - this.earthOpacityNow) * kOp;
    if (Math.abs(this.earthOpacityT - this.earthOpacityNow) < 0.002) this.earthOpacityNow = this.earthOpacityT;
    this.earth.setOpacity(this.earthOpacityNow);
    this.earth.setDiscScale(this.discScaleNow);
    this.earth.setDayNight(!!this.layers.earth.userData["dayNight"]);
    this.earth.material.uniforms.uLimb!.value = observer ? 0 : 1;

    const info = this.info;
    info.dt = dt;
    info.simDt = simDt;
    info.epochMs = this.epoch;
    info.morph = m;
    info.mode = mode;
    info.state = this.stateNow(s);

    this.layout(observer);
    this.placePin(s);

    if (this.active) {
      this.applyViewShift(dt, observer, reduced);
      for (const cb of this.frameCbs) cb(info);
      const cam = this.camera;
      if (!this.mainPass) {
        // the demo draws its own picture through insets: clear and nothing else (the insets cover the canvas they use)
        if (this.fish || this.fisheyeDpr) this.releaseFisheye();
        this.renderer.setScissorTest(false);
        this.renderer.clear();
      } else if (this.fisheyeActive) this.renderFisheye();
      else {
        if (this.fish || this.fisheyeDpr) this.releaseFisheye();
        this.renderer.render(this.scene, cam);
      }
      this.renderInsets();
      this.labels.update((p, out) => this.projectToNdc(p, out), info, this.width, this.height, (p) => this.behindEarth(p));
    } else if (this.fish || this.fisheyeDpr) this.releaseFisheye(); // left the scene: give the cube faces back
  }

  private layout(observer: boolean): void {
    const L = this.layers;
    const s = this.state.get();
    const g = this.uniforms.uGmst.value;
    const m = this._morph;
    L.earth.visible = !observer;
    L.overlay.visible = !observer;
    this.backdrop.group.visible = !observer && this.backdrop.ready && !this.layers.earth.userData["noBackdrop"];
    L.skyGlobe.visible = this.uniforms.uAlphaGlobe.value > 0.002;
    L.skyFlat.visible = this.uniforms.uAlphaFlat.value > 0.002;
    if (!observer) {
      this.backdrop.follow(this.cam.camera.position, SKY_OUT);
      for (const sky of [L.skyGlobe, L.skyFlat]) sky.matrixAutoUpdate = true;
      L.skyGlobe.position.copy(this.cam.camera.position);
      L.skyGlobe.rotation.set(0, -g, 0);
      L.skyGlobe.scale.setScalar(SKY_OUT);
      L.skyFlat.position.set(0, 0, 0);
      L.skyFlat.rotation.set(0, -this.flatSkyTurn, 0);
      L.skyFlat.scale.setScalar(1);
      this.ground.setFade(0);
      return;
    }
    const lat = s.place.lat;
    const lon = s.place.lon;
    // Observer view shows one model at a time: whichever the morph is nearer to.
    const flat = m >= 0.5 ? 1 : 0;
    L.skyGlobe.matrixAutoUpdate = false;
    L.skyFlat.matrixAutoUpdate = false;
    observerFromGlobeSky(lat, lon, g, SKY_OBS, this.tmpM);
    L.skyGlobe.matrix.copy(this.tmpM);
    L.skyGlobe.matrixWorldNeedsUpdate = true;
    const mf = this.flatMapNow !== null && !isUmbrellaMap(this.flatMapNow) ? this.flatMapNow.frame(lat, lon, this.discScaleNow) : null;
    observerFromFlatSky(lat, lon, this.flatSkyTurn, this.tmpM2, this.discScaleNow, mf);
    // the rectangle from the ground draws each star at the east-west copy nearest the observer (D70)
    this.uniforms.uWrapObs.value.set(mf ? mf.origin[0] : 0, mf && this.flatMapNow!.id === "periodic" ? 1 : 0);
    L.skyFlat.matrix.copy(this.tmpM2);
    L.skyFlat.matrixWorldNeedsUpdate = true;
    void flat;
    this.ground.setFade(this.cam.groundFade * this.earthOpacityNow);
    const os = this.layers.earth.userData["observerSky"] as { sun: number[]; day: number; glow: number } | null | undefined;
    this.ground.setSky(os ?? null);
    const cam = this.obsCamera;
    const alt = Math.max(-5, Math.min(89, this.cam.look.alt)) * DEG;
    const az = this.cam.look.az * DEG;
    cam.position.set(0, 0, 0);
    cam.up.set(0, 1, 0);
    cam.lookAt(this.tmpDir.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)));
    // the lens is a HORIZONTAL angle; the camera wants the vertical one. Above the widest flat-perspective value the picture is drawn by the
    // cube path (renderFisheye) and this camera only supplies the direction the viewer faces.
    const vfov = vFovFromHFov(Math.min(clampHFov(this.cam.look.fov), RECTILINEAR_MAX_DEG), this.width / this.height);
    if (Math.abs(cam.fov - vfov) > 0.001) {
      cam.fov = vfov;
      cam.updateProjectionMatrix();
    }
  }

  // ---- the lens (round 2, item 14)

  /** The viewer's lens now: horizontal field of view in degrees, eased toward the value in the store. */
  get lensHFov(): number {
    return clampHFov(this.cam.look.fov);
  }
  /** True while the picture is being drawn through the fisheye projection (Observer view, lens wider than 104.25 degrees). */
  get fisheyeActive(): boolean {
    return this.cam.mode === "observer" && usesFisheye(this.lensHFov);
  }

  private pNdc = { x: 0, y: 0 };
  /**
   * The one mapping from a point in the scene to the picture, shared by the labels and the HUD: ordinary perspective normally, the lens's own
   * mapping (core/lens.ts) while the fisheye path is drawing. out.x and out.y are normalised device coordinates. False when the point is
   * behind the viewer or outside what this picture can show.
   */
  projectToNdc(p: THREE.Vector3, out: THREE.Vector3): boolean {
    const cam = this.camera;
    if (!this.fisheyeActive) {
      out.copy(p).project(cam);
      return out.z > -1 && out.z < 1;
    }
    cam.updateMatrixWorld();
    out.copy(p).applyMatrix4(cam.matrixWorldInverse);
    const ok = screenOf(out.x, out.y, out.z, this.lensHFov, this.width / this.height, this.pNdc);
    out.set(this.pNdc.x, this.pNdc.y, 0);
    return ok;
  }

  private fish: {
    size: number;
    rts: THREE.WebGLRenderTarget[];
    scene: THREE.Scene;
    cam: THREE.OrthographicCamera;
    mat: THREE.ShaderMaterial;
    faceCam: THREE.PerspectiveCamera;
    need: boolean[];
    key: string;
  } | null = null;
  private fisheyeDpr = false;
  /** Cube face sizes per quality tier (ARCHITECTURE 5.9). */
  private static readonly FACE_SIZE: Record<QualityTier, number> = { high: 1024, balanced: 768, low: 512 };
  private qLook = new THREE.Quaternion();
  private qFace = new THREE.Quaternion();

  private releaseFisheye(): void {
    this.releaseFisheyeTargets();
    if (this.fisheyeDpr) {
      this.fisheyeDpr = false;
      this.applyPixelRatio();
    }
  }

  /** Observer view with a lens wider than flat perspective can draw: render the faces the picture needs, then resample them through the lens. */
  private renderFisheye(): void {
    const h = this.lensHFov;
    const aspect = this.width / this.height;
    const size = Stage.FACE_SIZE[this.state.get().quality];
    if (!this.fisheyeDpr) {
      this.fisheyeDpr = true;
      this.renderer.setPixelRatio(1); // the picture is resampled anyway
      this.renderer.setSize(this.width, this.height, false);
    }
    if (!this.fish || this.fish.size !== size) {
      this.releaseFisheyeTargets();
      const rts = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }));
      const mat = new THREE.ShaderMaterial({
        vertexShader: FISHEYE_VERT,
        fragmentShader: FISHEYE_FRAG,
        uniforms: {
          uF0: { value: rts[0]!.texture }, uF1: { value: rts[1]!.texture }, uF2: { value: rts[2]!.texture },
          uF3: { value: rts[3]!.texture }, uF4: { value: rts[4]!.texture }, uF5: { value: rts[5]!.texture },
          uAspect: { value: aspect }, uHalfRad: { value: 1 }, uBlend: { value: 1 }, uPad: { value: FACE_PAD },
        },
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      });
      const scene = new THREE.Scene();
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
      quad.frustumCulled = false;
      scene.add(quad);
      this.fish = { size, rts, scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), mat, faceCam: new THREE.PerspectiveCamera(FACE_FOV_DEG, 1, 0.02, 200), need: [], key: "" };
    }
    const F = this.fish;
    const key = `${h.toFixed(2)}|${aspect.toFixed(3)}`;
    if (key !== F.key) {
      F.key = key;
      F.need = neededFaces(h, aspect);
      F.mat.uniforms.uAspect!.value = aspect;
      F.mat.uniforms.uHalfRad!.value = (h * Math.PI) / 360;
      F.mat.uniforms.uBlend!.value = fisheyeBlend(h);
    }
    const look = this.obsCamera;
    look.updateMatrixWorld();
    look.getWorldQuaternion(this.qLook);
    F.faceCam.position.set(0, 0, 0);
    let first = -1;
    for (let i = 0; i < 6; i++) {
      if (!F.need[i]) continue;
      if (first < 0) first = i;
      F.faceCam.quaternion.copy(this.qLook).multiply(faceQuaternion(i, this.qFace));
      F.faceCam.updateMatrixWorld(true);
      this.renderer.setRenderTarget(F.rts[i]!);
      this.renderer.render(this.scene, F.faceCam);
    }
    this.renderer.setRenderTarget(null);
    // a face that is not needed is never sampled; give its slot a texture that exists
    for (let i = 0; i < 6; i++) F.mat.uniforms[`uF${i}`]!.value = F.rts[F.need[i] ? i : Math.max(0, first)]!.texture;
    this.renderer.render(F.scene, F.cam);
  }

  private releaseFisheyeTargets(): void {
    if (!this.fish) return;
    for (const rt of this.fish.rts) rt.dispose();
    this.fish.scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.fish.mat.dispose();
    this.fish = null;
  }

  /** Sideways framing: the share of the width the scene's centre moves to the right (negative: left). The shell sets it per screen. */
  shiftTarget = 0;
  private shift = 0;
  /** Demo 6. Vertical framing: the share of the height the scene's centre moves down (negative: up), so a demo with a dock along the bottom keeps its picture clear of it. Default 0. */
  shiftTargetY = 0;
  private shiftY = 0;
  setVerticalShift(frac: number): void {
    this.shiftTargetY = Math.max(-0.4, Math.min(0.4, frac));
  }
  /** Dynamic resolution. Off with ?perf=off, which the automated browser needs because its frame rate is throttled. */
  autoPerfOn = true;
  private shifted = false;

  private applyViewShift(dt: number, observer: boolean, reduced: boolean): void {
    const goal = observer ? 0 : this.shiftTarget;
    this.shift = reduced ? goal : this.shift + (goal - this.shift) * (1 - Math.exp(-4 * dt));
    const px = this.shift * this.width;
    const goalY = observer ? 0 : this.shiftTargetY;
    this.shiftY = reduced ? goalY : this.shiftY + (goalY - this.shiftY) * (1 - Math.exp(-4 * dt));
    const py = this.shiftY * this.height;
    const cam = this.cam.camera;
    if (Math.abs(px) > 0.5 || Math.abs(py) > 0.5) {
      cam.setViewOffset(this.width, this.height, -px, -py, this.width, this.height);
      this.shifted = true;
    } else if (this.shifted) {
      cam.clearViewOffset();
      this.shifted = false;
    }
  }

  /** If frames stay slow, drop the render resolution a step at a time (never below 0.6). Recovers slowly. */
  private autoPerf(dt: number): void {
    if (dt <= 0 || !this.autoPerfOn) return;
    if (dt > 1 / 42) {
      this.slow += dt;
      this.fastFrames = 0;
    } else if (dt < 1 / 55) {
      this.fastFrames++;
      this.slow = Math.max(0, this.slow - dt * 0.5);
    }
    if (this.slow > 2.5 && this.autoScale > 0.6) {
      this.autoScale = Math.max(0.6, this.autoScale * 0.85);
      this.slow = 0;
      this.applyPixelRatio();
    } else if (this.fastFrames > 600 && this.autoScale < 1) {
      this.autoScale = Math.min(1, this.autoScale / 0.9);
      this.fastFrames = 0;
      this.applyPixelRatio();
    }
  }

  get renderScale(): number {
    return this.pixelRatio;
  }
}
