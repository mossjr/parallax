import type { AudioApi, Control, DemoEntry, PanelHandle, PanelSection, SharedState, Store } from "../contracts/app";
import { LENS_MARKS, LENS_MAX_DEG, LENS_MIN_DEG, LENS_NOTES, RECTILINEAR_MAX_DEG, describeLens } from "../core/lens";
import type { PhotoRecord, Place, PlaceSearch, SkyCoreApi } from "../contracts/core";
import { clear, el, nextId } from "../ui/dom";
import { icon } from "../ui/icons";
import type { Settings } from "./settings";
import { fmtKm, kmSlider } from "./units";
import { FLAT_PARAM_RANGES } from "../core/ranges";
import { photoControl } from "./photo";
import { discScaleSection, type DiscScaleSectionOptions } from "../ui/discScaleControl";
import { flatMapSection } from "../ui/flatMapControl";
import { activeFlatModel } from "./flatModel";
import { unusedLineControl, type UnusedRule } from "./flatGate";
import type { FlatModelId } from "../contracts/core";
import { activeDiscScale } from "./discScale";
import { quickPlaceAt, quickPlaceGroups } from "./places";

/** The panel sections every demo gets. Demos supply only their own. Order on screen: place, model, view, (demo), photos, parameters, sound. */

// The quick places (and the start place, Hervey Bay) live in ./places, one list for every demo.

/** A clicked point has no name or zone. Whole-hour zones from longitude give a clock that is close enough (labelled "approximate" in the UI). */
export function pickedPlace(lat: number, lon: number): Place {
  const hours = Math.max(-12, Math.min(12, Math.round(lon / 15)));
  const timezone = hours === 0 ? "Etc/GMT" : `Etc/GMT${hours > 0 ? "-" : "+"}${Math.abs(hours)}`;
  return { name: `${fmtDeg(lat, "N", "S")}, ${fmtDeg(lon, "E", "W")}`, lat, lon, timezone, region: "Picked on the model" };
}

export const fmtDeg = (v: number, pos: string, neg: string): string => `${Math.abs(v).toFixed(2)}° ${v >= 0 ? pos : neg}`;
export const fmtPlaceLine = (p: Place): string => `${fmtDeg(p.lat, "N", "S")}, ${fmtDeg(p.lon, "E", "W")}`;

const clockFmt = new Map<string, Intl.DateTimeFormat>();
export function fmtLocal(epochMs: number, tz: string | undefined, opts: Intl.DateTimeFormatOptions): string {
  const key = `${tz ?? ""}|${JSON.stringify(opts)}`;
  let f = clockFmt.get(key);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat("en-AU", { ...opts, timeZone: tz });
    } catch {
      f = new Intl.DateTimeFormat("en-AU", { ...opts, timeZone: "UTC" });
    }
    clockFmt.set(key, f);
  }
  return f.format(new Date(epochMs));
}

// ---------------------------------------------------------------------------------------------- place search

export function searchControl(core: SkyCoreApi, state: Store<SharedState>, audio: AudioApi): Control {
  return {
    type: "custom",
    id: "place-search",
    label: "Search for a place",
    mount(host) {
      return mountPlaceSearch(host, core, audio, {
        current: () => state.get().place.name,
        onChange: (cb) => state.subscribe((n, p) => n.place !== p.place && cb()),
        onChoose: (p) => state.set({ place: p }),
        chosenText: (p) => `Flying to ${p.name}.`,
      });
    },
  };
}

export interface PlaceSearchOptions {
  /** Shown as the box's placeholder (the place the observer is at, or the one chosen). */
  current(): string;
  /** Call back when `current()` changes; returns an unsubscribe. */
  onChange(cb: () => void): () => void;
  onChoose(p: Place): void;
  chosenText(p: Place): string;
}

