// Prints everything a Commons file page says about one file, so a manifest record can be written from the page and not from memory.
//   node --dns-result-order=ipv4first scripts/commons-fetch.ts "File:Star trails and windpump.jpg" [--download out.jpg --width 1400]
// --download saves a resized thumbnail rendition made by Commons (a derivative of the original; the manifest records that).
import { writeFileSync } from "node:fs";

const UA = "ParallaxPhotoSearch/0.1 (personal project; contact via github.com/mossjr/parallax)";
const title = process.argv[2];
if (!title) throw new Error('usage: node scripts/commons-fetch.ts "File:Name.jpg" [--download out.jpg --width 1400]');
const flag = (n: string) => {
  const i = process.argv.indexOf(n);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const width = Number(flag("--width") ?? 1400);

const api = (params: Record<string, string>) => `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ format: "json", formatversion: "2", origin: "*", ...params })}`;
const get = async (url: string) => (await fetch(url, { headers: { "user-agent": UA } })).json() as Promise<any>;
const strip = (s: unknown) => String(s ?? "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/\s+/g, " ").trim();

const data = await get(api({ action: "query", titles: title, prop: "imageinfo|categories|info", iiprop: "extmetadata|size|mime|url|timestamp|sha1", iiurlwidth: String(width), cllimit: "50", inprop: "url" }));
const page = data.query.pages[0];
if (page.missing) throw new Error("file not found");
const ii = page.imageinfo[0];
const m = ii.extmetadata ?? {};
const g = (k: string) => strip(m[k]?.value);
const out = {
  title: page.title,
  filePage: page.fullurl,
  original: { url: ii.url, width: ii.width, height: ii.height, mime: ii.mime, sha1: ii.sha1 },
  thumb: { url: ii.thumburl, width: ii.thumbwidth, height: ii.thumbheight },
  licence: { short: g("LicenseShortName"), long: g("License"), url: m.LicenseUrl?.value, usageTerms: g("UsageTerms"), attributionRequired: g("AttributionRequired"), copyrighted: g("Copyrighted"), restrictions: g("Restrictions"), nonFree: g("NonFree") },
  artist: g("Artist"),
  credit: g("Credit"),
  dateTimeOriginal: g("DateTimeOriginal"),
  gps: { lat: g("GPSLatitude"), lon: g("GPSLongitude") },
  description: g("ImageDescription"),
  objectName: g("ObjectName"),
  categories: (page.categories ?? []).map((c: { title: string }) => c.title.replace("Category:", "")).filter((c: string) => !/^(Files|Self-published|CC-|Media|Pages|Uploaded|Quality|Valued|Featured)/i.test(c)),
};
console.log(JSON.stringify(out, null, 1));

const dl = flag("--download");
if (dl) {
  const res = await fetch(ii.thumburl, { headers: { "user-agent": UA } });
  if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`);
  writeFileSync(dl, Buffer.from(await res.arrayBuffer()));
  console.log(`saved ${dl}`);
}
