import type { ModelChoice } from "../ui/modelButton";
import type { AudioApi, DemoContext, DemoInstance, DemoModule, DisposableScope, FrameInfo, SharedState, Store } from "../contracts/app";
import type { PhotoRecord, SkyCoreApi } from "../contracts/core";
import { CATALOGUE_CREDIT, OPEN_METEO_CREDIT } from "../core";
import { STORM_TRACKS_CREDIT } from "../core/cyclone-sources";
import type { Stage } from "../engine/stage";
import { Panel } from "../ui/panel";
import { el, safeLink } from "../ui/dom";
import { icon } from "../ui/icons";
import { demoById, demos } from "../demos/registry";
import { buildSections, followVolume, fmtDeg, lensStateText, mountPlaceSearch, pickedPlace, type SharedDeps } from "./shared";
import { buildHud } from "./hud";
import { PROJECT_CREDIT, STUDIO_CREDIT, creditStack, methodsButton, methodsLink, panelFooterExtras, supportSlot } from "./credits";
import { SOUNDTRACK_LABEL, SOUNDTRACK_MB, downloadSoundtrack } from "./soundtrack";
import type { DiscScaleBinding } from "./discScale";
import type { FlatModelBinding } from "./flatModel";
import { resetSettings, type Settings } from "./settings";
import { kmToControl } from "./units";
import { openSettingsSheet } from "../ui/settingsSheet";
import * as THREE from "three";
import { LookLock } from "./lookLock";

type Screen = "title" | "menu" | "demo";

const PHOTO_FIELDS = ["id", "demo", "kind", "file", "caption", "author", "licence", "licenceUrl", "sourceUrl", "verifiedOn"] as const;

/** Accepts either an array or { photos: [...] }. Drops anything that is not a complete record, so a bad manifest cannot break the page. */
export function parsePhotos(json: unknown): PhotoRecord[] {
  const arr = Array.isArray(json) ? json : Array.isArray((json as { photos?: unknown })?.photos) ? (json as { photos: unknown[] }).photos : [];
  const out: PhotoRecord[] = [];
  for (const r of arr) {
    if (typeof r !== "object" || r === null) continue;
    const o = r as Record<string, unknown>;
    if (!PHOTO_FIELDS.every((k) => typeof o[k] === "string" && (o[k] as string).length > 0)) continue;
    if (o["demo"] !== "star-trails" && o["demo"] !== "sunrise-sunset" && o["demo"] !== "moon-face" && o["demo"] !== "over-the-horizon" && o["demo"] !== "lunar-eclipse" && o["demo"] !== "scale" && o["demo"] !== "cyclones") continue;
    if (typeof o["file"] === "string" && /(^|\/)\.\.(\/|$)|^[a-z]+:|^\//i.test(o["file"] as string)) continue;
    out.push(o as unknown as PhotoRecord);
  }
  return out;
}

class Scope implements DisposableScope {
  private items: Array<{ layer: THREE.Group; obj: THREE.Object3D }> = [];
  private fns: Array<() => void> = [];
  add<T extends THREE.Object3D>(layer: THREE.Group, object: T): T {
    layer.add(object);
    this.items.push({ layer, obj: object });
    return object;
  }
  onDispose(fn: () => void): void {
    this.fns.push(fn);
  }
  dispose(): void {
    for (const { layer, obj } of this.items.reverse()) {
      layer.remove(obj);
      obj.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        for (const mat of mats) {
          for (const v of Object.values(mat as unknown as Record<string, unknown>)) if (v instanceof THREE.Texture) v.dispose();
          mat.dispose();
        }
      });
    }
    this.items = [];
    for (const f of this.fns.reverse()) {
      try {
        f();
      } catch {
        /* keep disposing */
      }
    }
    this.fns = [];
  }
}

export interface ShellDeps {
  root: HTMLElement;
  stage: Stage;
  state: Store<SharedState>;
  core: SkyCoreApi;
  audio: AudioApi & { tracks?: readonly { title: string; artist: string; licence: string; file: string }[]; onVolumeChange?: (cb: (bus: "music" | "sfx", v: number) => void) => () => void };
  settings: () => Settings;
  saveSettings: (patch: Partial<Settings>) => void;
  /** The shared disc scale (ARCHITECTURE 6.10): the shell tells it which screen is open so a screen's own default applies while nothing is chosen. */
  discScale?: DiscScaleBinding;
  flatModel?: FlatModelBinding;
}

