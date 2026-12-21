import * as THREE from "three";
import type { SkyUniforms } from "../contracts/app";
import type { StarCatalogue } from "../contracts/core";
import { starColorFromBV } from "../core";

// One star catalogue drawn four ways: heads and trails, for the globe model and for the flat model. All four share the same GPU buffers,
// so the star-complexity slider is just a draw count (the catalogue is sorted brightest first). The trails are built in the vertex shader:
// a star's trail is the same star seen at earlier moments, which in both models is a rotation about the vertical axis by the angle the
// sky has turned since. Nothing is simulated per star on the CPU.
//
//   globe: the star sits on a unit sphere at its (precessed) direction and turns about the polar axis.
//   flat:  the star sits on the dome above the disc at distance (90 - dec) from the centre and turns about the centre.
// The layer these objects live in carries the extra rotation by -GMST, so the shaders only add the trail's own past angle.

export const TRAIL_SEGMENTS = 56;
/** The coarse trail uses every 4th vertex pair: 56 / 4 = 14 segments. */
const COARSE_STEP = 4;

const COMMON = /* glsl */ `
  const float PI = 3.141592653589793;
  attribute vec3 aDir;
  attribute float aMag;
  attribute vec3 aCol;
  uniform mat3 uPrecess;
  uniform vec4 uFlat;       // x sun height, y light radius, z star apex, w dome (1) or plane (0)
  uniform float uDiscK;     // the disc scale k: the dome stands over a disc of radius k * PI (the rectangle's width scale)
  uniform float uMapKind;   // 0 a disc about one centre, 1 two discs, 2 the periodic rectangle (ARCHITECTURE 6.11.9)
  uniform float uGm;        // GMST, radians: the maps with no one centre turn the stars here, not by turning the layer
  uniform vec2 uWrapObs;    // the rectangle from the ground: x = the observer's map x, y = 1 when to draw at the nearest east-west copy
  uniform float uPx;
  uniform float uDim;       // 0 = full sky, 1 = stars washed out (daylight)
  uniform float uAlpha;
  uniform float uBoost;
  varying float vA;
  varying vec3 vC;
  vec3 rotY(vec3 v, float th) { float c = cos(th), s = sin(th); return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z); }
  float bright() { return clamp(pow(10.0, -0.4 * (aMag - 1.0)), 0.05, 1.0); }
  float domeH(float rho) { return uFlat.w > 0.5 ? uFlat.z * sqrt(max(0.0, 1.0 - pow(rho / PI, 2.0))) : uFlat.z; }
  float wrapPi(float a) { return a - 2.0 * PI * floor((a + PI) / (2.0 * PI)); }
  vec3 starAt(float age) {
    vec3 d = normalize(uPrecess * aDir);
    #ifdef FLAT
      float rho = acos(clamp(d.y, -1.0, 1.0));
      float lon = atan(d.x, d.z);
      if (uMapKind < 0.5) {
        // the monopole and the plane: one centre; the layer carries the turn by -GMST
        d = vec3(uDiscK * rho * sin(lon), domeH(rho), uDiscK * rho * cos(lon));
        return rotY(d, age);
      }
      float l = lon - uGm + age;                     // the star's hour-angle longitude, RA - GMST, at this moment of the exposure
      if (uMapKind < 1.5) {
        // bi-polar: each hemisphere's stars turn about that hemisphere's own centre (the north centre at x = -k PI / 2, the south at +k PI / 2); the dome's shape is the monopole's, per centre
        float rh = uDiscK * PI * 0.5;
        if (d.y >= 0.0) return vec3(-rh + uDiscK * rho * sin(l), domeH(rho), uDiscK * rho * cos(l));
        float rs = PI - rho;
        return vec3(rh - uDiscK * rs * sin(l), domeH(rs), uDiscK * rs * cos(l));
      }
      // the rectangle: no centre, the stars drift west along their parallels under a flat ceiling at the apex height
      float x = uDiscK * wrapPi(l);
      if (uWrapObs.y > 0.5) x -= 2.0 * PI * uDiscK * floor((x - uWrapObs.x + PI * uDiscK) / (2.0 * PI * uDiscK));
      return vec3(x, uFlat.z, rho - PI * 0.5);
    #endif
    return rotY(d, age);
  }
`;

