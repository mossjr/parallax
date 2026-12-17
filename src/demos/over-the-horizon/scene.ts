// Over the horizon: the scene (ARCHITECTURE 6.6.4). Karan owns index.ts, panel, model.ts and the readout card; this file is the picture.
//
//   new HorizonScene() -> attach({stage, overlayRoot, scope}) -> setInput(input) whenever a control, the lens or the sail-away distance changes
//   -> update(f) every frame -> dispose()
//
// One or two panels (Side by side, Globe, Flat), each a scissor rectangle drawn through stage.addInset with the stage's own pass off.
// Sky and water are analytic shaders on a full-panel quad; the target is one low-poly mesh placed in doubles in the eye frame (frame.ts) and cut by
// its own shader where the globe's horizon would hide it. The side-profile strip is a 2D canvas under each panel (profile.ts).
import * as THREE from "three";
import type { DisposableScope, FrameInfo, InsetHandle, StageApi } from "../../contracts/app";
import { degreesToPixels, resolutionFlags, type HorizonView } from "../../core/horizon";
import { currentSettings } from "../../app/settings";
import { el } from "../../ui/dom";
import { aimPitchDeg, panelFrame, PANEL_MAX_HFOV_DEG, rowOffsetPx, vFovDeg, type PanelFrame, type PanelModel } from "./frame";
/** Two panels (both) or one. The same three words as the Model switch (Karan's model.ts has an identical type). */
export type ViewMode = "both" | "globe" | "flat";
import { buildObject } from "./objects";
import { fracFromPointer, loadSplit, saveSplit, shareFor, shareLimits, splitAfterKey, SPLIT_GAP_PX, SPLIT_HANDLE_PX, viewHeightFor } from "./split";
import { drawProfile, fitExaggeration, formatHeight } from "./profile";
import "./scene.css";

const DEG = Math.PI / 180;
// scratch matrices for the per-frame target placement while sailing (nothing is allocated per frame)
const M_A = new THREE.Matrix4();
const M_B = new THREE.Matrix4();
const M_C = new THREE.Matrix4();
const M_D = new THREE.Matrix4();

/** Everything the picture needs, from one place: the HorizonView is the same object the readout card uses, so the two cannot disagree. */
export interface SceneInput {
  view: HorizonView;
  objectId: string;
  /** Horizontal field of view of each panel, degrees. Panels draw a rectilinear picture up to 120 degrees. */
  lensHFovDeg: number;
  /** 1, 10, 100, 1000 or "fit": vertical scale of the profile strip (the strip prints it whenever it is not 1). */
  exaggeration: number | "fit";
  /** Draw a thin dashed line in the flat panel where the globe model would cut the target. */
  showOtherCut: boolean;
  /** Two panels (both), or one. */
  mode: ViewMode;
}

export interface SceneAttach {
  stage: StageApi;
  /** A positioned div above the canvas and below the panel. The views' captions, the ruler and the profile strips live here. */
  overlayRoot: HTMLElement;
  scope: DisposableScope;
}

/* ------------------------------------------------------------------ shaders */

const SKY_VERT = /* glsl */ `
varying vec2 vNdc;
void main() {
  vNdc = position.xy;
  gl_Position = vec4(position.xy, 0.9999, 1.0);
}`;

// Sky and water, analytic. A ray is "below the horizon" when -dir.y > sin(dip) (globe) or > 0 (flat). No sphere is intersected in float32.
const SKY_FRAG = /* glsl */ `
precision highp float;
varying vec2 vNdc;
uniform mat3 uRot;
uniform float uTanV;
uniform float uAspect;
uniform float uSinDip;
uniform float uTime;
uniform float uEye;
uniform float uWave;
void main() {
  vec3 d = normalize(uRot * vec3(vNdc.x * uTanV * uAspect, vNdc.y * uTanV, -1.0));
  float v = -d.y - uSinDip;               // > 0: the ray meets the water
  vec3 haze = vec3(0.80, 0.84, 0.86);
  vec3 zenith = vec3(0.40, 0.56, 0.75);
  vec3 deep = vec3(0.11, 0.26, 0.37);
  vec3 skyCol = mix(haze, zenith, 1.0 - exp(-max(-v, 0.0) / 0.28));
  // water: haze at the horizon line, deeper below it; fine ripples near the viewer, fading with distance
  float u = max(v, 0.0);
  float s = uEye / max(u, 1.0e-5);                 // distance to the water point, m (plane approximation, for the pattern only)
  float x = d.x / max(-d.y, 1.0e-5) * uEye;
  float rip = sin(x * 1.9 + s * 0.7 + uTime * 0.8) * sin(s * 0.45 - uTime * 0.6 + x * 0.5);
  rip *= (0.35 + 0.25 * uWave) / (1.0 + s * 0.03);
  vec3 waterCol = mix(haze * 0.88, deep, 1.0 - exp(-u / 0.012)) + vec3(rip * 0.05);
  float px = max(fwidth(v), 1.0e-9);
  float edge = smoothstep(-px, px, v);
  gl_FragColor = vec4(mix(skyCol, waterCol, edge), 1.0);
}`;

