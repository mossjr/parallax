import * as THREE from "three";
import { morphFrame, type MorphFrame } from "./morph";

// The observer render path (ARCHITECTURE 5.6). Standing on the earth the eye is about 1e-7 scene units above the surface, which a single
// float32 camera cannot span. So the sky layers are moved into OBSERVER SPACE with a matrix built here in doubles, and drawn by a camera
// sitting at the origin. Observer space: +X east, +Y up, -Z north (so a camera looking down -Z faces north with east on its right).

const frame: MorphFrame = { position: { x: 0, y: 0, z: 0 }, east: { x: 0, y: 0, z: 0 }, north: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 0, z: 0 } };
const tmpR = new THREE.Matrix4();
const tmpT = new THREE.Matrix4();

/** Rotation part: world vectors to observer space for a given model (morph 0 = globe frame, 1 = disc frame). */
export function basisMatrix(lat: number, lon: number, model: 0 | 1, out: THREE.Matrix4): THREE.Matrix4 {
  const f = morphFrame(lat, lon, model, frame);
  return out.set(f.east.x, f.east.y, f.east.z, 0, f.up.x, f.up.y, f.up.z, 0, -f.north.x, -f.north.y, -f.north.z, 0, 0, 0, 0, 1);
}

/** The globe sky: a camera-centred skybox, so only rotation (and the layer's scale) matters. Turned by -GMST about +Y first. */
export function observerFromGlobeSky(lat: number, lon: number, gmstRad: number, scale: number, out: THREE.Matrix4): THREE.Matrix4 {
  basisMatrix(lat, lon, 0, out);
  tmpR.makeRotationY(-gmstRad);
  out.multiply(tmpR);
  return out.multiply(tmpT.makeScale(scale, scale, scale));
}

/** The flat sky: real positions, so the observer's own position is subtracted too. Turned by -GMST about the disc's axis first. */
export function observerFromFlatSky(lat: number, lon: number, gmstRad: number, out: THREE.Matrix4): THREE.Matrix4 {
  basisMatrix(lat, lon, 1, out);
  const p = frame.position; // set by basisMatrix for the disc frame
  out.multiply(tmpT.makeTranslation(-p.x, -p.y, -p.z));
  tmpR.makeRotationY(-gmstRad);
  return out.multiply(tmpR);
}

const GROUND_VERT = /* glsl */ `
  varying vec3 vP;
  void main() {
    vP = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Matte ground with a faint polar grid (azimuth lines every 10 degrees, N E S W a little stronger, rings that thin with distance).
// It is the same for both models on purpose: the demos are about the sky, and the ground does not claim a model.
const GROUND_FRAG = /* glsl */ `
  precision highp float;
  uniform float uFade;
  varying vec3 vP;
  void main() {
    float r = length(vP.xz);
    float az = atan(vP.x, -vP.z);                     // 0 at north (-Z), clockwise toward east (+X)
    float deg = degrees(az);
    float a10 = abs(fract(deg / 10.0 + 0.5) - 0.5) * 10.0;   // degrees from the nearest 10 degree line
    float a90 = abs(fract(deg / 90.0 + 0.5) - 0.5) * 90.0;
    float w = r * 0.0175;                             // arc width of one degree at this radius
    float lineA = 1.0 - smoothstep(0.0, max(w * 0.6, 0.0008), a10 * 0.0175 * r);
    float lineC = 1.0 - smoothstep(0.0, max(w * 0.9, 0.0008), a90 * 0.0175 * r);
    float ring = 0.0;
    float rs[5] = float[5](2.0, 5.0, 10.0, 20.0, 40.0);
    for (int i = 0; i < 5; i++) ring = max(ring, 1.0 - smoothstep(0.0, max(0.012 * r, 0.01), abs(r - rs[i])));
    float near = smoothstep(0.4, 3.0, r);
    float grid = (lineA * 0.05 + lineC * 0.12 + ring * 0.07) * near * (1.0 - smoothstep(30.0, 58.0, r));
    vec3 base = mix(vec3(0.075, 0.09, 0.12), vec3(0.04, 0.05, 0.07), smoothstep(0.0, 40.0, r));
    vec3 col = base + vec3(0.953, 0.933, 0.886) * grid;
    gl_FragColor = vec4(col, uFade);
    #include <colorspace_fragment>
  }
`;

const HAZE_FRAG = /* glsl */ `
  precision highp float;
  uniform float uFade;
  varying vec3 vP;
  void main() {
    float h = clamp(vP.y / 7.0, 0.0, 1.0);
    float a = pow(1.0 - h, 2.2) * 0.22 * uFade;
    gl_FragColor = vec4(vec3(0.42, 0.46, 0.55), a);
    #include <colorspace_fragment>
  }
`;

/** Local ground and horizon haze, drawn after the sky layers in observer view. */
export class ObserverGround {
  readonly group = new THREE.Group();
  private groundMat: THREE.ShaderMaterial;
  private hazeMat: THREE.ShaderMaterial;
  private geos: THREE.BufferGeometry[] = [];

  constructor() {
    const fade = { value: 0 };
    this.groundMat = new THREE.ShaderMaterial({ vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG, uniforms: { uFade: fade }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    const g = new THREE.CircleGeometry(60, 128);
    g.rotateX(-Math.PI / 2);
    this.geos.push(g);
    const ground = new THREE.Mesh(g, this.groundMat);
    ground.position.y = -0.00002; // the eye is at the origin; the ground is just under it
    ground.renderOrder = 100;
    ground.frustumCulled = false;

    this.hazeMat = new THREE.ShaderMaterial({ vertexShader: GROUND_VERT, fragmentShader: HAZE_FRAG, uniforms: { uFade: fade }, transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide });
    const h = new THREE.CylinderGeometry(59, 59, 7, 96, 1, true);
    h.translate(0, 3.5, 0);
    this.geos.push(h);
    const haze = new THREE.Mesh(h, this.hazeMat);
    haze.renderOrder = 101;
    haze.frustumCulled = false;
    this.group.add(ground, haze);
    this.group.visible = false;
  }

  setFade(f: number): void {
    (this.groundMat.uniforms.uFade as { value: number }).value = f;
    this.group.visible = f > 0.001;
  }

  dispose(): void {
    this.geos.forEach((g) => g.dispose());
    this.groundMat.dispose();
    this.hazeMat.dispose();
  }
}
