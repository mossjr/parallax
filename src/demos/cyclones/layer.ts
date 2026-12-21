// Demo 8, "Spinning air": the drawing of the air (ARCHITECTURE 6.12.3 "Trails in both frames", 6.12.8 budget). Thousands of parcels, each a dot and a short trail.
//
// The trail of a parcel is its last K positions in the GROUND's frame. Each sample slot also remembers the ground's orientation Q at the time it was taken, so the same history can be shown in either
// reference: Earth draws the ground positions as they are; Space draws X = Q(now)^-1 Q_slot G, which the camera's own turn by Q(now)^-1 then puts at the inertial place Q_slot G, so a path
// that was straight in space is drawn straight. The sim never knows which is on.
//
// Layout: one vec4 per (slot, parcel), slot-major, oldest slot first: xyz the position in scene units and w the brightness at that time (speed and the parcel's life together). Committing a sample
// shifts the buffer by one slot (a memmove), so the segments are a fixed index buffer between slot s and s + 1 and no segment ever joins the newest to the oldest. Pure drawing: nothing here is data.
import * as THREE from "three";

/** The most slots a trail may have (the uniform array in the shader). The tiers use 16, 12 and 8 (6.12.8). */
export const MAX_SLOTS = 16;

export interface AirTier {
  parcels: number;
  slots: number;
}
export const AIR_TIERS: Readonly<Record<"high" | "balanced" | "low", AirTier>> = Object.freeze({
  high: { parcels: 12000, slots: 16 },
  balanced: { parcels: 6000, slots: 12 },
  low: { parcels: 3000, slots: 8 },
});

const TRAIL_VERT = /* glsl */ `
  uniform mat3 uR[${MAX_SLOTS}];
  uniform float uSpace;
  uniform float uSlots;
  attribute vec4 aP;
  attribute float aSlot;
  varying float vA;
  void main() {
    vec3 p = aP.xyz;
    if (uSpace > 0.5) p = uR[int(aSlot + 0.5)] * p;
    float age = aSlot / max(1.0, uSlots - 1.0);
    vA = aP.w * (0.12 + 0.88 * age * age);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;
const TRAIL_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  varying float vA;
  void main() {
    if (vA < 0.004) discard;
    gl_FragColor = vec4(uColor, clamp(vA, 0.0, 1.0) * uAlpha);
  }
`;
const DOT_VERT = /* glsl */ `
  attribute vec4 aP;
  uniform float uSize;
  varying float vA;
  void main() {
    vA = aP.w;
    gl_PointSize = uSize;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(aP.xyz, 1.0);
  }
`;
const DOT_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  varying float vA;
  void main() {
    if (vA < 0.004) discard;
    vec2 d = gl_PointCoord - 0.5;
    if (dot(d, d) > 0.25) discard;
    gl_FragColor = vec4(uColor, clamp(vA, 0.0, 1.0) * uAlpha);
  }
