// Demo 7, "A sense of scale": the "View from here" gallery. Real, openly licensed photographs taken from about each step's height, nearest first, each with its credit.
// A caption says only what the source states ("Taken from ..." in the source's words, or "Height not stated by the source"; "Lens: not stated"). Nothing is drawn over a photograph and no
// prediction is attached to one. A step with no openly licensed photograph says so and shows nothing else. Which photo belongs to which step comes from core/scale-photos.ts.
// DOM only; every string goes in through textContent. Photographs are same-origin (public/photos), so the content security policy is unchanged.
import type { PhotoRecord } from "../../contracts/core";
import { galleryFor, viewFacts, type ScalePhoto } from "../../core/scale-photos";
import { clear, el } from "../../ui/dom";
import { icon } from "../../ui/icons";

/** Seconds each photograph stays before the next (never, under reduced motion; paused on hover and keyboard focus and by its own button). */
export const GALLERY_ADVANCE_S = 6;
const STORE_KEY = "parallax:scale:gallery";

const photoUrl = (file: string): string => `/photos/${file.split("/").map(encodeURIComponent).join("/")}`;
/** A landscape photograph (1.3 wide to 1 high or wider) fills the photo area and is cropped to it; a tall or square one is shown whole on the dark ground. */
export const fitOf = (p: ScalePhoto): "cover" | "contain" => (p.width / p.height >= 1.3 ? "cover" : "contain");

function link(href: string, text: string): HTMLElement {
  return /^https:\/\//.test(href) ? el("a", { href, target: "_blank", rel: "noopener noreferrer", text }) : el("span", { text });
}

export interface Gallery {
  root: HTMLElement;
  /** The closed state's bead (a count badge) when the card is hidden on the stage; null when the card is in the panel. */
  bead: HTMLElement;
  setStep(stepId: string): void;
  /** "stage": a corner card with a Hide button. "panel": a row in the sheet, no corner. "none": a phone-sized window on a page that was opened wider (the sheet has no slot for it), so nothing floats over the picture. */
  setPlace(place: "stage" | "panel" | "none"): void;
  setReducedMotion(on: boolean): void;
  tick(dt: number): void;
  open: boolean;
  /** True when the person has chosen to show or hide it on this device (then the screen size does not decide). */
  readonly remembered: boolean;
  /** Called when it is shown or hidden, so the picture can redraw its tags clear of it. */
  onToggle: (() => void) | null;
  setOpen(on: boolean, remember?: boolean): void;
  dispose(): void;
}

