import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseManifest } from "../src/app/audio";

// The real manifest Kyle supplied: one title track that loops, the rest are demo tracks played shuffled.
const raw: unknown = JSON.parse(readFileSync("public/audio/soundtrack.json", "utf8"));
const m = parseManifest(raw);

describe("public/audio/soundtrack.json", () => {
  it("parses with no track dropped", () => {
    const listed = (raw as { tracks: unknown[] }).tracks.length;
    expect(m.tracks).toHaveLength(listed);
  });
  it("has one looping title track and several demo tracks", () => {
    const title = m.tracks.filter((t) => t.scene === "title");
    const demo = m.tracks.filter((t) => t.scene === "demo");
    expect(title).toHaveLength(1);
    expect(title[0]!.loop).toBe(true);
    expect(demo.length).toBeGreaterThanOrEqual(2);
    expect(demo.every((t) => !t.loop)).toBe(true);
  });
  it("every file exists and every track carries a licence", () => {
    for (const t of m.tracks) {
      expect(existsSync(`public/audio/${t.file}`), t.file).toBe(true);
      expect(t.licence.length).toBeGreaterThan(0);
    }
  });
});
