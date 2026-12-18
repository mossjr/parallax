// Demo 7, "A sense of scale": the controls on the stage and the cards in the panel (DOM only; every string goes in through textContent).
// The step bar: Play tour (the one primary button), Previous, the slider with one mark per step and a name over the knob, Next.
// The step card, the fact card (a polite live region: it changes when a whole step is reached, not on every move) and the list of where the sizes come from.
import type { ScaleFacts, ScaleStep } from "../../core/scale";
import { CLAIMS, SOURCES } from "../../core/sources";
import type { Units } from "../../core/units";
import { clear, el, nextId } from "../../ui/dom";
import { icon } from "../../ui/icons";
import { MOON_DISTANCE_M } from "./camera";
import { FEET_STEPS, angleText, factIn, feetText, lengthIn, pixelsText, stepValueText } from "./format";

/** The short name over the slider's knob. */
export const SHORT_NAME: Readonly<Record<string, string>> = Object.freeze({
  person: "Person", car: "Car", bus: "Bus", statue: "Statue", tree: "Redwood", eiffel: "Eiffel", burj: "Burj", everest: "Everest", airliner: "Airliner", trench: "Trench",
  concorde: "Concorde", jump: "41 km jump", karman: "K\u00e1rm\u00e1n", iss: "ISS", us: "United States", "earth-moon": "Earth and Moon", "earth-moon-distance": "Moon distance",
});
export const shortName = (s: ScaleStep): string => SHORT_NAME[s.id] ?? s.label;

/** What a step's size is called on the card. */
export function sizeLabel(step: ScaleStep): string {
  switch (step.kind) {
    case "height": return "Height";
    case "altitude": return "Altitude";
    case "depth": return "Depth";
    case "span": return "Width, along the surface";
    case "bodies": return step.id === "earth-moon-distance" ? "From the Earth's far edge to the Moon's" : "The two bodies, side by side";
  }
}

/* ------------------------------------------------------------------ the step bar */

export interface StepBar {
  root: HTMLElement;
  /** The slider's value (p) and the nearest step, for the name tag, the value text and the buttons. */
  setP(p: number): void;
  setPlaying(on: boolean): void;
  setUnits(units: Units): void;
  onSlide: ((p: number) => void) | null;
  onCommit: (() => void) | null;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
  onPlay: (() => void) | null;
  onKeyStep: ((dir: 1 | -1 | "first" | "last") => void) | null;
  dispose(): void;
}

