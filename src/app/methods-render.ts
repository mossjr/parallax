// The Methods & sources page as a string of HTML, built from data only: the approach text (methods-approach.ts), each demo's MethodsBlock,
// the source register (core/sources.ts SOURCE_ENTRIES) and the credited photographs (photos.json). scripts/build-methods.ts writes it to
// public/methods.html, so the page needs no JavaScript to read and the same words reach search engines and readers. No copy lives in this file
// except labels. Every value from the data goes through esc(); URLs are used only if they are https.
import type { MethodsBlock, MethodsClaim, SourceEntry, SourceId } from "../contracts/app";
import type { PhotoRecord } from "../contracts/core";
import { DESCRIBED_ONLY, FLAT_MAPS_DISAGREEMENTS, FLAT_MAPS_ID, FLAT_MAPS_INTRO, FLAT_MAPS_MATRIX, FLAT_MAPS_ORIGIN, FLAT_MAPS_TITLE, FLAT_MAP_BLOCKS, MATRIX_STATUS_LABEL, fmRef } from "./methods-flat-maps";
import { APPROACH, BASIS_LABELS, METHODS_FEEDBACK_EMAIL, METHODS_INTRO, METHODS_LAST_REVIEWED, METHODS_SECTION_HEADINGS, METHODS_TITLE } from "./methods-approach";

export interface MethodsDemoInfo {
  /** The block's demoId. */
  id: string;
  title: string;
  /** Where "Open the demo" goes (the app's hash route). */
  href: string;
}

/** The order of the demo sections, and their names. A block whose demoId is missing here is not shown (the test catches that). */
export const METHODS_DEMOS: readonly MethodsDemoInfo[] = Object.freeze([
  { id: "star-trails", title: "Star trails", href: "/#/demo/star-trails" },
  { id: "sunrise-sunset", title: "Sunrise and sunset", href: "/#/demo/sunrise-sunset" },
  { id: "moon-face", title: "The Moon's face", href: "/#/demo/moon-face" },
  { id: "flight-paths", title: "Flight paths", href: "/#/demo/flight-paths" },
  { id: "over-the-horizon", title: "Over the horizon", href: "/#/demo/over-the-horizon" },
  { id: "lunar-eclipse", title: "The lunar eclipse", href: "/#/demo/lunar-eclipse" },
  { id: "scale", title: "A sense of scale", href: "/#/demo/scale" },
  { id: "cyclones", title: "Spinning air", href: "/#/demo/cyclones" },
  { id: "flyoff", title: "Why don't we fly off?", href: "/#/demo/flyoff" },
  { id: "relative", title: "Relative to\u2026", href: "/#/demo/relative" },
]);

export interface MethodsPageInput {
  blocks: readonly MethodsBlock[];
  sources: Readonly<Record<SourceId, SourceEntry>>;
  photos: readonly Pick<PhotoRecord, "id" | "demo" | "caption" | "author" | "licence" | "licenceUrl" | "sourceUrl" | "place">[];
}

export const SIDE_LABELS = Object.freeze({
  globe: { title: "Globe model sources", prefix: "G" },
  flat: { title: "Flat model sources", prefix: "F" },
  observation: { title: "Observations and photographs", prefix: "O" },
  tool: { title: "Data and tools", prefix: "T" },
} as const);
const SIDE_ORDER = ["globe", "flat", "observation", "tool"] as const;

export function esc(s: unknown): string {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
const safeUrl = (u: string | undefined): string | null => {
  if (!u) return null;
  try {
    return new URL(u).protocol === "https:" ? new URL(u).href : null;
  } catch {
    return null;
  }
};
const slug = (id: string): string => id.replace(/[^a-z0-9-]/gi, "-");
export const fmtNum = (n: number): string => (Number.isInteger(n) ? n.toLocaleString("en-AU") : String(Number(n.toPrecision(10))));
const fmtVal = (v: number | string): string => (typeof v === "number" ? fmtNum(v) : v);
/** "2026-12-17" as "17 December 2026" (no locale data needed, so the output is the same on every machine). */
export function longDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return `${Number(m[3])} ${months[Number(m[2]) - 1] ?? ""} ${m[1]}`;
}

