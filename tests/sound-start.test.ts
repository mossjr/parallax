import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AudioApi } from "../src/contracts/app";
import { armFirstGesture, startSound, type GestureTarget } from "../src/app/soundStart";
import { startSoundTip, TIP_KEY, TIP_TEXT } from "../src/ui/soundTip";

/** Just enough of AudioApi for the start-up logic: whether the browser lets the context run is a switch. */
class FakeAudio {
  state: AudioApi["state"] = "locked";
  isMuted: boolean;
  unlocks = 0;
  allow = true;
  private cbs = new Set<(m: boolean) => void>();
  constructor(muted: boolean) {
    this.isMuted = muted;
  }
  async unlock(): Promise<void> {
    this.unlocks++;
    this.state = this.allow ? "running" : "suspended";
  }
  setMuted(m: boolean): void {
    this.isMuted = m;
    for (const cb of this.cbs) cb(m);
  }
  onMute(cb: (m: boolean) => void): () => void {
    this.cbs.add(cb);
    return () => this.cbs.delete(cb);
  }
}
const as = (f: FakeAudio): AudioApi => f as unknown as AudioApi;

class FakeTarget implements GestureTarget {
  private h = new Map<string, Set<(e: Event) => void>>();
  addEventListener(type: string, cb: (e: Event) => void): void {
    (this.h.get(type) ?? this.h.set(type, new Set()).get(type)!).add(cb);
  }
  removeEventListener(type: string, cb: (e: Event) => void): void {
    this.h.get(type)?.delete(cb);
  }
  fire(type: string, e: unknown = {}): void {
    for (const cb of [...(this.h.get(type) ?? [])]) cb(e as Event);
  }
  count(): number {
    return [...this.h.values()].reduce((n, s) => n + s.size, 0);
  }
}
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe("starting sound from a gesture", () => {
  it("starts the context and reports running", async () => {
    const a = new FakeAudio(false);
    expect(await startSound(as(a))).toBe(true);
    expect(a.unlocks).toBe(1);
  });
  it("does not start it again, so the track is not restarted by a second click", async () => {
    const a = new FakeAudio(false);
    await startSound(as(a));
    await startSound(as(a));
    expect(a.unlocks).toBe(1);
  });
  it("reports false when the browser refuses", async () => {
    const a = new FakeAudio(false);
    a.allow = false;
    expect(await startSound(as(a))).toBe(false);
  });
});

describe("a returning visitor who left sound on", () => {
  it("the first click anywhere starts the music, once", async () => {
    const a = new FakeAudio(false);
    const w = new FakeTarget();
    armFirstGesture(as(a), w);
    expect(a.unlocks).toBe(0); // nothing before a gesture
    w.fire("click");
    await tick();
    expect(a.unlocks).toBe(1);
    w.fire("click");
    w.fire("keydown", { key: "x" });
    await tick();
    expect(a.unlocks).toBe(1);
    expect(w.count()).toBe(0); // the listeners are gone
  });
  it("a key press or a tap counts too", async () => {
    for (const type of ["keydown", "touchend"]) {
      const a = new FakeAudio(false);
      const w = new FakeTarget();
      armFirstGesture(as(a), w);
      w.fire(type, { key: "Enter" });
      await tick();
      expect(a.unlocks, type).toBe(1);
    }
  });
  it("shows muted for this visit if the browser refuses, without being asked to save it", async () => {
    const a = new FakeAudio(false);
    a.allow = false;
    const saved: boolean[] = [];
    a.onMute((m) => saved.push(m)); // stands in for anything that would persist; the bead's save is separate and is not called here
    const w = new FakeTarget();
    armFirstGesture(as(a), w);
    w.fire("click");
    await tick();
    expect(a.isMuted).toBe(true);
    expect(saved).toEqual([true]);
  });
  it("lets the bead and the M key do their own thing", async () => {
    const a = new FakeAudio(false);
    const w = new FakeTarget();
    armFirstGesture(as(a), w, () => true);
    w.fire("click");
    await tick();
    expect(a.unlocks).toBe(0);
    expect(w.count()).toBeGreaterThan(0); // still armed for the next click
  });
  it("is not armed at all when the visit is muted, and a mute before the first gesture keeps it silent", async () => {
    const m = new FakeAudio(true);
    const w = new FakeTarget();
    armFirstGesture(as(m), w);
    expect(w.count()).toBe(0);
    const a = new FakeAudio(false);
    const w2 = new FakeTarget();
    armFirstGesture(as(a), w2);
    a.setMuted(true);
    w2.fire("click");
    await tick();
    expect(a.unlocks).toBe(0);
  });
});

describe("the first-visit prompt", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const make = (muted = true, stored = false) => {
    const store = new Map<string, string>(stored ? [[TIP_KEY, "1"]] : []);
    const log: string[] = [];
    let input: (() => void) | null = null;
    let isMuted = muted;
    const stop = startSoundTip({
      isMuted: () => isMuted,
      storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) },
      show: (t) => log.push(`show:${t}`),
      hide: () => log.push("hide"),
      onInput: (cb) => {
        input = cb;
        return () => {
          input = null;
        };
      },
    });
    return { store, log, stop, click: () => input?.(), unmute: () => (isMuted = false) };
  };

  it("appears about 1.5 s after load with the agreed words, and goes by itself after about 6 s", () => {
    const t = make();
    vi.advanceTimersByTime(1400);
    expect(t.log).toEqual([]);
    vi.advanceTimersByTime(200);
    expect(t.log).toEqual([`show:${TIP_TEXT}`]);
    expect(TIP_TEXT).toBe("Want to listen to the music?");
    vi.advanceTimersByTime(5800);
    expect(t.log).toEqual([`show:${TIP_TEXT}`]);
    vi.advanceTimersByTime(200);
    expect(t.log).toEqual([`show:${TIP_TEXT}`, "hide"]);
  });
  it("goes on any click, and only once", () => {
    const t = make();
    vi.advanceTimersByTime(2000);
    t.click();
    expect(t.log).toEqual([`show:${TIP_TEXT}`, "hide"]);
    vi.advanceTimersByTime(10_000);
    expect(t.log).toHaveLength(2);
  });
  it("is remembered on this device from the moment it shows, and never shows again", () => {
    const t = make();
    vi.advanceTimersByTime(2000);
    expect(t.store.get(TIP_KEY)).toBe("1");
    const later = make(true, true);
    vi.advanceTimersByTime(10_000);
    expect(later.log).toEqual([]);
  });
  it("does not show to someone whose sound is on, or who turns it on first", () => {
    const on = make(false);
    vi.advanceTimersByTime(3000);
    expect(on.log).toEqual([]);
    const quick = make(true);
    quick.unmute();
    vi.advanceTimersByTime(3000);
    expect(quick.log).toEqual([]);
    expect(quick.store.has(TIP_KEY)).toBe(false);
  });
  it("can be cancelled before it shows, and shows nothing when storage is blocked", () => {
    const t = make();
    t.stop();
    vi.advanceTimersByTime(3000);
    expect(t.log).toEqual([]);
    const log: string[] = [];
    startSoundTip({
      isMuted: () => true,
      storage: { getItem: () => { throw new Error("blocked"); }, setItem: () => undefined },
      show: (x) => log.push(x),
      hide: () => undefined,
      onInput: () => () => undefined,
    });
    vi.advanceTimersByTime(3000);
    expect(log).toEqual([]);
  });
});
