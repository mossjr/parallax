// CI check (ARCHITECTURE 8): every file in public/photos/ has a manifest entry with every field, every entry has a file, no file is over 200 KB,
// licences are on the allowed list, URLs point at Commons / NASA / ESO file pages, and dimensions match the real file.
//   node scripts/check-credits.ts
import { readdirSync, readFileSync, statSync } from "node:fs";
import { metadataSegments } from "./strip-jpeg-metadata.ts";
import { LUNAR_ECLIPSES } from "../src/core/eclipses.ts";

// The four storm presets of src/core/cyclone-storms.ts: id, hemisphere of the recorded track and the recorded spin (tests/cyclone-photos.test.ts checks this list against the source, because this script runs under plain node and cannot import src).
const STORMS: Record<string, { hemisphere: string; spin: string }> = {
  katrina: { hemisphere: "north", spin: "counter-clockwise" },
  haiyan: { hemisphere: "north", spin: "counter-clockwise" },
  yasi: { hemisphere: "south", spin: "clockwise" },
  catarina: { hemisphere: "south", spin: "clockwise" },
};
const stormById = (id: unknown): { hemisphere: string; spin: string } | undefined => (typeof id === "string" ? STORMS[id] : undefined);

const dir = new URL("../public/photos/", import.meta.url).pathname;
const manifest = JSON.parse(readFileSync(`${dir}photos.json`, "utf8")) as Record<string, unknown>[];
/** Width and height from the JPEG's start-of-frame marker (no image library, so this runs in CI on any OS). */
function jpegSize(b: Uint8Array): { w: number; h: number } | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1]!;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { h: (b[i + 5]! << 8) | b[i + 6]!, w: (b[i + 7]! << 8) | b[i + 8]! };
    i += 2 + ((b[i + 2]! << 8) | b[i + 3]!);
  }
  return null;
}

const problems: string[] = [];
const bad = (id: string, msg: string) => problems.push(`${id}: ${msg}`);

const REQUIRED = ["id", "demo", "kind", "file", "width", "height", "caption", "author", "licence", "licenceUrl", "sourceUrl", "verifiedOn", "modifications"];
const DEMOS = new Set(["star-trails", "sunrise-sunset", "moon-face", "over-the-horizon", "lunar-eclipse", "scale", "cyclones"]);
const KINDS = new Set(["trails-north", "trails-south", "trails-equator", "sunset", "sunrise", "moon-north", "moon-south", "moon-equator", "hull-down", "skyline-across-water", "sail-away-series", "object-at-distance", "eclipse-sequence", "scale-view", "cyclone-satellite"]);
// The ten ids of src/core/horizon-objects.ts (tests/horizon-photos.test.ts checks this list against the source).
const HORIZON_OBJECT_IDS = new Set(["person", "pole", "buoy", "sailboat", "lighthouse", "container", "cruise", "turbine", "willis", "cntower"]);
// The step ids of src/core/scale.ts (tests/scale-photos.test.ts checks this list against the source).
const SCALE_STEP_IDS = new Set(["person", "car", "bus", "statue", "tree", "eiffel", "burj", "everest", "airliner", "trench", "concorde", "jump", "karman", "iss", "us", "earth-moon", "earth-moon-distance"]);
const ALLOWED_LICENCE = /^(CC BY(-SA)? [0-9.]+|CC0( 1\.0)?|Public domain( \(NASA\))?)$/;
const SOURCE_HOSTS = ["commons.wikimedia.org", "www.nasa.gov", "images.nasa.gov", "www.eso.org"];

