// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { bindDiscScale, setActiveDiscScale } from "../src/app/discScale";
import { createStore } from "../src/app/store";
import { DEFAULT_SETTINGS, parseMatchLat, parseSettings, updateSettings } from "../src/app/settings";
import type { SharedState } from "../src/contracts/app";
import { DEFAULT_FLAT_PARAMS } from "../src/core";
import { matchScale } from "../src/core/disc-scale";
import { morphFrame } from "../src/engine/morph";
import { buildDiscScaleRow, discScaleFacts, discScaleSection, litOnThisDisc, matchLatLong, matchLatText, rowLat, rowPos } from "../src/ui/discScaleControl";
import { readFileSync } from "node:fs";

const mkState = () => createStore({ place: { name: "Hervey Bay", lat: -25.3, lon: 152.85, timezone: "Australia/Brisbane", region: "QLD" }, flat: { ...DEFAULT_FLAT_PARAMS } } as unknown as SharedState);
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
function mk(initial: number | null = null) {
  const state = mkState();
  let saved: number | null = initial;
  const saves: Array<number | null> = [];
  const b = bindDiscScale(state, { get: () => saved, save: (v) => { saved = v; saves.push(v); } });
  return { state, b, saves, saved: () => saved };
}

describe("disc scale: the persisted setting", () => {
  it("is null until chosen; an old blob without the field, a string or an out-of-range number parses to null", () => {
    expect(DEFAULT_SETTINGS.matchLatDeg).toBeNull();
    expect(parseSettings(null).matchLatDeg).toBeNull();
    expect(parseSettings(JSON.stringify({ music: 0.3, lensFovDeg: 40 })).matchLatDeg).toBeNull();
    for (const bad of ["45", 91, -75.5, NaN, null, {}, [], true]) expect(parseMatchLat(bad), String(bad)).toBeNull();
    expect(parseSettings(JSON.stringify({ matchLatDeg: "x" })).matchLatDeg).toBeNull();
    for (const ok of [90, 45, 0, -45, -75]) expect(parseMatchLat(ok)).toBe(ok);
    expect(parseSettings(JSON.stringify({ matchLatDeg: 0 })).matchLatDeg).toBe(0); // 0 (the equator) is a choice, not "unset"
  });

  it("keeps the storage key at v1 and round-trips", () => {
    localStorage.clear();
    updateSettings({ matchLatDeg: -45 });
    expect(JSON.parse(localStorage.getItem("parallax:settings:v1")!).matchLatDeg).toBe(-45);
    expect(parseSettings(localStorage.getItem("parallax:settings:v1")).matchLatDeg).toBe(-45);
    updateSettings({ matchLatDeg: null });
    expect(parseSettings(localStorage.getItem("parallax:settings:v1")).matchLatDeg).toBeNull();
  });
});

