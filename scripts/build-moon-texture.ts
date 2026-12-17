// Fetches the Moon colour map for Demo 3 and writes public/moon/moon-color.jpg plus its credit record public/moon/moon-color.json.
//   node --dns-result-order=ipv4first --network-family-autoselection-attempt-timeout=500 scripts/build-moon-texture.ts
// Source: NASA Scientific Visualization Studio, "CGI Moon Kit" (SVS 4720), file lroc_color_poles_1k.jpg (1024x512, equirectangular, centred on 0 deg
// longitude). The file is used as it is (no resize or recolour); only metadata segments are removed.
// Licence: this page carries no licence sentence of its own, only a link to NASA's Media Usage Guidelines. Those say NASA content is generally not
// subject to copyright in the United States, may be used for educational or informational purposes (personal web pages included), and that NASA
// should be acknowledged. We do not write "public domain". The page names the visualizer and scientist, and we credit them with the SVS.
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { stripJpegMetadata } from "./strip-jpeg-metadata.ts";

const FILE_URL = "https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004700/a004720/lroc_color_poles_1k.jpg";
const PAGE = "https://science.nasa.gov/svs/cgi-moon-kit/";
const GUIDELINES = "https://www.nasa.gov/nasa-brand-center/images-and-media/";
const OUT = new URL("../public/moon/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const res = await fetch(FILE_URL, { headers: { "user-agent": "ParallaxBuild/0.1 (personal project; github.com/mossjr/parallax)" } });
if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`);
const original = Buffer.from(await res.arrayBuffer());
const cleaned = stripJpegMetadata(original);
writeFileSync(`${OUT}moon-color.jpg`, cleaned);
const bytes = statSync(`${OUT}moon-color.jpg`).size;
if (bytes > 500 * 1024) throw new Error(`texture is ${bytes} bytes, over 500 KB`);

// width and height from the JPEG start-of-frame marker
const b = readFileSync(`${OUT}moon-color.jpg`);
let i = 2;
let width = 0;
let height = 0;
while (i + 9 < b.length) {
  const marker = b[i + 1]!;
  if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
    height = (b[i + 5]! << 8) | b[i + 6]!;
    width = (b[i + 7]! << 8) | b[i + 8]!;
    break;
  }
  i += 2 + ((b[i + 2]! << 8) | b[i + 3]!);
}
const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
writeFileSync(
  `${OUT}moon-color.json`,
  JSON.stringify(
    {
      file: "moon-color.jpg",
      width,
      height,
      bytes,
      projection: "equirectangular, centred on 0 degrees longitude",
      title: "CGI Moon Kit, colour map (lroc_color_poles_1k.jpg)",
      credit: "NASA's Scientific Visualization Studio",
      creditLine: "NASA's Scientific Visualization Studio, CGI Moon Kit (SVS 4720). Visualizer: Ernie Wright (USRA). Scientist: Noah Petro (NASA/GSFC). Data: Lunar Reconnaissance Orbiter Camera (LROC) wide-angle mosaic, Arizona State University; LOLA laser altimeter albedo for the polar fill.",
      sourceUrl: PAGE,
      fileUrl: FILE_URL,
      licence: "NASA content is generally not subject to copyright in the United States (NASA Images and Media Usage Guidelines).",
      licenceUrl: GUIDELINES,
      verifiedOn: today,
      modifications: `None to the picture. Metadata segments removed (${original.length - cleaned.length} bytes). Served as ${bytes} bytes, ${width}x${height}.`,
      note: "The page says this map is optimised for aesthetics, not science. Latitudes beyond 70 degrees were filled from a lower-resolution laser albedo map (over 20% of the pixels, about 6% of the surface). Not for scientific use. Personal, non-commercial site; NASA acknowledged; no logos; no implied endorsement. A commercial use would need its own review.",
    },
    null,
    2,
  ) + "\n",
);
console.log(`moon-color.jpg: ${width}x${height}, ${bytes} bytes (original ${original.length})`);
