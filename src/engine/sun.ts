import * as THREE from "three";

// The sun as a sprite: a hard disc of the right angular size with a soft amber glow around it. Size is worked out in the shader from
// the camera's own projection, so the disc has the true angular diameter whatever the field of view or window size. Two modes:
//   far  (globe model):  the sun is effectively at infinity, so it has a fixed angular diameter (uAng, radians).
//   near (flat model):   the sun is a real sphere of diameter uPhys (scene units) at a real distance, so it shrinks and grows as it moves.

const VERT = /* glsl */ `
  uniform float uAng;
  uniform float uPhys;
  uniform float uHeight;
  uniform float uMinPx;
  uniform float uMag;
  varying float vFrac;
  varying float vPx;
  const float GLOW = 7.0;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float dist = length(mv.xyz);
    float ang = (uPhys > 0.0 ? uPhys / max(dist, 1e-5) : uAng) * uMag;
    float px = ang * projectionMatrix[1][1] * uHeight * 0.5;
    float disc = max(px, uMinPx);
    vPx = px;
    vFrac = 1.0 / GLOW;
    gl_PointSize = min(disc * GLOW, 480.0);
  }
`;
const FRAG = /* glsl */ `
  precision mediump float;
  uniform float uAlpha;
  uniform vec3 uColor;
  varying float vFrac;
  varying float vPx;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float core = 1.0 - smoothstep(vFrac * 0.92, vFrac * 1.04, r);
    float glow = exp(-pow(r / (vFrac * 2.6), 1.4)) * 0.55;
    float halo = exp(-r * 3.2) * 0.22;
    vec3 col = mix(uColor, vec3(1.0, 0.97, 0.90), core) * (core + glow + halo);
    float a = clamp(core + glow + halo, 0.0, 1.0) * uAlpha;
    gl_FragColor = vec4(col, a);
  }
`;

export class SunSprite {
  readonly object: THREE.Points;
  private mat: THREE.ShaderMaterial;
  private geo = new THREE.BufferGeometry();

  /** @param alpha shared opacity uniform (the stage's cross-fade for this model) */
  constructor(mode: "far" | "near", alpha: THREE.IUniform<number>, depthTest: boolean) {
    this.geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3), 3));
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uAng: { value: (0.533 * Math.PI) / 180 },
        uPhys: { value: 0 },
        uHeight: { value: 720 },
        uMinPx: { value: mode === "far" ? 5 : 5 },
        uMag: { value: 1 },
        uAlpha: alpha,
        uColor: { value: new THREE.Color(0xf2c56e) },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest,
    });
    this.object = new THREE.Points(this.geo, this.mat);
    this.object.frustumCulled = false;
    this.object.renderOrder = mode === "far" ? -4 : 6;
    this.object.onBeforeRender = (r) => {
      // drawing into a cube face (fisheye path): the face's own height, not the canvas's
      const rt = r.getRenderTarget();
      this.mat.uniforms.uHeight!.value = rt ? rt.height : r.getDrawingBufferSize(tmp).y;
    };
  }

  /** Flat model: physical diameter in scene units. */
  setPhysicalDiameter(d: number): void {
    this.mat.uniforms.uPhys!.value = d;
  }
  setAngularDiameterRad(a: number): void {
    this.mat.uniforms.uAng!.value = a;
  }
  /** A different tint for the same disc and glow (the Moon is pale, not amber). */
  setColor(hex: number): void {
    (this.mat.uniforms.uColor!.value as THREE.Color).set(hex);
  }
  setMinPx(px: number): void {
    this.mat.uniforms.uMinPx!.value = px;
  }
  /** Draws the sun this many times larger (the viewer's own choice; 1 is the true size). */
  setMagnify(n: number): void {
    this.mat.uniforms.uMag!.value = n;
  }
  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}

const tmp = new THREE.Vector2();