const OBJ_VERT = /* glsl */ `
attribute vec3 color;
varying vec3 vCol;
varying vec3 vWorld;
varying vec3 vN;
varying float vLocalY;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vCol = color;
  vLocalY = position.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// The hidden part is a clip, not an approximation of the hull: a fragment is dropped if it is beyond the horizon point (z > uHorizonZ) AND below the
// sight line y = -z tan(dip). Both numbers are small float32 constants (no 6,371 km term). Under-water parts are dropped by their local height.
const OBJ_FRAG = /* glsl */ `
precision highp float;
varying vec3 vCol;
varying vec3 vWorld;
varying vec3 vN;
varying float vLocalY;
uniform float uClip;
uniform float uHorizonZ;
uniform float uTanDip;
uniform float uSubmerge;
void main() {
  if (vLocalY < uSubmerge) discard;
  if (uClip > 0.5 && vWorld.z > uHorizonZ && vWorld.y + vWorld.z * uTanDip < 0.0) discard;
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  float lit = 0.45 + 0.55 * max(dot(n, normalize(vec3(0.3, 0.8, -0.5))), 0.0);
  gl_FragColor = vec4(vCol * lit, 1.0);
}`;

/* ------------------------------------------------------------------ a panel */

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

class Panel {
  readonly model: PanelModel;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(5, 1.6, 1, 400_000);
  readonly sky: THREE.Mesh;
  readonly skyMat: THREE.ShaderMaterial;
  readonly objMat: THREE.ShaderMaterial;
  mesh: THREE.Mesh | null = null;
  meshKey = "";
  frame!: PanelFrame;
  rect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  stripRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  readonly root: HTMLElement;
  readonly caption: HTMLElement;
  readonly sub: HTMLElement;
  readonly flags: HTMLElement;
  readonly overlay: HTMLCanvasElement;
  readonly strip: HTMLElement;
  readonly stripCanvas: HTMLCanvasElement;
  readonly stripTitle: HTMLElement;
  handle: InsetHandle | null = null;
  overlayKey = "";
  stripKey = "";

  readonly switchBtns: Record<PanelModel, HTMLButtonElement>;

  constructor(model: PanelModel, onSwitch: (m: PanelModel) => void) {
    this.model = model;
    this.camera.rotation.order = "YXZ";
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: {
        uRot: { value: new THREE.Matrix3() },
        uTanV: { value: 0.1 },
        uAspect: { value: 1.6 },
        uSinDip: { value: 0 },
        uTime: { value: 0 },
        uEye: { value: 2 },
        uWave: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.sky.onBeforeRender = (_r, _s, cam): void => {
      const c = cam as THREE.PerspectiveCamera;
      const e = c.matrixWorld.elements;
      (this.skyMat.uniforms["uRot"]!.value as THREE.Matrix3).set(e[0]!, e[4]!, e[8]!, e[1]!, e[5]!, e[9]!, e[2]!, e[6]!, e[10]!);
      this.skyMat.uniforms["uTanV"]!.value = 1 / c.projectionMatrix.elements[5]!;
      this.skyMat.uniforms["uAspect"]!.value = c.projectionMatrix.elements[5]! / c.projectionMatrix.elements[0]!;
    };
    this.scene.add(this.sky);
    this.objMat = new THREE.ShaderMaterial({
      vertexShader: OBJ_VERT,
      fragmentShader: OBJ_FRAG,
      uniforms: { uClip: { value: 0 }, uHorizonZ: { value: 1e9 }, uTanDip: { value: 0 }, uSubmerge: { value: 0 } },
      side: THREE.DoubleSide,
      toneMapped: false,
    });

    const label = model === "globe" ? "Globe model predicts" : "Flat model predicts";
    this.caption = el("div", { class: "hz-caption", text: label });
    this.sub = el("div", { class: "hz-sub" });
    this.flags = el("div", { class: "hz-flags" });
    this.overlay = el("canvas", { class: "hz-overlay", "aria-hidden": "true" });
    // on a narrow screen one panel shows at a time (design: phone); this switch is hidden by CSS otherwise
    const mk = (m: PanelModel, text: string): HTMLButtonElement => {
      const b = el("button", { class: "hz-switch-btn", type: "button", text, "aria-pressed": String(m === model) });
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        onSwitch(m);
      });
      b.addEventListener("pointerdown", (e) => e.stopPropagation());
      return b;
    };
    this.switchBtns = { globe: mk("globe", "Globe"), flat: mk("flat", "Flat") };
    const sw = el("div", { class: "hz-switch", role: "group", "aria-label": "Which model to show" }, this.switchBtns.globe, this.switchBtns.flat);
    this.root = el("div", { class: `hz-view hz-${model}`, tabindex: "0", role: "img", "aria-label": `${label}: the observer's view. Arrow keys look around, Home resets.` }, this.overlay, el("div", { class: "hz-head" }, this.caption, this.sub), this.flags, sw);
    this.stripTitle = el("div", { class: "hz-strip-title", text: "Side profile" });
    this.stripCanvas = el("canvas", { class: "hz-strip-canvas", "aria-hidden": "true" });
    this.strip = el("div", { class: `hz-strip hz-${model}` }, this.stripTitle, this.stripCanvas);
  }

  dispose(): void {
    this.handle?.dispose();
    this.sky.geometry.dispose();
    this.skyMat.dispose();
    this.mesh?.geometry.dispose();
    this.objMat.dispose();
    this.root.remove();
    this.strip.remove();
  }
}

