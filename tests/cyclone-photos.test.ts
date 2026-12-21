// Demo 8's satellite photographs: the manifest records agree with the storm presets and the file pages' own words, and scripts/check-credits.ts (plain node) agrees with src.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { PhotoRecord } from "../src/contracts/core";
import { STORMS, stormSeed, stormSpin } from "../src/core/cyclone-storms";
import { cyclonePhotos } from "../src/demos/cyclones/gallery";

const photos = JSON.parse(readFileSync(new URL("../public/photos/photos.json", import.meta.url), "utf8")) as PhotoRecord[];
const mine = cyclonePhotos(photos);

describe("the cyclone photographs", () => {
  it("there is one for each of the four presets, in the presets' order, public domain, with an author and a Commons file page", () => {
    expect(mine.map((p) => p.cyclone!.stormId)).toEqual(STORMS.map((s) => s.id));
    for (const p of mine) {
      expect(p.licence, p.id).toBe("Public domain");
      expect(p.author.length, p.id).toBeGreaterThan(2);
      expect(p.sourceUrl, p.id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(p.licenceUrl, p.id).toMatch(/^https:\/\//);
      expect(p.kind).toBe("cyclone-satellite");
      expect(p.modifications).toMatch(/Resized .* metadata .*removed/);
    }
  });
  it("the hemisphere and the spin in each record are the storm's recorded ones, and the caption says them", () => {
    for (const p of mine) {
      const s = STORMS.find((x) => x.id === p.cyclone!.stormId)!;
      expect(p.cyclone!.spin).toBe(stormSpin(s));
      expect(p.cyclone!.hemisphere).toBe(stormSeed(s).lat > 0 ? "north" : "south");
      expect(p.caption).toContain(p.cyclone!.hemisphere === "north" ? "Northern Hemisphere" : "Southern Hemisphere");
      expect(p.caption).toContain(p.cyclone!.spin);
      expect(p.cyclone!.taken).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(p.caption.toLowerCase()).not.toMatch(/\b(proves?|hoax|fake|debunk\w*|impossible)\b/);
    }
  });
  it("each photo's date lies within its storm's track (the file page's date is the day the storm was imaged)", () => {
    for (const p of mine) {
      const s = STORMS.find((x) => x.id === p.cyclone!.stormId)!;
      const t0 = Date.parse(s.track[0]!.t) - 864e5, t1 = Date.parse(s.track[s.track.length - 1]!.t) + 864e5;
      const d = Date.parse(`${p.cyclone!.taken}T12:00:00Z`);
      expect(d, p.id).toBeGreaterThan(t0);
      expect(d, p.id).toBeLessThan(t1);
    }
  });
  it("the storm list in scripts/check-credits.ts is the preset list in src/core/cyclone-storms.ts", () => {
    const src = readFileSync(new URL("../scripts/check-credits.ts", import.meta.url), "utf8");
    for (const s of STORMS) {
      const hemi = stormSeed(s).lat > 0 ? "north" : "south";
      expect(src, s.id).toContain(`${s.id}: { hemisphere: "${hemi}", spin: "${stormSpin(s)}" }`);
    }
    expect([...src.matchAll(/^  (\w+): \{ hemisphere:/gm)].map((m) => m[1])).toEqual(STORMS.map((s) => s.id));
  });
});
