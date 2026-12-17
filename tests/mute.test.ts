import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioManager } from "../src/app/audio";
import { DEFAULT_SETTINGS, parseSettings } from "../src/app/settings";

// A small stand-in for the browser's audio graph that records what the master gain was told to do.
interface Ramp {
  target: number;
  at: number;
  tau: number;
}
class FakeParam {
  value = 1;
  ramps: Ramp[] = [];
  setTargetAtTime(target: number, at: number, tau: number): void {
    this.ramps.push({ target, at, tau });
  }
  setValueAtTime(): void {}
  exponentialRampToValueAtTime(): void {}
}
class FakeNode {
  gain = new FakeParam();
  connect(n: unknown): unknown {
    return n;
  }
  disconnect(): void {}
}
const created: FakeNode[] = [];
/** Accepts any call or property the effects code reaches for. */
const anything = (): unknown => new Proxy(function () {}, { get: (_t, k) => (k === "gain" || k === "frequency" || k === "Q" || k === "detune" ? new FakeParam() : anything()), set: () => true, apply: () => anything() });
class FakeContext {
  currentTime = 1;
  sampleRate = 48000;
  state = "running";
  destination = new FakeNode();
  createGain(): FakeNode {
    const n = new FakeNode();
    created.push(n);
    return n;
  }
  createOscillator = anything;
  createBiquadFilter = anything;
  createBufferSource = anything;
  createBuffer = anything;
  resume(): Promise<void> {
    return Promise.resolve();
  }
}

beforeEach(() => {
  created.length = 0;
  vi.stubGlobal("window", { AudioContext: FakeContext });
  vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
});
afterEach(() => vi.unstubAllGlobals());

const masterOf = (): FakeNode => created[0]!; // the first gain made is the master

describe("global mute", () => {
  it("a first visit is muted, and the saved choice is read back (anything else falls back to muted)", () => {
    expect(DEFAULT_SETTINGS.muted).toBe(true);
    expect(parseSettings(null).muted).toBe(true);
    expect(parseSettings(JSON.stringify({ muted: true })).muted).toBe(true);
    expect(parseSettings(JSON.stringify({ muted: false })).muted).toBe(false); // a returning visitor who left sound on
    expect(parseSettings(JSON.stringify({ muted: "no" })).muted).toBe(true);
    expect(parseSettings(JSON.stringify({ muted: 0 })).muted).toBe(true);
  });

  it("silences the master only, leaving the music and sfx sliders where they were", async () => {
    const a = new AudioManager();
    a.setVolume("music", 0.8);
    a.setVolume("sfx", 0.3);
    await a.unlock();
    a.setMuted(true);
    const m = masterOf();
    const last = m.gain.ramps.at(-1)!;
    expect(last.target).toBe(0);
    expect(last.tau).toBeGreaterThan(0.03); // a ramp (about 150 ms to settle), never a step
    expect(last.tau * 3).toBeLessThanOrEqual(0.2);
    expect(a.getVolume("music")).toBe(0.8);
    expect(a.getVolume("sfx")).toBe(0.3);
    a.setMuted(false);
    expect(m.gain.ramps.at(-1)!.target).toBe(1);
    expect(a.getVolume("music")).toBe(0.8);
  });

  it("a muted visit never creates the audio context until the person unmutes", async () => {
    const a = new AudioManager();
    a.setMuted(true);
    a.playScene("title"); // the screen only records which track belongs to it
    expect(a.state).toBe("locked");
    expect(created.length).toBe(0);
  });
  it("a context that is made while muted still starts silent, with no fade-in", async () => {
    const a = new AudioManager();
    a.setMuted(true);
    await a.unlock();
    expect(masterOf().gain.value).toBe(0);
    expect(a.isMuted).toBe(true);
  });

  it("an unmuted visit starts at full master", async () => {
    const a = new AudioManager();
    await a.unlock();
    expect(masterOf().gain.value).toBe(1);
  });

  it("tells listeners, once per real change, and can be unsubscribed", () => {
    const a = new AudioManager();
    const seen: boolean[] = [];
    const off = a.onMute((m) => seen.push(m));
    a.setMuted(true);
    a.setMuted(true);
    a.setMuted(false);
    off();
    a.setMuted(true);
    expect(seen).toEqual([true, false]);
  });

  it("plays no effects while muted", async () => {
    const a = new AudioManager();
    await a.unlock();
    const before = created.length;
    a.sfx("select");
    const afterUnmuted = created.length;
    expect(afterUnmuted).toBeGreaterThan(before);
    a.setMuted(true);
    a.sfx("select");
    expect(created.length).toBe(afterUnmuted);
  });
});
