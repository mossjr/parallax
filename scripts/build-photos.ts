// Builds public/photos/ and photos.json from scripts/photo-list.json.
//   node --dns-result-order=ipv4first scripts/build-photos.ts
//
// For every entry it reads the Commons file page (author, licence, licence URL, dates) through the Commons API, downloads a Commons-made
// thumbnail (a resized derivative), re-encodes it as JPEG with macOS `sips` until it is <= 200 KB, and writes the manifest record.
// What we type by hand (photo-list.json) is only what the file page cannot say: our id, which demo and kind, a neutral caption, the place
// and the camera direction when the page's own description gives it. Author, licence and URLs always come from the page.
// Slow on purpose: Commons rate-limits anonymous API use, so one request per 8 seconds.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { stripJpegMetadata } from "./strip-jpeg-metadata.ts";

const UA = "ParallaxPhotoBuild/0.1 (personal project; contact via github.com/mossjr/parallax)";
const onlyPrefix = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
const OUT = new URL("../public/photos/", import.meta.url).pathname;
const MAX_BYTES = 200 * 1024;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const strip = (s: unknown) =>
  String(s ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

interface Entry {
  id: string;
  title: string;
  demo: "star-trails" | "sunrise-sunset" | "moon-face" | "over-the-horizon" | "lunar-eclipse" | "scale" | "cyclones";
  kind: "trails-north" | "trails-south" | "trails-equator" | "sunset" | "sunrise" | "moon-north" | "moon-south" | "moon-equator" | "hull-down" | "skyline-across-water" | "sail-away-series" | "object-at-distance" | "eclipse-sequence" | "scale-view" | "cyclone-satellite";
  /** Over the horizon: which of the ten objects the photo shows (src/core/horizon-objects.ts ids). */
  objectId?: string;
  /** A sense of scale: the step, and the view-from height / lens only as the file page states them. */
  cyclone?: { stormId: string; hemisphere: "north" | "south"; spin: "counter-clockwise" | "clockwise"; instrument?: string; taken?: string };
  scale?: { stepId: string; viewFromM?: number; depthM?: number; viewFromStated?: string; lensFocalMm?: number; fovDeg?: number; looking?: string };
  /** Lunar eclipse photos: the catalogue id of the eclipse (src/core/eclipses.ts). */
  eclipseId?: string;
  /** Over the horizon: the setup, only the fields the file page or the photographer states. */
  horizon?: { eyeHeightM?: number; distanceKm?: number; targetLabel?: string; targetHeightM?: number; lensFocalMm?: number };
  caption: string;
  place?: string;
  lat?: number;
  lon?: number;
  facingAzDeg?: number;
  /** Moon photos: the time the file page states, as the page writes it (checked against the page), the zone we assume for it, and the result. */
  pageTime?: string;
  takenAtLocal?: string;
  utcOffsetHours?: number;
  /** What we did to the file, beyond the resize that is always listed. */
  extraModifications?: string;
}

async function getJson(url: string, tries = 6): Promise<any> {
  for (let i = 0; i < tries; i++) {
    const res = await fetch(url, { headers: { "user-agent": UA } });
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      await sleep(15_000 * (i + 1)); // "You are making too many requests": back off
    }
  }
  throw new Error(`Commons kept refusing: ${url.slice(0, 80)}`);
}

const entries = (JSON.parse(readFileSync(new URL("./photo-list.json", import.meta.url), "utf8")) as Entry[]).filter((e) => !onlyPrefix || e.id.startsWith(onlyPrefix));
mkdirSync(OUT, { recursive: true });
const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; // local date
const records: unknown[] = [];

