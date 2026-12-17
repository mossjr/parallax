// Demo 5 photographs by object: every objectId is one of the ten, a stated setup is only what the file page states, the card orders the selected object's photos first,
// and the prediction for a photo uses the object it shows. Reads the real manifest.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { PhotoRecord } from "../src/contracts/core";
import { HORIZON_OBJECTS, objectById } from "../src/core/horizon-objects";
import { parsePhotos } from "../src/app/shell";
import { DEFAULT_CONTROLS, horizonPhotos, photoPrediction, photosForObject } from "../src/demos/over-the-horizon/model";

const manifest = JSON.parse(readFileSync(new URL("../public/photos/photos.json", import.meta.url), "utf8")) as PhotoRecord[];
const photos = horizonPhotos(manifest);
const ids = new Set(HORIZON_OBJECTS.map((o) => o.id));

describe("Over the horizon photographs by object", () => {
  it("there are 11, each licensed CC BY, CC BY-SA or CC0, each with an author and a Commons file page", () => {
    expect(photos).toHaveLength(11);
    for (const p of photos) {
      expect(p.licence, p.id).toMatch(/^(CC BY(-SA)? [0-9.]+|CC0)$/);
      expect(p.author.length, p.id).toBeGreaterThan(1);
      expect(p.sourceUrl, p.id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(p.licenceUrl, p.id).toMatch(/^https:\/\//);
    }
  });
  it("every objectId is one of the ten objects, and the list in scripts/check-credits.ts is the same ten", () => {
    for (const p of photos) if (p.objectId !== undefined) expect(ids.has(p.objectId), p.id).toBe(true);
    const src = readFileSync(new URL("../scripts/check-credits.ts", import.meta.url), "utf8");
    const listed = /HORIZON_OBJECT_IDS = new Set\(\[([^\]]*)\]/.exec(src)![1]!.split(",").map((x) => x.trim().replace(/"/g, ""));
    expect(new Set(listed)).toEqual(ids);
  });
  it("covers the Chicago, Toronto, container-ship, sailboat and wind-turbine objects; says nothing for the five with no photograph", () => {
    const has = (o: string): number => photos.filter((p) => p.objectId === o).length;
    expect(has("willis")).toBe(2);
    expect(has("cntower")).toBe(3);
    expect(has("container")).toBe(1);
    expect(has("sailboat")).toBe(2);
    expect(has("turbine")).toBe(2);
    for (const o of ["person", "pole", "buoy", "lighthouse", "cruise"]) expect(has(o), `no photograph of ${o}: none found, none substituted`).toBe(0);
  });
  it("a stated setup is only what the file page states: 51 km for the CN Tower, 2.5 km for Scroby Sands, nothing for the rest; no eye height anywhere", () => {
    const h = (id: string): PhotoRecord["horizon"] => photos.find((p) => p.id === id)!.horizon;
    expect(h("horizon-toronto-port-dalhousie")).toEqual({ distanceKm: 51, targetLabel: "CN Tower" });
    expect(h("horizon-turbines-scroby")).toMatchObject({ distanceKm: 2.5, targetHeightM: 100 });
    for (const id of ["horizon-toronto-olcott", "horizon-container-north-sea", "horizon-sailboats-sarnia", "horizon-sailboats-shore", "horizon-turbines-skegness"]) expect(h(id), id).toBeUndefined();
    for (const p of photos) expect(p.horizon?.eyeHeightM, p.id).toBeUndefined();
  });
  it("a photo with a stated setup says in its caption that the file page states it; no caption argues", () => {
    for (const p of photos) {
      if (p.horizon) expect(p.caption, p.id).toMatch(/file page|photographer/i);
      expect(p.caption, p.id).not.toMatch(/\b(proves?|debunk|hoax|fake|impossible)\b/i);
    }
  });
});

describe("the app loads them", () => {
  it("parsePhotos keeps every Over the horizon record in the real manifest, with its objectId and setup (it used to drop the whole demo, so the card was empty)", () => {
    const kept = horizonPhotos(parsePhotos(manifest));
    expect(kept.map((p) => p.id)).toEqual(photos.map((p) => p.id));
    expect(kept.find((p) => p.id === "horizon-toronto-port-dalhousie")).toMatchObject({ objectId: "cntower", horizon: { distanceKm: 51 } });
    expect(parsePhotos(manifest)).toHaveLength(manifest.length);
  });
});

describe("the card's order and predictions", () => {
  it("the selected object's photographs come first, then the others in manifest order; the count is what was selected", () => {
    const g = photosForObject(photos, "cntower");
    expect(g.count).toBe(3);
    expect(g.ordered).toHaveLength(photos.length);
    expect(g.ordered.slice(0, 3).every((p) => p.objectId === "cntower")).toBe(true);
    expect(g.ordered[0]!.id).toBe("horizon-toronto-port-dalhousie"); // the one with a stated distance leads
    expect(g.ordered.slice(3).every((p) => p.objectId !== "cntower")).toBe(true);
    expect(new Set(g.ordered.map((p) => p.id)).size).toBe(photos.length);
    const none = photosForObject(photos, "person");
    expect(none.count).toBe(0);
    expect(none.ordered.map((p) => p.id)).toEqual(photos.map((p) => p.id));
  });
  it("the CN Tower photograph predicts for the CN Tower (553.33 m from its base) at the stated 51 km, with the eye height said to be the user's", () => {
    const p = photos.find((x) => x.id === "horizon-toronto-port-dalhousie")!;
    const pr = photoPrediction(p, DEFAULT_CONTROLS, "km")!;
    expect(pr).not.toBeNull();
    expect(pr.targetHeightM).toBe(objectById("cntower")!.heightM);
    expect(pr.setup).toContain("51");
    expect(pr.assumed.join(" ")).toMatch(/eye height not stated/);
    expect(pr.assumed.join(" ")).toMatch(/CN Tower/);
    expect(pr.globe.hiddenM).toBeGreaterThan(0);
    expect(pr.flat.hiddenM).toBe(0);
  });
  it("the Scroby Sands photograph predicts nothing hidden at 2.5 km for either model, using the file page's 100 m", () => {
    const p = photos.find((x) => x.id === "horizon-turbines-scroby")!;
    const pr = photoPrediction(p, DEFAULT_CONTROLS, "km")!;
    expect(pr.targetHeightM).toBe(100);
    expect(pr.globe.hiddenM).toBe(0);
    expect(pr.flat.hiddenM).toBe(0);
    expect(pr.assumed.join(" ")).not.toMatch(/target height/);
  });
  it("a photograph with no stated distance gets no prediction", () => {
    for (const id of ["horizon-container-north-sea", "horizon-toronto-olcott", "horizon-sailboats-sarnia"]) expect(photoPrediction(photos.find((x) => x.id === id)!, DEFAULT_CONTROLS, "km"), id).toBeNull();
  });
});
