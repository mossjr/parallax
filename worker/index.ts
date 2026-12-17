// Parallax Worker: static assets plus one job. Workers static assets answer every request with the whole file (200, no
// Accept-Ranges), and Safari/iOS will not play an <audio> element without byte ranges (206). The soundtrack streams
// through an <audio> element, so /audio/* runs through this Worker, which slices the file itself. Everything else is
// served straight from the assets binding (run_worker_first is only "/audio/*"), with the headers from public/_headers.
// No secrets, no data, no D1/R2/KV.

export interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export interface RangeResult {
  status: 200 | 206 | 416;
  start: number;
  end: number;
}

/** The byte range a Range header asks for, against a body of `size` bytes (single ranges only; anything else is the whole body). */
export function resolveRange(header: string | null, size: number): RangeResult {
  const whole: RangeResult = { status: 200, start: 0, end: size - 1 };
  if (!header) return whole;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return whole;
  let start: number;
  let end: number;
  if (m[1] === "") {
    const suffix = Number(m[2]);
    if (suffix === 0) return { status: 416, start: 0, end: 0 };
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start >= size || start > end) return { status: 416, start: 0, end: 0 };
  return { status: 206, start, end };
}

const COMMON = {
  "Accept-Ranges": "bytes",
  "Cache-Control": "public, max-age=86400",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Strict-Transport-Security": "max-age=15552000",
  "X-Robots-Tag": "noindex, nofollow",
};

/** Where an insecure (http) request should go: the same address over https. Null when the request is already https, or is local development. */
export function httpsRedirectTarget(url: URL): string | null {
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]";
  return url.protocol === "http:" && !local ? `https://${url.host}${url.pathname}${url.search}` : null;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    // The Worker also runs first for the page entry points ("/", /privacy, /terms), so a plain-http visit is sent to https.
    const secure = httpsRedirectTarget(url);
    if (secure) return new Response(null, { status: 301, headers: { Location: secure, "Cache-Control": "public, max-age=300" } });
    // Anything that is not audio is served by the assets binding unchanged (headers from public/_headers included).
    if (!url.pathname.startsWith("/audio/")) return env.ASSETS.fetch(request);
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("method not allowed", { status: 405 });
    // Whole-file requests (no Range header) are streamed straight through: no buffering, almost no CPU.
    if (!request.headers.has("Range")) {
      const whole = await env.ASSETS.fetch(new Request(request.url, { method: request.method }));
      if (whole.status !== 200) return whole;
      const h = new Headers(whole.headers);
      for (const [k, v] of Object.entries(COMMON)) h.set(k, v);
      return new Response(request.method === "HEAD" ? null : whole.body, { status: 200, headers: h });
    }
    // Fetch the whole file from the assets binding (without the Range header: assets would ignore it anyway).
    const asset = await env.ASSETS.fetch(new Request(request.url, { method: "GET" }));
    if (asset.status !== 200) return asset;
    const body = await asset.arrayBuffer();
    const size = body.byteLength;
    const type = asset.headers.get("Content-Type") ?? "application/octet-stream";
    const r = resolveRange(request.headers.get("Range"), size);
    if (r.status === 416) {
      return new Response(null, { status: 416, headers: { ...COMMON, "Content-Type": type, "Content-Range": `bytes */${size}` } });
    }
    const slice = r.status === 206 ? body.slice(r.start, r.end + 1) : body;
    const headers: Record<string, string> = { ...COMMON, "Content-Type": type, "Content-Length": String(slice.byteLength) };
    if (r.status === 206) headers["Content-Range"] = `bytes ${r.start}-${r.end}/${size}`;
    return new Response(request.method === "HEAD" ? null : slice, { status: r.status, headers });
  },
};
