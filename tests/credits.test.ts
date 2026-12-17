import { describe, expect, it } from "vitest";
import { PROJECT_CREDIT, STUDIO_CREDIT, SUPPORT_URL, supportHref } from "../src/app/credits";

describe("credits and the Support the project slot", () => {
  it("names Kyle as the maker, above the studio line", () => {
    expect(PROJECT_CREDIT).toBe("A project by Kyle Davis");
    expect(STUDIO_CREDIT).toBe("A Serious Goose Media app");
  });
  it("the support link is off until Kyle confirms a platform", () => {
    expect(SUPPORT_URL).toBeNull();
    expect(supportHref(SUPPORT_URL)).toBeNull();
  });
  it("only an https address can ever switch it on", () => {
    expect(supportHref("https://example.org/kyle")).toBe("https://example.org/kyle");
    for (const bad of ["http://example.org", "javascript:alert(1)", "data:text/html,x", "mailto:a@b.c", "not a url", "", null]) expect(supportHref(bad as string | null)).toBeNull();
  });
});