/** The place-search combobox, shared by the Place section and Demo 3's city pickers. Open-Meteo geocoding, debounced; results are untrusted text. */
export function mountPlaceSearch(host: HTMLElement, core: SkyCoreApi, audio: AudioApi, o: PlaceSearchOptions): { dispose(): void } {
  {
    {
      const search: PlaceSearch = core.createPlaceSearch();
      const inputId = nextId("place");
      const listId = nextId("results");
      const status = el("p", { class: "search-status", role: "status", "aria-live": "polite" });
      const input = el("input", {
        class: "search-input",
        id: inputId,
        type: "search",
        role: "combobox",
        autocomplete: "off",
        spellcheck: "false",
        maxlength: "80",
        placeholder: "Search a town or city",
        "aria-label": "Search for a place",
        "aria-autocomplete": "list",
        "aria-expanded": "false",
        "aria-controls": listId,
      });
      const list = el("ul", { class: "results", id: listId, role: "listbox", "aria-label": "Matching places" });
      list.hidden = true;
      const wrap = el("div", { class: "search" }, icon("search", 18), input);
      host.append(wrap, status, list);
      const showPlace = (): void => {
        input.placeholder = o.current();
      };
      showPlace();
      const unsubPlace = o.onChange(showPlace);

      let results: Place[] = [];
      let active = -1;
      let seq = 0;

      const close = (): void => {
        list.hidden = true;
        clear(list);
        results = [];
        active = -1;
        input.setAttribute("aria-expanded", "false");
        input.removeAttribute("aria-activedescendant");
      };
      const choose = (p: Place): void => {
        audio.sfx("select");
        o.onChoose(p);
        input.value = "";
        status.textContent = o.chosenText(p);
        close();
      };
      const highlight = (i: number): void => {
        active = i;
        [...list.children].forEach((n, k) => n.setAttribute("aria-selected", String(k === i)));
        const n = list.children[i];
        if (n) input.setAttribute("aria-activedescendant", n.id);
      };
      const render = (): void => {
        clear(list);
        results.forEach((p, i) => {
          const li = el("li", { class: "result", role: "option", id: nextId("opt"), "aria-selected": "false" });
          li.append(el("span", { class: "result-name", text: p.name }), el("span", { class: "result-detail", text: [p.region, p.country].filter(Boolean).join(", ") }));
          li.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            choose(p);
          });
          li.addEventListener("mousemove", () => highlight(i));
          list.append(li);
        });
        list.hidden = results.length === 0;
        input.setAttribute("aria-expanded", String(results.length > 0));
      };

      input.addEventListener("input", () => {
        const q = input.value.trim();
        const my = ++seq;
        if (q.length < 2) {
          search.cancel();
          close();
          status.textContent = "";
          return;
        }
        status.textContent = "Searching…";
        search
          .search(q)
          .then((r) => {
            if (my !== seq) return;
            results = r.slice(0, 6);
            status.textContent = r.length ? `${Math.min(6, r.length)} places found.` : "No places found. Try another spelling.";
            render();
          })
          .catch((e: unknown) => {
            if ((e as { name?: string })?.name === "AbortError") return;
            if (my !== seq) return;
            close();
            status.textContent = "Search is unavailable right now. The example places below still work.";
          });
      });
      input.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown" && results.length) {
          e.preventDefault();
          highlight((active + 1) % results.length);
        } else if (e.key === "ArrowUp" && results.length) {
          e.preventDefault();
          highlight((active - 1 + results.length) % results.length);
        } else if (e.key === "Enter" && results[active >= 0 ? active : 0]) {
          e.preventDefault();
          choose(results[active >= 0 ? active : 0]!);
        } else if (e.key === "Escape" && !list.hidden) {
          e.stopPropagation();
          close();
        }
      });
      input.addEventListener("blur", () => setTimeout(close, 120));
      return {
        dispose() {
          unsubPlace();
          search.cancel();
          seq++;
        },
      };
    }
  }
}