describe("disc scale: the shared binding (D56, D58)", () => {
  it("untouched: every screen starts at the shared default (0, the Equator, k = 2/pi; Kyle's D58 choice), a screen may still declare its own, and nothing is saved by entering or leaving a screen", async () => {
    const { state, b, saves } = mk();
    expect(state.get().flat.matchLatDeg).toBe(0);
    expect(matchScale(state.get().flat.matchLatDeg!)).toBeCloseTo(2 / Math.PI, 15);
    b.setScreenDefault(90); // a screen that declares its own start (none does today)
    expect(state.get().flat.matchLatDeg).toBe(90);
    await tick();
    b.setScreenDefault(undefined); // leaves
    expect(state.get().flat.matchLatDeg).toBe(0);
    await tick();
    b.setScreenDefault(undefined);
    await tick();
    expect(saves).toEqual([]);
    expect(b.chosen()).toBe(false);
  });

  it("the first choice anywhere sets it for every screen, and is saved once", async () => {
    const { state, b, saves, saved } = mk();
    b.setScreenDefault(0);
    b.choose(-45);
    await tick();
    expect(state.get().flat.matchLatDeg).toBe(-45);
    expect(saved()).toBe(-45);
    b.setScreenDefault(undefined); // another screen: the choice wins over its default
    await tick();
    expect(state.get().flat.matchLatDeg).toBe(-45);
    b.setScreenDefault(0);
    expect(state.get().flat.matchLatDeg).toBe(-45);
    expect(saves).toEqual([-45]);
    expect(b.chosen()).toBe(true);
  });

  it("another writer to state.flat.matchLatDeg is a choice too; a value outside the range is clamped", async () => {
    const { state, b, saved } = mk();
    state.set({ flat: { ...state.get().flat, matchLatDeg: 45 } });
    await tick();
    expect(saved()).toBe(45);
    expect(b.chosen()).toBe(true);
    b.choose(-200);
    expect(saved()).toBe(-75);
    expect(state.get().flat.matchLatDeg).toBe(-75);
  });

  it("reset forgets the choice and returns to this screen's starting point", async () => {
    const { state, b, saved } = mk(30);
    expect(state.get().flat.matchLatDeg).toBe(30);
    b.setScreenDefault(0);
    expect(state.get().flat.matchLatDeg).toBe(30);
    b.reset();
    await tick();
    expect(saved()).toBeNull();
    expect(state.get().flat.matchLatDeg).toBe(0);
    expect(b.chosen()).toBe(false);
  });

  it("a link's value is for this visit only: the live value moves, nothing is saved", async () => {
    const { state, b, saves } = mk();
    b.setVisit(34 * -1);
    await tick();
    expect(state.get().flat.matchLatDeg).toBe(-34);
    expect(saves).toEqual([]);
  });

  it("a whole-object reset of state.flat (which loses the field) gets the resolved value back", async () => {
    const { state, b } = mk(45);
    await tick(); // let the first value settle, as it has long before anything resets the object
    state.set({ flat: { ...DEFAULT_FLAT_PARAMS } });
    await tick();
    expect(state.get().flat.matchLatDeg).toBe(45);
    void b;
  });

  it("Reset all settings (the persisted value goes null behind the binding's back) is picked up by refresh", () => {
    const state = mkState();
    let v: number | null = 45;
    const b = bindDiscScale(state, { get: () => v, save: (x) => { v = x; } });
    b.setScreenDefault(0);
    v = null;
    b.refresh();
    expect(state.get().flat.matchLatDeg).toBe(0);
  });
});

