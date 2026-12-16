import type { AudioApi, Control, DemoEntry, PanelSection, SharedState, Store } from "../contracts/app";
import type { PhotoRecord, Place, PlaceSearch, SkyCoreApi } from "../contracts/core";
import { clear, el, nextId } from "../ui/dom";
import { icon } from "../ui/icons";
import type { Settings } from "./settings";

/** The panel sections every demo gets. Demos supply only their own. Order on screen: place, model, view, (demo), photos, parameters, sound. */

export const HERVEY_BAY: Place = { name: "Hervey Bay", region: "Queensland", country: "Australia", lat: -25.2882, lon: 152.8531, timezone: "Australia/Brisbane" };

export const PRESETS: readonly Place[] = [
  HERVEY_BAY,
  { name: "Quito", country: "Ecuador", lat: -0.1807, lon: -78.4678, timezone: "America/Guayaquil" },
  { name: "Singapore", country: "Singapore", lat: 1.3521, lon: 103.8198, timezone: "Asia/Singapore" },
  { name: "London", country: "United Kingdom", lat: 51.5072, lon: -0.1276, timezone: "Europe/London" },
  { name: "Tromsø", country: "Norway", lat: 69.6492, lon: 18.9553, timezone: "Europe/Oslo" },
  { name: "Punta Arenas", country: "Chile", lat: -53.1638, lon: -70.9171, timezone: "America/Punta_Arenas" },
];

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
        input.placeholder = state.get().place.name;
      };
      showPlace();
      const unsubPlace = state.subscribe((n, p) => {
        if (n.place !== p.place) showPlace();
      });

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
        state.set({ place: p });
        input.value = "";
        status.textContent = `Flying to ${p.name}.`;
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
    },
  };
}

export function presetsControl(state: Store<SharedState>, audio: AudioApi): Control {
  return {
    type: "custom",
    id: "place-presets",
    label: "Example places",
    mount(host) {
      const presets = el("div", { class: "chips", role: "group", "aria-label": "Example places" });
      for (const p of PRESETS) {
        const b = el("button", { class: "chip-btn", type: "button", text: p.name });
        b.addEventListener("click", () => {
          audio.sfx("select");
          state.set({ place: p });
        });
        presets.append(b);
      }
      host.append(presets);
      return { dispose() {} };
    },
  };
}

// ---------------------------------------------------------------------------------------------- photo card

