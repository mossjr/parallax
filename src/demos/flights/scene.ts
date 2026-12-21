// Demo 4 (Flight paths): what is drawn on top of the Earth. Two routes, the matching ring, two airport pins and up to three aircraft, all as
// latitude/longitude pushed through core's surfacePointK at the current morph and disc scale, so one picture serves both models.
// The lines are screen-width lines (three's LineSegments2), updated in place: no allocation while the morph or the scale eases.
import * as THREE from "three";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import type { LatLon } from "../../contracts/core";
import { surfacePointK } from "../../core/flights";
import { surfaceNormalScaled } from "../../core/flights-ui";
import { mapSurfacePoint, umbrellaScale, type FlatMapSurface } from "../../engine/flatMap";
import type { PlaneKind } from "./model";

/** Aditya's tokens: steel = Globe model, clay = Flat model, and the red matching circle that is used for nothing else. */
export const COLOURS = { globe: 0x8db6dd, flat: 0xe39a68, ring: 0xee4e5e, ink: 0x07090d, pin: 0xf6f1e6 } as const;

/** How far a line floats above the surface, scene units (1 = one Earth radius). */
const LIFT = { route: 0.004, ring: 0.003, plane: 0.014, pin: 0.006 };

/** One screen-width line drawn as segments. `dashed` keeps every other segment, so the straight line reads as dashed without needing line distances. */
class SegLine {
  readonly object: LineSegments2;
  private readonly data: Float32Array;
  private readonly buffer: THREE.InterleavedBuffer;
  readonly material: LineMaterial;

  /** Segments one path takes in the buffer. */
  readonly segsPer: number;

  constructor(readonly samples: number, readonly dashed: boolean, color: number, width: number, order: number, readonly paths = 1) {
    this.segsPer = dashed ? Math.floor(samples / 2) : samples - 1;
    const segs = this.segsPer * paths;
    const geo = new LineSegmentsGeometry();
    geo.setPositions(new Float32Array(segs * 6));
    this.buffer = (geo.attributes["instanceStart"] as THREE.InterleavedBufferAttribute).data;
    this.data = this.buffer.array as Float32Array;
    this.material = new LineMaterial({ color, linewidth: width, transparent: true, depthWrite: false, worldUnits: false });
    this.object = new LineSegments2(geo, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = order;
  }

  /** Fill path `path` from a function that writes sample i into `out` (x, y, z). Call `commit()` after the last path. */
  fill(write: (i: number, out: THREE.Vector3) => void, path = 0, cut?: (i: number, j: number) => boolean): void {
    const v = this.tmp;
    const d = this.data;
    const o = path * this.segsPer * 6;
    if (this.dashed) {
      for (let s = 0; s < this.segsPer; s++) {
        write(s * 2, v);
        d[o + s * 6] = v.x;
        d[o + s * 6 + 1] = v.y;
        d[o + s * 6 + 2] = v.z;
        // a line cut here (a seam, the gap between two discs) is not drawn across: both ends of this piece sit on its first point
        if (!cut?.(s * 2, s * 2 + 1)) write(s * 2 + 1, v);
        d[o + s * 6 + 3] = v.x;
        d[o + s * 6 + 4] = v.y;
        d[o + s * 6 + 5] = v.z;
      }
    } else {
      for (let i = 0; i < this.samples - 1; i++) {
        write(i, v);
        d[o + i * 6] = v.x;
        d[o + i * 6 + 1] = v.y;
        d[o + i * 6 + 2] = v.z;
        if (!cut?.(i, i + 1)) write(i + 1, v);
        d[o + i * 6 + 3] = v.x;
        d[o + i * 6 + 4] = v.y;
        d[o + i * 6 + 5] = v.z;
      }
    }
    this.buffer.needsUpdate = true;
  }

  private readonly tmp = new THREE.Vector3();

  dispose(): void {
    this.object.geometry.dispose();
    this.material.dispose();
  }
}

/** Distance in pixels from a point to the segment a-b. */
export function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-12) return Math.hypot(px - ax, py - ay);
  const u = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  return Math.hypot(px - (ax + u * dx), py - (ay + u * dy));
}