/* ------------------------------------------------------------------ the scene */

export class HorizonScene {
  input: SceneInput | null = null;
  attached = false;
  /** Called when the views are dragged or reset. Optional. */
  onAimChange: (() => void) | null = null;

  private stage: StageApi | null = null;
  private root: HTMLElement | null = null;
  private panels: Panel[] = [];
  private mode = "";
  private pitch = 0;
  private pitchInit = false;
  private userYaw = 0;
  private userPitch = 0;
  private time = 0;
  private units = currentSettings().units;
  /** Which panel shows when the screen is too narrow for two. */
  private narrowShows: PanelModel = "globe";
  /** The views' share of the free height (null = default), remembered per device. */
  private split: number | null = loadSplit();
  private splitEl: HTMLElement | null = null;
  private splitAvailH = 0;
  private splitTopY = 0;
  private splitDrag: { id: number; grab: number } | null = null;
  private splitCleanup: (() => void) | null = null;

  /** Width in CSS pixels of one panel (the readout card uses it for "N pixels tall at this lens"). */
  panelWidthPx(): number {
    const p = this.panels[0];
    if (p && p.rect.w > 2) return p.rect.w;
    return typeof window === "undefined" ? 720 : Math.max(240, Math.round(window.innerWidth * (this.input?.mode === "both" ? 0.31 : 0.62)));
  }

  /** The "Fit" factor for the strips at the current size (for a readout that wants to name it). */
  fitFactor(): number {
    const p = this.panels[0];
    return this.input && p && p.stripRect.w > 40 ? fitExaggeration(this.input.view, p.stripRect.w, p.stripRect.h - 18) : 1;
  }

  /** The panels' common aim, degrees: pitch above eye level and yaw. */
  get aim(): { pitchDeg: number; yawDeg: number } {
    return { pitchDeg: this.pitch, yawDeg: this.userYaw };
  }

