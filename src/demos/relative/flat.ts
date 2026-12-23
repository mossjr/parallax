// Demo 10, "Relative to..." on the flat model (ARCHITECTURE 6.14.7, D107): three frames (the disc, the Sun, You), everything drawn through the code that already places the flat bodies:
// the ground (`flatGround`), the Sun above its sub-point (`flatSunPosition`), the Moon (`flatMoonPosition`), the chosen map and the Disc scale. Scene units here are the flat code's own: one unit is 6,371 km, +Y up.
// No tilt, no axis, no node is drawn: no flat source gives a figure for them, so those rows say "This model doesn't say" in the panel. The Sun's seasonal circuit between the tropics is stated on the monopole (the wiki names
// the two tropics as its limits) and a what-if on the others; where the gate says not stated, the body is not drawn. No commentary.
import * as THREE from "three";
import type { FlatParams, LatLon, Vec3 } from "../../contracts/core";
import { flatGround } from "../../core/flat-ground";
import { flatMoonPosition, moonGroundPoint, resolveMoonParams } from "../../core/moon";
import { flatSunPosition } from "../../core/flat";
import { gateOf } from "../../app/flatGate";
import { COLOURS, ringPoints, type SceneLabel } from "./scene";
import type { Pose } from "./frames";

const R = 6371.0088;
export const FLAT_UNIT_KM = R;

export interface FlatInput {
  params: FlatParams;
  epochMs: number;
  place: LatLon;
  /** The Sun's declination now and the true obliquity, degrees (the tropics are drawn at plus and minus the obliquity). */
  sunDecDeg: number;
  obliquityDeg: number;
  frame: "disc" | "sun" | "you";
}

/** The geometry the readouts use, from the same functions. */
export interface FlatGeometry {
  sun: Vec3;
  moon: Vec3;
  pin: Vec3;
  /** Ground radius of the Sun's circuit now, the tropics' circuits, and the Moon's, km from the map's centre. */
  sunCircuitKm: number;
  tropicsKm: { north: number; south: number };
  moonCircuitKm: number;
  /** The ground point under the Sun, km from the pin along the ground. */
  groundDistanceKm: number;
  east: Vec3; north: Vec3; up: Vec3;
}

const v3 = (a: readonly number[]): THREE.Vector3 => new THREE.Vector3(a[0], a[1], a[2]);

