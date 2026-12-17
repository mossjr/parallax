// Stand-ins for the browser's audio, so the player and the music rules can be tested without sound: a context that records nothing but runs,
// and an <audio> element that plays instantly and lets a test end the track or move its clock.

export class FakeParam {
  value = 1;
  setTargetAtTime(): void {}
  setValueAtTime(): void {}
  exponentialRampToValueAtTime(): void {}
}
export class FakeNode {
  gain = new FakeParam();
  connect(n: unknown): unknown {
    return n;
  }
  disconnect(): void {}
}
const anything = (): unknown => new Proxy(function () {}, { get: (_t, k) => (k === "gain" || k === "frequency" || k === "Q" || k === "detune" ? new FakeParam() : anything()), set: () => true, apply: () => anything() });

export class FakeContext {
  currentTime = 1;
  sampleRate = 48000;
  state: "running" | "suspended" = "running";
  destination = new FakeNode();
  createGain(): FakeNode {
    return new FakeNode();
  }
  createOscillator = anything;
  createBiquadFilter = anything;
  createBufferSource = anything;
  createBuffer = anything;
  createMediaElementSource(): FakeNode {
    return new FakeNode();
  }
  resume(): Promise<void> {
    return Promise.resolve();
  }
}

export const elements: FakeAudio[] = [];

export class FakeAudio {
  src = "";
  loop = false;
  preload = "";
  paused = true;
  currentTime = 0;
  duration = 200;
  private ended = new Set<() => void>();
  constructor() {
    elements.push(this);
  }
  play(): Promise<void> {
    this.paused = false;
    return Promise.resolve();
  }
  pause(): void {
    this.paused = true;
  }
  load(): void {}
  removeAttribute(): void {}
  addEventListener(type: string, cb: () => void): void {
    if (type === "ended") this.ended.add(cb);
  }
  /** The track reaches its end. */
  finish(): void {
    for (const cb of this.ended) cb();
  }
  get file(): string {
    return this.src.replace(/^audio\//, "");
  }
}

/** The element of the track that is on the speaker now: the newest one that has not been taken off. */
export const live = (): FakeAudio | undefined => elements.filter((e) => e.src !== "").at(-1);

export const TRACKS = [
  { id: "main-title", title: "Main Title", artist: "Kyle Davis", licence: "CC BY 4.0", file: "main-title.mp3", scene: "title", loop: true, gainDb: -0.8, fadeMs: 1500 },
  { id: "alpha", title: "Alpha", artist: "Kyle Davis", licence: "CC BY 4.0", file: "alpha.mp3", scene: "demo", loop: false, gainDb: 0, fadeMs: 1500 },
  { id: "centari", title: "Centari", artist: "Kyle Davis", licence: "CC BY 4.0", file: "centari.mp3", scene: "demo", loop: false, gainDb: 0, fadeMs: 1500 },
  { id: "cosmic-hum", title: "Cosmic Hum", artist: "Kyle Davis", licence: "CC BY 4.0", file: "cosmic-hum.mp3", scene: "demo", loop: false, gainDb: 0, fadeMs: 1500 },
  { id: "desolation", title: "Desolation", artist: "Kyle Davis", licence: "CC BY 4.0", file: "desolation.mp3", scene: "demo", loop: false, gainDb: 0, fadeMs: 1500 },
];

/** Installs the fakes on `globalThis` and `window`. Call from beforeEach; undo with vi.unstubAllGlobals(). */
export function fakeBrowserAudio(vi: { stubGlobal(name: string, value: unknown): void }, win: Record<string, unknown>): void {
  elements.length = 0;
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("fetch", () => Promise.resolve({ ok: true, json: () => Promise.resolve({ version: 1, tracks: TRACKS }) }));
  win["AudioContext"] = FakeContext;
  vi.stubGlobal("window", win);
}
