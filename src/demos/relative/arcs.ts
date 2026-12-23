// Demo 10, "Relative to...": the reusable angle arc and label chips (ARCHITECTURE 6.14.4, D104).
//   AngleArc  `{ a, b }` are two unit directions at one origin; the arc is the great-circle between them and the number it shows is acos(a . b) as drawn, so a label can never disagree with its arc.
//   ChipLayer DOM chips over the canvas (strings go in as text, never HTML), projected from the inset camera, decluttered by priority with a minimum separation, edge-on arcs hidden.
// The arc keeps a near-constant size on the screen (about 70 px), scaled from the camera's distance to its origin every frame, so it reads in every frame and both scales.
import * as THREE from "three";
import type { Vec3 } from "../../contracts/core";
import { COLOURS } from "./scene";

export type ArcColour = "ivory" | "silver" | "gold";
export interface ArcSpec {
  id: string;
  /** The chip's text: the name and the value, already written (the number is `degrees` to two decimals). */
  text: string;
  degrees: number;
  /** Two unit directions (ECL) at `origin` (scene units, ECL). */
  a: Vec3;
  b: Vec3;
  origin: Vec3;
  colour: ArcColour;
  dashed?: boolean;
  /** Lower number = kept first when chips collide. */
  priority: number;
  /** An arc too small to read (the Moon's axis, 1.54 degrees) is drawn this many times wider, and its chip says so. */
  magnify?: number;
  /** A fixed radius in scene units (the You frame, where the camera sits at the origin); else about 70 px on the screen. */
  fixedRadius?: number;
}
const HEX: Record<ArcColour, number> = { ivory: COLOURS.ivory, silver: COLOURS.silver, gold: COLOURS.gold };

const toV = (a: readonly number[]): THREE.Vector3 => new THREE.Vector3(a[0], a[1], a[2]);

/** The arc between two unit directions, n+1 points at radius r from an origin: a spherical interpolation, the short way. */
export function arcPoints(origin: Vec3, a: Vec3, b: Vec3, r: number, n = 48): Vec3[] {
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const th = Math.acos(dot), s = Math.sin(th);
  const out: Vec3[] = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const ka = s < 1e-9 ? 1 - t : Math.sin((1 - t) * th) / s, kb = s < 1e-9 ? t : Math.sin(t * th) / s;
    out.push([origin[0] + (a[0] * ka + b[0] * kb) * r, origin[1] + (a[1] * ka + b[1] * kb) * r, origin[2] + (a[2] * ka + b[2] * kb) * r]);
  }
  return out;
}
/** The direction `t` of the way from a to b along the great circle (t above 1 runs past b: used to draw a tiny angle wider). */
export function slerpDir(a: Vec3, b: Vec3, t: number): Vec3 {
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), th = Math.acos(dot), s = Math.sin(th);
  if (s < 1e-9) return a;
  const ka = Math.sin((1 - t) * th) / s, kb = Math.sin(t * th) / s;
  return [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb];
}
/** The angle between two arc end directions as drawn (what the chip must say), degrees. */
export function arcDegrees(a: Vec3, b: Vec3): number {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cx = a[1] * b[2] - a[2] * b[1], cy = a[2] * b[0] - a[0] * b[2], cz = a[0] * b[1] - a[1] * b[0];
  return (Math.atan2(Math.hypot(cx, cy, cz), dot) * 180) / Math.PI;
}

