import { methodsLink } from "../app/credits";
import type { AudioApi, SharedState, Store } from "../contracts/app";
import type { MapStyle, Settings, Units } from "../app/settings";
import { allLabels, labelsState } from "../app/settings";
import { LENS_DEFAULT_DEG, LENS_MARKS, LENS_MAX_DEG, LENS_MIN_DEG, focalMmFromHFov } from "../core/lens";
import { activeDiscScale } from "../app/discScale";
import { buildDiscScaleRow } from "./discScaleControl";
import { buildFlatMapRow } from "./flatMapControl";
import { activeFlatModel } from "../app/flatModel";
import { el, nextId } from "./dom";
import { trackMap } from "./marks";

/**
 * The global Settings sheet (round 3). One short sheet, grouped View, Sound, Accessibility and performance, plus a reset with an inline confirm.
 * Design: docs/design/settings.html. Every control is the same shared setting the demo panels use, so a change here reaches the demos and the
 * other way round (the sheet reads the live values each time it opens). Pure DOM, text only through textContent.
 */

export interface SettingsSheetDeps {
  root: HTMLElement;
  settings: () => Settings;
  save: (patch: Partial<Settings>) => void;
  /** Resets every setting except the sound on/off choice and returns the new values. */
  reset: () => Settings;
  state: Store<SharedState>;
  audio: AudioApi;
  stage: { earth: { readonly mapStyle: MapStyle; setMapStyle(style: MapStyle, fadeMs?: number): Promise<boolean> } };
  applyMotion: () => void;
  onClose?: () => void;
}

export const QUALITY_LABELS = { balanced: "Auto", high: "High", low: "Low" } as const;
const SAT_FAIL = "The satellite map could not be loaded, so the line map stays.";

/** The shared lens marks as a slider: six marks, evenly spaced, piecewise between them (same mapping as the demo panels). */
const lensMap = trackMap(LENS_MARKS.map((m) => ({ value: m.hFovDeg })), LENS_MIN_DEG, LENS_MAX_DEG, true);
const LENS_STEPS = 1000;

/**
 * SET-1: the Units row stays hidden until the Units wiring (branch `units`) has been tested and merged. Every demo reads settings().units through
 * app/units.ts already; flipping this to true is the whole change. The stored value defaults to km either way.
 */
export const UNITS_ROW = false;

export function lensReadout(deg: number): string {
  const near = LENS_MARKS.find((m) => Math.abs(m.hFovDeg - deg) < 0.25);
  const mm = deg >= 104.3 ? null : focalMmFromHFov(deg);
  const feel = mm === null ? "wider than any ordinary lens" : `like a ${Math.round(mm)} mm lens`;
  return `${near ? near.label : `${deg.toFixed(1)} degrees wide`} · ${feel}`;
}

