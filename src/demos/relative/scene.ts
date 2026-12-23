// Demo 10, "Relative to...": the picture's three.js scene (ARCHITECTURE 6.14.1, 6.14.2). One world group in ECL axes (x toward the equinox, z the ecliptic's north pole, scene units from frames.ts); the frame
// is the group's matrix (frames.ts poseMatrix), so the camera never needs to know which frame it is in. The stars are outside the group: they only turn with the frame, never shift (infinitely far).
// It draws what the core says; it computes no angle. In the Stars and Earth frames the Sun and the Moon's direction are drawn on a celestial sphere round the Earth (their distances are meaningless in a view that
// shows the sky turning), in the You frame the sky is directions only on a dome.
import * as THREE from "three";
import type { Vec3 } from "../../contracts/core";
import type { Bodies, RelativeFrame } from "../../core/relative";
import { orbitRing, type ScaleMap, type ScenePositions } from "./frames";

export const COLOURS = Object.freeze({ ivory: 0xf3eee2, silver: 0xc3cbd8, gold: 0xf2c56e, clay: 0xe39a68, sea: 0x1d4468, steel: 0x8db6dd, ink: 0x07090d });
/** The celestial sphere round the Earth, scene units, and the sky dome around an observer. */
export const CELESTIAL_RADIUS = 9;
export const DOME_RADIUS = 40;
const STAR_RADIUS = 300_000;

export interface SceneLabel { id: string; text: string; pos: Vec3; cls?: string }
export interface RelInput {
  frame: RelativeFrame;
  map: ScaleMap;
  bodies: Bodies;
  pos: ScenePositions;
  observer: { up: Vec3; east: Vec3; north: Vec3 };
  placeLatLon: { lat: number; lon: number };
  /** The Earth's orbit, km in ECL centre the Sun. */
  orbitKm: readonly Vec3[];
  /** The Earth's place at the four season instants, scene units, with their names. */
  seasons: { name: string; pos: Vec3 }[];
  exaggerate: boolean;
  showMoonOrbit: boolean;
  showNodes: boolean;
  /** Declinations of the Sun and the Moon now, degrees, the true obliquity, and the directions from the Earth (unit, ECL). */
  sunDecDeg: number;
  moonDecDeg: number;
  obliquityDeg: number;
  sunDir: Vec3;
  moonDir: Vec3;
  /** You frame: the Sun's path today and on the two solstices, and the compass, all as unit directions in ECL. */
  skyPaths: { today: Vec3[]; summer: Vec3[]; winter: Vec3[] } | null;
  /** Scene units per screen pixel at the focus now (the Sun frame enlarges the Earth to about 14 px and runs its axis out to the arc). */
  unitPerPx: number;
  focusEarth: boolean;
}

const v3 = (a: readonly number[]): THREE.Vector3 => new THREE.Vector3(a[0], a[1], a[2]);
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** A ring of n points of radius r about a centre, in the plane normal to `normal`, as a closed line loop positions array. */
export function ringPoints(centre: Vec3, normal: Vec3, r: number, n = 128): Vec3[] {
  const nn = unit(normal), ref: Vec3 = Math.abs(nn[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u = unit(cross(nn, ref)), w = cross(nn, u);
  const out: Vec3[] = [];
  for (let k = 0; k <= n; k++) { const a = (k / n) * 2 * Math.PI, c = Math.cos(a) * r, s = Math.sin(a) * r; out.push([centre[0] + u[0] * c + w[0] * s, centre[1] + u[1] * c + w[1] * s, centre[2] + u[2] * c + w[2] * s]); }
  return out;
}

class Poly {
  readonly line: THREE.Line;
  private geo = new THREE.BufferGeometry();
  private cap = 0;
  constructor(colour: number, opacity: number, dashed = false, parent?: THREE.Object3D) {
    const mat = dashed ? new THREE.LineDashedMaterial({ color: colour, transparent: true, opacity, dashSize: 0.5, gapSize: 0.35, depthWrite: false }) : new THREE.LineBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false });
    this.line = new THREE.Line(this.geo, mat);
    this.line.frustumCulled = false;
    this.dashed = dashed;
    parent?.add(this.line);
  }
  private dashed: boolean;
  set(points: readonly Vec3[] | null, dashScale = 1): void {
    if (!points || points.length < 2) { this.line.visible = false; return; }
    this.line.visible = true;
    if (points.length !== this.cap) { this.geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(points.length * 3), 3)); this.cap = points.length; }
    const a = this.geo.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < points.length; i++) a.setXYZ(i, points[i]![0], points[i]![1], points[i]![2]);
    a.needsUpdate = true;
    this.geo.computeBoundingSphere();
    if (this.dashed) {
      const m = this.line.material as THREE.LineDashedMaterial;
      m.dashSize = 0.5 * dashScale; m.gapSize = 0.35 * dashScale;
      this.line.computeLineDistances();
    }
  }
  dispose(): void { this.geo.dispose(); (this.line.material as THREE.Material).dispose(); }
}

