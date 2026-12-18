// Demo 6: the lunar eclipse (ARCHITECTURE 6.8). A real eclipse from NASA's catalogue, the same instant for up to four observers, what the globe model's
// geometry gives (two cones, the shadow on each observer's Moon) and what the flat model's sources state (no shadow geometry: only where its own Sun and
// Moon are). The maths is all in core (eclipse.ts, eclipses.ts, selenelion.ts, moon.ts, flat.ts); model.ts turns it into what the panel prints; geometry.ts
// and scene.ts draw the outside view; tile.ts draws each observer's Moon. This file is the wiring: controls, clock, readouts.
import * as THREE from "three";
import type { DemoContext, DemoInstance, DemoModule, FrameInfo, PanelSection } from "../../contracts/app";
import type { Place } from "../../contracts/core";
import { ENLARGEMENT_RANGE, DEFAULT_ENLARGEMENT, shadowAt } from "../../core/eclipse";
import { greatestMs } from "../../core/eclipses";
import { flatMoonPosition, moonScenePole, moonSceneDirection, resolveMoonParams } from "../../core/moon";
import { selenelionAt } from "../../core/selenelion";
import { selenelionFor } from "../../core/selenelion-presets";
import { gmstDeg } from "../../core/time";
import { formatDistance } from "../../core/units";
import { currentUnits } from "../../app/units";
import { el, clear } from "../../ui/dom";
import { flatMoonRadius, loadMoonTexture } from "../moon-face/body";
import { TrueScale, trueScaleCamera, logLerp } from "../moon-face/truescale";
import { methods } from "./methods";
import { acrossEclipsesCard, contactTable, eclipsePhotoCard, flatCard, readoutCard, selenelionCard } from "./cards";
import { clockBar } from "./clock";
import { outsideGeometry } from "./geometry";
import { meta } from "./meta";
import {
  DANJON_RANGE, DANJON_WORDS, DEFAULT_ECLIPSE_ID, STAGE_TEXT, addObserver, chipsFor, clampToWindow, defaultObservers, eclipseLabel, eclipseOrDefault, eclipseWindow, eclipses, presetObserver, removeObserver,
  riseSetNote, tileAt, localTime, type Chip, type Observer,
} from "./model";
import { createOutsideScene, type OutsideScene } from "./scene";
import { createTile, type Tile } from "./tile";
import { OBSERVER_PRESETS } from "../../core/eclipses";
import "./lunar-eclipse.css";

const DEFAULT_RATE = 300;
const pct = (v: number): string => `${(v * 100).toFixed(1)}%`;