export class ChipLayer {
  private pool = new Map<string, HTMLElement>();
  private used = new Set<string>();
  private placed: { x: number; y: number }[] = [];
  private bounds = { x0: 0, y0: 0, x1: 1e9, y1: 1e9 };
  constructor(private host: HTMLElement, private minSep = 24) {}
  /** `bounds`: the stage rectangle in host px; a chip is kept inside it (never cut off at the panel or the edge). */
  begin(bounds?: { x: number; y: number; w: number; h: number }): void { this.used.clear(); this.placed.length = 0; this.bounds = bounds ? { x0: bounds.x, y0: bounds.y, x1: bounds.x + bounds.w, y1: bounds.y + bounds.h } : { x0: 0, y0: 0, x1: 1e9, y1: 1e9 }; }
  /** Place a chip at screen (x, y) (px in the host). Returns false (and hides it) when it would sit within the minimum separation of an earlier, higher-priority chip. Call in priority order. */
  place(id: string, text: string, cls: string, x: number, y: number): boolean {
    let el = this.pool.get(id);
    if (!el) { el = document.createElement("div"); el.setAttribute("aria-hidden", "true"); this.host.append(el); this.pool.set(id, el); }
    if (this.placed.some((p) => Math.abs(p.x - x) < this.minSep * 2.6 && Math.abs(p.y - y) < this.minSep)) { el.hidden = true; return false; }
    if (el.textContent !== text) el.textContent = text;
    const c = `rl-chip ${cls}`;
    if (el.className !== c) el.className = c;
    el.hidden = false;
    const hw = el.offsetWidth / 2 + 4, hh = el.offsetHeight / 2 + 2;
    x = Math.max(this.bounds.x0 + hw, Math.min(this.bounds.x1 - hw, x));
    y = Math.max(this.bounds.y0 + hh, Math.min(this.bounds.y1 - hh, y));
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`;
    this.used.add(id);
    this.placed.push({ x, y });
    return true;
  }
  end(): void { for (const [id, el] of this.pool) if (!this.used.has(id)) el.hidden = true; }
  dispose(): void { for (const el of this.pool.values()) el.remove(); this.pool.clear(); }
}

class OneArc {
  readonly arc: THREE.Line;
  readonly ticks: THREE.LineSegments;
  constructor(parent: THREE.Object3D) {
    this.arc = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: COLOURS.ivory, transparent: true, opacity: 0.95, depthTest: false }));
    this.ticks = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: COLOURS.ivory, transparent: true, opacity: 0.7, depthTest: false }));
    this.arc.frustumCulled = false; this.ticks.frustumCulled = false;
    this.arc.renderOrder = 5; this.ticks.renderOrder = 5;
    parent.add(this.arc, this.ticks);
  }
  dispose(): void { this.arc.geometry.dispose(); this.ticks.geometry.dispose(); (this.arc.material as THREE.Material).dispose(); (this.ticks.material as THREE.Material).dispose(); this.arc.removeFromParent(); this.ticks.removeFromParent(); }
}

export class ArcSet {
  private specs: ArcSpec[] = [];
  private lines = new Map<string, OneArc>();
  /** Arcs whose chip is on screen after the last update, with their degrees: the tests and the readouts read it. */
  readonly shown = new Map<string, number>();
  constructor(private world: THREE.Group, private chips: ChipLayer) {}
  set(specs: ArcSpec[]): void { this.specs = specs.slice().sort((p, q) => p.priority - q.priority); }
  /** Draw the arcs and place their chips. `view` is the camera and the world matrix; `box` the stage rectangle in host px. Call chips.begin() before and chips.end() after (the caller adds its own chips between). */
  update(camera: THREE.PerspectiveCamera, box: { x?: number; y?: number; w: number; h: number }, pxRadius = 70): void {
    const live = new Set<string>();
    this.shown.clear();
    const world = this.world.matrix;
    const tanHalf = Math.tan((camera.fov * Math.PI) / 360);
    for (const s of this.specs) {
      live.add(s.id);
      let one = this.lines.get(s.id);
      if (!one) { one = new OneArc(this.world); this.lines.set(s.id, one); }
      const o = toV(s.origin).applyMatrix4(world);
      const dist = Math.max(1e-6, o.distanceTo(camera.position));
      const r = s.fixedRadius ?? Math.max(1e-9, (pxRadius / box.h) * 2 * dist * tanHalf);
      const bEnd: Vec3 = s.magnify && s.magnify > 1 ? slerpDir(s.a, s.b, s.magnify) : s.b;
      const pts = arcPoints(s.origin, s.a, bEnd, r);
      const pa = new Float32Array(pts.length * 3);
      pts.forEach((p, i) => { pa[i * 3] = p[0]; pa[i * 3 + 1] = p[1]; pa[i * 3 + 2] = p[2]; });
      one.arc.geometry.setAttribute("position", new THREE.BufferAttribute(pa, 3));
      one.arc.geometry.computeBoundingSphere();
      const col = HEX[s.colour];
      (one.arc.material as THREE.LineBasicMaterial).color.setHex(col);
      (one.ticks.material as THREE.LineBasicMaterial).color.setHex(col);
      const tk = new Float32Array(12), o3 = s.origin;
      for (let e = 0; e < 2; e++) { const d = e === 0 ? s.a : bEnd; for (let k = 0; k < 3; k++) { tk[e * 6 + k] = o3[k]! + d[k]! * r * 0.78; tk[e * 6 + 3 + k] = o3[k]! + d[k]! * r * 1.14; } }
      one.ticks.geometry.setAttribute("position", new THREE.BufferAttribute(tk, 3));
      one.ticks.geometry.computeBoundingSphere();
      // the end points on the screen, to hide an arc that is edge-on or off screen, and to place the chip at its middle
      const mid = arcPoints(s.origin, s.a, bEnd, r * 1.28, 2)[1]!;
      const pm = toV(mid).applyMatrix4(world).project(camera);
      const pe1 = toV(pts[0]!).applyMatrix4(world).project(camera), pe2 = toV(pts[pts.length - 1]!).applyMatrix4(world).project(camera);
      const bx = box.x ?? 0, by = box.y ?? 0;
      const sx = (p: THREE.Vector3): number => bx + (p.x * 0.5 + 0.5) * box.w, sy = (p: THREE.Vector3): number => by + (-p.y * 0.5 + 0.5) * box.h;
      const apart = Math.hypot(sx(pe1) - sx(pe2), sy(pe1) - sy(pe2));
      const front = pm.z < 1 && pm.z > -1;
      const onScreen = front && pm.x > -1.05 && pm.x < 1.05 && pm.y > -1.05 && pm.y < 1.05;
      const edgeOn = apart < 3 && s.degrees > 0.5;
      one.arc.visible = onScreen && !edgeOn; one.ticks.visible = one.arc.visible;
      if (one.arc.visible && this.chips.place(`arc-${s.id}`, s.magnify && s.magnify > 1 ? `${s.text} (arc drawn ${s.magnify}\u00d7 wider)` : s.text, `is-arc is-${s.colour}`, sx(pm), sy(pm))) this.shown.set(s.id, s.degrees);
    }
    for (const [id, one] of this.lines) if (!live.has(id)) { one.dispose(); this.lines.delete(id); }
  }
  dispose(): void { for (const one of this.lines.values()) one.dispose(); this.lines.clear(); }
}