const HEAD_VERT = /* glsl */ `
  ${COMMON}
  void main() {
    float b = bright();
    vC = aCol;
    vA = (0.35 + 0.65 * b) * uAlpha * (1.0 - uDim) * uBoost;
    gl_PointSize = (1.7 + 3.4 * sqrt(b)) * uPx;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(starAt(0.0), 1.0);
  }
`;
const HEAD_FRAG = /* glsl */ `
  precision mediump float;
  varying float vA;
  varying vec3 vC;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = (1.0 - smoothstep(0.05, 1.0, d)) * vA;
    gl_FragColor = vec4(vC, a);
  }
`;

const TRAIL_VERT = /* glsl */ `
  ${COMMON}
  attribute vec2 aSK;       // x: side (-1 or 1), y: position along the trail, 0 at the star's present place and 1 at its oldest
  uniform float uTrail;     // total angle the sky has turned over the exposure, radians
  uniform vec2 uRes;        // drawing buffer size in pixels
  uniform float uSegStep;   // 1 normally; 4 on the coarse index (the fisheye path draws the trails 4 times coarser, see setTrailDetail)
  void main() {
    float b = bright();
    float j = aSK.y;
    float dj = uSegStep / ${TRAIL_SEGMENTS}.0;
    float j1 = j + dj <= 1.0 + 1e-5 ? j + dj : j - dj;
    float sgn = j + dj <= 1.0 + 1e-5 ? 1.0 : -1.0;
    vec3 q0 = starAt(j * uTrail);
    vec3 q1 = starAt(j1 * uTrail);
    vec4 c0 = projectionMatrix * modelViewMatrix * vec4(q0, 1.0);
    vec4 c1 = projectionMatrix * modelViewMatrix * vec4(q1, 1.0);
    vC = aCol;
    float fade = pow(1.0 - j, 1.3);
    vA = (0.22 + 0.78 * b) * fade * uAlpha * (1.0 - uDim) * uBoost;
    #ifdef FLAT
    // on the rectangle a trail that runs off one side comes in on the other: the two pieces are drawn, never the line across the map
    if (uMapKind > 1.5 && abs(q0.x - q1.x) > PI * uDiscK) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    #endif
    if (uTrail <= 0.0 || c0.w < 0.02 || c1.w < 0.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec2 n0 = c0.xy / c0.w, n1 = c1.xy / c1.w;
    vec2 d = (n1 - n0) * uRes * sgn;
    float L = length(d);
    d = L > 1e-4 ? d / L : vec2(1.0, 0.0);
    vec2 side = vec2(-d.y, d.x) * aSK.x;
    float w = (0.9 + 1.7 * sqrt(b)) * uPx;
    gl_Position = c0;
    gl_Position.xy += side * (w / uRes) * c0.w;
  }
`;
const TRAIL_FRAG = /* glsl */ `
  precision mediump float;
  varying float vA;
  varying vec3 vC;
  void main() { gl_FragColor = vec4(vC, vA); }
`;

export interface StarSkyOptions {
  /** Draw order. The globe variants draw before the earth; the flat variants after it (they are real objects in the scene). */
  maxStars?: number;
}