  /** Called once on enter. */
  attach(a: SceneAttach): void {
    this.stage = a.stage;
    this.root = a.overlayRoot;
    this.attached = true;
    this.buildSplitHandle();
    a.scope.onDispose(() => this.dispose());
  }

  /** Called whenever a control, the lens or the sail-away distance changes. Cheap: one matrix per panel; the heavy parts are rebuilt only when they change. */
  setInput(i: SceneInput): void {
    this.input = { ...i, lensHFovDeg: Math.min(PANEL_MAX_HFOV_DEG, Math.max(0.05, i.lensHFovDeg)) };
    if (this.stage && this.root) {
      if (i.mode !== this.mode) this.buildPanels(i.mode);
      for (const p of this.panels) this.applyView(p);
      this.stage.requestRender();
    }
  }

  /** Every frame. */
  update(f: FrameInfo): void {
    const inp = this.input;
    if (!this.stage || !this.root || !inp) return;
    if (inp.mode !== this.mode) {
      this.buildPanels(inp.mode);
      for (const p of this.panels) this.applyView(p);
    }
    this.units = currentSettings().units;
    this.time += f.dt;
    this.layout();
    const target = aimPitchDeg(inp.view) + this.userPitch;
    if (!this.pitchInit || f.state.reducedMotion === true) {
      this.pitch = target;
      this.pitchInit = true;
    } else {
      const next = this.pitch + (target - this.pitch) * (1 - Math.exp(-f.dt / 0.25));
      this.pitch = Math.abs(target - next) < 1e-4 ? target : next;
    }
    for (const p of this.panels) this.updatePanel(p, inp);
    this.stage.requestRender();
  }

  dispose(): void {
    for (const p of this.panels) p.dispose();
    this.panels = [];
    this.splitCleanup?.();
    this.splitCleanup = null;
    this.splitEl?.remove();
    this.splitEl = null;
    this.stage?.setMainPassEnabled?.(true);
    this.stage = null;
    this.root = null;
    this.attached = false;
  }

  /** Back to the default aim (the middle of the target, straight at it). */
  resetAim(): void {
    this.userYaw = 0;
    this.userPitch = 0;
    this.onAimChange?.();
    this.stage?.requestRender();
  }

  /* ---------------------------------------------------------------- internals */

  private buildPanels(mode: ViewMode): void {
    for (const p of this.panels) p.dispose();
    this.panels = [];
    this.mode = mode;
    const models: PanelModel[] = mode === "both" ? ["globe", "flat"] : [mode];
    for (const m of models) {
      const p = new Panel(m, (which) => {
        this.narrowShows = which;
        for (const q of this.panels) q.stripKey = q.overlayKey = "";
        this.stage?.requestRender();
      });
      this.root!.append(p.root, p.strip);
      p.handle = this.stage!.addInset({ scene: p.scene, camera: p.camera, rect: () => (p.rect.w > 2 && p.rect.h > 2 ? p.rect : null) });
      this.attachDrag(p);
      this.panels.push(p);
    }
    this.stage!.setMainPassEnabled?.(false);
  }

  private attachDrag(p: Panel): void {
    let down: { x: number; y: number; yaw: number; pitch: number } | null = null;
    p.root.addEventListener("pointerdown", (e) => {
      down = { x: e.clientX, y: e.clientY, yaw: this.userYaw, pitch: this.userPitch };
      p.root.setPointerCapture(e.pointerId);
    });
    p.root.addEventListener("pointermove", (e) => {
      if (!down || p.rect.w < 2 || !this.input) return;
      const degPerPx = this.input.lensHFovDeg / p.rect.w;
      this.userYaw = clamp(down.yaw - (e.clientX - down.x) * degPerPx, -this.input.lensHFovDeg * 2, this.input.lensHFovDeg * 2);
      this.userPitch = clamp(down.pitch + (e.clientY - down.y) * degPerPx, -30, 30);
      this.onAimChange?.();
      this.stage?.requestRender();
    });
    const up = (e: PointerEvent): void => {
      down = null;
      if (p.root.hasPointerCapture(e.pointerId)) p.root.releasePointerCapture(e.pointerId);
    };
    p.root.addEventListener("pointerup", up);
    p.root.addEventListener("pointercancel", up);
    p.root.addEventListener("dblclick", () => this.resetAim());
    p.root.addEventListener("keydown", (e) => {
      const step = (this.input?.lensHFovDeg ?? 5) * 0.1;
      if (e.key === "ArrowLeft") this.userYaw -= step;
      else if (e.key === "ArrowRight") this.userYaw += step;
      else if (e.key === "ArrowUp") this.userPitch += step;
      else if (e.key === "ArrowDown") this.userPitch -= step;
      else if (e.key === "Home") {
        this.resetAim();
        e.preventDefault();
        return;
      } else return;
      e.preventDefault();
      this.onAimChange?.();
      this.stage?.requestRender();
    });
  }

