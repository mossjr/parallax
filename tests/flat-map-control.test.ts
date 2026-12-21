// @vitest-environment jsdom
// The flat-map selector (ARCHITECTURE 6.11, D60; Aditya's design docs/design/flat-map.html): the shared setting, its binding, the panel section, the Settings row, the pill.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { bindFlatModel, liveModel } from "../src/app/flatModel";
import { createStore } from "../src/app/store";
import { DEFAULT_SETTINGS, parseSettings, updateSettings } from "../src/app/settings";
import type { SharedState } from "../src/contracts/app";
import { DEFAULT_FLAT_PARAMS } from "../src/core";
import { FLAT_MAPS_ID } from "../src/app/methods-flat-maps";
import { rectScaleFacts, discScaleFacts } from "../src/ui/discScaleControl";
import { FLAT_MAPS_ANCHOR, FLAT_MAP_OPTIONS, FLAT_MAP_WHAT_IF, METHODS_FLAT_MAPS_HREF, buildFlatMapRow, buildLayoutLine, flatMapName, flatMapSection } from "../src/ui/flatMapControl";
import { FLAT_MAP_ICONS, FLAT_MAP_THUMBS, flatMapSvg } from "../src/ui/flatMapIcons";
import type { FlatModelId } from "../src/contracts/core";

const state0 = () => createStore({ place: { name: "Hervey Bay", lat: -25.3, lon: 152.85, timezone: "Australia/Brisbane", region: "QLD" }, flat: { ...DEFAULT_FLAT_PARAMS } } as unknown as SharedState);
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
function mk(initial: FlatModelId = "monopole") {
  const state = state0();
  let saved: FlatModelId = initial;
  const saves: FlatModelId[] = [];
  const b = bindFlatModel(state, { get: () => saved, save: (v) => { saved = v; saves.push(v); } });
  return { state, b, saves, saved: () => saved };
}

describe("the flat model setting", () => {
  it("is the monopole until chosen; an old blob, an unknown name or a wrong type parses to the monopole; the key stays v1", () => {
    expect(DEFAULT_SETTINGS.flatModel).toBe("monopole");
    expect(parseSettings(null).flatModel).toBe("monopole");
    expect(parseSettings(JSON.stringify({ music: 0.3 })).flatModel).toBe("monopole");
    for (const bad of ["Bi-polar", 3, null, {}, [], true, "disc"]) expect(parseSettings(JSON.stringify({ flatModel: bad })).flatModel, String(bad)).toBe("monopole");
    for (const ok of ["monopole", "bipolar", "periodic", "plane"] as const) expect(parseSettings(JSON.stringify({ flatModel: ok })).flatModel).toBe(ok);
    localStorage.clear();
    updateSettings({ flatModel: "periodic" });
    expect(JSON.parse(localStorage.getItem("parallax:settings:v1")!).flatModel).toBe("periodic");
    updateSettings({ flatModel: "monopole" });
  });

  it("the binding: nothing is saved by starting; the live value is undefined for the monopole (every golden reads that as today's disc) and the id for another map", async () => {
    const { state, b, saves } = mk();
    expect(state.get().flat.model).toBeUndefined();
    expect(b.current()).toBe("monopole");
    expect(saves).toEqual([]);
    b.choose("bipolar");
    await tick();
    expect(state.get().flat.model).toBe("bipolar");
    expect(saves).toEqual(["bipolar"]);
    b.choose("monopole");
    await tick();
    expect(state.get().flat.model).toBeUndefined();
    expect(liveModel("monopole")).toBeUndefined();
    expect(liveModel("plane")).toBe("plane");
  });

  it("a saved choice is applied at start; any write to state.flat.model (a panel, a test) is a choice and is saved; a visit-only value is not", async () => {
    const { state, b, saves, saved } = mk("periodic");
    expect(state.get().flat.model).toBe("periodic");
    state.set({ flat: { ...state.get().flat, model: "plane" } });
    await tick();
    expect(saved()).toBe("plane");
    b.setVisit("bipolar");
    await tick();
    expect(state.get().flat.model).toBe("bipolar");
    expect(saved()).toBe("plane"); // a ?model= link is for this visit only
    expect(saves).toEqual(["plane"]);
    b.refresh(); // Settings > Reset all: the persisted value is put back
    await tick();
    expect(state.get().flat.model).toBe("plane");
  });

  it("the state drops the field in a whole-object reset: the saved value comes back", async () => {
    const { state } = mk("bipolar");
    await tick(); // the start-up value has been heard
    state.set({ flat: { ...DEFAULT_FLAT_PARAMS } }); // no model
    await tick();
    expect(state.get().flat.model).toBe("bipolar");
  });
});

