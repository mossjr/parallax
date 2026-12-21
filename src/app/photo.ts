import type { Control, SharedState, Store } from "../contracts/app";
import type { PhotoRecord, SkyCoreApi } from "../contracts/core";
import { SAYS_NOTHING, gateNow } from "./flatGate";
import { clear, el } from "../ui/dom";
import { icon } from "../ui/icons";

// The "What cameras record" card and its enlarged view. The card shows the photographer, licence and source link; the enlarged view
// shows the same credit in full, including what we did to the file (resize, metadata removed). Text goes in through textContent only.

const photoUrl = (p: PhotoRecord): string => `/photos/${p.file.split("/").map(encodeURIComponent).join("/")}`;

function link(href: string, text: string): HTMLElement {
  return el("a", { href, target: "_blank", rel: "noopener noreferrer", text });
}

function fillCredit(node: HTMLElement, p: PhotoRecord, full: boolean): void {
  clear(node);
  node.append(`${p.author} · `, link(p.licenceUrl, p.licence), " · ", link(p.sourceUrl, "Source"));
  if (full && p.modifications) node.append(el("span", { class: "photo-mods", text: p.modifications }));
}

const captionOf = (p: PhotoRecord): string => (p.place ? `${p.caption} (${p.place})` : p.caption);

export function photoControl(photos: readonly PhotoRecord[], core: SkyCoreApi, state: Store<SharedState>, demo: PhotoRecord["demo"], facing: () => number | undefined): Control {
  return {
    type: "custom",
    id: "photo-card",
    label: "What cameras record",
    mount(host) {
      // ---- the card
      const img = el("img", { alt: "", loading: "lazy", decoding: "async", width: "900", height: "600" });
      const badge = el("span", { class: "photo-badge", text: "Observed" });
      const expand = el("button", { class: "photo-expand", type: "button", "aria-label": "Enlarge photo" }, icon("expand", 16));
      const prev = el("button", { class: "photo-step", type: "button", "aria-label": "Previous photo" }, icon("chevronLeft", 14));
      const next = el("button", { class: "photo-step", type: "button", "aria-label": "Next photo" }, icon("chevronRight", 14));
      const label = el("span", { class: "photo-label" });
      const pager = el("div", { class: "photo-pager", role: "group", "aria-label": "Photos" }, prev, label, next);
      const frame = el("div", { class: "photo-frame" }, img, badge, expand, pager);
      const cap = el("p", { class: "photo-cap" });
      const credit = el("p", { class: "photo-credit" });
      const pred = el("p", { class: "photo-pred" });
      pred.hidden = true;
      const card = el("figure", { class: "photo-card" }, frame, el("figcaption", { class: "photo-meta" }, cap, pred, credit));
      const empty = el("p", { class: "note", text: "No photo matches this place yet." });
      host.append(card, empty);

      // ---- the enlarged view (built when opened, removed when closed)
      let box: HTMLElement | null = null;
      let opener: HTMLElement | null = null;
      let boxImg: HTMLImageElement | null = null;
      let boxTitle: HTMLElement | null = null;
      let boxCredit: HTMLElement | null = null;
      let boxLabel: HTMLElement | null = null;
      let boxPrev: HTMLButtonElement | null = null;
      let boxNext: HTMLButtonElement | null = null;

      let list: PhotoRecord[] = [];
      let i = 0;
      let key = "";
      let flatKey = "";

      const paintBox = (): void => {
        const p = list[i];
        if (!box || !p || !boxImg || !boxTitle || !boxCredit || !boxLabel || !boxPrev || !boxNext) return;
        boxImg.src = photoUrl(p);
        boxImg.alt = p.caption;
        boxTitle.textContent = captionOf(p);
        fillCredit(boxCredit, p, true);
        boxLabel.textContent = `${i + 1} of ${list.length}`;
        boxPrev.disabled = boxNext.disabled = list.length < 2;
      };

      const step = (d: number): void => {
        if (list.length < 2) return;
        i = (i + d + list.length) % list.length;
        show();
      };

      const onKey = (e: KeyboardEvent): void => {
        if (!box) return;
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          closeBox();
        } else if (e.key === "ArrowLeft") step(-1);
        else if (e.key === "ArrowRight") step(1);
        else if (e.key === "Tab") {
          // keep focus inside the dialog
          const items = [...box.querySelectorAll<HTMLElement>("button:not(:disabled), a[href]")];
          if (items.length === 0) return;
          const first = items[0]!;
          const last = items[items.length - 1]!;
          const active = document.activeElement;
          if (e.shiftKey && active === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && active === last) {
            e.preventDefault();
            first.focus();
          }
        }
      };

      const closeBox = (): void => {
        if (!box) return;
        box.remove();
        box = boxImg = boxTitle = boxCredit = boxLabel = boxPrev = boxNext = null;
        document.removeEventListener("keydown", onKey, true);
        opener?.focus();
        opener = null;
      };

      const openBox = (): void => {
        if (box || !list[i]) return;
        opener = document.activeElement instanceof HTMLElement ? document.activeElement : expand;
        boxImg = el("img", { class: "lightbox-img", alt: "", decoding: "async" });
        boxTitle = el("h2", { class: "lightbox-title", id: "lightbox-title" });
        boxCredit = el("p", { class: "lightbox-credit" });
        boxLabel = el("span", { class: "photo-label" });
        boxPrev = el("button", { class: "bead", type: "button", "aria-label": "Previous photo" }, icon("chevronLeft", 18));
        boxNext = el("button", { class: "bead", type: "button", "aria-label": "Next photo" }, icon("chevronRight", 18));
        boxPrev.addEventListener("click", () => step(-1));
        boxNext.addEventListener("click", () => step(1));
        const closeBtn = el("button", { class: "bead lightbox-close", type: "button", "aria-label": "Close enlarged photo" }, icon("close", 18));
        closeBtn.addEventListener("click", closeBox);
        const pic = el("div", { class: "lightbox-pic" }, boxImg, closeBtn);
        const foot = el("div", { class: "lightbox-foot" }, el("div", { class: "lightbox-text" }, boxTitle, boxCredit), el("div", { class: "lightbox-pager" }, boxPrev, boxLabel, boxNext));
        const dialog = el("div", { class: "lightbox glass", role: "dialog", "aria-modal": "true", "aria-labelledby": "lightbox-title" }, pic, foot);
        const backdrop = el("div", { class: "lightbox-backdrop" }, dialog);
        backdrop.addEventListener("pointerdown", (e) => {
          if (e.target === backdrop) closeBox();
        });
        box = backdrop;
        document.body.append(backdrop);
        document.addEventListener("keydown", onKey, true);
        paintBox();
        closeBtn.focus();
      };

      function show(): void {
        const p = list[i];
        card.hidden = !p;
        empty.hidden = !!p;
        if (!p) {
          closeBox();
          return;
        }
        img.src = photoUrl(p);
        img.alt = p.caption;
        cap.textContent = captionOf(p);
        paintPred();
        fillCredit(credit, p, false);
        label.textContent = `${i + 1} of ${list.length}`;
        prev.disabled = next.disabled = list.length < 2;
        pager.hidden = list.length < 2;
        paintBox();
      }

      /** The Moon photo's prediction line. Recomputed whenever the flat map or its settings change, not only when the photo does (the card went stale on a map change). */
      function paintPred(): void {
        const p = list[i];
        if (!p) return;
        // Moon photos that say when and where they were taken: what each model predicts for that moment, next to what the photo shows
        const t = p.takenAtUtc ? Date.parse(p.takenAtUtc) : NaN;
        if (p.demo === "moon-face" && Number.isFinite(t) && p.lat !== undefined && p.lon !== undefined) {
          const at = { lat: p.lat, lon: p.lon };
          const g = core.moonView(at, t).rollDeg;
          // the Moon's tilt needs a stated face rule (D71): on a flat map that has none the card says so and shows no number
          const flatSays = gateNow(state.get(), "moon-face").shows;
          const fl = flatSays ? core.flatMoonView(at, t, state.get().flat).rollDeg : 0;
          const sg = (v: number): string => `${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(0)}°`;
          pred.textContent =
            `At the time and place of this photo: Globe model predicts ${sg(g)}, Flat model predicts ${flatSays ? sg(fl) : SAYS_NOTHING.toLowerCase()}` +
            (p.moonRollDeg !== undefined ? `, photo shows about ${sg(p.moonRollDeg)} (our estimate from the image, ±10°).` : ".");
          pred.hidden = false;
        } else pred.hidden = true;
      }

      const refresh = (): void => {
        const s = state.get();
        const f = facing();
        // the prediction depends on the flat map and its settings: repaint it when they change, whatever the photos on offer do
        const fk = JSON.stringify(s.flat);
        if (fk !== flatKey) {
          flatKey = fk;
          paintPred();
        }
        const k = `${s.place.lat.toFixed(1)},${s.place.lon.toFixed(1)},${f === undefined ? "" : Math.round(f / 45)}`;
        if (k === key) return;
        const had = key !== "";
        key = k;
        const nextList = core.selectPhotos(photos, demo, s.place, f);
        // the observer may be drifting along a path: only start over when the photos on offer really change
        if (had && nextList.length === list.length && nextList.every((q, n) => q.id === list[n]!.id)) return;
        list = nextList;
        i = 0;
        show();
      };

      prev.addEventListener("click", () => step(-1));
      next.addEventListener("click", () => step(1));
      expand.addEventListener("click", openBox);
      img.addEventListener("click", openBox);
      refresh();
      const un = state.subscribe(refresh);
      const timer = setInterval(() => {
        if (!box) refresh(); // the list does not change under an open enlarged view
      }, 1500);
      return {
        dispose() {
          un();
          clearInterval(timer);
          closeBox();
        },
      };
    },
  };
}
