// Demo 7 "View from here" gallery: the photographs in the real manifest, what their captions state, and what the gallery shows where there is none.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parsePhotos } from "../src/app/shell";
import type { PhotoRecord } from "../src/contracts/core";
import { SCALE_STEPS } from "../src/core/scale";
import { methods } from "../src/demos/scale/methods";
import { NO_PHOTO_TEXT, galleryFor, isScalePhoto, photosForStep, stepsWithoutPhotos, viewFacts } from "../src/core/scale-photos";

const manifest = JSON.parse(readFileSync(new URL("../public/photos/photos.json", import.meta.url), "utf8")) as PhotoRecord[];
const scalePhotos = manifest.filter(isScalePhoto);
const stepIds = SCALE_STEPS.map((s) => s.id);
const FT = 0.3048;
const MI = 1609.344;
const photo = (id: string) => scalePhotos.find((p) => p.id === id)!;

describe("the photographs", () => {
  it("there are 15, each with a unique id, a step in the list, a CC BY, CC BY-SA, CC0 or public-domain licence, an author, an https licence page and a Commons file page", () => {
    expect(scalePhotos).toHaveLength(15);
    expect(new Set(scalePhotos.map((p) => p.id)).size).toBe(15);
    for (const p of scalePhotos) {
      expect(stepIds, p.id).toContain(p.scale.stepId);
      expect(p.kind, p.id).toBe("scale-view");
      expect(p.licence, p.id).toMatch(/^(CC BY(-SA)? [0-9.]+|CC0|Public domain)$/);
      expect(p.author.length, p.id).toBeGreaterThan(1);
      expect(p.licenceUrl, p.id).toMatch(/^https:\/\//);
      expect(p.sourceUrl, p.id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(p.verifiedOn, p.id).toBe("2026-12-18");
      expect(p.file, p.id).toMatch(/^scale-[a-z0-9-]+\.jpg$/);
      expect(p.modifications, p.id).toMatch(/Resized/);
    }
  });

  it("the survivors of parsePhotos are all 15 (the allow-list in shell.ts knows the demo)", () => {
    expect(parsePhotos(manifest).filter((p) => p.demo === "scale")).toHaveLength(15);
  });

  it("the step list in scripts/check-credits.ts is the step list in src/core/scale.ts", () => {
    const src = readFileSync(new URL("../scripts/check-credits.ts", import.meta.url), "utf8");
    const listed = /SCALE_STEP_IDS = new Set\(\[([^\]]*)\]/.exec(src)![1]!.split(",").map((x) => x.trim().replace(/"/g, ""));
    expect(new Set(listed)).toEqual(new Set(stepIds));
  });

  it("a scale photo carries no prediction, overlay, horizon setup, time or lat/lon-based claim: its scale block has only stated fields", () => {
    for (const p of scalePhotos) {
      for (const k of Object.keys(p.scale)) expect(["stepId", "viewFromM", "depthM", "viewFromStated", "lensFocalMm", "fovDeg", "looking", "title", "description", "alt", "taken", "thumbFile", "thumbWidth", "thumbHeight"], `${p.id}.${k}`).toContain(k);
      expect(p.horizon, p.id).toBeUndefined();
      expect(p.objectId, p.id).toBeUndefined();
      expect(p.takenAtUtc, p.id).toBeUndefined();
      // a number given in the record is a number the caption's source states, and the caption says whose
      if (p.scale.viewFromM !== undefined || p.scale.depthM !== undefined) expect(p.caption, p.id).toMatch(/file page|photographer|NASA's caption/i);
      if (p.scale.viewFromM !== undefined || p.scale.depthM !== undefined) expect(p.scale.viewFromStated, p.id).toMatch(/\d/);
    }
  });

  it("no photograph states a lens focal length or a field of view, so none is shown (the captions say 'Lens: not stated')", () => {
    for (const p of scalePhotos) {
      expect(p.scale.lensFocalMm, p.id).toBeUndefined();
      expect(p.scale.fovDeg, p.id).toBeUndefined();
      expect(viewFacts(p).lensText, p.id).toBe("Lens: not stated");
    }
  });

  it("the stated heights are the figures on the file pages, converted exactly where the page uses feet or miles", () => {
    expect(photo("scale-person-biarritz").scale.viewFromM).toBe(1.6);
    expect(photo("scale-bus-biarritz").scale.viewFromM).toBe(4);
    expect(photo("scale-airliner-adak").scale.viewFromM).toBeCloseTo(35996.573 * FT, 1);
    expect(photo("scale-concorde-55000").scale.viewFromM).toBeCloseTo(55000 * FT, 1);
    expect(photo("scale-jump-kanchanaburi").scale.viewFromM).toBe(29394);
    expect(photo("scale-jump-stiga").scale.viewFromM).toBeCloseTo(140000 * FT, 1);
    expect(photo("scale-karman-v2-1946").scale.viewFromM).toBe(105_000);
    expect(photo("scale-iss-261mi").scale.viewFromM).toBeCloseTo(261 * MI, -1);
    expect(photo("scale-iss-258mi").scale.viewFromM).toBeCloseTo(258 * MI, -1);
    expect(photo("scale-us-suomi").scale.viewFromM).toBe(826_000);
    expect(photo("scale-earth-apollo17").scale.viewFromM).toBe(45_000_000); // NASA Earth Observatory; the file page says 29,400 km (see below)
    expect(photo("scale-moon-distance-hirise").scale.viewFromM).toBe(142_000_000_000);
    expect(photo("scale-trench-wall").scale.depthM).toBe(10_800);
    expect(photo("scale-trench-wall").scale.viewFromM).toBeUndefined();
    // the two with no stated height say so
    for (const id of ["scale-burj-sky", "scale-earth-moon-artemis"]) expect(viewFacts(photo(id)).statedM, id).toBeNull();
  });

  it("neutral wording in every caption", () => {
    for (const p of scalePhotos) expect(p.caption, p.id).not.toMatch(/\b(impossible|fake|hoax|lying|liars?|debunk\w*|proves?|obviously|flat earth)\b/i);
  });
});

describe("the gallery for a step", () => {
  it("five steps have no photograph and say so in the words of the brief; none gets a stand-in", () => {
    const none = stepsWithoutPhotos(manifest, stepIds);
    expect(none).toEqual(["car", "statue", "tree", "eiffel", "everest"]);
    for (const id of none) {
      const g = galleryFor(manifest, id);
      expect(g.empty).toBe(true);
      expect(g.photos).toEqual([]);
      expect(g.message).toBe("No openly licensed photo found yet");
    }
    expect(NO_PHOTO_TEXT).toBe("No openly licensed photo found yet");
  });

  it("the other twelve steps have one to two, in the manifest's licence, and no message", () => {
    const counts = new Map<string, number>();
    for (const p of scalePhotos) counts.set(p.scale.stepId, (counts.get(p.scale.stepId) ?? 0) + 1);
    expect([...counts.keys()].sort()).toEqual(["airliner", "burj", "bus", "concorde", "earth-moon", "earth-moon-distance", "iss", "jump", "karman", "person", "trench", "us"]);
    for (const [id, n] of counts) {
      expect(n, id).toBeGreaterThanOrEqual(1);
      expect(n, id).toBeLessThanOrEqual(3);
      expect(galleryFor(manifest, id).message, id).toBeNull();
    }
    expect(counts.get("jump")).toBe(2);
    expect(counts.get("iss")).toBe(2);
    expect(counts.get("earth-moon")).toBe(2);
  });

  it("a photograph belongs to one step; the gallery changes with the step", () => {
    const seen = new Set<string>();
    for (const id of stepIds) for (const p of photosForStep(manifest, id)) {
      expect(p.scale.stepId).toBe(id);
      expect(seen.has(p.id), p.id).toBe(false);
      seen.add(p.id);
    }
    expect(seen.size).toBe(15);
    expect(photosForStep(manifest, "person").map((p) => p.id)).toEqual(["scale-person-biarritz"]);
    expect(photosForStep(manifest, "iss").map((p) => p.id).sort()).toEqual(["scale-iss-258mi", "scale-iss-261mi"]);
    expect(photosForStep(manifest, "no-such-step")).toEqual([]);
  });

  it("within a step the photo taken nearest the step's own height comes first: the Concorde step's 55,000 ft; the ISS step's 258 mile photo (nearer 402 km than 420 km); the jump step's 42.7 km rocket before the 29.4 km balloon", () => {
    expect(photosForStep(manifest, "iss")[0]!.id).toBe("scale-iss-258mi");
    expect(photosForStep(manifest, "jump").map((p) => p.id)).toEqual(["scale-jump-stiga", "scale-jump-kanchanaburi"]);
  });

  it("the Methods block lists these photographs (its cameras row is the scale demo) and says what a caption may state", () => {
    const text = methods.cameras.text;
    expect(methods.cameras.photoDemo).toBe("scale");
    expect(text).toMatch(/where the file page or the photographer states them/);
    expect(text).toMatch(/no prediction/i);
    expect(text).toMatch(/instead of showing a stand-in/);
  });

  it("the caption facts: height in the source's words, 'not stated' where it is not, the step's size as a ratio", () => {
    const concorde = viewFacts(photo("scale-concorde-55000"));
    expect(concorde.fromText).toBe("Taken from 55,000 feet (the photographer's words)");
    expect(concorde.ratioToStep).toBeCloseTo(55000 * FT / (60000 * FT), 9);
    expect(viewFacts(photo("scale-burj-sky")).fromText).toBe("Height not stated by the source");
    expect(viewFacts(photo("scale-burj-sky")).ratioToStep).toBeNull();
    expect(viewFacts(photo("scale-trench-wall")).fromText).toBe("Taken at an estimated depth of 10,800 m (the file page's words)");
    expect(viewFacts(photo("scale-trench-wall")).ratioToStep!).toBeCloseTo(10800 / 10935, 9);
    expect(viewFacts(photo("scale-person-biarritz")).looking).toBe("a ship at the horizon over the sea");
    // a source that does state a lens would be shown
    const withLens = { ...photo("scale-person-biarritz"), scale: { ...photo("scale-person-biarritz").scale, lensFocalMm: 400 } };
    expect(viewFacts(withLens).lensText).toBe("Lens: 400 mm (stated by the source)");
    const withFov = { ...photo("scale-person-biarritz"), scale: { ...photo("scale-person-biarritz").scale, fovDeg: 8.5 } };
    expect(viewFacts(withFov).lensText).toBe("Field of view: 8.5\u00b0 (stated by the source)");
  });

  it("every photo has what the gallery design needs: title, one-line description, alt text, when and where, a 640-720 px copy that exists and a full file", () => {
    for (const p of scalePhotos) {
      const f = viewFacts(p);
      expect(f.title.length, p.id).toBeGreaterThan(8);
      expect(f.description.length, p.id).toBeGreaterThan(20);
      expect(f.description.length, p.id).toBeLessThanOrEqual(140);
      expect(f.alt.length, p.id).toBeGreaterThan(30);
      expect(f.taken, p.id).not.toBe("Date and place not stated");
      expect(f.thumbFile, p.id).not.toBe(f.fullFile);
      expect(p.scale.thumbWidth!, p.id).toBeGreaterThanOrEqual(640);
      expect(p.scale.thumbWidth!, p.id).toBeLessThanOrEqual(720);
      expect(readFileSync(new URL(`../public/photos/${f.thumbFile}`, import.meta.url)).length, p.id).toBeLessThan(200 * 1024);
      // alt text describes; it does not predict or argue
      expect(f.alt + f.description, p.id).not.toMatch(/\b(proves?|impossible|hoax|debunk|flat earth|globe earth)\b/i);
    }
  });

  it("the Apollo 17 distance: NASA's own page says about 45,000 km, the Commons file page about 29,400 km; the record uses NASA's and says the sources disagree", () => {
    const a = photo("scale-earth-apollo17");
    expect(a.scale.viewFromM).toBe(45_000_000);
    expect(a.scale.viewFromStated).toMatch(/45,000 km.*NASA Earth Observatory.*29,400 km/);
    expect(a.caption).toMatch(/disagree/);
  });

  it("the Concorde file page's date field (2018) is not given as the photo's date: the taken text says 1984, from the photographer", () => {
    const f = viewFacts(photo("scale-concorde-55000"));
    expect(f.taken).toMatch(/^1984, in the photographer's description/);
    expect(f.taken).toMatch(/2018/);
  });

  it("parsePhotos keeps one record of every demo in the real manifest (the horizon-photos bug dropped a whole demo's records), and a scale record keeps its scale block", () => {
    const demos = ["star-trails", "sunrise-sunset", "moon-face", "over-the-horizon", "lunar-eclipse", "scale"];
    for (const d of demos) {
      const one = manifest.find((r) => r.demo === d);
      expect(one, `the manifest has a ${d} photo`).toBeDefined();
      const kept = parsePhotos([one]);
      expect(kept, d).toHaveLength(1);
      expect(kept[0]!.id).toBe(one!.id);
      expect(kept[0]!.demo).toBe(d);
    }
    expect(parsePhotos(manifest)).toHaveLength(manifest.length);
    const sc = parsePhotos(manifest).filter((r) => r.demo === "scale");
    expect(sc).toHaveLength(15);
    for (const r of sc) expect(r.scale?.stepId, r.id).toBe(photo(r.id).scale.stepId);
  });
});