/** A top-down aircraft silhouette, nose toward -Z, lying in the XZ plane facing +Y. Unit length 2 (nose to tail), wing span about 1.8. */
function aircraftGeometry(): THREE.BufferGeometry {
  const pts: [number, number][] = [
    [0, -1.0], [0.09, -0.55], [0.9, 0.05], [0.9, 0.22], [0.1, 0.12], [0.08, 0.6], [0.34, 0.85], [0.34, 0.97],
    [0, 0.88], [-0.34, 0.97], [-0.34, 0.85], [-0.08, 0.6], [-0.1, 0.12], [-0.9, 0.22], [-0.9, 0.05], [-0.09, -0.55],
  ];
  // ShapeGeometry lies in XY facing +Z; after rotateX(-90 degrees) the shape's y becomes -z, so give it (x, -z)
  const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(-Math.PI / 2);
  return g;
}

interface Aircraft {
  group: THREE.Group;
  body: THREE.Mesh;
  halo: THREE.Mesh;
}

/** Every listed route, faint, so one can be hovered and picked. `id` is the route record's id. */
export interface BackgroundRoute {
  id: string;
  globePath: readonly LatLon[];
  flatPath: readonly LatLon[];
  /** Sample indices after which the line is cut (ARCHITECTURE 6.11: the rectangle's seam, the gap between the bi-polar discs). */
  globeBreaks?: ReadonlySet<number>;
  flatBreaks?: ReadonlySet<number>;
}
/** How strongly the faint routes show: resting, and while one is hovered. */
const BG_OPACITY = { rest: 0.24, hover: 0.07 };
const SELECTED_OPACITY = { rest: 1, hover: 0.5 };

export interface RouteLines {
  /** Latitude and longitude samples of the great circle and of the straight disc line (mapped back to lat/lon), first = from, last = to. */
  globePath: readonly LatLon[];
  flatPath: readonly LatLon[];
  globeBreaks?: ReadonlySet<number>;
  flatBreaks?: ReadonlySet<number>;
}

/** Is the line cut between path samples j0 and j1 (a cut sits after sample b, so b >= j0 and b < j1)? */
function cutBetween(breaks: ReadonlySet<number> | undefined, j0: number, j1: number): boolean {
  if (!breaks || breaks.size === 0) return false;
  for (let b = Math.min(j0, j1); b < Math.max(j0, j1); b++) if (breaks.has(b)) return true;
  return false;
}
/** A `cut` callback for a SegLine over a path of `len` points sampled at `samples`. */
const cutFor = (breaks: ReadonlySet<number> | undefined, samples: number, len: number) =>
  breaks && breaks.size > 0
    ? (i: number, j: number): boolean => cutBetween(breaks, Math.round((i / (samples - 1)) * (len - 1)), Math.round((j / (samples - 1)) * (len - 1)))
    : undefined;

export class FlightScene {
  readonly group = new THREE.Group();
  private readonly globeLine: SegLine;
  private readonly flatLine: SegLine;
  private readonly ring: SegLine;
  private readonly ringSamples = 181;
  private readonly planes: Record<PlaneKind, Aircraft>;
  private readonly pinA: THREE.Mesh;
  private readonly pinB: THREE.Mesh;
  private readonly planeGeo = aircraftGeometry();
  private readonly pinGeo = new THREE.SphereGeometry(1, 14, 10);
  private readonly materials: THREE.Material[] = [];
  private route: RouteLines | null = null;
  private bg: readonly BackgroundRoute[] = [];
  private bgGlobe: SegLine | null = null;
  private bgFlat: SegLine | null = null;
  private hlGlobe: SegLine;
  private hlFlat: SegLine;
  private hoverId: string | null = null;
  private hlDirty = false;
  private pickOut = new THREE.Vector3();
  private ringLat = 0;
  private from: LatLon = { lat: 0, lon: 0 };
  private to: LatLon = { lat: 0, lon: 0 };
  private lastT = NaN;
  private lastK = NaN;
  private dirty = true;
  private readonly v = new THREE.Vector3();
  private readonly n = new THREE.Vector3();
  private readonly fwd = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();
  private readonly last = new Map<PlaneKind, THREE.Vector3>();

