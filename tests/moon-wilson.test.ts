import { describe, expect, it } from "vitest";
import { WILSON_KEY, loadWilson, parseWilson, saveWilson, type WilsonStore } from "../src/demos/moon-face/wilson";

const memory = (): WilsonStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
};

describe("Wilson mode setting", () => {
  it("is off by default and for anything that is not exactly the stored 1", () => {
    expect(parseWilson(null)).toBe(false);
    for (const bad of ["", "0", "true", "on", "11", " 1", "{}"]) expect(parseWilson(bad)).toBe(false);
    expect(parseWilson("1")).toBe(true);
  });

  it("is remembered, and off leaves nothing behind", () => {
    const s = memory();
    expect(loadWilson(s)).toBe(false);
    saveWilson(true, s);
    expect(s.data.get(WILSON_KEY)).toBe("1");
    expect(loadWilson(s)).toBe(true);
    saveWilson(false, s);
    expect(s.data.size).toBe(0);
    expect(loadWilson(s)).toBe(false);
  });

  it("survives blocked storage: off, and no throw", () => {
    const broken: WilsonStore = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("blocked");
      },
      removeItem() {
        throw new Error("blocked");
      },
    };
    expect(loadWilson(broken)).toBe(false);
    expect(() => saveWilson(true, broken)).not.toThrow();
    expect(() => saveWilson(false, broken)).not.toThrow();
    expect(loadWilson(null)).toBe(false);
    expect(() => saveWilson(true, null)).not.toThrow();
  });
});