export class Shell {
  private screen: Screen = "title";
  private current: HTMLElement | null = null;
  private heroTimer = 0;
  /** Title screen only: flips the globe and the flat disc. Null elsewhere. */
  private heroToggle: (() => void) | null = null;
  /** The model bead looks again when the screen or the demo changes (whether "side by side" exists depends on the demo). */
  onScreenChange: (() => void) | null = null;
  /** True while the open demo can show both models at once (Over the horizon). */
  get compareAvailable(): boolean {
    return this.screen === "demo" && !!this.demo?.entry?.meta.compareModels;
  }
  /**
   * The model bead's choice. On the title screen it is the same flip the Earth click does (morph timing, the auto-alternate wait, the reduced-motion cross-fade);
   * everywhere else it writes the shared state, exactly as the panel's Model switch does.
   */
  chooseModel(next: ModelChoice): void {
    const st = this.d.state;
    if (this.screen === "title") {
      if (next !== "both" && next !== st.get().model) this.heroToggle?.();
      return;
    }
    this.d.audio.sfx("toggle");
    if (next === "both") st.set({ compare: true });
    else st.set({ model: next, compare: false });
  }
  private demo: { entry: ReturnType<typeof demoById>; instance: DemoInstance; scope: Scope; abort: AbortController; panel: Panel; unsub: Array<() => void> } | null = null;
  private photos: PhotoRecord[] = [];
  private photosLoaded: Promise<void> | null = null;
  private routeSeq = 0;
  private sheet: HTMLElement | null = null;
  private defaultLook = { azDeg: 180, altDeg: 20, fovDeg: 39.6 };

  /** Reset view: Outside goes back to the pin head-on with the whole model in frame; Observer to a level horizon, facing the demo's starting direction. */
  private resetView(): void {
    const d = this.d;
    d.audio.sfx("select");
    // the direction goes back to the demo's start; the lens is the viewer's own setting and stays where they put it
    if (d.state.get().view === "observer") d.state.set({ look: { ...this.defaultLook, fovDeg: d.state.get().look.fovDeg } });
    else d.stage.resetOutside();
  }

