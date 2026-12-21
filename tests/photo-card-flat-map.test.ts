// @vitest-environment jsdom
// The Moon-face photo card says what each model predicts for the photo's moment. It must follow the flat map: switching the map (and back) recomputes the line,
// not only a reload (Arjun's r2-release check: the card kept saying "doesn't say" after going back to the monopole).
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createStore } from "../src/app/store";
import { photoControl } from "../src/app/photo";
import type { SharedState } from "../src/contracts/app";
import type { PhotoRecord } from "../src/contracts/core";
import * as core from "../src/core";
import { DEFAULT_FLAT_PARAMS } from "../src/core";

const all = JSON.parse(readFileSync("public/photos/photos.json", "utf8")) as PhotoRecord[] | { photos: PhotoRecord[] };
const photos = Array.isArray(all) ? all : all.photos;
const moon = photos.find((p) => p.demo === "moon-face" && p.takenAtUtc && p.lat !== undefined)!;

describe("the Moon photo card follows the flat map", () => {
  it("monopole gives a number, the plane says it doesn't, and back to the monopole gives the number again", async () => {
    const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
    const state = createStore({
      place: { name: "photo", lat: moon.lat!, lon: moon.lon! },
      flat: { ...DEFAULT_FLAT_PARAMS },
    } as unknown as SharedState);
    const c = photoControl([moon], core as never, state, "moon-face", () => undefined) as { mount(h: HTMLElement): { dispose(): void } };
    const host = document.createElement("div");
    document.body.append(host);
    const m = c.mount(host);
    const line = (): string => host.querySelector<HTMLElement>(".photo-pred, [class*=pred]")?.textContent ?? "";
    const mono = line();
    expect(mono).toMatch(/Flat model predicts [+−]\d+°/);

    state.set({ flat: { ...state.get().flat, model: "plane" } });
    await tick();
    expect(line()).toContain("Flat model predicts this model doesn\u2019t say");

    state.set({ flat: { ...state.get().flat, model: "monopole" } });
    await tick();
    expect(line()).toBe(mono);

    state.set({ flat: { ...state.get().flat, model: "bipolar" } });
    await tick();
    expect(line()).toContain("this model doesn\u2019t say");
    state.set({ flat: { ...state.get().flat, model: undefined } });
    await tick();
    expect(line()).toBe(mono);
    m.dispose();
  });
});
