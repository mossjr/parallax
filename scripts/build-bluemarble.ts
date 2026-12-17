// Builds public/earth/blue-marble.jpg (the "Satellite" map style) from NASA's Blue Marble: Next Generation with Topography and
// Bathymetry, July 2004 (5400x2700 equirectangular). Downloads it, resamples to 4096x2048 with macOS `sips`, re-encodes until it is
// about 1 MB, strips metadata, and writes public/earth/blue-marble.json with the credit and licence wording the Credits view shows.
//   node --dns-result-order=ipv4first --network-family-autoselection-attempt-timeout=500 scripts/build-bluemarble.ts
// The licence text is NASA's own Media Usage Guidelines. It does NOT say "public domain": it says NASA content is generally not
// subject to copyright in the United States, may be used for educational or informational purposes including personal web pages, and
// should be acknowledged. Commercial use needs its own check (see the JSON's `note`).
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { stripJpegMetadata } from "./strip-jpeg-metadata.ts";

const SOURCE = "https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/july/world.topo.bathy.200407.3x5400x2700.jpg";
const PAGE = "https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/";
const GUIDELINES = "https://www.nasa.gov/nasa-brand-center/images-and-media/";
const OUT = new URL("../public/earth/", import.meta.url).pathname;
const TARGET_BYTES = 1_100_000;
const MAX_BYTES = 1_500_000;

mkdirSync(OUT, { recursive: true });
const raw = `${OUT}blue-marble.raw.jpg`;
const out = `${OUT}blue-marble.jpg`;
const res = await fetch(SOURCE, { headers: { "user-agent": "ParallaxBuild/0.1 (personal project; github.com/mossjr/parallax)" } });
if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`);
writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
const originalBytes = statSync(raw).size;

let quality = 80;
let size = Infinity;
for (; quality >= 40 && size > TARGET_BYTES; quality -= 5) {
  execFileSync("sips", ["--resampleWidth", "4096", "-s", "format", "jpeg", "-s", "formatOptions", String(quality), raw, "--out", out], { stdio: "ignore" });
  writeFileSync(out, stripJpegMetadata(readFileSync(out)));
  size = statSync(out).size;
}
rmSync(raw);
if (size > MAX_BYTES) throw new Error(`still ${size} bytes`);
const dims = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", out]).toString();
const width = Number(/pixelWidth: (\d+)/.exec(dims)![1]);
const height = Number(/pixelHeight: (\d+)/.exec(dims)![1]);
const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

const record = {
  file: "blue-marble.jpg",
  width,
  height,
  bytes: size,
  projection: "equirectangular, 180W to 180E, 90N to 90S",
  title: "Blue Marble: Next Generation with Topography and Bathymetry, July 2004",
  credit: "NASA Earth Observatory",
  creditLine: "Blue Marble: Next Generation, NASA Earth Observatory (July 2004, with topography and bathymetry)",
  sourceUrl: PAGE,
  fileUrl: SOURCE,
  licence: "NASA content is generally not subject to copyright in the United States (NASA Images and Media Usage Guidelines).",
  licenceUrl: GUIDELINES,
  verifiedOn: today,
  modifications: `Resampled from 5400x2700 (${Math.round(originalBytes / 1024)} KB) to ${width}x${height} and recompressed as JPEG (quality ${quality + 5}, ${Math.round(size / 1024)} KB). Metadata removed. Colours unchanged.`,
  note: "Used on a personal, non-commercial site with NASA acknowledged and no implied endorsement. The NASA logo and insignia are not in this file. A commercial use would need its own review against the guidelines.",
};
writeFileSync(`${OUT}blue-marble.json`, JSON.stringify(record, null, 2) + "\n");
console.log(`${out}: ${width}x${height}, ${Math.round(size / 1024)} KB, quality ${quality + 5}`);
