import type { AudioApi, AudioBus, SfxName, SoundtrackManifest, SoundtrackTrack } from "../contracts/app";

const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/** A validated copy of the manifest, or an empty one. Anything malformed is dropped, never thrown. */
export function parseManifest(json: unknown): SoundtrackManifest {
  const empty: SoundtrackManifest = { version: 1, tracks: [] };
  if (typeof json !== "object" || json === null) return empty;
  const t = (json as { tracks?: unknown }).tracks;
  if (!Array.isArray(t)) return empty;
  const tracks: SoundtrackTrack[] = [];
  for (const x of t) {
    if (typeof x !== "object" || x === null) continue;
    const r = x as Record<string, unknown>;
    const file = r["file"];
    // files must be plain names under /audio/, never a path or URL
    if (typeof r["id"] !== "string" || typeof file !== "string" || !/^[\w.-]+$/.test(file) || file.includes("..")) continue;
    if (typeof r["licence"] !== "string" || !r["licence"]) continue; // the contract requires a licence on every track
    const scene = r["scene"] === "title" || r["scene"] === "demo" ? r["scene"] : "any";
    tracks.push({
      id: r["id"],
      title: typeof r["title"] === "string" ? r["title"] : r["id"],
      artist: typeof r["artist"] === "string" ? r["artist"] : "",
      licence: r["licence"],
      file,
      scene,
      loop: r["loop"] !== false,
      gainDb: typeof r["gainDb"] === "number" && Number.isFinite(r["gainDb"]) ? Math.max(-24, Math.min(12, r["gainDb"])) : 0,
      fadeMs: typeof r["fadeMs"] === "number" && Number.isFinite(r["fadeMs"]) ? Math.max(0, Math.min(10000, r["fadeMs"])) : 1500,
    });
  }
  return { version: 1, tracks };
}

/** Time constant of the mute fade: 3 x 0.05 s, so the level is within 5% of its target after about 150 ms. */
const MUTE_TAU = 0.05;
/** A track the listener picks (list, next, previous) fades in over this, quicker than the demo-to-demo hand-over. */
const PICK_FADE_MS = 700;
/** Previous restarts the track instead of going back when it has played longer than this many seconds. */
const RESTART_AFTER_S = 3;

/** What is on the speaker: the stop handle, and for a file track the element, so the player can show progress and seek. */
interface Handle {
  stop(fadeMs: number): void;
  el?: HTMLAudioElement;
  track?: SoundtrackTrack;
  pause?(): void;
  resume?(): void;
}

/**
 * Audio: two buses (music, sfx), a procedural ambience that plays whenever no soundtrack file is available, and short synthesised UI sounds.
 * Nothing starts before unlock(), which the first click on the title screen (or the bead) calls.
 *
 * The music rules (the mini player is a view of these, see src/ui/player.ts):
 *  - Shuffle ON (the default): the title loops "Main Title"; the demos shuffle the other tracks, hand over with a cross-fade, and never repeat a track until all have played.
 *  - Choosing a track (list, or Next/Previous on the title) turns shuffle OFF: that track plays on, then the rest in list order, whatever the screen. Shuffle ON again goes back to the screen's rules.
 *  - Pause is not mute: a paused player stays paused across screens and resumes where it was. Mute is the master gain only.
 *  - Nothing ever starts by itself: the first sound needs a press on the bead, the player, M, or (for a visitor who left sound on) the first click.
 */
export class AudioManager implements AudioApi {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private vol: Record<AudioBus, number> = { music: 0.5, sfx: 0.6 };
  private manifest: SoundtrackManifest = { version: 1, tracks: [] };
  private manifestLoaded: Promise<void> | null = null;
  private scene: "title" | "demo" | null = null;
  private current: Handle | null = null;
  private lastHover = 0;
  private playing: SoundtrackTrack | null = null;
  private listeners = new Set<(t: SoundtrackTrack | null) => void>();
  private queue: string[] = [];
  private lastDemoId = "";
  private muted = false;
  private muteListeners = new Set<(m: boolean) => void>();
  private shuffleOn = true;
  private paused = false;
  /** The screen changed while paused: when play is pressed, the screen's own track starts (shuffle on only). */
  private sceneDirty = false;
  /** Tracks played this visit, oldest first, the one playing last. Previous in shuffle goes back through it. */
  private history: string[] = [];
  private transportListeners = new Set<() => void>();
  onVolume: ((bus: AudioBus, v: number) => void) | null = null;
  private volumeListeners = new Set<(bus: AudioBus, v: number) => void>();

