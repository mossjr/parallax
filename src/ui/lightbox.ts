import { el } from "./dom";
import { icon } from "./icons";

/** One picture in the enlarged view. `credit` fills the credit line (links built with safeLink, never innerHTML). */
export interface LightboxItem {
  src: string;
  alt: string;
  title: string;
  credit(node: HTMLElement): void;
}

export interface LightboxHandle {
  close(): void;
  /** Show another picture (the card moved on). */
  show(index: number): void;
}

/**
 * The enlarged photo: the same dialog and styling as the shared photo card's (app.css .lightbox*). Esc or the backdrop closes it, the arrow
 * keys and the pager step through `items`, focus stays inside and returns to the opener. `onIndex` tells the card which picture is showing.
 */
export function openLightbox(items: readonly LightboxItem[], start: number, onIndex?: (i: number) => void): LightboxHandle {
  let i = Math.max(0, Math.min(items.length - 1, start));
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const img = el("img", { class: "lightbox-img", alt: "", decoding: "async" });
  const title = el("h2", { class: "lightbox-title", id: "lightbox-title" });
  const credit = el("p", { class: "lightbox-credit" });
  const label = el("span", { class: "photo-label" });
  const prev = el("button", { class: "bead", type: "button", "aria-label": "Previous photo" }, icon("chevronLeft", 18));
  const next = el("button", { class: "bead", type: "button", "aria-label": "Next photo" }, icon("chevronRight", 18));
  const closeBtn = el("button", { class: "bead lightbox-close", type: "button", "aria-label": "Close enlarged photo" }, icon("close", 18));
  const pic = el("div", { class: "lightbox-pic" }, img, closeBtn);
  const foot = el("div", { class: "lightbox-foot" }, el("div", { class: "lightbox-text" }, title, credit), el("div", { class: "lightbox-pager" }, prev, label, next));
  const dialog = el("div", { class: "lightbox glass", role: "dialog", "aria-modal": "true", "aria-labelledby": "lightbox-title" }, pic, foot);
  const backdrop = el("div", { class: "lightbox-backdrop" }, dialog);
  let open = true;

  const paint = (): void => {
    const p = items[i];
    if (!p) return;
    img.src = p.src;
    img.alt = p.alt;
    title.textContent = p.title;
    credit.replaceChildren();
    p.credit(credit);
    label.textContent = `${i + 1} of ${items.length}`;
    prev.disabled = next.disabled = items.length < 2;
  };
  const step = (d: number): void => {
    if (items.length < 2) return;
    i = (i + d + items.length) % items.length;
    paint();
    onIndex?.(i);
  };
  const close = (): void => {
    if (!open) return;
    open = false;
    backdrop.remove();
    document.removeEventListener("keydown", onKey, true);
    opener?.focus();
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowRight") step(1);
    else if (e.key === "Tab") {
      const f = [...dialog.querySelectorAll<HTMLElement>("button:not(:disabled), a[href]")];
      if (f.length === 0) return;
      const first = f[0]!;
      const last = f[f.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  prev.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  closeBtn.addEventListener("click", close);
  backdrop.addEventListener("pointerdown", (e) => {
    if (e.target === backdrop) close();
  });
  document.body.append(backdrop);
  document.addEventListener("keydown", onKey, true);
  paint();
  closeBtn.focus();
  return {
    close,
    show(k: number) {
      if (!open || k === i || !items[k]) return;
      i = k;
      paint();
    },
  };
}