const seen = new Set<string>();
for (const r of manifest) {
  const id = String(r.id ?? "(no id)");
  for (const k of REQUIRED) if (typeof r[k] !== (k === "width" || k === "height" ? "number" : "string") || r[k] === "") bad(id, `missing or wrong type: ${k}`);
  if (seen.has(id)) bad(id, "duplicate id");
  seen.add(id);
  if (!DEMOS.has(String(r.demo))) bad(id, `unknown demo ${String(r.demo)}`);
  if (!KINDS.has(String(r.kind))) bad(id, `unknown kind ${String(r.kind)}`);
  if (!ALLOWED_LICENCE.test(String(r.licence))) bad(id, `licence not on the allowed list: ${String(r.licence)}`);
  for (const k of ["licenceUrl", "sourceUrl"] as const) {
    try {
      const u = new URL(String(r[k]));
      if (u.protocol !== "https:") bad(id, `${k} must be https`);
      if (k === "sourceUrl" && !SOURCE_HOSTS.includes(u.hostname)) bad(id, `sourceUrl host not allowed: ${u.hostname}`);
      if (k === "sourceUrl" && u.hostname === "commons.wikimedia.org" && !u.pathname.startsWith("/wiki/File:")) bad(id, "sourceUrl is not a file page");
      if (k === "licenceUrl" && !["creativecommons.org", "commons.wikimedia.org", "www.nasa.gov"].includes(u.hostname)) bad(id, `licenceUrl host unexpected: ${u.hostname}`);
    } catch {
      bad(id, `${k} is not a URL`);
    }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.verifiedOn))) bad(id, "verifiedOn must be YYYY-MM-DD");
  if (/^CC BY/.test(String(r.licence)) && !/Resized|Cropped/.test(String(r.modifications))) bad(id, "CC BY needs a note of changes");
  if (r.lat !== undefined && (typeof r.lat !== "number" || Math.abs(r.lat) > 90)) bad(id, "lat out of range");
  if (r.lon !== undefined && (typeof r.lon !== "number" || Math.abs(r.lon) > 180)) bad(id, "lon out of range");
  if (r.facingAzDeg !== undefined && (typeof r.facingAzDeg !== "number" || r.facingAzDeg < 0 || r.facingAzDeg >= 360)) bad(id, "facingAzDeg out of range");
  if (String(r.demo) === "moon-face") {
    if (!String(r.kind).startsWith("moon-")) bad(id, "a moon-face photo needs a moon-* kind");
    if (r.lat === undefined || r.lon === undefined) bad(id, "a moon photo needs lat and lon (the hemisphere claim)");
    if (r.takenAtUtc !== undefined && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(String(r.takenAtUtc))) bad(id, "takenAtUtc must be ISO 8601 UTC");
    // the hemisphere in the kind must match the latitude (equatorial photos are free)
    if (r.kind === "moon-north" && Number(r.lat) <= 0) bad(id, "moon-north but lat is not north");
    if (r.kind === "moon-south" && Number(r.lat) >= 0) bad(id, "moon-south but lat is not south");
    if (r.moonRollDeg !== undefined && (typeof r.moonRollDeg !== "number" || r.moonRollDeg < -180 || r.moonRollDeg > 180)) bad(id, "moonRollDeg out of range");
  } else if (r.takenAtUtc !== undefined || r.moonRollDeg !== undefined) bad(id, "takenAtUtc and moonRollDeg are for moon photos only");
  if (String(r.demo) === "over-the-horizon") {
    if (!["hull-down", "skyline-across-water", "sail-away-series", "object-at-distance"].includes(String(r.kind))) bad(id, "an over-the-horizon photo needs a hull-down, skyline-across-water, sail-away-series or object-at-distance kind");
    if (r.objectId !== undefined && !HORIZON_OBJECT_IDS.has(String(r.objectId))) bad(id, `objectId ${String(r.objectId)} is not one of the ten horizon objects`);
    const hz = r.horizon as Record<string, unknown> | undefined;
    // only the fields the page states are filled: every number must be positive and the keys known; the caption must say where it comes from
    for (const [k, v] of Object.entries(hz ?? {})) {
      if (!["eyeHeightM", "distanceKm", "targetLabel", "targetHeightM", "lensFocalMm"].includes(k)) bad(id, `unknown horizon field ${k}`);
      if (k !== "targetLabel" && !(typeof v === "number" && v > 0)) bad(id, `horizon.${k} must be a positive number`);
    }
    if (hz && !/file page|photographer/i.test(String(r.caption))) bad(id, "a photo with a horizon setup must say in its caption that the file page or photographer states it");
  } else if (r.horizon !== undefined || r.objectId !== undefined) bad(id, "horizon setups and objectId are for over-the-horizon photos only");
  if (String(r.demo) === "lunar-eclipse") {
    if (String(r.kind) !== "eclipse-sequence") bad(id, "a lunar-eclipse photo needs the eclipse-sequence kind");
    if (!LUNAR_ECLIPSES.some((e) => e.id === r.eclipseId)) bad(id, `eclipseId ${String(r.eclipseId)} is not an eclipse in src/core/eclipses.ts`);
    if (typeof r.lat !== "number" || typeof r.lon !== "number" || !r.place) bad(id, "a lunar-eclipse photo needs place, lat and lon (where the photographer stood)");
    if (!/file page|photographer/i.test(String(r.caption))) bad(id, "the caption must say that the file page or photographer states the eclipse, place and sequence");
  } else if (r.eclipseId !== undefined) bad(id, "eclipseId is for lunar-eclipse photos only");
  if (String(r.demo) === "cyclones") {
    if (String(r.kind) !== "cyclone-satellite") bad(id, "a cyclones photo needs the cyclone-satellite kind");
    const cy = r.cyclone as Record<string, unknown> | undefined;
    const storm = stormById(cy?.stormId);
    if (!cy || !storm) bad(id, `cyclone.stormId ${String(cy?.stormId)} is not a storm in src/core/cyclone-storms.ts`);
    else {
      if (cy.spin !== storm.spin) bad(id, `cyclone.spin ${String(cy.spin)} differs from the recorded spin for ${String(cy.stormId)} (${storm.spin})`);
      if (cy.hemisphere !== storm.hemisphere) bad(id, `cyclone.hemisphere ${String(cy.hemisphere)} differs from the storm's (${storm.hemisphere})`);
    }
    for (const k of Object.keys(cy ?? {})) if (!["stormId", "hemisphere", "spin", "instrument", "taken"].includes(k)) bad(id, `unknown cyclone field ${k}`);
  } else if (r.cyclone !== undefined) bad(id, "cyclone info is for cyclones photos only");
  if (String(r.demo) === "scale") {
    if (String(r.kind) !== "scale-view") bad(id, "a scale photo needs the scale-view kind");
    const sc = r.scale as Record<string, unknown> | undefined;
    if (!sc || !SCALE_STEP_IDS.has(String(sc.stepId))) bad(id, `scale.stepId ${String(sc?.stepId)} is not a step in src/core/scale.ts`);
    // only what the file page or photographer states: known keys, positive numbers, and the caption has to say where the number comes from
    for (const [k, v] of Object.entries(sc ?? {})) {
      if (!["stepId", "viewFromM", "depthM", "viewFromStated", "lensFocalMm", "fovDeg", "looking", "title", "description", "alt", "taken", "thumbFile", "thumbWidth", "thumbHeight"].includes(k)) bad(id, `unknown scale field ${k}`);
      if (["viewFromM", "depthM", "lensFocalMm", "fovDeg"].includes(k) && !(typeof v === "number" && v > 0)) bad(id, `scale.${k} must be a positive number`);
      if (["viewFromStated", "looking", "title", "description", "alt", "taken", "thumbFile"].includes(k) && !(typeof v === "string" && v.length > 0)) bad(id, `scale.${k} must be text`);
      if (["thumbWidth", "thumbHeight"].includes(k) && !(typeof v === "number" && Number.isInteger(v) && v > 0)) bad(id, `scale.${k} must be a whole number`);
    }
    // the gallery needs these on every photo (Aditya's gallery design): title, one-line description, alt text, when and where, and the 640-720 px copy
    for (const k of ["title", "description", "alt", "taken", "thumbFile"]) if (!sc?.[k]) bad(id, `a scale photo needs scale.${k}`);
    if (typeof sc?.thumbFile === "string") {
      if (!/^[a-z0-9-]+\.jpg$/.test(sc.thumbFile) || sc.thumbFile === r.file) bad(id, `odd scale.thumbFile ${sc.thumbFile}`);
      try {
        const tp = `${dir}${sc.thumbFile}`;
        if (statSync(tp).size > 200 * 1024) bad(id, `${sc.thumbFile} is over 200 KB`);
        const td = jpegSize(readFileSync(tp));
        if (!td) bad(id, `${sc.thumbFile} is not a readable JPEG`);
        else {
          if (td.w < 640 || td.w > 720) bad(id, `${sc.thumbFile} is ${td.w} px wide, not 640-720`);
          if (td.w !== sc.thumbWidth || td.h !== sc.thumbHeight) bad(id, `manifest says thumb ${String(sc.thumbWidth)}x${String(sc.thumbHeight)}, file is ${td.w}x${td.h}`);
          if (metadataSegments(readFileSync(tp)).length) bad(id, `${sc.thumbFile} still carries metadata segments`);
        }
      } catch {
        bad(id, `thumb ${sc.thumbFile} is missing`);
      }
    }
    if ((sc?.viewFromM !== undefined || sc?.depthM !== undefined) && !sc.viewFromStated) bad(id, "scale.viewFromM needs viewFromStated: the source's own words");
    if ((sc?.viewFromM !== undefined || sc?.depthM !== undefined || sc?.lensFocalMm !== undefined || sc?.fovDeg !== undefined) && !/file page|photographer|source/i.test(String(r.caption))) bad(id, "a photo with a stated height or lens must say in its caption that the file page or photographer states it");
    if (r.horizon !== undefined || r.objectId !== undefined || r.eclipseId !== undefined || r.takenAtUtc !== undefined) bad(id, "a scale photo carries no horizon setup, objectId, eclipseId or time");
  } else if (r.scale !== undefined) bad(id, "scale info is for scale photos only");
  if (/\b(flat earth|globe earth|hoax|proves?|debunk|fake)\b/i.test(String(r.caption))) bad(id, "caption is not neutral");
  const file = String(r.file);
  if (!/^[a-z0-9-]+\.(jpg|webp)$/.test(file)) {
    bad(id, `odd file name ${file}`);
    continue;
  }
  try {
    const size = statSync(`${dir}${file}`).size;
    if (size > 200 * 1024) bad(id, `${file} is ${Math.round(size / 1024)} KB, over 200 KB`);
    if (file.endsWith(".jpg")) {
      const dims = jpegSize(readFileSync(`${dir}${file}`));
      if (!dims) bad(id, `${file} is not a readable JPEG`);
      else if (dims.w !== r.width || dims.h !== r.height) bad(id, `manifest says ${String(r.width)}x${String(r.height)}, file is ${dims.w}x${dims.h}`);
      const meta = metadataSegments(readFileSync(`${dir}${file}`));
      if (meta.length) bad(id, `${file} still carries metadata segments ${meta.join(",")} (run scripts/strip-jpeg-metadata.ts)`);
    }
  } catch {
    bad(id, `file ${file} is missing`);
  }
}
const files = readdirSync(dir).filter((f) => f !== "photos.json");
const thumbOf = new Set(manifest.map((r) => (r.scale as { thumbFile?: string } | undefined)?.thumbFile).filter(Boolean));
for (const f of files) if (!manifest.some((r) => r.file === f) && !thumbOf.has(f)) bad(f, "file has no manifest entry (credit missing)");

