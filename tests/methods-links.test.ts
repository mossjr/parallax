// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { METHODS_HREF, METHODS_LABEL, methodsLink } from "../src/app/credits";

describe("links to the Methods & sources page (MT-1)", () => {
  it("the link goes to /methods and says Methods & sources", () => {
    const a = methodsLink();
    expect(a.getAttribute("href")).toBe("/methods");
    expect(METHODS_HREF).toBe("/methods");
    expect(a.textContent).toBe(METHODS_LABEL);
    expect(a.target).toBe("");
  });
  it("from inside the app it opens in a new tab, safely, and says so to a screen reader", () => {
    const a = methodsLink({ newTab: true });
    expect(a.target).toBe("_blank");
    expect(a.rel).toContain("noopener");
    expect(a.getAttribute("aria-label")).toMatch(/opens in a new tab/);
  });
  it("is wired into the title screen, the Credits sheet, the Settings sheet footer and each demo panel footer", () => {
    const shell = readFileSync("src/app/shell.ts", "utf8");
    expect(shell).toMatch(/title-menu"[^\n]*begin, about, methodsLink/);
    expect(shell).toMatch(/new Panel\(entry\.meta\.title, el\("span", \{ class: "foot-links" \}, methodsLink/);
    expect(shell).toMatch(/where every number comes from: ", methodsLink/);
    expect(readFileSync("src/ui/settingsSheet.ts", "utf8")).toMatch(/st-foot" \}, reset, methodsLink/);
  });
  it("the page it points at exists and is the static one", () => {
    expect(readFileSync("public/methods.html", "utf8")).toContain("<h1>Methods &amp; sources</h1>");
    expect(readFileSync("public/_headers", "utf8")).toMatch(/\/methods\n/);
  });
});