function create(ctx: DemoContext): DemoInstance {
  const { state, stage, panel, scope, audio, labels } = ctx;
  const host = ctx.overlayRoot;

  let ec = eclipseOrDefault(DEFAULT_ECLIPSE_ID);
  let observers: Observer[] = defaultObservers();
  let enlargement = DEFAULT_ENLARGEMENT;
  let danjon: number = DANJON_RANGE.default;
  let edgeLine = true;
  let texture: THREE.Texture | null = null;
  let chips: Chip[] = [];
  let epochSeen = NaN;
  let dirtyKey = "";
  let activeTile = 0;
  let selenelionId: string | null = null;
  /** Whether the Moon rises or sets during the eclipse, per observer (it only changes with the eclipse or the observers). */
  const riseNotes = new Map<string, string>();
  const tiles = new Map<string, Tile>();
  const ts = new TrueScale();
  let outside: OutsideScene | null = null;
  let tsFit: { centreAlong: number; distance: number } | null = null;

  const readout = readoutCard();
  const contactHost = el("div", { class: "ec-contacts" });
  const acrossHost = el("div", { class: "ec-across" });
  const selCard = selenelionCard();
  const flat = flatCard(methods.flat);
  const photos = eclipsePhotoCard(ctx.photos, ec.id, () => enlargement, (lat, lon) => {
    // a photograph's place has no time zone in the manifest: use the nearest preset's only when it is close, otherwise show UTC times
    let best: { tz: string; d: number } | null = null;
    for (const p of OBSERVER_PRESETS) {
      const d = Math.hypot(p.lat - lat, (p.lon - lon) * Math.cos((lat * Math.PI) / 180));
      if (!best || d < best.d) best = { tz: p.timezone, d };
    }
    return best && best.d < 3 ? best.tz : null;
  });

  // ---------------------------------------------------------------- the dock: observer tiles above the clock
  const tilesRow = el("div", { class: "ec-tiles", role: "group", "aria-label": "What each observer sees of the Moon" });
  const switcher = el("div", { class: "ec-switch", role: "group", "aria-label": "Observer" });
  const note = el("p", { class: "ec-flatnote", hidden: true, text: "The flat model's sources give no size or path for the shadow, so none is drawn on the Moon." });
  const tsReadout = el("p", { class: "ec-ts-readout", "aria-live": "polite" });
  const veil = el("div", { class: "ec-veil", "aria-hidden": "true" });
  const clock = clockBar({
    onPlay: togglePlay,
    onScrub: (f) => {
      const w = eclipseWindow(ec);
      setTime(w.fromMs + f * (w.toMs - w.fromMs), false);
    },
    onSpeed: (r) => state.set({ time: { ...state.get().time, rateSecPerSec: r } }),
    onChip: (c) => {
      audio.sfx("tick");
      if (c.computedMs !== null) setTime(c.computedMs, true);
    },
  });
  const dock = el("div", { class: "ec-dock" }, switcher, tilesRow, note, clock.root);

  function setTime(ms: number, pause: boolean): void {
    const t = state.get().time;
    state.set({ time: { ...t, epochMs: clampToWindow(ec, ms), ...(pause ? { playing: false } : {}) } });
  }

  function togglePlay(): void {
    const t = state.get().time;
    if (state.get().reducedMotion) {
      clock.setNote("Animation is off (reduced motion). Use the slider or the contact chips to move through the eclipse.");
      return;
    }
    const w = eclipseWindow(ec);
    if (!t.playing && t.epochMs >= w.toMs - 1000) state.set({ time: { ...t, epochMs: w.fromMs, playing: true } });
    else state.set({ time: { ...t, playing: !t.playing } });
    audio.sfx("tick");
  }

  // ---------------------------------------------------------------- observers and tiles
  const isFlat = (): boolean => state.get().model === "flat";

  function rebuildTiles(): void {
    for (const [id, t] of tiles) {
      if (!observers.some((o) => o.id === id)) {
        t.dispose();
        tiles.delete(id);
      }
    }
    for (const o of observers) {
      if (tiles.has(o.id)) continue;
      const t = createTile(stage, tilesRow, texture, () => {
        audio.sfx("back");
        observers = removeObserver(observers, o.id);
        if (selenelionId === o.id) selenelionId = null;
        observersChanged();
      });
      tiles.set(o.id, t);
    }
    // keep DOM order the same as the list
    for (const o of observers) tilesRow.append(tiles.get(o.id)!.els.root);
    switcher.replaceChildren(
      ...observers.map((o, i) => {
        const b = el("button", { class: "ec-switch-btn", type: "button", "aria-pressed": String(i === activeTile), text: o.name });
        b.addEventListener("click", () => {
          activeTile = i;
          paintActive();
        });
        return b;
      }),
    );
    if (activeTile >= observers.length) activeTile = Math.max(0, observers.length - 1);
    paintActive();
    for (const t of tiles.values()) t.els.remove.hidden = observers.length <= 1;
  }

  function paintActive(): void {
    observers.forEach((o, i) => tiles.get(o.id)?.setActive(i === activeTile));
    [...switcher.children].forEach((b, i) => b.setAttribute("aria-pressed", String(i === activeTile)));
  }

  function observersChanged(): void {
    rebuildTiles();
    refreshObserverPanel();
    refreshDerived();
    dirtyKey = "";
  }

  // ---------------------------------------------------------------- derived cards that depend on the eclipse, the enlargement or the observers
  function refreshDerived(): void {
    riseNotes.clear();
    for (const o of observers) riseNotes.set(o.id, riseSetNote(o, ec));
    chips = chipsFor(ec, enlargement);
    clock.setChips(chips);
    contactHost.replaceChildren(contactTable(chips));
    acrossHost.replaceChildren(acrossEclipsesCard(observers, enlargement));
    flat.setPositions(ec, chips, observers, state.get().flat);
    photos.refresh();
  }

  function applyEclipse(id: string, fromPicker = false): void {
    ec = eclipseOrDefault(id);
    photos.setEclipse(ec.id);
    refreshDerived();
    const g = chips.find((c) => c.key === "Greatest");
    setTime(g?.computedMs ?? greatestMs(ec), true);
    if (!fromPicker) panel.update("ec-pick", { value: ec.id });
    dirtyKey = "";
    audio.sfx("select");
  }

  // ---------------------------------------------------------------- panel
  const pickerHost = el("div", { class: "ec-pick" });
  const select = el("select", { class: "select ec-select", id: "ec-select", "aria-label": "Eclipse" }) as HTMLSelectElement;
  for (const e of eclipses()) select.append(el("option", { value: e.id, text: eclipseLabel(e) }));
  select.value = ec.id;
  select.addEventListener("change", () => applyEclipse(select.value, true));
  pickerHost.append(el("label", { class: "field-label", for: "ec-select", text: "Eclipse (NASA's catalogue)" }), select, el("p", { class: "hint", text: "Eclipse Predictions by Fred Espenak, NASA's GSFC. Contact times are UT." }));

  const obsHost = el("div", { class: "ec-obs" });
  const obsNote = el("p", { class: "hint ec-obs-note", "aria-live": "polite" });
  function refreshObserverPanel(): void {
    clear(obsHost);
    const list = el("div", { class: "ec-obs-chips", role: "group", "aria-label": "Observers" });
    for (const p of OBSERVER_PRESETS) {
      const on = observers.some((o) => o.id === p.id);
      const b = el("button", { class: "chip ec-obs-chip", type: "button", "aria-pressed": String(on), "data-observer": p.id, text: p.name });
      b.addEventListener("click", () => {
        const cur = observers.some((o) => o.id === p.id);
        audio.sfx("select");
        if (cur) observers = removeObserver(observers, p.id);
        else {
          if (observers.length >= 4) {
            obsNote.textContent = "Four observers at most. Remove one first.";
            return;
          }
          observers = addObserver(observers, presetObserver(p.id)!);
        }
        obsNote.textContent = "";
        observersChanged();
      });
      list.append(b);
    }
    obsHost.append(list);
  }

  function addPickedPlace(p: Place): void {
    const id = `custom-${p.lat.toFixed(2)},${p.lon.toFixed(2)}`;
    if (observers.length >= 4) {
      obsNote.textContent = "Four observers at most. Remove one first.";
      return;
    }
    obsNote.textContent = "";
    observers = addObserver(observers, { id, name: p.name, lat: p.lat, lon: p.lon, timezone: p.timezone ?? "UTC" });
    audio.sfx("select");
    observersChanged();
  }

  function showSelenelion(kind: "margin" | "deepest"): void {
    const p = selenelionFor(ec.id, kind);
    if (!p) return;
    audio.sfx("select");
    const o: Observer = { id: `selenelion-${kind}`, name: kind === "margin" ? "Selenelion place" : "Deepest selenelion", lat: p.lat, lon: p.lon, timezone: "UTC" };
    observers = observers.filter((x) => !x.id.startsWith("selenelion-"));
    if (observers.length >= 4) observers = observers.slice(0, 3);
    observers = addObserver(observers, o);
    selenelionId = o.id;
    activeTile = observers.length - 1;
    observersChanged();
    setTime(Date.parse(p.utc), true);
    selNote.textContent = `${p.note}. Latitude ${p.lat.toFixed(1)}\u00b0, longitude ${p.lon.toFixed(1)}\u00b0 (times at this place are in UT).`;
  }
  const selNote = el("p", { class: "hint", "aria-live": "polite" });

  const sections = (): PanelSection[] => [
    {
      id: "ec-eclipse",
      title: "Eclipse",
      icon: "moon",
      defaultOpen: true,
      controls: [
        { type: "custom", id: "ec-pick", label: "Eclipse", mount(h) { h.append(pickerHost); return { dispose() {} }; } },
        { type: "custom", id: "ec-readout", label: "Now", mount(h) { h.append(readout.root); return { dispose() {} }; } },
      ],
    },
    {
      id: "ec-observers",
      title: "Who is watching",
      icon: "eye",
      collapsible: true,
      defaultOpen: true,
      controls: [
        { type: "custom", id: "ec-obs-list", label: "Observers", mount(h) { refreshObserverPanel(); h.append(obsHost, obsNote); return { dispose() {} }; } },
        { type: "place", id: "ec-add-place", label: "Add a place", value: null, onChange: addPickedPlace, hint: "Up to four observers at once." },
      ],
    },
    {
      id: "ec-contacts",
      title: "Contact times",
      icon: "clock",
      collapsible: true,
      defaultOpen: false,
      controls: [{ type: "custom", id: "ec-contact-table", label: "Contacts", mount(h) { h.append(contactHost); return { dispose() {} }; } }],
    },
    {
      id: "ec-shadow",
      title: "Shadow and colour",
      icon: "sliders",
      collapsible: true,
      defaultOpen: true,
      controls: [
        {
          type: "slider", id: "ec-enl", label: "Allow for the Earth's atmosphere", hint: "The Earth's shadow is enlarged by this share for its air. NASA uses 1% (Danjon's rule). 0% is the bare geometric shadow, 2% an older convention.",
          min: ENLARGEMENT_RANGE.min * 100, max: ENLARGEMENT_RANGE.max * 100, step: 0.1, value: enlargement * 100,
          format: (v) => `${v.toFixed(1)}%`, shortFormat: (v) => `${v.toFixed(1)}%`,
          marks: [{ value: 0, label: "0%" }, { value: 1, label: "1%", emphasis: true }, { value: 2, label: "2%" }],
          snapWithin: 0.08,
          onChange: (v) => { enlargement = v / 100; refreshDerived(); dirtyKey = ""; },
        },
        {
          type: "slider", id: "ec-danjon", label: "Colour of totality (illustration)", hint: "How dark and red totality looks depends on the Earth's air at that eclipse and is not predicted. This draws the Danjon scale at the value you choose; it changes no number.",
          min: DANJON_RANGE.min, max: DANJON_RANGE.max, step: DANJON_RANGE.step, value: danjon,
          format: (v) => `L = ${v.toFixed(1)}: ${DANJON_WORDS[Math.min(4, Math.round(v))]}`, shortFormat: (v) => `L = ${v.toFixed(1)}`,
          marks: [0, 1, 2, 3, 4].map((m) => ({ value: m, label: String(m), emphasis: m === DANJON_RANGE.default })),
          snapWithin: 0.1,
          onChange: (v) => { danjon = v; dirtyKey = ""; },
        },
        { type: "toggle", id: "ec-edge", label: "Draw the umbra's edge as a line", value: edgeLine, hint: "A circle about 2.7 Moon diameters across, drawn over each Moon so the curve of the shadow's edge can be read.", onChange: (v) => { edgeLine = v; dirtyKey = ""; } },
        { type: "button", id: "ec-truescale", label: "Show true scale", variant: "secondary", icon: "expand", onClick: toggleTrueScale, hint: "Moves the Moon out to its real distance, with the cones at their real length, then back." },
        { type: "note", id: "ec-footnote", label: "", text: "Penumbra shading is an approximation. The colour of totality is an illustration of the Danjon scale." },
      ],
    },
    {
      id: "ec-selenelion",
      title: "Selenelion",
      icon: "sun",
      collapsible: true,
      defaultOpen: false,
      controls: [
        { type: "note", id: "ec-sel-intro", label: "", text: "A selenelion is an eclipsed Moon and the Sun both above the horizon at once. Refraction lifts each by about 34 arc-minutes at the horizon, which makes it possible." },
        { type: "button", id: "ec-sel-margin", label: "Selenelion: Sun and eclipsed Moon both up", variant: "secondary", onClick: () => showSelenelion("margin") },
        { type: "button", id: "ec-sel-deep", label: "Deepest eclipse with both up", variant: "ghost", onClick: () => showSelenelion("deepest"), hint: "At high latitude, where the Sun skims the horizon for hours." },
        { type: "custom", id: "ec-sel-card", label: "Selenelion numbers", mount(h) { h.append(selNote, selCard.root); return { dispose() {} }; } },
      ],
    },
    {
      id: "ec-flat",
      title: "The flat model",
      icon: "flat",
      collapsible: true,
      defaultOpen: false,
      controls: [{ type: "custom", id: "ec-flat-card", label: "What the flat model states", mount(h) { h.append(flat.root); return { dispose() {} }; } }],
    },
    {
      id: "ec-across",
      title: "Shadow edge across eclipses",
      icon: "sliders",
      collapsible: true,
      defaultOpen: false,
      controls: [{ type: "custom", id: "ec-across-card", label: "Across eclipses", mount(h) { h.append(acrossHost); return { dispose() {} }; } }],
    },
    {
      id: "ec-photos",
      title: "What cameras record",
      icon: "image",
      collapsible: true,
      defaultOpen: true,
      controls: [{ type: "custom", id: "ec-photo-card", label: "Photographs", mount(h) { h.append(photos.root); return { dispose() {} }; } }],
    },
  ];

  // ---------------------------------------------------------------- true scale
  const reduced = (): boolean => state.get().reducedMotion === true;
  function toggleTrueScale(): void {
    if (ts.running) {
      ts.cancel();
      audio.sfx("back");
      return;
    }
    if (isFlat() || stage.morph >= 0.5) return;
    audio.sfx("flyStart");
    setTime(state.get().time.epochMs, true);
    ts.start(reduced());
    panel.update("ec-truescale", { label: "Cancel" });
  }
  function endTrueScale(): void {
    ts.abort();
    stage.setOutsideOverride?.(null);
    veil.style.opacity = "0";
    tsReadout.style.opacity = "0";
    panel.update("ec-truescale", { label: "Show true scale" });
  }
  const onEsc = (e: KeyboardEvent): void => {
    if (e.key === "Escape" && ts.running) {
      e.preventDefault();
      e.stopImmediatePropagation();
      ts.cancel();
    }
  };

  function reframe(): void {
    // the globe model's picture reaches 8 Earth radii (the Moon and the cones); the disc is about 3 wide
    stage.frameBounds([0, 0, 0], isFlat() ? 4.5 : 8);
  }

  // ---------------------------------------------------------------- the frame
  function frame(f: FrameInfo): void {
    const s = f.state;
    const w = eclipseWindow(ec);
    let epoch = f.epochMs;
    if (epoch > w.toMs || epoch < w.fromMs) {
      epoch = clampToWindow(ec, epoch);
      state.set({ time: { ...s.time, epochMs: epoch, playing: false } });
    }
    const flatModel = s.model === "flat";
    const m = f.morph;
    const tsMoving = ts.advance(f.dt);
    if (!ts.running && tsFit) {
      endTrueScale();
      tsFit = null;
    }
    const e = ts.e;
    const key = `${epoch}|${flatModel}|${m.toFixed(3)}|${enlargement}|${danjon}|${edgeLine}|${e.toFixed(4)}|${ts.veil.toFixed(2)}|${observers.length}|${s.flat.sunHeightKm}`;
    const changed = key !== dirtyKey || tsMoving;
    if (changed) {
      dirtyKey = key;
      const sh = shadowAt(epoch, { enlargement, deltaTSeconds: ec.deltaTSeconds });
      const gm = gmstDeg(epoch);
      const geo = outsideGeometry(sh, gm, e);
      const md = moonSceneDirection(epoch);
      const mp = moonScenePole(epoch);
      const fp = flatMoonPosition(epoch, s.flat);
      const fr = flatMoonRadius(resolveMoonParams(s.flat).moonDiameterKm);
      outside?.update({ geometry: geo, morph: m, moonDirScene: md, moonPoleScene: mp, flatMoon: { position: fp, radius: fr }, observers, discScale: stage.discScale ?? 1 });
      // who can see it: the tint where the Moon is above the horizon (globe only; it fades out with the morph)
      stage.uniforms.uMoonDir.value.set(md[0], md[1], md[2]);
      stage.uniforms.uMoonRegion.value = 1;
      // the true-scale camera
      if (e > 0 || ts.running) {
        if (!tsFit) {
          const g1 = outsideGeometry(sh, gm, 1);
          tsFit = trueScaleCamera(Math.hypot(g1.moon[0], g1.moon[1], g1.moon[2]), g1.moonRadius, stage.camera.fov, stage.camera.aspect);
        }
        const g1 = outsideGeometry(sh, gm, 1);
        const L = Math.hypot(g1.moon[0], g1.moon[1], g1.moon[2]) || 1;
        const base = Math.max(6, 11 / Math.tan((stage.camera.fov * Math.PI) / 360));
        stage.setOutsideOverride?.({ target: [(g1.moon[0] / L) * tsFit.centreAlong, (g1.moon[1] / L) * tsFit.centreAlong, (g1.moon[2] / L) * tsFit.centreAlong], distance: logLerp(base, tsFit.distance, 1), blend: e });
        tsReadout.textContent = `True scale: the Moon is ${formatDistance(Math.hypot(sh.moonKm[0], sh.moonKm[1], sh.moonKm[2]), currentUnits(), 0)} from the Earth (${L.toFixed(1)} Earth radii). The umbra there is ${formatDistance(sh.umbraRadiusKm * 2, currentUnits(), 0)} across.`;
        tsReadout.style.opacity = String(ts.readout);
      }
      veil.style.opacity = String(ts.veil);
      // the observers' tiles
      const model = flatModel ? "flat" : "globe";
      for (const o of observers) {
        const t = tiles.get(o.id);
        if (!t) continue;
        const n = tileAt(o, epoch, model, s.flat, enlargement, ec.deltaTSeconds);
        t.show(n, { danjon, edgeLine });
        t.els.name.textContent = o.name;
        t.els.time.textContent = `${localTime(epoch, o.timezone)}${o.timezone === "UTC" ? " UT" : ""}`;
        const v = n.view;
        // with the centre just under the horizon but the top of the disc lifted into view by refraction (a selenelion), say both
        const lifted = n.moonUp && v.altDeg < 0;
        t.els.alt.textContent = lifted
          ? `Moon's centre ${Math.abs(v.altDeg).toFixed(1)}\u00b0 below the horizon; the top of the disc is seen ${Math.max(0, n.topApparentAltDeg ?? 0).toFixed(2)}\u00b0 above it after refraction`
          : n.moonUp
            ? `Moon ${Math.round(v.altDeg)}\u00b0 above the horizon, azimuth ${Math.round(v.azDeg)}\u00b0`
            : `Moon ${Math.round(-v.altDeg)}\u00b0 below the horizon`;
        t.els.rise.textContent = riseNotes.get(o.id) ?? "";
        t.els.stage.textContent = flatModel ? "Flat model: no shadow is stated" : `${STAGE_TEXT[n.stage]} \u00b7 ${pct(n.coverage)} of the disc in the umbra \u00b7 tilt ${Math.round(v.rollDeg)}\u00b0`;
      }
      note.hidden = !flatModel;
      readout.setFlat(flatModel);
      readout.set(ec, epoch, enlargement);
      if (selenelionId) {
        const so = observers.find((x) => x.id === selenelionId);
        selCard.show(so ? selenelionAt({ lat: so.lat, lon: so.lon }, epoch, { enlargement }) : null, so?.name ?? "");
      } else selCard.show(null, "");
      stage.requestRender();
    }
    if (epoch !== epochSeen || changed) {
      epochSeen = epoch;
      const sh = shadowAt(epoch, { enlargement, deltaTSeconds: ec.deltaTSeconds });
      let active: string | null = null;
      for (const c of chips) if (c.computedMs !== null && Math.abs(epoch - c.computedMs) < 45_000) active = c.key;
      clock.update({ epochMs: epoch, fromMs: w.fromMs, toMs: w.toMs, playing: s.time.playing, rate: s.time.rateSecPerSec, stageText: flatModel ? "Flat model: no shadow is stated" : STAGE_TEXT[sh.stage], activeChip: active });
    }
  }

  const debug = {
    state: () => ({ eclipse: ec.id, observers: observers.map((o) => o.id), enlargement, danjon, model: state.get().model }),
    tiles: () => [...tiles.entries()].map(([id, t]) => ({ id, ...t.drawn() })),
    outside: () => outside?.drawn() ?? null,
    chips: () => chips.map((c) => ({ key: c.key, nasaMs: c.nasaMs, computedMs: c.computedMs })),
    setTime: (ms: number) => setTime(ms, true),
    pick: (id: string) => applyEclipse(id),
    trueScale: () => toggleTrueScale(),
    selenelion: (k: "margin" | "deepest") => showSelenelion(k),
  };

  return {
    sections,
    async enter() {
      texture = await loadMoonTexture(ctx.signal);
      if (ctx.signal.aborted) return;
      host.append(dock, tsReadout, veil);
      scope.onDispose(() => {
        dock.remove();
        tsReadout.remove();
        veil.remove();
      });
      outside = createOutsideScene(stage, labels, scope, texture);
      rebuildTiles();
      refreshDerived();
      stage.setPinVisible?.(false);
      // keep the picture centred in what the dock leaves free: shift it up by half the dock's height (and its margin)
      const place = (): void => {
        const h = dock.getBoundingClientRect().height;
        stage.setVerticalShift?.(-(h + 16) / 2 / Math.max(320, window.innerHeight));
      };
      place();
      const ro = new ResizeObserver(place);
      ro.observe(dock);
      addEventListener("resize", place);
      scope.onDispose(() => {
        ro.disconnect();
        removeEventListener("resize", place);
      });
      stage.layers.earth.userData["dayNight"] = true;
      const before = state.get();
      scope.onDispose(() => {
        state.set({ view: before.view, placeMotion: before.placeMotion ?? "fly" });
        stage.layers.earth.userData["dayNight"] = false;
        stage.uniforms.uMoonRegion.value = 0;
        stage.setPinVisible?.(true);
        stage.setVerticalShift?.(0);
        stage.setOutsideOverride?.(null);
        window.removeEventListener("keydown", onEsc, true);
      });
      window.addEventListener("keydown", onEsc, true);
      const g = chips.find((c) => c.key === "Greatest");
      state.set({ view: "outside", pickMode: false, time: { epochMs: g?.computedMs ?? greatestMs(ec), rateSecPerSec: DEFAULT_RATE, playing: false } });
      reframe();
      scope.onDispose(
        state.subscribe((n, p) => {
          if (n.view !== "outside") state.set({ view: "outside" });
          if (n.model !== p.model) {
            if (ts.running) ts.abort();
            reframe();
            dirtyKey = "";
            flat.setPositions(ec, chips, observers, n.flat);
          }
          if (n.flat !== p.flat) {
            flat.setPositions(ec, chips, observers, n.flat);
            dirtyKey = "";
          }
        }),
      );
      const w = window as unknown as { __parallax?: Record<string, unknown> };
      w.__parallax ??= {};
      w.__parallax["eclipse"] = debug;
      scope.onDispose(() => {
        if (w.__parallax) delete w.__parallax["eclipse"];
      });
    },
    update: frame,
    exit() {
      state.set({ time: { ...state.get().time, playing: false } });
    },
    dispose() {
      for (const t of tiles.values()) t.dispose();
      tiles.clear();
      outside?.dispose();
      stage.setPinVisible?.(true);
      stage.setVerticalShift?.(0);
      stage.uniforms.uMoonRegion.value = 0;
      stage.setOutsideOverride?.(null);
    },
  };
}

const demo: DemoModule = { meta, create };
export default demo;
