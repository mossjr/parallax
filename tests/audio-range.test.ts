import { describe, expect, it } from "vitest";
import worker, { resolveRange } from "../worker/index";

describe("resolveRange", () => {
  it("returns the whole body with no header, a bad header or multiple ranges", () => {
    expect(resolveRange(null, 100)).toEqual({ status: 200, start: 0, end: 99 });
    expect(resolveRange("items=0-1", 100).status).toBe(200);
    expect(resolveRange("bytes=0-1,5-9", 100).status).toBe(200);
    expect(resolveRange("bytes=-", 100).status).toBe(200);
  });
  it("handles start-end, open-ended and suffix ranges", () => {
    expect(resolveRange("bytes=0-1", 100)).toEqual({ status: 206, start: 0, end: 1 });
    expect(resolveRange("bytes=10-", 100)).toEqual({ status: 206, start: 10, end: 99 });
    expect(resolveRange("bytes=-20", 100)).toEqual({ status: 206, start: 80, end: 99 });
    expect(resolveRange("bytes=90-5000", 100)).toEqual({ status: 206, start: 90, end: 99 });
  });
  it("answers 416 for ranges past the end or reversed", () => {
    expect(resolveRange("bytes=100-", 100).status).toBe(416);
    expect(resolveRange("bytes=50-10", 100).status).toBe(416);
    expect(resolveRange("bytes=-0", 100).status).toBe(416);
  });
});

function env(status = 200) {
  const bytes = new Uint8Array(100).map((_, i) => i);
  return {
    ASSETS: {
      async fetch(req: Request) {
        // Like Workers static assets: the Range header is ignored.
        expect(req.headers.get("Range")).toBeNull();
        return status === 200
          ? new Response(bytes, { status: 200, headers: { "Content-Type": "audio/mpeg", "Content-Length": "100" } })
          : new Response("nope", { status });
      },
    },
  };
}

describe("audio worker", () => {
  it("serves a 206 slice with the right headers and bytes", async () => {
    const res = await worker.fetch(new Request("https://x/audio/a.mp3", { headers: { Range: "bytes=10-19" } }), env());
    expect(res.status).toBe(206);
    expect(res.headers.get("Content-Range")).toBe("bytes 10-19/100");
    expect(res.headers.get("Accept-Ranges")).toBe("bytes");
    expect(res.headers.get("Content-Type")).toBe("audio/mpeg");
    expect(res.headers.get("Content-Length")).toBe("10");
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  });
  it("serves 200 with Accept-Ranges when there is no Range header, and a cache header", async () => {
    const res = await worker.fetch(new Request("https://x/audio/a.mp3"), env());
    expect(res.status).toBe(200);
    expect(res.headers.get("Accept-Ranges")).toBe("bytes");
    expect(res.headers.get("Cache-Control")).toContain("max-age");
    expect((await res.arrayBuffer()).byteLength).toBe(100);
  });
  it("answers 416 with Content-Range */size past the end", async () => {
    const res = await worker.fetch(new Request("https://x/audio/a.mp3", { headers: { Range: "bytes=500-" } }), env());
    expect(res.status).toBe(416);
    expect(res.headers.get("Content-Range")).toBe("bytes */100");
  });
  it("passes a missing file through as 404 and refuses other methods", async () => {
    expect((await worker.fetch(new Request("https://x/audio/none.mp3"), env(404))).status).toBe(404);
    expect((await worker.fetch(new Request("https://x/audio/a.mp3", { method: "POST" }), env())).status).toBe(405);
  });
  it("HEAD has no body but the right length", async () => {
    const res = await worker.fetch(new Request("https://x/audio/a.mp3", { method: "HEAD" }), env());
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Length")).toBe("100");
    expect(await res.text()).toBe("");
  });
});