  constructor() {
    this.group.name = "flights";
    this.group.frustumCulled = false;
    this.globeLine = new SegLine(129, false, COLOURS.globe, 3.2, 12);
    this.flatLine = new SegLine(129, true, COLOURS.flat, 3.2, 13);
    this.ring = new SegLine(this.ringSamples, false, COLOURS.ring, 2.6, 11);
    this.hlGlobe = new SegLine(65, false, COLOURS.globe, 5, 17);
    this.hlFlat = new SegLine(65, true, COLOURS.flat, 5, 18);
    this.hlGlobe.object.visible = false;
    this.hlFlat.object.visible = false;
    this.group.add(this.ring.object, this.globeLine.object, this.flatLine.object, this.hlGlobe.object, this.hlFlat.object);
    this.planes = { globe: this.makePlane(COLOURS.globe, 1), flat: this.makePlane(COLOURS.flat, 1), third: this.makePlane(COLOURS.globe, 0.62) };
    this.planes.third.group.visible = false;
    const pinMat = new THREE.MeshBasicMaterial({ color: COLOURS.pin, depthWrite: true });
    this.materials.push(pinMat);
    this.pinA = new THREE.Mesh(this.pinGeo, pinMat);
    this.pinB = new THREE.Mesh(this.pinGeo, pinMat);
    for (const p of [this.pinA, this.pinB]) {
      p.frustumCulled = false;
      p.renderOrder = 14;
      this.group.add(p);
    }
  }

