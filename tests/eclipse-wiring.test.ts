import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { demos } from "../src/demos/registry";
import { meta } from "../src/demos/lunar-eclipse/meta";

const read = (p: string): string => readFileSync(p, "utf8");
const index = read("src/demos/lunar-eclipse/index.ts");
const scene = read("src/demos/lunar-eclipse/scene.ts");
const tile = read("src/demos/lunar-eclipse/tile.ts");
const css = read("src/demos/lunar-eclipse/lunar-eclipse.css");
const stage = read("src/engine/stage.ts");
const earth = read("src/engine/earth.ts");

describe("Demo 6 registration", () => {
  it("is in the registry once, with its own observers (no Place, no pin) and its own photo card", () => {
    expect(demos.filter((d) => d.meta.id === "lunar-eclipse")).toHaveLength(1);
    expect(meta.usesLocation).toBe(false);
    expect(meta.photoDemo).toBeNull();
    expect(meta.order).toBe(6);
  });
});

describe("what the picture draws (source checks: the DOM and WebGL are not in this test run)", () => {
  it("the cones exist on the globe model only: they fade out with the morph and are hidden once it has gone", () => {
    expect(scene).toMatch(/coneOn = globeness > 0\.02/);
    expect(scene).toMatch(/umbra\.visible = penumbra\.visible = edgeU\.visible = coneOn/);
  });
  it("the cones start past the Earth's far side so they never lie over the Earth's own night side", () => {
    expect(scene).toMatch(/const x0 = 1;/);
  });
  it("the flat model gets no shadow: the tile's shadow uniform is off when there is none, and the note says so", () => {
    expect(tile).toMatch(/uniforms\.on\.value = sh \? 1 : 0/);
    expect(index).toMatch(/Flat model: no shadow is stated/);
    expect(index).toMatch(/The flat model's sources give no size or path for the shadow/);
  });
  it("a tile is never inside the glass: no backdrop blur over the canvas the Moon is drawn into", () => {
    expect(tile).not.toMatch(/class: "ec-tile glass"/);
    expect(css).not.toMatch(/\.ec-tile[^{]*\{[^}]*backdrop-filter/);
  });
  it("the shadow circle is exact: the tile's uniform is the core's centre and radii, in Moon radii", () => {
    expect(tile).toMatch(/uniforms\.centre\.value\.set\(sh\.centre\.x, sh\.centre\.y, 0\)/);
    expect(tile).toMatch(/uniforms\.radii\.value\.set\(sh\.umbraRadius, sh\.penumbraRadius\)/);
  });
  it("the true-scale animation hands the camera back, and Esc cancels it without leaving the demo", () => {
    expect(index).toMatch(/stage\.setOutsideOverride\?\.\(null\)/);
    expect(index).toMatch(/e\.stopImmediatePropagation\(\)/);
  });
  it("the time stays inside the eclipse's window and stops at its end", () => {
    expect(index).toMatch(/epoch > w\.toMs \|\| epoch < w\.fromMs/);
  });
});

describe("what leaves the other demos untouched", () => {
  it("ECL-4: between 641 and 1000 px the tiles are one row that scrolls sideways and the dock is capped in height, so the active tile is always reachable", () => {
    expect(css).toMatch(/@media \(max-width: 1000px\) and \(min-width: 641px\) \{\s+\.ec-tiles \{ flex-wrap: nowrap; overflow-x: auto;/);
    expect(css).toMatch(/\.ec-dock \{ max-height: calc\(100vh - 2 \* var\(--panel-margin\)\); overflow-y: auto;/);
  });
  it("ECL-5: on a phone the observers are named in their tiles only, so the picture's labels never land on each other", () => {
    expect(scene).toMatch(/window\.innerWidth <= 640\) return false/);
  });
  it("the Earth's Moon-region tint is off by default and is switched off on the way out", () => {
    expect(stage).toMatch(/uMoonRegion: \{ value: 0 \}/);
    expect(earth).toMatch(/\* uMoonRegion/);
    expect(index).toMatch(/stage\.uniforms\.uMoonRegion\.value = 0/);
  });
  it("the vertical shift is zero by default and put back on the way out", () => {
    expect(stage).toMatch(/shiftTargetY = 0/);
    expect(index).toMatch(/stage\.setVerticalShift\?\.\(0\)/);
  });
  it("the observer labels, the cone labels and the markers are removed on dispose", () => {
    expect(scene).toMatch(/labels\.remove\(id\)/);
    expect(scene).toMatch(/labels\.remove\(`ec-obs-\$\{m\.id\}`\)/);
  });
  it("the pin comes back and the day and night shading goes off", () => {
    expect(index).toMatch(/stage\.setPinVisible\?\.\(true\)/);
    expect(index).toMatch(/userData\["dayNight"\] = false/);
  });
});