export function presetsControl(state: Store<SharedState>, audio: AudioApi): Control {
  return {
    type: "custom",
    id: "place-presets",
    label: "Quick places",
    mount(host) {
      const buttons = new Map<string, HTMLButtonElement>();
      const note = el("p", { class: "hint place-note", role: "status", "aria-live": "polite" });
      for (const g of quickPlaceGroups()) {
        const gid = nextId("pg");
        host.append(el("p", { class: "chips-title", id: gid, text: g.label }));
        const row = el("div", { class: "chips", role: "group", "aria-labelledby": gid });
        for (const { quick, place } of g.places) {
          const b = el("button", { class: "chip-btn place-chip", type: "button", "aria-pressed": "false", "aria-label": quick.label, text: place.name });
          b.title = quick.label;
          b.addEventListener("click", () => {
            audio.sfx("select");
            state.set({ place });
          });
          buttons.set(quick.id, b);
          row.append(b);
        }
        host.append(row);
      }
      host.append(note);
      // the chip for the current place is marked, and its one neutral line shows underneath
      const mark = (): void => {
        const p = state.get().place;
        const q = quickPlaceAt(p.lat, p.lon);
        for (const [id, b] of buttons) b.setAttribute("aria-pressed", String(q?.id === id));
        note.textContent = q ? [q.label, q.note].filter(Boolean).join(". ") : "";
        note.hidden = !q;
      };
      mark();
      const off = state.subscribe((n, p) => {
        if (n.place !== p.place) mark();
      });
      return { dispose: off };
    },
  };
}




// ---------------------------------------------------------------------------------------------- sections

export interface SharedDeps {
  state: Store<SharedState>;
  core: SkyCoreApi;
  audio: AudioApi;
  settings: () => Settings;
  saveSettings: (patch: Partial<Settings>) => void;
  openCredits: () => void;
  /** Saves the soundtrack as a zip (builds it in the browser from the files the page already serves). */
  downloadSoundtrack: () => void;
  /** Eases the camera back to the default framing for the current view. */
  resetView: () => void;
  /** Line art or satellite for the surface of both models. set() resolves false if the satellite image could not be loaded. */
  mapStyle: { get(): "lines" | "satellite"; set(style: "lines" | "satellite"): Promise<boolean> };
}

export function placeSection(d: SharedDeps): PanelSection {
  return {
    id: "place",
    title: "Place",
    icon: "pin",
    defaultOpen: true,
    controls: [searchControl(d.core, d.state, d.audio), presetsControl(d.state, d.audio)],
  };
}

export function morePlacesSection(d: SharedDeps): PanelSection {
  const s = d.state.get();
  return {
    id: "more-places",
    title: "Observer position",
    icon: "compass",
    collapsible: true,
    defaultOpen: false,
    controls: [
      { type: "readout", id: "place-readout", label: "Observer", value: s.place.name, tone: "observed" },
      { type: "readout", id: "place-coords", label: "Position", value: fmtPlaceLine(s.place) },
      { type: "toggle", id: "pick-mode", label: "Click the model to choose a place", hint: "Works in the outside view when the model is fully globe or fully flat.", value: s.pickMode, onChange: (v) => d.state.set({ pickMode: v }) },
    ],
  };
}

/** The value the Model switch shows: "both" while a demo with compareModels is side by side, else the model. */
export const modelControlValue = (s: Readonly<SharedState>, compareAvailable: boolean): string => (compareAvailable && s.compare ? "both" : s.model);