export function photoControl(photos: readonly PhotoRecord[], core: SkyCoreApi, state: Store<SharedState>, demo: PhotoRecord["demo"], facing: () => number | undefined): Control {
  return {
    type: "custom",
    id: "photo-card",
    label: "What cameras record",
    mount(host) {
      const img = el("img", { alt: "", loading: "lazy", decoding: "async", width: "900", height: "600" });
      const cap = el("p", { class: "photo-cap" });
      const credit = el("p", { class: "photo-credit" });
      const label = el("span", { class: "photo-label" });
      const prev = el("button", { class: "bead bead-small", type: "button", "aria-label": "Previous photo" }, icon("chevronLeft", 16));
      const next = el("button", { class: "bead bead-small", type: "button", "aria-label": "Next photo" }, icon("chevronRight", 16));
      const nav = el("div", { class: "photo-nav" }, prev, label, next);
      const card = el("figure", { class: "photo-card" }, img, el("figcaption", { class: "photo-meta" }, cap, credit, nav));
      const empty = el("p", { class: "note", text: "No photo matches this place yet." });
      host.append(card, empty);
      let list: PhotoRecord[] = [];
      let i = 0;
      let key = "";

      const show = (): void => {
        const p = list[i];
        card.hidden = !p;
        empty.hidden = !!p;
        if (!p) return;
        img.src = `/photos/${p.file.split("/").map(encodeURIComponent).join("/")}`;
        img.alt = p.caption;
        cap.textContent = p.place ? `${p.caption} (${p.place})` : p.caption;
        clear(credit);
        credit.append(`${p.author}, `);
        const lic = el("a", { href: p.licenceUrl, target: "_blank", rel: "noopener noreferrer", text: p.licence });
        const src = el("a", { href: p.sourceUrl, target: "_blank", rel: "noopener noreferrer", text: "source" });
        credit.append(lic, " · ", src);
        if (p.modifications) credit.append(` · ${p.modifications}`);
        label.textContent = `${i + 1} of ${list.length}`;
        prev.disabled = next.disabled = list.length < 2;
      };
      const refresh = (): void => {
        const s = state.get();
        const f = facing();
        const k = `${s.place.lat.toFixed(1)},${s.place.lon.toFixed(1)},${f === undefined ? "" : Math.round(f / 45)}`;
        if (k === key) return;
        key = k;
        list = core.selectPhotos(photos, demo, s.place, f);
        i = 0;
        show();
      };
      prev.addEventListener("click", () => {
        i = (i - 1 + list.length) % list.length;
        show();
      });
      next.addEventListener("click", () => {
        i = (i + 1) % list.length;
        show();
      });
      refresh();
      const un = state.subscribe(refresh);
      const timer = setInterval(refresh, 1500);
      return {
        dispose() {
          un();
          clearInterval(timer);
        },
      };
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
}

export function placeSection(d: SharedDeps): PanelSection {
  return {
    id: "place",
    title: "Place",
    icon: "pin",
    defaultOpen: true,
    controls: [searchControl(d.core, d.state, d.audio)],
  };
}

export function morePlacesSection(d: SharedDeps): PanelSection {
  const s = d.state.get();
  return {
    id: "more-places",
    title: "Example places",
    icon: "compass",
    collapsible: true,
    defaultOpen: false,
    controls: [
      presetsControl(d.state, d.audio),
      { type: "readout", id: "place-readout", label: "Observer", value: s.place.name, tone: "observed" },
      { type: "readout", id: "place-coords", label: "Position", value: fmtPlaceLine(s.place) },
      { type: "toggle", id: "pick-mode", label: "Click the model to choose a place", hint: "Works in the outside view when the model is fully globe or fully flat.", value: s.pickMode, onChange: (v) => d.state.set({ pickMode: v }) },
    ],
  };
}

export function modelSection(d: SharedDeps): PanelSection {
  const s = d.state.get();
  return {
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
        value: s.model,
        options: [
          { value: "globe", label: "Globe", icon: "globe" },
          { value: "flat", label: "Flat", icon: "flat" },
        ],
        onChange: (v) => {
          d.audio.sfx("toggle");
          d.state.set({ model: v === "flat" ? "flat" : "globe" });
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
    ],
  };
}

export function parametersSection(d: SharedDeps): PanelSection {
  const s = d.state.get();
  const f = s.flat;
  const def = d.core.DEFAULT_FLAT_PARAMS;
  const slider = (id: string, label: string, hint: string, key: "sunHeightKm" | "sunDiameterKm" | "lightRadiusKm" | "starApexHeightKm", min: number, max: number, step: number): Control => ({
    type: "slider",
    id,
    label,
    hint: `${hint} Default ${def[key].toLocaleString("en-AU")} km.`,
    min,
    max,
    step,
    value: f[key],
    format: (v) => `${Math.round(v).toLocaleString("en-AU")} km`,
    onChange: (v) => d.state.set({ flat: { ...d.state.get().flat, [key]: v } }),
  });
  return {
    id: "parameters",
    title: "Flat model parameters",
    icon: "sliders",
    collapsible: true,
    defaultOpen: false,
    controls: [
      { type: "note", id: "params-note", label: "About", text: "The flat model needs stated assumptions. These are ours, they are all adjustable, and none is hidden." },
      slider("p-sun-h", "Sun height", "How high above the disc the sun circles.", "sunHeightKm", 1000, 12000, 100),
      slider("p-sun-d", "Sun diameter", "Physical size of the sun.", "sunDiameterKm", 10, 600, 2),
      slider("p-light-r", "Light radius", "How far from the point under the sun the ground is lit. The default gives the equator a 12-hour day at the equinox.", "lightRadiusKm", 6000, 20000, 100),
      slider("p-star-h", "Star height", "Height of the stars above the centre of the disc.", "starApexHeightKm", 1000, 12000, 100),
      {
        type: "toggle",
        id: "p-dome",
        label: "Stars on a dome",
        hint: "On: the height falls to zero at the rim. Off: every star is at the same height.",
        value: f.starSurface === "dome",
        onChange: (v) => d.state.set({ flat: { ...d.state.get().flat, starSurface: v ? "dome" : "plane" } }),
      },
      {
        type: "button",
        id: "p-reset",
        label: "Reset to defaults",
        variant: "ghost",
        onClick: () => d.state.set({ flat: { ...def } }),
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
      { type: "button", id: "open-credits", label: "Sources and credits", variant: "ghost", icon: "info", onClick: d.openCredits },
    ],
  };
}

export function buildSections(d: SharedDeps, entry: DemoEntry, demoSections: PanelSection[], photos: readonly PhotoRecord[], facing: () => number | undefined): PanelSection[] {
  const photoSection: PanelSection = {
    id: "photos",
    title: "What cameras record",
    icon: "image",
    collapsible: true,
    defaultOpen: true,
    controls: [photoControl(photos, d.core, d.state, entry.meta.photoDemo, facing)],
  };
  return [placeSection(d), modelSection(d), ...demoSections, photoSection, morePlacesSection(d), parametersSection(d), soundSection(d)];
}
