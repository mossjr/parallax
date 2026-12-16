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
      expect(p.licenceUrl, p.id).toMatch(/^https:\/\/creativecommons\.org\//);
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