export function modelSection(d: SharedDeps, opts: { hideView?: boolean; hideLens?: boolean; compare?: boolean; hideMap?: boolean } = {}): PanelSection {
  const s = d.state.get();
  const section: PanelSection = {
    id: "model",
    title: "Model and view",
    icon: "globe",
    defaultOpen: true,
    controls: [
      {
        type: "segmented",
        id: "model",
        label: "Model of the Earth",
        hint: "Both use the same sky data. Only the geometry changes.",
        value: modelControlValue(s, !!opts.compare),
        options: [
          // Demo 5 (compareModels): both models on screen at once, written to SharedState.compare
          ...(opts.compare ? [{ value: "both", label: "Side by side", icon: "swap" }] : []),
          { value: "globe", label: "Globe", icon: "globe" },
          { value: "flat", label: "Flat", icon: "flat" },
        ],
        onChange: (v) => {
          d.audio.sfx("toggle");
          if (opts.compare && v === "both") d.state.set({ compare: true });
          else d.state.set({ model: v === "flat" ? "flat" : "globe", ...(opts.compare ? { compare: false } : {}) });
        },
      },
      {
        type: "segmented",
        id: "map-style",
        label: "Map",
        hint: "Line art is a drawn outline. Satellite is NASA's Blue Marble photograph, the same on both models.",
        value: d.mapStyle.get(),
        options: [
          { value: "lines", label: "Line art", icon: "sparkle" },
          { value: "satellite", label: "Satellite", icon: "image" },
        ],
        onChange: (v) => {
          d.audio.sfx("toggle");
          void d.mapStyle.set(v === "satellite" ? "satellite" : "lines");
        },
      },
      {
        type: "segmented",
        id: "view",
        label: "View",
        hint: "Outside looks at the model. Observer stands on it and looks up.",
        value: s.view,
        options: [
          { value: "outside", label: "Outside", icon: "orbit" },
          { value: "observer", label: "Observer", icon: "eye" },
        ],
        onChange: (v) => {
          d.audio.sfx("toggle");
          d.state.set({ view: v === "observer" ? "observer" : "outside" });
        },
      },
      {
        type: "button",
        id: "reset-view",
        label: "Reset view",
        hint: "Back to the default view. Shortcut: R.",
        variant: "secondary",
        icon: "orbit",
        onClick: () => d.resetView(),
      },
      lensControl(d),
      { type: "note", id: "lens-info", label: "About the lens", text: LENS_NOTES.peripheral },
    ],
  };
  // a demo with no observer (Flight paths) is seen from outside only: no View switch, and the lens waits until a demo that needs it asks
  if (opts.hideView) section.controls = section.controls.filter((c) => c.id !== "view");
  // a demo that draws its own picture (no Earth on screen) has no map to style
  if (opts.hideMap) section.controls = section.controls.filter((c) => c.id !== "map-style");
  if (opts.hideLens) section.controls = section.controls.filter((c) => c.id !== "lens" && c.id !== "lens-info");
  return section;
}

/**
 * The wording under the lens slider. In the ground view the live readout already says "Fisheye projection" once the lens is wide enough,
 * so there is nothing more to add; from outside, flat perspective stops at 104 degrees, and this says why the picture stops widening.
 */
export function lensStateText(hDeg: number, view: SharedState["view"]): string {
  if (hDeg <= RECTILINEAR_MAX_DEG + 1e-9) return "";
  return view === "observer" ? "" : "Fisheye is shown in Observer view";
}

/**
 * The lens: one horizontal field of view for every demo (round 2, item 14), kept in the store as look.fovDeg and saved in settings.
 * Marks are the full-frame lens equivalents computed in core (2 * atan(36 / 2f)). The wheel in Observer view moves the same value.
 */
export function lensControl(d: SharedDeps): Control {
  const s = d.state.get();
  return {
    type: "slider",
    id: "lens",
    label: "Field of view (lens)",
    hint: lensStateText(s.look.fovDeg, s.view) || undefined,
    min: LENS_MIN_DEG,
    max: LENS_MAX_DEG,
    step: 1,
    value: s.look.fovDeg,
    marksEvenly: true,
    snapWithin: 1.5,
    marks: LENS_MARKS.map((m) => ({
      value: m.hFovDeg,
      label: m.focalMm === null ? "Fisheye" : m.key === "telephoto" ? `${m.focalMm} mm` : String(m.focalMm), // short, so six labels fit on a phone
      detail: `${m.label} \u00b7 ${Math.round(m.hFovDeg)}\u00b0`,
      emphasis: m.key === "eye",
    })),
    format: (v) => describeLens(v).text,
    shortFormat: (v) => `${Math.round(v)}\u00b0`,
    onChange: (v) => {
      const cur = d.state.get();
      if (Math.abs(cur.look.fovDeg - v) > 1e-9) d.state.set({ look: { ...cur.look, fovDeg: v } });
    },
  };
}