  /** New controls: the target's frame in doubles, its matrix, the clip numbers. */
  private applyView(p: Panel): void {
    const inp = this.input;
    if (!inp) return;
    const v = inp.view;
    const f = panelFrame(v, p.model);
    p.frame = f;
    const key = `${inp.objectId}|${v.params.targetHeightM}`;
    if (!p.mesh || key !== p.meshKey) {
      if (p.mesh) {
        p.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
      }
      const built = buildObject(inp.objectId, v.params.targetHeightM);
      p.mesh = new THREE.Mesh(built.geometry, p.objMat);
      p.mesh.frustumCulled = false;
      p.mesh.matrixAutoUpdate = false;
      p.scene.add(p.mesh);
      p.meshKey = key;
    }
    // T(foot) . Rx(lean) . Ry(pi) . T(0, -submerge, 0): built in doubles, uploaded as float32 (the foot is at most about 250 km from the eye)
    const m = M_A.makeTranslation(f.foot[0], f.foot[1], f.foot[2]).multiply(M_B.makeRotationX(f.leanRad)).multiply(M_C.makeRotationY(Math.PI)).multiply(M_D.makeTranslation(0, -f.submergeM, 0));
    p.mesh.matrix.copy(m);
    p.mesh.matrixWorldNeedsUpdate = true;
    const u = p.objMat.uniforms;
    u["uClip"]!.value = f.model === "globe" ? 1 : 0;
    u["uHorizonZ"]!.value = Number.isFinite(f.horizonZ) ? f.horizonZ : 1e9;
    u["uTanDip"]!.value = f.tanDip;
    u["uSubmerge"]!.value = f.submergeM;
    const s = p.skyMat.uniforms;
    s["uSinDip"]!.value = f.sinDip;
    s["uEye"]!.value = Math.max(0.05, f.eyeM);
    s["uWave"]!.value = v.params.waveHeightM;
    p.stripKey = "";
    p.overlayKey = "";
  }

  private layout(): void {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const M = 16;
    const panelEl = document.querySelector(".panel");
    const pr = panelEl ? panelEl.getBoundingClientRect() : null;
    let right = W - M;
    // The mute bead sits bottom-left on desktop and tablet (44 px + 16 px margin), so the views and strips stop above it. On a phone the bead is top-right.
    let bottom = W >= 600 ? H - 64 : H - M;
    if (pr && pr.width > 0) {
      if (pr.left > W * 0.35) right = pr.left - M; // the usual right-hand panel
      else bottom = Math.min(bottom, pr.top - M); // a bottom sheet on a phone
    }
    const top = 64;
    const left = M;
    const availW = Math.max(120, right - left);
    const availH = Math.max(120, bottom - top);
    // two panels need about 560 px; below that one shows at a time with a Globe | Flat switch
    const narrow = this.panels.length === 2 && availW < 560;
    const shown = narrow ? this.panels.filter((p) => p.model === this.narrowShows) : this.panels;
    const n = shown.length;
    const gap = SPLIT_GAP_PX;
    const viewH = this.split === null ? viewHeightFor(availH, null) : viewHeightFor(availH, this.split);
    const stripH = Math.max(40, availH - gap - viewH);
    const colW = (availW - gap * (n - 1)) / n;
    for (const p of this.panels) {
      const on = shown.includes(p);
      p.root.hidden = !on;
      p.strip.hidden = !on;
      p.root.classList.toggle("hz-narrow", narrow);
      if (narrow) {
        p.switchBtns.globe.setAttribute("aria-pressed", String(p.model === "globe"));
        p.switchBtns.flat.setAttribute("aria-pressed", String(p.model === "flat"));
      }
      if (!on) {
        p.rect = { x: 0, y: 0, w: 0, h: 0 }; // the inset skips a panel with no rectangle
        p.stripRect = { x: 0, y: 0, w: 0, h: 0 };
      }
    }
    shown.forEach((p, i) => {
      const x = left + i * (colW + gap);
      p.rect = { x, y: top, w: colW, h: viewH };
      p.stripRect = { x, y: top + viewH + gap, w: colW, h: stripH };
      setBox(p.root, p.rect);
      setBox(p.strip, p.stripRect);
      p.root.classList.toggle("hz-small", viewH < 230 || colW < 300);
    });
    this.placeSplitHandle(left, top, availW, availH, viewH);
  }