// The Satellite map style: public/earth/blue-marble.jpg with its credit record (up to 1.5 MB, the one exception to the 200 KB image rule).
{
  const earthDir = new URL("../public/earth/", import.meta.url).pathname;
  try {
    const e = JSON.parse(readFileSync(`${earthDir}blue-marble.json`, "utf8")) as Record<string, unknown>;
    for (const k of ["file", "title", "credit", "creditLine", "sourceUrl", "licence", "licenceUrl", "verifiedOn", "modifications"]) if (typeof e[k] !== "string" || e[k] === "") bad("earth", `blue-marble.json missing ${k}`);
    if (/public domain/i.test(String(e.licence))) bad("earth", "licence text must be NASA's wording, not a public domain claim");
    const bytes = readFileSync(`${earthDir}${String(e.file)}`);
    if (bytes.length > 1_500_000) bad("earth", `${String(e.file)} is ${Math.round(bytes.length / 1024)} KB, over the 1.5 MB limit`);
    const dims = jpegSize(bytes);
    if (!dims || dims.w !== e.width || dims.h !== e.height || dims.w !== 2 * dims.h) bad("earth", "size mismatch or not 2:1 equirectangular");
    if (metadataSegments(bytes).length) bad("earth", "blue-marble.jpg still carries metadata");
  } catch {
    bad("earth", "public/earth/blue-marble.json or its image is missing or unreadable");
  }
}

