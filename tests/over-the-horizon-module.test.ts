// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import type { Control, DemoContext, PanelSection, SharedState, Store } from "../src/contracts/app";
import demo from "../src/demos/over-the-horizon";

// the picture (Vikram's scene.ts) is tested on its own; here the module is tested against a scene that only remembers what it was told
vi.mock("../src/demos/over-the-horizon/scene", () => ({
  HorizonScene: class {
    input: unknown = null;
    panelWidthPx(): number { return 720; }
    attach(): void {}
    setInput(i: unknown): void { this.input = i; }
    update(): void {}
    dispose(): void {}
  },
}));
import { DEFAULT_CONTROLS, toLog } from "../src/demos/over-the-horizon/model";

function fakeStore(init: Partial<SharedState> = {}): Store<SharedState> {
  let s = { model: "globe", view: "outside", compare: false, reducedMotion: false, pickMode: false, ...init } as unknown as SharedState;
  const subs: Array<(n: SharedState, p: SharedState) => void> = [];
  return {
    get: () => s,
    set(p) { const prev = s; s = { ...s, ...p } as SharedState; for (const f of subs) f(s, prev); },
    subscribe(f) { subs.push(f); return () => { subs.splice(subs.indexOf(f), 1); }; },
  };
}

function ctxOf(store = fakeStore()) {
  const updates: Array<[string, Record<string, unknown>]> = [];
  const disposers: Array<() => void> = [];
  const stage = { setPinVisible: vi.fn(), setMainPassEnabled: vi.fn() };
  const ctx = {
    state: store, stage, core: {}, labels: {}, audio: { sfx: vi.fn() },
    panel: { update: (id: string, patch: Record<string, unknown>) => { updates.push([id, patch]); }, replaceSection: vi.fn() },
    scope: { add: vi.fn(), onDispose: (f: () => void) => { disposers.push(f); } },
    photos: [], signal: new AbortController().signal, overlayRoot: document.createElement("div"),
  } as unknown as DemoContext;
  return { ctx, updates, disposers, stage, store };
}
const flat = (sections: PanelSection[]): Control[] => sections.flatMap((s) => s.controls);

describe("Over the horizon module", () => {
  it("builds a panel whose control ids are unique, with exactly one primary button, and defaults equal to the model's defaults", () => {
    const { ctx } = ctxOf();
    const inst = demo.create(ctx);
    const controls = flat(inst.sections());
    const ids = controls.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(controls.filter((c) => c.type === "button" && c.variant === "primary")).toHaveLength(1);
    const slider = (id: string) => controls.find((c) => c.id === id) as Extract<Control, { type: "slider" }>;
    expect(slider("ho-eye").value).toBeCloseTo(toLog(2), 12);
    expect(slider("ho-distance").value).toBeCloseTo(toLog(20), 12);
    expect(slider("ho-radius").value).toBe(DEFAULT_CONTROLS.radiusKm);
    expect(slider("ho-lens").value).toBeCloseTo(DEFAULT_CONTROLS.lensHFovDeg, 12);
    expect((controls.find((c) => c.id === "ho-k") as Extract<Control, { type: "segmented" }>).value).toBe("standard");
  });

  it("on enter it goes side by side, hides the pin, and puts the numbers on the card; on exit it puts things back", async () => {
    const { ctx, stage, store, disposers } = ctxOf();
    const inst = demo.create(ctx);
    const host = document.createElement("div");
    const card = flat(inst.sections()).find((c) => c.id === "ho-card-host") as Extract<Control, { type: "custom" }>;
    card.mount(host);
    await inst.enter();
    expect(store.get().compare).toBe(true);
    expect(stage.setPinVisible).toHaveBeenCalledWith(false);
    const text = host.textContent ?? "";
    expect(text).toContain("Globe model predicts");
    expect(text).toContain("Flat model predicts");
    expect(text).toContain("0: no geometric hiding");
    expect(text).toContain("Refraction: k = 0.143");
    for (const d of disposers.reverse()) d();
    expect(store.get().compare).toBe(false);
    expect(stage.setPinVisible).toHaveBeenLastCalledWith(true);
  });

  it("choosing a target and a distance changes the card to match core/horizon.ts", async () => {
    const { ctx } = ctxOf();
    const inst = demo.create(ctx);
    const host = document.createElement("div");
    const cs = flat(inst.sections());
    (cs.find((c) => c.id === "ho-card-host") as Extract<Control, { type: "custom" }>).mount(host);
    await inst.enter();
    const dbg = (window as unknown as { __parallax: Record<string, { set(p: object): void; view: { globe: { hiddenM: number } } }> }).__parallax["over-the-horizon"]!;
    dbg.set({ objectId: "container", distanceKm: 20, eyeHeightM: 1.7, kChoice: "none" });
    expect(dbg.view.globe.hiddenM).toBeCloseTo(18.4817, 3);
    expect(host.querySelector('[data-row="hidden"]')?.textContent).toContain("18.48 m");
  });

  it("Sail away moves the distance outward every frame, stops at 200 km, and pausing stops it", async () => {
    const { ctx, updates } = ctxOf();
    const inst = demo.create(ctx);
    const cs = flat(inst.sections());
    await inst.enter();
    const dbg = (window as unknown as { __parallax: Record<string, { sail: { playing: boolean; distanceKm: number }; controls: { distanceKm: number } }> }).__parallax["over-the-horizon"]!;
    (cs.find((c) => c.id === "ho-sail") as Extract<Control, { type: "button" }>).onClick();
    expect(dbg.sail.playing).toBe(true);
    const frame = { dt: 0.5, simDt: 0, epochMs: 0, morph: 0, mode: "outside", state: ctx.state.get() } as never;
    inst.update(frame);
    expect(dbg.controls.distanceKm).toBeCloseTo(20.5, 9);
    expect(updates.some(([id]) => id === "ho-distance")).toBe(true);
    for (let i = 0; i < 400; i++) inst.update(frame);
    expect(dbg.controls.distanceKm).toBe(200);
    expect(dbg.sail.playing).toBe(false);
  });

  it("with reduced motion, Sail away jumps to the far end instead of animating", async () => {
    const { ctx } = ctxOf(fakeStore({ reducedMotion: true }));
    const inst = demo.create(ctx);
    const cs = flat(inst.sections());
    await inst.enter();
    (cs.find((c) => c.id === "ho-sail") as Extract<Control, { type: "button" }>).onClick();
    const dbg = (window as unknown as { __parallax: Record<string, { sail: { playing: boolean }; controls: { distanceKm: number } }> }).__parallax["over-the-horizon"]!;
    expect(dbg.sail.playing).toBe(false);
    expect(dbg.controls.distanceKm).toBe(200);
  });
});
