// Demo 8, "Spinning air": the small things drawn besides the air. The storm seeds' rings (with the way they turn), the fixed stars and the spin axis (so Space reads as space and Earth shows the stars slide
// past), and the outward arrows of the spinning disc. Plain three; pure drawing, nothing here is data.
import * as THREE from "three";
import type { SimSeed, SimSurface } from "./sim";

const RING_PTS = 56;

/** One ring, a solid or dashed circle about a seed with an arrowhead for the way the air turns. */
class SeedRing {
  readonly group = new THREE.Group();
  private readonly solid: THREE.LineLoop;
  private readonly dashed: THREE.LineSegments;
  private readonly outer: THREE.LineLoop;
  private readonly head: THREE.LineSegments;
  private readonly sPos = new Float32Array(3 * RING_PTS);
  private readonly dPos = new Float32Array(3 * RING_PTS); // pairs: every other segment
  private readonly oPos = new Float32Array(3 * RING_PTS);
  private readonly hPos = new Float32Array(3 * 4);
  private readonly mat: THREE.LineBasicMaterial;
  constructor() {
    this.mat = new THREE.LineBasicMaterial({ color: 0xf3eee2, transparent: true, opacity: 0.95, depthWrite: false });
    const mk = (a: Float32Array): THREE.BufferGeometry => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(a, 3));
      return g;
    };
    this.solid = new THREE.LineLoop(mk(this.sPos), this.mat);
    this.dashed = new THREE.LineSegments(mk(this.dPos), this.mat);
    this.outer = new THREE.LineLoop(mk(this.oPos), new THREE.LineBasicMaterial({ color: 0xf3eee2, transparent: true, opacity: 0.45, depthWrite: false }));
    this.head = new THREE.LineSegments(mk(this.hPos), this.mat);
    for (const o of [this.solid, this.dashed, this.outer, this.head]) { o.frustumCulled = false; o.renderOrder = 8; this.group.add(o); }
    this.group.visible = false;
  }
  setColor(hex: number): void {
    this.mat.color.setHex(hex);
  }
  /**
   * Put it at centre c with the surface basis (east e, north n, up u), arc radius r (scene units), lifted by `lift` along u. `sign` is the way it turns seen from above (+1 counter-clockwise,
   * -1 clockwise, 0 no arrow); `dashed` for a low that fills at once; `selected` adds the outer ring.
   */
  place(c: THREE.Vector3, e: THREE.Vector3, n: THREE.Vector3, u: THREE.Vector3, r: number, sphere: boolean, sign: number, dashed: boolean, selected: boolean): void {
    this.group.visible = true;
    const pt = (a: number, rr: number, out: Float32Array, k: number): void => {
      const ca = Math.cos(a) * rr, sa = Math.sin(a) * rr;
      let x: number, y: number, z: number;
      if (sphere) {
        // a point at arc distance rr from c along direction (ca e + sa n)/rr: c cos + t sin
        const d = Math.hypot(ca, sa) || 1e-9;
        const cs = Math.cos(d), sn = Math.sin(d);
        const tx = (ca * e.x + sa * n.x) / d, ty = (ca * e.y + sa * n.y) / d, tz = (ca * e.z + sa * n.z) / d;
        x = (c.x * cs + tx * sn) * 1.012; y = (c.y * cs + ty * sn) * 1.012; z = (c.z * cs + tz * sn) * 1.012;
      } else {
        x = c.x + ca * e.x + sa * n.x + u.x * 0.02;
        y = c.y + ca * e.y + sa * n.y + u.y * 0.02;
        z = c.z + ca * e.z + sa * n.z + u.z * 0.02;
      }
      out[3 * k] = x; out[3 * k + 1] = y; out[3 * k + 2] = z;
    };
    for (let i = 0; i < RING_PTS; i++) {
      const a = (i / RING_PTS) * 2 * Math.PI;
      pt(a, r, this.sPos, i);
      pt(a, r * 1.4, this.oPos, i);
    }
    // dashed: segment i joins point i to i + 1 for even i only
    let k = 0;
    for (let i = 0; i < RING_PTS; i += 2) {
      pt((i / RING_PTS) * 2 * Math.PI, r, this.dPos, k++);
      pt(((i + 1) / RING_PTS) * 2 * Math.PI, r, this.dPos, k++);
    }
    // arrowhead at 45 degrees: a tip a little way along the turn, and two barbs back
    const a0 = Math.PI / 4;
    const dir = sign >= 0 ? 1 : -1;
    const da = 0.32 * dir;
    pt(a0 + da, r, this.hPos, 0); // tip
    pt(a0, r * 1.25, this.hPos, 1); // barb out
    pt(a0 + da, r, this.hPos, 2);
    pt(a0, r * 0.75, this.hPos, 3); // barb in
    this.solid.visible = !dashed;
    this.dashed.visible = dashed;
    this.outer.visible = selected;
    this.head.visible = sign !== 0 && !dashed;
    for (const o of [this.solid, this.dashed, this.outer, this.head]) (o.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
  }
  hide(): void {
    this.group.visible = false;
  }
  dispose(): void {
    for (const o of [this.solid, this.dashed, this.outer, this.head]) o.geometry.dispose();
    this.mat.dispose();
    (this.outer.material as THREE.Material).dispose();
  }
}

