import { isTyping } from "./muteButton";
import { el } from "./dom";
import { icon } from "./icons";

/** Can this browser put the page itself full screen? (iPhone Safari cannot: there the bead is not shown.) */
export const fullscreenSupported = (doc: Document = document): boolean => !!doc.fullscreenEnabled && typeof doc.documentElement.requestFullscreen === "function";

export const fullscreenLabel = (on: boolean): string => (on ? "Exit full screen" : "Full screen");

export interface FullscreenBead {
  readonly button: HTMLButtonElement | null;
  dispose(): void;
}

/**
 * Full screen as a bead, bottom left after the model bead, on every screen. F does the same from anywhere that is not a text field; Esc leaves
 * (the browser handles Esc itself). Not mounted where the browser cannot put the page full screen.
 */
export function mountFullscreenButton(host: HTMLElement, doc: Document = document): FullscreenBead {
  if (!fullscreenSupported(doc)) return { button: null, dispose() {} };
  const button = el("button", { class: "bead fullscreen-bead", type: "button", id: "fullscreen-toggle", "aria-keyshortcuts": "F" });
  const paint = (): void => {
    const on = !!doc.fullscreenElement;
    const label = fullscreenLabel(on);
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", String(on));
    button.title = `${label} (F)`;
    button.replaceChildren(icon(on ? "shrink" : "fullscreen", 20));
  };
  const toggle = (): void => {
    if (doc.fullscreenElement) void doc.exitFullscreen().catch(() => undefined);
    else void doc.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => undefined);
  };
  button.addEventListener("click", toggle);
  const onKey = (e: KeyboardEvent): void => {
    if ((e.key !== "f" && e.key !== "F") || e.ctrlKey || e.metaKey || e.altKey || e.repeat || isTyping(e.target)) return;
    e.preventDefault();
    toggle();
  };
  addEventListener("keydown", onKey);
  doc.addEventListener("fullscreenchange", paint);
  paint();
  host.append(button);
  return {
    button,
    dispose() {
      removeEventListener("keydown", onKey);
      doc.removeEventListener("fullscreenchange", paint);
      button.remove();
    },
  };
}
