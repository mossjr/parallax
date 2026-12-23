// Writes public/methods.html (the Methods & sources page) from the same data the app uses. Run: npx vite-node scripts/build-methods.ts
// The file is committed, and src/app/methods-render.test.ts fails if it is out of date, so a change to a methods block, the source register or
// photos.json cannot reach the site without the page being rebuilt.
import { readFileSync, writeFileSync } from "node:fs";
import { methods as flights } from "../src/demos/flights/methods.ts";
import { methods as horizon } from "../src/demos/over-the-horizon/methods.ts";
import { methods as eclipse } from "../src/demos/lunar-eclipse/methods.ts";
import { methods as scale } from "../src/demos/scale/methods.ts";
import { methods as cyclones } from "../src/demos/cyclones/methods.ts";
import { methods as flyoff } from "../src/demos/flyoff/methods.ts";
import { methods as relative } from "../src/demos/relative/methods.ts";
import { methods as moon } from "../src/demos/moon-face/methods.ts";
import { methods as stars } from "../src/demos/star-trails/methods.ts";
import { methods as sun } from "../src/demos/sunrise-sunset/methods.ts";
import { SOURCE_ENTRIES } from "../src/core/sources.ts";
import { renderMethodsPage } from "../src/app/methods-render.ts";

const photos = JSON.parse(readFileSync(new URL("../public/photos/photos.json", import.meta.url), "utf8")) as { photos?: unknown[] } | unknown[];
const html = renderMethodsPage({
  blocks: [stars, sun, moon, flights, horizon, eclipse, scale, cyclones, flyoff, relative],
  sources: SOURCE_ENTRIES,
  photos: (Array.isArray(photos) ? photos : photos.photos ?? []) as never,
});
const out = new URL("../public/methods.html", import.meta.url);
writeFileSync(out, html);
console.log(`wrote public/methods.html (${html.length} bytes)`);