export class SeedRings {
  readonly group = new THREE.Group();
  private readonly rings: SeedRing[] = [];
  private readonly c = new THREE.Vector3();
  private readonly e = new THREE.Vector3();
  private readonly n = new THREE.Vector3();
  private readonly u = new THREE.Vector3();
  constructor(max: number) {
    for (let i = 0; i < max; i++) {
      const r = new SeedRing();
      this.rings.push(r);
      this.group.add(r.group);
    }
  }
  /** `scale` is the disc scale on the screen (the sim is at unit scale), `r0` the seed's width. */
  update(seeds: readonly SimSeed[], surface: SimSurface, scale: number, r0: number, selectedId: number | null, senses: (s: SimSeed) => number, dashed: (s: SimSeed) => boolean, hex: number): void {
    for (let i = 0; i < this.rings.length; i++) {
      const s = seeds[i];
      const ring = this.rings[i]!;
      if (!s) { ring.hide(); continue; }
      ring.setColor(hex);
      if (surface === "globe") {
        this.c.set(s.c[0], s.c[1], s.c[2]);
        this.u.copy(this.c);
        this.e.set(this.c.z, 0, -this.c.x);
        if (this.e.lengthSq() < 1e-12) this.e.set(1, 0, 0);
        this.e.normalize();
        this.n.crossVectors(this.u, this.e); // up x east = north
        ring.place(this.c, this.e, this.n, this.u, r0, true, senses(s), dashed(s), s.id === selectedId);
      } else {
        this.c.set(s.c[0] * scale, 0, s.c[2] * scale);
        this.e.set(1, 0, 0);
        this.n.set(0, 0, -1);
        this.u.set(0, 1, 0);
        ring.place(this.c, this.e, this.n, this.u, r0 * scale, false, senses(s), dashed(s), s.id === selectedId);
      }
    }
  }
  /** The scene point to hang a label from, for seed index i (the ring's centre, lifted). */
  anchor(s: SimSeed, surface: SimSurface, scale: number, out: THREE.Vector3, r0 = 0.1): THREE.Vector3 {
    // just above the ring (north of it), so the label does not cover the swirl
    const d = r0 * 2.3;
    if (surface === "globe") {
      this.c.set(s.c[0], s.c[1], s.c[2]);
      this.e.set(this.c.z, 0, -this.c.x);
      if (this.e.lengthSq() < 1e-12) this.e.set(1, 0, 0);
      this.e.normalize();
      this.n.crossVectors(this.c, this.e);
      return out.copy(this.c).multiplyScalar(Math.cos(d)).addScaledVector(this.n, Math.sin(d)).multiplyScalar(1.02);
    }
    return out.set(s.c[0] * scale, 0.05, (s.c[2] + d) * scale);
  }
  dispose(): void {
    for (const r of this.rings) r.dispose();
  }
}