  /* ---------------------------------------------------------------- the draggable divider */

  private buildSplitHandle(): void {
    if (!this.root) return;
    const grip = el("span", { class: "hz-split-grip", "aria-hidden": "true" });
    const h = el("div", { class: "hz-split", role: "separator", tabindex: "0", "aria-orientation": "horizontal", "aria-label": "Height of the views and the profiles" }, grip);
    h.title = "Drag to resize. Up and Down arrows move it, Home and End go to the limits, double-click resets.";
    h.addEventListener("pointerdown", (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const r = h.getBoundingClientRect();
      this.splitDrag = { id: e.pointerId, grab: e.clientY - (r.top + r.height / 2) };
      try {
        h.setPointerCapture(e.pointerId);
      } catch {
        /* a synthetic pointer: the move listeners on the handle still work */
      }
      h.classList.add("is-dragging");
      document.body.classList.add("is-split-dragging");
    });
    // Moves and the release are listened for on the window for the length of a drag, so they arrive even where pointer capture is not available.
    const move = (e: PointerEvent): void => {
      const d = this.splitDrag;
      if (!d || e.pointerId !== d.id) return;
      this.setSplit(fracFromPointer(this.splitAvailH, e.clientY - this.splitTopY, d.grab), false);
    };
    const end = (e: PointerEvent): void => {
      const d = this.splitDrag;
      if (!d || e.pointerId !== d.id) return;
      this.splitDrag = null;
      h.classList.remove("is-dragging");
      document.body.classList.remove("is-split-dragging");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      saveSplit(this.split);
    };
    this.splitCleanup = () => {
      this.splitDrag = null;
      h.classList.remove("is-dragging");
      document.body.classList.remove("is-split-dragging");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
    h.addEventListener("pointerdown", () => {
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
    });
    h.addEventListener("keydown", (e) => {
      const next = splitAfterKey(this.splitAvailH, this.split, e.key);
      if (next === null) return;
      e.preventDefault();
      e.stopPropagation();
      this.setSplit(next, true);
    });
    h.addEventListener("dblclick", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.resetSplit();
    });
    this.root.appendChild(h);
    this.splitEl = h;
  }

  /** Sets the views' share of the free height (clamped when used), and keeps it when `save` is true. */
  setSplit(frac: number, save: boolean): void {
    const { min, max } = shareLimits(this.splitAvailH || 600);
    this.split = Math.min(max, Math.max(min, frac));
    if (save) saveSplit(this.split);
    this.stage?.requestRender();
  }

  /** Back to the default split, and forget the remembered one. */
  resetSplit(): void {
    this.split = null;
    saveSplit(null);
    this.stage?.requestRender();
  }

  /** The current split for tests and readouts: the views' share of the free height, 0..1. */
  get splitShare(): number {
    return shareFor(this.splitAvailH || 600, this.split);
  }

  private placeSplitHandle(left: number, top: number, availW: number, availH: number, viewH: number): void {
    this.splitAvailH = availH;
    this.splitTopY = top;
    const h = this.splitEl;
    if (!h) return;
    const s = h.style;
    s.left = `${left}px`;
    s.width = `${availW}px`;
    const hh = h.offsetHeight || SPLIT_HANDLE_PX; // 32 px, or 40 on a coarse pointer (scene.css)
    s.top = `${Math.round(top + viewH + SPLIT_GAP_PX / 2 - hh / 2)}px`;
    const lim = shareLimits(availH);
    const now = String(Math.round(shareFor(availH, this.split) * 100));
    if (h.getAttribute("aria-valuenow") !== now) h.setAttribute("aria-valuenow", now);
    h.setAttribute("aria-valuemin", String(Math.ceil(lim.min * 100)));
    h.setAttribute("aria-valuemax", String(Math.floor(lim.max * 100)));
    h.setAttribute("aria-valuetext", `Views ${now}% of the height, profiles ${100 - Number(now)}%`);
  }

