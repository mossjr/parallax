// Demo 5 panel pieces: the object picker, the readout card (both models side by side) and the photo card with what each model predicts.
// Text only ever goes in through textContent (el() does that), so nothing from a data file can become markup.
import type { PhotoRecord } from "../../contracts/core";
import { objectClaim } from "../../core/horizon-objects";
import { HORIZON_SOURCES } from "../../core/horizon-sources";
import { el, clear, safeLink } from "../../ui/dom";
import { icon } from "../../ui/icons";
import { openLightbox, type LightboxHandle } from "../../ui/lightbox";
import { HORIZON_OBJECTS, formatLength, photosForObject, type PhotoPrediction, type ReadoutRow } from "./model";

/* ------------------------------------------------------------------ object picker */

export interface ObjectPicker {
  root: HTMLElement;
  set(id: string): void;
}

export function objectPicker(opts: { current: () => string; onPick: (id: string) => void }): ObjectPicker {
  const note = el("p", { class: "hint ho-obj-note" });
  const buttons = new Map<string, HTMLButtonElement>();
  const list = el("div", { class: "ho-objects", role: "radiogroup", "aria-label": "Target" });
  for (const o of HORIZON_OBJECTS) {
    const b = el("button", { class: "chip ho-object", type: "button", role: "radio", "aria-checked": "false", "data-object": o.id }, el("span", { class: "ho-object-label", text: o.label }), el("small", { text: formatLength(o.heightM) }));
    b.addEventListener("click", () => opts.onPick(o.id));
    buttons.set(o.id, b);
    list.append(b);
  }
  const root = el("div", { class: "ho-picker" }, list, note);
  const set = (id: string): void => {
    for (const [k, b] of buttons) {
      b.setAttribute("aria-checked", String(k === id));
      b.tabIndex = k === id ? 0 : -1;
    }
    const o = HORIZON_OBJECTS.find((x) => x.id === id);
    if (!o) return;
    const c = objectClaim(o);
    clear(note);
    note.append(`${o.label}: ${formatLength(o.heightM)}, ${o.measuredFrom === "feet" ? "from the feet" : o.measuredFrom === "base" ? "from its base" : "above the water"}, to the ${o.topIs}.`);
    if (o.note) note.append(` ${o.note}`);
    const src = c ? HORIZON_SOURCES.find((s) => s.id === c.sourceIds[0]) : undefined;
    if (src) note.append(" ", safeLink(src.url, "Source"));
  };
  // arrow keys move through the group (a radiogroup's native behaviour)
  list.addEventListener("keydown", (e) => {
    const ids = HORIZON_OBJECTS.map((o) => o.id);
    const i = ids.indexOf(opts.current());
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = ids[(i + d + ids.length) % ids.length]!;
    opts.onPick(n);
    buttons.get(n)?.focus();
  });
  set(opts.current());
  return { root, set };
}

/* ------------------------------------------------------------------ the readout card */

export function renderReadout(host: HTMLElement, rows: readonly ReadoutRow[], refractionNote: string): void {
  clear(host);
  const head = el(
    "div", { class: "ho-row ho-head" },
    el("span", { class: "ho-label", text: "" }),
    el("span", { class: "ho-tone ho-tone-globe" }, el("i", { class: "tone-dot" }), "Globe model predicts"),
    el("span", { class: "ho-tone ho-tone-flat" }, el("i", { class: "tone-dot" }), "Flat model predicts"),
  );
  host.append(head);
  for (const r of rows) {
    const cell = (c: { value: string; note?: string }): HTMLElement => el("span", { class: "ho-val" }, el("strong", { text: c.value }), c.note ? el("small", { text: c.note }) : null);
    host.append(el("div", { class: "ho-row", "data-row": r.key }, el("span", { class: "ho-label", text: r.label }), cell(r.globe), cell(r.flat)));
  }
  host.append(el("p", { class: "hint ho-foot", text: refractionNote }));
}

/* ------------------------------------------------------------------ photos with a stated setup */

const photoUrl = (p: PhotoRecord): string => `/photos/${p.file.split("/").map(encodeURIComponent).join("/")}`;

export interface PhotoCard {
  mount(host: HTMLElement): void;
  /** Call when the controls change, so the prediction beside the photo follows them. */
  refresh(): void;
  /** Call when the target object changes: its photos come first, the others follow, and the card says so. */
  setObject(objectId: string, keepPhotoId?: string): void;
}

