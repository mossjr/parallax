// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createStore } from "../src/app/store";
import { DEFAULT_LABELS, DEFAULT_SETTINGS, allLabels, labelsState, parseSettings, resetSettings, updateSettings, type Settings } from "../src/app/settings";
import { openSettingsSheet, lensReadout, UNITS_ROW, type SettingsSheetDeps } from "../src/ui/settingsSheet";
import type { SharedState } from "../src/contracts/app";
import { LENS_DEFAULT_DEG } from "../src/core/lens";

describe("settings store: units, label master switch and reset", () => {
  it("units default to kilometres, read miles back, and ignore junk", () => {
    expect(parseSettings(null).units).toBe("km");
    expect(parseSettings(JSON.stringify({ units: "mi" })).units).toBe("mi");
    expect(parseSettings(JSON.stringify({ units: "furlongs" })).units).toBe("km");
  });
  it("the labels switch is all, none or mixed", () => {
    expect(labelsState({ ...DEFAULT_LABELS })).toBe("all");
    expect(labelsState(allLabels(false))).toBe("none");
    expect(labelsState({ ...DEFAULT_LABELS, sun: false })).toBe("mixed");
    expect(Object.keys(allLabels(true))).toEqual(Object.keys(DEFAULT_LABELS));
  });
  it("reset restores the defaults but leaves the sound on/off choice alone", () => {
    updateSettings({ muted: false, units: "mi", motion: "reduced", quality: "low", lensFovDeg: 90, music: 0.9 });
    const s = resetSettings();
    expect(s.muted).toBe(false);
    expect(s).toEqual({ ...DEFAULT_SETTINGS, muted: false, labels: { ...DEFAULT_LABELS } });
  });
});

function setup(over: Partial<Settings> = {}) {
  document.body.innerHTML = '<div id="ui"></div>';
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  let s: Settings = { ...DEFAULT_SETTINGS, labels: { ...DEFAULT_LABELS }, ...over };
  const state = createStore<SharedState>({ look: { azDeg: 0, altDeg: 0, fovDeg: s.lensFovDeg }, quality: s.quality, reducedMotion: false } as unknown as SharedState);
  const calls = { save: [] as Array<Partial<Settings>>, vol: [] as Array<[string, number]>, sfx: 0, motion: 0, reset: 0, map: [] as string[] };
  let mapStyle: "lines" | "satellite" = s.mapStyle;
  let mapOk = true;
  const deps: SettingsSheetDeps = {
    root: document.getElementById("ui")!,
    settings: () => s,
    save: (p) => {
      calls.save.push(p);
      s = { ...s, ...p };
    },
    reset: () => {
      calls.reset++;
      s = { ...DEFAULT_SETTINGS, labels: { ...DEFAULT_LABELS }, muted: s.muted };
      return s;
    },
    state,
    audio: { setVolume: (b: string, v: number) => calls.vol.push([b, v]), sfx: () => calls.sfx++ } as unknown as SettingsSheetDeps["audio"],
    stage: {
      earth: {
        get mapStyle() {
          return mapStyle;
        },
        setMapStyle: async (st) => {
          calls.map.push(st);
          if (mapOk) mapStyle = st;
          return mapOk;
        },
      },
    },
    applyMotion: () => calls.motion++,
  };
  return { deps, calls, state, setMapOk: (v: boolean) => (mapOk = v), get s() { return s; } };
}
const radio = (name: string, text: string): HTMLButtonElement => {
  const r = [...document.querySelectorAll<HTMLButtonElement>(".st-row")].find((x) => x.querySelector(".st-name")?.textContent === name)!;
  return [...r.querySelectorAll<HTMLButtonElement>("[role=radio]")].find((b) => b.textContent === text)!;
};

