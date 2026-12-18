// Makes the 720 px wide copy of each "View from here" photo for the corner gallery (the full file stays for the enlarged view),
// strips its metadata, and records it in photos.json as scale.thumbFile / thumbWidth / thumbHeight. Safe to run again.
//   node scripts/make-scale-thumbs.ts        (run it after scripts/build-photos.ts rewrites a scale photo)
import { execFileSync } from "node:child_process";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { stripJpegMetadata } from "./strip-jpeg-metadata.ts";

const OUT = new URL("../public/photos/", import.meta.url).pathname;
const WIDTH = 720;
const MAX_BYTES = 200 * 1024;
type Rec = { id: string; demo: string; file: string; scale?: Record<string, unknown> };
const manifest = JSON.parse(readFileSync(`${OUT}photos.json`, "utf8")) as Rec[];

for (const r of manifest) {
  if (r.demo !== "scale" || !r.scale) continue;
  const thumb = r.file.replace(/\.jpg$/, "-720.jpg");
  let quality = 78;
  let size = Infinity;
  for (let attempt = 0; attempt < 8 && size > MAX_BYTES; attempt++, quality -= 6) {
    execFileSync("sips", ["--resampleWidth", String(WIDTH), "-s", "format", "jpeg", "-s", "formatOptions", String(quality), `${OUT}${r.file}`, "--out", `${OUT}${thumb}`], { stdio: "ignore" });
    size = statSync(`${OUT}${thumb}`).size;
  }
  writeFileSync(`${OUT}${thumb}`, stripJpegMetadata(readFileSync(`${OUT}${thumb}`)));
  size = statSync(`${OUT}${thumb}`).size;
  if (size > MAX_BYTES) throw new Error(`${thumb}: over 200 KB`);
  const dims = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", `${OUT}${thumb}`]).toString();
  const w = Number(/pixelWidth: (\d+)/.exec(dims)![1]);
  const h = Number(/pixelHeight: (\d+)/.exec(dims)![1]);
  r.scale = { ...r.scale, thumbFile: thumb, thumbWidth: w, thumbHeight: h };
  console.log(`${thumb}: ${w}x${h}, ${Math.round(size / 1024)} KB`);
}
writeFileSync(`${OUT}photos.json`, JSON.stringify(manifest, null, 2) + "\n");