/** Source labels (G1, F2, ...) in the order they are listed, so a number in the text and the list agree. */
export function sourceLabels(sources: Readonly<Record<SourceId, SourceEntry>>): Map<SourceId, string> {
  const out = new Map<SourceId, string>();
  for (const side of SIDE_ORDER) {
    let n = 0;
    for (const e of Object.values(sources).filter((s) => s.side === side).sort((a, b) => a.title.localeCompare(b.title, "en"))) out.set(e.id, `${SIDE_LABELS[side].prefix}${++n}`);
  }
  return out;
}

export function renderMethodsPage(input: MethodsPageInput): string {
  const labels = sourceLabels(input.sources);
  const demoById = new Map(METHODS_DEMOS.map((d) => [d.id, d]));
  const blocks = METHODS_DEMOS.map((d) => input.blocks.find((b) => b.demoId === d.id)).filter((b): b is MethodsBlock => !!b);
  const usedIn = new Map<SourceId, string[]>();
  const note = (id: SourceId, demoId: string): void => {
    const l = usedIn.get(id) ?? [];
    if (!l.includes(demoId)) l.push(demoId);
    usedIn.set(id, l);
  };
  const refs = (ids: readonly SourceId[] | undefined, demoId: string): string => {
    if (!ids?.length) return "";
    return ` <span class="ref">${ids
      .map((id) => {
        note(id, demoId);
        const l = labels.get(id);
        return l ? `<a href="#src-${esc(slug(id))}" aria-label="Source ${esc(l)}">${esc(l)}</a>` : `<span class="tbd">${esc(id)}?</span>`;
      })
      .join("")}</span>`;
  };
  const claims = (list: readonly MethodsClaim[], demoId: string): string => list.map((c) => `<p>${esc(c.text)}${refs(c.sources, demoId)}</p>`).join("");

  const toc = [
    ["approach", "Our approach"],
    [FLAT_MAPS_ID, FLAT_MAPS_TITLE],
    ...blocks.map((b) => [b.demoId, demoById.get(b.demoId)!.title] as const),
    ["sources", "Sources"],
    ["error", "Found an error?"],
  ] as const;
  const tocList = `<ol>${toc.map(([id, t]) => `<li><a href="#${esc(id)}">${esc(t)}</a></li>`).join("")}</ol>`;

  const approach = `<section class="md-sec" id="approach" aria-labelledby="approach-h"><h2 id="approach-h">Our approach</h2><ol class="md-approach">${APPROACH.map((a) => `<li><div><b>${esc(a.heading)}</b><span>${esc(a.text)}</span></div></li>`).join("")}</ol></section>`;

  const demoSection = (b: MethodsBlock): string => {
    const d = demoById.get(b.demoId)!;
    const H = METHODS_SECTION_HEADINGS;
    const rows = b.params
      .map((p) => {
        const basis = BASIS_LABELS[p.basis];
        const range = p.min !== undefined && p.max !== undefined ? `${fmtNum(p.min)} to ${fmtNum(p.max)}${p.unit ? ` ${p.unit}` : ""}` : "Fixed";
        return `<tr><th scope="row" data-l="Parameter">${esc(p.label)}</th><td data-l="Default">${esc(fmtVal(p.default))}${p.unit ? ` ${esc(p.unit)}` : ""}${refs(p.sources, b.demoId)}</td><td data-l="Why this value"><span class="tag basis-${esc(p.basis)}" title="${esc(basis.text)}">${esc(basis.label)}</span> ${esc(p.why)}</td><td data-l="You can change">${esc(range)}</td></tr>`;
      })
      .join("");
    const dis = (b.disagreements ?? [])
      .map(
        (x) =>
          `<div class="md-differ"><h4>Where sources differ: ${esc(x.what)}</h4><table><tr><th>Source</th><th>Value</th></tr>${x.values.map((v) => `<tr><td>${refs([v.source], b.demoId).trim()}</td><td>${esc(v.value)}</td></tr>`).join("")}</table><p class="why"><b>We use:</b> ${esc(x.chosen)} <b>Why.</b> ${esc(x.why)}</p></div>`,
      )
      .join("");
    const eqs = b.maths.formulas.map((f) => `<div class="md-eq"><span class="l">${esc(f.label)}</span><span class="f">${esc(f.text)}</span>${f.where ? `<small>${esc(f.where)}</small>` : ""}</div>`).join("");
    const photos = b.cameras.photoDemo ? input.photos.filter((p) => p.demo === b.cameras.photoDemo) : [];
    const photoList = photos.length
      ? `<ul class="md-photos">${photos
          .map((p) => {
            const lic = safeUrl(p.licenceUrl);
            const src = safeUrl(p.sourceUrl);
            return `<li>${esc(p.caption)} <small>Photo: ${esc(p.author)}${p.place ? `, ${esc(p.place)}` : ""}. ${lic ? `<a href="${esc(lic)}" rel="noopener noreferrer">${esc(p.licence)}</a>` : esc(p.licence)}.${src ? ` <a href="${esc(src)}" rel="noopener noreferrer">File page</a>` : ""}</small></li>`;
          })
          .join("")}</ul>`
      : "";
    return `<section class="md-sec" id="${esc(b.demoId)}" aria-labelledby="${esc(b.demoId)}-h"><div class="md-sec-head"><h2 id="${esc(b.demoId)}-h">${esc(d.title)}</h2><a class="btn" href="${esc(d.href)}">Open ${esc(d.title)}</a></div>
<p class="md-sum">${esc(b.summary)}</p>
<div class="md-pair"><div class="md-model globe"><h4><span class="key globe"></span>${esc(H.globe)}</h4>${claims(b.globe, b.demoId)}</div><div class="md-model flat"><h4><span class="key flat"></span>${esc(H.flat)}</h4>${claims(b.flat, b.demoId)}</div></div>
<h3>${esc(H.params)}</h3><table class="md-table"><caption class="sr">${esc(d.title)}: parameters and defaults</caption><thead><tr><th>Parameter</th><th>Default</th><th>Why this value</th><th>You can change</th></tr></thead><tbody>${rows}</tbody></table>${dis}
<h3>${esc(H.maths)}</h3><p>${esc(b.maths.plain)}</p><details class="md-maths"><summary>${esc(H.formulas)}</summary><div class="md-eqs">${eqs}</div></details>
<h3>${esc(H.cameras)}</h3><p>${esc(b.cameras.text)}${refs(b.cameras.sources, b.demoId)}</p>${photoList}
<h3>${esc(H.limits)}</h3><ul class="md-list">${b.limits.map((l) => `<li>${esc(l)}</li>`).join("")}</ul></section>`;
  };
  const demoSections = blocks.map(demoSection).join("\n");

  // The flat maps (ARCHITECTURE 6.11): the four maps, the matrix of what each source states, the two disagreements and the two maps that are only described.
  const claimRefs = (claimIds: readonly string[]): string => refs(claimIds.map(fmRef), FLAT_MAPS_ID);
  const list = (items: readonly string[]): string => `<ul class="md-list">${items.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`;
  const mapBlock = (m: (typeof FLAT_MAP_BLOCKS)[number]): string =>
    `<div class="md-map" id="flat-map-${esc(m.id)}"><h3>${esc(m.title)}</h3><p>${esc(m.summary)}</p><h4>What the sources state</h4><ul class="md-list">${m.states.map((s) => `<li>${esc(s.text)}${claimRefs([s.claim])}</li>`).join("")}</ul><h4>What we assume (shown as "What if")</h4>${list(m.assumes)}<h4>What they don't say</h4>${list(m.silent)}</div>`;
  const matrixHead = `<tr><th scope="col">Shown in the app</th>${FLAT_MAP_BLOCKS.map((m) => `<th scope="col">${esc(m.title)}</th>`).join("")}</tr>`;
  const matrixRows = FLAT_MAPS_MATRIX.map(
    (r) =>
      `<tr><th scope="row">${esc(r.label)}</th>${FLAT_MAP_BLOCKS.map((m) => {
        const c = r.cells[m.id];
        return `<td><span class="md-chip is-${esc(c.status)}">${esc(MATRIX_STATUS_LABEL[c.status])}</span>${c.note ? `<small>${esc(c.note)}</small>` : ""}</td>`;
      }).join("")}</tr>`,
  ).join("");
  const flatDisagreements = FLAT_MAPS_DISAGREEMENTS.map(
    (x) =>
      `<div class="md-differ"><h4>Where sources differ: ${esc(x.what)}</h4><table><tr><th>Source</th><th>Value</th></tr>${x.values.map((v) => `<tr><td>${refs([v.source], FLAT_MAPS_ID).trim()}</td><td>${esc(v.value)}</td></tr>`).join("")}</table><p class="why"><b>We use:</b> ${esc(x.chosen)} <b>Why.</b> ${esc(x.why)}</p></div>`,
  ).join("");
  const fg = DESCRIBED_ONLY.ferguson;
  const fgUrl = safeUrl(fg.image.creditUrl);
  const flatMaps = `<section class="md-sec" id="${FLAT_MAPS_ID}" aria-labelledby="${FLAT_MAPS_ID}-h"><div class="md-sec-head"><h2 id="${FLAT_MAPS_ID}-h">${esc(FLAT_MAPS_TITLE)}</h2></div>
<p class="md-sum">${esc(FLAT_MAPS_INTRO)}</p>
${FLAT_MAP_BLOCKS.map(mapBlock).join("\n")}
<p>${esc(FLAT_MAPS_ORIGIN.text)}${claimRefs(FLAT_MAPS_ORIGIN.claims)}</p>
<h3>What each source states, and where it is silent</h3><div class="md-scroll"><table class="md-table md-matrix"><caption class="sr">For each part of the app, whether each map's sources state the rule, we show a labelled construction, or the model does not say</caption><thead>${matrixHead}</thead><tbody>${matrixRows}</tbody></table></div>
${flatDisagreements}
<h3>Maps that are described, not drawn</h3>
<div class="md-described"><figure class="md-fig"><img src="${esc(fg.image.src)}" width="${fg.image.width}" height="${fg.image.height}" alt="${esc(fg.image.alt)}" loading="lazy" /><figcaption><b>${esc(fg.title)}</b> ${esc(fg.text)}${claimRefs([fg.claim])}<small>${fgUrl ? `<a href="${esc(fgUrl)}" rel="noopener noreferrer">${esc(fg.image.credit)}</a>` : esc(fg.image.credit)} ${esc(fg.image.licence)} ${esc(fg.image.modifications)}</small></figcaption></figure>
<div class="md-nomap"><h4>${esc(DESCRIBED_ONLY.noMap.title)}</h4><p>${esc(DESCRIBED_ONLY.noMap.text)}${claimRefs(DESCRIBED_ONLY.noMap.claims)}</p></div></div></section>`;

  // Sources come last so that every "used in" list is complete. Only sources something on the page cites are listed.
  const used = [...usedIn.keys()];
  const sourceCol = (side: (typeof SIDE_ORDER)[number]): string => {
    const list = used.map((id) => input.sources[id]).filter((e): e is SourceEntry => !!e && e.side === side).sort((a, b) => (labels.get(a.id) ?? "").localeCompare(labels.get(b.id) ?? "", "en", { numeric: true }));
    if (!list.length) return "";
    return `<div class="md-srccol"><h3>${esc(SIDE_LABELS[side].title)}</h3><ol>${list
      .map((e) => {
        const url = safeUrl(e.url);
        const who = [e.author, e.publisher, e.year].filter(Boolean).join(", ");
        const where = (usedIn.get(e.id) ?? []).map((id) => `<a href="#${esc(id)}">${esc((id === FLAT_MAPS_ID ? FLAT_MAPS_TITLE : demoById.get(id)?.title) ?? id)}</a>`).join(", ");
        return `<li id="src-${esc(slug(e.id))}"><span class="id">${esc(labels.get(e.id))}</span><div><b>${esc(e.title)}</b>${who ? `<span>${esc(who)}</span>` : ""}${url ? `<a href="${esc(url)}" rel="noopener noreferrer">${esc(url.replace(/^https:\/\//, ""))}</a>` : ""}<small>Read on ${esc(longDate(e.retrieved))}${e.locator ? `; ${esc(e.locator)}` : ""}${e.licence ? `. ${esc(e.licence)}` : ""}</small>${e.quote ? `<blockquote>“${esc(e.quote)}”</blockquote>` : ""}<small>Used for: ${esc(e.usedFor)}</small>${where ? `<small>Cited in: ${where}</small>` : ""}</div></li>`;
      })
      .join("")}</ol></div>`;
  };
  const sources = `<section class="md-sec" id="sources" aria-labelledby="sources-h"><h2 id="sources-h">Sources</h2><p class="md-sum">Every figure above links here. Each entry gives where to find the passage, the date we read it, and, where a figure is stated in words, a short quotation. Where a source is a web page it may have changed since.</p><div class="md-src2">${SIDE_ORDER.map(sourceCol).join("")}</div></section>`;

  const error = `<section class="md-sec md-error" id="error" aria-labelledby="error-h"><h2 id="error-h">Found an error?</h2><p>Tell us at <a href="mailto:${esc(METHODS_FEEDBACK_EMAIL)}">${esc(METHODS_FEEDBACK_EMAIL)}</a>. Say which number or sentence and where you found the correct one, and we will check it and correct this page.</p><p class="md-meta">Last reviewed ${esc(longDate(METHODS_LAST_REVIEWED))}.</p></section>`;

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#07090D" />
    <link rel="icon" href="/favicon.ico" sizes="48x48" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" sizes="any" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="manifest" href="/site.webmanifest" />
    <meta name="robots" content="noindex, nofollow" />
    <meta name="author" content="Serious Goose Media" />
    <meta name="description" content="How each Parallax simulation is built, and where every number and claim comes from." />
    <link rel="canonical" href="https://parallaxskylab.com/methods" />
    <title>${esc(METHODS_TITLE)} · Parallax</title>
    <link rel="stylesheet" href="/static.css" />
    <link rel="stylesheet" href="/methods.css" />
  </head>
  <body>
    <div class="md-wrap">
      <nav class="md-toc" aria-label="On this page"><a class="back" href="/">Back to Parallax</a><h2>On this page</h2>${tocList}</nav>
      <main class="md-main">
        <header class="md-head"><p class="eyebrow">Parallax</p><h1>${esc(METHODS_TITLE)}</h1><p class="md-lead">${esc(METHODS_INTRO)}</p><p class="md-meta">Last reviewed ${esc(longDate(METHODS_LAST_REVIEWED))}. Found an error? <a href="mailto:${esc(METHODS_FEEDBACK_EMAIL)}">${esc(METHODS_FEEDBACK_EMAIL)}</a></p><details class="md-toc-d"><summary>On this page</summary>${tocList}</details></header>
${approach}
${flatMaps}
${demoSections}
${sources}
${error}
        <footer class="md-foot"><span>A project by Kyle Davis. A Serious Goose Media app.</span><nav><a href="/">Parallax</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav></footer>
      </main>
    </div>
  </body>
</html>
`;
}
