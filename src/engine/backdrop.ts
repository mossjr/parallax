import * as THREE from "three";
import type { QualityTier } from "../contracts/app";
import { loadStars } from "../core";

// A still field of real stars behind the title, the menu and the outside views. Not a demo: it does not rotate with the time of day,
// so it never suggests either model. It is camera-centred and drawn first.

const VERT = /* glsl */ `
  attribute float aMag;
  attribute vec3 aCol;
  uniform float uPx;
  varying float vA;
  varying vec3 vC;
  void main() {
    float b = clamp(pow(10.0, -0.4 * (aMag - 1.0)), 0.04, 1.0);
    vA = 0.45 + 0.55 * sqrt(b);
    vC = aCol;
    gl_PointSize = (1.5 + 2.4 * sqrt(b)) * uPx;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const FRAG = /* glsl */ `
  precision mediump float;
  varying float vA;
  varying vec3 vC;
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float d = length(q) * 2.0;
    float a = (1.0 - smoothstep(0.1, 1.0, d)) * vA;
    gl_FragColor = vec4(vC * 0.95, a);
  }
`;

export class Backdrop {
  readonly group = new THREE.Group();
  ready = false;
  private points: THREE.Points | null = null;
  private mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uPx: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false });
  private disposed = false;

  constructor() {
    this.group.visible = false;
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const cat = await loadStars();
      if (this.disposed) return;
      const n = Math.min(cat.count, 5200);
      const pos = new Float32Array(n * 3);
      const mag = new Float32Array(n);
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const ra = (cat.ra[i]! * Math.PI) / 180;
        const dec = (cat.dec[i]! * Math.PI) / 180;
        pos[i * 3] = Math.cos(dec) * Math.sin(ra);
        pos[i * 3 + 1] = Math.sin(dec);
        pos[i * 3 + 2] = Math.cos(dec) * Math.cos(ra);
        mag[i] = cat.mag[i]!;
        const c = Number.isNaN(cat.bv[i]!) ? [1, 1, 1] : starTint(cat.bv[i]!);
        col.set(c, i * 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("aMag", new THREE.BufferAttribute(mag, 1));
      g.setAttribute("aCol", new THREE.BufferAttribute(col, 3));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
      this.points = new THREE.Points(g, this.mat);
      this.points.frustumCulled = false;
      this.points.renderOrder = -10;
      this.group.add(this.points);
      this.ready = true;
    } catch {
      /* no backdrop; the scene is still fine */
    }
  }

  /** Stay centred on the camera, large enough to read as infinitely far. */
  follow(cameraPosition: THREE.Vector3, radius: number): void {
    this.group.position.copy(cameraPosition);
    this.group.scale.setScalar(radius);
  }

  setQuality(tier: QualityTier): void {
    this.mat.uniforms.uPx!.value = tier === "high" ? 1.6 : 1.2;
  }

  dispose(): void {
    this.disposed = true;
    this.points?.geometry.dispose();
    this.mat.dispose();
  }
}

/** A restrained tint: most stars are close to white, the colour only hints at temperature. */
function starTint(bv: number): [number, number, number] {
  const t = Math.max(-0.3, Math.min(1.8, bv));
  const warm = Math.max(0, (t - 0.4) / 1.4);
  const cool = Math.max(0, (0.3 - t) / 0.6);
  return [1 - cool * 0.18 + warm * 0.02, 1 - warm * 0.1 - cool * 0.04, 1 - warm * 0.34 + cool * 0.1];
}
