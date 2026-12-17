import type { SharedState, Store } from "../contracts/app";
import { isTyping } from "./muteButton";
import { el } from "./dom";
import { icon } from "./icons";

/** What the bead shows and what a click asks for: one model, or (Over the horizon only) both at once. */
export type ModelChoice = "globe" | "flat" | "both";

/** The choice now: "both" only while a demo that can compare is side by side. */
export const choiceNow = (s: Readonly<Pick<SharedState, "model" | "compare">>, compareAvailable: boolean): ModelChoice => (compareAvailable && s.compare ? "both" : s.model === "flat" ? "flat" : "globe");

/** Globe, then Flat, then (where the demo can show both) Side by side, then round again. Two models only elsewhere: Globe and Flat. */
export function nextChoice(now: ModelChoice, compareAvailable: boolean): ModelChoice {
  if (now === "globe") return "flat";
  if (now === "flat") return compareAvailable ? "both" : "globe";
  return "globe";
}

const NAMES: Record<ModelChoice, string> = { globe: "the globe model", flat: "the flat model", both: "both models, side by side" };
const SHORT: Record<ModelChoice, string> = { globe: "Globe model", flat: "Flat model", both: "Side by side" };
const ICONS: Record<ModelChoice, string> = { globe: "globe", flat: "flat", both: "split" };

/** "Globe model. Switch to the flat model." */
export const beadLabel = (now: ModelChoice, compareAvailable: boolean): string => `${SHORT[now]}. Switch to ${NAMES[nextChoice(now, compareAvailable)]}.`;

export interface ModelBead {
  readonly button: HTMLButtonElement;
  /** Look again: the demo changed, and with it whether "side by side" exists, without the shared state changing. */
  refresh(): void;
  dispose(): void;
}

export interface ModelBeadDeps {
  state: Store<SharedState>;
  /** True while the open demo can show both models at once (Over the horizon). */
  compareAvailable(): boolean;
  /** Make the choice. The shell does it, so the title screen keeps its morph timing and its reduced-motion cross-fade. */
  choose(next: ModelChoice): void;
}

/**
 * The model switch as a bead, bottom left beside the mute bead, on every screen. It reads and writes the same shared state as the panel's Model switch, so
 * changing either updates the other. G does the same from anywhere that is not a text field.
 */
export function mountModelButton(host: HTMLElement, d: ModelBeadDeps): ModelBead {
  const button = el("button", { class: "bead model-bead", type: "button", id: "model-toggle", "aria-keyshortcuts": "G" });
  let shown: ModelChoice | null = null;
  let shownAvail: boolean | null = null;
  const paint = (): void => {
    const avail = d.compareAvailable();
    const now = choiceNow(d.state.get(), avail);
    if (now === shown && avail === shownAvail) return;
    shown = now;
    shownAvail = avail;
    const label = beadLabel(now, avail);
    button.setAttribute("aria-label", label);
    button.title = `${label.replace(/\.$/, "")} (G)`;
    button.dataset["model"] = now;
    button.replaceChildren(icon(ICONS[now], 22));
  };
  const toggle = (): void => {
    const avail = d.compareAvailable();
    d.choose(nextChoice(choiceNow(d.state.get(), avail), avail));
  };
  button.addEventListener("click", toggle);
  const onKey = (e: KeyboardEvent): void => {
    if ((e.key !== "g" && e.key !== "G") || e.ctrlKey || e.metaKey || e.altKey || e.repeat || isTyping(e.target)) return;
    e.preventDefault();
    toggle();
  };
  addEventListener("keydown", onKey);
  const off = d.state.subscribe(paint);
  paint();
  host.append(button);
  return {
    button,
    refresh: paint,
    dispose() {
      removeEventListener("keydown", onKey);
      off();
      button.remove();
    },
  };
}