export function stepBar(steps: readonly ScaleStep[], units: Units): StepBar {
  const n = steps.length;
  const id = nextId("sc-slider");
  const play = el("button", { class: "btn btn-primary sc-play", type: "button", "aria-pressed": "false" });
  const playIcon = icon("play", 18);
  const playText = el("span", { text: "Play tour" });
  play.append(playIcon, playText);
  const prev = el("button", { class: "bead sc-prev", type: "button", "aria-label": "Previous step", "aria-keyshortcuts": "ArrowLeft", title: "Previous step (Left)" }, icon("chevronLeft", 20));
  const next = el("button", { class: "bead sc-next", type: "button", "aria-label": "Next step", "aria-keyshortcuts": "ArrowRight", title: "Next step (Right)" }, icon("chevronRight", 20));
  const range = el("input", { class: "slider sc-range", type: "range", id, min: "0", max: String(n - 1), step: "0.01", value: "0", "aria-label": "Step" }) as HTMLInputElement;
  const ticks = el("div", { class: "sc-ticks", "aria-hidden": "true" });
  steps.forEach((_, i) => {
    const t = el("i", { class: "sc-tick" });
    t.style.setProperty("--p", String(i / (n - 1)));
    ticks.append(t);
  });
  const name = el("span", { class: "sc-name", "aria-hidden": "true" });
  const endA = el("span");
  const endB = el("span");
  const ends = el("div", { class: "sc-ends", "aria-hidden": "true" }, endA, endB);
  const slider = el("div", { class: "sc-slider" }, name, ticks, range, ends);
  const root = el("div", { class: "sc-bar glass", role: "group", "aria-label": "Tour" }, play, prev, slider, next);

  const api: StepBar = {
    root,
    onSlide: null, onCommit: null, onPrev: null, onNext: null, onPlay: null, onKeyStep: null,
    setP(p) {
      const q = Math.max(0, Math.min(n - 1, p));
      const i = Math.round(q);
      if (Number(range.value) !== q) range.value = String(q);
      range.style.setProperty("--fill", `${(q / (n - 1)) * 100}%`);
      const step = steps[i]!;
      range.setAttribute("aria-valuetext", stepValueText(i, n, step.label, lengthIn(step.id === "earth-moon-distance" ? MOON_DISTANCE_M : step.extentM, currentUnits)));
      name.textContent = shortName(step);
      const pct = (q / (n - 1)) * 100;
      name.style.setProperty("--p", String(q / (n - 1)));
      name.dataset.edge = pct < 9 ? "start" : pct > 91 ? "end" : "mid";
      prev.disabled = q <= 0.0001;
      next.disabled = q >= n - 1 - 0.0001;
    },
    setPlaying(on) {
      play.setAttribute("aria-pressed", String(on));
      play.classList.toggle("is-playing", on);
      playText.textContent = on ? "Pause tour" : "Play tour";
      play.replaceChild(icon(on ? "pause" : "play", 18), play.firstChild!);
    },
    setUnits(u) {
      currentUnits = u;
      endA.textContent = lengthIn(steps[0]!.extentM, u);
      endB.textContent = lengthIn(MOON_DISTANCE_M, u);
    },
    dispose() {
      root.remove();
    },
  };
  let currentUnits: Units = units;
  api.setUnits(units);

  range.addEventListener("input", () => api.onSlide?.(Number(range.value)));
  range.addEventListener("change", () => api.onCommit?.());
  range.addEventListener("keydown", (e) => {
    const k = e.key;
    if (k === "Home") { e.preventDefault(); api.onKeyStep?.("first"); return; }
    if (k === "End") { e.preventDefault(); api.onKeyStep?.("last"); return; }
    // a key moves by whole steps (the slider's fine scrub is for the pointer)
    const back = k === "ArrowLeft" || k === "ArrowDown" || k === "PageDown";
    const fwd = k === "ArrowRight" || k === "ArrowUp" || k === "PageUp";
    if (!back && !fwd) return;
    e.preventDefault();
    api.onKeyStep?.(back ? -1 : 1);
  });
  prev.addEventListener("click", () => api.onPrev?.());
  next.addEventListener("click", () => api.onNext?.());
  play.addEventListener("click", () => api.onPlay?.());
  return api;
}

/* ------------------------------------------------------------------ the step card (panel) */

export interface StepCard {
  root: HTMLElement;
  set(index: number, step: ScaleStep): void;
  setPlaying(on: boolean): void;
  setEnds(atStart: boolean, atEnd: boolean): void;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
}

export function stepCard(count: number): StepCard {
  const eyebrow = el("span", { class: "eyebrow sc-eyebrow" });
  const title = el("h3", { class: "sc-step-title" });
  const measured = el("small", { class: "sc-measured" });
  const prev = el("button", { class: "btn btn-ghost sc-pn-btn", type: "button", "aria-keyshortcuts": "ArrowLeft" }, icon("chevronLeft", 16), "Previous");
  const next = el("button", { class: "btn btn-ghost sc-pn-btn", type: "button", "aria-keyshortcuts": "ArrowRight" }, "Next", icon("chevronRight", 16));
  const root = el("div", { class: "sc-step" }, eyebrow, title, measured, el("div", { class: "sc-pn" }, prev, next));
  const api: StepCard = {
    root, onPrev: null, onNext: null,
    set(i, step) {
      eyebrow.textContent = `Step ${i + 1} of ${count}`;
      title.textContent = step.label;
      measured.textContent = `Measured as: ${step.measuredAs}`;
    },
    setPlaying() {},
    setEnds(a, b) {
      prev.disabled = a;
      next.disabled = b;
    },
  };
  prev.addEventListener("click", () => api.onPrev?.());
  next.addEventListener("click", () => api.onNext?.());
  return api;
}

/* ------------------------------------------------------------------ the fact card */

