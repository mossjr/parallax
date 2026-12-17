import { describe, expect, it } from "vitest";
import worker, { httpsRedirectTarget } from "../worker/index";

function env() {
  const seen: string[] = [];
  return {
    seen,
    ASSETS: {
      async fetch(req: Request) {
        seen.push(req.url);
        return new Response("<html>page</html>", { status: 200, headers: { "Content-Type": "text/html", "X-From": "assets" } });
      },
    },
  };
}

describe("http to https", () => {
  it("builds the https address, keeping host, path and query", () => {
    expect(httpsRedirectTarget(new URL("http://parallaxskylab.com/privacy?x=1"))).toBe("https://parallaxskylab.com/privacy?x=1");
    expect(httpsRedirectTarget(new URL("https://parallaxskylab.com/"))).toBeNull();
    expect(httpsRedirectTarget(new URL("http://localhost:8787/"))).toBeNull();
    expect(httpsRedirectTarget(new URL("http://127.0.0.1:8787/audio/a.mp3"))).toBeNull();
  });
  it("301s a plain-http page request without touching the assets", async () => {
    const e = env();
    const res = await worker.fetch(new Request("http://parallaxskylab.com/"), e);
    expect(res.status).toBe(301);
    expect(res.headers.get("Location")).toBe("https://parallaxskylab.com/");
    expect(e.seen).toEqual([]);
  });
  it("301s plain-http audio too", async () => {
    const res = await worker.fetch(new Request("http://parallaxskylab.com/audio/a.mp3", { headers: { Range: "bytes=0-1" } }), env());
    expect(res.status).toBe(301);
    expect(res.headers.get("Location")).toBe("https://parallaxskylab.com/audio/a.mp3");
  });
  it("passes https page requests straight to the assets, unchanged", async () => {
    const e = env();
    const res = await worker.fetch(new Request("https://parallaxskylab.com/privacy"), e);
    expect(res.status).toBe(200);
    expect(res.headers.get("X-From")).toBe("assets");
    expect(await res.text()).toBe("<html>page</html>");
    expect(e.seen).toEqual(["https://parallaxskylab.com/privacy"]);
  });
});

describe("audio response headers", () => {
  it("carries HSTS on streamed, ranged and error-free responses", async () => {
    const e = {
      ASSETS: { async fetch() { return new Response(new Uint8Array(100), { status: 200, headers: { "Content-Type": "audio/mpeg", "Content-Length": "100" } }); } },
    };
    const whole = await worker.fetch(new Request("https://x/audio/a.mp3"), e);
    expect(whole.headers.get("Strict-Transport-Security")).toContain("max-age=");
    const part = await worker.fetch(new Request("https://x/audio/a.mp3", { headers: { Range: "bytes=0-9" } }), e);
    expect(part.status).toBe(206);
    expect(part.headers.get("Strict-Transport-Security")).toContain("max-age=");
  });
  it("streams a whole-file request without buffering it into a different length", async () => {
    const e = { ASSETS: { async fetch() { return new Response(new Uint8Array(100), { status: 200, headers: { "Content-Type": "audio/mpeg" } }); } } };
    const res = await worker.fetch(new Request("https://x/audio/a.mp3"), e);
    expect(res.status).toBe(200);
    expect((await res.arrayBuffer()).byteLength).toBe(100);
  });
});