export function createGallery(photos: readonly PhotoRecord[], opts: { startOpen: boolean }): Gallery {
  let place: "stage" | "panel" | "none" = "stage";
  let stepId = "";
  let list: ScalePhoto[] = [];
  let index = 0;
  let paused = false;
  let hovering = false;
  let reduced = false;
  let elapsed = 0;
  let open = opts.startOpen;
  let remembered = false;
  try {
    const saved = localStorage.getItem(STORE_KEY);
    if (saved === "closed") { open = false; remembered = true; }
    else if (saved === "open") { open = true; remembered = true; }
  } catch {
    /* a remembered choice is a convenience */
  }

  const root = el("section", { class: "sc-gal glass", id: "sc-gal", "aria-label": "View from here", "aria-roledescription": "carousel" });
  const bead = el("button", { class: "bead sc-gal-bead", type: "button", "aria-label": "Show the view from here", "aria-expanded": "false", "aria-controls": "sc-gal" }, icon("image", 20));
  const count = el("span", { class: "n" });
  bead.append(count);

  const hide = el("button", { class: "bead sc-gal-hide", type: "button", "aria-label": "Hide the view from here", "aria-expanded": "true", "aria-controls": "sc-gal" }, icon("chevronUp", 16));
  const head = el("header", {}, el("span", { class: "eyebrow", text: "View from here" }), el("span", { class: "sc-gal-h" }), hide);
  const body = el("div", { class: "sc-gal-body" });
  root.append(head, body);

  let lightbox: HTMLElement | null = null;
  let opener: HTMLElement | null = null;

  const current = (): ScalePhoto | undefined => list[((index % list.length) + list.length) % list.length];

  function paintBody(): void {
    clear(body);
    const p = list.length ? current() : undefined;
    count.textContent = list.length ? String(list.length) : "";
    if (!p) {
      body.append(el("div", { class: "sc-gal-empty" }, icon("image", 24), "No openly licensed photo found yet"));
      return;
    }
    const v = viewFacts(p);
    const img = el("img", { class: fitOf(p), src: photoUrl(v.thumbFile), alt: v.alt, loading: "lazy", decoding: "async", width: String(p.scale.thumbWidth ?? 720), height: String(p.scale.thumbHeight ?? 405) });
    const frame = el("div", { class: "sc-gal-img" }, img, el("span", { class: "kind", text: "Observed" }));
    const enlarge = el("button", { class: "enlarge", type: "button", "aria-label": "Enlarge photo" }, icon("expand", 16));
    enlarge.addEventListener("click", () => openLightbox(enlarge));
    frame.append(enlarge);
    if (list.length > 1) {
      const prev = el("button", { type: "button", "aria-label": "Previous photo" }, icon("chevronLeft", 14));
      const next = el("button", { type: "button", "aria-label": "Next photo" }, icon("chevronRight", 14));
      const pp = el("button", { type: "button", "aria-label": paused ? "Start the slideshow" : "Pause the slideshow" }, icon(paused ? "play" : "pause", 14));
      prev.addEventListener("click", () => go(-1));
      next.addEventListener("click", () => go(1));
      pp.addEventListener("click", () => {
        paused = !paused;
        elapsed = 0;
        paintBody();
      });
      frame.append(el("div", { class: "step" }, prev, pp, el("span", { class: "n", text: `${((index % list.length) + list.length) % list.length + 1} of ${list.length}` }), next));
      if (!paused && !reduced) frame.append(el("i", { class: "sc-gal-prog" }));
    }
    const meta = el(
      "div",
      { class: "sc-gal-meta" },
      el("b", { text: v.title }),
      el("span", { class: "cr" }, `${p.author} \u00b7 `, link(p.licenceUrl, p.licence)),
      el("span", { class: "cr", text: v.fromText }),
      el("span", { class: "cr" }, `${v.lensText} \u00b7 `, link(p.sourceUrl, "Source")),
    );
    body.append(frame, meta);
  }

  function go(d: number): void {
    if (!list.length) return;
    index = (((index + d) % list.length) + list.length) % list.length;
    elapsed = 0;
    paintBody();
    if (lightbox) paintLightbox();
  }

  /* ------------------------------------------------------------------ the enlarged viewer */
  function paintLightbox(): void {
    if (!lightbox) return;
    const p = current();
    clear(lightbox);
    if (!p) return;
    const v = viewFacts(p);
    const portrait = p.height > p.width;
    const close = el("button", { class: "bead sc-lb-close", type: "button", "aria-label": "Close" }, icon("close", 20));
    close.addEventListener("click", closeLightbox);
    const img = el("img", { src: photoUrl(v.fullFile), alt: v.alt, width: String(p.width), height: String(p.height) });
    const rows: [string, Node | string][] = [
      ["Photographer", p.author],
      ["Licence", link(p.licenceUrl, p.licence)],
      [v.fromText.startsWith("Taken") ? v.fromText.split(" ")[0] + " " + v.fromText.split(" ")[1]! : "Height", v.fromText.startsWith("Taken") ? v.fromText.split(" ").slice(2).join(" ") : "not stated by the source"],
      ["Lens", v.lensText.replace("Lens: ", "")],
      ["Looking at", v.looking ?? "not stated"],
      ["Compared with this step", v.ratioToStep === null ? "not stated" : `${v.ratioToStep < 10 ? v.ratioToStep.toFixed(2) : Math.round(v.ratioToStep).toLocaleString("en-US")} times the size of this step`],
      ["When and where", v.taken],
      ["Source", link(p.sourceUrl, p.sourceUrl.replace(/^https:\/\//, ""))],
      ["Checked", p.verifiedOn],
      ["Changes made", p.modifications ?? "none"],
    ];
    const dl = el("dl", { class: "sc-lb-meta" });
    for (const [k, val] of rows) dl.append(el("dt", { text: k }), el("dd", {}, val));
    const nav =
      list.length > 1
        ? el(
            "div",
            { class: "sc-lb-nav" },
            el("button", { class: "bead", type: "button", "aria-label": "Previous photo", onclick: () => go(-1) }, icon("chevronLeft", 20)),
            el("span", { class: "caption", text: `${((index % list.length) + list.length) % list.length + 1} of ${list.length}` }),
            el("button", { class: "bead", type: "button", "aria-label": "Next photo", onclick: () => go(1) }, icon("chevronRight", 20)),
          )
        : null;
    const text = el("div", { class: "sc-lb-text" }, portrait ? close : null, el("b", { text: v.title }), el("div", { class: "caption", text: p.caption }), dl, nav);
    lightbox.className = `sc-lb glass${portrait ? " portrait" : ""}`;
    lightbox.append(el("div", { class: "sc-lb-img" }, img, portrait ? null : close), text);
  }
  const onKey = (e: KeyboardEvent): void => {
    if (!lightbox) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeLightbox(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); e.stopPropagation(); go(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); go(-1); }
  };
  function openLightbox(from: HTMLElement): void {
    if (lightbox || !list.length) return;
    opener = from;
    const scrim = el("div", { class: "sc-lb-scrim" });
    scrim.addEventListener("click", closeLightbox);
    lightbox = el("figure", { class: "sc-lb glass", role: "dialog", "aria-modal": "true", "aria-label": "Enlarged photo, View from here" });
    // on the page itself, above the panel (the overlay root sits below it)
    document.body.append(scrim, lightbox);
    (lightbox as HTMLElement & { _scrim?: HTMLElement })._scrim = scrim;
    paintLightbox();
    window.addEventListener("keydown", onKey, true);
    (lightbox.querySelector(".sc-lb-close") as HTMLElement | null)?.focus();
  }
  function closeLightbox(): void {
    if (!lightbox) return;
    (lightbox as HTMLElement & { _scrim?: HTMLElement })._scrim?.remove();
    lightbox.remove();
    lightbox = null;
    window.removeEventListener("keydown", onKey, true);
    opener?.focus();
  }

  /* ------------------------------------------------------------------ open, closed, in the panel */
  function apply(): void {
    const inPanel = place === "panel";
    root.classList.toggle("in-panel", inPanel);
    hide.hidden = inPanel;
    root.hidden = place === "none" || (!inPanel && !open);
    bead.hidden = place === "none" || inPanel || open;
    bead.setAttribute("aria-expanded", String(open));
    hide.setAttribute("aria-expanded", String(open));
  }
  hide.addEventListener("click", () => api.setOpen(false, true));
  bead.addEventListener("click", () => api.setOpen(true, true));
  root.addEventListener("pointerenter", () => { hovering = true; });
  root.addEventListener("pointerleave", () => { hovering = false; });

  const api: Gallery = {
    root,
    bead,
    open,
    get remembered() { return remembered; },
    onToggle: null,
    setStep(id) {
      if (id === stepId) return;
      stepId = id;
      list = galleryFor(photos, id).photos;
      index = 0;
      elapsed = 0;
      paintBody();
      if (lightbox) closeLightbox();
    },
    setPlace(p) {
      place = p;
      apply();
    },
    setReducedMotion(on) {
      reduced = on;
      paintBody();
    },
    setOpen(on, remember) {
      open = on;
      api.open = on;
      if (remember) {
        remembered = true;
        try { localStorage.setItem(STORE_KEY, on ? "open" : "closed"); } catch { /* a convenience */ }
      }
      apply();
      api.onToggle?.();
      if (remember) (on ? hide : bead).focus?.();
    },
    tick(dt) {
      if (list.length < 2 || paused || reduced || hovering || place === "none" || (place === "stage" && !open)) return;
      if (root.matches(":focus-within") || lightbox) return;
      elapsed += dt;
      const prog = root.querySelector<HTMLElement>(".sc-gal-prog");
      if (prog) prog.style.setProperty("--p", `${Math.min(100, (elapsed / GALLERY_ADVANCE_S) * 100)}%`);
      if (elapsed >= GALLERY_ADVANCE_S) go(1);
    },
    dispose() {
      closeLightbox();
      root.remove();
      bead.remove();
    },
  };
  apply();
  return api;
}