export class StarSky {
  readonly globeHeads: THREE.Points;
  readonly flatHeads: THREE.Points;
  readonly globeTrails: THREE.Mesh;
  readonly flatTrails: THREE.Mesh;
  readonly all: THREE.Object3D[];
  readonly count: number;
  private pointGeo: THREE.BufferGeometry;
  private trailGeo: THREE.InstancedBufferGeometry;
  private shared = {
    uPrecess: { value: new THREE.Matrix3() },
    uTrail: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uSegStep: { value: 1 },
    uPx: { value: 1 },
    uDim: { value: 0 },
    uBoost: { value: 1 },
  };
  private mats: THREE.ShaderMaterial[] = [];
  private drawn = 0;
  private fineIndex!: THREE.BufferAttribute;
  private coarseIndex!: THREE.BufferAttribute;
  private coarse = false;

  constructor(cat: StarCatalogue, u: SkyUniforms, maxStars = 5200) {
    const n = Math.min(cat.count, maxStars);
    this.count = n;
    const dir = new Float32Array(n * 3);
    const mag = new Float32Array(n);
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const ra = (cat.ra[i]! * Math.PI) / 180;
      const dec = (cat.dec[i]! * Math.PI) / 180;
      dir[i * 3] = Math.cos(dec) * Math.sin(ra);
      dir[i * 3 + 1] = Math.sin(dec);
      dir[i * 3 + 2] = Math.cos(dec) * Math.cos(ra);
      mag[i] = cat.mag[i]!;
      const c = starColorFromBV(cat.bv[i]!);
      // keep the colour a hint, not a rainbow: pull 55% of the way to white
      col[i * 3] = 0.55 + 0.45 * c[0];
      col[i * 3 + 1] = 0.55 + 0.45 * c[1];
      col[i * 3 + 2] = 0.55 + 0.45 * c[2];
    }
    const dirA = new THREE.BufferAttribute(dir, 3);
    const magA = new THREE.BufferAttribute(mag, 1);
    const colA = new THREE.BufferAttribute(col, 3);