for (const e of entries) {
  await sleep(8_000);
  const q = new URLSearchParams({ action: "query", titles: e.title, prop: "imageinfo", iiprop: "extmetadata|size|mime|url", iiurlwidth: "1600", format: "json", formatversion: "2", origin: "*" });
  const data = await getJson(`https://commons.wikimedia.org/w/api.php?${q}`);
  const page = data.query.pages[0];
  if (page.missing || !page.imageinfo) throw new Error(`${e.id}: file page missing`);
  const ii = page.imageinfo[0];
  const m = ii.extmetadata ?? {};
  const val = (k: string) => strip(m[k]?.value);
  // Moon photos: the time we record must be the one the page states, and a flipped or composite image is refused by its own description.
  if (e.demo === "moon-face") {
    const pageText = `${val("ImageDescription")} ${val("ObjectName")} ${val("Categories")}`;
    if (/\b(flipped|mirror(ed)?|rotated|composite|double exposure|montage|collage|HDR|stack(ed)?)\b/i.test(pageText)) throw new Error(`${e.id}: the page says it is edited (${pageText.slice(0, 120)})`);
    if (e.pageTime && !val("DateTimeOriginal").includes(e.pageTime)) throw new Error(`${e.id}: page time is "${val("DateTimeOriginal")}", expected to contain "${e.pageTime}"`);
  }
  const licence = val("LicenseShortName");
  // A NASA photograph on Commons is marked "Public domain" with no licence URL: the page that states NASA's terms for its images and the credit wording is NASA's media guidelines.
  const NASA_MEDIA_URL = "https://www.nasa.gov/nasa-brand-center/images-and-media/";
  const licenceUrl: string = String(m.LicenseUrl?.value ?? "").replace(/^http:\/\//, "https://") || (/^Public domain/i.test(licence) && /PD NASA/.test(val("Categories")) ? NASA_MEDIA_URL : /^Public domain/i.test(licence) ? `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_")).replace(/%3A/g, ":").replace(/%2C/g, ",")}` : ""); // a public-domain file that is not NASA's (a U.S. government work, say): the file page itself states the tag, so it is the licence page
  // The rules in ARCHITECTURE 8: no NC, no ND, nothing unclear.
  if (!licence || /NC|ND|non-?commercial|no ?deriv|all rights|fair use/i.test(licence + " " + val("UsageTerms")) || val("NonFree") === "true") throw new Error(`${e.id}: licence not acceptable: "${licence}"`);
  if (!/^CC BY(-SA)? [0-9.]+$|^CC0|^Public domain/i.test(licence)) throw new Error(`${e.id}: unexpected licence wording "${licence}", check by hand`);
  const author = val("Artist");
  if (!author) throw new Error(`${e.id}: no author on the file page`);

  const raw = `${OUT}${e.id}.raw`;
  const res = await fetch(ii.thumburl, { headers: { "user-agent": UA } });
  if (!res.ok) throw new Error(`${e.id}: download HTTP ${res.status}`);
  writeFileSync(raw, Buffer.from(await res.arrayBuffer()));

  const file = `${e.id}.jpg`;
  const target = `${OUT}${file}`;
  let width = Math.min(1600, ii.width);
  let quality = 72;
  let size = Infinity;
  for (let attempt = 0; attempt < 12 && size > MAX_BYTES; attempt++) {
    execFileSync("sips", ["--resampleWidth", String(width), "-s", "format", "jpeg", "-s", "formatOptions", String(quality), raw, "--out", target], { stdio: "ignore" });
    size = statSync(target).size;
    if (size > MAX_BYTES) {
      if (quality > 50) quality -= 6;
      else width = Math.round(width * 0.88);
    }
  }
  rmSync(raw);
  writeFileSync(target, stripJpegMetadata(readFileSync(target))); // EXIF, XMP and IPTC out (Arjun, DECISIONS); ICC colour profile stays
  size = statSync(target).size;
  if (size > MAX_BYTES) throw new Error(`${e.id}: could not get under 200 KB`);
  const dims = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", target]).toString();
  const w = Number(/pixelWidth: (\d+)/.exec(dims)![1]);
  const h = Number(/pixelHeight: (\d+)/.exec(dims)![1]);

  records.push({
    id: e.id,
    demo: e.demo,
    kind: e.kind,
    file,
    width: w,
    height: h,
    caption: e.caption,
    ...(e.place ? { place: e.place } : {}),
    ...(e.lat !== undefined ? { lat: e.lat, lon: e.lon } : {}),
    ...(e.facingAzDeg !== undefined ? { facingAzDeg: e.facingAzDeg } : {}),
    ...(e.objectId ? { objectId: e.objectId } : {}),
    ...(e.horizon ? { horizon: e.horizon } : {}),
    ...(e.scale ? { scale: e.scale } : {}),
    ...(e.cyclone ? { cyclone: e.cyclone } : {}),
    ...(e.eclipseId ? { eclipseId: e.eclipseId } : {}),
    ...(e.takenAtLocal !== undefined && e.utcOffsetHours !== undefined ? { takenAtUtc: new Date(Date.parse(`${e.takenAtLocal}Z`) - e.utcOffsetHours * 3_600_000).toISOString().replace(".000Z", "Z") } : {}),
    author,
    licence,
    licenceUrl,
    sourceUrl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_")).replace(/%3A/g, ":").replace(/%2C/g, ",")}`,
    verifiedOn: today,
    modifications: `Resized from ${ii.width}x${ii.height} to ${w}x${h} and recompressed as JPEG (${Math.round(size / 1024)} KB). Camera metadata (EXIF, XMP, IPTC) removed.${e.extraModifications ? " " + e.extraModifications : ""} No other changes.`,
  });
  console.log(`${e.id}: ${licence}, ${w}x${h}, ${Math.round(size / 1024)} KB, by ${author.slice(0, 50)}`);
}

// With --only=<id prefix> only those entries are rebuilt and merged into the existing manifest (keeping the order: existing records first).
let finalRecords: unknown[] = records;
if (onlyPrefix) {
  const existing = existsSync(`${OUT}photos.json`) ? (JSON.parse(readFileSync(`${OUT}photos.json`, "utf8")) as { id: string }[]) : [];
  const replaced = new Set((records as { id: string }[]).map((r) => r.id));
  finalRecords = [...existing.filter((r) => !replaced.has(r.id)), ...records];
}
writeFileSync(`${OUT}photos.json`, JSON.stringify(finalRecords, null, 2) + "\n");
console.log(`wrote ${records.length} records (${finalRecords.length} in the manifest)`);
if (!existsSync(`${OUT}photos.json`)) throw new Error("manifest not written");
