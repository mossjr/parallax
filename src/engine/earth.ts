import * as THREE from "three";
import type { QualityTier, SkyUniforms } from "../contracts/app";
import { DEFAULT_PALETTE, drawEarth, drawGraticule, loadLand, type EarthPalette } from "./earthTexture";
import type { MapStyle } from "../app/settings";

const VERT = /* glsl */ `
  attribute vec2 aCL;            // x: colatitude c (radians, 0 at the north pole), y: longitude (radians)
  uniform float uMorph;
  uniform float uDiscScale;      // Demo 4: the disc's scale k (1 = the usual true-distance disc); only x and z of the DISC change, never the globe
  varying vec2 vUv;
  varying vec3 vN;               // outward normal of the morphed surface
  varying vec3 vNV;              // the same normal in view space (the globe is lit relative to the camera)
  varying vec3 vNGlobe;          // sphere normal of this lat/lon (for the terminator)
  varying vec2 vDiscXZ;          // where this lat/lon sits on the flat disc (for the sunlit circle)
  varying vec3 vWorld;
  varying vec3 vView;
  const float PI = 3.141592653589793;
  void main() {
    float c = aCL.x;
    float lon = aCL.y;
    float a = (1.0 - uMorph) * c;
    float sa = sin(a), ca = cos(a);
    float sinc = abs(a) < 1e-4 ? 1.0 - a * a / 6.0 : sa / a;
    float omc = abs(a) < 1e-4 ? a * 0.5 : (1.0 - ca) / a;
    float rho = c * sinc;
    vec3 rh = vec3(sin(lon), 0.0, cos(lon));
    vec3 pos = vec3(rho * rh.x, (1.0 - uMorph) - c * omc, rho * rh.z);
    float ds = mix(1.0, uDiscScale, uMorph);
    pos.xz *= ds;
    vN = normalize(vec3(sa * rh.x / ds, ca, sa * rh.z / ds));
    vNV = normalize(normalMatrix * vN);
    vNGlobe = vec3(sin(c) * rh.x, cos(c), sin(c) * rh.z);
    vDiscXZ = c * rh.xz * ds;
    vUv = vec2(lon / (2.0 * PI) + 0.5, 1.0 - c / PI);
    vWorld = (modelMatrix * vec4(pos, 1.0)).xyz;
    vec4 mv = viewMatrix * vec4(vWorld, 1.0);
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform sampler2D uMap2;     // the satellite map, or the line map again until it has loaded
  uniform float uMorph;
  uniform float uDayNight;     // 0 off, 1 on (the sunrise demo turns it on)
  uniform float uNight;        // how dark the unlit side gets
  uniform vec3 uSunDir;        // globe: unit vector from the centre toward the sun
  uniform vec3 uSunPos;        // flat: sun position in scene units (its ground point is xz)
  uniform vec3 uMoonDir;       // Demo 6: unit vector toward the Moon (Earth-fixed)
  uniform float uMoonRegion;   // Demo 6: 1 = tint the part of the globe where the Moon is above the horizon; 0 (default) changes nothing
  uniform vec4 uFlat;          // x sun height, y lit-circle radius, z star apex, w dome
  uniform float uLimb;         // 1 = soft atmospheric limb on the globe (title and outside views)
  uniform float uSat;          // 1 = satellite map (real colours, so the lighting is gentler)
  uniform float uOpacity;      // 1 = opaque; the Moon demo ghosts the Earth when it would hide the Moon
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vNV;
  varying vec3 vNGlobe;
  varying vec2 vDiscXZ;
  varying vec3 vView;
  void main() {
    vec3 col = mix(texture2D(uMap, vUv).rgb, texture2D(uMap2, vUv).rgb, uSat);
    vec3 N = normalize(vN);
    vec3 V = normalize(vView);
    // Base light. The globe is lit from slightly above-left of the VIEWER, so whichever face you look at is lit the same way (a light fixed in
    // the world left one hemisphere dim and the other clipped). It stays between 0.86 and 1.0: no muddy side, no blown highlights. The disc
    // keeps its constant 0.925 (the old fixed light on an up-facing surface), and the two blend with the morph.
    vec3 NV = normalize(vNV);
    float litGlobe = mix(0.86, 1.0, smoothstep(0.0, 0.7, dot(NV, normalize(vec3(-0.35, 0.45, 0.82)))));
    float lit = mix(litGlobe, 0.925, uMorph);
    col *= mix(lit, 0.62 + 0.38 * lit, uSat);
    // The satellite globe reads a touch greyer than the disc (the photograph is hazier at oblique angles), so give it a small, even saturation lift.
    float satLift = 1.0 + 0.04 * uSat * (1.0 - uMorph);
    col = clamp(mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, satLift), 0.0, 1.0);

    // Day and night. Globe: the sign of dot(normal, sun direction) with a soft twilight band.
    // Flat: inside the lit circle of radius uFlat.y around the point under the sun, with a soft 2% edge.
    float dayGlobe = smoothstep(-0.07, 0.09, dot(normalize(vNGlobe), uSunDir));
    float d = distance(vDiscXZ, uSunPos.xz);
    float dayFlat = 1.0 - smoothstep(uFlat.y * 0.98, uFlat.y * 1.02, d);
    float day = mix(dayGlobe, dayFlat, uMorph);
    // Satellite: the night side is about 15% bright on the globe, and the unlit part of the disc about 22%.
    float night = mix(uNight, mix(0.85, 0.78, uMorph), uSat);
    col *= mix(1.0, mix(1.0 - night, 1.0, day), uDayNight);
    col += uDayNight * (1.0 - day) * vec3(0.010, 0.016, 0.034);

    // The limb: a thin atmosphere glow at the very edge, mixed toward a blue tint (adding grey haze washed out the oblique faces).
    float rim = pow(1.0 - max(dot(NV, normalize(V)), 0.0), 6.0) * (1.0 - uMorph) * uLimb;
    col = mix(col, vec3(0.42, 0.62, 0.95), clamp(rim * 0.30 * mix(0.55, 1.0, mix(dayGlobe, 1.0, 1.0 - uDayNight)), 0.0, 1.0));
    // Demo 6, "who can see it": a faint steel-blue lift where the Moon is above the horizon (kept small so the night-side map still reads) (dot of the surface normal with the Moon's direction above 0; parallax and refraction ignored).
    float moonUp = smoothstep(-0.02, 0.06, dot(normalize(vNGlobe), normalize(uMoonDir))) * (1.0 - uMorph) * uMoonRegion;
    col = mix(col, vec3(0.42, 0.58, 0.85), 0.16 * moonUp);
    gl_FragColor = vec4(col, uOpacity);
    #include <colorspace_fragment>
  }
`;

