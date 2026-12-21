import { createStore } from "./app/store";
import { AudioManager } from "./app/audio";
import { applyMotion, Shell } from "./app/shell";
import { HERVEY_BAY } from "./app/places";
import { bindDiscScale, setActiveDiscScale } from "./app/discScale";
import { bindFlatModel, setActiveFlatModel } from "./app/flatModel";
import { currentSettings, lensFromLink, updateSettings, type Settings } from "./app/settings";
import type { SharedState } from "./contracts/app";
import * as core from "./core";
import { Stage } from "./engine/stage";
import { el } from "./ui/dom";
import { mountModelButton } from "./ui/modelButton";
import { FLAT_MAP_WHAT_IF, METHODS_FLAT_MAPS_HREF } from "./ui/flatMapControl";
import { parseFlatModel } from "./core/flat-models";
import { mountFullscreenButton } from "./ui/fullscreenButton";
import { mountPlayer } from "./ui/player";
import { bindMediaSession } from "./app/mediaSession";
import { mountSoundTip } from "./ui/soundTip";
import { armFirstGesture } from "./app/soundStart";
import "./styles/app.css";

function fatal(root: HTMLElement, text: string): void {
  root.append(el("div", { class: "fatal", role: "alert" }, el("div", {}, el("h1", { text: "Parallax can't start" }), el("p", { text }))));
}

function webglOk(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

function boot(): void {
  const ui = document.getElementById("ui") as HTMLElement;
  const canvas = document.getElementById("stage") as HTMLCanvasElement;
  if (!webglOk()) {
    fatal(ui, "This page draws with WebGL, and your browser or device has it turned off or doesn't support it. Try a current version of Chrome, Edge, Firefox or Safari.");
    return;
  }
  let settings: Settings = currentSettings();
  const state = createStore<SharedState>({
    place: HERVEY_BAY,
    model: "globe",
    view: "outside",
    look: { azDeg: 180, altDeg: 20, fovDeg: lensFromLink(location.search, location.hash) ?? settings.lensFovDeg },
    time: { epochMs: Date.now(), rateSecPerSec: 1800, playing: false },
    flat: { ...core.DEFAULT_FLAT_PARAMS },
    quality: settings.quality,
    reducedMotion: false,
    pickMode: false,
  });
  applyMotion(state, settings.motion);
  // the disc scale: one shared setting, saved in settings and mirrored into state.flat.matchLatDeg (ARCHITECTURE 6.10)
  const discScale = bindDiscScale(state, {
    get: () => currentSettings().matchLatDeg,
    save: (v) => {
      settings = updateSettings({ matchLatDeg: v });
    },
  });
  setActiveDiscScale(discScale);
  // the flat model (which flat map the flat side uses): one shared setting, saved in settings and mirrored into state.flat.model (ARCHITECTURE 6.11, D60)
  const flatModel = bindFlatModel(state, {
    get: () => currentSettings().flatModel,
    save: (v) => {
      settings = updateSettings({ flatModel: v });
    },
  });
  setActiveFlatModel(flatModel);
  // the lens is remembered: whatever the slider or the wheel sets is saved (a moment after the last change)
  let lensSaveTimer = 0;
  state.subscribe((n, p) => {
    if (n.look.fovDeg === p.look.fovDeg) return;
    clearTimeout(lensSaveTimer);
    lensSaveTimer = window.setTimeout(() => {
      settings = updateSettings({ lensFovDeg: state.get().look.fovDeg });
    }, 400);
  });
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => applyMotion(state, settings.motion));

  const audio = new AudioManager();
  audio.setVolume("music", settings.music);
  audio.setVolume("sfx", settings.sfx);
  audio.setMuted(settings.muted); // a first visit, or one left muted, is silent; the bead (or M) is how it is turned on
  audio.setShuffle(settings.shuffle);
  // The mute bead, grown into a mini player (a long press opens it). A short press on the bead still just mutes.
  const player = mountPlayer(document.body, audio, {
    saveMuted: (muted) => {
      settings = updateSettings({ muted });
    },
    saveMusic: (music) => {
      settings = updateSettings({ music });
    },
    saveShuffle: (shuffle) => {
      settings = updateSettings({ shuffle });
    },
  });
  bindMediaSession(audio, { play: () => void player.play(), pause: () => player.pause(), next: () => void player.next(), prev: () => void player.prev() });
  // A visit that left sound on: the bead shows "on", and the music begins at the first click or key press anywhere (Begin counts).
  armFirstGesture(audio, window, (e) => player.root.contains(e.target as Node | null) || (e instanceof KeyboardEvent && (e.key === "m" || e.key === "M")));
  mountSoundTip(document.body, () => audio.isMuted);
  void audio.preload();

  let stage: Stage;
  try {
    stage = new Stage(canvas, state, core, settings.quality !== "low");
  } catch {
    fatal(ui, "The 3D view could not be created. Your graphics driver may have refused WebGL.");
    return;
  }
  stage.bindInput();
  if (settings.mapStyle === "satellite") void stage.earth.setMapStyle("satellite");
  stage.autoPerfOn = new URLSearchParams(location.search).get("perf") !== "off";
  stage.start();

  const shell = new Shell({
    root: ui,
    stage,
    state,
    core,
    audio,
    settings: () => currentSettings(),
    saveSettings: (patch) => {
      settings = updateSettings(patch);
    },
    discScale,
    flatModel,
  });
  // the model switch as a bead beside the mute bead, on every screen; the panel's Model switch reads and writes the same state
  const modelBead = mountModelButton(document.body, { state, compareAvailable: () => shell.compareAvailable, choose: (c) => shell.chooseModel(c) });
  // the title shows which flat map is chosen, as a chip beside the model bead (Aditya, flat-states): only while the flat model shows and the map is a what-if
  // full screen, beside the model bead (F); not shown where the browser cannot do it
  mountFullscreenButton(document.body);
  const titleChip = el("a", { class: "fm-title-chip", hidden: "" }, el("span", { class: "fm-chip is-whatif" }));
  titleChip.setAttribute("href", METHODS_FLAT_MAPS_HREF);
  document.body.append(titleChip);
  const paintTitleChip = (): void => {
    const s = state.get();
    const wi = FLAT_MAP_WHAT_IF[parseFlatModel(s.flat.model)];
    const on = s.model === "flat" && wi !== null && document.querySelector(".title-screen") !== null;
    titleChip.hidden = !on;
    if (on && wi) titleChip.firstElementChild!.textContent = wi.chip;
  };
  state.subscribe(paintTitleChip);
  shell.onScreenChange = () => {
    modelBead.refresh();
    paintTitleChip();
  };
  shell.start();
  // a handle for the console and the test harness
  (window as unknown as { __parallax?: unknown }).__parallax = { state, stage, audio };
}

boot();
