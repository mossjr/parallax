import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// parallaxskylab.com is the one address. Search engines are kept out (noindex, robots Disallow) until round 2 passes QA and Kyle says go.
const APEX = "https://parallaxskylab.com";
const read = (p: string): string => readFileSync(p, "utf8");
const attr = (html: string, re: RegExp): string | null => re.exec(html)?.[1] ?? null;

describe("canonical address", () => {
  const home = read("index.html");
  it("the home page names the apex as canonical and as og:url", () => {
    expect(attr(home, /<link rel="canonical" href="([^"]+)"/)).toBe(`${APEX}/`);
    expect(attr(home, /<meta property="og:url" content="([^"]+)"/)).toBe(`${APEX}/`);
  });
  it("the static pages point at their own apex address", () => {
    expect(attr(read("public/privacy.html"), /<link rel="canonical" href="([^"]+)"/)).toBe(`${APEX}/privacy`);
    expect(attr(read("public/terms.html"), /<link rel="canonical" href="([^"]+)"/)).toBe(`${APEX}/terms`);
  });
  it("indexing is still off everywhere", () => {
    for (const f of ["index.html", "public/404.html", "public/privacy.html", "public/terms.html"]) expect(read(f)).toMatch(/<meta name="robots" content="noindex, nofollow"/);
    expect(read("public/robots.txt")).toMatch(/Disallow: \/\s*$/m);
    expect(read("public/_headers")).toMatch(/X-Robots-Tag: noindex/);
  });
  it("no page still points at the workers.dev address", () => {
    for (const f of ["index.html", "public/404.html", "public/privacy.html", "public/terms.html"]) expect(read(f)).not.toMatch(/workers\.dev/);
  });
});
