import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { PhotoRecord } from "../contracts/core";
import { selectPhotos } from "./photos";

const photos = JSON.parse(readFileSync(new URL("../../public/photos/photos.json", import.meta.url), "utf8")) as PhotoRecord[];
const ids = (list: PhotoRecord[]) => list.map((p) => p.id);
const HB = { lat: -25.2876, lon: 152.7694 };

describe("the shipped manifest", () => {
  it("has 6 star-trail photos (north, south and equatorial) and 3 sunsets", () => {
    const trails = photos.filter((p) => p.demo === "star-trails");
    expect(trails.length).toBe(6);
    expect(new Set(trails.map((p) => p.kind))).toEqual(new Set(["trails-north", "trails-south", "trails-equator"]));
    expect(photos.filter((p) => p.demo === "sunrise-sunset").length).toBe(3);
  });
  it("every record is credited: author, an acceptable licence, https file-page URLs, a check date, and a note of changes", () => {
    for (const p of photos) {
      expect(p.author.length, p.id).toBeGreaterThan(2);
      expect(p.licence, p.id).toMatch(/^(CC BY(-SA)? [0-9.]+|CC0|Public domain)/);
      expect(p.licence, p.id).not.toMatch(/NC|ND/);
      expect(p.licenceUrl, p.id).toMatch(p.licence === "Public domain" && !/nasa/i.test(p.author) ? /^https:\/\/(creativecommons\.org\/|commons\.wikimedia\.org\/wiki\/File:|www\.nasa\.gov\/nasa-brand-center\/images-and-media\/)/ : /^https:\/\/(creativecommons\.org\/|www\.nasa\.gov\/nasa-brand-center\/images-and-media\/)/); // a NASA photograph has no CC page: NASA's media guidelines; another public-domain file (a U.S. government work) is licensed by the tag on its own Commons file page
      expect(p.sourceUrl, p.id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(p.verifiedOn, p.id).toMatch(/^2026-12-\d\d$/);
      expect(p.modifications, p.id).toMatch(/Resized/);
      expect(p.file, p.id).toMatch(/^[a-z0-9-]+\.jpg$/);
    }
  });
  it("captions describe; they do not argue (neutral wording)", () => {
    for (const p of photos) expect(p.caption, p.id).not.toMatch(/\b(flat|hoax|proves?|debunk|fake|conspiracy|lie)\b/i);
  });
});

describe("selectPhotos", () => {
  it("a southern observer (Hervey Bay) gets a southern-hemisphere trail photo first, then the equatorial ones, and the northern ones last", () => {
    const list = selectPhotos(photos, "star-trails", HB);
    expect(list.length).toBe(6);
    expect(list[0]!.kind).toBe("trails-south");
    expect(list[0]!.lat!).toBeLessThan(0);
    expect(list.slice(0, 2).every((p) => p.kind === "trails-south")).toBe(true);
    expect(list.slice(2, 4).every((p) => p.kind === "trails-equator")).toBe(true);
    expect(list.slice(4).every((p) => p.kind === "trails-north")).toBe(true);
  });
  it("closest latitude wins inside the group: Atacama (23.5 S) before New Zealand (39 S) for Hervey Bay (25 S)", () => {
    const list = ids(selectPhotos(photos, "star-trails", HB));
    expect(list.indexOf("trails-atacama-south-pole")).toBeLessThan(list.indexOf("trails-crux-taranaki"));
  });
  it("a northern observer gets a northern photo first; London gets the 45 N one, Honolulu the Maunakea one", () => {
    expect(selectPhotos(photos, "star-trails", { lat: 51.5, lon: -0.12 })[0]!.id).toBe("trails-polaris-45n");
    expect(selectPhotos(photos, "star-trails", { lat: 21.3, lon: -157.9 })[0]!.id).toBe("trails-maunakea-polaris");
    expect(selectPhotos(photos, "star-trails", { lat: 51.5, lon: -0.12 }).at(-1)!.kind).toBe("trails-south");
  });
  it("an equatorial observer gets the equatorial photos first (within 10 degrees of the equator counts)", () => {
    for (const lat of [0, 5, -9.9]) expect(selectPhotos(photos, "star-trails", { lat, lon: 30 })[0]!.kind).toBe("trails-equator");
    expect(selectPhotos(photos, "star-trails", { lat: 12, lon: 30 })[0]!.kind).not.toBe("trails-south");
  });
  it("the poles still return something sensible (no NaN ordering)", () => {
    expect(selectPhotos(photos, "star-trails", { lat: 90, lon: 0 })[0]!.kind).toBe("trails-north");
    expect(selectPhotos(photos, "star-trails", { lat: -90, lon: 0 })[0]!.kind).toBe("trails-south");
  });
  it("facing breaks ties between photos at about the same latitude", () => {
    const a: PhotoRecord = { ...photos[0]!, id: "a", kind: "trails-south", lat: -30, facingAzDeg: 180 };
    const b: PhotoRecord = { ...photos[0]!, id: "b", kind: "trails-south", lat: -31, facingAzDeg: 90 };
    expect(ids(selectPhotos([a, b], "star-trails", { lat: -30.5, lon: 0 }, 100))).toEqual(["b", "a"]);
    expect(ids(selectPhotos([a, b], "star-trails", { lat: -30.5, lon: 0 }, 175))).toEqual(["a", "b"]);
    expect(ids(selectPhotos([a, b], "star-trails", { lat: -30.5, lon: 0 }))).toEqual(["a", "b"]); // no facing: closest latitude, then id
  });
  it("sunset photos for the other demo; Hervey Bay's own sunsets come first for Hervey Bay", () => {
    const list = selectPhotos(photos, "sunrise-sunset", HB);
    expect(list.length).toBe(3);
    expect(list.every((p) => p.demo === "sunrise-sunset")).toBe(true);
    expect(list[0]!.place).toMatch(/Hervey Bay|Urangan/);
    expect(selectPhotos(photos, "star-trails", HB).every((p) => p.demo === "star-trails")).toBe(true);
  });
  it("photos without a latitude go last, an empty list gives an empty list, and the input is not mutated", () => {
    const noLat: PhotoRecord = { ...photos[0]!, id: "nolat", kind: "trails-south", lat: undefined, lon: undefined };
    const copy = [noLat, ...photos];
    const before = ids(copy);
    expect(selectPhotos(copy, "star-trails", HB).at(-1)!.id).toBe("nolat");
    expect(ids(copy)).toEqual(before);
    expect(selectPhotos([], "star-trails", HB)).toEqual([]);
  });
});

describe("Moon photos (Demo 3)", () => {
  const moon = photos.filter((p) => p.demo === "moon-face");
  it("there are 4: two from the southern hemisphere, two from the northern, no composites; each states its place and, where the page gives a time, takenAtUtc", () => {
    expect(moon.map((p) => p.kind).sort()).toEqual(["moon-north", "moon-north", "moon-south", "moon-south"]);
    for (const p of moon) {
      expect(p.lat, p.id).toBeDefined();
      expect(p.lon, p.id).toBeDefined();
      expect(p.place, p.id).toBeTruthy();
      expect(p.licence, p.id).toMatch(/^(CC BY(-SA)? [0-9.]+|CC0)$/);
      expect(p.modifications, p.id).toMatch(/metadata/i);
      expect(p.caption, p.id).not.toMatch(/\b(composite|collage|montage|flipped|mirrored|rotated)\b/i);
      if (p.kind === "moon-south") expect(p.lat!, p.id).toBeLessThan(0);
      if (p.kind === "moon-north") expect(p.lat!, p.id).toBeGreaterThan(0);
    }
    expect(moon.filter((p) => p.takenAtUtc).map((p) => p.id).sort()).toEqual(["moon-nz-2009", "moon-nz-2013", "moon-sussex-2025"]);
    for (const p of moon) if (p.takenAtUtc) expect(p.takenAtUtc).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    expect(moon.find((p) => p.id === "moon-nz-2009")!.takenAtUtc).toBe("2009-08-02T08:47:00Z");
  });
  it("a southern observer gets a southern Moon photo first, a northern observer a northern one, in both directions", () => {
    expect(selectPhotos(photos, "moon-face", HB)[0]!.kind).toBe("moon-south");
    expect(selectPhotos(photos, "moon-face", { lat: -33.87, lon: 151.21 })[0]!.kind).toBe("moon-south");
    expect(selectPhotos(photos, "moon-face", { lat: 51.5, lon: -0.12 })[0]!.id).toBe("moon-sussex-2025");
    expect(selectPhotos(photos, "moon-face", { lat: 51.5, lon: -0.12 }).at(-1)!.kind).toBe("moon-south");
    expect(selectPhotos(photos, "moon-face", HB).every((p) => p.demo === "moon-face")).toBe(true);
    expect(selectPhotos(photos, "moon-face", { lat: 0, lon: 0 }).length).toBe(4);
  });
  it("a moon-equator photo is treated as equatorial whatever its latitude, like the trails ones", () => {
    const eq: PhotoRecord = { ...moon[0]!, id: "eq", kind: "moon-equator", lat: 8 };
    const south: PhotoRecord = { ...moon[0]!, id: "s", kind: "moon-south", lat: -30 };
    const north: PhotoRecord = { ...moon[0]!, id: "n", kind: "moon-north", lat: 30 };
    expect(ids(selectPhotos([north, south, eq], "moon-face", { lat: 2, lon: 0 }))[0]).toBe("eq");
  });
});
