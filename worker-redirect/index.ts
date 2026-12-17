// Redirect Worker for parallaxskylab.com. It answers every request on the OLD and ALTERNATE hostnames
// (parallax.mossjr.workers.dev and www.parallaxskylab.com) with a permanent redirect to the apex, keeping path and query.
// It holds no content and no bindings. The real site is the `parallax-site` Worker on the apex (see wrangler.site.jsonc).
// Only old-link traffic reaches this Worker, so it stays far below the free plan's 100,000 invocations a day.

export const CANONICAL_HOST = "parallaxskylab.com";

export function redirectTarget(url: URL): string {
  return `https://${CANONICAL_HOST}${url.pathname}${url.search}`;
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.hostname === CANONICAL_HOST) {
      // Misrouted: this Worker must never be attached to the apex (it would redirect to itself).
      return new Response("misrouted", { status: 502, headers: { "Cache-Control": "no-store" } });
    }
    // 301 for reads; 308 keeps the method and body for anything else.
    const status = request.method === "GET" || request.method === "HEAD" ? 301 : 308;
    return new Response(null, {
      status,
      headers: {
        Location: redirectTarget(url),
        "Cache-Control": "public, max-age=300",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      },
    });
  },
};