export interface FactCardInput {
  facts: ScaleFacts;
  units: Units;
  /** The drop at the edge of the picture on this screen, px (the one figure that depends on the screen), or null. */
  dropPx: number | null;
  refraction: boolean;
}

/** The rows of the card for a step: [label, value] pairs, all from core. */
export function factRows(inp: FactCardInput): [string, string][] {
  const { facts: f, units } = inp;
  const s = f.step;
  const rows: [string, string][] = [];
  const size = s.id === "earth-moon-distance" ? MOON_DISTANCE_M : f.sizeM;
  rows.push([s.id === "earth-moon-distance" ? "Distance, centre to centre" : sizeLabel(s), `${lengthIn(size, units)}${FEET_STEPS.has(s.id) ? ` (${feetText(size)})` : ""}`]);
  if (f.horizonArcM !== null) {
    rows.push(["Horizon distance, along the surface", lengthIn(f.horizonArcM, units)]);
    if (f.horizonSightM !== null && Math.abs(f.horizonSightM - f.horizonArcM) / f.horizonArcM >= 0.01) rows.push(["Line of sight to the horizon", lengthIn(f.horizonSightM, units)]);
  }
  if (f.dipDeg !== null) rows.push(["Horizon dip below level", angleText(f.dipDeg)]);
  if (f.dropAtEdgeM !== null) rows.push(["Curve drop at the picture's edge", lengthIn(f.dropAtEdgeM, units)]);
  if (inp.refraction && f.refraction) rows.push([`Horizon with refraction (k = ${f.refraction.k.toFixed(3)})`, lengthIn(f.refraction.horizonArcM, units)]);
  return rows;
}

export function renderFactCard(host: HTMLElement, inp: FactCardInput): void {
  clear(host);
  const f = inp.facts;
  const dl = el("dl", { class: "sc-rows" });
  for (const [k, v] of factRows(inp)) dl.append(el("dt", { text: k }), el("dd", { text: v }));
  host.append(dl);
  host.append(el("p", { class: "sc-fact-text", text: factIn(f.fact, inp.units) }));
  const pic = [factIn(f.pictureWidth, inp.units)];
  if (inp.dropPx !== null && f.dropAtEdgeM !== null) pic.push(`the curve's drop at its edge is ${pixelsText(inp.dropPx)} on this screen`);
  if (f.curveTurnsPast) pic.push("the curve turns past vertical inside the picture");
  host.append(el("p", { class: "sc-pic", text: `${pic.join("; ")}.` }));
  if (inp.refraction && f.refraction) {
    host.append(el("p", { class: "sc-note", text: `With standard refraction the horizon is ${f.refraction.horizonExtraPct.toFixed(1)}% farther than the geometric cut. Light bending changes only these figures: the drawing stays geometric.` }));
  } else if (inp.refraction) {
    host.append(el("p", { class: "sc-note", text: "Refraction is shown only for the steps up to 1,000 m, the range the Over the horizon calculator covers." }));
  }
}

/* ------------------------------------------------------------------ where the sizes come from */

export function renderSources(host: HTMLElement, step: ScaleStep): void {
  clear(host);
  const ids = [...step.claimIds, ...(step.widthClaimId ? [step.widthClaimId] : [])];
  const list = el("ul", { class: "sc-sources" });
  for (const id of ids) {
    const c = CLAIMS.find((x) => x.id === id);
    if (!c) continue;
    const src = SOURCES.find((x) => x.id === c.sourceIds[0]);
    const li = el("li");
    li.append(el("span", { class: "sc-src-claim", text: c.text }));
    if (src) {
      li.append(el("span", { class: "sc-src-by", text: `${src.title}, ${src.author}, read ${src.retrieved}` }));
      if (/^https:\/\//.test(src.url)) li.append(el("a", { href: src.url, target: "_blank", rel: "noopener noreferrer", text: "Open the source" }));
    }
    list.append(li);
  }
  host.append(list, el("p", { class: "note", text: "Every height, depth and distance is cited in Methods and sources, with its author and the date it was read. The curve is computed from the same Earth radius for every step, R = 6,371 km." }));
}