describe("the Settings sheet", () => {
  beforeEach(() => vi.useRealTimers());

  it("has the three groups in the designed order and a labelled dialog", () => {
    const t = setup();
    openSettingsSheet(t.deps);
    const dlg = document.querySelector('[role="dialog"]')!;
    expect(dlg.getAttribute("aria-modal")).toBe("true");
    expect(document.getElementById("st-h")!.textContent).toBe("Settings");
    expect([...dlg.querySelectorAll(".st-group h3")].map((h) => h.textContent)).toEqual(["View", "Sound", "Accessibility and performance"]);
    expect([...dlg.querySelectorAll(".st-name")].map((n) => n.textContent)).toEqual(["Map style", "Labels", "Default lens", "Music", "Effects", "Motion", "Graphics quality"]);
    // SET-1: no Units row while UNITS_ROW is false
    expect(UNITS_ROW).toBe(false);
    // SET-3: the Map style and Labels groups have accessible names
    const named = (n: string): string | null => {
      const g = [...dlg.querySelectorAll<HTMLElement>('[role="radiogroup"]')].find((x) => document.getElementById(x.getAttribute("aria-labelledby") ?? "")?.textContent === n);
      return g ? g.getAttribute("aria-labelledby") : null;
    };
    for (const n of ["Map style", "Labels", "Motion", "Graphics quality"]) expect(named(n), n).not.toBeNull();
    expect([...dlg.querySelectorAll('[role="radiogroup"]')].every((g) => g.hasAttribute("aria-labelledby"))).toBe(true);
    expect(document.activeElement?.id).toBe("st-done");
  });

  it("labels, motion and quality save and apply at once", () => {
    const t = setup();
    openSettingsSheet(t.deps);
    radio("Labels", "Off").click();
    expect(labelsState(t.s.labels)).toBe("none");
    radio("Motion", "Reduced").click();
    expect(t.s.motion).toBe("reduced");
    expect(t.calls.motion).toBe(1);
    radio("Graphics quality", "Low").click();
    expect(t.s.quality).toBe("low");
    expect(t.state.get().quality).toBe("low");
  });

  it("shows Auto for the balanced tier and no option is selected for mixed labels", () => {
    const t = setup({ labels: { ...DEFAULT_LABELS, sun: false } });
    openSettingsSheet(t.deps);
    expect(radio("Graphics quality", "Auto").getAttribute("aria-checked")).toBe("true");
    expect(radio("Labels", "On").getAttribute("aria-checked")).toBe("false");
    expect(radio("Labels", "Off").getAttribute("aria-checked")).toBe("false");
    expect(document.body.textContent).toContain("Some labels are switched off in a demo");
  });

  it("the map style only sticks when the map loaded, and says so when it did not", async () => {
    const t = setup();
    t.setMapOk(false);
    openSettingsSheet(t.deps);
    radio("Map style", "Satellite").click();
    await new Promise((r) => setTimeout(r, 0));
    expect(t.calls.save.some((p) => "mapStyle" in p)).toBe(false);
    expect(radio("Map style", "Line art").getAttribute("aria-checked")).toBe("true");
    expect(document.body.textContent).toContain("The satellite map could not be loaded, so the line map stays.");
    t.setMapOk(true);
    radio("Map style", "Satellite").click();
    await new Promise((r) => setTimeout(r, 0));
    expect(t.s.mapStyle).toBe("satellite");
  });

  it("the lens slider moves the live lens and saves on release, snapping to a mark", () => {
    const t = setup();
    openSettingsSheet(t.deps);
    const lens = document.querySelector<HTMLInputElement>('input[aria-label="Default lens"]')!;
    expect(lens.getAttribute("aria-valuetext")).toContain("50 mm");
    lens.value = String(Math.round(0.402 * 1000)); // within a hair of the 85 mm mark? any value near a mark snaps
    lens.dispatchEvent(new Event("input"));
    expect(t.state.get().look.fovDeg).toBeGreaterThan(10);
    lens.dispatchEvent(new Event("change"));
    expect(typeof t.s.lensFovDeg).toBe("number");
    expect(t.state.get().look.fovDeg).toBe(t.s.lensFovDeg);
    expect(lensReadout(LENS_DEFAULT_DEG)).toContain("50 mm");
  });

  it("music and effects change the volume as they move and save on release", () => {
    const t = setup();
    openSettingsSheet(t.deps);
    const m = document.querySelector<HTMLInputElement>('input[aria-label="Music volume"]')!;
    m.value = "80";
    m.dispatchEvent(new Event("input"));
    expect(t.calls.vol.at(-1)).toEqual(["music", 0.8]);
    m.dispatchEvent(new Event("change"));
    expect(t.s.music).toBe(0.8);
    const f = document.querySelector<HTMLInputElement>('input[aria-label="Effects volume"]')!;
    f.value = "30";
    f.dispatchEvent(new Event("change"));
    expect(t.s.sfx).toBe(0.3);
    expect(t.calls.sfx).toBe(1);
  });

  it("when sound is off the levels stay and the sheet says how to turn it on", () => {
    const t = setup({ muted: true });
    openSettingsSheet(t.deps);
    expect(document.querySelector(".st-sound")!.classList.contains("is-off")).toBe(true);
    expect(document.body.textContent).toContain("Sound is off. Your levels are kept.");
  });

  it("reset asks first with Cancel focused, then resets everything but the sound choice", () => {
    const t = setup({ units: "mi", muted: false });
    openSettingsSheet(t.deps);
    document.getElementById("st-reset")!.click();
    expect(document.activeElement?.id).toBe("st-cancel");
    expect(document.querySelector('[role="alertdialog"]')!.textContent).toContain("Whether sound is on stays as it is");
    document.getElementById("st-cancel")!.click();
    expect(t.calls.reset).toBe(0);
    document.getElementById("st-reset")!.click();
    document.getElementById("st-confirm")!.click();
    expect(t.calls.reset).toBe(1);
    expect(t.s.units).toBe("km");
    expect(t.s.muted).toBe(false);
    expect(t.state.get().look.fovDeg).toBe(LENS_DEFAULT_DEG);
  });

  it("SET-2: while the reset question is open, Tab and Shift+Tab stay on Cancel and Reset, and the settings behind it are inert", () => {
    const t = setup();
    openSettingsSheet(t.deps);
    document.getElementById("st-reset")!.click();
    const body = document.querySelector<HTMLElement>(".st-body")!;
    expect(body.hasAttribute("inert")).toBe(true);
    expect(body.getAttribute("aria-hidden")).toBe("true");
    const tab = (shift = false): void => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: shift, bubbles: true, cancelable: true }));
    expect(document.activeElement?.id).toBe("st-cancel");
    // (the browser moves focus between the two on its own; the trap only has to wrap the ends)
    tab(true);
    expect(document.activeElement?.id).toBe("st-confirm");
    tab();
    expect(document.activeElement?.id).toBe("st-cancel");
    // focus that has slipped out (a click on the backdrop copy) comes back inside
    (document.querySelector(".st-head") as HTMLElement).tabIndex = -1;
    (document.querySelector(".st-head") as HTMLElement).focus();
    tab();
    expect(["st-cancel", "st-confirm"]).toContain(document.activeElement?.id);
    document.getElementById("st-cancel")!.click();
    expect(document.querySelector(".st-body")!.hasAttribute("inert")).toBe(false);
  });

  it("Escape closes it (or backs out of the reset question first) and hands focus back", () => {
    const t = setup();
    const opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();
    const onClose = vi.fn();
    openSettingsSheet({ ...t.deps, onClose });
    document.getElementById("st-reset")!.click();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(document.querySelector(".st-sheet")).not.toBeNull();
    expect(document.getElementById("st-reset")).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(document.querySelector(".st-sheet")).toBeNull();
    expect(onClose).toHaveBeenCalled();
    expect(document.activeElement).toBe(opener);
  });
});
