// Demo 7: A sense of scale (ARCHITECTURE 6.9, design: docs/design/demo-scale.html on origin/design-scale). A guided tour of side-view frames, each centred on one object at true size,
// standing on an Earth with no hills. The flat model's level line and the globe's curve are drawn together; at every step the camera zooms out so the object fills about the same
// share of the screen, and the gap between the line and the curve changes with it.
// This file is the module wiring. The picture is a function of one number, p (camera.ts); the figures all come from core/scale.ts; the drawing is draw.ts.
import type { DemoContext, DemoInstance, DemoModule, FrameInfo, PanelSection } from "../../contracts/app";
import { K_PRESETS } from "../../core/horizon";
import { scaleFacts, type ScaleFacts } from "../../core/scale";
import { currentUnits } from "../../app/units";
import { el } from "../../ui/dom";
import { Mover, TOUR_STEPS, frameAt, layoutIdFor, stageBox, travelSeconds, type LayoutId, type StageBox } from "./camera";
import { DEFAULT_PALETTE, drawScene, type ModelMode, type Palette } from "./draw";
import { createGallery } from "./gallery";
import { meta } from "./meta";
import { renderFactCard, renderSources, stepBar, stepCard } from "./ui";
import "./scale.css";

const STANDARD_K = K_PRESETS.find((p) => p.id === "standard")!.k;
const FADE_S = 0.25;