describe("disc scale: the panel section and the Settings row (Aditya's design)", () => {
  const panelStub = () => {
    const updates: Array<[string, Record<string, unknown>]> = [];
    return { updates, panel: { update: (id: string, patch: Record<string, unknown>) => { updates.push([id, patch]); } } as never };
  };

  it("the facts: disc radius, equator ring against the globe's, north-south, east-west only with an observer, lit circle only in Sunrise (km)", () => {
    const f = (lat: number, o = {}) => Object.fromEntries(discScaleFacts(lat, o).map((x) => [x.label, x]));
    expect(f(90)["Disc radius"]!.value).toBe("20,015 km");
    expect(f(90)["Equator ring"]!.value).toBe("62,879 km");
    expect(f(90)["Equator ring"]!.small).toBe("globe 40,030");
    expect(f(0)["Disc radius"]!.value).toBe("12,742 km");
    expect(f(0)["Equator ring"]!.value).toBe("40,030 km");
    expect(f(0)["North\u2013south"]!.value).toBe("\u00d7 0.64");
    expect(f(-45)["Disc radius"]!.value).toBe("6,007 km");
    expect(f(-45)["Equator ring"]!.value).toBe("18,870 km");
    expect(f(0)["East\u2013west at your place"]).toBeUndefined();
    expect(f(0)["Lit circle on this disc"]).toBeUndefined();
    const brisbane = { lat: -27.47, lon: 153.03 };
    expect(f(-45, { place: brisbane })["East\u2013west at your place"]!.value).toBe("\u00d7 0.69");
    expect(f(0, { lightRadiusKm: 14153 })["Lit circle on this disc"]!.value).toBe("9,010 km");
    expect(f(0, { lightRadiusKm: 14153 })["Lit circle on this disc"]!.small).toBe("14,153 km at the pole");
    expect(litOnThisDisc(0, 14153)).toBe("At the North Pole scale. On this disc: 9,010 km.");
    expect(matchLatText(90)).toBe("North Pole");
    expect(matchLatText(0)).toBe("Equator");
    expect(matchLatText(-45)).toBe("45\u00b0 S");
    expect(matchLatLong(90)).toBe("90\u00b0 N (North Pole)");
    expect(matchLatLong(0)).toBe("0\u00b0 (Equator)");
  });

  it("the section: Disc scale (assumed), folded unless asked, the reused marked slider (left = the pole) with five ticks, and a reset that names the default (the Equator)", async () => {
    const { state, b } = mk();
    const { panel } = panelStub();
    const sec = discScaleSection(state, panel, b, {});
    expect(sec.title).toBe("Disc scale (assumed)");
    expect(sec.defaultOpen).toBe(false);
    expect(discScaleSection(state, panel, b, { defaultOpen: true }).defaultOpen).toBe(true);
    const slider = sec.controls.find((c) => c.id === "ds-lat") as Extract<(typeof sec.controls)[number], { type: "slider" }>;
    expect([slider.min, slider.max, slider.step, slider.snapWithin]).toEqual([-90, 75, 1, 1.5]);
    expect(slider.value).toBe(0); // the default, the Equator, sits at 0 on the slider (left = the pole at -90)
    expect(slider.marks!.map((m) => m.label)).toEqual(["N Pole", "45\u00b0 N", "Equator", "45\u00b0 S", "75\u00b0 S"]);
    expect(slider.marks!.map((m) => m.value)).toEqual([-90, -45, 0, 45, 75]);
    expect(slider.marks![2]!.emphasis).toBe(true); // the default tick is emphasised
    expect(slider.format!(0)).toBe("0\u00b0 (Equator)");
    expect(slider.hint).toContain("no flat-model source states how big the disc is");
    const only = sec.controls.find((c) => c.id === "ds-only") as { mount(h: HTMLElement): unknown };
    const h = document.createElement("div");
    only.mount(h);
    expect(h.textContent).toBe("Used by the flat model only. The globe model does not depend on it.");
    slider.onChange(-90);
    await tick();
    expect(state.get().flat.matchLatDeg).toBe(90);
    const reset = sec.controls.find((c) => c.id === "ds-reset") as { label: string; onClick(): void };
    expect(reset.label).toBe("Back to the Equator");
    reset.onClick();
    await tick();
    expect(state.get().flat.matchLatDeg).toBe(0);
    b.setScreenDefault(90); // a screen that declares its own start (none does today)
    expect(discScaleSection(state, panel, b).controls.find((c) => c.id === "ds-reset")).toMatchObject({ label: "Back to the North Pole" });
  });

  it("the card keeps the slider, the reset button and the folded header's value in step; Clay (is-changed) when not the default (the Equator); the lit line under Sunrise's slider", async () => {
    const { state, b } = mk();
    const { panel, updates } = panelStub();
    const sec = discScaleSection(state, panel, b, { observer: true, lit: { controlId: "p-light-r", baseHint: "Base." } });
    const root = document.createElement("section");
    root.className = "section";
    const head = document.createElement("button");
    head.className = "section-head";
    head.append(document.createElement("span"), document.createElementNS("http://www.w3.org/2000/svg", "svg"));
    root.append(head);
    const body = document.createElement("div");
    root.append(body);
    document.body.append(root);
    const card = sec.controls.find((c) => c.id === "ds-card") as { mount(h: HTMLElement): { dispose(): void } };
    const m = card.mount(body);
    expect(body.querySelector(".ds-card")!.getAttribute("aria-label")).toBe("Disc at this scale");
    expect(body.textContent).toContain("Lit circle on this disc");
    expect(root.querySelector(".section-value")!.textContent).toBe("Equator");
    expect(root.querySelector(".section-value")!.classList.contains("is-changed")).toBe(false);
    b.choose(90);
    await tick();
    expect(root.querySelector(".section-value")!.textContent).toBe("North Pole");
    expect(root.querySelector(".section-value")!.classList.contains("is-changed")).toBe(true);
    expect(body.textContent).toContain("20,015 km");
    const last = (id: string) => [...updates].reverse().find((u) => u[0] === id)![1];
    expect(last("ds-lat")["value"]).toBeCloseTo(-90, 12);
    expect(last("ds-reset")).toEqual({ label: "Back to the Equator", disabled: false });
    expect(String(last("p-light-r")["hint"])).toBe("Base. At the North Pole scale. On this disc: 14,153 km.");
    b.reset();
    await tick();
    expect(last("ds-reset")["disabled"]).toBe(true);
    m.dispose();
    root.remove();
  });

  it("the Settings row: five ticks, 'not set' (dimmed, the thumb at the pole, 'Back to each demo's start' disabled) until the first move, then the plan view; panel and row stay in step", async () => {
    const { state, b, saved } = mk();
    setActiveDiscScale(b);
    const row = buildDiscScaleRow(state, b);
    document.body.append(row.root);
    expect(row.root.classList.contains("is-unset")).toBe(true);
    expect(row.root.querySelector<HTMLInputElement>(".st-range")!.getAttribute("aria-valuetext")).toBe("Not set: every demo starts at the Equator");
    expect(row.root.querySelector<HTMLButtonElement>(".ds-link")!.disabled).toBe(true);
    expect(row.root.querySelector(".ds-unset")!.textContent).toContain("Every demo starts at the Equator");
    expect([...row.root.querySelectorAll(".st-mark")].map((x) => x.textContent)).toEqual(["N Pole", "45\u00b0 N", "Equator", "45\u00b0 S", "75\u00b0 S"]);
    row.root.querySelectorAll<HTMLButtonElement>(".st-mark")[2]!.click();
    await tick();
    expect(saved()).toBe(0);
    expect(row.root.classList.contains("is-unset")).toBe(false);
    expect(row.root.querySelector(".st-lens-read")!.textContent).toBe("Match latitude 0\u00b0 (Equator)");
    expect(row.root.querySelectorAll(".st-mark")[2]!.classList.contains("is-on")).toBe(true);
    expect(row.root.querySelector(".ds-prev")!.getAttribute("aria-label")).toContain("Radius 12,742 km");
    expect(row.root.textContent).toContain("40,030 km");
    expect(row.root.querySelector(".ds-facts")!.textContent).not.toContain("East\u2013west at your place");
    const r = row.root.querySelector<HTMLInputElement>(".st-range")!;
    r.value = String(rowPos(-44));
    r.dispatchEvent(new Event("input"));
    await tick();
    expect(state.get().flat.matchLatDeg).toBe(-45); // snaps within 1.5 degrees of a tick
    expect(rowLat(rowPos(-30))).toBe(-30);
    row.root.querySelector<HTMLButtonElement>(".ds-link")!.click();
    await tick();
    expect(saved()).toBeNull();
    expect(row.root.classList.contains("is-unset")).toBe(true);
    row.dispose();
    setActiveDiscScale(null);
  });
});