  private makePlane(color: number, opacity: number): Aircraft {
    const body = new THREE.Mesh(this.planeGeo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: opacity < 1, opacity, depthWrite: false }));
    const halo = new THREE.Mesh(this.planeGeo, new THREE.MeshBasicMaterial({ color: COLOURS.ink, side: THREE.DoubleSide, transparent: true, opacity: 0.85 * opacity, depthWrite: false }));
    this.materials.push(body.material as THREE.Material, halo.material as THREE.Material);
    halo.scale.setScalar(1.28);
    halo.position.y = -0.02;
    body.position.y = 0.0;
    for (const o of [body, halo]) o.frustumCulled = false;
    body.renderOrder = 16;
    halo.renderOrder = 15;
    const group = new THREE.Group();
    group.add(halo, body);
    group.frustumCulled = false;
    group.matrixAutoUpdate = false;
    this.group.add(group);
    return { group, body, halo };
  }

  /** The id the picture's pick answers with: the chosen route's. Round 3: only the chosen route's lines and aircraft can be hovered. */
  activeId = "active";

  /** New route or new matching latitude: the lines and the ring are rebuilt on the next `refresh`. */
  setRoute(from: LatLon, to: LatLon, lines: RouteLines, matchLatDeg: number, id = "active"): void {
    this.activeId = id;
    this.from = from;
    this.to = to;
    this.route = lines;
    this.ringLat = matchLatDeg;
    this.dirty = true;
  }

  /** The faint routes behind the chosen one (every listed route, both models' lines). Rebuilt on the next `refresh`. */
  setBackground(list: readonly BackgroundRoute[]): void {
    const same = this.bg.length === list.length && this.bgGlobe !== null;
    this.bg = list;
    if (!same) {
      for (const l of [this.bgGlobe, this.bgFlat]) {
        if (l) {
          this.group.remove(l.object);
          l.dispose();
        }
      }
      if (list.length > 0) {
        this.bgGlobe = new SegLine(65, false, COLOURS.globe, 1.6, 9, list.length);
        this.bgFlat = new SegLine(65, true, COLOURS.flat, 1.6, 10, list.length);
        this.bgGlobe.material.opacity = this.bgFlat.material.opacity = BG_OPACITY.rest;
        this.group.add(this.bgGlobe.object, this.bgFlat.object);
      } else {
        this.bgGlobe = this.bgFlat = null;
      }
    }
    this.dirty = true;
    this.hlDirty = true;
  }

  /** Highlight one listed route (thicker, brighter) and dim the rest; null puts everything back. */
  setHover(id: string | null): void {
    if (id === this.hoverId) return;
    this.hoverId = id;
    this.hlDirty = true;
    const on = id !== null;
    if (this.bgGlobe && this.bgFlat) this.bgGlobe.material.opacity = this.bgFlat.material.opacity = on ? BG_OPACITY.hover : BG_OPACITY.rest;
    const sel = on ? SELECTED_OPACITY.hover : SELECTED_OPACITY.rest;
    this.globeLine.material.opacity = this.flatLine.material.opacity = sel;
    this.hlGlobe.object.visible = this.hlFlat.object.visible = on;
  }
  get hovered(): string | null {
    return this.hoverId;
  }

  /**
   * The listed route whose line passes within `tolPx` of a point on the screen, or null. Both models' lines count (the faint ones and the chosen one). Points on
   * the far side of the globe do not count, so a line cannot be picked through the Earth. `project` writes a scene point's pixel position and returns false when it is
   * behind the camera; `hidden` says whether a scene point is behind the globe.
   */
  pick(px: number, py: number, tolPx: number, t: number, k: number, project: (p: THREE.Vector3, out: { x: number; y: number }) => boolean, hidden: (p: THREE.Vector3) => boolean): { id: string; distPx: number } | null {
    // Round 3: only the CHOSEN route can be picked (its globe path, its flat path and its aircraft); every other route is ignored
    if (!this.route) return null;
    const a = { x: 0, y: 0 };
    const b = { x: 0, y: 0 };
    const v = this.pickOut;
    let d = Infinity;
    for (const path of [this.route.globePath, this.route.flatPath]) {
      let have = false;
      const step = Math.max(1, Math.floor(path.length / 96));
      for (let i = 0; i < path.length + step; i += step) {
        const q = path[Math.min(i, path.length - 1)]!;
        this.lifted(q.lat, q.lon, t, k, LIFT.route, v);
        const ok = project(v, b) && !hidden(v);
        if (ok && have) d = Math.min(d, segDist(px, py, a.x, a.y, b.x, b.y));
        else if (ok && !have) d = Math.min(d, Math.hypot(px - b.x, py - b.y));
        have = ok;
        a.x = b.x;
        a.y = b.y;
      }
    }
    // the aircraft count as part of the route: a disc of about 14 px about each
    for (const kind of ["globe", "flat", "third"] as const) {
      const ac = this.planes[kind];
      if (!ac.group.visible) continue;
      v.setFromMatrixPosition(ac.group.matrix);
      if (project(v, b) && !hidden(v)) d = Math.min(d, Math.max(0, Math.hypot(px - b.x, py - b.y) - 14));
    }
    const best = d <= tolPx ? { id: this.activeId, distPx: d } : null;
    return best;
  }

  setRingVisible(on: boolean): void {
    this.ring.object.visible = on;
  }
  setThirdVisible(on: boolean): void {
    this.planes.third.group.visible = on;
  }

  /** A point on the surface lifted along its normal, in scene units. */
  private lifted(lat: number, lon: number, t: number, k: number, lift: number, out: THREE.Vector3): THREE.Vector3 {
    const m = this.map;
    const n = surfaceNormalScaled(lat, lon, t, umbrellaScale(m, k));
    if (m) {
      const q = mapSurfacePoint(lat, lon, t, m, k, this.mapTmp);
      return out.set(q.x + n[0] * lift, q.y + n[1] * lift, q.z + n[2] * lift);
    }
    const p = surfacePointK(lat, lon, t, k);
    return out.set(p[0] + n[0] * lift, p[1] + n[1] * lift, p[2] + n[2] * lift);
  }
  private mapTmp = { x: 0, y: 0, z: 0 };
  /** ARCHITECTURE 6.11: the flat map the picture is drawn on (null: the monopole disc, as before). Set by the module each frame, before `refresh`. */
  private map: FlatMapSurface | null = null;
  private lastMap: FlatMapSurface | null = null;
  setMap(m: FlatMapSurface | null): void {
    this.map = m;
  }
  /** false: the chosen map gives no straight line between these places, so no flat line and no flat aircraft are drawn. */
  setFlatSaid(on: boolean): void {
    if (on === this.flatSaid) return;
    this.flatSaid = on;
    this.flatLine.object.visible = on;
    this.dirty = true;
    this.hlDirty = true;
  }
  private flatSaid = true;

  /** Where a label or pin goes for this place: on the surface, a little above it. */
  anchor(lat: number, lon: number, t: number, k: number, out: THREE.Vector3, lift = LIFT.pin * 2): THREE.Vector3 {
    return this.lifted(lat, lon, t, k, lift, out);
  }

  /** Rewrites the line vertices when the morph, the disc scale or the route changed. Cheap otherwise. */
  refresh(t: number, k: number): void {
    if (!this.route) return;
    if (this.map !== this.lastMap) {
      this.lastMap = this.map;
      this.dirty = true;
      this.hlDirty = true;
    }
    if (!this.dirty && Math.abs(t - this.lastT) < 1e-5 && Math.abs(k - this.lastK) < 1e-5) {
      this.paintHover(t, k);
      return;
    }
    this.dirty = false;
    this.lastT = t;
    this.lastK = k;
    const g = this.route.globePath;
    const f = this.route.flatPath;
    this.globeLine.fill((i, out) => {
      const p = g[Math.round((i / (this.globeLine.samples - 1)) * (g.length - 1))]!;
      this.lifted(p.lat, p.lon, t, k, LIFT.route, out);
    }, 0, cutFor(this.route.globeBreaks, this.globeLine.samples, g.length));
    this.flatLine.fill((i, out) => {
      const p = f[Math.round((i / (this.flatLine.samples - 1)) * (f.length - 1))]!;
      this.lifted(p.lat, p.lon, t, k, LIFT.route * 1.5, out);
    }, 0, cutFor(this.route.flatBreaks, this.flatLine.samples, f.length));
    this.ring.fill((i, out) => {
      const lon = -180 + (i / (this.ringSamples - 1)) * 360;
      this.lifted(this.ringLat, lon, t, k, LIFT.ring, out);
    });
    this.hlDirty = true;
    if (this.bgGlobe && this.bgFlat) {
      this.bg.forEach((r, n) => {
        this.bgGlobe!.fill((i, out) => {
          const p = r.globePath[Math.round((i / (this.bgGlobe!.samples - 1)) * (r.globePath.length - 1))]!;
          this.lifted(p.lat, p.lon, t, k, LIFT.route * 0.6, out);
        }, n, cutFor(r.globeBreaks, this.bgGlobe!.samples, r.globePath.length));
        this.bgFlat!.fill((i, out) => {
          const p = r.flatPath[Math.round((i / (this.bgFlat!.samples - 1)) * (r.flatPath.length - 1))]!;
          this.lifted(p.lat, p.lon, t, k, LIFT.route * 1.0, out);
        }, n, cutFor(r.flatBreaks, this.bgFlat!.samples, r.flatPath.length));
      });
    }
    this.paintHover(t, k);
  }

  /** The highlighted route's own lines, rewritten when the hover or the shape changed. */
  private paintHover(t: number, k: number): void {
    if (!this.hlDirty) return;
    this.hlDirty = false;
    const r = this.hoverId === null ? undefined : this.hoverId === this.activeId && this.route ? this.route : this.bg.find((x) => x.id === this.hoverId);
    if (!r) return;
    this.hlGlobe.fill((i, out) => {
      const p = r.globePath[Math.round((i / (this.hlGlobe.samples - 1)) * (r.globePath.length - 1))]!;
      this.lifted(p.lat, p.lon, t, k, LIFT.route * 2.2, out);
    }, 0, cutFor(r.globeBreaks, this.hlGlobe.samples, r.globePath.length));
    this.hlFlat.fill((i, out) => {
      const p = r.flatPath[Math.round((i / (this.hlFlat.samples - 1)) * (r.flatPath.length - 1))]!;
      this.lifted(p.lat, p.lon, t, k, LIFT.route * 2.6, out);
    }, 0, cutFor(r.flatBreaks, this.hlFlat.samples, r.flatPath.length));
  }

  /** Pins and aircraft. `camDist` keeps them readable from far away and not huge up close. */
  place(t: number, k: number, camDist: number, planes: Partial<Record<PlaneKind, { here: LatLon; ahead: LatLon; reverse?: boolean }>>): void {
    const s = Math.max(0.011, Math.min(0.06, camDist * 0.016));
    this.lifted(this.from.lat, this.from.lon, t, k, LIFT.pin, this.pinA.position);
    this.lifted(this.to.lat, this.to.lon, t, k, LIFT.pin, this.pinB.position);
    this.pinA.scale.setScalar(s * 0.34);
    this.pinB.scale.setScalar(s * 0.34);
    this.planes.flat.group.visible = this.flatSaid;
    for (const kind of ["globe", "flat", "third"] as const) {
      const ac = this.planes[kind];
      const at = planes[kind];
      if (!at || !ac.group.visible) continue;
      const here = this.lifted(at.here.lat, at.here.lon, t, k, LIFT.plane, this.v);
      this.n.set(...surfaceNormalScaled(at.here.lat, at.here.lon, t, umbrellaScale(this.map, k)));
      this.lifted(at.ahead.lat, at.ahead.lon, t, k, LIFT.plane, this.fwd);
      this.fwd.sub(here);
      if (at.reverse) this.fwd.negate(); // at the end of its path the aircraft heads away from where it just was
      this.fwd.addScaledVector(this.n, -this.fwd.dot(this.n));
      if (this.fwd.lengthSq() < 1e-14) {
        const keep = this.last.get(kind);
        if (keep) this.fwd.copy(keep);
        else this.fwd.set(0, 0, -1).addScaledVector(this.n, this.n.z);
      }
      this.fwd.normalize();
      this.last.set(kind, (this.last.get(kind) ?? new THREE.Vector3()).copy(this.fwd));
      this.right.crossVectors(this.fwd, this.n).normalize();
      // basis: x = right, y = up (the normal), z = backward (the nose points to -z)
      this.m.makeBasis(this.right, this.n, this.fwd.clone().negate());
      this.m.scale(this.v.clone().set(s, s, s));
      this.m.setPosition(here);
      ac.group.matrix.copy(this.m);
      ac.group.matrixWorldNeedsUpdate = true;
    }
  }

  /** LineMaterial needs the drawing-surface size to turn a width in pixels into a width on screen. */
  setResolution(w: number, h: number): void {
    for (const l of [this.globeLine, this.flatLine, this.ring, this.hlGlobe, this.hlFlat, this.bgGlobe, this.bgFlat]) l?.material.resolution.set(w, h);
  }

  dispose(): void {
    this.globeLine.dispose();
    this.flatLine.dispose();
    this.ring.dispose();
    this.hlGlobe.dispose();
    this.hlFlat.dispose();
    this.bgGlobe?.dispose();
    this.bgFlat?.dispose();
    this.planeGeo.dispose();
    this.pinGeo.dispose();
    for (const m of this.materials) m.dispose();
  }
}
