// Serves dist/ with the headers from public/_headers, so the Content-Security-Policy can be checked locally before it meets Cloudflare.
// Usage: npm run build && node scripts/serve-dist.mjs [port]     (default 4180, localhost only)
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const port = Number(process.argv[2] ?? 4180);
const root = join(process.cwd(), "dist");
const headerBlock = readFileSync(join(process.cwd(), "public/_headers"), "utf8").split(/\n\s*\n/)[0] ?? "";
const headers = {};
for (const line of headerBlock.split("\n").slice(1)) {
  const m = /^\s+([\w-]+):\s*(.+)$/.exec(line);
  if (m) headers[m[1]] = m[2];
}
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json", ".mp3": "audio/mpeg" };

createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  let path = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "");
  if (path.endsWith("/")) path += "index.html";
  let file = join(root, path);
  if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) {
    file = join(root, "404.html");
    res.statusCode = 404;
  }
  res.setHeader("Content-Type", types[extname(file)] ?? "application/octet-stream");
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(readFileSync(file));
}).listen(port, "127.0.0.1", () => console.log(`dist on http://127.0.0.1:${port} with ${Object.keys(headers).length} headers from public/_headers`));
