import { describe, expect, it } from "vitest";
import { fullscreenLabel, fullscreenSupported } from "../src/ui/fullscreenButton";

describe("full screen bead", () => {
  it("labels say what a click does", () => {
    expect(fullscreenLabel(false)).toBe("Full screen");
    expect(fullscreenLabel(true)).toBe("Exit full screen");
  });
  it("is not offered where the browser cannot put the page full screen", () => {
    const no = { fullscreenEnabled: false, documentElement: { requestFullscreen: () => Promise.resolve() } } as unknown as Document;
    const yes = { fullscreenEnabled: true, documentElement: { requestFullscreen: () => Promise.resolve() } } as unknown as Document;
    const noApi = { fullscreenEnabled: true, documentElement: {} } as unknown as Document;
    expect(fullscreenSupported(no)).toBe(false);
    expect(fullscreenSupported(yes)).toBe(true);
    expect(fullscreenSupported(noApi)).toBe(false);
  });
});