// The Moon map for Demo 3: public/moon/moon-color.jpg with its credit record (500 KB at most, the R1 guard's limit for public/moon/).
{
  const moonDir = new URL("../public/moon/", import.meta.url).pathname;
  try {
    const e = JSON.parse(readFileSync(`${moonDir}moon-color.json`, "utf8")) as Record<string, unknown>;
    for (const k of ["file", "title", "credit", "creditLine", "sourceUrl", "licence", "licenceUrl", "verifiedOn", "modifications"]) if (typeof e[k] !== "string" || e[k] === "") bad("moon", `moon-color.json missing ${k}`);
    if (/public domain/i.test(String(e.licence))) bad("moon", "licence text must be NASA's wording, not a public domain claim");
    if (!/NASA's Scientific Visualization Studio/.test(String(e.credit))) bad("moon", "credit must say NASA's Scientific Visualization Studio");
    const bytes = readFileSync(`${moonDir}${String(e.file)}`);
    if (bytes.length > 500 * 1024) bad("moon", `${String(e.file)} is ${Math.round(bytes.length / 1024)} KB, over 500 KB`);
    const dims = jpegSize(bytes);
    if (!dims || dims.w !== e.width || dims.h !== e.height || dims.w !== 2 * dims.h) bad("moon", "size mismatch or not 2:1 equirectangular");
    if (metadataSegments(bytes).length) bad("moon", "moon-color.jpg still carries metadata");
  } catch {
    bad("moon", "public/moon/moon-color.json or its image is missing or unreadable");
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`credits ok: ${manifest.length} photos, ${files.length} files`);