export function photoCard(photos: readonly PhotoRecord[], predict: (p: PhotoRecord) => PhotoPrediction | null, onUseSetup: (p: PhotoRecord) => void, initialObjectId: string): PhotoCard {
  let i = 0;
  let objectId = initialObjectId;
  let ordered: PhotoRecord[] = [...photos];
  let mineCount = 0;
  const reorder = (): void => {
    const g = photosForObject(photos, objectId);
    ordered = g.ordered;
    mineCount = g.count;
    i = 0;
  };
  const img = el("img", { alt: "", loading: "lazy", decoding: "async", width: "900", height: "600" });
  const badge = el("span", { class: "photo-badge", text: "Observed" });
  const prev = el("button", { class: "photo-step", type: "button", "aria-label": "Previous photo" }, icon("chevronLeft", 14));
  const next = el("button", { class: "photo-step", type: "button", "aria-label": "Next photo" }, icon("chevronRight", 14));
  const label = el("span", { class: "photo-label" });
  const pager = el("div", { class: "photo-pager", role: "group", "aria-label": "Photos" }, prev, label, next);
  const expand = el("button", { class: "photo-expand", type: "button", "aria-label": "Enlarge photo" }, icon("expand", 16));
  const frame = el("div", { class: "photo-frame ho-zoomable" }, img, badge, expand, pager);
  const cap = el("p", { class: "photo-cap" });
  const pred = el("div", { class: "photo-pred ho-photo-pred" });
  const use = el("button", { class: "btn btn-secondary ho-use", type: "button", text: "Match this photo" });
  const useNote = el("p", { class: "hint ho-use-note", text: "Sets the distance (and the eye height, where the file page gives one) to the photo's stated values." });
  const credit = el("p", { class: "photo-credit" });
  const card = el("figure", { class: "photo-card" }, frame, el("figcaption", { class: "photo-meta" }, cap, pred, use, useNote, credit));
  const empty = el("p", { class: "note", text: "No photographs are listed for this demo yet." });
  const which = el("p", { class: "hint ho-photo-which", "aria-live": "polite" });
  const more = el("div", { class: "ho-photo-more", role: "group", "aria-label": "Other photographs" });

  const objectLabel = (): string => HORIZON_OBJECTS.find((o) => o.id === objectId)?.label ?? objectId;

  const paintMore = (): void => {
    clear(more);
    ordered.forEach((p, k) => {
      if (k === i) return;
      const b = el("button", { class: "ho-photo-thumb", type: "button", "data-photo": p.id, "aria-label": `Show photograph ${k + 1}: ${p.caption.slice(0, 80)}` });
      const t = el("img", { alt: "", loading: "lazy", decoding: "async", src: photoUrl(p), width: "96", height: "64" });
      b.append(t, el("small", { text: p.objectId ? (HORIZON_OBJECTS.find((o) => o.id === p.objectId)?.label ?? "") : "Other" }));
      b.addEventListener("click", () => { i = k; paint(); });
      more.append(b);
    });
    more.hidden = ordered.length < 2;
  };

  const paint = (): void => {
    const p = ordered[i];
    card.hidden = !p;
    empty.hidden = !!p;
    which.hidden = !p;
    if (!p) return;
    which.textContent = mineCount > 0
      ? `${mineCount} photograph${mineCount === 1 ? "" : "s"} of ${objectLabel()}${ordered.length > mineCount ? ", then the others" : ""}.`
      : `No openly licensed photograph of ${objectLabel()} across water has been found yet. The other photographs are listed.`;
    img.src = photoUrl(p);
    img.alt = p.caption;
    box?.show(i);
    cap.textContent = p.place ? `${p.caption} (${p.place})` : p.caption;
    clear(credit);
    credit.append(`${p.author} \u00b7 `, safeLink(p.licenceUrl, p.licence), " \u00b7 ", safeLink(p.sourceUrl, "Source"));
    label.textContent = `${i + 1} of ${ordered.length}${i < mineCount ? ` (${objectLabel()})` : ""}`;
    prev.disabled = next.disabled = ordered.length < 2;
    pager.hidden = ordered.length < 2;
    const pr = predict(p);
    clear(pred);
    use.hidden = useNote.hidden = !pr;
    paintMore();
    if (!pr) {
      pred.append(el("p", { class: "hint", text: "The file page does not state how far away the subject is, so no prediction is made for this photo." }));
      return;
    }
    pred.append(
      el("p", { class: "ho-pred-head", text: `At the stated setup (${pr.setup}), for ${pr.targetLabel}:` }),
      el("p", {}, el("span", { class: "ho-tone ho-tone-globe" }, el("i", { class: "tone-dot" }), "Globe model predicts "), `${formatLength(pr.globe.hiddenM)} hidden, ${formatLength(pr.globe.visibleM)} in view.`),
      el("p", {}, el("span", { class: "ho-tone ho-tone-flat" }, el("i", { class: "tone-dot" }), "Flat model predicts "), `${formatLength(pr.flat.hiddenM)} hidden, ${formatLength(pr.flat.visibleM)} in view.`),
      el("p", {}, el("span", { class: "ho-tone ho-tone-obs" }, el("i", { class: "tone-dot" }), "What cameras record "), "is what the photograph shows. We do not measure it."),
    );
    for (const a of pr.assumed) pred.append(el("p", { class: "hint", text: `Assumed: ${a}.` }));
  };
  reorder();
  // ---- the enlarged view: the expand button or a click on the picture; its pager moves the card too
  let box: LightboxHandle | null = null;
  const openBox = (): void => {
    if (!ordered[i]) return;
    const items = ordered.map((p) => ({
      src: photoUrl(p),
      alt: p.caption,
      title: p.place ? `${p.caption} (${p.place})` : p.caption,
      credit(node: HTMLElement) {
        node.append(`${p.author} \u00b7 `, safeLink(p.licenceUrl, p.licence), " \u00b7 ", safeLink(p.sourceUrl, "Source"));
      },
    }));
    box = openLightbox(items, i, (k) => {
      i = k;
      paint();
    });
  };
  expand.addEventListener("click", openBox);
  img.addEventListener("click", openBox);
  prev.addEventListener("click", () => { i = (i - 1 + ordered.length) % ordered.length; paint(); });
  next.addEventListener("click", () => { i = (i + 1) % ordered.length; paint(); });
  use.addEventListener("click", () => { const p = ordered[i]; if (p) onUseSetup(p); });
  return {
    mount(host) {
      host.append(which, card, more, empty);
      paint();
    },
    refresh: paint,
    setObject(id, keepPhotoId) {
      if (id === objectId && keepPhotoId === undefined) return;
      objectId = id;
      reorder();
      const k = keepPhotoId === undefined ? -1 : ordered.findIndex((p) => p.id === keepPhotoId);
      if (k >= 0) i = k; // "Match this photo" keeps the photo that was clicked in view
      paint();
    },
  };
}
