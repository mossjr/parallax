// Demo 8: the satellite gallery (ARCHITECTURE 6.12.6, D82). Real public-domain NASA and NOAA images of the four storm presets, each captioned with the storm, the hemisphere and the way the cloud
// bands turn as the agency's record gives it (never a model's prediction), with the credit and the licence. Nothing is drawn here: it is the photographs and what is written about them.
import type { Disposable, SharedState, Store } from "../../contracts/app";
import type { PhotoRecord } from "../../contracts/core";
import { STORMS, stormById } from "../../core/cyclone-storms";
import { el } from "../../ui/dom";
import { icon } from "../../ui/icons";
import { openLightbox, type LightboxItem } from "../../ui/lightbox";

const photoUrl = (p: PhotoRecord): string => `/photos/${p.file.split("/").map(encodeURIComponent).join("/")}`;
const isHttps = (u: string): boolean => /^https:\/\//i.test(u);

/** The photographs of the storms, in the presets' order. */
export const cyclonePhotos = (all: readonly PhotoRecord[]): PhotoRecord[] =>
  all
    .filter((p) => p.demo === "cyclones" && p.cyclone)
    .sort((a, b) => STORMS.findIndex((s) => s.id === a.cyclone!.stormId) - STORMS.findIndex((s) => s.id === b.cyclone!.stormId));

function credit(node: HTMLElement, p: PhotoRecord): void {
  node.replaceChildren(`${p.author} \u00b7 ${p.licence} \u00b7 `);
  if (isHttps(p.sourceUrl)) node.append(el("a", { class: "link-quiet", href: p.sourceUrl, target: "_blank", rel: "noopener noreferrer", text: "File page" }));
  if (p.modifications) node.append(` \u00b7 ${p.modifications}`);
}

export function spinWords(p: PhotoRecord): string {
  const c = p.cyclone!;
  return `${c.hemisphere === "north" ? "Northern" : "Southern"} hemisphere \u00b7 ${c.spin}`;
}

export function cyclonesGallery(host: HTMLElement, all: readonly PhotoRecord[], _state: Store<SharedState>, onShow: (stormId: string) => void): Disposable {
  const list = cyclonePhotos(all);
  const root = el("div", { class: "sa-photo-slot" });
  host.append(root);
  if (list.length === 0) {
    root.append(el("p", { class: "hint", text: "No satellite images are listed yet." }));
    return { dispose: () => root.remove() };
  }
  let i = 0;
  const img = el("img", { alt: "", loading: "lazy", decoding: "async" });
  const cap = el("p", { class: "photo-cap" });
  const spin = el("span", { class: "sa-spinrow" });
  const cr = el("p", { class: "photo-credit hint" });
  const label = el("span", { class: "photo-label" });
  const prev = el("button", { class: "photo-step", type: "button", "aria-label": "Previous image" }, icon("chevronLeft", 14));
  const next = el("button", { class: "photo-step", type: "button", "aria-label": "Next image" }, icon("chevronRight", 14));
  const enlarge = el("button", { class: "btn btn-ghost", type: "button" }, icon("expand", 16), el("span", { text: "Enlarge" }));
  const show = el("button", { class: "btn btn-secondary", type: "button", text: "Show this storm in the sim" });
  const paint = (): void => {
    const p = list[i]!;
    img.src = photoUrl(p);
    img.alt = p.caption;
    cap.textContent = p.caption;
    spin.replaceChildren(icon("orbit", 16), spinWords(p));
    credit(cr, p);
    label.textContent = `${i + 1} of ${list.length}`;
    prev.disabled = next.disabled = list.length < 2;
  };
  const step = (d: number): void => { i = (i + d + list.length) % list.length; paint(); };
  prev.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  show.addEventListener("click", () => { const id = list[i]!.cyclone!.stormId; if (stormById(id)) onShow(id); });
  enlarge.addEventListener("click", () => {
    const items: LightboxItem[] = list.map((p) => ({ src: photoUrl(p), alt: p.caption, title: p.caption, credit: (n) => credit(n, p) }));
    openLightbox(items, i, (k) => { i = k; paint(); });
  });
  img.addEventListener("click", () => enlarge.click());
  root.append(img, cap, spin, cr, el("div", { class: "photo-pager" }, prev, label, next), el("div", { class: "sa-pair" }, enlarge, show));
  paint();
  return { dispose: () => root.remove() };
}
