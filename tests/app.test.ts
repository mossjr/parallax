// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { createStore } from "../src/app/store";
import { DEFAULT_SETTINGS, parseSettings } from "../src/app/settings";
import { parseManifest } from "../src/app/audio";
import { parsePhotos } from "../src/app/shell";
import { pickedPlace } from "../src/app/shared";

describe("store", () => {
  it("applies set() at once and notifies once per microtask with the previous value", async () => {
    const s = createStore({ a: 1, b: 1 });
    const calls: Array<[number, number, number]> = [];
    s.subscribe((n, p) => calls.push([n.a, n.b, p.a]));
    s.set({ a: 2 });
    s.set({ b: 5 });
    expect(s.get()).toEqual({ a: 2, b: 5 });
    expect(calls).toHaveLength(0);
    await Promise.resolve();
    expect(calls).toEqual([[2, 5, 1]]);
  });
  it("does not notify when nothing changed, and unsubscribes", async () => {
    const s = createStore({ a: 1 });
    let n = 0;
    const un = s.subscribe(() => n++);
    s.set({ a: 1 });
    await Promise.resolve();
    expect(n).toBe(0);
    un();
    s.set({ a: 2 });
    await Promise.resolve();
    expect(n).toBe(0);
  });
});

describe("settings", () => {
  it("falls back to defaults field by field and ignores poisoned values", () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("not json")).toEqual(DEFAULT_SETTINGS);
    const s = parseSettings(JSON.stringify({ v: 1, music: 9, sfx: "loud", motion: "sideways", quality: "ultra", __proto__: { x: 1 } }));
    expect(s.music).toBeLessThanOrEqual(1);
    expect(s.sfx).toBe(DEFAULT_SETTINGS.sfx);
    expect(s.motion).toBe(DEFAULT_SETTINGS.motion);
    expect(s.quality).toBe(DEFAULT_SETTINGS.quality);
    expect((s as unknown as Record<string, unknown>)["x"]).toBeUndefined();
  });
  it("keeps good values", () => {
    const s = parseSettings(JSON.stringify({ music: 0.2, sfx: 0.9, motion: "reduced", quality: "high" }));
    expect(s).toMatchObject({ music: 0.2, sfx: 0.9, motion: "reduced", quality: "high" });
  });
});

describe("soundtrack manifest", () => {
  const good = { id: "a", title: "A", artist: "Someone", licence: "CC0", file: "a.mp3", scene: "title", loop: true, gainDb: -3 };
  it("accepts an empty manifest and well-formed tracks", () => {
    expect(parseManifest({ version: 1, tracks: [] }).tracks).toEqual([]);
    expect(parseManifest({ version: 1, tracks: [good] }).tracks).toHaveLength(1);
  });
  it("drops tracks with no licence, a path, a URL or the wrong shape", () => {
    const bad = [
      { ...good, licence: "" },
      { ...good, file: "../secret.mp3" },
      { ...good, file: "https://evil.example/x.mp3" },
      { ...good, file: "/etc/passwd" },
      "string",
      null,
    ];
    expect(parseManifest({ version: 1, tracks: bad }).tracks).toEqual([]);
    expect(parseManifest("nonsense").tracks).toEqual([]);
    expect(parseManifest({ version: 1, tracks: [{ ...good, scene: "nowhere" }] }).tracks[0]?.scene).toBe("any");
  });
});

describe("photo manifest", () => {
  const rec = { id: "p1", demo: "star-trails", kind: "trails-south", file: "south.jpg", caption: "Trails around the south pole", author: "A. Person", licence: "CC BY 4.0", licenceUrl: "https://creativecommons.org/licenses/by/4.0/", sourceUrl: "https://commons.wikimedia.org/wiki/File:X.jpg", verifiedOn: "2026-12-16" };
  it("accepts a list or an object with photos, and drops incomplete or unsafe records", () => {
    expect(parsePhotos([rec])).toHaveLength(1);
    expect(parsePhotos({ photos: [rec] })).toHaveLength(1);
    expect(parsePhotos([{ ...rec, author: "" }, { ...rec, demo: "other" }, { ...rec, file: "../x.jpg" }, { ...rec, file: "https://x.example/y.jpg" }, { ...rec, file: "/abs.jpg" }, 3, null])).toEqual([]);
    expect(parsePhotos(undefined)).toEqual([]);
  });
});

describe("picked places", () => {
  it("name themselves from the coordinates and get a whole-hour zone from longitude", () => {
    const p = pickedPlace(-25.29, 152.85);
    expect(p.name).toBe("25.29° S, 152.85° E");
    expect(p.timezone).toBe("Etc/GMT-10"); // POSIX sign: east of Greenwich is minus
    expect(() => new Intl.DateTimeFormat("en", { timeZone: p.timezone })).not.toThrow();
    expect(pickedPlace(40, -74).timezone).toBe("Etc/GMT+5");
    expect(pickedPlace(51, 0.1).timezone).toBe("Etc/GMT");
    for (const lon of [-180, -179.9, 179.9, 180]) expect(() => new Intl.DateTimeFormat("en", { timeZone: pickedPlace(0, lon).timezone })).not.toThrow();
  });
});