/** The flat-map selector (ARCHITECTURE 6.11, Aditya's design): the section every demo carries (round 2: every screen draws on the chosen map). */
export function flatMapSelectorSection(state: Store<SharedState>, o: { defaultOpen?: boolean } = {}): PanelSection {
  return flatMapSection(state, activeFlatModel(), o);
}

/** The shared disc scale (ARCHITECTURE 6.10, Aditya's design): its own panel section, in every demo that draws the flat disc. */
export function discSection(state: Store<SharedState>, panel: PanelHandle, o: DiscScaleSectionOptions = {}): PanelSection {
  return discScaleSection(state, panel, activeDiscScale(), o);
}

/** The Lit circle radius slider's own hint; Sunrise and sunset adds "On this disc: ..." to it (D57). */
export const lightRadiusHint = (defaultKm: number): string => `How far from the point under the sun the ground is lit. The default gives the equator a 12-hour day at the equinox. Default ${fmtKm(defaultKm)}.`;

export type FlatParamKey = "sunHeightKm" | "sunDiameterKm" | "lightRadiusKm" | "starApexHeightKm" | "starSurface";

/**
 * The flat model's stated assumptions. Each demo asks only for the ones that matter to it (star trails: how high the star dome is;
 * sunrise and sunset: the sun's height and size and the radius of its light), so nothing irrelevant is on screen.
 */
export function flatParametersSection(state: Store<SharedState>, core: SkyCoreApi, keys: readonly FlatParamKey[], title = "Flat model parameters", unused?: { panel: { update(id: string, p: { hidden?: boolean }): void }; rule: (m: FlatModelId) => UnusedRule }): PanelSection {
  const f = state.get().flat;
  const def = core.DEFAULT_FLAT_PARAMS;
  const slider = (id: string, label: string, hint: string, key: "sunHeightKm" | "sunDiameterKm" | "lightRadiusKm" | "starApexHeightKm"): Control => ({
    type: "slider",
    id,
    label,
    hint: `${hint} Default ${fmtKm(def[key])}.`,
    // stored in km; shown in the chosen unit (Settings > Units). The limits are the ones the Methods page prints (core/ranges).
    ...kmSlider({ ...FLAT_PARAM_RANGES[key], default: def[key] }, f[key], (km) => state.set({ flat: { ...state.get().flat, [key]: km } })),
  });
  const all: Record<FlatParamKey, Control> = {
    sunHeightKm: slider("p-sun-h", "Sun height", "How high above the disc the sun circles.", "sunHeightKm"),
    sunDiameterKm: slider("p-sun-d", "Sun diameter", "Physical size of the sun.", "sunDiameterKm"),
    lightRadiusKm: slider("p-light-r", "Light radius", "How far from the point under the sun the ground is lit. The default gives the equator a 12-hour day at the equinox.", "lightRadiusKm"),
    starApexHeightKm: slider("p-star-h", "Star dome height", "Height of the stars above the centre of the disc.", "starApexHeightKm"),
    starSurface: {
      type: "toggle",
      id: "p-dome",
      label: "Stars on a dome",
      hint: "On: the height falls to zero at the rim. Off: every star is at the same height.",
      value: f.starSurface === "dome",
      onChange: (v) => state.set({ flat: { ...state.get().flat, starSurface: v ? "dome" : "plane" } }),
    },
  };
  return {
    id: "parameters",
    title,
    icon: "sliders",
    collapsible: true,
    defaultOpen: false,
    controls: [
      ...(unused ? [unusedLineControl(state, unused.panel, "params-unused", unused.rule, ["params-note", ...keys.map((k) => all[k].id), "p-reset"])] : []),
      { type: "note", id: "params-note", label: "About", text: "The flat model needs stated assumptions. These are ours, they are adjustable, and none is hidden." },
      ...keys.map((k) => all[k]),
      {
        type: "button",
        id: "p-reset",
        label: "Reset to defaults",
        variant: "ghost",
        onClick: () => {
          const cur = state.get().flat;
          const next = { ...cur };
          for (const k of keys) (next as Record<string, unknown>)[k] = def[k];
          state.set({ flat: next });
        },
      },
    ],
  };
}


