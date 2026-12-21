// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { bindDiscScale, setActiveDiscScale } from "../src/app/discScale";
import { createStore } from "../src/app/store";
import { DEFAULT_SETTINGS, parseMatchLat, parseSettings, updateSettings } from "../src/app/settings";
import type { SharedState } from "../src/contracts/app";
import { DEFAULT_FLAT_PARAMS } from "../src/core";
import { matchScale } from "../src/core/disc-scale";
import { morphFrame } from "../src/engine/morph";
import { discScaleLines, matchLatText, mountDiscScaleControl } from "../src/ui/discScaleControl";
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
  it("untouched: every screen starts from its own default (90, the pole, k = 1; Flights 0), and nothing is saved by entering or leaving a screen", async () => {
    const { state, b, saves } = mk();
    expect(state.get().flat.matchLatDeg).toBe(90);
    expect(matchScale(state.get().flat.matchLatDeg!)).toBe(1);
    b.setScreenDefault(0); // Flights opens
    expect(state.get().flat.matchLatDeg).toBe(0);
    await tick();
    b.setScreenDefault(undefined); // leaves
    expect(state.get().flat.matchLatDeg).toBe(90);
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

describe("disc scale: the shared control", () => {
  it("shows the four presets, the figures from the one function, and writes through the binding; panel and sheet stay in step", async () => {
    const { state, b, saved } = mk();
    setActiveDiscScale(b);
    const a = document.createElement("div");
    const c = document.createElement("div");
    document.body.append(a, c);
    const panel = mountDiscScaleControl(a, { state, binding: b });
    const sheet = mountDiscScaleControl(c, { state, binding: b });
    expect([...a.querySelectorAll(".ds-preset")].map((x) => x.textContent)).toEqual(["North Pole", "45\u00b0 N", "Equator", "45\u00b0 S"]);
    expect(a.textContent).toContain("No flat-model source gives the disc's scale, so it is an assumption you can change.");
    expect(a.querySelector<HTMLButtonElement>(".ds-reset")!.disabled).toBe(true); // nothing chosen yet
    expect(a.querySelector(".ds-val")!.textContent).toBe("North Pole");
    // the Equator preset in the panel: the sheet's control follows
    a.querySelectorAll<HTMLButtonElement>(".ds-preset")[2]!.click();
    await tick();
    expect(saved()).toBe(0);
    expect(c.querySelector(".ds-val")!.textContent).toBe("Equator");
    expect(c.querySelector<HTMLInputElement>(".ds-range")!.value).toBe("0");
    expect(c.querySelectorAll(".ds-preset")[2]!.getAttribute("aria-pressed")).toBe("true");
    expect(c.querySelectorAll(".ds-preset")[0]!.getAttribute("aria-pressed")).toBe("false");
    expect(c.textContent).toContain("12,742");
    expect(c.textContent).toContain("40,030");
    // the sheet's slider: 45 S
    const r = c.querySelector<HTMLInputElement>(".ds-range")!;
    r.value = "-45";
    r.dispatchEvent(new Event("input"));
    await tick();
    expect(state.get().flat.matchLatDeg).toBe(-45);
    expect(a.querySelector(".ds-val")!.textContent).toBe("45\u00b0 S");
    // reset: back to this screen's start (the pole), and the choice is forgotten
    a.querySelector<HTMLButtonElement>(".ds-reset")!.click();
    await tick();
    expect(saved()).toBeNull();
    expect(a.querySelector(".ds-val")!.textContent).toBe("North Pole");
    panel.dispose();
    sheet.dispose();
    expect(a.querySelector(".ds")).toBeNull();
    setActiveDiscScale(null);
  });

  it("the lines: disc radius, equator ring against the globe's, east-west at the place, north-south, lit circle on this disc (km)", () => {
    const ls = (lat: number) => Object.fromEntries(discScaleLines(lat, { lat: -25.3, lon: 152.85 }, 14153).map((l) => [l.label, l.value]));
    expect(ls(90)["Disc radius"]).toBe("20,015 km");
    expect(ls(90)["Equator ring"]).toBe("62,879 km (globe 40,030 km)");
    expect(ls(90)["Lit circle on this disc"]).toBe("14,153 km");
    expect(ls(0)["Disc radius"]).toBe("12,742 km");
    expect(ls(0)["Equator ring"]).toBe("40,030 km (globe 40,030 km)");
    expect(ls(0)["Lit circle on this disc"]).toBe("9,010 km");
    expect(ls(0)["North\u2013south"]).toBe("\u00d70.64");
    // East-west at 25.3 S on the equator-matched disc: k c / sin c
    const c = ((90 + 25.3) * Math.PI) / 180;
    expect(ls(0)["East\u2013west at your place"]).toBe(`\u00d7${(((2 / Math.PI) * c) / Math.sin(c)).toFixed(2)}`);
    expect(matchLatText(90)).toBe("North Pole");
    expect(matchLatText(0)).toBe("Equator");
    expect(matchLatText(-45)).toBe("45\u00b0 S");
    expect(matchLatText(34)).toBe("34\u00b0 N");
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
    expect(src("src/engine/earth.ts")).toMatch(/vDiscXZ = c \* rh\.xz \* ds;/);
    expect(src("src/engine/starfield.ts")).toMatch(/uDiscK \* rho \* sin\(lon\)/);
  });
  it("no module calls setDiscScale; every flat-capable Model parameters section carries the shared control", () => {
    for (const f of ["flights", "star-trails", "sunrise-sunset", "moon-face", "lunar-eclipse", "over-the-horizon", "scale"]) {
      expect(src(`src/demos/${f}/index.ts`), f).not.toMatch(/setDiscScale/);
    }
    expect(src("src/app/shared.ts")).toMatch(/discScaleControl\(state\),\n\s+\.\.\.keys\.map/);
    expect(src("src/ui/settingsSheet.ts")).toMatch(/mountDiscScaleControl/);
  });
});