export class FlatView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(35, 1.5, 0.0005, 1000);
  readonly world = new THREE.Group();
  readonly labels: SceneLabel[] = [];
  private sun = new THREE.Mesh(new THREE.SphereGeometry(0.035, 24, 12), new THREE.MeshBasicMaterial({ color: COLOURS.gold }));
  private moon = new THREE.Mesh(new THREE.SphereGeometry(0.028, 24, 12), new THREE.MeshBasicMaterial({ color: COLOURS.silver }));
  private pin = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 10), new THREE.MeshBasicMaterial({ color: COLOURS.ivory }));
  private disc = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshBasicMaterial({ color: 0x24343f, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
  private lines = new Map<string, THREE.Line>();
  private geom: FlatGeometry | null = null;

  constructor() {
    this.scene.add(this.world);
    this.world.matrixAutoUpdate = false;
    this.disc.rotation.x = -Math.PI / 2;
    this.world.add(this.disc, this.sun, this.moon, this.pin);
  }
  get geometry(): FlatGeometry | null { return this.geom; }

  private poly(id: string, pts: readonly Vec3[] | null, colour: number, opacity: number, dashed = false): void {
    let l = this.lines.get(id);
    if (!l) {
      const m = dashed ? new THREE.LineDashedMaterial({ color: colour, transparent: true, opacity, dashSize: 0.12, gapSize: 0.09, depthWrite: false }) : new THREE.LineBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false });
      l = new THREE.Line(new THREE.BufferGeometry(), m);
      l.frustumCulled = false;
      this.world.add(l);
      this.lines.set(id, l);
    }
    if (!pts || pts.length < 2) { l.visible = false; return; }
    l.visible = true;
    const a = new Float32Array(pts.length * 3);
    pts.forEach((p, i) => { a[i * 3] = p[0]; a[i * 3 + 1] = p[1]; a[i * 3 + 2] = p[2]; });
    l.geometry.setAttribute("position", new THREE.BufferAttribute(a, 3));
    l.geometry.computeBoundingSphere();
    if (dashed) l.computeLineDistances();
  }

  setPose(matrix: number[]): void {
    this.world.matrix.fromArray(matrix);
    this.world.updateMatrixWorld(true);
  }

  /** Where the pin stands and its local axes, from the chosen map's own frame (the same one Sunrise and sunset uses). */
  pinFrame(params: FlatParams, place: LatLon): { origin: Vec3; east: Vec3; north: Vec3; up: Vec3 } {
    const f = flatGround(params).frame(place.lat, place.lon);
    return { origin: f.origin as unknown as Vec3, east: f.east as unknown as Vec3, north: f.north as unknown as Vec3, up: f.up as unknown as Vec3 };
  }

  layout(inp: FlatInput): FlatGeometry {
    const gr = flatGround(inp.params), p = inp.params, you = inp.frame === "you";
    // the gate (flat-model-support): a body the sources do not state for this map is not drawn
    const showSun = gateOf(p.model, "sun").shows, showMoon = gateOf(p.model, "moon").shows;
    this.labels.length = 0;
    const L = (id: string, text: string, pos: Vec3, cls?: string): void => { this.labels.push({ id, text, pos, cls }); };
    // the map: a graticule through the map's own projection (every 30 degrees), so any map draws its own shape
    const grat: Vec3[][] = [];
    for (let lat = -60; lat <= 60; lat += 30) { const row: Vec3[] = []; for (let lon = -180; lon <= 180; lon += 6) row.push(gr.point(lat, lon)); grat.push(row); }
    for (let lon = -180; lon < 180; lon += 30) { const col: Vec3[] = []; for (let lat = -88; lat <= 88; lat += 4) col.push(gr.point(lat, lon)); grat.push(col); }
    grat.forEach((g, i) => this.poly(`grat-${i}`, g, COLOURS.ivory, 0.22));
    for (const [id, l] of this.lines) if (id.startsWith("grat-") && Number(id.slice(5)) >= grat.length) l.visible = false;
    // the disc fill for the maps that are discs (monopole, plane): the south pole's ring is the rim
    const rim = Math.hypot(...(gr.point(-90, 0) as unknown as [number, number, number]));
    const isDisc = gr.model.id === "monopole" || gr.model.id === "plane";
    this.disc.visible = isDisc;
    this.disc.scale.setScalar(Math.max(0.05, rim));
    this.disc.position.y = -0.002;
    const rho = (lat: number): number => { const q = gr.point(lat, 0); return Math.hypot(q[0], q[2]); };
    const sunPos = flatSunPosition(inp.epochMs, p) as Vec3, moonPos = flatMoonPosition(inp.epochMs, p) as Vec3;
    const pinF = this.pinFrame(p, inp.place), pinPos = gr.point(inp.place.lat, inp.place.lon) as Vec3;
    const moonG = moonGroundPoint(inp.epochMs);
    const mp = resolveMoonParams(p);
    void mp;
    // bodies
    this.sun.visible = showSun; this.sun.position.copy(v3(sunPos));
    this.moon.visible = showMoon; this.moon.position.copy(v3(moonPos));
    this.pin.position.copy(v3([pinPos[0], 0.01, pinPos[2]]));
    this.pin.visible = true;
    // circuits (the monopole and the plane: radial from the centre; the sub-point rule on the others still draws the ring where the map has a centre)
    const hSun = p.sunHeightKm / R, hMoon = (p.moonHeightKm ?? 5000) / R;
    const rS = rho(inp.sunDecDeg), rN = rho(inp.obliquityDeg), rSo = rho(-inp.obliquityDeg), rM = rho(moonG.lat);
    const ringOn = isDisc && showSun;
    this.poly("sunToday", ringOn ? ringPoints([0, hSun, 0], [0, 1, 0], rS, 128) : null, COLOURS.gold, 0.95);
    this.poly("tropicN", ringOn ? ringPoints([0, hSun, 0], [0, 1, 0], rN, 128) : null, COLOURS.ivory, 0.5, true);
    this.poly("tropicS", ringOn ? ringPoints([0, hSun, 0], [0, 1, 0], rSo, 128) : null, COLOURS.ivory, 0.5, true);
    this.poly("moonRing", isDisc && showMoon ? ringPoints([0, hMoon, 0], [0, 1, 0], rM, 128) : null, COLOURS.silver, 0.6, true);
    // the sight line from the pin to the Sun and to the ground point under it
    this.poly("sight", showSun ? [[pinPos[0], 0.01, pinPos[2]], sunPos] : null, COLOURS.gold, 0.7, true);
    this.poly("subSun", showSun ? [[sunPos[0], 0, sunPos[2]], sunPos] : null, COLOURS.gold, 0.35, true);
    if (showSun) L("sun", "Sun (enlarged)", [sunPos[0], sunPos[1] + 0.07, sunPos[2]], "gold");
    if (showMoon) L("moon", "Moon (enlarged)", [moonPos[0], moonPos[1] + 0.06, moonPos[2]], "silver");
    L("pin", you ? "You are here" : inp.place.lat === 0 && inp.place.lon === 0 ? "0\u00b0, 0\u00b0" : "You", [pinPos[0], 0.07, pinPos[2]], "ivory");
    if (isDisc) L("center", "centre", [0, 0.05, 0], "ivory");
    const g: FlatGeometry = {
      sun: sunPos, moon: moonPos, pin: pinPos, sunCircuitKm: rS * R, tropicsKm: { north: rN * R, south: rSo * R }, moonCircuitKm: rM * R,
      groundDistanceKm: Math.hypot(sunPos[0] - pinPos[0], sunPos[2] - pinPos[2]) * R, east: pinF.east, north: pinF.north, up: pinF.up,
    };
    this.geom = g;
    return g;
  }

  dispose(): void {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
    });
  }
}

/** The flat frames as poses of the world (the same pose maths as the globe's, frames.ts): the disc is the identity (screen right = +X, up = +Y, toward = +Z); the Sun's frame holds the Sun's ground point at the
 *  origin with the disc turning beneath it (the Sun on the +Z axis); You stands at the pin with east to the right and north away from the viewer. */
export function flatPose(frame: "disc" | "sun" | "you", g: FlatGeometry): Pose {
  if (frame === "disc") return { origin: [0, 0, 0], right: [1, 0, 0], up: [0, 1, 0], toward: [0, 0, 1] };
  if (frame === "sun") {
    const x = g.sun[0], z = g.sun[2], l = Math.hypot(x, z) || 1, dx = x / l, dz = z / l;
    return { origin: [x, 0, z], right: l < 1e-9 ? [1, 0, 0] : [dz, 0, -dx], up: [0, 1, 0], toward: l < 1e-9 ? [0, 0, 1] : [dx, 0, dz] };
  }
  return { origin: [g.pin[0], 0.01, g.pin[2]], right: g.east, up: g.up, toward: [-g.north[0], -g.north[1], -g.north[2]] };
}
