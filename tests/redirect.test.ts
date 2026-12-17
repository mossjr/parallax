import { describe, expect, it } from "vitest";
import redirect, { redirectTarget } from "../worker-redirect/index";

const go = (url: string, method = "GET") => redirect.fetch(new Request(url, { method }));

describe("redirect worker", () => {
  it("301s www to the apex, keeping path and query", async () => {
    const res = await go("https://www.parallaxskylab.com/privacy?x=1&y=2");
    expect(res.status).toBe(301);
    expect(res.headers.get("Location")).toBe("https://parallaxskylab.com/privacy?x=1&y=2");
  });
  it("301s the workers.dev address to the apex", async () => {
    const res = await go("https://parallax.mossjr.workers.dev/");
    expect(res.status).toBe(301);
    expect(res.headers.get("Location")).toBe("https://parallaxskylab.com/");
  });
  it("keeps deep links (audio, photos) intact", () => {
    expect(redirectTarget(new URL("https://parallax.mossjr.workers.dev/audio/main-title.mp3"))).toBe("https://parallaxskylab.com/audio/main-title.mp3");
  });
  it("uses 308 for non-GET so a POST is not turned into a GET", async () => {
    expect((await go("https://www.parallaxskylab.com/x", "POST")).status).toBe(308);
    expect((await go("https://www.parallaxskylab.com/x", "HEAD")).status).toBe(301);
  });
  it("never redirects the apex to itself", async () => {
    expect((await go("https://parallaxskylab.com/")).status).toBe(502);
  });
  it("sends no body and caches briefly", async () => {
    const res = await go("https://www.parallaxskylab.com/");
    expect(await res.text()).toBe("");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=300");
  });
});