describe("disc scale: the model pill", () => {
  it("says 'Disc scale: ...' only while the flat model is on and the scale is not the shared default, the Equator (source check of the HUD)", () => {
    const s = readFileSync("src/app/hud.ts", "utf8");
    expect(s).toContain("flat && !isDefaultMatchLat(lat) ? `Disc scale: ${matchLatText(lat)}` : \"\"");
    expect(s).toMatch(/ds-pilltag/);
  });
});

describe("disc scale: the engine's surface frame at scale k", () => {
  it("k = 1 is the unscaled frame, bit for bit, at every morph", () => {
    for (const t of [0, 0.3, 0.7, 1]) for (const [la, lo] of [[-25.3, 152.85], [51.5, -0.12], [0, 0], [89.9, 10]] as const) {
      const a = morphFrame(la, lo, t);
      const b = morphFrame(la, lo, t, undefined, 1);
      expect(b).toEqual(a);
    }
  });

  it("on the disc, the position scales by k and the surface stays level (up = +y, north along the radial)", () => {
    const k = 2 / Math.PI;
    const a = morphFrame(-25.3, 152.85, 1);
    const b = morphFrame(-25.3, 152.85, 1, undefined, k);
    expect(b.position.x).toBeCloseTo(a.position.x * k, 12);
    expect(b.position.z).toBeCloseTo(a.position.z * k, 12);
    expect(b.position.y).toBe(a.position.y);
    expect(b.up.y).toBeCloseTo(1, 12);
    expect(Math.hypot(b.up.x, b.up.z)).toBeLessThan(1e-12);
    expect(b.north).toEqual(a.north);
    expect(b.east).toEqual(a.east);
  });

  it("the globe (morph 0) never changes with k, and mid-morph the frame stays orthonormal", () => {
    const g = morphFrame(40, 20, 0);
    expect(morphFrame(40, 20, 0, undefined, 0.3)).toEqual(g);
    const f = morphFrame(40, 20, 0.6, undefined, 0.5);
    const dot = (p: { x: number; y: number; z: number }, q: { x: number; y: number; z: number }) => p.x * q.x + p.y * q.y + p.z * q.z;
    expect(dot(f.up, f.up)).toBeCloseTo(1, 12);
    expect(dot(f.north, f.north)).toBeCloseTo(1, 12);
    expect(dot(f.up, f.north)).toBeCloseTo(0, 12);
    expect(dot(f.up, f.east)).toBeCloseTo(0, 12);
  });
});

