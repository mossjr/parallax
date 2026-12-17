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

  constructor(readonly samples: number, readonly dashed: boolean, color: number, width: number, order: number) {
    const segs = dashed ? Math.floor(samples / 2) : samples - 1;
    const geo = new LineSegmentsGeometry();
    geo.setPositions(new Float32Array(segs * 6));
    this.buffer = (geo.attributes["instanceStart"] as THREE.InterleavedBufferAttribute).data;
    this.data = this.buffer.array as Float32Array;
    this.material = new LineMaterial({ color, linewidth: width, transparent: true, depthWrite: false, worldUnits: false });
    this.object = new LineSegments2(geo, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = order;
  }

  /** Fill from a function that writes sample i into `out` (x, y, z). */
  fill(write: (i: number, out: THREE.Vector3) => void): void {
    const v = this.tmp;
    const d = this.data;
    if (this.dashed) {
      const segs = Math.floor(this.samples / 2);
      for (let s = 0; s < segs; s++) {
        write(s * 2, v);
        d[s * 6] = v.x;
        d[s * 6 + 1] = v.y;
        d[s * 6 + 2] = v.z;
        write(s * 2 + 1, v);
        d[s * 6 + 3] = v.x;
        d[s * 6 + 4] = v.y;
        d[s * 6 + 5] = v.z;
      }
    } else {
      for (let i = 0; i < this.samples - 1; i++) {
        write(i, v);
        d[i * 6] = v.x;
        d[i * 6 + 1] = v.y;
        d[i * 6 + 2] = v.z;
        write(i + 1, v);
        d[i * 6 + 3] = v.x;
        d[i * 6 + 4] = v.y;
        d[i * 6 + 5] = v.z;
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

export interface RouteLines {
  /** Latitude and longitude samples of the great circle and of the straight disc line (mapped back to lat/lon), first = from, last = to. */
  globePath: readonly LatLon[];
  flatPath: readonly LatLon[];
}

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
    this.group.add(this.ring.object, this.globeLine.object, this.flatLine.object);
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

  /** New route or new matching latitude: the lines and the ring are rebuilt on the next `refresh`. */
  setRoute(from: LatLon, to: LatLon, lines: RouteLines, matchLatDeg: number): void {
    this.from = from;
    this.to = to;
    this.route = lines;
    this.ringLat = matchLatDeg;
    this.dirty = true;
  }

  setRingVisible(on: boolean): void {
    this.ring.object.visible = on;
  }
  setThirdVisible(on: boolean): void {
    this.planes.third.group.visible = on;
  }

  /** A point on the surface lifted along its normal, in scene units. */
  private lifted(lat: number, lon: number, t: number, k: number, lift: number, out: THREE.Vector3): THREE.Vector3 {
    const p = surfacePointK(lat, lon, t, k);
    const n = surfaceNormalScaled(lat, lon, t, k);
    return out.set(p[0] + n[0] * lift, p[1] + n[1] * lift, p[2] + n[2] * lift);
  }

  /** Where a label or pin goes for this place: on the surface, a little above it. */
  anchor(lat: number, lon: number, t: number, k: number, out: THREE.Vector3, lift = LIFT.pin * 2): THREE.Vector3 {
    return this.lifted(lat, lon, t, k, lift, out);
  }

  /** Rewrites the line vertices when the morph, the disc scale or the route changed. Cheap otherwise. */
  refresh(t: number, k: number): void {
    if (!this.route) return;
    if (!this.dirty && Math.abs(t - this.lastT) < 1e-5 && Math.abs(k - this.lastK) < 1e-5) return;
    this.dirty = false;
    this.lastT = t;
    this.lastK = k;
    const g = this.route.globePath;
    const f = this.route.flatPath;
    this.globeLine.fill((i, out) => {
      const p = g[Math.round((i / (this.globeLine.samples - 1)) * (g.length - 1))]!;
      this.lifted(p.lat, p.lon, t, k, LIFT.route, out);
    });
    this.flatLine.fill((i, out) => {
      const p = f[Math.round((i / (this.flatLine.samples - 1)) * (f.length - 1))]!;
      this.lifted(p.lat, p.lon, t, k, LIFT.route * 1.5, out);
    });
    this.ring.fill((i, out) => {
      const lon = -180 + (i / (this.ringSamples - 1)) * 360;
      this.lifted(this.ringLat, lon, t, k, LIFT.ring, out);
    });
  }

  /** Pins and aircraft. `camDist` keeps them readable from far away and not huge up close. */
  place(t: number, k: number, camDist: number, planes: Partial<Record<PlaneKind, { here: LatLon; ahead: LatLon; reverse?: boolean }>>): void {
    const s = Math.max(0.011, Math.min(0.06, camDist * 0.016));
    this.lifted(this.from.lat, this.from.lon, t, k, LIFT.pin, this.pinA.position);
    this.lifted(this.to.lat, this.to.lon, t, k, LIFT.pin, this.pinB.position);
    this.pinA.scale.setScalar(s * 0.34);
    this.pinB.scale.setScalar(s * 0.34);
    for (const kind of ["globe", "flat", "third"] as const) {
      const ac = this.planes[kind];
      const at = planes[kind];
      if (!at || !ac.group.visible) continue;
      const here = this.lifted(at.here.lat, at.here.lon, t, k, LIFT.plane, this.v);
      this.n.set(...surfaceNormalScaled(at.here.lat, at.here.lon, t, k));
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
    for (const l of [this.globeLine, this.flatLine, this.ring]) l.material.resolution.set(w, h);
  }

  dispose(): void {
    this.globeLine.dispose();
    this.flatLine.dispose();
    this.ring.dispose();
    this.planeGeo.dispose();
    this.pinGeo.dispose();
    for (const m of this.materials) m.dispose();
  }
}
