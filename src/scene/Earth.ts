import * as THREE from "three";
import { discPoint, globePoint, discRadiusFor } from "../geo/projection";
import { drawEarth, type EarthPalette, DEFAULT_PALETTE } from "./earthTexture";

export const GLOBE_RADIUS = 1;
export const DISC_RADIUS = discRadiusFor(GLOBE_RADIUS);

const VERT = /* glsl */ `
  attribute vec3 aDisc;
  uniform float uMorph;
  varying vec2 vUv;
  varying vec3 vGlobeN;
  varying vec3 vWorld;
  varying vec3 vView;
  void main() {
    vUv = uv;
    vGlobeN = normalize(position);
    vec3 p = mix(position, aDisc, uMorph);
    vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
    vec4 mv = viewMatrix * vec4(vWorld, 1.0);
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform float uMorph;
  uniform float uSunOn;
  uniform vec3 uSunDir;          // globe: unit vector from the earth's centre toward the sun
  uniform vec2 uSunDiscXZ;       // flat: the point on the disc directly under the sun
  uniform float uSunDiscRadius;  // flat: radius of the lit circle (the "spotlight")
  uniform float uNight;          // how dark the unlit side gets (0..1)
  varying vec2 vUv;
  varying vec3 vGlobeN;
  varying vec3 vWorld;
  varying vec3 vView;
  void main() {
    vec3 col = texture2D(uMap, vUv).rgb;
    // simple soft light so the globe reads as round and the disc reads as flat
    vec3 Ng = normalize(vGlobeN);
    vec3 Nd = vec3(0.0, 1.0, 0.0);
    vec3 N = normalize(mix(Ng, Nd, uMorph));
    vec3 V = normalize(vView);
    float soft = 0.78 + 0.22 * dot(N, normalize(vec3(0.3, 0.8, 0.5)));
    col *= soft;

    // day / night: globe terminator from the sun direction, flat spotlight from the sun's ground point
    float dayGlobe = smoothstep(-0.06, 0.08, dot(Ng, uSunDir));
    float d = distance(vWorld.xz, uSunDiscXZ);
    float dayDisc = 1.0 - smoothstep(uSunDiscRadius * 0.96, uSunDiscRadius * 1.04, d);
    float day = mix(dayGlobe, dayDisc, uMorph);
    float lit = mix(1.0, mix(1.0 - uNight, 1.0, day), uSunOn);
    col *= lit;
    col += uSunOn * (1.0 - day) * vec3(0.012, 0.02, 0.04);

    // faint limb brightening on the globe only
    float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * (1.0 - uMorph);
    col += rim * vec3(0.10, 0.14, 0.2);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export interface EarthOptions {
  segmentsLon?: number;
  segmentsLat?: number;
  textureWidth?: number;
  palette?: EarthPalette;
}

/** The earth: one mesh whose vertices blend between the globe position and the flat-disc position of the same lat/lon. */
export class Earth {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  private texture: THREE.CanvasTexture;
  private canvas: HTMLCanvasElement;
  private rim: THREE.LineLoop;

  constructor(opts: EarthOptions = {}) {
    const sx = opts.segmentsLon ?? 240;
    const sy = opts.segmentsLat ?? 120;
    const geo = new THREE.BufferGeometry();
    const n = (sx + 1) * (sy + 1);
    const pos = new Float32Array(n * 3);
    const disc = new Float32Array(n * 3);
    const uv = new Float32Array(n * 2);
    let k = 0;
    for (let j = 0; j <= sy; j++) {
      const lat = 90 - (j / sy) * 180;
      for (let i = 0; i <= sx; i++) {
        const lon = -180 + (i / sx) * 360;
        const g = globePoint(lat, lon, GLOBE_RADIUS);
        const d = discPoint(lat, lon, GLOBE_RADIUS);
        pos.set([g.x, g.y, g.z], k * 3);
        disc.set([d.x, d.y, d.z], k * 3);
        uv.set([i / sx, 1 - j / sy], k * 2);
        k++;
      }
    }
    const idx: number[] = [];
    for (let j = 0; j < sy; j++) {
      for (let i = 0; i < sx; i++) {
        const a = j * (sx + 1) + i;
        const b = a + 1;
        const c = a + (sx + 1);
        const d = c + 1;
        // wound so the front face points outward on the globe and up on the disc
        idx.push(a, b, c, b, d, c);
      }
    }
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aDisc", new THREE.BufferAttribute(disc, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), DISC_RADIUS * 1.05); // vertices move, so the default bounds are wrong

    this.canvas = document.createElement("canvas");
    this.canvas.width = opts.textureWidth ?? 4096;
    this.canvas.height = this.canvas.width / 2;
    drawEarth(this.canvas, opts.palette ?? DEFAULT_PALETTE);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.texture.wrapS = THREE.RepeatWrapping;

    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: this.texture },
        uMorph: { value: 0 },
        uSunOn: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0, 0, 1) },
        uSunDiscXZ: { value: new THREE.Vector2(0, 0) },
        uSunDiscRadius: { value: DISC_RADIUS * 0.5 },
        uNight: { value: 0.82 },
      },
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);

    // A thin ring on the disc's outer edge, visible only as the model flattens, so the rim reads as an edge.
    const ringPts: THREE.Vector3[] = [];
    for (let i = 0; i < 256; i++) {
      const a = (i / 256) * Math.PI * 2;
      ringPts.push(new THREE.Vector3(Math.sin(a) * DISC_RADIUS, 0, Math.cos(a) * DISC_RADIUS));
    }
    this.rim = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ringPts), new THREE.LineBasicMaterial({ color: 0xe8e0cc, transparent: true, opacity: 0 }));
    this.group.add(this.rim);
    this.setMorph(0);
  }

  /** 0 = globe, 1 = flat disc. */
  get morph(): number {
    return this.material.uniforms.uMorph!.value as number;
  }
  setMorph(t: number): void {
    this.material.uniforms.uMorph!.value = t;
    (this.rim.material as THREE.LineBasicMaterial).opacity = Math.max(0, (t - 0.6) / 0.4) * 0.5;
    this.rim.visible = t > 0.6;
  }

  /** World position of a lat/lon at the current morph, plus the local "up" there (sphere normal blending to +Y). */
  place(latDeg: number, lonDeg: number, out: { position: THREE.Vector3; up: THREE.Vector3 }): void {
    const t = this.morph;
    const g = globePoint(latDeg, lonDeg, GLOBE_RADIUS);
    const d = discPoint(latDeg, lonDeg, GLOBE_RADIUS);
    out.position.set(g.x + (d.x - g.x) * t, g.y + (d.y - g.y) * t, g.z + (d.z - g.z) * t);
    out.up.set(g.x / GLOBE_RADIUS, g.y / GLOBE_RADIUS, g.z / GLOBE_RADIUS).lerp(new THREE.Vector3(0, 1, 0), t).normalize();
  }

  /** Globe sun: unit vector toward the sun, in world space. Flat sun: the ground point and the lit-circle radius. */
  setSun(on: boolean, globeDir?: THREE.Vector3, discXZ?: THREE.Vector2, discRadius?: number): void {
    const u = this.material.uniforms;
    u.uSunOn!.value = on ? 1 : 0;
    if (globeDir) (u.uSunDir!.value as THREE.Vector3).copy(globeDir).normalize();
    if (discXZ) (u.uSunDiscXZ!.value as THREE.Vector2).copy(discXZ);
    if (discRadius !== undefined) u.uSunDiscRadius!.value = discRadius;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
    this.rim.geometry.dispose();
    (this.rim.material as THREE.Material).dispose();
  }
}