describe("the drawings", () => {
  it("four filled pictures and four line icons, our own schematics; a parsed copy carries its size and a private id", () => {
    for (const id of ["monopole", "bipolar", "periodic", "plane"] as const) {
      expect(FLAT_MAP_THUMBS[id]).toContain("<svg");
      expect(FLAT_MAP_ICONS[id]).toContain("<svg");
      const a = flatMapSvg("thumb", id, 48);
      const b = flatMapSvg("thumb", id, 48);
      expect(a.tagName.toLowerCase()).toBe("svg");
      // in the SVG namespace (without it a browser draws nothing), with its drawing inside
      expect(a.namespaceURI).toBe("http://www.w3.org/2000/svg");
      expect(a.querySelector("circle, rect, path")!.namespaceURI).toBe("http://www.w3.org/2000/svg");
      expect(a.getAttribute("width")).toBe("48");
      expect(a.outerHTML).not.toBe("");
      // two copies on one page never share an id
      const ids = (e: Element) => [...e.querySelectorAll("[id]")].map((x) => x.id);
      for (const i of ids(a)) expect(ids(b)).not.toContain(i);
    }
    expect(flatMapSvg("icon", "bipolar", 18).getAttribute("width")).toBe("18");
  });
});

describe("the panel section 'Flat map'", () => {
  const mount = (id: FlatModelId = "monopole") => {
    const { state, b } = mk(id);
    const sec = flatMapSection(state, b);
    const root = document.createElement("section");
    root.className = "section";
    const head = document.createElement("button");
    head.className = "section-head";
    head.append(document.createElementNS("http://www.w3.org/2000/svg", "svg"), document.createElement("span"), document.createElementNS("http://www.w3.org/2000/svg", "svg"));
    root.append(head);
    const body = document.createElement("div");
    root.append(body);
    document.body.append(root);
    const ctl = sec.controls.find((c) => c.id === "fm-group") as { mount(h: HTMLElement): { dispose(): void } };
    const only = sec.controls.find((c) => c.id === "fm-only") as { mount(h: HTMLElement): unknown };
    only.mount(body);
    const m = ctl.mount(body);
    return { state, b, sec, root, body, m };
  };

  it("is 'Flat map', folded by default, with four radio cards in the design's order and words; the selected one says so with aria-checked, not colour", () => {
    const { sec, body, m, root } = mount();
    expect(sec.title).toBe("Flat map");
    expect(sec.id).toBe("flat-map");
    expect(sec.defaultOpen).toBe(false);
    const radios = [...body.querySelectorAll<HTMLElement>('[role="radio"]')];
    expect(radios.map((r) => r.querySelector(".fm-name")!.textContent)).toEqual(["Monopole disc", "Bi-polar", "\u201cPac-Man\u201d rectangle", "Infinite plane"]);
    expect(radios.map((r) => r.getAttribute("aria-checked"))).toEqual(["true", "false", "false", "false"]);
    expect(radios.map((r) => r.tabIndex)).toEqual([0, -1, -1, -1]);
    expect(body.querySelector('[role="radiogroup"]')!.getAttribute("aria-label")).toBe("Flat map");
    expect(body.textContent).toContain("Used by the flat model only. The globe model does not depend on it.");
    // the plain truth about round 1
    expect(body.textContent).toContain("Flight paths uses it; the other demos still draw the monopole disc.");
    m.dispose();
    root.remove();
  });

  it("a click chooses and saves; arrow keys move and select (wrapping); the header carries the map's name in Clay when it is not the monopole", async () => {
    const { state, b, body, root, m } = mount();
    await tick();
    const radios = () => [...body.querySelectorAll<HTMLElement>('[role="radio"]')];
    radios()[2]!.click();
    await tick();
    expect(state.get().flat.model).toBe("periodic");
    expect(b.current()).toBe("periodic");
    expect(radios().map((r) => r.getAttribute("aria-checked"))).toEqual(["false", "false", "true", "false"]);
    const val = root.querySelector(".section-value")!;
    expect(val.textContent).toBe("\u201cPac-Man\u201d rectangle");
    expect(val.classList.contains("is-changed")).toBe(true);
    radios()[2]!.focus();
    radios()[2]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    await tick();
    expect(state.get().flat.model).toBe("plane");
    radios()[3]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    await tick();
    expect(state.get().flat.model).toBeUndefined(); // wrapped to the monopole
    expect(root.querySelector(".section-value")!.classList.contains("is-changed")).toBe(false);
    radios()[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    await tick();
    expect(state.get().flat.model).toBe("plane");
    // the header icon follows the choice (a parsed copy, no markup string)
    expect(root.querySelector(".section-head")!.firstElementChild!.getAttribute("class")).toBe("fm-icon");
    m.dispose();
    root.remove();
  });
});

describe("the Settings row", () => {
  it("is 'Flat map' with four cards in a grid group, labelled by its name, and moves with the panel", async () => {
    const { state, b, saved } = mk();
    const row = buildFlatMapRow(state, b);
    document.body.append(row.root);
    const group = row.root.querySelector<HTMLElement>('[role="radiogroup"]')!;
    expect(group.classList.contains("is-grid")).toBe(true);
    expect(document.getElementById(group.getAttribute("aria-labelledby")!)!.textContent).toBe("Flat map");
    expect(row.root.textContent).toContain("The same setting as the Flat map section in each demo.");
    const radios = [...row.root.querySelectorAll<HTMLElement>('[role="radio"]')];
    radios[1]!.click();
    await tick();
    expect(saved()).toBe("bipolar");
    expect(radios.map((r) => r.getAttribute("aria-checked"))).toEqual(["false", "true", "false", "false"]);
    b.choose("plane"); // changed elsewhere (a panel): the row follows
    await tick();
    expect(radios.map((r) => r.getAttribute("aria-checked"))).toEqual(["false", "false", "false", "true"]);
    row.dispose();
  });
});

describe("neutral words and the pill", () => {
  it("names and one-liners are the design's; a layout no source gives is a What-if (D67), the monopole shows none; nothing calls any map right or wrong", () => {
    expect(FLAT_MAP_OPTIONS.map((o) => o.id)).toEqual(["monopole", "bipolar", "periodic", "plane"]);
    expect(FLAT_MAP_WHAT_IF.monopole).toBeNull();
    for (const id of ["bipolar", "periodic", "plane"] as const) {
      expect(FLAT_MAP_WHAT_IF[id]!.chip.startsWith("What if: ")).toBe(true);
      expect(FLAT_MAP_WHAT_IF[id]!.detail.length).toBeGreaterThan(20);
    }
    const all = JSON.stringify([FLAT_MAP_OPTIONS, FLAT_MAP_WHAT_IF]).toLowerCase();
    for (const bad of ["impossible", "wrong", "false", "lie", "hoax", "debunk", "proves"]) expect(all).not.toContain(bad);
    expect(flatMapName("periodic")).toBe("\u201cPac-Man\u201d rectangle");
  });

  it("the pill names the map and carries the What-if chip only while a flat map other than the monopole is on a screen that uses it (source check of the HUD)", () => {
    const s = readFileSync("src/app/hud.ts", "utf8");
    expect(s).toMatch(/const mapId = flat && stage\.flatMap !== null \? \(stage\.flatMap\.id as FlatModelId\) : "monopole"/);
    expect(s).toMatch(/Flat model · \$\{flatMapName\(mapId\)\}/);
    expect(s).toMatch(/FLAT_MAP_WHAT_IF\[mapId\]/);
  });

  it("wiring: only a screen that says flatMaps draws on the chosen map; the shell turns it on entering and off leaving; the stage follows state.flat.model", () => {
    const src = (f: string) => readFileSync(f, "utf8");
    expect(src("src/demos/flights/meta.ts")).toMatch(/flatMaps: true/);
    for (const d of ["star-trails", "sunrise-sunset", "moon-face", "lunar-eclipse"]) expect(src(`src/demos/${d}/meta.ts`), d).not.toMatch(/flatMaps/);
    expect(src("src/app/shell.ts")).toMatch(/setFlatMapsEnabled\(entry\.meta\.flatMaps === true\)/);
    expect(src("src/app/shell.ts")).toMatch(/setFlatMapsEnabled\(false\)/);
    expect(src("src/engine/stage.ts")).toMatch(/next\.flat\.model !== prev\.flat\.model\) this\.applyFlatMap\(\)/);
    expect(src("src/ui/settingsSheet.ts")).toMatch(/buildFlatMapRow/);
    expect(src("src/demos/flights/index.ts")).toMatch(/flatMapSelectorSection\(state\)/);
    // the shared Flat map is saved nowhere but through the binding
    expect(src("src/main.ts")).toMatch(/bindFlatModel\(state/);
  });
});

describe("Aditya's R1 pass (D67 layout line, chip, Pac-Man map width)", () => {
  it("the standing layout line: empty for the monopole; for the other three 'No source gives this layout: <layout>.' with a Methods link to the flat-maps section", () => {
    expect(FLAT_MAPS_ANCHOR).toBe(FLAT_MAPS_ID);
    expect(METHODS_FLAT_MAPS_HREF).toBe(`/methods#${FLAT_MAPS_ID}`);
    const l = buildLayoutLine();
    l.paint("monopole");
    expect(l.root.hidden).toBe(true);
    const say: Record<string, string> = { bipolar: "two-disc layout", periodic: "periodic rectangle", plane: "no rim" };
    for (const id of ["bipolar", "periodic", "plane"] as const) {
      l.paint(id);
      expect(l.root.hidden).toBe(false);
      expect(l.root.textContent).toBe(`What ifNo source gives this layout: ${say[id]}. Methods`);
      expect(l.root.querySelector("a")!.getAttribute("href")).toBe(METHODS_FLAT_MAPS_HREF);
      expect(FLAT_MAP_WHAT_IF[id]!.chip).toBe(`What if: ${say[id]}`);
    }
    l.paint("monopole");
    expect(l.root.hidden).toBe(true);
  });

  it("the panel shows the line only while a what-if map is chosen", async () => {
    const { state, b } = mk();
    const sec = flatMapSection(state, b);
    const root = document.createElement("section");
    root.className = "section";
    const head = document.createElement("button");
    head.className = "section-head";
    head.append(document.createElementNS("http://www.w3.org/2000/svg", "svg"), document.createElement("span"), document.createElementNS("http://www.w3.org/2000/svg", "svg"));
    const body = document.createElement("div");
    root.append(head, body);
    document.body.append(root);
    (sec.controls.find((c) => c.id === "fm-group") as { mount(h: HTMLElement): unknown }).mount(body);
    const line = () => body.querySelector<HTMLElement>(".fm-layout")!;
    await tick();
    expect(line().hidden).toBe(true);
    b.choose("bipolar");
    await tick();
    expect(line().hidden).toBe(false);
    expect(line().textContent).toContain("two-disc layout");
    b.choose("monopole");
    await tick();
    expect(line().hidden).toBe(true);
    root.remove();
  });

  it("the Pac-Man map says 'Map width' in place of the disc's radius and ring: 2 pi R cos(match latitude), north-south true, east-west cos(match)/cos(your latitude); held within 75 degrees", () => {
    const eq = rectScaleFacts(0);
    expect(eq.map((f) => f.label)).toEqual(["Map width", "North\u2013south"]);
    expect(eq[0]!.value).toMatch(/40,030/);
    expect(eq[0]!.small).toMatch(/globe 40,030/);
    expect(eq[1]!.value).toBe("\u00d7 1.00");
    const at45 = rectScaleFacts(45);
    expect(at45[0]!.value).toMatch(/28,3/); // 40,030 x cos 45
    // a stored 90 N from the disc maps is held at 75 N: the same width as 75 N
    expect(rectScaleFacts(90)[0]!.value).toBe(rectScaleFacts(75)[0]!.value);
    const here = rectScaleFacts(0, { place: { lat: -25.3, lon: 152.85 } });
    expect(here.map((f) => f.label)).toEqual(["Map width", "North\u2013south", "East\u2013west at your place"]);
    expect(here[2]!.value).toBe("\u00d7 1.11"); // 1 / cos 25.3 degrees
    // the disc's card is unchanged
    expect(discScaleFacts(0).map((f) => f.label)).toEqual(["Disc radius", "Equator ring", "North\u2013south"]);
  });

  it("the stage chip is a link to Methods (source check of the HUD)", () => {
    const h = readFileSync("src/app/hud.ts", "utf8");
    expect(h).toMatch(/class: "fm-stage-chip", href: METHODS_FLAT_MAPS_HREF/);
  });
});