describe("disc scale: wiring (source checks: the stage needs WebGL)", () => {
  const src = (p: string): string => readFileSync(p, "utf8");
  it("the stage follows state.flat.matchLatDeg, eases k before it places the sky, and hands modules flatNow()", () => {
    const s = src("src/engine/stage.ts");
    expect(s).toMatch(/next\.flat\.matchLatDeg !== prev\.flat\.matchLatDeg\) this\.setDiscScale/);
    expect(s).toMatch(/flatNow\(\): FlatParams/);
    expect(s.indexOf("const flatK = this.flatNow()")).toBeLessThan(s.indexOf("this.core.flatSunPosition(this.epoch, flatK)"));
    expect(s).toMatch(/lightRadiusScene\(flatK\)/);
    expect(s).toMatch(/u\.uDiscK\.value = this\.discScaleNow/);
    expect(s).toMatch(/info\.state = this\.stateNow\(s\)/);
  });
  it("the earth shader scales the lit-circle coordinates and the star shader the dome by k", () => {
    expect(src("src/engine/earth.ts")).toMatch(/vDiscXZ = c \* rh\.xz \* ds \+ mapOff;/);
    expect(src("src/engine/starfield.ts")).toMatch(/uDiscK \* rho \* sin\(lon\)/);
  });
  it("no module calls setDiscScale; every flat-capable demo has the shared Disc scale section", () => {
    for (const f of ["flights", "star-trails", "sunrise-sunset", "moon-face", "lunar-eclipse", "over-the-horizon", "scale"]) {
      expect(src(`src/demos/${f}/index.ts`), f).not.toMatch(/setDiscScale/);
    }
    for (const f of ["flights", "star-trails", "sunrise-sunset", "moon-face"]) expect(src(`src/demos/${f}/index.ts`), f).toMatch(/discSection\(state, (ctx\.)?panel/);
    expect(src("src/demos/lunar-eclipse/index.ts")).toMatch(/discSection: discSection\(state, ctx\.panel/);
    expect(src("src/demos/lunar-eclipse/panel.ts")).toMatch(/d\.discSection/);
    expect(src("src/ui/settingsSheet.ts")).toMatch(/buildDiscScaleRow/);
  });
});