export function openSettingsSheet(d: SettingsSheetDeps): { close(): void } {
  const opener = document.activeElement as HTMLElement | null;
  let confirming = false;
  const backdrop = el("div", { class: "sheet-backdrop", role: "presentation" });
  const sheet = el("div", { class: "sheet st-sheet", role: "dialog", "aria-modal": "true", "aria-labelledby": "st-h" });
  backdrop.append(sheet);

  let discScaleCtl: { root: HTMLElement; dispose(): void } | null = null;
  let flatMapCtl: { root: HTMLElement; dispose(): void } | null = null;
  const close = (): void => {
    discScaleCtl?.dispose();
    flatMapCtl?.dispose();
    backdrop.remove();
    document.removeEventListener("keydown", onKey, true);
    opener?.focus?.({ preventScroll: true });
    d.onClose?.();
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === "Escape") {
      e.stopPropagation();
      if (confirming) {
        confirming = false;
        render("st-reset");
      } else close();
    } else if (e.key === "Tab") {
      // While the reset question is open, Tab cycles only through its own two buttons (SET-2); the settings behind it are inert.
      const scope: ParentNode = confirming ? (sheet.querySelector(".st-foot") ?? sheet) : sheet;
      const f = [...scope.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), input:not(:disabled)")];
      if (!f.length) return;
      const first = f[0]!;
      const last = f[f.length - 1]!;
      const active = document.activeElement;
      if (!scope.contains(active)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  backdrop.addEventListener("pointerdown", (e) => {
    if (e.target === backdrop) close();
  });

  // ---------------------------------------------------------------- row builders
  const row = (name: string, hint: string, control: HTMLElement, stacked = false): HTMLElement => {
    const id = nextId("st-r");
    const label = el("div", { class: "st-label" }, el("span", { class: "st-name", id, text: name }), el("span", { class: "st-hint", text: hint }));
    // The name goes on the radiogroup itself (SET-3), not on the wrapper that also holds the status note. Sliders carry their own aria-label.
    const group = control.matches('[role="radiogroup"]') ? control : control.querySelector<HTMLElement>('[role="radiogroup"]');
    group?.setAttribute("aria-labelledby", id);
    return el("div", { class: stacked ? "st-row is-stacked" : "st-row" }, label, control);
  };

  /** A segmented radio group. `value` null leaves every option unselected (for a mixed state). */
  const choice = <T extends string>(options: Array<[T, string]>, value: T | null, onPick: (v: T, g: HTMLElement) => void): HTMLElement => {
    const g = el("div", { class: "seg st-seg", role: "radiogroup" });
    g.style.setProperty("--n", String(options.length));
    for (const [v, text] of options) {
      const on = v === value;
      const b = el("button", { class: "seg-opt", type: "button", role: "radio", "aria-checked": String(on), tabindex: on || (value === null && v === options[0]![0]) ? "0" : "-1", text });
      b.addEventListener("click", () => {
        g.querySelectorAll(".seg-opt").forEach((n) => {
          n.setAttribute("aria-checked", "false");
          n.setAttribute("tabindex", "-1");
        });
        b.setAttribute("aria-checked", "true");
        b.setAttribute("tabindex", "0");
        onPick(v, g);
      });
      b.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault();
        const all = [...g.querySelectorAll<HTMLButtonElement>(".seg-opt")];
        const i = all.indexOf(b);
        const next = all[(i + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length]!;
        next.focus();
        next.click();
      });
      g.append(b);
    }
    return g;
  };

  const range = (label: string, min: number, max: number, step: number, value: number, text: (v: number) => string, onInput: (v: number) => void, onCommit: (v: number) => void): HTMLElement => {
    const out = el("output", { class: "st-val", text: text(value) });
    const input = el("input", { class: "st-range", type: "range", min, max, step, value, "aria-label": label });
    const paint = (): void => {
      const v = Number(input.value);
      input.style.setProperty("--v", `${((v - min) / (max - min)) * 100}%`);
      input.setAttribute("aria-valuetext", text(v));
      out.textContent = text(v);
    };
    input.addEventListener("input", () => {
      paint();
      onInput(Number(input.value));
    });
    input.addEventListener("change", () => onCommit(Number(input.value)));
    paint();
    return el("div", { class: "st-slider" }, input, out);
  };

  // ---------------------------------------------------------------- the groups
  const build = (): HTMLElement[] => {
    const s = d.settings();
    const out: HTMLElement[] = [];

    // View
    const mapNote = el("p", { class: "st-note", role: "status", "aria-live": "polite" });
    const map = choice<MapStyle>([["lines", "Line art"], ["satellite", "Satellite"]], d.stage.earth.mapStyle, (v, g) => {
      void (async () => {
        const buttons = g.querySelectorAll<HTMLButtonElement>(".seg-opt");
        const loading = v === "satellite" && d.stage.earth.mapStyle !== "satellite";
        if (loading) mapNote.textContent = "Loading the satellite map.";
        buttons.forEach((b) => (b.disabled = true));
        const ok = await d.stage.earth.setMapStyle(v, d.state.get().reducedMotion ? 120 : 400);
        buttons.forEach((b) => (b.disabled = false));
        if (ok) {
          d.save({ mapStyle: v });
          mapNote.textContent = v === "satellite" ? "Imagery: NASA Blue Marble, public domain." : "";
        } else {
          buttons.forEach((b) => b.setAttribute("aria-checked", String(b.textContent === "Line art")));
          mapNote.textContent = SAT_FAIL;
        }
      })();
    });
    const ls = labelsState(s.labels);
    const labels = choice<"on" | "off">([["on", "On"], ["off", "Off"]], ls === "all" ? "on" : ls === "none" ? "off" : null, (v) => {
      d.save({ labels: allLabels(v === "on") });
      labelsNote.textContent = "";
    });
    const labelsNote = el("p", { class: "st-note", text: ls === "mixed" ? "Some labels are switched off in a demo. Pick On or Off to set them all." : "" });
    const units = choice<Units>([["km", "Kilometres"], ["mi", "Miles"]], s.units, (v) => d.save({ units: v }));
    const lensVal = el("output", { class: "st-val st-lens-read", text: lensReadout(s.lensFovDeg) });
    const lens = el("input", { class: "st-range", type: "range", min: 0, max: LENS_STEPS, step: 1, value: Math.round(lensMap.toPos(s.lensFovDeg) * LENS_STEPS), "aria-label": "Default lens" });
    const paintLens = (): void => {
      const deg = lensMap.fromPos(Number(lens.value) / LENS_STEPS);
      lens.style.setProperty("--v", `${(Number(lens.value) / LENS_STEPS) * 100}%`);
      lens.setAttribute("aria-valuetext", lensReadout(deg));
      lensVal.textContent = lensReadout(deg);
    };
    lens.addEventListener("input", () => {
      paintLens();
      const deg = lensMap.fromPos(Number(lens.value) / LENS_STEPS);
      d.state.set({ look: { ...d.state.get().look, fovDeg: deg } });
    });
    lens.addEventListener("change", () => {
      const raw = lensMap.fromPos(Number(lens.value) / LENS_STEPS);
      const snapped = lensMap.snap(raw, 1.5, 10, 300);
      if (snapped !== null) {
        lens.value = String(Math.round(lensMap.toPos(snapped) * LENS_STEPS));
        paintLens();
      }
      const deg = snapped ?? raw;
      d.state.set({ look: { ...d.state.get().look, fovDeg: deg } });
      d.save({ lensFovDeg: deg });
    });
    lens.addEventListener("keydown", (e) => {
      if (e.key !== "PageUp" && e.key !== "PageDown") return;
      e.preventDefault();
      const cur = lensMap.fromPos(Number(lens.value) / LENS_STEPS);
      const marks = LENS_MARKS.map((m) => m.hFovDeg);
      const next = e.key === "PageUp" ? marks.find((m) => m > cur + 0.05) : [...marks].reverse().find((m) => m < cur - 0.05);
      if (next === undefined) return;
      lens.value = String(Math.round(lensMap.toPos(next) * LENS_STEPS));
      lens.dispatchEvent(new Event("input"));
      lens.dispatchEvent(new Event("change"));
    });
    paintLens();
    const marksRow = el("div", { class: "st-marks", "aria-hidden": "true" });
    for (const m of LENS_MARKS) {
      const t = el("span", { class: "st-mark", text: m.focalMm === null ? "Fisheye" : `${m.focalMm} mm` });
      t.style.left = `${lensMap.toPos(m.hFovDeg) * 100}%`;
      marksRow.append(t);
    }
    const lensRow = row("Default lens", "The same lens every demo starts from, and the one its slider moves.", el("div", { class: "st-lens" }, lens, marksRow, lensVal), true);

    // the flat model's disc scale: the same shared setting the demo panels have (design: docs/design/disc-scale.html)
    flatMapCtl?.dispose();
    flatMapCtl = null;
    let mapRow: HTMLElement | null = null;
    const modelBinding = activeFlatModel();
    if (modelBinding) {
      flatMapCtl = buildFlatMapRow(d.state, modelBinding);
      mapRow = flatMapCtl.root;
    }
    discScaleCtl?.dispose();
    discScaleCtl = null;
    let discRow: HTMLElement | null = null;
    const binding = activeDiscScale();
    if (binding) {
      discScaleCtl = buildDiscScaleRow(d.state, binding);
      discRow = discScaleCtl.root;
    }
    out.push(
      group("View", [
        row("Map style", "Line art is a drawn outline. Satellite is a NASA photograph, the same on both models.", el("div", { class: "st-ctl" }, map, mapNote)),
        row("Labels", "Names for stars, the Sun, the Moon and the poles. Each demo's own switches still work.", el("div", { class: "st-ctl" }, labels, labelsNote)),
        UNITS_ROW ? row("Units", "Distances and speeds in every demo, and the flat-model parameters.", units) : null,
        lensRow,
        mapRow,
        discRow,
      ]),
    );

    // Sound
    const dim = s.muted;
    const sound = el("div", { class: "st-sound" + (dim ? " is-off" : "") });
    sound.append(
      row("Music", "Volume of the music.", range("Music volume", 0, 100, 1, Math.round(s.music * 100), (v) => String(v), (v) => d.audio.setVolume("music", v / 100), (v) => d.save({ music: v / 100 }))),
      row("Effects", "Volume of the small sounds.", range("Effects volume", 0, 100, 1, Math.round(s.sfx * 100), (v) => String(v), (v) => d.audio.setVolume("sfx", v / 100), (v) => {
        d.save({ sfx: v / 100 });
        d.audio.sfx("tick");
      })),
    );
    out.push(group("Sound", [sound, dim ? el("p", { class: "st-note st-off", text: "Sound is off. Your levels are kept. Press M or the speaker, bottom left, to turn it on." }) : null]));

    // Accessibility and performance
    const osReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const effective = s.motion === "reduced" || (s.motion === "auto" && osReduced) ? "reduced" : "full";
    const motion = choice<"full" | "reduced">([["full", "Full"], ["reduced", "Reduced"]], effective, (v) => {
      d.save({ motion: v });
      d.applyMotion();
    });
    const quality = choice<Settings["quality"]>([["balanced", QUALITY_LABELS.balanced], ["high", QUALITY_LABELS.high], ["low", QUALITY_LABELS.low]], s.quality, (v) => {
      d.save({ quality: v });
      d.state.set({ quality: v });
    });
    out.push(
      group("Accessibility and performance", [
        row("Motion", s.motion === "auto" ? "Following your system for now. Choosing one here overrides it." : "Reduced swaps camera flights and morphs for quick fades.", motion),
        row("Graphics quality", "Auto balances detail and speed. Low is for older phones.", quality),
      ]),
    );
    return out;
  };

  const group = (title: string, rows: Array<HTMLElement | null>): HTMLElement => {
    const id = nextId("st-g");
    return el("section", { class: "st-group", "aria-labelledby": id }, el("h3", { id, text: title }), ...rows);
  };

  // ---------------------------------------------------------------- frame: fixed head and foot, scrolling body with edge fades
  const render = (focusId?: string): void => {
    sheet.replaceChildren();
    const body = el("div", { class: "st-body", tabindex: "-1" }, ...build());
    if (confirming) {
      body.setAttribute("inert", "");
      body.setAttribute("aria-hidden", "true");
    }
    const fades = (): void => {
      body.classList.toggle("can-up", body.scrollTop > 2);
      body.classList.toggle("can-down", body.scrollTop + body.clientHeight < body.scrollHeight - 2);
    };
    body.addEventListener("scroll", fades, { passive: true });
    const done = el("button", { class: "btn btn-primary", type: "button", id: "st-done", text: "Done" });
    done.addEventListener("click", close);
    let foot: HTMLElement;
    if (!confirming) {
      const reset = el("button", { class: "btn btn-quiet", type: "button", id: "st-reset", text: "Reset all settings" });
      reset.addEventListener("click", () => {
        confirming = true;
        render("st-cancel");
      });
      foot = el("div", { class: "st-foot" }, reset, methodsLink(), done);
    } else {
      const cancel = el("button", { class: "btn btn-ghost", type: "button", id: "st-cancel", text: "Cancel" });
      cancel.addEventListener("click", () => {
        confirming = false;
        render("st-reset");
      });
      const go = el("button", { class: "btn btn-primary", type: "button", id: "st-confirm", text: "Reset" });
      go.addEventListener("click", () => {
        const s = d.reset();
        d.audio.setVolume("music", s.music);
        d.audio.setVolume("sfx", s.sfx);
        d.audio.setShuffle?.(s.shuffle);
        d.applyMotion();
        d.state.set({ quality: s.quality, look: { ...d.state.get().look, fovDeg: LENS_DEFAULT_DEG } });
        if (d.stage.earth.mapStyle !== s.mapStyle) void d.stage.earth.setMapStyle(s.mapStyle, d.state.get().reducedMotion ? 120 : 400);
        confirming = false;
        render("st-done");
      });
      foot = el("div", { class: "st-foot is-confirm", role: "alertdialog", "aria-labelledby": "st-ct" }, el("p", { id: "st-ct", class: "st-confirm", text: "Put every setting back to how it started? Whether sound is on stays as it is." }), cancel, go);
    }
    sheet.append(el("h2", { id: "st-h", class: "st-head", text: "Settings" }), body, foot);
    fades();
    requestAnimationFrame(fades);
    (focusId ? sheet.querySelector<HTMLElement>(`#${focusId}`) : sheet.querySelector<HTMLElement>("#st-done"))?.focus();
  };

  render();
  d.root.append(backdrop);
  document.addEventListener("keydown", onKey, true);
  (sheet.querySelector("#st-done") as HTMLElement | null)?.focus();
  return { close };
}
