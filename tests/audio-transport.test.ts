import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioManager } from "../src/app/audio";
import { DEFAULT_SETTINGS, parseSettings, resetSettings, updateSettings } from "../src/app/settings";
import { FakeAudio, elements, fakeBrowserAudio } from "./fake-audio";

// The music rules behind the mini player: title loop, demo shuffle, a chosen track overriding until shuffle is pressed again, pause that is not mute,
// next and previous, seek. No sound is made: the audio element and the context are stand-ins.

const win = { setTimeout: (...a: Parameters<typeof setTimeout>) => globalThis.setTimeout(...a), clearTimeout: (id?: number) => globalThis.clearTimeout(id), setInterval: (...a: Parameters<typeof setInterval>) => globalThis.setInterval(...a), clearInterval: (id?: number) => globalThis.clearInterval(id) } as Record<string, unknown>;

beforeEach(() => {
  vi.useFakeTimers();
  fakeBrowserAudio(vi, win);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The element on the speaker now. */
const cur = (a: AudioManager): FakeAudio => (a as unknown as { current: { el: FakeAudio } }).current.el;
const id = (a: AudioManager): string | undefined => a.nowPlaying?.id;
/** Lets the play() promises settle. */
const settle = async (): Promise<void> => {
  await vi.advanceTimersByTimeAsync(10);
};
async function started(scene: "title" | "demo" = "title"): Promise<AudioManager> {
  const a = new AudioManager();
  a.playScene(scene); // remembered until unlock
  await a.unlock();
  await settle();
  return a;
}

describe("no autoplay", () => {
  it("makes no audio element and no context until unlock() is called, and a muted first visit stays silent", async () => {
    const a = new AudioManager();
    a.setMuted(true);
    a.playScene("title");
    await vi.advanceTimersByTimeAsync(5000);
    expect(elements).toHaveLength(0);
    expect(a.state).toBe("locked");
    expect(a.isPlaying).toBe(false);
    expect(a.nowPlaying).toBeNull();
  });
  it("shuffle is saved with the settings, defaults to on, and a bad value falls back to on", () => {
    expect(DEFAULT_SETTINGS.shuffle).toBe(true);
    expect(parseSettings(null).shuffle).toBe(true);
    expect(parseSettings(JSON.stringify({ shuffle: false })).shuffle).toBe(false);
    expect(parseSettings(JSON.stringify({ shuffle: "off" })).shuffle).toBe(true);
  });
  it("Settings Reset puts shuffle back on (and the sheet tells the audio, see settingsSheet)", () => {
    updateSettings({ shuffle: false });
    expect(resetSettings().shuffle).toBe(true);
  });
});

describe("the title and the demos (shuffle on)", () => {
  it("the title plays Main Title on a loop", async () => {
    const a = await started("title");
    expect(id(a)).toBe("main-title");
    expect(cur(a).loop).toBe(true);
  });
  it("a demo never plays Main Title, and does not repeat a track until the others have played", async () => {
    const a = await started("demo");
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      seen.push(id(a)!);
      cur(a).finish(); // hand over to the next
      await settle();
    }
    expect(seen).not.toContain("main-title");
    expect(new Set(seen).size).toBe(4); // all four demo tracks once each
    expect(id(a)).not.toBe(seen[3]); // and the new round does not open with the track that just played
  });
  it("going from the title to a demo and back switches track; Main Title returns on the title", async () => {
    const a = await started("title");
    a.playScene("demo");
    await settle();
    expect(id(a)).not.toBe("main-title");
    a.playScene("title");
    await settle();
    expect(id(a)).toBe("main-title");
  });
});

describe("a chosen track overrides until shuffle is pressed again", () => {
  it("picking from the list turns shuffle off and the track stays through screen changes", async () => {
    const a = await started("title");
    a.playTrack("cosmic-hum");
    await settle();
    expect(id(a)).toBe("cosmic-hum");
    expect(a.shuffle).toBe(false);
    a.playScene("demo");
    a.playScene("title");
    a.playScene("demo");
    await settle();
    expect(id(a)).toBe("cosmic-hum");
  });
  it("with shuffle off a track hands over to the next in list order, wrapping at the end", async () => {
    const a = await started("title");
    a.playTrack("desolation"); // the last of the list
    await settle();
    cur(a).finish();
    await settle();
    expect(id(a)).toBe("main-title"); // wraps
    expect(cur(a).loop).toBe(false); // Main Title does not loop while a chosen track plays on
    cur(a).finish();
    await settle();
    expect(id(a)).toBe("alpha");
  });
  it("shuffle on again: a track that suits the screen stays, one that does not is replaced by the screen's own", async () => {
    const a = await started("demo");
    a.playTrack("centari");
    await settle();
    a.setShuffle(true);
    await settle();
    expect(id(a)).toBe("centari"); // a demo track in a demo: kept
    a.playScene("title");
    await settle();
    expect(id(a)).toBe("main-title");
    a.playTrack("alpha"); // shuffle off in the title screen
    await settle();
    a.setShuffle(true);
    await settle();
    expect(id(a)).toBe("main-title"); // a demo track on the title: the screen's track returns
    expect(cur(a).loop).toBe(true);
  });
});

describe("pause is not mute", () => {
  it("pausing keeps the track, leaves the mute alone, and stays paused across screens", async () => {
    const a = await started("title");
    a.setMuted(false);
    const el = cur(a);
    a.pause();
    vi.advanceTimersByTime(300);
    expect(el.paused).toBe(true);
    expect(a.isPaused).toBe(true);
    expect(a.isPlaying).toBe(false);
    expect(a.isMuted).toBe(false);
    a.playScene("demo");
    await settle();
    expect(a.isPaused).toBe(true);
    expect(id(a)).toBe("main-title"); // nothing was started behind the pause
  });
  it("muting does not pause", async () => {
    const a = await started("title");
    a.setMuted(true);
    expect(a.isPaused).toBe(false);
    expect(a.isPlaying).toBe(true); // playing, silently
  });
  it("resume carries on the same track and element when it still suits the screen", async () => {
    const a = await started("demo");
    const el = cur(a);
    const t = id(a);
    a.pause();
    vi.advanceTimersByTime(300);
    a.playScene("title");
    a.playScene("demo"); // went away and came back while paused
    a.resume();
    await settle();
    expect(cur(a)).toBe(el);
    expect(el.paused).toBe(false);
    expect(id(a)).toBe(t);
  });
  it("resume after the screen changed to one the track does not suit starts the screen's own track (shuffle on)", async () => {
    const a = await started("demo");
    a.pause();
    vi.advanceTimersByTime(300);
    a.playScene("title");
    a.resume();
    await settle();
    expect(id(a)).toBe("main-title");
  });
});

describe("next, previous and seek", () => {
  it("next in a demo goes to another shuffled track and leaves shuffle on", async () => {
    const a = await started("demo");
    const first = id(a);
    a.next();
    await settle();
    expect(id(a)).not.toBe(first);
    expect(a.shuffle).toBe(true);
  });
  it("previous in a demo goes back to the track that played before", async () => {
    const a = await started("demo");
    const first = id(a);
    a.next();
    await settle();
    a.prev();
    await settle();
    expect(id(a)).toBe(first);
    expect(a.shuffle).toBe(true);
  });
  it("on the title, next and previous count as a choice: they walk the list and turn shuffle off", async () => {
    const a = await started("title");
    a.next();
    await settle();
    expect(id(a)).toBe("alpha");
    expect(a.shuffle).toBe(false);
    a.prev();
    await settle();
    expect(id(a)).toBe("main-title");
    a.prev();
    await settle();
    expect(id(a)).toBe("desolation"); // wraps to the end
  });
  it("previous restarts the track after the first few seconds", async () => {
    const a = await started("demo");
    const t = id(a);
    cur(a).currentTime = 42;
    a.prev();
    await settle();
    expect(id(a)).toBe(t);
    expect(cur(a).currentTime).toBe(0);
  });
  it("seek moves the clock, never past the end; progress reports position and length", async () => {
    const a = await started("title");
    a.seek(75);
    expect(a.getProgress()).toEqual({ pos: 75, dur: 200 });
    a.seek(9999);
    expect(a.getProgress().pos).toBeLessThan(200);
    a.seek(-5);
    expect(a.getProgress().pos).toBe(0);
  });
});

describe("transport and volume notifications", () => {
  it("onTransport fires for track, pause and shuffle changes; onVolumeChange for any volume set", async () => {
    const a = await started("demo");
    const t = vi.fn();
    const v = vi.fn();
    a.onTransport(t);
    a.onVolumeChange(v);
    a.pause();
    a.resume();
    a.setShuffle(false);
    expect(t.mock.calls.length).toBeGreaterThanOrEqual(3);
    a.setVolume("music", 0.8);
    expect(v).toHaveBeenCalledWith("music", 0.8);
  });
});