    this.pointGeo = new THREE.BufferGeometry();
    this.pointGeo.setAttribute("position", dirA);
    this.pointGeo.setAttribute("aDir", dirA);
    this.pointGeo.setAttribute("aMag", magA);
    this.pointGeo.setAttribute("aCol", colA);
    this.pointGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);

    const S = TRAIL_SEGMENTS;
    const sk = new Float32Array((S + 1) * 2 * 2);
    for (let j = 0; j <= S; j++) {
      sk.set([-1, j / S, 1, j / S], j * 4);
    }
    const idx: number[] = [];
    for (let j = 0; j < S; j++) {
      const a = j * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.trailGeo = new THREE.InstancedBufferGeometry();
    this.trailGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array((S + 1) * 2 * 3), 3));
    this.trailGeo.setAttribute("aSK", new THREE.BufferAttribute(sk, 2));
    this.trailGeo.setIndex(idx);
    this.fineIndex = this.trailGeo.getIndex()!;
    // the same ribbon at a quarter of the segments: every 4th pair of vertices (14 segments instead of 56)
    const STEP = COARSE_STEP;
    const coarse: number[] = [];
    for (let j = 0; j + STEP <= S; j += STEP) {
      const a = j * 2;
      const c = (j + STEP) * 2;
      coarse.push(a, a + 1, c, a + 1, c + 1, c);
    }
    this.coarseIndex = new THREE.BufferAttribute(new Uint16Array(coarse), 1);
    this.trailGeo.setAttribute("aDir", new THREE.InstancedBufferAttribute(dir, 3));
    this.trailGeo.setAttribute("aMag", new THREE.InstancedBufferAttribute(mag, 1));
    this.trailGeo.setAttribute("aCol", new THREE.InstancedBufferAttribute(col, 3));
    this.trailGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);
    this.trailGeo.instanceCount = 0;

    const make = (vs: string, fs: string, flat: boolean, alpha: THREE.IUniform<number>): THREE.ShaderMaterial => {
      const m = new THREE.ShaderMaterial({
        vertexShader: vs,
        fragmentShader: fs,
        defines: flat ? { FLAT: "" } : {},
        uniforms: { ...this.shared, uFlat: u.uFlat, uDiscK: u.uDiscK, uMapKind: u.uMapKind, uGm: u.uGmst, uWrapObs: u.uWrapObs, uAlpha: alpha },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: true, // the globe sky sits far out around the camera: the earth, drawn first, hides the stars behind it
        side: THREE.DoubleSide, // the strip's winding depends on which way the trail runs on screen
      });
      this.mats.push(m);
      return m;
    };
    this.globeHeads = new THREE.Points(this.pointGeo, make(HEAD_VERT, HEAD_FRAG, false, u.uAlphaGlobe));
    this.flatHeads = new THREE.Points(this.pointGeo, make(HEAD_VERT, HEAD_FRAG, true, u.uAlphaFlat));
    this.globeTrails = new THREE.Mesh(this.trailGeo, make(TRAIL_VERT, TRAIL_FRAG, false, u.uAlphaGlobe));
    this.flatTrails = new THREE.Mesh(this.trailGeo, make(TRAIL_VERT, TRAIL_FRAG, true, u.uAlphaFlat));
    this.all = [this.globeHeads, this.flatHeads, this.globeTrails, this.flatTrails];
    for (const o of this.all) o.frustumCulled = false;
    this.globeHeads.renderOrder = -5;
    this.globeTrails.renderOrder = -6;
    this.flatHeads.renderOrder = 5;
    this.flatTrails.renderOrder = 4;
    const sync = (renderer: THREE.WebGLRenderer): void => {
      const rt = renderer.getRenderTarget();
      if (rt) {
        // a cube face of the fisheye path: its own size, and no device pixel ratio
        this.shared.uRes.value.set(rt.width, rt.height);
        this.shared.uPx.value = 1;
      } else {
        renderer.getDrawingBufferSize(this.shared.uRes.value);
        this.shared.uPx.value = renderer.getPixelRatio();
      }
    };
    for (const o of this.all) o.onBeforeRender = sync;
    this.setCount(n);
  }

  /** How many of the brightest stars are drawn. */
  setCount(n: number): void {
    this.drawn = Math.max(0, Math.min(this.count, Math.round(n)));
    this.pointGeo.setDrawRange(0, this.drawn);
    this.trailGeo.instanceCount = this.drawn;
  }
  get drawnCount(): number {
    return this.drawn;
  }

  /**
   * Coarse trails: a quarter of the segments (14 instead of 56). The fisheye path draws the scene once per cube face, up to five times a
   * frame, and full-detail trails would be several million triangles (ARCHITECTURE 5.9), so it asks for this while it is on.
   */
  setTrailDetail(coarse: boolean): void {
    if (coarse === this.coarse) return;
    this.coarse = coarse;
    this.trailGeo.setIndex(coarse ? this.coarseIndex : this.fineIndex);
    this.shared.uSegStep.value = coarse ? COARSE_STEP : 1;
  }
  get trailTriangles(): number {
    return (this.trailGeo.getIndex()!.count / 3) * this.drawn;
  }

  /** Radians the sky has turned during the exposure. 0 shows heads only. */
  setTrailAngle(rad: number): void {
    this.shared.uTrail.value = Math.max(0, rad);
    const on = rad > 1e-5;
    this.globeTrails.visible = on;
    this.flatTrails.visible = on;
  }

  /** Row-major 3x3 from core.precessionMatrix. */
  setPrecession(m: readonly number[]): void {
    this.shared.uPrecess.value.set(m[0]!, m[1]!, m[2]!, m[3]!, m[4]!, m[5]!, m[6]!, m[7]!, m[8]!);
  }

  setDim(x: number): void {
    this.shared.uDim.value = Math.max(0, Math.min(1, x));
  }
  setBoost(x: number): void {
    this.shared.uBoost.value = x;
  }

  dispose(): void {
    this.pointGeo.dispose();
    this.trailGeo.dispose();
    for (const m of this.mats) m.dispose();
  }
}
