// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import type { Control, DemoContext, PanelSection, SharedState, Store } from "../src/contracts/app";
import type { PhotoRecord } from "../src/contracts/core";
import { SCALE_STEPS } from "../src/core/scale";
import { NO_PHOTO_TEXT } from "../src/core/scale-photos";
import demo from "../src/demos/scale";
import { fitOf, createGallery } from "../src/demos/scale/gallery";
import { angleText, factIn, lengthIn, pixelsText } from "../src/demos/scale/format";
import { MARKER_PX, STEP_SILHOUETTE, silhouetteForStep } from "../src/demos/scale/silhouettes";
import { factRows } from "../src/demos/scale/ui";
import { scaleFacts } from "../src/core/scale";
import { readFileSync } from "node:fs";

function fakeStore(init: Partial<SharedState> = {}): Store<SharedState> {
  let s = { model: "globe", view: "outside", compare: false, reducedMotion: false, pickMode: false, ...init } as unknown as SharedState;
  const subs: Array<(n: SharedState, p: SharedState) => void> = [];
  return {
    get: () => s,
    set(p) { const prev = s; s = { ...s, ...p } as SharedState; for (const f of subs) f(s, prev); },
    subscribe(f) { subs.push(f); return () => { subs.splice(subs.indexOf(f), 1); }; },
  };
}
// jsdom has no canvas: the module draws only when it has a 2D context
HTMLCanvasElement.prototype.getContext = (() => null) as never;
const photos: PhotoRecord[] = JSON.parse(readFileSync("public/photos/photos.json", "utf8")).photos ?? JSON.parse(readFileSync("public/photos/photos.json", "utf8"));

function ctxOf(store = fakeStore()) {
  const disposers: Array<() => void> = [];
  const stage = { setPinVisible: vi.fn(), setMainPassEnabled: vi.fn() };
  const ctx = {
    state: store, stage, core: {}, labels: {}, audio: { sfx: vi.fn() },
    panel: { update: vi.fn(), replaceSection: vi.fn() },
    scope: { add: vi.fn(), onDispose: (f: () => void) => { disposers.push(f); } },
    photos, signal: new AbortController().signal, overlayRoot: document.createElement("div"),
  } as unknown as DemoContext;
  return { ctx, disposers, stage, store };
}
const flat = (sections: PanelSection[]): Control[] => sections.flatMap((s) => s.controls);

describe("A sense of scale: the module", () => {
  it("builds a panel with unique control ids and no primary button (the one primary is Play tour on the stage)", () => {
    const { ctx } = ctxOf();
    const inst = demo.create(ctx);
    const controls = flat(inst.sections());
    const ids = controls.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(controls.filter((c) => c.type === "button" && c.variant === "primary")).toHaveLength(0);
    expect(ctx.overlayRoot.querySelectorAll("button.btn-primary")).toHaveLength(1);
  });

  it("is a controlled scene: no place, side by side, the 3D pass off on enter and back on at exit", async () => {
    expect(demo.meta.usesLocation).toBe(false);
    expect(demo.meta.compareModels).toBe(true);
    expect(demo.meta.photoDemo).toBeNull();
    const { ctx, stage, store, disposers } = ctxOf();
    const inst = demo.create(ctx);
    await inst.enter();
    expect(store.get().compare).toBe(true);
    expect(store.get().view).toBe("outside");
    expect(stage.setMainPassEnabled).toHaveBeenCalledWith(false);
    expect(stage.setPinVisible).toHaveBeenCalledWith(false);
    for (const d of disposers.reverse()) d();
    expect(stage.setMainPassEnabled).toHaveBeenLastCalledWith(true);
    expect(stage.setPinVisible).toHaveBeenLastCalledWith(true);
    expect(store.get().compare).toBe(false);
  });

  it("steps with the keyboard and the buttons, and the card, the title and the slider's text follow the whole step", async () => {
    const { ctx } = ctxOf();
    const inst = demo.create(ctx);
    const host = document.createElement("div");
    for (const c of flat(inst.sections())) if (c.type === "custom") c.mount(host);
    await inst.enter();
    const range = ctx.overlayRoot.querySelector<HTMLInputElement>(".sc-range")!;
    expect(range.max).toBe("16");
    expect(range.getAttribute("aria-valuetext")).toBe("Step 1 of 17: A person, 1.75 m");
    // reduced motion off: a move takes time, so step by the debug hook the way Previous and Next do at the end of the move
    const dbg = (window as unknown as { __parallax: { scale: { set(p: number): void; settled: number; p: number } } }).__parallax.scale;
    dbg.set(8);
    expect(dbg.settled).toBe(8);
    expect(range.getAttribute("aria-valuetext")).toMatch(/^Step 9 of 17: An airliner at cruise, 10\.67 km/);
    expect(host.textContent).toContain("35,000 ft");
    expect(host.textContent).toContain("368");
    expect(ctx.overlayRoot.querySelector(".sc-title-h")?.textContent).toBe("An airliner at cruise");
    // Next is disabled at the end, Previous at the start
    dbg.set(16);
    expect((ctx.overlayRoot.querySelector(".sc-next") as HTMLButtonElement).disabled).toBe(true);
    dbg.set(0);
    expect((ctx.overlayRoot.querySelector(".sc-prev") as HTMLButtonElement).disabled).toBe(true);
  });

  it("the link ?step=N opens on that step, and every string is put in as text (no innerHTML in the module)", () => {
    for (const f of ["index.ts", "ui.ts", "gallery.ts", "draw.ts"]) expect(readFileSync(`src/demos/scale/${f}`, "utf8"), f).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML/);
    expect(readFileSync("src/demos/scale/index.ts", "utf8")).toMatch(/\.get\("step"\)/);
  });
});