  constructor(private d: ShellDeps) {
    d.root.append(d.stage.labels.root);
    d.stage.onClick = (x, y) => this.onStageClick(x, y);
    addEventListener("hashchange", () => void this.route());
    addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.screen === "demo" && !this.sheet && (e.target === document.body || e.target === d.stage.canvas)) this.go("menu");
      if ((e.key === "r" || e.key === "R") && !e.ctrlKey && !e.metaKey && !e.altKey && this.screen === "demo" && !this.sheet && (e.target === document.body || e.target === d.stage.canvas)) {
        e.preventDefault();
        this.resetView();
      }
    });
    d.root.addEventListener("pointerover", (e) => {
      const t = (e.target as HTMLElement).closest?.(".btn, .demo-row:not(.is-soon), .chip-btn, .bead, .seg-opt");
      if (t && !(e.relatedTarget && t.contains(e.relatedTarget as Node))) d.audio.sfx("hover");
    });
    d.root.addEventListener("click", (e) => {
      const t = (e.target as HTMLElement).closest?.(".btn-primary, .demo-row:not(.is-soon)");
      if (t) d.audio.sfx("select");
    });
  }

  start(): void {
    void this.loadPhotos(); // so the credits list is complete even if the sheet is opened before any demo
    void this.route();
  }

  // ---------------------------------------------------------------- routing

  go(screen: Screen, demoId?: string): void {
    const hash = screen === "title" ? "#/" : screen === "menu" ? "#/menu" : `#/demo/${demoId}`;
    if (location.hash === hash) void this.route();
    else location.hash = hash;
  }

  private async route(): Promise<void> {
    const isOpenable = (id: string): boolean => demoById(id)?.meta.status === "ready";
    const my = ++this.routeSeq;
    const h = location.hash.replace(/^#\/?/, "");
    const [a, b0] = h.split("/");
    const b = b0?.split("?")[0]; // a demo may take parameters after a "?" (Demo 3: a, b, u, t, face)
    const wanted = new URLSearchParams(location.search).get("demo");
    // a demo that is only "coming soon" is never opened, even from a typed address
    if (!a && !b && wanted && isOpenable(wanted)) await this.showDemo(wanted, my);
    else if (a === "demo" && b && isOpenable(b)) await this.showDemo(b, my);
    else if (a === "menu" || (a === "demo" && b && demoById(b))) this.showMenu(); // a demo that is only coming soon lands on the menu
    else this.showTitle();
  }

  private swap(next: HTMLElement, screen: Screen): void {
    const prev = this.current;
    this.screen = screen;
    this.current = next;
    queueMicrotask(() => this.onScreenChange?.());
    this.d.root.append(next);
    requestAnimationFrame(() => requestAnimationFrame(() => next.classList.add("is-in")));
    if (prev) {
      prev.classList.remove("is-in");
      prev.setAttribute("inert", "");
      setTimeout(() => prev.remove(), 400);
    }
  }

  private leaveDemo(): void {
    const dm = this.demo;
    if (!dm) return;
    this.demo = null;
    queueMicrotask(() => this.onScreenChange?.());
    try {
      dm.instance.exit();
      dm.instance.dispose();
    } catch {
      /* a broken demo must not trap the shell */
    }
    dm.abort.abort();
    dm.unsub.forEach((f) => f());
    dm.scope.dispose();
    this.d.stage.labels.clear();
    this.d.stage.layers.earth.userData["dayNight"] = false;
    this.d.stage.layers.earth.userData["observerSky"] = null;
    this.d.stage.layers.earth.userData["noBackdrop"] = false;
    this.d.stage.setEarthOpacity(1);
    this.d.stage.releaseFraming();
    this.d.discScale?.setScreenDefault(undefined);
    this.d.stage.setFlatMapsEnabled(true);
    if (this.d.state.get().placeMotion) this.d.state.set({ placeMotion: "fly" });
    dm.panel.clearAll();
    this.d.state.set({ time: { ...this.d.state.get().time, playing: false } });
  }

  // ---------------------------------------------------------------- title

  private showTitle(): void {
    this.leaveDemo();
    const { stage, state } = this.d;
    stage.setTitleMode("globe");
    stage.cam.titleRate = 2.2;
    stage.shiftTarget = shiftFor(0.2);
    state.set({ view: "outside", model: "globe", time: { ...state.get().time, playing: false } });
    // The model switch is the bead beside the mute bead (G does the same); a click on the Earth itself still morphs between the two models, as a bonus.
    const spacer = el("span", { class: "title-foot-spacer", "aria-hidden": "true" });
    const begin = el("button", { class: "btn btn-primary btn-lg", type: "button", text: "Begin" });
    begin.addEventListener("click", () => {
      this.go("menu"); // Begin does nothing to sound: the mute bead is the only control for it
    });
    const about = el("button", { class: "btn btn-ghost btn-lg", type: "button", text: "Settings" });
    about.addEventListener("click", () => this.openSettings());
    const screen = el(
      "section",
      { class: "screen title-screen", "aria-labelledby": "title-h" },
      el(
        "div",
        { class: "title-block" },
        el("p", { class: "eyebrow", text: "A sky observation lab" }),
        el("h1", { class: "title-display", id: "title-h", text: "Parallax" }),
        el("p", { class: "title-sub", text: "Stand anywhere on Earth and look up. See what we observe, and what the globe and the flat disc each predict." }),
        el("div", { class: "title-menu" }, begin, about, methodsButton()),
      ),
      el(
        "footer",
        { class: "title-foot" },
        spacer,
        creditStack(),
        el("span", { class: "foot-links" }, supportSlot(), creditsLink(() => this.openSheet()), safeLocal("privacy.html", "Privacy"), safeLocal("terms.html", "Terms")),
      ),
    );
    this.swap(screen, "title");
    // The hero alternates between the two models, so the opening shows both with equal time. A click restarts the wait, so it never flips straight back.
    const startTimer = (): void => {
      clearInterval(this.heroTimer);
      this.heroTimer = window.setInterval(() => {
        if (this.screen !== "title" || this.d.state.get().reducedMotion) return;
        this.d.state.set({ model: this.d.state.get().model === "globe" ? "flat" : "globe" });
      }, 14000);
    };
    startTimer();
    let fading = false;
    this.heroToggle = () => {
      if (fading) return;
      this.d.audio.sfx("tick");
      startTimer();
      const flip = (): void => this.d.state.set({ model: this.d.state.get().model === "globe" ? "flat" : "globe" });
      if (!this.d.state.get().reducedMotion) {
        flip(); // rapid clicks just retarget: the morph moves from wherever it is toward the new model
        return;
      }
      // reduced motion: no morph, a quick cross-fade instead
      const c = this.d.stage.canvas;
      fading = true;
      c.style.transition = "opacity 120ms linear";
      c.style.opacity = "0";
      window.setTimeout(() => {
        flip();
        requestAnimationFrame(() => {
          c.style.opacity = "";
          window.setTimeout(() => {
            c.style.transition = "";
            fading = false;
          }, 130);
        });
      }, 130);
    };
    this.d.audio.playScene("title");
  }

  // ---------------------------------------------------------------- menu

  private showMenu(): void {
    this.leaveDemo();
    clearInterval(this.heroTimer);
    const { stage, state } = this.d;
    stage.setTitleMode("globe");
    stage.cam.titleRate = 1.2;
    stage.shiftTarget = shiftFor(0.22);
    state.set({ view: "outside", model: "globe", time: { ...state.get().time, playing: false } });
    const back = el("button", { class: "btn btn-ghost", type: "button" }, icon("back", 18), "Title");
    back.addEventListener("click", () => this.go("title"));
    const settings = el("button", { class: "btn btn-ghost", type: "button" }, icon("settings", 18), "Settings");
    settings.addEventListener("click", () => this.openSettings());
    const list = el("div", { class: "demo-list", role: "list" });
    const entries = [...demos].sort((a, b) => a.meta.order - b.meta.order);
    entries.forEach((e, i) => {
      if (e.meta.status !== "ready") {
        // "Coming soon": visible so people can see what is next, but not a control: no button, no focus stop, no click
        const card = el("div", { class: "demo-row is-soon", role: "listitem", "aria-disabled": "true" });
        card.style.setProperty("--i", String(i));
        card.append(
          el("span", { class: "demo-ico", "aria-hidden": "true" }, icon(e.meta.icon, 22)),
          el("span", {}, el("h3", { text: e.meta.title }), el("p", { text: e.meta.blurb })),
          el("span", { class: "demo-go demo-soon" }, "Coming soon"),
        );
        list.append(card);
        return;
      }
      const row = el("button", { class: "demo-row", type: "button", role: "listitem" });
      row.style.setProperty("--i", String(i));
      row.append(
        el("span", { class: "demo-ico", "aria-hidden": "true" }, icon(e.meta.icon, 22)),
        el("span", {}, el("h3", { text: e.meta.title }), el("p", { text: e.meta.blurb })),
        el("span", { class: "demo-go", "aria-hidden": "true" }, "Open", icon("chevronRight", 18)),
      );
      row.addEventListener("click", () => this.go("demo", e.meta.id));
      list.append(row);
    });
    // Only this list scrolls. The heading, the intro and the footer stay where they are, and the page itself never moves.
    const scroller = el("div", { class: "demo-scroll", tabindex: "-1" }, list);
    const syncFades = (): void => {
      scroller.classList.toggle("can-up", scroller.scrollTop > 1);
      scroller.classList.toggle("can-down", scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 1);
    };
    scroller.addEventListener("scroll", syncFades, { passive: true });
    new ResizeObserver(syncFades).observe(scroller);
    new ResizeObserver(syncFades).observe(list);
    const screen = el(
      "section",
      { class: "screen menu-screen", "aria-labelledby": "menu-h" },
      el("div", { class: "menu-top" }, back, settings),
      el("div", { class: "menu-head" }, el("p", { class: "eyebrow", text: "Choose an observation" }), el("h1", { id: "menu-h", text: "What would you like to look at?" }), el("p", { text: "Each one sets what we observe beside what the globe model and the flat model each predict. Photographs sit next to the geometry, with their credits." })),
      scroller,
      el("p", { class: "menu-foot", text: "Drag to look around. Scroll to zoom. Every control lives in the panel on the right." }),
    );
    this.swap(screen, "menu");
    this.d.audio.playScene("title");
    (list.querySelector<HTMLButtonElement>(".demo-row:not(:disabled)") ?? back).focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- demo

  private loadPhotos(): Promise<void> {
    this.photosLoaded ??= fetch("/photos/photos.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : []))
      .then((j: unknown) => {
        this.photos = parsePhotos(j);
      })
      .catch(() => {
        this.photos = [];
      });
    return this.photosLoaded;
  }

  private async showDemo(id: string, seq: number): Promise<void> {
    const entry = demoById(id)!;
    this.leaveDemo();
    clearInterval(this.heroTimer);
    const { stage, state, core, audio } = this.d;
    const loading = el("div", { class: "loading", role: "status", text: `Loading ${entry.meta.title}…` });
    this.d.root.append(loading);
    let mod: DemoModule;
    try {
      const [m] = await Promise.all([entry.load(), this.loadPhotos()]);
      mod = m.default;
    } catch {
      loading.remove();
      this.toast("That demo could not be loaded.");
      this.go("menu");
      return;
    }
    if (seq !== this.routeSeq) {
      loading.remove();
      return;
    }

    const panel = new Panel(entry.meta.title, panelFooterExtras());
    panel.mountPlaceSearch = (host, o) => mountPlaceSearch(host, core, audio, o);
    const scope = new Scope();
    const abort = new AbortController();
    const unsub: Array<() => void> = [];
    const overlayRoot = el("div", { class: "overlay-root" });
    const ctx: DemoContext = { state, core, stage, panel, labels: stage.labels, audio, scope, photos: this.photos, signal: abort.signal, overlayRoot };
    // this screen's own starting point for the disc scale applies while nothing is chosen (before the module is built, so it reads the right value)
    this.d.discScale?.setScreenDefault(entry.meta.defaultMatchLatDeg);
    this.d.stage.setFlatMapsEnabled(true); // round 2: every screen, and the title, draws the chosen flat map
    const instance = mod.create(ctx);
    this.demo = { entry, instance, scope, abort, panel, unsub };
    queueMicrotask(() => this.onScreenChange?.());

    state.set({ model: "globe", pickMode: false, time: { ...state.get().time, playing: false } });
    // the still decorative starfield is title-screen scenery only: inside a demo, time moves the Sun and Moon,
    // so fixed stars behind them would show a sky that never turns (reset to false on exit)
    stage.layers.earth.userData["noBackdrop"] = true;
    try {
      await instance.enter();
    } catch (e) {
      if (!abort.signal.aborted) {
        loading.remove();
        this.toast("That demo hit a problem and was closed.");
        this.go("menu");
      }
      return;
    }
    if (seq !== this.routeSeq || this.demo?.instance !== instance) {
      loading.remove();
      return;
    }
    // the look the demo starts in is the one "Reset view" returns to in the observer view
    this.defaultLook = { ...state.get().look };

    const shared: SharedDeps = {
      resetView: () => this.resetView(),
      state,
      core,
      audio,
      settings: this.d.settings,
      saveSettings: this.d.saveSettings,
      openCredits: () => this.openSheet(),
      downloadSoundtrack: () => this.saveSoundtrack(),
      mapStyle: {
        get: () => stage.earth.mapStyle,
        set: async (style) => {
          const lines = "Line art is a drawn outline. Satellite is NASA's Blue Marble photograph, the same on both models.";
          const credit = "Imagery: NASA Blue Marble, public domain.";
          const fade = state.get().reducedMotion ? 120 : 400;
          const loadingSat = style === "satellite" && !stage.earth.satelliteReady;
          if (loadingSat) panel.update("map-style", { busy: true, action: null });
          const ok = await stage.earth.setMapStyle(style, fade);
          panel.update("map-style", { busy: false });
          if (ok) {
            this.d.saveSettings({ mapStyle: style });
            panel.update("map-style", { hint: style === "satellite" ? credit : lines, action: null });
          } else {
            // the line map stays; say so where the control is, and offer another go
            panel.update("map-style", {
              value: stage.earth.mapStyle,
              hint: "The satellite map could not be loaded, so the line map stays.",
              action: { label: "Try again", onClick: () => void shared.mapStyle.set("satellite").then((r) => r && panel.update("map-style", { value: "satellite" })) },
            });
          }
          return ok;
        },
      },
    };
    panel.mount(buildSections(shared, entry, instance.sections(), this.photos, () => instance.photoQuery?.().facingAzDeg));
    panel.setTitle(entry.meta.title);
    panel.update("map-style", { hidden: state.get().view === "observer" });
    if (stage.earth.mapStyle === "satellite") panel.update("map-style", { hint: "Imagery: NASA Blue Marble, public domain." });
    const lock = new LookLock();
    const hud = buildHud({ title: entry.meta.title, moduleId: entry.meta.id, stage, state, core, lock, onBack: () => this.go("menu") });
    let ghosted = 0;
    const screen = el("section", { class: "screen demo-screen", "aria-label": entry.meta.title }, hud.top, hud.note, hud.observer, overlayRoot, panel.root);
    panel.setBack(() => this.go("menu"));
    panel.onCollapseChange = (c) => screen.classList.toggle("rail", c);
    loading.remove();
    this.swap(screen, "demo");
    this.d.audio.playScene("demo");

    // Wire it up: shared state to panel controls and the demo, the frame loop to the demo and the HUD.
    unsub.push(
      state.subscribe((next, prev) => {
        if (next.model !== prev.model || next.compare !== prev.compare) panel.update("model", { value: entry.meta.compareModels && next.compare ? "both" : next.model });
        if (next.view !== prev.view) {
          panel.update("view", { value: next.view });
          panel.update("map-style", { hidden: next.view === "observer" }); // the map is only seen from outside
        }
        if (next.place !== prev.place) {
          panel.update("place-readout", { value: next.place.name });
          panel.update("place-coords", { value: `${fmtDeg(next.place.lat, "N", "S")}, ${fmtDeg(next.place.lon, "E", "W")}` });
        }
        if (next.look.fovDeg !== prev.look.fovDeg) panel.update("lens", { value: next.look.fovDeg }); // the wheel moves it too
        if (next.look.fovDeg !== prev.look.fovDeg || next.view !== prev.view) panel.update("lens", { hint: lensStateText(next.look.fovDeg, next.view) });
        if (next.pickMode !== prev.pickMode) panel.update("pick-mode", { value: next.pickMode });
        if (next.flat !== prev.flat) {
          panel.update("p-sun-h", { value: kmToControl(next.flat.sunHeightKm) });
          panel.update("p-sun-d", { value: kmToControl(next.flat.sunDiameterKm) });
          panel.update("p-light-r", { value: kmToControl(next.flat.lightRadiusKm) });
          panel.update("p-star-h", { value: kmToControl(next.flat.starApexHeightKm) });
          panel.update("p-dome", { value: next.flat.starSurface === "dome" });
        }
        instance.onShared?.(next, prev);
      }),
      stage.onFrame((f: FrameInfo) => {
        instance.update(f);
        // look lock-on (round 3 item 1): the demo says where its body is, the lock decides what to write
        if (instance.lockTarget) {
          const target = instance.lockTarget(f);
          const observer = f.mode === "observer";
          const look = state.get().look;
          const w = lock.update(target, look, observer);
          if (w) state.set({ look: { ...look, azDeg: w.azDeg, altDeg: w.altDeg } });
          const g = lock.groundGhost(target, observer);
          if (Math.abs(g - ghosted) > 0.002) {
            ghosted = g;
            stage.setEarthOpacity(1 - 0.78 * g);
          }
        }
        hud.update(f);
      }),
      followVolume(this.d.audio, panel), // the player's volume slider (and the Settings sheet's) move the panel's Sound sliders too
    );
    stage.shiftTarget = shiftFor(-0.12);
    stage.syncCameraToState(true);
  }

  private onStageClick(x: number, y: number): void {
    // on the title screen, a click on the Earth itself flips it between the globe and the flat disc
    if (this.screen === "title") {
      if (this.d.stage.hitsEarth(x, y)) this.heroToggle?.();
      return;
    }
    const s = this.d.state.get();
    if (this.screen !== "demo" || !s.pickMode) return;
    const p = this.d.stage.pick(x, y);
    if (p) {
      this.d.audio.sfx("select");
      this.d.state.set({ place: pickedPlace(p.lat, p.lon) });
    }
  }

  // ---------------------------------------------------------------- settings sheet (round 3) and credits sheet

  private settingsSheet: { close(): void } | null = null;

  /** The global Settings sheet (design docs/design/settings.html). Same shared settings the demo panels use. */
  openSettings(): void {
    if (this.settingsSheet || this.sheet) return;
    this.settingsSheet = openSettingsSheet({
      root: this.d.root,
      settings: this.d.settings,
      save: this.d.saveSettings,
      reset: () => {
        const s = resetSettings();
        this.d.discScale?.refresh();
        this.d.flatModel?.refresh();
        return s;
      },
      state: this.d.state,
      audio: this.d.audio,
      stage: this.d.stage,
      applyMotion: () => applyMotion(this.d.state, this.d.settings().motion),
      onClose: () => {
        this.settingsSheet = null;
      },
    });
  }

  /** Credits: what the site is, its sources, photographs, music and software. (Motion and quality moved to Settings.) */
  showCredits(): void {
    this.openSheet();
  }

  private openSheet(): void {
    if (this.sheet || this.settingsSheet) return;
    const opener = document.activeElement as HTMLElement | null;
    const close = (): void => {
      this.sheet?.remove();
      this.sheet = null;
      document.removeEventListener("keydown", onKey, true);
      opener?.focus?.({ preventScroll: true });
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      } else if (e.key === "Tab" && this.sheet) {
        const f = [...this.sheet.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)")];
        if (!f.length) return;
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
    const list = (items: string[]): HTMLElement => {
      const ul = el("ul");
      for (const t of items) ul.append(el("li", { text: t }));
      return ul;
    };
    const photoCredits = el("ul");
    for (const p of this.photos) {
      const li = el("li");
      li.append(`${p.caption}: ${p.author}, `, safeLink(p.licenceUrl, p.licence), " · ", safeLink(p.sourceUrl, "source"));
      photoCredits.append(li);
    }
    const tracks = this.d.audio.tracks ?? [];
    const closeBtn = el("button", { class: "btn btn-primary", type: "button", text: "Done" });
    closeBtn.addEventListener("click", close);
    // "Download the soundtrack": the music is Kyle's own, free to use with credit. Progress and errors show in a line under the button.
    const dlBtn = el("button", { class: "btn btn-ghost", type: "button", id: "download-soundtrack", text: SOUNDTRACK_LABEL });
    const dlStatus = el("p", { class: "dl-status", role: "status", "aria-live": "polite" });
    dlBtn.addEventListener("click", () => {
      void this.saveSoundtrack((text, kind) => {
        dlStatus.textContent = text;
        dlStatus.classList.toggle("is-error", kind === "error");
        dlBtn.disabled = kind === "progress";
      });
    });
    const soundtrackBlock = el(
      "div",
      { class: "dl-block" },
      el("p", { class: "dl-note" }, "All the music is by Kyle Davis and free to use under ", safeLink("https://creativecommons.org/licenses/by/4.0/", "CC BY 4.0"), ": credit \"Kyle Davis\". ", `The zip is about ${SOUNDTRACK_MB} MB: every track, tagged, with a licence file.`),
      dlBtn,
      dlStatus,
    );
    const sheet = el(
      "div",
      { class: "sheet", role: "dialog", "aria-modal": "true", "aria-labelledby": "sheet-h" },
      el("h2", { id: "sheet-h", text: "Credits" }),
      el("h3", { text: "About this site" }),
      el("p", { text: "Parallax sets what cameras record beside what each model of the Earth predicts. It shows the geometry of each model and the photographs, and leaves the conclusion to you." }),
      el("p", { class: "studio-line" }, `${PROJECT_CREDIT}.`),
      el("p", { class: "studio-line", text: `${STUDIO_CREDIT}.` }),
      el("p", {}, "Contact: ", el("a", { class: "link-quiet", href: "mailto:info@seriousgoosemedia.com", text: "info@seriousgoosemedia.com" })),
      el("p", { class: "support-row" }, supportSlot()), // hidden until Kyle confirms where it should point
      el("h3", { text: "Sources" }),
      list([CATALOGUE_CREDIT, OPEN_METEO_CREDIT, STORM_TRACKS_CREDIT, "Coastlines: Natural Earth (public domain), via the world-atlas package.", "Sky positions are computed in the page from standard formulas (sidereal time, precession, solar position)."]),
      (() => {
        const ul = el("ul");
        const bm = el("li");
        bm.append("Satellite map: ", safeLink("https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/", "Blue Marble: Next Generation with Topography and Bathymetry, July 2004"), ", NASA Earth Observatory. NASA content is generally not subject to copyright in the United States (", safeLink("https://www.nasa.gov/nasa-brand-center/images-and-media/", "NASA Images and Media Usage Guidelines"), "). Resampled to 4096 × 2048 and recompressed; colours unchanged. NASA does not endorse this site.");
        const sun = el("li");
        sun.append("Observed size of the sun: ", safeLink("https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html", "NASA Sun Fact Sheet"), " (NSSDCA), apparent diameter from Earth.");
        ul.append(bm, sun);
        const moon = el("li");
        moon.append("Moon map: ", safeLink("https://science.nasa.gov/svs/cgi-moon-kit/", "CGI Moon Kit (SVS 4720)"), ", NASA's Scientific Visualization Studio. Visualizer: Ernie Wright (USRA). Data: Lunar Reconnaissance Orbiter Camera (LROC), Arizona State University, with a laser-albedo fill beyond 70° latitude. NASA content is generally not subject to copyright in the United States (", safeLink("https://www.nasa.gov/nasa-brand-center/images-and-media/", "NASA Images and Media Usage Guidelines"), "). Metadata removed; picture unchanged. Made for looks, not for science. NASA does not endorse this site.");
        const moonSize = el("li");
        moonSize.append("Observed size of the Moon: ", safeLink("https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html", "NASA Moon Fact Sheet"), " (NSSDCA).");
        const ball = el("li", { text: "Volleyball texture: original artwork made for this project, drawn by a script (scripts/wilson-texture/make_wilson.py), MIT licence." });
        ul.append(moon, moonSize, ball);
        return ul;
      })(),
      this.photos.length ? el("h3", { text: "Photographs" }) : null,
      this.photos.length ? photoCredits : null,
      tracks.length ? el("h3", { text: "Music" }) : null,
      tracks.length ? list(tracks.map((t) => `${t.title}, ${t.artist} (${t.licence})`)) : null,
      tracks.length ? soundtrackBlock : null,
      el("h3", { text: "Software and type" }),
      list(["three.js (MIT), Vite (MIT).", "Fonts: Instrument Serif and Geist, SIL Open Font License 1.1, self-hosted."]),
      el("p", {}, methodsLink(), " · ", safeLocal("privacy.html", "Privacy"), " · ", safeLocal("terms.html", "Terms")),
      el("div", { class: "sheet-actions" }, closeBtn),
    );
    const backdrop = el("div", { class: "sheet-backdrop", role: "presentation" }, sheet);
    backdrop.addEventListener("pointerdown", (e) => {
      if (e.target === backdrop) close();
    });
    this.sheet = backdrop;
    this.d.root.append(backdrop);
    document.addEventListener("keydown", onKey, true);
    closeBtn.focus();
  }

  /** Builds and saves the soundtrack zip. Without a reporter it shows one toast that is updated as the tracks arrive. */
  saveSoundtrack(report?: (text: string, kind: "progress" | "done" | "error") => void): Promise<void> {
    let toast: HTMLElement | null = null;
    const viaToast = (text: string, kind: "progress" | "done" | "error"): void => {
      if (!toast) {
        toast = el("div", { class: "toast", role: "status" });
        this.d.root.append(toast);
      }
      toast.textContent = text;
      if (kind !== "progress") {
        const t = toast;
        setTimeout(() => t.remove(), 4200);
      }
    };
    return downloadSoundtrack(this.d.audio.tracks ?? [], report ?? viaToast);
  }

  toast(text: string): void {
    const t = el("div", { class: "toast", role: "status", text });
    this.d.root.append(t);
    setTimeout(() => t.remove(), 4200);
  }
}

/** Centre-of-scene shift as a share of the width: none on phones, where the panel is a bottom sheet. */
const shiftFor = (f: number): number => (window.innerWidth < 760 ? 0 : f);

function safeLocal(href: string, text: string): HTMLElement {
  return el("a", { class: "link-quiet", href, text });
}

/** A quiet text button in the footer links that opens the Credits sheet. */
function creditsLink(open: () => void): HTMLElement {
  const b = el("button", { class: "link-quiet link-button", type: "button", text: "Credits" });
  b.addEventListener("click", open);
  return b;
}

export function applyMotion(state: Store<SharedState>, motion: Settings["motion"]): void {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const reduced = motion === "reduced" || (motion === "auto" && mq);
  document.documentElement.classList.toggle("reduced-motion", reduced);
  state.set({ reducedMotion: reduced });
}