  private updatePanel(p: Panel, inp: SceneInput): void {
    const { w, h } = p.rect;
    if (w < 2 || h < 2) return;
    const hFov = inp.lensHFovDeg;
    const aspect = w / h;
    p.camera.fov = vFovDeg(hFov, aspect);
    p.camera.aspect = aspect;
    p.camera.updateProjectionMatrix();
    p.camera.position.set(0, 0, 0);
    // facing +z (toward the target), the same yaw and pitch in both panels
    p.camera.rotation.set(this.pitch * DEG, Math.PI - this.userYaw * DEG, 0, "YXZ");
    p.camera.updateMatrixWorld(true);
    p.skyMat.uniforms["uTime"]!.value = this.time;
    this.drawOverlay(p, inp);
    this.drawStrip(p, inp);
  }

  private drawOverlay(p: Panel, inp: SceneInput): void {
    const v = inp.view;
    const hFov = inp.lensHFovDeg;
    const { w, h } = p.rect;
    const mv = p.model === "globe" ? v.globe : v.flat;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const sub = p.model === "globe" ? `${formatHeight(v.globe.hiddenM)} hidden · ${formatHeight(v.globe.visibleM)} visible` : `none hidden · all ${formatHeight(v.flat.visibleM)} visible`;
    if (p.sub.textContent !== sub) p.sub.textContent = sub;
    const flags: string[] = [];
    const rf = resolutionFlags(mv.angularHeightDeg, hFov, w);
    if (mv.fullyHidden) flags.push("Nothing of it is above the horizon line");
    else {
      if (rf.belowEye) flags.push("Below what the eye can resolve (1′)");
      if (rf.belowOnePixel) flags.push("Below one pixel at this lens");
    }
    const ft = flags.join(" · ");
    if (p.flags.textContent !== ft) p.flags.textContent = ft;
    const key = [w, h, hFov, this.pitch.toFixed(5), this.userYaw.toFixed(4), p.frame.dipRad, inp.showOtherCut, v.globe.bottomElevationDeg, dpr].join("|");
    if (key === p.overlayKey) return;
    p.overlayKey = key;
    if (p.overlay.width !== Math.round(w * dpr) || p.overlay.height !== Math.round(h * dpr)) {
      p.overlay.width = Math.round(w * dpr);
      p.overlay.height = Math.round(h * dpr);
      p.overlay.style.width = `${w}px`;
      p.overlay.style.height = `${h}px`;
    }
    const c = p.overlay.getContext("2d");
    if (!c) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const Y = (elev: number): number => h / 2 - rowOffsetPx(elev, this.pitch, hFov, w);
    c.font = '11px "Inter", system-ui, sans-serif';
    c.textBaseline = "middle";
    const yEye = Y(0);
    const dipDeg = p.frame.dipRad / DEG;
    const yHor = Y(-dipDeg);
    if (yEye > -10 && yEye < h + 10) {
      c.strokeStyle = "rgba(255,255,255,0.35)";
      c.lineWidth = 1;
      c.setLineDash([3, 5]);
      c.beginPath();
      c.moveTo(0, yEye);
      c.lineTo(w - 52, yEye);
      c.stroke();
      c.setLineDash([]);
    }
    const dipArcmin = dipDeg * 60;
    const horText = dipArcmin < 0.05 ? "horizon at eye level" : `horizon ${dipArcmin.toFixed(1)}′ below eye level`;
    if (yHor > 14 && yHor < h - 6) {
      c.font = '11px "Inter", system-ui, sans-serif';
      const tw = c.measureText(horText).width + 12;
      c.fillStyle = "rgba(20, 24, 30, 0.72)";
      c.fillRect(8, yHor - 9, tw, 18);
      c.fillStyle = "#ece8de";
      c.textAlign = "left";
      c.fillText(horText, 14, yHor);
    }
    if (inp.showOtherCut && p.model === "flat" && v.globe.hiddenM > 0 && v.globe.bottomElevationDeg !== null) {
      const yc = Y(v.globe.bottomElevationDeg);
      if (yc > 0 && yc < h) {
        c.strokeStyle = "rgba(230, 190, 120, 0.9)";
        c.setLineDash([6, 4]);
        c.beginPath();
        c.moveTo(0, yc);
        c.lineTo(w - 52, yc);
        c.stroke();
        c.setLineDash([]);
        c.fillStyle = "rgba(230, 190, 120, 0.95)";
        c.textAlign = "left";
        c.fillText("where the globe model cuts it", 14, yc - 9);
      }
    }
    this.drawRuler(c, w, h, hFov);
  }