  /** Master mute. The music and sfx slider values are not touched; only the master gain moves (about 150 ms, no click). */
  get isMuted(): boolean {
    return this.muted;
  }
  setMuted(m: boolean): void {
    if (m === this.muted) return;
    this.muted = m;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, MUTE_TAU);
    for (const cb of this.muteListeners) cb(m);
  }
  onMute(cb: (muted: boolean) => void): () => void {
    this.muteListeners.add(cb);
    return () => this.muteListeners.delete(cb);
  }

  get state(): "locked" | "running" | "suspended" {
    if (!this.ctx) return "locked";
    return this.ctx.state === "running" ? "running" : "suspended";
  }

  get tracks(): readonly SoundtrackTrack[] {
    return this.manifest.tracks;
  }

  async unlock(): Promise<void> {
    this.manifestLoaded ??= this.loadManifest();
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 1; // a muted visit starts silent, with no fade-in
      this.musicBus = this.ctx.createGain();
      this.sfxBus = this.ctx.createGain();
      this.musicBus.connect(this.master);
      this.sfxBus.connect(this.master);
      this.master.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === "suspended") await this.ctx.resume().catch(() => undefined);
    this.manifestLoaded ??= this.loadManifest();
    await this.manifestLoaded;
    if (this.scene) {
      const s = this.scene;
      this.scene = null;
      this.playScene(s);
    }
  }

  /** Reads the soundtrack list without playing anything, so the credits are complete before the first click. */
  preload(): Promise<void> {
    this.manifestLoaded ??= this.loadManifest();
    return this.manifestLoaded;
  }

  private async loadManifest(): Promise<void> {
    try {
      const res = await fetch("audio/soundtrack.json", { cache: "no-cache" });
      if (!res.ok) return;
      this.manifest = parseManifest(await res.json());
    } catch {
      /* no manifest yet: procedural ambience is used */
    }
    this.emitTransport(); // the player's track list fills in
  }

  setVolume(bus: AudioBus, value01: number): void {
    this.vol[bus] = clamp01(value01);
    this.applyVolumes();
    this.onVolume?.(bus, this.vol[bus]);
    for (const cb of this.volumeListeners) cb(bus, this.vol[bus]);
  }
  getVolume(bus: AudioBus): number {
    return this.vol[bus];
  }
  /** Called whenever a bus volume is set, from any control (the Settings sheet, the player). Returns an unsubscribe function. */
  onVolumeChange(cb: (bus: AudioBus, v: number) => void): () => void {
    this.volumeListeners.add(cb);
    return () => this.volumeListeners.delete(cb);
  }
  private applyVolumes(): void {
    if (!this.ctx || !this.musicBus || !this.sfxBus) return;
    const t = this.ctx.currentTime;
    // perceptual: volume squared, so the middle of the slider is not too loud
    this.musicBus.gain.setTargetAtTime(this.vol.music ** 2, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx ** 2, t, 0.05);
  }

  // ---- music

  /** The track that is playing now, or null (silence, or the generated ambience). */
  get nowPlaying(): SoundtrackTrack | null {
    return this.playing;
  }

  /** Called with the track whenever it changes. Returns an unsubscribe function. */
  onNowPlaying(cb: (t: SoundtrackTrack | null) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private setPlaying(t: SoundtrackTrack | null): void {
    this.playing = t;
    if (t && this.history[this.history.length - 1] !== t.id) {
      this.history.push(t.id);
      if (this.history.length > 40) this.history.shift();
    }
    for (const cb of this.listeners) cb(t);
    this.emitTransport();
  }

  // transport (the mini player)

  /** Shuffle (see the class comment). */
  get shuffle(): boolean {
    return this.shuffleOn;
  }
  /** Paused by the listener. Not the same as muted. */
  get isPaused(): boolean {
    return this.paused;
  }
  /** Music is running: the context runs, nothing is paused, and a track (or the ambience) is on. Muted still counts: it is playing, silently. */
  get isPlaying(): boolean {
    return this.state === "running" && !this.paused && this.current !== null;
  }
  /** Called on every change of what the player shows: track, play/pause, shuffle, the track list arriving. Returns an unsubscribe function. */
  onTransport(cb: () => void): () => void {
    this.transportListeners.add(cb);
    return () => this.transportListeners.delete(cb);
  }
  private emitTransport(): void {
    for (const cb of this.transportListeners) cb();
  }

  /** Seconds played and the length of the track on the speaker (0 when unknown, or there is no file). */
  getProgress(): { pos: number; dur: number } {
    const a = this.current?.el;
    if (!a) return { pos: 0, dur: 0 };
    const dur = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 0;
    return { pos: Math.max(0, Math.min(dur || Infinity, a.currentTime || 0)), dur };
  }
  seek(sec: number): void {
    const a = this.current?.el;
    if (!a || !Number.isFinite(sec)) return;
    const { dur } = this.getProgress();
    a.currentTime = Math.max(0, dur ? Math.min(dur - 0.05, sec) : sec);
    this.emitTransport();
  }

  setShuffle(on: boolean): void {
    if (on === this.shuffleOn) return;
    this.shuffleOn = on;
    const a = this.current?.el;
    if (a && this.current?.track) a.loop = this.loopFor(this.current.track); // Main Title loops only while shuffle is on
    if (on && !this.paused && this.scene && this.ctx?.state === "running") {
      const cur = this.playing;
      if (cur && this.fitsScene(cur, this.scene)) {
        // already on a track that suits this screen: keep it, and make it the one the queue will not repeat
        this.lastDemoId = cur.id;
        this.queue = this.queue.filter((id) => id !== cur.id);
      } else {
        this.current?.stop(1600);
        this.current = this.startScene(this.scene);
      }
    } else if (on && this.paused) this.sceneDirty = true;
    this.emitTransport();
  }

  pause(): void {
    if (this.paused) return;
    this.paused = true;
    if (this.current?.pause) this.current.pause();
    else if (this.current) {
      // the generated ambience has no pause: it fades out, and play starts it again
      this.current.stop(300);
      this.current = null;
      this.setPlaying(null);
    }
    this.emitTransport();
  }

  /** Needs the context running (the player calls startSound first, inside the click). */
  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    // the screen changed while paused: with shuffle on, a track that does not suit the new screen is replaced by the screen's own; one that does is simply resumed
    const stale = this.sceneDirty && this.shuffleOn && this.scene !== null && !(this.playing && this.fitsScene(this.playing, this.scene));
    if (this.current?.resume && !stale) this.current.resume();
    else {
      this.sceneDirty = false;
      this.current?.stop(300);
      this.current = this.scene && this.ctx?.state === "running" ? this.startScene(this.scene) : null;
    }
    this.sceneDirty = false;
    this.emitTransport();
  }

  togglePause(): void {
    if (this.paused) this.resume();
    else this.pause();
  }

  /** The listener chose a track. It plays now, shuffle goes off, and the rest follow in list order, whatever the screen. */
  playTrack(id: string): void {
    const t = this.manifest.tracks.find((x) => x.id === id);
    if (!t || !this.ctx || this.ctx.state !== "running") return;
    this.shuffleOn = false;
    this.startPicked(t);
  }

  /** Next: in a demo with shuffle on it is the next of the shuffle (shuffle stays on); otherwise it is the next in list order and counts as a choice. */
  next(): void {
    if (!this.ctx || this.ctx.state !== "running" || this.manifest.tracks.length === 0) return;
    if (this.shuffleOn && this.scene === "demo") {
      const t = this.nextDemoTrack();
      if (t) this.startPicked(t);
      return;
    }
    this.shuffleOn = false;
    this.startPicked(this.sibling(this.playing, +1));
  }

  /** Previous: past the first few seconds it restarts the track; otherwise it goes back (through what was played in shuffle, or up the list). */
  prev(): void {
    if (!this.ctx || this.ctx.state !== "running" || this.manifest.tracks.length === 0) return;
    if (this.getProgress().pos > RESTART_AFTER_S) {
      this.seek(0);
      return;
    }
    if (this.shuffleOn && this.scene === "demo" && this.history.length >= 2) {
      this.history.pop(); // the one playing now
      const id = this.history.pop();
      const t = this.manifest.tracks.find((x) => x.id === id);
      if (t) {
        this.startPicked(t);
        return;
      }
    }
    this.shuffleOn = false;
    this.startPicked(this.sibling(this.playing, -1));
  }

  private startPicked(t: SoundtrackTrack): void {
    this.paused = false;
    this.sceneDirty = false;
    this.current?.stop(PICK_FADE_MS);
    this.current = this.fileTrack(t, PICK_FADE_MS);
    this.emitTransport();
  }

  /** The track after (d = +1) or before (d = -1) `from` in list order, wrapping. With nothing playing: the first, or the last. */
  private sibling(from: SoundtrackTrack | null, d: 1 | -1): SoundtrackTrack {
    const all = this.manifest.tracks;
    const i = from ? all.findIndex((x) => x.id === from.id) : -1;
    if (i < 0) return d > 0 ? all[0]! : all[all.length - 1]!;
    return all[(i + d + all.length) % all.length]!;
  }

  private fitsScene(t: SoundtrackTrack, scene: "title" | "demo"): boolean {
    return t.scene === "any" || t.scene === scene;
  }

  /** A track loops only if the manifest says so AND shuffle is on: with a chosen track playing on, Main Title must hand over like the rest. */
  private loopFor(t: SoundtrackTrack): boolean {
    return t.loop && this.shuffleOn;
  }

  playScene(scene: "title" | "demo"): void {
    const changed = this.scene !== scene;
    this.scene = scene;
    if (!this.ctx || this.ctx.state !== "running" || !this.musicBus) return; // played once unlock() has run
    if (this.paused) {
      if (changed) this.sceneDirty = true; // stays paused across screens
      return;
    }
    if (this.current) {
      if (!changed) return;
      if (!this.shuffleOn) return; // a chosen track plays on, whatever the screen
    }
    this.current?.stop(1600);
    this.current = this.startScene(scene);
  }

  private startScene(scene: "title" | "demo"): Handle {
    const tracks = this.manifest.tracks;
    let track: SoundtrackTrack | undefined;
    if (scene === "title") track = tracks.find((t) => t.scene === "title") ?? tracks.find((t) => t.scene === "any");
    else track = this.nextDemoTrack();
    if (!track) {
      this.setPlaying(null);
      return this.ambience(scene);
    }
    return this.fileTrack(track);
  }

  /** Demo music is shuffled and never repeats a track until every other one has played. */
  private nextDemoTrack(): SoundtrackTrack | undefined {
    let pool = this.manifest.tracks.filter((t) => t.scene === "demo");
    if (pool.length === 0) pool = this.manifest.tracks.filter((t) => t.scene === "any");
    if (pool.length === 0) return undefined;
    this.queue = this.queue.filter((id) => pool.some((t) => t.id === id));
    if (this.queue.length === 0) {
      const ids = pool.map((t) => t.id);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j]!, ids[i]!];
      }
      if (ids.length > 1 && ids[0] === this.lastDemoId) ids.push(ids.shift()!); // not the same track twice in a row
      this.queue = ids;
    }
    const id = this.queue.shift()!;
    this.lastDemoId = id;
    return pool.find((t) => t.id === id);
  }

  /**
   * One track, streamed through an <audio> element into the music bus (so a 4-minute file is not decoded into memory).
   * A track hands over to the next as it nears its end, overlapping by its fade time: with shuffle on, the next of the screen's rules; with
   * shuffle off, the next in list order.
   */
  private fileTrack(track: SoundtrackTrack, fadeOverride?: number): Handle {
    const ctx = this.ctx!;
    const fadeMs = fadeOverride ?? track.fadeMs ?? 1500;
    const target = 10 ** (track.gainDb / 20);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(this.musicBus!);
    const a = new Audio();
    a.preload = "auto";
    a.loop = this.loopFor(track);
    a.src = `audio/${track.file}`;
    const node = ctx.createMediaElementSource(a);
    node.connect(gain);
    let dead = false;
    let fired = false;
    let timer = 0;
    let pauseTimer = 0;
    const handle: Handle = {
      el: a,
      track,
      stop: (ms: number): void => {
        dead = true;
        window.clearInterval(timer);
        window.clearTimeout(pauseTimer);
        gain.gain.setTargetAtTime(0, ctx.currentTime, Math.max(ms, 50) / 3000);
        window.setTimeout(() => {
          a.pause();
          a.removeAttribute("src");
          a.load();
          node.disconnect();
          gain.disconnect();
        }, ms + 250);
      },
      pause: (): void => {
        gain.gain.setTargetAtTime(0, ctx.currentTime, MUTE_TAU);
        pauseTimer = window.setTimeout(() => a.pause(), 200);
      },
      resume: (): void => {
        window.clearTimeout(pauseTimer);
        void a.play().catch(() => undefined);
        gain.gain.setTargetAtTime(target, ctx.currentTime, MUTE_TAU);
      },
    };
    const next = (): void => {
      if (fired || dead || a.loop || this.current !== handle) return;
      fired = true;
      handle.stop(fadeMs);
      this.current = this.shuffleOn ? this.startScene(this.scene ?? "demo") : this.fileTrack(this.sibling(track, +1));
    };
    a.addEventListener("ended", next);
    timer = window.setInterval(() => {
      if (!this.paused && Number.isFinite(a.duration) && a.duration > 0 && a.duration - a.currentTime <= fadeMs / 1000 + 0.1) next();
    }, 250);
    a.play().then(
      () => {
        if (dead) return;
        gain.gain.setTargetAtTime(target, ctx.currentTime, fadeMs / 3000);
        if (this.current === handle || this.current === null) this.setPlaying(track);
      },
      () => {
        // blocked or missing: fall back to the generated ambience rather than silence
        if (dead || this.current !== handle) return;
        handle.stop(0);
        this.setPlaying(null);
        this.current = this.ambience(this.scene ?? "demo");
      },
    );
    return handle;
  }

  /** Quiet generated bed: two slow detuned voices and a breath of filtered noise. Different register for the title and the demos. */
  private ambience(scene: "title" | "demo"): Handle {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(this.musicBus!);
    const base = scene === "title" ? 55 : 65.4;
    const voices = [1, 1.5, 2.005, 3.01].map((r, i) => {
      const o = ctx.createOscillator();
      o.type = i === 0 ? "sine" : "triangle";
      o.frequency.value = base * r;
      const g = ctx.createGain();
      g.gain.value = [0.22, 0.12, 0.07, 0.03][i]!;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.04 + i * 0.013;
      const lg = ctx.createGain();
      lg.gain.value = g.gain.value * 0.5;
      lfo.connect(lg).connect(g.gain);
      o.connect(g).connect(out);
      o.start();
      lfo.start();
      return [o, lfo] as const;
    });
    const noise = ctx.createBufferSource();
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noise.buffer = nb;
    noise.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = scene === "title" ? 500 : 800;
    const ng = ctx.createGain();
    ng.gain.value = 0.02;
    noise.connect(lp).connect(ng).connect(out);
    noise.start();
    out.gain.setTargetAtTime(0.5, ctx.currentTime, 0.9);
    return {
      stop: (fadeMs) => {
        out.gain.setTargetAtTime(0, ctx.currentTime, fadeMs / 3000);
        setTimeout(() => {
          voices.forEach(([o, l]) => {
            try {
              o.stop();
              l.stop();
            } catch {
              /* already stopped */
            }
          });
          try {
            noise.stop();
          } catch {
            /* already stopped */
          }
          out.disconnect();
        }, fadeMs + 200);
      },
    };
  }

  // ---- sound effects (synthesised, a few milliseconds each)

  sfx(name: SfxName, opts: { gain?: number; pan?: number } = {}): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running" || !this.sfxBus || this.muted) return;
    const now = ctx.currentTime;
    if (name === "hover") {
      if (now - this.lastHover < 0.06) return; // sweeping the mouse across a list must not machine-gun
      this.lastHover = now;
    }
    const g = clamp01(opts.gain ?? 1);
    const out = ctx.createGain();
    out.gain.value = g;
    if (typeof opts.pan === "number" && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, opts.pan));
      p.connect(this.sfxBus);
      out.connect(p);
    } else out.connect(this.sfxBus);
    const tone = (f0: number, f1: number, dur: number, peak: number, type: OscillatorType = "sine", at = 0) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, now + at);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, now + at + dur);
      const e = ctx.createGain();
      e.gain.setValueAtTime(0.0001, now + at);
      e.gain.exponentialRampToValueAtTime(peak, now + at + 0.006);
      e.gain.exponentialRampToValueAtTime(0.0001, now + at + dur);
      o.connect(e).connect(out);
      o.start(now + at);
      o.stop(now + at + dur + 0.02);
    };
    switch (name) {
      case "hover":
        tone(1500, 1500, 0.035, 0.05);
        break;
      case "tick":
        tone(2200, 1800, 0.025, 0.07, "triangle");
        break;
      case "select":
        tone(660, 660, 0.09, 0.12);
        tone(990, 990, 0.14, 0.1, "sine", 0.06);
        break;
      case "toggle":
        tone(740, 520, 0.07, 0.1, "triangle");
        break;
      case "back":
        tone(520, 330, 0.12, 0.1);
        break;
      case "flyStart":
        tone(180, 420, 0.5, 0.06, "sine");
        break;
      case "flyEnd":
        tone(260, 130, 0.35, 0.1, "sine");
        break;
      case "morph":
        tone(240, 480, 0.6, 0.05, "triangle");
        tone(360, 720, 0.6, 0.03, "sine", 0.05);
        break;
    }
  }
}