/** The audio manager also reports the playing track; the shared contract does not, so it is read defensively. */
interface WithNowPlaying {
  nowPlaying?: { title: string; artist: string } | null;
  onNowPlaying?(cb: (t: { title: string; artist: string } | null) => void): () => void;
}

export function nowPlayingControl(audio: AudioApi): Control {
  return {
    type: "custom",
    id: "now-playing",
    label: "Now playing",
    mount(host) {
      const a = audio as AudioApi & WithNowPlaying;
      const line = el("p", { class: "now-playing", role: "status", "aria-live": "polite" });
      const paint = (t: { title: string; artist: string } | null | undefined): void => {
        line.textContent = t ? `Now playing: ${t.title}, ${t.artist}` : audio.state === "running" ? "Now playing: ambient bed" : "Music starts after you press Begin.";
      };
      paint(a.nowPlaying);
      const off = a.onNowPlaying?.(paint);
      host.append(line);
      return { dispose: () => off?.() };
    },
  };
}

/** Keeps the panel's Sound sliders in step with the volumes set anywhere else (the player, the Settings sheet). Returns the unsubscribe. */
export function followVolume(audio: { onVolumeChange?: (cb: (bus: "music" | "sfx", v: number) => void) => () => void }, panel: { update(id: string, patch: { value: number }): void }): () => void {
  return audio.onVolumeChange?.((bus, v) => panel.update(bus === "music" ? "vol-music" : "vol-sfx", { value: v })) ?? (() => undefined);
}

export function soundSection(d: SharedDeps): PanelSection {
  return {
    id: "sound",
    title: "Sound and credits",
    icon: "speaker",
    collapsible: true,
    defaultOpen: false,
    controls: [
      nowPlayingControl(d.audio),
      {
        type: "slider",
        id: "vol-music",
        label: "Music",
        min: 0,
        max: 1,
        step: 0.05,
        value: d.audio.getVolume("music"),
        format: (v) => `${Math.round(v * 100)}%`,
        onChange: (v) => {
          d.audio.setVolume("music", v);
          d.saveSettings({ music: v });
        },
      },
      {
        type: "slider",
        id: "vol-sfx",
        label: "Sound effects",
        min: 0,
        max: 1,
        step: 0.05,
        value: d.audio.getVolume("sfx"),
        format: (v) => `${Math.round(v * 100)}%`,
        onChange: (v) => {
          d.audio.setVolume("sfx", v);
          d.audio.sfx("tick");
          d.saveSettings({ sfx: v });
        },
      },
      { type: "button", id: "download-soundtrack-panel", label: "Download the soundtrack", variant: "ghost", onClick: d.downloadSoundtrack, hint: "Every track, by Kyle Davis. Free to use with credit (CC BY 4.0)." },
      { type: "button", id: "open-credits", label: "Sources and credits", variant: "ghost", icon: "info", onClick: d.openCredits },
    ],
  };
}

export function buildSections(d: SharedDeps, entry: DemoEntry, demoSections: PanelSection[], photos: readonly PhotoRecord[], facing: () => number | undefined): PanelSection[] {
  const photoDemo = entry.meta.photoDemo;
  // a demo with no photographs (photoDemo null) brings its own card in demoSections instead
  const photoSection: PanelSection[] = photoDemo
    ? [{ id: "photos", title: "What cameras record", icon: "image", collapsible: true, defaultOpen: true, controls: [photoControl(photos, d.core, d.state, photoDemo, facing)] }]
    : [];
  if (entry.meta.usesLocation === false) {
    // no place on Earth (Demos 4 and 5): no Place search, no observer position, no View switch
    // the demo's first section (its main choice, such as the route) leads, then the Model switch, then the rest
    const [lead, ...rest] = demoSections;
    return [...(lead ? [lead] : []), modelSection(d, { hideView: true, hideLens: !entry.meta.lens, compare: !!entry.meta.compareModels, hideMap: !!entry.meta.compareModels }), ...rest, ...photoSection, soundSection(d)];
  }
  return [placeSection(d), modelSection(d), ...demoSections, ...photoSection, morePlacesSection(d), soundSection(d)];
}
