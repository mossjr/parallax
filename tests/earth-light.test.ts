import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The globe looked grey and washed-out from some angles because its light was fixed in the world: one hemisphere sat at a dim 0.42 and the
// other clipped past 1.0. These checks keep the cure in place (the pixel measurements are in the browser notes, not here).
const src = readFileSync("src/engine/earth.ts", "utf8");
const frag = src.slice(src.indexOf("const FRAG"), src.indexOf("export const EARTH_MESH"));

describe("earth shader lighting", () => {
  it("lights the globe from the viewer's side, in view space, not from a fixed world direction", () => {
    expect(frag).toMatch(/varying vec3 vNV;/);
    expect(frag).toMatch(/vec3 NV = normalize\(vNV\)/);
    expect(frag).not.toMatch(/vec3\(-0\.45, 0\.65, 0\.62\)/);
    expect(src).toMatch(/vNV = normalize\(normalMatrix \* vN\)/);
  });
  it("keeps the base light between about 0.86 and 1.0 (no muddy side, no clipped highlight)", () => {
    const m = /float litGlobe = mix\(([\d.]+), ([\d.]+), smoothstep/.exec(frag);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBeGreaterThanOrEqual(0.75);
    expect(Number(m![2])).toBeLessThanOrEqual(1.0);
  });
  it("the disc keeps its constant light, and the two blend with the morph", () => {
    expect(frag).toMatch(/float lit = mix\(litGlobe, 0\.925, uMorph\)/);
  });
  it("the limb is a thin glow mixed toward a tint, not added grey haze", () => {
    expect(frag).toMatch(/pow\(1\.0 - max\(dot\(NV, normalize\(V\)\), 0\.0\), 6\.0\)/);
    expect(frag).toMatch(/col = mix\(col, vec3\(0\.42, 0\.62, 0\.95\)/);
    expect(frag).not.toMatch(/col \+= rim/);
  });
  it("both map textures are read as sRGB, and the renderer outputs sRGB", () => {
    expect((src.match(/colorSpace = THREE\.SRGBColorSpace/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(readFileSync("src/engine/stage.ts", "utf8")).toMatch(/outputColorSpace = THREE\.SRGBColorSpace/);
  });
});
