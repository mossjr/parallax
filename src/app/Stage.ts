import * as THREE from "three";

export type Quality = "low" | "balanced" | "high";

/** Pixel-ratio caps and the texture size each quality level uses. The loop never runs while the tab is hidden. */
export const QUALITY: Record<Quality, { maxPixelRatio: number; antialias: boolean }> = {
  low: { maxPixelRatio: 1, antialias: false },
  balanced: { maxPixelRatio: 1.5, antialias: true },
  high: { maxPixelRatio: 2, antialias: true },
};

export type FrameFn = (dt: number, now: number) => void;

/** Renderer, scene, resize, and one animation loop that other parts hook into. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private frames = new Set<FrameFn>();
  private camera: THREE.PerspectiveCamera | null = null;
  private last = 0;
  private running = false;
  private quality: Quality;
  /** Smoothed frame time in ms, for the quality guard and the dev readout. */
  frameMs = 16.7;
  onResize: ((w: number, h: number) => void) | null = null;

  constructor(readonly canvas: HTMLCanvasElement, quality: Quality = "balanced") {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: QUALITY[quality].antialias, powerPreference: "high-performance" });
    this.renderer.setClearColor(0x07090d); // --ink-950
    this.applySize();
    addEventListener("resize", () => this.applySize());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") this.last = performance.now();
    });
  }

  setQuality(q: Quality): void {
    this.quality = q;
    this.applySize();
  }

  setCamera(c: THREE.PerspectiveCamera): void {
    this.camera = c;
    this.applySize();
  }

  private applySize(): void {
    const w = Math.max(1, innerWidth);
    const h = Math.max(1, innerHeight);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, QUALITY[this.quality].maxPixelRatio));
    this.renderer.setSize(w, h, false);
    if (this.camera) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    this.onResize?.(w, h);
  }

  add(fn: FrameFn): () => void {
    this.frames.add(fn);
    return () => this.frames.delete(fn);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.renderer.setAnimationLoop((now) => {
      if (document.visibilityState !== "visible") return;
      const dt = Math.min(0.1, (now - this.last) / 1000); // a long pause must not make the camera jump
      this.last = now;
      this.frameMs += (dt * 1000 - this.frameMs) * 0.05;
      this.frames.forEach((f) => f(dt, now));
      if (this.camera) this.renderer.render(this.scene, this.camera);
    });
  }

  stop(): void {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }
}
