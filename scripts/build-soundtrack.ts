// Writes the soundtrack zip to release/ (git-ignored), for a GitHub release or to hand to someone:
//   npm run soundtrack
//
// It is the same code the site's "Download the soundtrack" button runs (src/app/soundtrack-zip.ts), so the file is byte-for-byte what the
// button saves. The zip is NOT built into dist/: Cloudflare static assets stop at 25 MiB a file and the tracks come to about 35, so the
// site makes it on click instead. No second copy of the mp3s is committed anywhere.
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { soundtrackZip, ZIP_NAME } from "../src/app/soundtrack-zip.ts";

const dir = "public/audio";
const manifest = JSON.parse(readFileSync(`${dir}/soundtrack.json`, "utf8")) as { tracks?: { title?: string; id: string; file: string }[] };
const list = manifest.tracks ?? [];
if (list.length === 0) throw new Error("no tracks in soundtrack.json");

const inputs = list.map((t) => ({ title: t.title ?? t.id, data: new Uint8Array(readFileSync(`${dir}/${t.file}`)) }));
const parts = soundtrackZip(inputs);

mkdirSync("release", { recursive: true });
const out = `release/${ZIP_NAME}`;
writeFileSync(out, Buffer.concat(parts));
console.log(`${out}: ${list.length} tracks, ${(statSync(out).size / 1e6).toFixed(1)} MB`);