export class RelScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(35, 1.5, 0.01, 1_000_000);
  readonly world = new THREE.Group();
  readonly labels: SceneLabel[] = [];
  private starsPts: THREE.Points | null = null;
  private stars = new THREE.Group();
  private sunMesh: THREE.Mesh;
  private earthG = new THREE.Group();
  private earthMesh: THREE.Mesh;
  private pin: THREE.Mesh;
  private moonMesh: THREE.Mesh;
  private markers: THREE.Points;
  private light = new THREE.PointLight(0xffffff, 2.2, 0, 0);
  private ground: THREE.Mesh;
  private skySun: THREE.Mesh;
  private skyMoon: THREE.Mesh;
  private youMark = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 10), new THREE.MeshBasicMaterial({ color: COLOURS.ivory }));
  private dirSun: THREE.Mesh;
  private dirMoon: THREE.Mesh;
  private ghosts: THREE.Mesh[] = [];
  private polys: Record<string, Poly> = {};
  private axisLines: Record<string, Poly> = {};
  private nodeMarks: THREE.Mesh[] = [];
  private texture: THREE.CanvasTexture | null = null;

  constructor() {
    this.scene.add(this.world, this.stars, new THREE.AmbientLight(0xffffff, 0.45));
    this.world.matrixAutoUpdate = false;
    this.world.add(this.light);
    const sphere = (r: number, colour: number, basic = false): THREE.Mesh => new THREE.Mesh(new THREE.SphereGeometry(r, 48, 24), basic ? new THREE.MeshBasicMaterial({ color: colour }) : new THREE.MeshLambertMaterial({ color: colour }));
    this.sunMesh = sphere(1, COLOURS.gold, true);
    this.earthMesh = sphere(1, COLOURS.sea);
    this.pin = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshBasicMaterial({ color: COLOURS.gold }));
    this.earthG.matrixAutoUpdate = false;
    this.earthG.add(this.earthMesh, this.pin);
    this.moonMesh = sphere(1, 0xb9bcc4);
    this.dirSun = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 12), new THREE.MeshBasicMaterial({ color: COLOURS.gold }));
    this.dirMoon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 12), new THREE.MeshBasicMaterial({ color: COLOURS.silver }));
    this.skySun = new THREE.Mesh(new THREE.SphereGeometry(DOME_RADIUS * 0.04, 20, 12), new THREE.MeshBasicMaterial({ color: COLOURS.gold }));
    this.skyMoon = new THREE.Mesh(new THREE.SphereGeometry(DOME_RADIUS * 0.034, 20, 12), new THREE.MeshBasicMaterial({ color: COLOURS.silver }));
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(DOME_RADIUS, 96), new THREE.MeshBasicMaterial({ color: 0x1a3342, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    this.ground.matrixAutoUpdate = false;
    const mg = new THREE.BufferGeometry();
    mg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3));
    this.markers = new THREE.Points(mg, new THREE.PointsMaterial({ color: COLOURS.ivory, size: 7, sizeAttenuation: false, depthTest: false, transparent: true, opacity: 0.9 }));
    this.markers.frustumCulled = false;
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshBasicMaterial({ color: COLOURS.sea, transparent: true, opacity: 0.85 }));
      this.ghosts.push(g);
    }
    for (let i = 0; i < 2; i++) this.nodeMarks.push(new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshBasicMaterial({ color: COLOURS.silver })));
    this.world.add(this.youMark, this.sunMesh, this.earthG, this.moonMesh, this.dirSun, this.dirMoon, this.skySun, this.skyMoon, this.ground, this.markers, ...this.ghosts, ...this.nodeMarks);
    const P = (id: string, colour: number, op: number, dashed = false): void => { this.polys[id] = new Poly(colour, op, dashed, this.world); };
    P("orbit", COLOURS.ivory, 0.55); P("orbitEx", COLOURS.clay, 0.8, true); P("moonOrbit", COLOURS.silver, 0.8, true); P("eclPlane", COLOURS.ivory, 0.18);
    P("equator", COLOURS.ivory, 0.6, true); P("ecliptic", COLOURS.gold, 0.9); P("sunToday", COLOURS.gold, 0.95); P("decN", COLOURS.ivory, 0.45, true); P("decS", COLOURS.ivory, 0.45, true);
    P("moonCircle", COLOURS.silver, 0.6, true); P("pathToday", COLOURS.gold, 0.95); P("pathSummer", COLOURS.ivory, 0.5, true); P("pathWinter", COLOURS.ivory, 0.5, true); P("domeEq", COLOURS.ivory, 0.5, true); P("domeEcl", COLOURS.gold, 0.5);
    for (const id of ["earthAxis", "eclAxis", "moonAxisL", "moonOrbitAxis", "nodeLine"]) this.axisLines[id] = new Poly(id === "eclAxis" ? COLOURS.ivory : id === "earthAxis" ? COLOURS.steel : id === "nodeLine" ? COLOURS.silver : COLOURS.silver, id === "eclAxis" ? 0.45 : 0.9, id === "eclAxis" || id === "moonOrbitAxis" || id === "nodeLine", this.world);
    for (const g of this.ghosts) g.visible = false;
  }

  /** Stars: unit directions in ECL (J2000 equatorial precessed to the date, then turned to ECL), magnitudes brighter than the limit. Points whose size follows brightness. */
  setStars(dirs: Float32Array, mags: Float32Array): void {
    if (this.starsPts) { this.stars.remove(this.starsPts); this.starsPts.geometry.dispose(); }
    const n = mags.length;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = dirs[i * 3]! * STAR_RADIUS; pos[i * 3 + 1] = dirs[i * 3 + 1]! * STAR_RADIUS; pos[i * 3 + 2] = dirs[i * 3 + 2]! * STAR_RADIUS;
      const b = Math.max(0.22, Math.min(1, 1.15 - 0.16 * mags[i]!)); // brighter = whiter
      col[i * 3] = b; col[i * 3 + 1] = b; col[i * 3 + 2] = b * 0.96;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.starsPts = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }));
    this.starsPts.frustumCulled = false;
    this.stars.add(this.starsPts);
  }
  setEarthTexture(canvas: HTMLCanvasElement): void {
    this.texture?.dispose();
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    const m = this.earthMesh.material as THREE.MeshLambertMaterial;
    m.map = this.texture; m.color.set(0xffffff); m.needsUpdate = true;
  }

  /** The world group's matrix (frames.ts poseMatrix), and the star sphere's: the rotation only, at the camera. */
  setPose(matrix: number[]): void {
    this.world.matrix.fromArray(matrix);
    this.world.matrixWorldNeedsUpdate = true;
    const r = new THREE.Matrix4().fromArray(matrix);
    r.setPosition(0, 0, 0);
    this.stars.matrixAutoUpdate = false;
    this.stars.matrix.copy(r);
    this.stars.matrix.setPosition(this.camera.position);
    this.stars.matrixWorldNeedsUpdate = true;
  }

  /** Lay the world out for one instant, frame, scale and set of toggles. The label list is rebuilt. */
  layout(inp: RelInput): void {
    const { frame, map, bodies: b, pos } = inp;
    const you = frame === "you", sunF = frame === "sun", starsF = frame === "stars", earthF = frame === "earth", moonF = frame === "moon";
    const sky = starsF || earthF; // the celestial sphere round the Earth
    this.labels.length = 0;
    const L = (id: string, text: string, p: Vec3, cls?: string): void => { this.labels.push({ id, text, pos: p, cls }); };
    // the bodies
    this.sunMesh.visible = sunF && !inp.focusEarth;
    this.sunMesh.position.copy(v3(pos.sun)); this.sunMesh.scale.setScalar(map.sunRadius);
    this.earthG.visible = !you;
    const ex = b.earthBasis.x, ey = b.earthBasis.y, ez = b.earthBasis.z;
    this.earthG.matrix.makeBasis(v3(ex), v3(ez), v3([-ey[0], -ey[1], -ey[2]]));
    this.earthG.matrix.setPosition(v3(pos.earth));
    this.earthG.matrixWorldNeedsUpdate = true;
    const eS = sunF && !inp.focusEarth ? Math.max(1, Math.min(6, 13 * inp.unitPerPx / map.earthRadius)) : 1;
    this.earthMesh.scale.setScalar(map.earthRadius * eS);
    const lat = (inp.placeLatLon.lat * Math.PI) / 180, lon = (inp.placeLatLon.lon * Math.PI) / 180;
    this.pin.position.set(Math.cos(lat) * Math.cos(lon) * 1.01 * eS, Math.sin(lat) * 1.01 * eS, -Math.cos(lat) * Math.sin(lon) * 1.01 * eS);
    this.pin.visible = !you;
    this.moonMesh.visible = !you;
    this.moonMesh.position.copy(v3(pos.moon)); this.moonMesh.scale.setScalar(map.moonRadius);
    // the sky dome (You): the Sun and the Moon on their directions, the ground disc
    this.ground.visible = you;
    this.skySun.visible = you; this.skyMoon.visible = you; this.youMark.visible = false;
    if (you) {
      const o = pos.observer, up = inp.observer.up, east = inp.observer.east, north = inp.observer.north;
      this.ground.matrix.makeBasis(v3(east), v3(north), v3(up));
      this.ground.matrix.setPosition(v3(add(o, mul(up, -0.05)))); // a little below the eye, so the ground is a floor and not an edge-on line
      this.ground.matrixWorldNeedsUpdate = true;
      this.skySun.position.copy(v3(add(o, mul(inp.sunDir, DOME_RADIUS))));
      this.skyMoon.position.copy(v3(add(o, mul(inp.moonDir, DOME_RADIUS))));
      this.youMark.visible = true; this.youMark.position.copy(v3(o));
      L("you", "You", add(o, [0, 0, 0]), "ivory");
      L("sun-dir", "Sun", add(o, mul(inp.sunDir, DOME_RADIUS)), "gold");
      L("moon-dir", "Moon", add(o, mul(inp.moonDir, DOME_RADIUS)), "silver");
      for (const [t, d] of [["N", north], ["E", east], ["S", mul(north, -1)], ["W", mul(east, -1)]] as const) L(`c-${t}`, t, add(o, mul(d, DOME_RADIUS * 0.9)), "compass");
    }
    // direction markers: the Sun on the celestial sphere (Stars, Earth), the Sun near the Moon (Moon frame)
    const focusE = sunF && inp.focusEarth; // Earth in focus in the Sun frame: the Sun is far behind, so it is a direction here
    this.dirSun.visible = sky || moonF || focusE;
    const sunDirPos: Vec3 = moonF ? add(pos.moon, mul(inp.sunDir, 7)) : focusE ? add(pos.earth, mul(inp.sunDir, map.moonDistance * 1.7)) : add(pos.earth, mul(inp.sunDir, CELESTIAL_RADIUS));
    this.dirSun.position.copy(v3(sunDirPos));
    this.dirMoon.visible = false;
    if (sky || moonF || focusE) L("sun-dir", "Sun (direction)", sunDirPos, "gold");
    if (!you) L("earth", "Earth", pos.earth, "earth");
    if (!you && !(moonF && false)) L("moon", "Moon", pos.moon, "silver");
    if (sunF && !focusE) L("sun", "Sun", pos.sun, "gold");
    // markers enlarged on the True scale
    const mk = this.markers.geometry.getAttribute("position") as THREE.BufferAttribute;
    mk.setXYZ(0, pos.sun[0], pos.sun[1], pos.sun[2]); mk.setXYZ(1, pos.earth[0], pos.earth[1], pos.earth[2]); mk.setXYZ(2, pos.moon[0], pos.moon[1], pos.moon[2]);
    mk.needsUpdate = true;
    this.markers.visible = map.id === "true" && (sunF || moonF);
    this.light.position.copy(v3(pos.sun));
    // rings and lines
    const sunFrame = sunF && !inp.focusEarth;
    this.polys["orbit"]!.set(sunFrame ? orbitRing(inp.orbitKm.concat([inp.orbitKm[0]!]), map) : null);
    this.polys["orbitEx"]!.set(sunFrame && inp.exaggerate && map.id === "schematic" ? orbitRing(inp.orbitKm.concat([inp.orbitKm[0]!]), map, 20) : null, 2);
    const moonRingOn = !you && (inp.showMoonOrbit || moonF);
    this.polys["moonOrbit"]!.set(moonRingOn ? ringPoints(pos.earth, b.moonOrbitNormal, map.moonDistance, 160) : null, 0.5);
    this.polys["eclPlane"]!.set(moonRingOn && inp.showMoonOrbit ? ringPoints(pos.earth, [0, 0, 1], map.moonDistance * 1.0, 160) : null);
    for (let i = 0; i < 2; i++) {
      const n = i === 0 ? b.nodeLine.ascending : b.nodeLine.descending;
      this.nodeMarks[i]!.visible = moonRingOn && inp.showNodes;
      this.nodeMarks[i]!.position.copy(v3(add(pos.earth, mul(n, map.moonDistance))));
    }
    this.axisLines["nodeLine"]!.set(moonRingOn && inp.showNodes ? [add(pos.earth, mul(b.nodeLine.descending, map.moonDistance * 1.15)), add(pos.earth, mul(b.nodeLine.ascending, map.moonDistance * 1.15))] : null);
    if (moonRingOn && inp.showNodes) { L("node-a", "ascending node", add(pos.earth, mul(b.nodeLine.ascending, map.moonDistance * 1.15)), "silver"); }
    // celestial sphere rings round the Earth
    const R = CELESTIAL_RADIUS;
    this.polys["equator"]!.set(sky ? ringPoints(pos.earth, b.earthAxis, R, 160) : null, 1.6);
    this.polys["ecliptic"]!.set(sky ? ringPoints(pos.earth, [0, 0, 1], R, 160) : null);
    const decPoint = (decDeg: number): { c: Vec3; r: number } => { const d = (decDeg * Math.PI) / 180; return { c: add(pos.earth, mul(b.earthAxis, R * Math.sin(d))), r: R * Math.cos(d) }; };
    const today = decPoint(inp.sunDecDeg), north = decPoint(inp.obliquityDeg), south = decPoint(-inp.obliquityDeg);
    this.polys["sunToday"]!.set(earthF ? ringPoints(today.c, b.earthAxis, today.r, 160) : null);
    this.polys["decN"]!.set(earthF ? ringPoints(north.c, b.earthAxis, north.r, 160) : null, 1.6);
    this.polys["decS"]!.set(earthF ? ringPoints(south.c, b.earthAxis, south.r, 160) : null, 1.6);
    const mD = decPoint(inp.moonDecDeg), mR = map.moonDistance / R;
    this.polys["moonCircle"]!.set(earthF ? ringPoints(add(pos.earth, mul(b.earthAxis, map.moonDistance * Math.sin((inp.moonDecDeg * Math.PI) / 180))), b.earthAxis, map.moonDistance * Math.cos((inp.moonDecDeg * Math.PI) / 180), 160) : null, 0.7);
    void mD; void mR;
    if (earthF) { L("circ", "Sun's circle today", add(today.c, mul(unit(cross(b.earthAxis, [0, 0, 1])), today.r)), "gold"); }
    if (starsF) { L("ecl-l", "ecliptic: the Sun's path", add(pos.earth, mul(unit(cross([0, 0, 1], b.earthAxis)), -R)), "gold"); L("eq-l", "the sky's equator", add(pos.earth, mul(unit(cross(b.earthAxis, [0, 0, 1])), R)), "ivory"); }
    // axes
    const ax = (id: string, from: Vec3, dir: Vec3, len: number, on: boolean): void => { this.axisLines[id]!.set(on ? [from, add(from, mul(dir, len))] : null, 0.4); };
    const axisLen = sunF && !inp.focusEarth ? Math.max(map.id === "true" ? 6 : 4, 84 * inp.unitPerPx) : 2.6;
    ax("earthAxis", add(pos.earth, mul(b.earthAxis, -axisLen)), b.earthAxis, 2 * axisLen, !you);
    ax("eclAxis", add(pos.earth, mul([0, 0, 1], -axisLen)), [0, 0, 1], 2 * axisLen, !you);
    const mlen = moonF ? 0.9 : 0.5;
    ax("moonAxisL", add(pos.moon, mul(b.moonPole, -mlen)), b.moonPole, 2 * mlen, moonF);
    ax("moonOrbitAxis", add(pos.moon, mul(b.moonOrbitNormal, -mlen)), b.moonOrbitNormal, 2 * mlen, moonF);
    // the four Earths of the year (Sun frame): the axis keeps its direction
    for (let i = 0; i < 4; i++) {
      const g = this.ghosts[i]!, s = inp.seasons[i];
      const near = !!s && Math.hypot(s.pos[0] - pos.earth[0], s.pos[1] - pos.earth[1], s.pos[2] - pos.earth[2]) < 34 * inp.unitPerPx; // the Earth itself is there: no second one, no second label
      g.visible = sunF && !focusE && !!s && map.id === "schematic" && !near;
      if (s) { g.position.copy(v3(s.pos)); g.scale.setScalar(Math.max(1.7, eS * 0.7)); }
      if (sunF && !focusE && s && map.id === "schematic" && !near) L(`season-${i}`, s.name, add(s.pos, [0, 0, -(3.2 + 26 * inp.unitPerPx)]), "ivory");
    }
    // You: the sky's lines
    const pt = (dirs: Vec3[] | undefined): Vec3[] | null => (dirs ? dirs.map((d) => add(pos.observer, mul(d, DOME_RADIUS))) : null);
    this.polys["pathToday"]!.set(you ? pt(inp.skyPaths?.today) : null);
    this.polys["pathSummer"]!.set(you ? pt(inp.skyPaths?.summer) : null, 3);
    this.polys["pathWinter"]!.set(you ? pt(inp.skyPaths?.winter) : null, 3);
    this.polys["domeEq"]!.set(you ? ringPoints(pos.observer, b.earthAxis, DOME_RADIUS, 160) : null, 3);
    this.polys["domeEcl"]!.set(you ? ringPoints(pos.observer, [0, 0, 1], DOME_RADIUS, 160) : null);
  }

  /** Where the world's origin (the camera's target) is: always the screen's origin; the camera orbits it. */
  dispose(): void {
    this.texture?.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
    });
  }
}
