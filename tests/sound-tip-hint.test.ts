// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { mountSoundTip, TIP_HINT, TIP_TEXT } from "../src/ui/soundTip";

describe("the first-visit prompt names the long press", () => {
  it("says what it said, and a second line: Hold for more controls", () => {
    expect(TIP_TEXT).toBe("Want to listen to the music?");
    expect(TIP_HINT).toBe("Hold for more controls");
  });
  it("the bubble shows both lines once it appears, in its live region", () => {
    document.body.innerHTML = "";
    const real = setTimeout;
    const timers: (() => void)[] = [];
    (globalThis as { setTimeout: unknown }).setTimeout = ((f: () => void) => (timers.push(f), timers.length)) as unknown as typeof setTimeout;
    try {
      const off = mountSoundTip(document.body, () => true);
      const bubble = document.querySelector<HTMLElement>(".mute-bubble")!;
      expect(bubble.getAttribute("aria-live")).toBe("polite");
      expect(bubble.textContent).toBe("");
      timers[0]!(); // the 1.5 s timer fires
      expect(bubble.querySelector(".mute-bubble-line")!.textContent).toBe(TIP_TEXT);
      expect(bubble.querySelector(".mute-bubble-hint")!.textContent).toBe(TIP_HINT);
      off();
    } finally {
      (globalThis as { setTimeout: unknown }).setTimeout = real;
      localStorage.clear();
    }
  });
});