/**
 * The fixed stars (about 300 points, each at its inertial place) and the spin axis. Their group is turned by Q^-1 in the ground's frame (a body fixed in space, drawn where the ground sees it), so in
 * Earth the stars slide past and in Space they hold still (6.12.3). The module turns `group.quaternion` each frame.
 */
export class SpaceBackdrop {
  readonly group = new THREE.Group();
  readonly axis: THREE.Line;
  private readonly axisPos = new Float32Array(6);
  private readonly stars: THREE.Points;
  constructor(count = 300, radius = 45, seed = 12345) {
    let a = seed;
    const rnd = (): number => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
    const p = new Float32Array(3 * count);
    for (let i = 0; i < count; i++) {
      const z = 2 * rnd() - 1, t = 2 * Math.PI * rnd(), r = Math.sqrt(1 - z * z);
      p[3 * i] = radius * r * Math.cos(t); p[3 * i + 1] = radius * z; p[3 * i + 2] = radius * r * Math.sin(t);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xf6f1e6, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.6, depthWrite: false }));
    this.stars.frustumCulled = false;
    this.group.add(this.stars);
    const ag = new THREE.BufferGeometry();
    ag.setAttribute("position", new THREE.BufferAttribute(this.axisPos, 3));
    this.axis = new THREE.Line(ag, new THREE.LineBasicMaterial({ color: 0xf3eee2, transparent: true, opacity: 0.35, depthWrite: false }));
    this.axis.frustumCulled = false;
    this.axis.visible = false;
  }
  /** The spin axis in the ground's frame: a thin line through the centre along `dir` (unit), `len` either side; hidden when nothing turns. */
  setAxis(dir: THREE.Vector3 | null, len: number): void {
    this.axis.visible = dir !== null;
    if (!dir) return;
    this.axisPos[0] = -dir.x * len; this.axisPos[1] = -dir.y * len; this.axisPos[2] = -dir.z * len;
    this.axisPos[3] = dir.x * len; this.axisPos[4] = dir.y * len; this.axisPos[5] = dir.z * len;
    (this.axis.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
  }
  dispose(): void {
    this.stars.geometry.dispose();
    (this.stars.material as THREE.Material).dispose();
    this.axis.geometry.dispose();
    (this.axis.material as THREE.Material).dispose();
  }
}

/** The outward arrows of the spinning disc (D84): a few rings of short radial strokes that grow with the radius, as a drawing of the push the pressure field has to balance. */
export class OutwardArrows {
  readonly group = new THREE.Group();
  private readonly lines: THREE.LineSegments;
  constructor(radii = [0.4, 0.8, 1.2, 1.6, 2.0, 2.4], perRing = 12) {
    const pts: number[] = [];
    for (const r of radii) {
      const len = 0.08 + 0.12 * r; // grows with the radius; the last ring plus its arrow stays inside the rim (pi)
      for (let i = 0; i < perRing; i++) {
        const a = (i / perRing) * 2 * Math.PI + r;
        const ca = Math.cos(a), sa = Math.sin(a);
        const x0 = ca * r, z0 = sa * r, x1 = ca * (r + len), z1 = sa * (r + len);
        pts.push(x0, 0.03, z0, x1, 0.03, z1);
        // the head: two barbs
        const bx = 0.45 * len, bw = 0.35 * len;
        pts.push(x1, 0.03, z1, x1 - ca * bx - sa * bw, 0.03, z1 - sa * bx + ca * bw);
        pts.push(x1, 0.03, z1, x1 - ca * bx + sa * bw, 0.03, z1 - sa * bx - ca * bw);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xe39a68, transparent: true, opacity: 0.8, depthWrite: false }));
    this.lines.frustumCulled = false;
    this.group.add(this.lines);
    this.group.visible = false;
  }
  /** `scale` is the disc scale (the arrows are drawn in unit-scale coordinates times it). */
  update(visible: boolean, scale: number): void {
    this.group.visible = visible;
    this.group.scale.set(scale, 1, scale);
  }
  dispose(): void {
    this.lines.geometry.dispose();
    (this.lines.material as THREE.Material).dispose();
  }
}
