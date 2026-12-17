import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { METHODS_HREF, METHODS_LABEL, PROJECT_CREDIT, STUDIO_CREDIT, SUPPORT_URL, supportHref } from "../src/app/credits";

describe("credits and the Support the project slot", () => {
  it("names Kyle as the maker, above the studio line", () => {
    expect(PROJECT_CREDIT).toBe("A project by Kyle Davis");
    expect(STUDIO_CREDIT).toBe("A Serious Goose Media app");
  });
  it("the support link goes to Kyle's Ko-fi page, over https", () => {
    expect(SUPPORT_URL).toBe("https://ko-fi.com/P7N42CKKVI");
    expect(supportHref(SUPPORT_URL)).toBe("https://ko-fi.com/P7N42CKKVI");
    expect(supportHref(null)).toBeNull();
  });
  it("Ko-fi's widget script and its hosts are never loaded; the privacy page says so", () => {
    for (const f of ["index.html", "public/_headers", "src/app/credits.ts", "src/app/shell.ts", "src/main.ts"]) {
      const text = readFileSync(f, "utf8");
      expect(text, f).not.toMatch(/storage\.ko-fi\.com|ko-fi\.com\/widget|kofiwidget|<script[^>]+ko-fi/i);
    }
    expect(readFileSync("public/_headers", "utf8")).not.toMatch(/ko-fi/i);
    expect(readFileSync("public/privacy.html", "utf8")).toMatch(/Nothing is loaded from Ko-fi until you click/);
  });
  it("only an https address can ever switch it on", () => {
    expect(supportHref("https://example.org/kyle")).toBe("https://example.org/kyle");
    for (const bad of ["http://example.org", "javascript:alert(1)", "data:text/html,x", "mailto:a@b.c", "not a url", "", null]) expect(supportHref(bad as string | null)).toBeNull();
  });
});

describe("Methods and sources links", () => {
  it("point at the static page as a plain link", () => {
    expect(METHODS_HREF).toBe("/methods");
    expect(METHODS_LABEL).toBe("Methods and sources");
  });
  it("are on the title screen, in Credits and in every demo's panel footer", () => {
    const shell = readFileSync("src/app/shell.ts", "utf8");
    expect(shell).toMatch(/begin, about, methodsButton\(\)/);
    expect(shell).toMatch(/methodsLink\(\), " · ", safeLocal\("privacy\.html"/);
    expect(shell).toMatch(/new Panel\(entry\.meta\.title, panelFooterExtras\(\)\)/);
    expect(readFileSync("src/ui/settingsSheet.ts", "utf8")).toMatch(/el\("div", \{ class: "st-foot" \}, reset, methodsLink\(\), done\)/);
  });
});