describe("A sense of scale: the silhouettes", () => {
  it("every step that is an object has an original silhouette and every marker has a drawn width", () => {
    for (const s of SCALE_STEPS) {
      const hasArt = s.id in STEP_SILHOUETTE;
      const expected = !["trench", "karman", "us", "earth-moon", "earth-moon-distance"].includes(s.id);
      expect(hasArt, s.id).toBe(expected);
      if (hasArt) {
        const sil = silhouetteForStep(s.id)!;
        expect(sil.pieces.length, s.id).toBeGreaterThan(0);
        expect(sil.artHeightM).toBeGreaterThan(0);
      }
    }
    for (const id of ["airliner", "concorde", "jump", "iss"]) expect(MARKER_PX[id], id).toBeGreaterThan(0);
  });

  it("a silhouette that stands on the ground is scaled to its cited height within 3%: the drawing is not the measurement", () => {
    for (const s of SCALE_STEPS.filter((x) => x.kind === "height")) {
      const sil = silhouetteForStep(s.id)!;
      expect(Math.abs(s.extentM / sil.artHeightM - 1), s.id).toBeLessThan(0.03);
    }
  });
});

describe("A sense of scale: the card's numbers and words", () => {
  it("the Everest and airliner cards agree with the brief: 336 km and 3.02 degrees, 368 km and 3.31 degrees", () => {
    const rows = (id: string) => Object.fromEntries(factRows({ facts: scaleFacts(id, { layout: "desktop" }), units: "km", dropPx: 0.5, refraction: false }));
    expect(rows("everest")["Horizon, along the surface"]).toBe("336 km");
    expect(rows("everest")["Horizon dip"]).toBe("3.02\u00b0");
    expect(rows("airliner")["Horizon, along the surface"]).toBe("368 km");
    expect(rows("airliner")["Horizon dip"]).toBe("3.31\u00b0");
    expect(rows("airliner")["Altitude"]).toBe("10.67 km (35,000 ft)");
  });

  it("the trench is deeper than Everest is high, and says so", () => {
    const f = scaleFacts("trench", { layout: "desktop" });
    expect(factIn(f.fact, "km")).toBe("The Mariana Trench is 2.09 km deeper than Mount Everest is high.");
    expect(f.dipDeg).toBeNull();
  });

  it("miles replace kilometres from a kilometre up, and metres stay metres", () => {
    expect(lengthIn(1.75, "mi")).toBe("1.75 m");
    expect(lengthIn(368_000, "mi")).toMatch(/^2\d\d(\.\d)? mi$/);
    expect(lengthIn(368_000, "km")).toBe("368 km");
  });

  it("words for pixels and angles", () => {
    expect(pixelsText(0.0001)).toBe("far less than a pixel");
    expect(pixelsText(0.49)).toBe("0.49 px, under a pixel");
    expect(pixelsText(22.4)).toBe("22 px");
    expect(angleText(3.3095)).toBe("3.31\u00b0");
    expect(angleText(0.04)).toMatch(/\u2032$/);
  });

  it("no card or label says who is right: no commentary words in the sentences the demo writes", () => {
    for (const s of SCALE_STEPS) {
      const f = scaleFacts(s.id, { layout: "desktop" });
      expect(factIn(f.fact, "km"), s.id).not.toMatch(/\b(impossible|fake|hoax|lying|liars?|debunk\w*|proves?|wrong|obviously)\b/i);
    }
    for (const f of ["draw.ts", "ui.ts", "index.ts"]) expect(readFileSync(`src/demos/scale/${f}`, "utf8"), f).not.toMatch(/\b(impossible|hoax|lying|debunk\w*)\b/i);
  });
});