`;

export class AirLayer {
  readonly group = new THREE.Group();
  readonly n: number;
  readonly slots: number;
  private readonly trailPos: Float32Array;
  private readonly trailAttr: THREE.BufferAttribute;
  private readonly dotPos: Float32Array;
  private readonly dotAttr: THREE.BufferAttribute;
  private readonly trailMat: THREE.ShaderMaterial;
  private readonly dotMat: THREE.ShaderMaterial;
  private readonly trails: THREE.LineSegments;
  private readonly dots: THREE.Points;
  /** The ground's orientation when each slot was taken (slot s = oldest first), and now (the last). */
  private readonly slotQ: THREE.Quaternion[] = [];
  private readonly tmpQ = new THREE.Quaternion();
  private readonly tmpM4 = new THREE.Matrix4();

  constructor(tier: AirTier) {
    this.n = tier.parcels;
    this.slots = Math.min(MAX_SLOTS, tier.slots);
    const n = this.n, k = this.slots;
    for (let s = 0; s < k; s++) this.slotQ.push(new THREE.Quaternion());
    this.trailPos = new Float32Array(4 * n * k);
    const slotId = new Float32Array(n * k);
    for (let s = 0; s < k; s++) for (let i = 0; i < n; i++) slotId[s * n + i] = s;
    const index = new Uint32Array(2 * n * (k - 1));
    let c = 0;
    for (let s = 0; s < k - 1; s++) for (let i = 0; i < n; i++) { index[c++] = s * n + i; index[c++] = (s + 1) * n + i; }
    const g = new THREE.BufferGeometry();
    this.trailAttr = new THREE.BufferAttribute(this.trailPos, 4);
    this.trailAttr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("aP", this.trailAttr);
    g.setAttribute("aSlot", new THREE.BufferAttribute(slotId, 1));
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3 * n * k), 3)); // three wants one; the shader reads aP
    g.setIndex(new THREE.BufferAttribute(index, 1));
    this.trailMat = new THREE.ShaderMaterial({
      vertexShader: TRAIL_VERT,
      fragmentShader: TRAIL_FRAG,
      uniforms: {
        uR: { value: Array.from({ length: MAX_SLOTS }, () => new THREE.Matrix3()) },
        uSpace: { value: 0 },
        uSlots: { value: k },
        uColor: { value: new THREE.Color(0xd9e6f2) },
        uAlpha: { value: 0.9 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
    });
    this.trails = new THREE.LineSegments(g, this.trailMat);
    this.trails.frustumCulled = false;
    this.trails.renderOrder = 6;

    this.dotPos = new Float32Array(4 * n);
    const dg = new THREE.BufferGeometry();
    this.dotAttr = new THREE.BufferAttribute(this.dotPos, 4);
    this.dotAttr.setUsage(THREE.DynamicDrawUsage);
    dg.setAttribute("aP", this.dotAttr);
    dg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3 * n), 3));
    this.dotMat = new THREE.ShaderMaterial({
      vertexShader: DOT_VERT,
      fragmentShader: DOT_FRAG,
      uniforms: { uColor: { value: new THREE.Color(0xeaf2fb) }, uAlpha: { value: 0.85 }, uSize: { value: 2.2 } },
      transparent: true,
      depthWrite: false,
      depthTest: true,
    });
    this.dots = new THREE.Points(dg, this.dotMat);
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 7;
    this.group.add(this.trails, this.dots);
  }

  setPixelRatio(dpr: number): void {
    this.dotMat.uniforms["uSize"]!.value = 2.2 * Math.min(2, dpr);
  }

  /** Put the whole history of parcel i at one place with no brightness (a parcel that has just been reborn leaves no streak). */
  respawn(i: number, x: number, y: number, z: number): void {
    const n = this.n, k = this.slots, a = this.trailPos;
    for (let s = 0; s < k; s++) {
      const o = 4 * (s * n + i);
      a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = 0;
    }
    const d = 4 * i;
    this.dotPos[d] = x; this.dotPos[d + 1] = y; this.dotPos[d + 2] = z; this.dotPos[d + 3] = 0;
  }

  /** Write the live position of parcel i (the newest slot and the dot). `speed01` 0 to 1 is how fast it moves; `fade` 0 to 1 is its life's fade in and out. A parcel at rest is a dot with no trail. */
  live(i: number, x: number, y: number, z: number, speed01: number, fade: number): void {
    const o = 4 * ((this.slots - 1) * this.n + i);
    const a = this.trailPos;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = fade * speed01;
    const d = 4 * i;
    this.dotPos[d] = x; this.dotPos[d + 1] = y; this.dotPos[d + 2] = z; this.dotPos[d + 3] = fade * (0.3 + 0.7 * speed01);
  }

  /** Take a sample: the history shifts one slot toward the oldest and the newest is kept as the start of the next. `Q` is the ground's orientation now. */
  commit(Q: THREE.Quaternion): void {
    const n4 = 4 * this.n, a = this.trailPos;
    a.copyWithin(0, n4, a.length);
    for (let s = 0; s < this.slots - 1; s++) this.slotQ[s]!.copy(this.slotQ[s + 1]!);
    this.slotQ[this.slots - 1]!.copy(Q);
  }

  /** Fill every slot's orientation (a new sim, or a change of surface). */
  resetQ(Q: THREE.Quaternion): void {
    for (const q of this.slotQ) q.copy(Q);
  }

  /** Before drawing: upload, set the reference, and give the shader the turn of each slot relative to now (Space only). */
  prepare(Qnow: THREE.Quaternion, space: boolean): void {
    this.slotQ[this.slots - 1]!.copy(Qnow);
    this.trailAttr.needsUpdate = true;
    this.dotAttr.needsUpdate = true;
    this.trailMat.uniforms["uSpace"]!.value = space ? 1 : 0;
    if (!space) return;
    const R = this.trailMat.uniforms["uR"]!.value as THREE.Matrix3[];
    for (let s = 0; s < this.slots; s++) {
      // X = Q(now)^-1 Q_slot G
      this.tmpQ.copy(Qnow).invert().multiply(this.slotQ[s]!);
      this.tmpM4.makeRotationFromQuaternion(this.tmpQ);
      R[s]!.setFromMatrix4(this.tmpM4);
    }
  }

  setAlpha(a: number): void {
    this.trailMat.uniforms["uAlpha"]!.value = 0.9 * a;
    this.dotMat.uniforms["uAlpha"]!.value = 0.85 * a;
  }

  dispose(): void {
    this.trails.geometry.dispose();
    this.dots.geometry.dispose();
    this.trailMat.dispose();
    this.dotMat.dispose();
  }
}