  private drawRuler(c: CanvasRenderingContext2D, w: number, h: number, hFov: number): void {
    const vHalf = vFovDeg(hFov, w / h) / 2;
    const lo = this.pitch - vHalf;
    const hi = this.pitch + vHalf;
    const steps = [30, 10, 5, 2, 1, 0.5, 0.25, 0.1, 1 / 20, 1 / 30, 1 / 60, 1 / 120, 1 / 600];
    const pxPerDeg = degreesToPixels(1, hFov, w) || 1;
    let step = steps[0]!;
    for (const s of steps) if (s * pxPerDeg >= 34) step = s; // the finest step that still gives ticks 34 px apart or more
    c.textAlign = "right";
    c.textBaseline = "middle";
    c.font = '10px "Inter", system-ui, sans-serif';
    const first = Math.ceil(lo / step) * step;
    for (let e = first; e <= hi + 1e-9; e += step) {
      const y = h / 2 - rowOffsetPx(e, this.pitch, hFov, w);
      if (y < 8 || y > h - 8) continue;
      c.strokeStyle = "rgba(255,255,255,0.6)";
      c.beginPath();
      c.moveTo(w - 10, y);
      c.lineTo(w - 3, y);
      c.stroke();
      const label = Math.abs(e) < 1e-9 ? "0°" : Math.abs(e) >= 1 ? `${trim(e)}°` : `${trim(e * 60)}′`;
      const tw = c.measureText(label).width;
      c.fillStyle = "rgba(20, 24, 30, 0.7)";
      c.fillRect(w - 14 - tw - 3, y - 7, tw + 6, 14);
      c.fillStyle = "#ece8de";
      c.fillText(label, w - 14, y);
    }
  }

  private drawStrip(p: Panel, inp: SceneInput): void {
    const v = inp.view;
    const { w, h } = p.stripRect;
    const ch = h - 18; // the title row above the canvas
    if (w < 40 || ch < 30) return;
    const n = inp.exaggeration === "fit" || !(inp.exaggeration > 0) ? fitExaggeration(v, w, ch) : inp.exaggeration;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const key = [w, ch, n, v.params.eyeHeightM, v.params.distanceKm, v.params.targetHeightM, v.params.k, v.params.radiusKm, v.params.waveHeightM, this.units, dpr].join("|");
    if (key === p.stripKey) return;
    p.stripKey = key;
    if (p.stripCanvas.width !== Math.round(w * dpr) || p.stripCanvas.height !== Math.round(ch * dpr)) {
      p.stripCanvas.width = Math.round(w * dpr);
      p.stripCanvas.height = Math.round(ch * dpr);
      p.stripCanvas.style.width = `${w}px`;
      p.stripCanvas.style.height = `${ch}px`;
    }
    const c = p.stripCanvas.getContext("2d");
    if (!c) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawProfile(c, w, ch, v, p.model, n, this.units);
    p.stripTitle.textContent = p.model === "globe" ? "Side profile · globe model" : "Side profile · flat model";
  }
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const trim = (x: number): string => String(Math.round(x * 1000) / 1000);
function setBox(node: HTMLElement, r: Rect): void {
  const s = node.style;
  s.left = `${r.x}px`;
  s.top = `${r.y}px`;
  s.width = `${r.w}px`;
  s.height = `${r.h}px`;
}