const cssPx = (name: string, fallback: number): number => {
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(v) ? v : fallback;
};
const cssColour = (name: string, fallback: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

function create(ctx: DemoContext): DemoInstance {
  const { state, stage, scope, audio } = ctx;
  const steps = TOUR_STEPS;
  const n = steps.length;
  let units = currentUnits();
  let refraction = false;
  let box: StageBox | null = null;
  let layoutId: LayoutId = "desktop";
  let size = { w: 0, h: 0, dpr: 1, reserve: 0 };
  let dirty = true;
  let fade = 1;
  let settled = 0; // the whole step the card is showing
  let palette: Palette = DEFAULT_PALETTE;
  let font = "system-ui, sans-serif";

  const factCache = new Map<string, ScaleFacts>();
  const factsFor = (id: string): ScaleFacts => {
    const key = `${layoutId}:${id}`;
    let f = factCache.get(key);
    if (!f) {
      f = scaleFacts(id, { layout: layoutId, k: STANDARD_K });
      factCache.set(key, f);
    }
    return f;
  };

  const mover = new Mover(n, (a, b) => (box ? travelSeconds(a, b, box, steps) : 1.2), () => state.get().reducedMotion === true);

  // ---------------------------------------------------------------- the DOM
  const canvas = el("canvas", { class: "sc-canvas", "aria-hidden": "true" });
  const scene = el("div", { class: "sc-scene", role: "img", "aria-label": "" }, canvas);
  const eyebrow = el("span", { class: "eyebrow", text: "" });
  const titleH = el("h2", { class: "sc-title-h" });
  const titleP = el("p", { class: "sc-title-p" });
  const title = el("div", { class: "sc-title glass" }, eyebrow, titleH, titleP);
  const bar = stepBar(steps, units);
  const card = stepCard(n);
  const factHost = el("div", { class: "sc-fact", "aria-live": "polite", "aria-atomic": "true" });
  const sourcesHost = el("div", { class: "sc-sources-host" });
  const barSlot = el("div", { class: "sc-bar-slot" });
  const galSlot = el("div", { class: "sc-gal-slot" });
  const gallery = createGallery(ctx.photos, { startOpen: window.innerWidth - cssPx("--panel-w-expanded", 340) - 32 > 640 });
  let galleryReduced = false;
  gallery.onToggle = () => { dirty = true; };
  const root = ctx.overlayRoot;
  root.classList.add("sc-root");
  root.append(scene, title, bar.root, gallery.root, gallery.bead);

  const ctx2d = canvas.getContext("2d");

  // ---------------------------------------------------------------- the model, the card and the picture
  const mode = (): ModelMode => (state.get().compare ? "both" : state.get().model);
  const refreshCard = (): void => {
    const i = Math.max(0, Math.min(n - 1, Math.round(mover.p)));
    settled = i;
    const step = steps[i]!;
    const f = factsFor(step.id);
    const place = box ? frameAt(i, box, steps).place : null;
    renderFactCard(factHost, { facts: f, units, dropPx: place && f.dropAtEdgeM !== null ? f.dropAtEdgeM * place.s : null, refraction });
    renderSources(sourcesHost, step);
    card.set(i, step);
    card.setEnds(i === 0, i === n - 1);
    eyebrow.textContent = `Step ${i + 1} of ${n}`;
    titleH.textContent = step.label;
    titleP.textContent = step.measuredAs;
    scene.setAttribute("aria-label", `${step.label}, drawn to scale with the globe surface and the flat level line`);
    gallery.setStep(step.id);
  };

  const sync = (): void => {
    bar.setP(mover.p);
    bar.setPlaying(mover.playing);
    dirty = true;
  };

  /** Where the picture may sit: left of the panel on a wide screen, the whole width above the sheet on a phone. */
  const sheetReserve = (): number => {
    const p = document.querySelector(".panel");
    const top = p ? p.getBoundingClientRect().top : window.innerHeight - 200;
    return Math.max(80, window.innerHeight - top + 8);
  };
  const measure = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const margin = cssPx("--panel-margin", 16);
    const panelW = cssPx("--panel-w-expanded", 340);
    const phoneScreen = w <= 640;
    const x1 = phoneScreen ? w : w - panelW - 2 * margin;
    const id = layoutIdFor(x1);
    // compact: the free region is as narrow as a phone's, so the tour bar lives in the panel and the title is a small chip
    const phone = id === "phone";
    // on a phone the picture sits above the sheet, wherever the sheet is (open or collapsed)
    const reserve = phoneScreen ? sheetReserve() : phone ? 24 : 132;
    if (box && w === size.w && h === size.h && dpr === size.dpr && Math.abs(reserve - size.reserve) < 2) return;
    size = { w, h, dpr, reserve };
    layoutId = id;
    box = stageBox({ w, h, x0: 0, x1, reserveBottom: reserve }, id);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    // the step bar on the stage starts clear of the beads; on a phone it lives in the panel's sheet
    root.classList.toggle("sc-compact", phone);
    root.classList.toggle("sc-phone", phoneScreen);
    if (phone) barSlot.append(bar.root);
    else if (bar.root.parentElement !== root) root.append(bar.root);
    // the gallery is a row in the sheet on a phone (when the sheet has its slot), a corner card on the stage otherwise
    if (phoneScreen && galSlot.isConnected) {
      galSlot.append(gallery.root);
      gallery.setPlace("panel");
    } else if (phoneScreen) {
      // the window shrank to a phone's after the page loaded wide: the sheet has no row for it, so it is not shown rather than floating over the picture (a reload gives the row)
      gallery.setPlace("none");
    } else {
      if (gallery.root.parentElement !== root) root.append(gallery.root, gallery.bead);
      gallery.setPlace("stage");
    }
    root.style.setProperty("--sc-bar-right", `${w - x1 + margin}px`);
    factCache.clear();
    refreshCard();
    dirty = true;
  };

  // ---------------------------------------------------------------- controls
  const goTo = (step: number): void => {
    audio.sfx("tick");
    mover.moveTo(step);
    sync();
  };
  bar.onSlide = (p) => {
    mover.stopTour();
    mover.set(p);
    sync();
  };
  bar.onCommit = () => {
    refreshCard();
    writeStepToUrl();
  };
  bar.onPrev = card.onPrev = () => goTo(mover.nextWhole(-1));
  bar.onNext = card.onNext = () => goTo(mover.nextWhole(1));
  bar.onKeyStep = (d) => goTo(d === "first" ? 0 : d === "last" ? n - 1 : mover.nextWhole(d));
  const togglePlay = (): void => {
    audio.sfx("toggle");
    if (mover.playing) mover.stopTour();
    else mover.play();
    sync();
  };
  bar.onPlay = togglePlay;
  mover.onArrive = (i) => {
    refreshCard();
    if (state.get().reducedMotion === true) fade = 0;
    writeStepToUrl(i);
    sync();
  };

  /** The step can be shared: ?step=9 opens on the ninth (a number from 1 to N), written when a step settles. */
  function writeStepToUrl(i = Math.round(mover.p)): void {
    try {
      const u = new URL(location.href);
      u.searchParams.set("step", String(i + 1));
      history.replaceState(history.state, "", u);
    } catch {
      /* a link is a convenience */
    }
  }
  const initialStep = (): number => {
    const q = Number(new URLSearchParams(location.search).get("step"));
    return Number.isFinite(q) && q >= 1 && q <= n ? q - 1 : 0;
  };

  const onKey = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const t = e.target as HTMLElement | null;
    const tag = t?.tagName;
    const free = !t || t === document.body || root.contains(t);
    if (!free || tag === "TEXTAREA" || tag === "SELECT" || (tag === "INPUT" && (t as HTMLInputElement).type !== "range")) return;
    const k = e.key;
    if (k === "ArrowLeft" || k === "a" || k === "A") { e.preventDefault(); goTo(mover.nextWhole(-1)); }
    else if (k === "ArrowRight" || k === "d" || k === "D") { e.preventDefault(); goTo(mover.nextWhole(1)); }
    else if (k === "Home") { e.preventDefault(); goTo(0); }
    else if (k === "End") { e.preventDefault(); goTo(n - 1); }
    else if ((k === " " || k === "k" || k === "K") && tag !== "BUTTON") { e.preventDefault(); togglePlay(); }
  };

  // ---------------------------------------------------------------- the panel
  const sections = (): PanelSection[] => [
    {
      id: "sc-tour",
      title: "The tour",
      icon: "sliders",
      defaultOpen: true,
      controls: [
        { type: "custom", id: "sc-bar-slot", label: "Tour controls", mount(host) { host.append(barSlot); return { dispose() {} }; } },
        { type: "custom", id: "sc-step-card", label: "Step", mount(host) { host.append(card.root); return { dispose() {} }; } },
        { type: "custom", id: "sc-fact-host", label: "This step", mount(host) { host.append(factHost); return { dispose() {} }; } },
      ],
    },
    ...(window.innerWidth <= 640
      ? [{
          id: "sc-gallery",
          title: "View from here",
          icon: "image" as const,
          collapsible: true,
          defaultOpen: false,
          controls: [{ type: "custom" as const, id: "sc-gal-slot", label: "View from here", mount(host: HTMLElement) { host.append(galSlot); return { dispose() {} }; } }],
        }]
      : []),
    {
      id: "sc-air",
      title: "Light bending",
      icon: "sparkle",
      collapsible: true,
      defaultOpen: false,
      controls: [
        {
          type: "segmented", id: "sc-k", label: "Refraction",
          value: refraction ? "std" : "geo",
          options: [{ value: "geo", label: "Geometric, k = 0" }, { value: "std", label: `Standard, k = ${STANDARD_K.toFixed(3)}` }],
          onChange: (v) => { audio.sfx("toggle"); refraction = v === "std"; refreshCard(); },
        },
        { type: "note", id: "sc-k-note", label: "Refraction", text: "Geometric is a straight-line cut with no atmosphere, the same as Over the horizon's default. Standard adds the usual refraction to the horizon figures only; the drawing stays geometric." },
      ],
    },
    {
      id: "sc-sources",
      title: "Where the sizes come from",
      icon: "list",
      collapsible: true,
      defaultOpen: false,
      controls: [{ type: "custom", id: "sc-sources-host", label: "Sources", mount(host) { host.append(sourcesHost); return { dispose() {} }; } }],
    },
  ];

  // ---------------------------------------------------------------- the frame
  function paint(): void {
    if (!ctx2d || !box) return;
    ctx2d.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    ctx2d.clearRect(0, 0, size.w, size.h);
    // the open gallery card is on the page: tags keep clear of it
    let avoid: { x0: number; y0: number; x1: number; y1: number } | null = null;
    if (!gallery.root.hidden && !gallery.root.classList.contains("in-panel")) {
      const r = gallery.root.getBoundingClientRect();
      if (r.width > 0) avoid = { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom };
    }
    // the title card is on the page too, and the earlier objects' labels keep out of it
    const keepClear: { x0: number; y0: number; x1: number; y1: number }[] = [];
    const tr = root.querySelector(".sc-title")?.getBoundingClientRect();
    if (tr && tr.width > 0) keepClear.push({ x0: tr.left, y0: tr.top, x1: tr.right, y1: tr.bottom });
    drawScene(ctx2d, { w: size.w, h: size.h, box, frame: frameAt(mover.p, box, steps), steps, facts: factsFor, mode: mode(), units, font, palette, fade, avoid, keepClear });
  }

  function update(f: FrameInfo): void {
    measure();
    const u = currentUnits();
    if (u !== units) {
      units = u;
      bar.setUnits(u);
      refreshCard();
      dirty = true;
    }
    const rm = state.get().reducedMotion === true;
    if (rm !== galleryReduced) {
      galleryReduced = rm;
      gallery.setReducedMotion(rm);
    }
    gallery.tick(f.dt);
    if (mover.tick(f.dt)) {
      bar.setP(mover.p);
      bar.setPlaying(mover.playing);
      dirty = true;
    }
    if (fade < 1) {
      fade = Math.min(1, fade + f.dt / FADE_S);
      dirty = true;
    }
    if (dirty) {
      dirty = false;
      paint();
    }
  }

  const debug = {
    get p() { return mover.p; },
    set: (p: number) => { mover.stopTour(); mover.set(p); refreshCard(); sync(); },
    goTo: (i: number) => { mover.moveTo(i); sync(); },
    get box() { return box; },
    get settled() { return settled; },
    get steps() { return steps; },
    frame: () => (box ? frameAt(mover.p, box, steps) : null),
    facts: (id: string) => factsFor(id),
    get playing() { return mover.playing; },
    play: togglePlay,
    layout: () => layoutId,
  };

  return {
    sections,
    async enter() {
      const w = window as unknown as { __parallax?: Record<string, unknown> };
      w.__parallax ??= {};
      w.__parallax["scale"] = debug;
      scope.onDispose(() => { if (w.__parallax) delete w.__parallax["scale"]; });
      palette = { globe: cssColour("--model-globe", DEFAULT_PALETTE.globe), flat: cssColour("--model-flat", DEFAULT_PALETTE.flat), ivory: cssColour("--ivory-100", DEFAULT_PALETTE.ivory), ivory3: cssColour("--ivory-300", DEFAULT_PALETTE.ivory3), ink: DEFAULT_PALETTE.ink };
      font = getComputedStyle(document.body).fontFamily || font;
      stage.setPinVisible?.(false);
      const before = state.get();
      scope.onDispose(() => {
        stage.setPinVisible?.(true);
        stage.setMainPassEnabled?.(true);
        state.set({ compare: before.compare ?? false, view: before.view, placeMotion: before.placeMotion ?? "fly" });
      });
      state.set({ compare: true, view: "outside", pickMode: false });
      scope.onDispose(
        state.subscribe((nx, pv) => {
          if (nx.model !== pv.model || nx.compare !== pv.compare) dirty = true;
          if (nx.view !== "outside") state.set({ view: "outside" });
        }),
      );
      // the 3D pass is off: this demo's picture is its own canvas, drawn over a cleared stage
      stage.setMainPassEnabled?.(false);
      window.addEventListener("keydown", onKey);
      scope.onDispose(() => window.removeEventListener("keydown", onKey));
      scope.onDispose(() => { root.classList.remove("sc-root", "sc-phone", "sc-compact"); root.style.removeProperty("--sc-bar-right"); gallery.dispose(); });
      measure();
      // wide enough for the card beside the picture: open; otherwise a bead (unless the person has chosen)
      if (!gallery.remembered) gallery.setOpen(window.innerWidth - cssPx("--panel-w-expanded", 340) - 32 > 640, false);
      mover.set(initialStep());
      refreshCard();
      sync();
    },
    update,
    exit() {
      mover.stopTour();
    },
    dispose() {
      stage.setPinVisible?.(true);
      stage.setMainPassEnabled?.(true);
    },
  };
}

const demo: DemoModule = { meta, create };
export default demo;
