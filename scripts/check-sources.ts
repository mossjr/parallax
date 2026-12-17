// Live check of every source link and every quote on the "Methods & sources" page.
//   npx vite-node scripts/check-sources.ts            (add --no-quotes to only check the links)
// For each source: does the URL answer (HTTP status)? For each claim with a quote: is that exact quote on the page (whitespace and curly quotes ignored)?
// Some hosts refuse scripts (Cloudflare 403 on sacred-texts.com, 403 on airportia.com): those are reported as "blocked" and need a person with a browser; they are not failures here.
// Needs the network. Not part of the unit tests, which must work offline. Exit code 1 if a link is dead (404/410/5xx/timeout) or a quote is missing from a page we could read.
import { CLAIMS, SOURCES, SOURCE_ENTRIES, SOURCE_ENTRY_NOT_SCRIPTABLE } from "../src/core/sources";

const UA = "Mozilla/5.0 (compatible; parallax-source-check/1.0; +https://github.com/mossjr/parallax)";
const TIMEOUT_MS = 25_000;
const checkQuotes = !process.argv.includes("--no-quotes");

interface Fetched {
  status: number | "error";
  text: string;
  error?: string;
}
const cache = new Map<string, Promise<Fetched>>();

function get(url: string): Promise<Fetched> {
  let p = cache.get(url);
  if (!p) {
    p = (async (): Promise<Fetched> => {
      try {
        const r = await fetch(url, { headers: { "user-agent": UA, accept: "text/html,application/pdf,*/*" }, redirect: "follow", signal: AbortSignal.timeout(TIMEOUT_MS) });
        const type = r.headers.get("content-type") ?? "";
        const text = /pdf|octet|image/.test(type) ? "" : await r.text();
        return { status: r.status, text };
      } catch (e) {
        return { status: "error", text: "", error: e instanceof Error ? e.message : String(e) };
      }
    })();
    cache.set(url, p);
  }
  return p;
}

const norm = (s: string): string =>
  s
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/?span[^>]*>/gi, "")
    .replace(/<sup>([\s\S]*?)<\/sup>/gi, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/&deg;/g, "\u00b0")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;|&#34;/g, '"')
    .replace(/&#39;|&rsquo;|&lsquo;/g, "'")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\s+/g, " ")
    .toLowerCase();

const blocked = (f: Fetched): boolean => f.status === 403 || f.status === 401 || f.status === 429 || (f.text.length < 20_000 && /attention required|just a moment|enable cookies/i.test(f.text));

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>): Promise<void> {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) await fn(items[i++]!); }));
}

let dead = 0;
let missing = 0;
const lines: string[] = [];

await pool([...SOURCES], 4, async (s) => {
  const f = await get(s.url);
  const verdict = f.status === "error" ? `ERROR ${f.error}` : blocked(f) ? `blocked (${f.status})` : f.status >= 200 && f.status < 400 ? "ok" : `DEAD (${f.status})`;
  if (verdict.startsWith("DEAD") || verdict.startsWith("ERROR")) dead++;
  lines.push(`link  ${verdict.padEnd(14)} ${s.id.padEnd(18)} ${s.url}`);
});

if (checkQuotes) {
  await pool([...CLAIMS.filter((c) => c.quote)], 4, async (c) => {
    const url = c.url ?? SOURCES.find((s) => s.id === c.sourceIds[0])!.url;
    const f = await get(url);
    if (c.scriptCheck === false) {
      lines.push(`quote ${"unchecked".padEnd(14)} ${c.id.padEnd(30)} (page is built by JavaScript; read in a browser-based reader)`);
      return;
    }
    if (f.status === "error" || blocked(f) || f.text === "") {
      lines.push(`quote ${"unchecked".padEnd(14)} ${c.id.padEnd(30)} (${f.status === "error" ? f.error : `HTTP ${f.status}, page not readable by script`})`);
      return;
    }
    const found = norm(f.text).includes(norm(c.quote!));
    if (!found) missing++;
    lines.push(`quote ${(found ? "found" : "MISSING").padEnd(14)} ${c.id.padEnd(30)} ${url}`);
  });
}

// The register the Methods page reads (SOURCE_ENTRIES): every URL answers, every quote is on its page.
const entryList = Object.values(SOURCE_ENTRIES);
await pool(entryList, 4, async (e) => {
  const f = await get(e.url);
  const verdict = f.status === "error" ? `ERROR ${f.error}` : blocked(f) ? `blocked (${f.status})` : f.status >= 200 && f.status < 400 ? "ok" : `DEAD (${f.status})`;
  if (verdict.startsWith("DEAD") || verdict.startsWith("ERROR")) dead++;
  lines.push(`entry ${verdict.padEnd(14)} ${e.id.padEnd(28)} ${e.url}`);
  if (!checkQuotes || !e.quote) return;
  if (SOURCE_ENTRY_NOT_SCRIPTABLE.has(e.id) || f.status === "error" || blocked(f) || f.text === "") {
    lines.push(`equote unchecked      ${e.id.padEnd(28)} (read by hand, or the page is not readable by script)`);
    return;
  }
  const found = norm(f.text).includes(norm(e.quote));
  if (!found) missing++;
  lines.push(`equote ${(found ? "found" : "MISSING").padEnd(13)} ${e.id.padEnd(28)} ${e.url}`);
});

lines.sort();
console.log(lines.join("\n"));
console.log(`\n${SOURCES.length} sources, ${CLAIMS.length} claims (${CLAIMS.filter((c) => c.quote).length} with quotes). Dead links: ${dead}. Quotes missing from a readable page: ${missing}.`);
process.exit(dead || missing ? 1 : 0);
