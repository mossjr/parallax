// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { followVolume } from "../src/app/shared";
import { AudioManager } from "../src/app/audio";

describe("the panel's Sound sliders follow the volume set anywhere else", () => {
  it("a music change (the player's slider, the Settings sheet) updates vol-music, a sound-effects change updates vol-sfx", () => {
    const audio = new AudioManager();
    const update = vi.fn();
    const off = followVolume(audio as never, { update });
    audio.setVolume("music", 0.3);
    expect(update).toHaveBeenLastCalledWith("vol-music", { value: 0.3 });
    audio.setVolume("sfx", 0.8);
    expect(update).toHaveBeenLastCalledWith("vol-sfx", { value: 0.8 });
    off();
    audio.setVolume("music", 0.9);
    expect(update).toHaveBeenCalledTimes(2); // unsubscribed when the demo is left
  });
  it("an audio object without the hook is left alone", () => {
    expect(() => followVolume({}, { update: vi.fn() })()).not.toThrow();
  });
});