export const EARTH_MESH: Record<QualityTier, { lon: number; lat: number; tex: number }> = {
  high: { lon: 256, lat: 128, tex: 4096 },
  balanced: { lon: 192, lat: 96, tex: 4096 },
  low: { lon: 128, lat: 64, tex: 2048 },
};

function buildGeometry(sx: number, sy: number): THREE.BufferGeometry {
  const n = (sx + 1) * (sy + 1);
  const aCL = new Float32Array(n * 2);
  const pos = new Float32Array(n * 3); // unused by the shader; three needs a position attribute to draw
  let k = 0;
  for (let j = 0; j <= sy; j++) {
    for (let i = 0; i <= sx; i++) {
      aCL[k * 2] = (j / sy) * Math.PI;
      aCL[k * 2 + 1] = -Math.PI + (i / sx) * 2 * Math.PI;
      k++;
    }
  }
  const idx = new Uint32Array(sx * sy * 6);
  let q = 0;
  for (let j = 0; j < sy; j++) {
    for (let i = 0; i < sx; i++) {
      const a = j * (sx + 1) + i;
      const b = a + 1;
      const c = a + (sx + 1);
      const d = c + 1;
      idx[q++] = a;
      idx[q++] = c;
      idx[q++] = b;
      idx[q++] = b;
      idx[q++] = c;
      idx[q++] = d;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aCL", new THREE.BufferAttribute(aCL, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), Math.PI * 1.05); // vertices move in the shader, so default bounds would be wrong
  return g;
}

/** The earth: one mesh whose vertices unroll from sphere to disc in the vertex shader. Shares the stage's SkyUniforms by reference. */
export class EarthMesh {
  readonly group = new THREE.Group();
  readonly material: THREE.ShaderMaterial;
  private mesh: THREE.Mesh;
  private texture: THREE.CanvasTexture;
  private canvas: HTMLCanvasElement;
  private satTexture: THREE.CanvasTexture | null = null;
  private satLoading: Promise<boolean> | null = null;
  private style: MapStyle = "lines";
  private rim: THREE.LineLoop;
  private palette: EarthPalette;
  private tier: QualityTier;
  private disposed = false;

  constructor(uniforms: SkyUniforms, tier: QualityTier = "balanced", palette: EarthPalette = DEFAULT_PALETTE) {
    this.tier = tier;
    this.palette = palette;
    const q = EARTH_MESH[tier];
    this.canvas = document.createElement("canvas");
    this.canvas.width = q.tex;
    this.canvas.height = q.tex / 2;
    drawEarth(this.canvas, [], palette); // ocean and graticule at once; land follows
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
        uMap2: { value: this.texture },
        uMorph: uniforms.uMorph,
        uSunDir: uniforms.uSunDir,
        uSunPos: uniforms.uSunPos,
        uMoonDir: uniforms.uMoonDir,
        uMoonRegion: uniforms.uMoonRegion,
        uFlat: uniforms.uFlat,
        uDayNight: { value: 0 },
        uNight: { value: 0.82 },
        uLimb: { value: 1 },
        uSat: { value: 0 },
        uOpacity: { value: 1 },
        uDiscScale: { value: 1 },
      },
    });
    this.mesh = new THREE.Mesh(buildGeometry(q.lon, q.lat), this.material);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);

    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 256; i++) {
      const a = (i / 256) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.sin(a) * Math.PI, 0, Math.cos(a) * Math.PI));
    }
    this.rim = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xe8e0cc, transparent: true, opacity: 0 }));
    this.rim.frustumCulled = false;
    this.group.add(this.rim);
    void this.paintLand();
  }

  /** Coarse land first (small chunk), then the fine land. */
  private async paintLand(): Promise<void> {
    try {
      drawEarth(this.canvas, await loadLand(false), this.palette);
      this.texture.needsUpdate = true;
      const fine = await loadLand(true);
      if (this.disposed) return;
      drawEarth(this.canvas, fine, this.palette);
      this.texture.needsUpdate = true;
    } catch {
      /* the surface stays ocean and graticule; the app still works */
    }
  }

  setDayNight(on: boolean): void {
    this.material.uniforms.uDayNight!.value = on ? 1 : 0;
  }

  /** 1 = opaque. Below 1 the surface blends and stops writing depth, so what is behind it (the Moon, a sightline) shows through. */
  setOpacity(a: number): void {
    const o = Math.max(0, Math.min(1, a));
    this.material.uniforms.uOpacity!.value = o;
    const solid = o >= 0.999;
    if (this.material.transparent === solid) {
      this.material.transparent = !solid;
      this.material.depthWrite = solid;
      this.material.needsUpdate = true;
    }
    this.mesh.renderOrder = solid ? 0 : -5;
  }

  get mapStyle(): MapStyle {
    return this.style;
  }

  get satelliteReady(): boolean {
    return this.satTexture !== null;
  }

  /**
   * Line art (the default, drawn in the page) or Satellite (NASA Blue Marble, one file fetched the first time it is asked for).
   * Both are equirectangular, so the disc samples it exactly as the globe does. Resolves false if the image could not be loaded;
   * the map then stays as it was.
   */
  async setMapStyle(style: MapStyle, fadeMs = 400): Promise<boolean> {
    if (style === "lines") {
      this.style = "lines";
      this.fadeTo(0, fadeMs);
      return true;
    }
    this.satLoading ??= this.loadSatellite();
    const ok = await this.satLoading;
    if (!ok) this.satLoading = null; // allow another try
    if (!ok || this.disposed) return false;
    this.style = "satellite";
    this.material.uniforms.uMap2!.value = this.satTexture;
    this.fadeTo(1, fadeMs);
    return true;
  }

  private fadeRaf = 0;
  /** Cross-fade between the two maps (uSat 0 is line art, 1 is satellite). A zero duration jumps. */
  private fadeTo(target: number, ms: number): void {
    cancelAnimationFrame(this.fadeRaf);
    const u = this.material.uniforms.uSat!;
    const from = u.value as number;
    if (ms <= 0 || from === target) {
      u.value = target;
      return;
    }
    const t0 = performance.now();
    const step = (now: number): void => {
      const k = Math.min(1, (now - t0) / ms);
      u.value = from + (target - from) * k;
      if (k < 1 && !this.disposed) this.fadeRaf = requestAnimationFrame(step);
    };
    this.fadeRaf = requestAnimationFrame(step);
  }

  private loadSatellite(): Promise<boolean> {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        if (this.disposed) return resolve(false);
        const w = EARTH_MESH[this.tier].tex === 2048 ? 2048 : 4096;
        const c = document.createElement("canvas");
        c.width = w;
        c.height = w / 2;
        const ctx = c.getContext("2d");
        if (!ctx) return resolve(false);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        drawGraticule(ctx, c.width, c.height, "rgba(255,255,255,0.10)", "rgba(255,255,255,0.22)");
        this.satTexture = new THREE.CanvasTexture(c);
        this.satTexture.colorSpace = THREE.SRGBColorSpace;
        this.satTexture.anisotropy = 8;
        this.satTexture.wrapS = THREE.RepeatWrapping;
        resolve(true);
      };
      img.onerror = () => resolve(false);
      img.src = "/earth/blue-marble.jpg";
    });
  }

  /** The rim ring fades in as the disc flattens, so the edge reads as an edge. */
  /** Demo 4: scales the DISC (x and z by mix(1, k, morph)); the globe is untouched. 1 is the usual disc. Also scales the rim ring. */
  setDiscScale(k: number): void {
    this.material.uniforms.uDiscScale!.value = k;
    this.rim.scale.set(k, 1, k);
  }

  setMorph(t: number): void {
    const m = this.rim.material as THREE.LineBasicMaterial;
    m.opacity = Math.max(0, (t - 0.6) / 0.4) * 0.5;
    this.rim.visible = t > 0.6;
  }

  /** Rebuild the mesh at another quality tier. The texture is kept unless its size changes. */
  setQuality(tier: QualityTier): void {
    if (tier === this.tier) return;
    this.tier = tier;
    const q = EARTH_MESH[tier];
    this.mesh.geometry.dispose();
    this.mesh.geometry = buildGeometry(q.lon, q.lat);
  }

  dispose(): void {
    this.disposed = true;
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
    this.satTexture?.dispose();
    this.rim.geometry.dispose();
    (this.rim.material as THREE.Material).dispose();
  }
}