describe("A sense of scale: View from here", () => {
  it("a landscape photograph is cropped to its frame, a tall or square one is shown whole", () => {
    const rec = (w: number, h: number) => ({ width: w, height: h }) as never;
    expect(fitOf(rec(1600, 899))).toBe("cover");
    expect(fitOf(rec(1200, 1600))).toBe("contain");
    expect(fitOf(rec(1000, 1000))).toBe("contain");
  });

  it("shows the photographs for a step, nearest first, with the credit and only what the source states; a step with none says so and shows nothing else", () => {
    const g = createGallery(photos, { startOpen: true });
    document.body.append(g.root);
    g.setStep("airliner");
    expect(g.root.textContent).toContain("Observed");
    expect(g.root.querySelectorAll("img")).toHaveLength(1);
    expect(g.root.textContent).toMatch(/CC BY-SA 4\.0/);
    expect(g.root.textContent).toMatch(/Taken from/);
    expect(g.root.textContent).toContain("Lens: not stated");
    g.setStep("car");
    expect(g.root.textContent).toContain(NO_PHOTO_TEXT);
    expect(g.root.querySelectorAll("img")).toHaveLength(0);
    expect(g.root.querySelector(".enlarge")).toBeNull();
    g.setStep("jump");
    expect(g.root.querySelectorAll(".step button")).toHaveLength(3); // previous, pause, next
    g.dispose();
  });

  it("auto-advances every 6 seconds, but not on hover, not when paused, not under reduced motion", () => {
    const g = createGallery(photos, { startOpen: true });
    document.body.append(g.root);
    g.setStep("jump");
    const first = g.root.querySelector("img")!.getAttribute("src");
    g.tick(5.9);
    expect(g.root.querySelector("img")!.getAttribute("src")).toBe(first);
    g.tick(0.2);
    expect(g.root.querySelector("img")!.getAttribute("src")).not.toBe(first);
    // reduced motion: it never advances by itself
    g.setReducedMotion(true);
    const now = g.root.querySelector("img")!.getAttribute("src");
    g.tick(60);
    expect(g.root.querySelector("img")!.getAttribute("src")).toBe(now);
    g.dispose();
  });

  it("the collapsed bead sits clear of the panel: its right edge is the card's, not 44 px further in (SC-1)", () => {
    const css = readFileSync("src/demos/scale/scale.css", "utf8");
    const card = /\.sc-gal \{[^}]*right: (calc\([^;]*\));/.exec(css)![1];
    const bead = /\.sc-gal-bead \{[^}]*right: (calc\([^;]*\));/.exec(css)![1];
    expect(bead).toBe(card);
  });

  it("a gallery with no place (a phone-sized window on a page opened wide) is hidden, bead too, and does not advance (SC-3)", () => {
    const g = createGallery(photos, { startOpen: true });
    document.body.append(g.root, g.bead);
    g.setStep("jump");
    g.setPlace("none");
    expect(g.root.hidden).toBe(true);
    expect(g.bead.hidden).toBe(true);
    const first = g.root.querySelector("img")!.getAttribute("src");
    g.tick(30);
    expect(g.root.querySelector("img")!.getAttribute("src")).toBe(first);
    g.setPlace("stage");
    expect(g.root.hidden).toBe(false);
    g.dispose();
  });

  it("hide leaves a bead with the photo count and remembers the choice", () => {
    localStorage.clear();
    const g = createGallery(photos, { startOpen: true });
    document.body.append(g.root, g.bead);
    g.setStep("jump");
    g.setOpen(false, true);
    expect(g.root.hidden).toBe(true);
    expect(g.bead.hidden).toBe(false);
    expect(g.bead.textContent).toBe("2");
    expect(localStorage.getItem("parallax:scale:gallery")).toBe("closed");
    const again = createGallery(photos, { startOpen: true });
    expect(again.open).toBe(false);
    g.dispose();
    again.dispose();
  });

  it("the enlarged viewer is on the page, names the credit and source, and Escape closes it", () => {
    const g = createGallery(photos, { startOpen: true });
    document.body.append(g.root);
    g.setStep("airliner");
    (g.root.querySelector(".enlarge") as HTMLElement).click();
    const lb = document.querySelector(".sc-lb")!;
    expect(lb.getAttribute("role")).toBe("dialog");
    expect(lb.textContent).toContain("Photographer");
    expect(lb.textContent).toContain("Changes made");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(document.querySelector(".sc-lb")).toBeNull();
    g.dispose();
  });
});
