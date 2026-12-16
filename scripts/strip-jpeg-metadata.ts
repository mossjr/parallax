// Removes personal and camera metadata from JPEGs: EXIF/XMP (APP1), Photoshop/IPTC (APP13), comments, and every other application
// segment except JFIF (APP0) and the ICC colour profile (APP2), which are needed to show the picture correctly.
// Pure byte work, no image library, so the pixels are untouched and nothing is re-compressed.
//   node scripts/strip-jpeg-metadata.ts public/photos/a.jpg [...]      (rewrites the files in place)
import { readFileSync, writeFileSync } from "node:fs";

const KEEP = new Set([0xe0, 0xe2]); // APP0 (JFIF), APP2 (ICC_PROFILE)

/** The segments of `jpeg` that are not metadata, concatenated back into a valid JPEG. Throws if it is not a JPEG. */
export function stripJpegMetadata(jpeg: Uint8Array): Uint8Array {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error("not a JPEG");
  const out: number[][] = [[0xff, 0xd8]];
  let i = 2;
  while (i < jpeg.length) {
    if (jpeg[i] !== 0xff) throw new Error(`bad marker at byte ${i}`);
    const marker = jpeg[i + 1]!;
    if (marker === 0xda) {
      // start of scan: everything from here (entropy-coded data and the end marker) is copied as is
      out.push(Array.from(jpeg.subarray(i)));
      break;
    }
    const length = (jpeg[i + 2]! << 8) | jpeg[i + 3]!;
    const segment = Array.from(jpeg.subarray(i, i + 2 + length));
    const isApp = marker >= 0xe0 && marker <= 0xef;
    if (!isApp && marker !== 0xfe) out.push(segment); // tables and frame header stay
    else if (KEEP.has(marker)) out.push(segment);
    i += 2 + length;
  }
  return Uint8Array.from(out.flat());
}

/** Names of the metadata segments present, for the CI check. */
export function metadataSegments(jpeg: Uint8Array): string[] {
  const found: string[] = [];
  let i = 2;
  while (i < jpeg.length && jpeg[i] === 0xff && jpeg[i + 1] !== 0xda) {
    const marker = jpeg[i + 1]!;
    if (((marker >= 0xe1 && marker <= 0xef && marker !== 0xe2) || marker === 0xfe)) found.push(`0x${marker.toString(16)}`);
    i += 2 + ((jpeg[i + 2]! << 8) | jpeg[i + 3]!);
  }
  return found;
}

if (process.argv[1]?.endsWith("strip-jpeg-metadata.ts")) {
  for (const file of process.argv.slice(2)) {
    const before = readFileSync(file);
    const after = stripJpegMetadata(before);
    writeFileSync(file, after);
    console.log(`${file}: ${before.length} -> ${after.length} bytes`);
  }
}
